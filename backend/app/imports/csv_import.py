"""Reading a CSV file and importing its rows (HLD M8 + flow F7).

    read_csv()   bytes -> list of rows (UTF-8 with or without BOM, or Shift-JIS from
                 Japanese Excel), with header checks
    run_import() check + save every row; with dry_run=True everything is rolled
                 back, so the preview shows exactly what a real import would do

Rules for cells (see data/templates/README.md):
  - empty cell = "not provided": an existing value is NOT changed
  - yes / no, 1 / 0, true / false, はい / いいえ for yes/no columns
  - lists separated by ; (or 、)
  - dates 2027-01-09 or 2027/1/9; times "2026-12-12 13:30" in Japan time
"""

import csv
import io
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime

import sqlalchemy as sa
from marshmallow import ValidationError

from app.admin.changes import SCHEMAS, apply_values, audit, create, save
from app.admin.rules import check_record
from app.errors import APIError
from app.extensions import db
from app.imports.columns import COLUMNS, Col
from app.models import (
    Admission,
    Campus,
    ImportJob,
    Major,
    OpenCampusEvent,
    Scholarship,
    School,
    User,
)
from app.models.enums import JobKind, JobStatus, ProposalSource
from app.schemas.admin import CampusAdminSchema

MAX_ROWS = 5000
MAX_ERRORS_KEPT = 500


class RowError(Exception):
    def __init__(self, column: str, message: str):
        super().__init__(message)
        self.column = column
        self.message = message


@dataclass
class ImportResult:
    rows_total: int = 0
    created: int = 0
    updated: int = 0  # drafts changed directly
    proposed: int = 0  # published records with new change proposals
    unchanged: int = 0
    failed: int = 0
    errors: list[dict] = field(default_factory=list)
    job_id: int | None = None
    dry_run: bool = False


# ---------- Reading the file ----------


def read_csv(content: bytes, kind: str) -> list[dict[str, str]]:
    text = None
    for encoding in ("utf-8-sig", "cp932"):  # cp932 = Shift-JIS as saved by Japanese Excel
        try:
            text = content.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise APIError(422, "csv_encoding", "The file must be saved as CSV UTF-8.")
    if not text.strip():  # checked after decoding: the UTF-8 marker (BOM) is not content
        raise APIError(422, "csv_empty", "The file is empty.")

    reader = csv.DictReader(io.StringIO(text))
    header = [h.strip() for h in (reader.fieldnames or []) if h is not None]
    expected = [c.name for c in COLUMNS[kind]]
    missing = [c.name for c in COLUMNS[kind] if c.required and c.name not in header]
    unknown = [h for h in header if h and h not in expected]
    if missing or unknown:
        raise APIError(
            422,
            "csv_header",
            "The columns don't match the template.",
            details={"missing": missing, "unknown": unknown},
        )

    rows = []
    for raw in reader:
        row = {(k or "").strip(): (v or "").strip() for k, v in raw.items() if k}
        if any(row.values()):  # skip completely empty lines
            rows.append(row)
    if len(rows) > MAX_ROWS:
        raise APIError(422, "csv_too_many_rows", f"At most {MAX_ROWS} rows per file.")
    return rows


# ---------- Reading one cell ----------

TRUE = {"yes", "y", "true", "1", "はい", "○", "◯"}
FALSE = {"no", "n", "false", "0", "いいえ", "×", "✕"}


def read_cell(col: Col, text: str):
    """Text in a cell -> a value for the schema. Returns None for an empty cell."""
    if text == "":
        return None
    try:
        if col.kind == "int":
            return int(re.sub(r"[,\s¥￥円]", "", text))
        if col.kind == "bool":
            lowered = text.lower()
            if lowered in TRUE:
                return True
            if lowered in FALSE:
                return False
            raise ValueError
        if col.kind == "list":
            return [part.strip() for part in re.split(r"[;、]", text) if part.strip()]
        if col.kind == "jlpt":
            match = re.fullmatch(r"[Nn]?([1-5])", text)
            if not match:
                raise ValueError
            return f"N{match.group(1)}"
        if col.kind == "date":
            return datetime.strptime(text.replace("/", "-"), "%Y-%m-%d").date().isoformat()
        if col.kind == "datetime":
            value = text.replace("/", "-").replace("T", " ")
            return datetime.strptime(value, "%Y-%m-%d %H:%M").strftime("%Y-%m-%dT%H:%M")
    except ValueError:
        hints = {
            "int": "Must be a whole number, e.g. 1380000.",
            "bool": "Use yes or no.",
            "jlpt": "Use N1, N2, N3, N4 or N5.",
            "date": "Use a date like 2027-01-09.",
            "datetime": "Use a date and time like 2026-12-12 13:30.",
        }
        raise RowError(col.name, hints.get(col.kind, "Not a valid value.")) from None
    return text


# ---------- Finding linked records ----------


def _school(slug: str | None) -> School:
    school = db.session.scalar(sa.select(School).where(School.slug == slug))
    if school is None:
        raise RowError("school_slug", f"No school with the code “{slug}”. Import schools first.")
    return school


def _campus_id(school: School, name_ja: str | None) -> int | None:
    if not name_ja:
        return None
    for campus in school.campuses:
        if campus.name_ja == name_ja:
            return campus.id
    message = f"{school.slug} has no campus “{name_ja}”. Import campuses first."
    raise RowError("campus_name_ja", message)


def _prepare(kind: str, values: dict):
    """Row values -> (table, existing record or new one, data for the schema, is_new)."""
    v = dict(values)
    if kind == "schools":
        obj = db.session.scalar(sa.select(School).where(School.slug == v["slug"]))
        return "schools", obj or School(), v, obj is None

    if kind == "majors":
        school = _school(v.pop("school_slug"))
        campus_name = v.pop("campus_name_ja", None)
        if campus_name is not None:
            v["campus_id"] = _campus_id(school, campus_name)
        obj = db.session.scalar(
            sa.select(Major).where(Major.school_id == school.id, Major.code == v["code"])
        )
        return "majors", obj or Major(school_id=school.id), v, obj is None

    if kind == "admissions":
        school = _school(v.pop("school_slug"))
        code = v.pop("major_code")
        major = db.session.scalar(
            sa.select(Major).where(Major.school_id == school.id, Major.code == code)
        )
        if major is None:
            message = f"{school.slug} has no major “{code}”. Import majors first."
            raise RowError("major_code", message)
        # One route per major + year + name
        obj = db.session.scalar(
            sa.select(Admission).where(
                Admission.major_id == major.id,
                Admission.year == v["year"],
                sa.func.coalesce(Admission.name_ja, "") == (v.get("name_ja") or ""),
            )
        )
        return "admissions", obj or Admission(major_id=major.id), v, obj is None

    if kind == "scholarships":
        slugs = v.pop("school_slugs", None)
        if slugs is not None:
            ids = []
            for slug in slugs:
                found = db.session.scalar(sa.select(School.id).where(School.slug == slug))
                if found is None:
                    raise RowError("school_slugs", f"No school with the code “{slug}”.")
                ids.append(found)
            v["school_ids"] = ids
        obj = db.session.scalar(sa.select(Scholarship).where(Scholarship.slug == v["slug"]))
        return "scholarships", obj or Scholarship(), v, obj is None

    if kind == "open_campus_events":
        school = _school(v.pop("school_slug"))
        campus_name = v.pop("campus_name_ja", None)
        if campus_name is not None:
            v["campus_id"] = _campus_id(school, campus_name)
        start = SCHEMAS["open_campus_events"]().fields["start_at"].deserialize(v["start_at"])
        obj = db.session.scalar(
            sa.select(OpenCampusEvent).where(
                OpenCampusEvent.school_id == school.id,
                OpenCampusEvent.title_ja == v["title_ja"],
                OpenCampusEvent.start_at == start,
            )
        )
        return "open_campus_events", obj or OpenCampusEvent(school_id=school.id), v, obj is None

    raise APIError(422, "validation_error", f"Unknown import type “{kind}”.")


# ---------- One row ----------


def _import_campus(values: dict, admin: User, result: ImportResult) -> None:
    """Campuses have no draft/published status: created or updated directly."""
    v = dict(values)
    school = _school(v.pop("school_slug"))
    data = CampusAdminSchema(partial=True).load(v)
    campus = next((c for c in school.campuses if c.name_ja == data["name_ja"]), None)
    if campus is None:
        campus = Campus(school_id=school.id, sort_order=len(school.campuses) + 1, **data)
        db.session.add(campus)
        db.session.flush()
        school.campuses.append(campus)
        audit(admin, "create", "campuses", campus.id, source="csv")
        result.created += 1
        return
    changed = {k: val for k, val in data.items() if getattr(campus, k) != val}
    if not changed:
        result.unchanged += 1
        return
    for key, val in changed.items():
        setattr(campus, key, val)
    audit(admin, "update", "campuses", campus.id, fields=sorted(changed), source="csv")
    result.updated += 1


def _import_row(kind: str, values: dict, admin: User, job_id, result: ImportResult) -> None:
    if kind == "campuses":
        _import_campus(values, admin, result)
        return

    table, obj, raw, is_new = _prepare(kind, values)
    schema = SCHEMAS[table](partial=not is_new)
    data = schema.load(raw)  # ValidationError -> reported for this row
    check_record(table, obj, data)  # unique slug/code, campus, date order... (APIError)

    if is_new:
        apply_values(table, obj, data)
        create(table, obj, admin, source="csv", import_job_id=job_id)
        result.created += 1
        return
    outcome = save(table, obj, data, admin, source=ProposalSource.CSV, import_job_id=job_id)
    if not outcome.changed_fields:
        result.unchanged += 1
    elif outcome.applied:
        result.updated += 1
    else:
        result.proposed += 1


# ---------- The whole file ----------


def run_import(
    kind: str, rows: list[dict[str, str]], admin: User, filename: str, dry_run: bool
) -> ImportResult:
    result = ImportResult(rows_total=len(rows), dry_run=dry_run)
    job = None
    if not dry_run:
        job = ImportJob(
            kind=JobKind.CSV, target_table=kind, filename=filename[:255], started_by=admin.id
        )
        db.session.add(job)
        db.session.flush()

    columns = COLUMNS[kind]
    for index, row in enumerate(rows):
        line = index + 2  # line 1 is the header, as in Excel
        try:
            values = {}
            for col in columns:
                value = read_cell(col, row.get(col.name, ""))
                if value is None and col.required:
                    raise RowError(col.name, "Required.")
                if value is not None:  # empty = not provided
                    values[col.name] = value
            # A savepoint: if this row fails, only this row is undone.
            with db.session.begin_nested():
                _import_row(kind, values, admin, job.id if job else None, result)
        except RowError as err:
            _fail(result, line, err.column, err.message)
        except ValidationError as err:
            for column, messages in _flatten(err.messages):
                _fail(result, line, column, messages)
        except APIError as err:  # a rule across fields, e.g. "slug already used"
            details = err.details.get("json") if isinstance(err.details, dict) else None
            if details:
                for column, messages in details.items():
                    _fail(result, line, column, messages)
            else:
                _fail(result, line, "", err.message)

    if dry_run:
        db.session.rollback()  # a preview never saves anything
        return result

    job.rows_total = result.rows_total
    job.rows_ok = result.rows_total - result.failed
    job.rows_failed = result.failed
    job.error_log = result.errors[:MAX_ERRORS_KEPT]
    job.status = JobStatus.FAILED if result.failed == result.rows_total else JobStatus.SUCCEEDED
    job.finished_at = datetime.now(UTC)
    audit(
        admin,
        "csv_import",
        kind,
        job.id,
        file=filename,
        created=result.created,
        proposed=result.proposed,
        failed=result.failed,
    )
    db.session.commit()
    result.job_id = job.id
    return result


def _fail(result: ImportResult, line: int, column: str, message) -> None:
    if not any(e["row"] == line for e in result.errors):
        result.failed += 1
    if isinstance(message, list):
        message = message[0] if message else "Not valid."
    result.errors.append({"row": line, "column": column, "message": str(message)})


def _flatten(messages, prefix: str = ""):
    """marshmallow's nested messages -> (column, message) pairs."""
    if isinstance(messages, dict):
        for key, value in messages.items():
            name = key if isinstance(key, str) else prefix
            yield from _flatten(value, name or prefix)
    elif isinstance(messages, list):
        if messages and all(isinstance(m, str) for m in messages):
            yield prefix, messages[0]
        else:
            for item in messages:
                yield from _flatten(item, prefix)
    else:
        yield prefix, str(messages)

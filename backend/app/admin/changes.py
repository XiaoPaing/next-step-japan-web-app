"""Comparing, applying and proposing changes to catalog records (HLD flow F7)."""

import uuid
from dataclasses import dataclass, field

import sqlalchemy as sa

from app.extensions import db
from app.models import (
    Admission,
    AuditLog,
    ChangeProposal,
    Major,
    OpenCampusEvent,
    Scholarship,
    School,
    User,
)
from app.models.enums import ProposalSource, ProposalStatus, PublishStatus
from app.schemas.admin import (
    AdmissionAdminSchema,
    EventAdminSchema,
    MajorAdminSchema,
    ScholarshipAdminSchema,
    SchoolAdminSchema,
)

# Which schema checks each table's fields. Proposals store the table name.
SCHEMAS = {
    "schools": SchoolAdminSchema,
    "majors": MajorAdminSchema,
    "admissions": AdmissionAdminSchema,
    "open_campus_events": EventAdminSchema,
    "scholarships": ScholarshipAdminSchema,
}
MODELS = {
    "schools": School,
    "majors": Major,
    "admissions": Admission,
    "open_campus_events": OpenCampusEvent,
    "scholarships": Scholarship,
}


@dataclass
class SaveResult:
    applied: bool
    changed_fields: list[str] = field(default_factory=list)
    change_set_id: str | None = None


def audit(admin: User, action: str, table: str, target_id: int | None, **details) -> None:
    db.session.add(
        AuditLog(
            admin_id=admin.id,
            action=action,
            target_table=table,
            target_id=target_id,
            details=details,
        )
    )


def as_json(table: str, values) -> dict:
    """Database row or loaded values -> the JSON form used to compare and store."""
    return SCHEMAS[table]().dump(values)


def apply_values(table: str, obj, values: dict) -> None:
    """Write already-checked values onto a database row."""
    for key, value in values.items():
        if table == "scholarships" and key == "school_ids":
            obj.schools = list(db.session.scalars(sa.select(School).where(School.id.in_(value))))
        else:
            setattr(obj, key, value)


def create(table: str, obj, admin: User, **audit_details) -> None:
    """Save a new record. It always starts as a draft."""
    obj.status = PublishStatus.DRAFT
    obj.updated_by = admin.id
    db.session.add(obj)
    db.session.flush()  # gives obj.id
    audit(admin, "create", table, obj.id, **audit_details)


def save(
    table: str,
    obj,
    data: dict,
    admin: User,
    source: ProposalSource = ProposalSource.ADMIN_EDIT,
    import_job_id: int | None = None,
) -> SaveResult:
    """Save an edit: directly for drafts, as proposals for published records.

    `data` holds only the fields that were sent, already checked by the schema.
    `source` / `import_job_id` say where the change came from (admin form or CSV).
    """
    old = as_json(table, obj)
    new = as_json(table, data)
    # Sorted, so the review page always lists fields in the same order.
    changed = sorted(key for key, value in new.items() if old.get(key) != value)
    if not changed:
        return SaveResult(applied=False)

    if obj.status == PublishStatus.DRAFT:
        apply_values(table, obj, {key: data[key] for key in changed})
        obj.updated_by = admin.id
        audit(admin, "update_draft", table, obj.id, fields=changed, source=str(source))
        return SaveResult(applied=True, changed_fields=changed)

    change_set_id = str(uuid.uuid4())
    # Where the reviewer can check the values: the page sent with the change, else the record's.
    evidence_url = data.get("source_url") or getattr(obj, "source_url", None)
    for key in changed:
        # A newer edit of the same field replaces an older one nobody has reviewed yet.
        db.session.execute(
            sa.delete(ChangeProposal).where(
                ChangeProposal.target_table == table,
                ChangeProposal.target_id == obj.id,
                ChangeProposal.field == key,
                ChangeProposal.status == ProposalStatus.PENDING,
            )
        )
        db.session.add(
            ChangeProposal(
                change_set_id=change_set_id,
                target_table=table,
                target_id=obj.id,
                field=key,
                old_value=old.get(key),
                new_value=new[key],
                source=source,
                evidence_url=evidence_url,
                import_job_id=import_job_id,
                created_by=admin.id,
            )
        )
    audit(admin, "propose", table, obj.id, fields=changed, change_set_id=change_set_id)
    return SaveResult(applied=False, changed_fields=changed, change_set_id=change_set_id)


def pending_values(table: str, target_id: int) -> dict:
    """Unreviewed changes for one record: {"tuition_yearly": 1200000, ...}"""
    rows = db.session.execute(
        sa.select(ChangeProposal.field, ChangeProposal.new_value).where(
            ChangeProposal.target_table == table,
            ChangeProposal.target_id == target_id,
            ChangeProposal.status == ProposalStatus.PENDING,
        )
    )
    return {name: value for name, value in rows}


def pending_counts(table: str, ids: list[int]) -> dict[int, int]:
    """How many unreviewed changes each record has (for lists)."""
    if not ids:
        return {}
    rows = db.session.execute(
        sa.select(ChangeProposal.target_id, sa.func.count())
        .where(
            ChangeProposal.target_table == table,
            ChangeProposal.target_id.in_(ids),
            ChangeProposal.status == ProposalStatus.PENDING,
        )
        .group_by(ChangeProposal.target_id)
    )
    return dict(rows.all())

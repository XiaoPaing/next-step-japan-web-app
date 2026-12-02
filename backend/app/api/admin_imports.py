"""CSV import for admins (HLD M8, §10: 5 MB limit, type check, every row checked).

GET  /api/v1/admin/imports/columns   the columns of each template (to download one)
POST /api/v1/admin/imports           upload a CSV (form: kind, dry_run; file)
GET  /api/v1/admin/imports           import history (latest 50)
GET  /api/v1/admin/imports/{id}      one import, with its error list
"""

import sqlalchemy as sa
from flask_smorest import Blueprint
from flask_smorest.fields import Upload
from marshmallow import Schema, fields, validate

from app.auth import AUTH_DOC, admin_required, current_user
from app.errors import APIError
from app.extensions import db
from app.imports.columns import COLUMNS, KINDS
from app.imports.csv_import import read_csv, run_import
from app.models import ImportJob, User

blp = Blueprint(
    "admin_imports",
    __name__,
    url_prefix="/api/v1/admin/imports",
    description="Admin: CSV import (admins only)",
)

MAX_BYTES = 5 * 1024 * 1024


class ImportForm(Schema):
    kind = fields.String(required=True, validate=validate.OneOf(KINDS))
    dry_run = fields.Boolean(
        load_default=False, metadata={"description": "true = only check, save nothing"}
    )


class ImportFile(Schema):
    file = Upload(required=True)


class RowErrorSchema(Schema):
    row = fields.Integer(metadata={"description": "Line in the file (line 1 = column names)"})
    column = fields.String()
    message = fields.String()


class ImportResultSchema(Schema):
    dry_run = fields.Boolean()
    job_id = fields.Integer(allow_none=True)
    rows_total = fields.Integer()
    created = fields.Integer()
    updated = fields.Integer(metadata={"description": "Drafts changed directly"})
    proposed = fields.Integer(metadata={"description": "Published records sent to review"})
    unchanged = fields.Integer()
    failed = fields.Integer()
    errors = fields.List(fields.Nested(RowErrorSchema))


class ImportJobSchema(Schema):
    id = fields.Integer()
    target_table = fields.String()
    filename = fields.String(allow_none=True)
    status = fields.String()
    rows_total = fields.Integer()
    rows_ok = fields.Integer()
    rows_failed = fields.Integer()
    started_at = fields.DateTime()
    finished_at = fields.DateTime(allow_none=True)
    started_by_name = fields.String(allow_none=True)
    error_log = fields.List(fields.Nested(RowErrorSchema))


class ColumnSchema(Schema):
    name = fields.String()
    required = fields.Boolean()


# {"schools": [{"name": "slug", "required": true}, ...], "majors": [...], ...}
TemplateColumnsSchema = Schema.from_dict(
    {kind: fields.List(fields.Nested(ColumnSchema)) for kind in KINDS},
    name="TemplateColumns",
)


@blp.route("/columns")
@blp.doc(**AUTH_DOC)
@blp.response(200, TemplateColumnsSchema)
@admin_required
def template_columns():
    """The columns of each CSV template, in order"""
    return {
        kind: [{"name": c.name, "required": c.required} for c in cols]
        for kind, cols in COLUMNS.items()
    }


@blp.route("", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(ImportForm, location="form")
@blp.arguments(ImportFile, location="files")
@blp.response(200, ImportResultSchema)
@admin_required
def upload(form, files):
    """Check (dry_run) or import a CSV file. Rows with errors are skipped and listed."""
    upload_file = files["file"]
    filename = upload_file.filename or "upload.csv"
    if not filename.lower().endswith(".csv"):
        raise APIError(422, "csv_type", "Please upload a .csv file.")
    content = upload_file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise APIError(413, "file_too_large", "The file is larger than 5 MB.")
    rows = read_csv(content, form["kind"])
    return run_import(form["kind"], rows, current_user(), filename, form["dry_run"])


def _job_dict(job: ImportJob, author: str | None) -> dict:
    return {
        **{c.key: getattr(job, c.key) for c in sa.inspect(ImportJob).column_attrs},
        "started_by_name": author,
    }


@blp.route("")
@blp.doc(**AUTH_DOC)
@blp.response(200, ImportJobSchema(many=True))
@admin_required
def history():
    """The latest 50 imports"""
    rows = db.session.execute(
        sa.select(ImportJob, User.display_name)
        .outerjoin(User, User.id == ImportJob.started_by)
        .order_by(ImportJob.started_at.desc(), ImportJob.id.desc())
        .limit(50)
    ).all()
    return [_job_dict(job, author) for job, author in rows]


@blp.route("/<int:job_id>")
@blp.doc(**AUTH_DOC)
@blp.response(200, ImportJobSchema)
@admin_required
def get_job(job_id):
    """One import, with its error list"""
    row = db.session.execute(
        sa.select(ImportJob, User.display_name)
        .outerjoin(User, User.id == ImportJob.started_by)
        .where(ImportJob.id == job_id)
    ).first()
    if row is None:
        raise APIError(404, "not_found", "Import not found.")
    return _job_dict(*row)

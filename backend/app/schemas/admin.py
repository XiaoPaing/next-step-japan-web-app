"""Admin input rules for each kind of catalog data (HLD M9).

Each schema is used three ways:
  load   check what an admin sends (required fields, allowed codes, URL format...)
  dump   turn a database row into JSON, so old and new values can be compared
  store  change proposals keep values in this JSON form; approving loads them back

Empty strings from forms become null, and text is trimmed.
"""

from marshmallow import Schema, ValidationError, fields, pre_load, validate, validates_schema

from app.codes import DEGREES, FIELDS
from app.models.enums import (
    AmountType,
    EjuSubject,
    ExamType,
    Ownership,
    ProviderType,
    SchoolType,
)
from app.prefectures import PREFECTURE_CODES
from app.schemas.fields import JlptLevel
from app.timeutil import JST

SLUG = validate.Regexp(
    r"^[a-z0-9]+(?:-[a-z0-9]+)*$", error="Use lower-case letters, numbers and - only."
)


def one_of(values):
    return validate.OneOf(sorted(getattr(v, "value", v) for v in values))


def Text(max_length: int | None = None, required: bool = False, **kw):  # noqa: N802
    rules = [validate.Length(min=1 if required else 0, max=max_length)] if max_length else []
    return fields.String(required=required, allow_none=not required, validate=rules, **kw)


def Link(**kw):  # noqa: N802
    # Only web addresses: no javascript:, data: or ftp: links (security pass).
    return fields.Url(
        allow_none=True, schemes={"http", "https"}, validate=validate.Length(max=500), **kw
    )


def Money(**kw):  # noqa: N802
    return fields.Integer(allow_none=True, validate=validate.Range(min=0), **kw)


def CodeList(values, **kw):  # noqa: N802
    return fields.List(fields.String(validate=one_of(values)), **kw)


class AdminSchema(Schema):
    @pre_load
    def clean(self, data, **kwargs):
        """'' -> None and trimmed text, so an empty form box clears the value."""
        if not isinstance(data, dict):
            return data
        cleaned = {}
        for key, value in data.items():
            if isinstance(value, str):
                value = value.strip()
                if value == "":
                    value = None
            cleaned[key] = value
        return cleaned


def _date_order(data: dict, start: str, end: str):
    if data.get(start) and data.get(end) and data[end] < data[start]:
        raise ValidationError(f"Must be on or after {start}.", end)


# ---------- Schools and campuses ----------


class SchoolAdminSchema(AdminSchema):
    slug = fields.String(required=True, validate=[validate.Length(min=2, max=60), SLUG])
    type = fields.String(required=True, validate=one_of(SchoolType))
    name_ja = Text(200, required=True)
    name_en = Text(200)
    ownership = fields.String(required=True, validate=one_of(Ownership))
    prefecture = fields.String(required=True, validate=one_of(PREFECTURE_CODES))
    city_ja = Text(100)
    city_en = Text(100)
    website = Link()
    intl_student_page = Link()
    description_ja = Text()
    description_en = Text()
    eju_required = fields.Boolean()
    has_english_program = fields.Boolean()
    has_dormitory = fields.Boolean()
    emblem_url = Link()
    photo_url = Link()
    photo_credit = Text(200)
    source_url = Link()


class CampusAdminSchema(AdminSchema):
    name_ja = Text(100, required=True)
    name_en = Text(100)
    prefecture = fields.String(allow_none=True, validate=one_of(PREFECTURE_CODES))
    city_ja = Text(100)
    city_en = Text(100)
    address_ja = Text(300)
    sort_order = fields.Integer(validate=validate.Range(min=0, max=999))


# ---------- Majors and admission routes ----------


class MajorAdminSchema(AdminSchema):
    code = fields.String(required=True, validate=[validate.Length(min=1, max=60), SLUG])
    campus_id = fields.Integer(allow_none=True)
    faculty_ja = Text(200)
    faculty_en = Text(200)
    name_ja = Text(200, required=True)
    name_en = Text(200)
    field = fields.String(required=True, validate=one_of(FIELDS))
    degree = fields.String(allow_none=True, validate=one_of(DEGREES))
    duration_years = fields.Integer(allow_none=True, validate=validate.Range(min=1, max=8))
    capacity = fields.Integer(allow_none=True, validate=validate.Range(min=0))
    capacity_whole_faculty = fields.Boolean()
    intl_quota = fields.Integer(allow_none=True, validate=validate.Range(min=0))
    intl_quota_few = fields.Boolean()
    intl_quota_whole_faculty = fields.Boolean()
    tuition_yearly = Money()
    entrance_fee = Money()
    eju_required = fields.Boolean()
    description_ja = Text()
    description_en = Text()
    source_url = Link()


class AdmissionAdminSchema(AdminSchema):
    year = fields.Integer(required=True, validate=validate.Range(min=2020, max=2100))
    name_ja = Text(200)
    name_en = Text(200)
    exam_types = CodeList(ExamType)
    eju_required = fields.Boolean()
    eju_subjects = CodeList(EjuSubject)
    jlpt_min_level = JlptLevel(allow_none=True)
    application_start = fields.Date(allow_none=True)
    application_end = fields.Date(allow_none=True)
    exam_date = fields.Date(allow_none=True)
    result_date = fields.Date(allow_none=True)
    source_url = Link()

    @validates_schema
    def check_dates(self, data, **kwargs):
        _date_order(data, "application_start", "application_end")


# ---------- Open campus events ----------


class EventAdminSchema(AdminSchema):
    campus_id = fields.Integer(allow_none=True)
    title_ja = Text(200, required=True)
    title_en = Text(200)
    # Times without a time zone are read as Japan time.
    start_at = fields.AwareDateTime(required=True, default_timezone=JST)
    end_at = fields.AwareDateTime(allow_none=True, default_timezone=JST)
    place_ja = Text(200)
    place_en = Text(200)
    is_online = fields.Boolean()
    for_international = fields.Boolean()
    reservation_url = Link()
    source_url = Link()

    @validates_schema
    def check_times(self, data, **kwargs):
        _date_order(data, "start_at", "end_at")


# ---------- Scholarships ----------


class ScholarshipAdminSchema(AdminSchema):
    slug = fields.String(required=True, validate=[validate.Length(min=2, max=60), SLUG])
    name_ja = Text(200, required=True)
    name_en = Text(200)
    provider_ja = Text(200, required=True)
    provider_en = Text(200)
    provider_type = fields.String(required=True, validate=one_of(ProviderType))
    amount_type = fields.String(required=True, validate=one_of(AmountType))
    amount = Money()
    reduction_rate = fields.Integer(allow_none=True, validate=validate.Range(min=1, max=100))
    period_ja = Text(100)
    period_en = Text(100)
    language_school_ok = fields.Boolean()
    apply_before_entry = fields.Boolean()
    can_combine = fields.Boolean()
    jlpt_min_level = JlptLevel(allow_none=True)
    tags_en = fields.List(fields.String(validate=validate.Length(min=1, max=50)))
    tags_ja = fields.List(fields.String(validate=validate.Length(min=1, max=50)))
    # Which schools it is for (scholarship_schools table)
    school_ids = fields.List(fields.Integer())
    description_ja = Text()
    description_en = Text()
    application_start = fields.Date(allow_none=True)
    application_end = fields.Date(allow_none=True)
    url = Link()
    source_url = Link()

    @validates_schema
    def check_dates(self, data, **kwargs):
        _date_order(data, "application_start", "application_end")


# ---------- Responses ----------


class RecordInfo(Schema):
    """Fields every admin record has besides its editable ones."""

    id = fields.Integer(dump_only=True)
    status = fields.String(dump_only=True)
    last_verified_at = fields.DateTime(dump_only=True, allow_none=True)
    updated_at = fields.DateTime(dump_only=True)
    # Unreviewed changes: {"tuition_yearly": 1200000}
    pending = fields.Dict(dump_only=True)


class CampusOut(CampusAdminSchema):
    id = fields.Integer(dump_only=True)


class MajorRow(Schema):
    id = fields.Integer()
    code = fields.String()
    name_ja = fields.String()
    name_en = fields.String(allow_none=True)
    campus = fields.Nested(CampusOut, allow_none=True)
    status = fields.String()
    pending_count = fields.Integer()


class EventRow(Schema):
    id = fields.Integer()
    title_ja = fields.String()
    title_en = fields.String(allow_none=True)
    start_at = fields.DateTime()
    status = fields.String()
    pending_count = fields.Integer()


class SchoolAdminOut(SchoolAdminSchema, RecordInfo):
    campuses = fields.List(fields.Nested(CampusOut), dump_only=True)
    majors = fields.List(fields.Nested(MajorRow), dump_only=True)
    events = fields.List(fields.Nested(EventRow), dump_only=True)


class AdmissionAdminOut(AdmissionAdminSchema, RecordInfo):
    major_id = fields.Integer(dump_only=True)


class AdminSchoolRef(Schema):
    id = fields.Integer()
    slug = fields.String()
    name_ja = fields.String()
    name_en = fields.String(allow_none=True)


class MajorAdminOut(MajorAdminSchema, RecordInfo):
    school = fields.Nested(AdminSchoolRef, dump_only=True)
    campuses = fields.List(fields.Nested(CampusOut), dump_only=True)  # the school's campuses
    admissions = fields.List(fields.Nested(AdmissionAdminOut), dump_only=True)


class EventAdminOut(EventAdminSchema, RecordInfo):
    school = fields.Nested(AdminSchoolRef, dump_only=True)
    campuses = fields.List(fields.Nested(CampusOut), dump_only=True)


class ScholarshipAdminOut(ScholarshipAdminSchema, RecordInfo):
    pass


class SaveResultSchema(Schema):
    """What happened when an admin saved."""

    applied = fields.Boolean(
        metadata={"description": "True: saved directly (a draft). False: sent to review."}
    )
    changed_fields = fields.List(fields.String())
    change_set_id = fields.String(allow_none=True)


class ListArgs(Schema):
    q = fields.String(validate=validate.Length(max=100))
    status = fields.String(validate=validate.OneOf(["draft", "published", "archived"]))
    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    per_page = fields.Integer(load_default=50, validate=validate.Range(min=1, max=100))


class SchoolListRow(Schema):
    id = fields.Integer()
    slug = fields.String()
    type = fields.String()
    name_ja = fields.String()
    name_en = fields.String(allow_none=True)
    prefecture = fields.String()
    status = fields.String()
    majors_count = fields.Integer()
    pending_count = fields.Integer()
    last_verified_at = fields.DateTime(allow_none=True)
    updated_at = fields.DateTime()


class ScholarshipListRow(Schema):
    id = fields.Integer()
    slug = fields.String()
    name_ja = fields.String()
    name_en = fields.String(allow_none=True)
    provider_type = fields.String()
    status = fields.String()
    pending_count = fields.Integer()
    application_end = fields.Date(allow_none=True)
    updated_at = fields.DateTime()


class ProposalRow(Schema):
    id = fields.Integer()
    change_set_id = fields.String()
    target_table = fields.String()
    target_id = fields.Integer()
    target_label = fields.String(metadata={"description": "e.g. the school's name"})
    field = fields.String()
    old_value = fields.Raw(allow_none=True)
    new_value = fields.Raw(allow_none=True)
    source = fields.String()
    evidence_url = fields.String(
        allow_none=True, metadata={"description": "Page where the new value can be checked"}
    )
    status = fields.String()
    created_by_name = fields.String(allow_none=True)
    created_at = fields.DateTime()
    current_value = fields.Raw(allow_none=True, metadata={"description": "Live value now"})
    reviewed_at = fields.DateTime(allow_none=True)


class SummarySchema(Schema):
    open_reports = fields.Integer(metadata={"description": "Reported comments to decide"})
    draft_hot_topics = fields.Integer(metadata={"description": "Today's unchecked topics"})
    pending_proposals = fields.Integer()
    draft_schools = fields.Integer()
    draft_scholarships = fields.Integer()


class ProposalListArgs(Schema):
    status = fields.String(
        load_default="pending", validate=validate.OneOf(["pending", "approved", "rejected"])
    )


class ApproveSchema(Schema):
    new_value = fields.Raw(
        allow_none=True,
        metadata={"description": "Optional: a corrected value to approve instead"},
    )


class BulkIdsSchema(Schema):
    ids = fields.List(fields.Integer(), required=True, validate=validate.Length(min=1, max=500))


class PublishSchema(Schema):
    include_children = fields.Boolean(
        load_default=False,
        metadata={"description": "Schools: also draft majors, routes, events. Majors: routes."},
    )


class PublishResultSchema(Schema):
    change_set_id = fields.String(allow_none=True)
    proposals = fields.Integer()

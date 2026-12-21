"""Request filters and response shapes for the public catalog (HLD M2, §9).

Every text has both _ja and _en; the frontend shows the one for the current
language (and Japanese with a "JA only" label when _en is empty).
"""

from marshmallow import Schema, fields, validate

from app.codes import FIELDS, REGIONS
from app.models.enums import ExamType, Ownership, ProviderType, SchoolType
from app.pagination import PaginationArgs, paged_schema
from app.prefectures import PREFECTURE_CODES
from app.schemas.fields import JlptLevel


def choices(values) -> validate.OneOf:
    return validate.OneOf([getattr(v, "value", v) for v in values])


def MultiChoice(values, **kwargs):  # noqa: N802
    """A filter that can be given several times: ?type=university&type=vocational"""
    return fields.List(fields.String(validate=choices(values)), load_default=list, **kwargs)


# ---------- Shared pieces ----------


class PublicInfoSchema(Schema):
    """ "Last checked: YYYY-MM-DD" + official page, shown on every record (HLD §8)."""

    last_verified_at = fields.DateTime(allow_none=True)
    source_url = fields.String(allow_none=True)


class CampusSchema(Schema):
    id = fields.Integer()
    name_ja = fields.String()
    name_en = fields.String(allow_none=True)
    prefecture = fields.String(allow_none=True)
    city_ja = fields.String(allow_none=True)
    city_en = fields.String(allow_none=True)


class SchoolRefSchema(Schema):
    """A short school reference, used inside majors, events and scholarships."""

    id = fields.Integer()
    slug = fields.String()
    type = fields.String()
    name_ja = fields.String()
    name_en = fields.String(allow_none=True)
    prefecture = fields.String()


class EventSchema(PublicInfoSchema):
    id = fields.Integer()
    title_ja = fields.String()
    title_en = fields.String(allow_none=True)
    start_at = fields.DateTime()
    end_at = fields.DateTime(allow_none=True)
    place_ja = fields.String(allow_none=True)
    place_en = fields.String(allow_none=True)
    is_online = fields.Boolean()
    for_international = fields.Boolean()
    reservation_url = fields.String(allow_none=True)


# ---------- Schools ----------


class SchoolSearchArgs(PaginationArgs):
    q = fields.String(
        validate=validate.Length(max=100),
        metadata={"description": "School or major name, English or 日本語. Typos are OK."},
    )
    type = MultiChoice(SchoolType)
    prefecture = MultiChoice(PREFECTURE_CODES)
    region = MultiChoice(REGIONS)
    field = MultiChoice(FIELDS)
    exam_type = MultiChoice(ExamType)
    jlpt = JlptLevel(
        metadata={"description": "The student's JLPT level. Shows majors that accept it."}
    )
    tuition_max = fields.Integer(validate=validate.Range(min=0), metadata={"example": 1000000})
    no_eju = fields.Boolean(
        load_default=False, metadata={"description": "Only majors with a route without EJU."}
    )
    sort = fields.String(load_default="deadline", validate=choices(["deadline", "tuition", "name"]))


class SchoolCardSchema(SchoolRefSchema, PublicInfoSchema):
    """One result card on the search page (design p.6)."""

    ownership = fields.String()
    city_ja = fields.String(allow_none=True)
    city_en = fields.String(allow_none=True)
    has_english_program = fields.Boolean()
    has_dormitory = fields.Boolean()
    emblem_url = fields.String(allow_none=True)
    # Worked out from the majors that match the filters:
    majors_count = fields.Integer()
    tuition_min = fields.Integer(allow_none=True, metadata={"description": "Yen per year"})
    next_deadline = fields.Date(allow_none=True)
    next_open_campus = fields.DateTime(allow_none=True)
    jlpt_easiest = JlptLevel(
        allow_none=True, metadata={"description": "Easiest JLPT level any route accepts"}
    )
    eju_required = fields.Boolean(
        allow_none=True,
        metadata={
            "description": "True: EJU needed (ticked by an admin, or every matching route "
            "needs it). False: a route without EJU exists. null: not known yet."
        },
    )


SchoolPageSchema = paged_schema(SchoolCardSchema, "SchoolPage")


class MajorSummarySchema(PublicInfoSchema):
    id = fields.Integer()
    code = fields.String()
    faculty_ja = fields.String(allow_none=True)
    faculty_en = fields.String(allow_none=True)
    name_ja = fields.String()
    name_en = fields.String(allow_none=True)
    field = fields.String()
    degree = fields.String(allow_none=True)
    duration_years = fields.Integer(allow_none=True)
    capacity = fields.Integer(allow_none=True)
    capacity_whole_faculty = fields.Boolean()
    intl_quota = fields.Integer(allow_none=True)
    intl_quota_few = fields.Boolean(metadata={"description": "若干名 (a few), no number"})
    intl_quota_whole_faculty = fields.Boolean()
    tuition_yearly = fields.Integer(allow_none=True)
    entrance_fee = fields.Integer(allow_none=True)
    campus = fields.Nested(CampusSchema, allow_none=True)


class ScholarshipSummarySchema(Schema):
    id = fields.Integer()
    slug = fields.String()
    name_ja = fields.String()
    name_en = fields.String(allow_none=True)
    provider_type = fields.String()
    amount_type = fields.String()
    amount = fields.Integer(allow_none=True)
    reduction_rate = fields.Integer(allow_none=True)
    period_ja = fields.String(allow_none=True)
    period_en = fields.String(allow_none=True)
    application_end = fields.Date(allow_none=True)


class SchoolDetailSchema(SchoolCardSchema):
    """The school page (design p.7)."""

    website = fields.String(allow_none=True)
    intl_student_page = fields.String(allow_none=True)
    description_ja = fields.String(allow_none=True)
    description_en = fields.String(allow_none=True)
    photo_url = fields.String(allow_none=True)
    photo_credit = fields.String(allow_none=True)
    campuses = fields.List(fields.Nested(CampusSchema))
    majors = fields.List(fields.Nested(MajorSummarySchema))
    upcoming_events = fields.List(fields.Nested(EventSchema))
    scholarships = fields.List(fields.Nested(ScholarshipSummarySchema))


# ---------- Majors ----------


class AdmissionSchema(PublicInfoSchema):
    id = fields.Integer()
    year = fields.Integer()
    name_ja = fields.String(allow_none=True)
    name_en = fields.String(allow_none=True)
    exam_types = fields.List(fields.String())
    eju_required = fields.Boolean()
    eju_subjects = fields.List(fields.String())
    jlpt_min_level = JlptLevel(allow_none=True)
    application_start = fields.Date(allow_none=True)
    application_end = fields.Date(allow_none=True)
    exam_date = fields.Date(allow_none=True)
    result_date = fields.Date(allow_none=True)
    details_json = fields.Dict()


class MajorDetailSchema(MajorSummarySchema):
    eju_required = fields.Boolean(
        metadata={"description": "An admin ticked EJU required on this major or its school"}
    )
    description_ja = fields.String(allow_none=True)
    description_en = fields.String(allow_none=True)
    school = fields.Nested(SchoolRefSchema)
    admissions = fields.List(fields.Nested(AdmissionSchema))


# ---------- Scholarships ----------


class ScholarshipSearchArgs(PaginationArgs):
    q = fields.String(validate=validate.Length(max=100))
    provider_type = MultiChoice(ProviderType)
    language_school_ok = fields.Boolean(load_default=False)
    apply_before_entry = fields.Boolean(load_default=False)
    can_combine = fields.Boolean(load_default=False)
    amount_min = fields.Integer(
        validate=validate.Range(min=0),
        metadata={"description": "Minimum yen per month (yearly amounts count as amount / 12)"},
    )
    school = fields.Integer(metadata={"description": "Only scholarships for this school id"})
    sort = fields.String(load_default="deadline", validate=choices(["deadline", "amount", "name"]))


class ScholarshipCardSchema(ScholarshipSummarySchema, PublicInfoSchema):
    """One card on the scholarships page (design p.10)."""

    provider_ja = fields.String()
    provider_en = fields.String(allow_none=True)
    language_school_ok = fields.Boolean()
    apply_before_entry = fields.Boolean()
    can_combine = fields.Boolean()
    jlpt_min_level = JlptLevel(allow_none=True)
    tags_en = fields.List(fields.String())
    tags_ja = fields.List(fields.String())
    application_start = fields.Date(allow_none=True)


ScholarshipPageSchema = paged_schema(ScholarshipCardSchema, "ScholarshipPage")


class ScholarshipDetailSchema(ScholarshipCardSchema):
    description_ja = fields.String(allow_none=True)
    description_en = fields.String(allow_none=True)
    eligibility_json = fields.Dict()
    url = fields.String(allow_none=True)
    schools = fields.List(fields.Nested(SchoolRefSchema))


# ---------- Meta ----------


class PrefectureSchema(Schema):
    code = fields.String()
    name_en = fields.String()
    name_ja = fields.String()
    region = fields.String()


class MetaSchema(Schema):
    prefectures = fields.List(fields.Nested(PrefectureSchema))
    regions = fields.List(fields.String())
    fields_ = fields.List(fields.String(), data_key="fields")
    school_types = fields.List(fields.String())
    ownerships = fields.List(fields.String())
    exam_types = fields.List(fields.String())
    provider_types = fields.List(fields.String())


OWNERSHIPS = [o.value for o in Ownership]

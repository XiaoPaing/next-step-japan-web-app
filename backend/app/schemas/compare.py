from marshmallow import Schema, ValidationError, fields, validate

from app.models.enums import CompareTarget
from app.schemas.catalog import SchoolRefSchema
from app.schemas.fields import JlptLevel

TARGETS = [t.value for t in CompareTarget]


class IdList(fields.Field):
    """ "1,2,3" in the address -> [1, 2, 3]"""

    def _deserialize(self, value, attr, data, **kwargs):
        try:
            ids = [int(part) for part in str(value).split(",") if part.strip()]
        except ValueError as error:
            raise ValidationError("Use numbers separated by commas, e.g. 1,2,3.") from error
        if any(i < 1 for i in ids):
            raise ValidationError("Ids are positive numbers.")
        return ids


class CompareArgs(Schema):
    type = fields.String(required=True, validate=validate.OneOf(TARGETS))
    ids = IdList(required=True, metadata={"description": "Up to 3, e.g. 1,2,3"})


class CompareListsSchema(Schema):
    school = fields.List(fields.Integer())
    major = fields.List(fields.Integer())


class SaveCompareListSchema(Schema):
    target_ids = fields.List(fields.Integer(validate=validate.Range(min=1)), required=True)


class CompareSchoolSchema(SchoolRefSchema):
    city_ja = fields.String(allow_none=True)
    city_en = fields.String(allow_none=True)
    ownership = fields.String()
    emblem_url = fields.String(allow_none=True, metadata={"description": "School logo"})


class NextOpenCampusSchema(Schema):
    start_at = fields.DateTime()
    is_online = fields.Boolean()


class CompareItemSchema(Schema):
    """One column of the compare table. Unknown values are null ("No data")."""

    id = fields.Integer()
    name_ja = fields.String()
    name_en = fields.String(allow_none=True)
    school = fields.Nested(CompareSchoolSchema)
    tuition = fields.Integer(
        allow_none=True, metadata={"description": "Yen per year (schools: the lowest)"}
    )
    entrance_fee = fields.Integer(allow_none=True)
    capacity = fields.Integer(allow_none=True, metadata={"description": "Majors"})
    capacity_whole_faculty = fields.Boolean(metadata={"description": "Majors"})
    intl_quota = fields.Integer(allow_none=True, metadata={"description": "Majors"})
    intl_quota_few = fields.Boolean(metadata={"description": "Majors: 若干名 (a few)"})
    intl_quota_whole_faculty = fields.Boolean(metadata={"description": "Majors"})
    majors_count = fields.Integer(metadata={"description": "Schools"})
    exam_types = fields.List(fields.String())
    jlpt_easiest = JlptLevel(allow_none=True)
    eju = fields.String(
        allow_none=True,
        metadata={"description": "required / not_required / some (routes differ) / null"},
    )
    next_deadline = fields.Date(allow_none=True)
    next_open_campus = fields.Nested(NextOpenCampusSchema, allow_none=True)
    has_english_program = fields.Boolean(metadata={"description": "Schools"})
    has_dormitory = fields.Boolean(metadata={"description": "Schools"})
    last_verified_at = fields.DateTime(allow_none=True)


class CompareResultSchema(Schema):
    type = fields.String()
    items = fields.List(fields.Nested(CompareItemSchema))
    missing = fields.List(
        fields.Integer(), metadata={"description": "Ids that are not (or no longer) published"}
    )

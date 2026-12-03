from marshmallow import Schema, fields, validate

from app.schemas.catalog import CampusSchema, EventSchema, SchoolRefSchema


class CalendarArgs(Schema):
    from_ = fields.Date(
        required=True, data_key="from", metadata={"description": "First day (Japan date)"}
    )
    to = fields.Date(required=True, metadata={"description": "Last day, included (max 100 days)"})
    mine = fields.Boolean(
        load_default=False,
        metadata={"description": "Only my favorites (schools, majors, events). Needs sign-in."},
    )


class LangArgs(Schema):
    lang = fields.String(load_default="en", validate=validate.OneOf(["en", "ja"]))


class SchoolLinkSchema(SchoolRefSchema):
    website = fields.String(allow_none=True)


class CalendarEventSchema(EventSchema):
    school = fields.Nested(SchoolLinkSchema)
    campus = fields.Nested(CampusSchema, allow_none=True)


class MajorRefSchema(Schema):
    id = fields.Integer()
    name_ja = fields.String()
    name_en = fields.String(allow_none=True)


class CalendarDeadlineSchema(Schema):
    id = fields.Integer(metadata={"description": "The admission route id"})
    date = fields.Date(attribute="application_end")
    name_ja = fields.String(allow_none=True, metadata={"description": "Route name"})
    name_en = fields.String(allow_none=True)
    major = fields.Nested(MajorRefSchema)
    school = fields.Function(lambda a: SchoolLinkSchema().dump(a.major.school))
    source_url = fields.String(allow_none=True)


class CalendarSchema(Schema):
    events = fields.List(fields.Nested(CalendarEventSchema))
    deadlines = fields.List(fields.Nested(CalendarDeadlineSchema))


class FeedSchema(Schema):
    token = fields.String(
        metadata={"description": "Feed address: /api/v1/calendar/{token}.ics — keep it secret"}
    )

from marshmallow import Schema, fields, validate

from app.models.enums import FavoriteTarget
from app.schemas.catalog import SchoolRefSchema

TARGETS = [t.value for t in FavoriteTarget]


class AddFavoriteSchema(Schema):
    target_type = fields.String(required=True, validate=validate.OneOf(TARGETS))
    target_id = fields.Integer(required=True, validate=validate.Range(min=1))


class FavoriteListArgs(Schema):
    type = fields.String(validate=validate.OneOf(TARGETS))


class FavoriteKeySchema(Schema):
    """Just enough to fill the heart buttons: which things are favorited, under which id."""

    id = fields.Integer()
    target_type = fields.String()
    target_id = fields.Integer()


class FavoriteItemSchema(Schema):
    """A short summary of the favorited thing. Fields that don't apply are left out."""

    name_ja = fields.String()
    name_en = fields.String(allow_none=True)
    school = fields.Nested(SchoolRefSchema, metadata={"description": "The school (or its school)"})
    city_ja = fields.String(allow_none=True)
    city_en = fields.String(allow_none=True)
    slug = fields.String(metadata={"description": "Scholarships"})
    provider_ja = fields.String()
    provider_en = fields.String(allow_none=True)
    provider_type = fields.String()
    amount_type = fields.String()
    amount = fields.Integer(allow_none=True)
    reduction_rate = fields.Integer(allow_none=True)
    next_open_campus = fields.DateTime(allow_none=True)
    next_deadline = fields.Date(allow_none=True)
    start_at = fields.DateTime(metadata={"description": "Events"})
    end_at = fields.DateTime(allow_none=True)
    is_online = fields.Boolean()


class FavoriteSchema(FavoriteKeySchema):
    created_at = fields.DateTime()
    item = fields.Nested(
        FavoriteItemSchema,
        allow_none=True,
        metadata={"description": "null when the thing is no longer published"},
    )

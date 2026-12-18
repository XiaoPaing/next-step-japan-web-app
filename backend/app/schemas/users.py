"""Request and response shapes for sign-in and the user's own profile.

marshmallow schemas check what comes in (e.g. "is this a valid email?") and
decide what goes out (e.g. never the password hash). Swagger shows them too.
"""

from marshmallow import Schema, fields, pre_load, validate

from app.models.enums import Lang
from app.schemas.fields import JlptLevel
from app.security import MIN_PASSWORD_LENGTH, normalize_text

LANG_CHOICES = [lang.value for lang in Lang]


def Password(**kwargs):  # noqa: N802  (reads like a field type)
    return fields.String(
        validate=validate.Length(min=MIN_PASSWORD_LENGTH, max=128),
        load_only=True,
        metadata={"example": "my-secret-pass"},
        **kwargs,
    )


def DisplayName(**kwargs):  # noqa: N802
    return fields.String(validate=validate.Length(min=1, max=50), **kwargs)


class NormalizeEmailMixin:
    """Trim spaces, turn full-width letters into normal ones (Japanese keyboard) and
    lower-case the email BEFORE it is checked and saved."""

    @pre_load
    def normalize_email(self, data, **kwargs):
        if isinstance(data, dict) and isinstance(data.get("email"), str):
            data = {**data, "email": normalize_text(data["email"]).strip().lower()}
        return data


# ---------- Responses ----------


class UserSchema(Schema):
    id = fields.Integer()
    email = fields.Email()
    display_name = fields.String()
    role = fields.String(metadata={"example": "student"})
    preferred_lang = fields.String(metadata={"example": "en"})
    jlpt_level = JlptLevel(metadata={"example": "N2"})
    email_verified = fields.Boolean()
    created_at = fields.DateTime()


class AuthResponseSchema(Schema):
    access_token = fields.String(
        metadata={"description": "Send as 'Authorization: Bearer <token>'. Valid 15 minutes."}
    )
    user = fields.Nested(UserSchema)


class MessageSchema(Schema):
    message = fields.String()


# ---------- Requests ----------


class RegisterSchema(NormalizeEmailMixin, Schema):
    email = fields.Email(required=True, validate=validate.Length(max=254))
    password = Password(required=True)
    display_name = DisplayName(required=True)
    preferred_lang = fields.String(load_default="en", validate=validate.OneOf(LANG_CHOICES))
    agree_privacy = fields.Boolean(
        required=True,
        validate=validate.Equal(True, error="You must agree to the privacy policy."),
    )


class LoginSchema(NormalizeEmailMixin, Schema):
    email = fields.Email(required=True)
    password = fields.String(required=True, load_only=True)


class TokenSchema(Schema):
    token = fields.String(required=True, validate=validate.Length(min=1))


class PasswordResetRequestSchema(NormalizeEmailMixin, Schema):
    email = fields.Email(required=True)


class PasswordResetConfirmSchema(Schema):
    token = fields.String(required=True, validate=validate.Length(min=1))
    password = Password(required=True)


class UpdateMeSchema(Schema):
    display_name = DisplayName()
    preferred_lang = fields.String(validate=validate.OneOf(LANG_CHOICES))
    jlpt_level = JlptLevel(allow_none=True, metadata={"example": "N2"})

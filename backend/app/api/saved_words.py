"""My saved words (HLD M6, step 3.2). Signed-in users only.

GET    /api/v1/me/saved-words          my saved words, newest first
POST   /api/v1/me/saved-words          {jp_item_id} or {hot_topic_vocab_id}
                                       -> 201 new, 200 already saved
DELETE /api/v1/me/saved-words/{id}     remove one
"""

from flask_smorest import Blueprint
from marshmallow import Schema, ValidationError, fields, validate, validates_schema

from app import saved_words
from app.auth import AUTH_DOC, current_user, login_required
from app.schemas.fields import JlptLevel

blp = Blueprint(
    "saved_words", __name__, url_prefix="/api/v1/me/saved-words", description="My saved words"
)


class SaveWordSchema(Schema):
    jp_item_id = fields.Integer(validate=validate.Range(min=1))
    hot_topic_vocab_id = fields.Integer(validate=validate.Range(min=1))

    @validates_schema
    def exactly_one(self, data, **kwargs):
        if ("jp_item_id" in data) == ("hot_topic_vocab_id" in data):
            raise ValidationError("Send either jp_item_id or hot_topic_vocab_id.")


class SavedWordSchema(Schema):
    id = fields.Integer()
    word = fields.String()
    reading = fields.String()
    meaning_en = fields.String(allow_none=True)
    jlpt_level = JlptLevel(allow_none=True)
    source = fields.String(metadata={"description": "study or hot_topic"})
    from_topic_title = fields.String(allow_none=True)
    from_date = fields.Date(allow_none=True)
    jp_item_id = fields.Integer(allow_none=True)
    saved_at = fields.DateTime()


@blp.route("", methods=["GET"])
@blp.doc(**AUTH_DOC)
@blp.response(200, SavedWordSchema(many=True))
@login_required
def list_saved_words():
    """My saved words, newest first"""
    return saved_words.my_words(current_user())


@blp.route("", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(SaveWordSchema)
@blp.response(201, SavedWordSchema)
@blp.alt_response(200, schema=SavedWordSchema, description="It was already saved")
@login_required
def save_word(data):
    """Save a word or kanji from the study list, or a word from a hot topic"""
    saved, created = saved_words.save(current_user(), **data)
    return saved, 201 if created else 200


@blp.route("/<int:saved_id>", methods=["DELETE"])
@blp.doc(**AUTH_DOC)
@blp.response(204)
@login_required
def remove_saved_word(saved_id: int):
    """Remove one of my saved words"""
    saved_words.remove(current_user(), saved_id)

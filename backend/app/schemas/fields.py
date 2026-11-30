"""Shared marshmallow fields."""

from marshmallow import ValidationError, fields


class JlptLevel(fields.Field):
    """JLPT level: stored as 1-5 in the database, shown as "N1"-"N5" in the API."""

    def _serialize(self, value, attr, obj, **kwargs):
        return None if value is None else f"N{value}"

    def _deserialize(self, value, attr, data, **kwargs):
        if value is None or value == "":
            return None
        text = str(value).strip().upper()
        if len(text) == 2 and text[0] == "N" and text[1] in "12345":
            return int(text[1])
        raise ValidationError('Use "N1", "N2", "N3", "N4" or "N5".')

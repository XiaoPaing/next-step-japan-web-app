"""GET /api/v1/meta: the lists the frontend needs to build its filters
(prefectures with regions, fields, school types, ...). The frontend translates
each code with en.json / ja.json.
"""

from flask_smorest import Blueprint

from app.codes import FIELDS, REGIONS
from app.models.enums import ExamType, ProviderType, SchoolType
from app.prefectures import PREFECTURES
from app.schemas.catalog import OWNERSHIPS, MetaSchema

blp = Blueprint("meta", __name__, url_prefix="/api/v1/meta", description="Filter lists")


@blp.route("")
@blp.response(200, MetaSchema)
def get_meta():
    """Codes for filters: prefectures, regions, fields, school types..."""
    return {
        "prefectures": [
            {"code": code, "name_en": en, "name_ja": ja, "region": region}
            for code, en, ja, region in PREFECTURES
        ],
        "regions": REGIONS,
        "fields_": FIELDS,
        "school_types": [t.value for t in SchoolType],
        "ownerships": OWNERSHIPS,
        "exam_types": [t.value for t in ExamType],
        "provider_types": [t.value for t in ProviderType],
    }

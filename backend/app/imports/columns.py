"""The columns of each CSV template (data/templates/*.csv) and how to read them.

This list is the single source for the importer and for the downloadable
templates. A test checks that data/templates/*.csv has exactly these columns.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Col:
    name: str
    # How the text in the cell is read:
    #   text, int, bool, date, datetime, list (a;b;c), jlpt (N1..N5)
    kind: str = "text"
    required: bool = False


COLUMNS: dict[str, list[Col]] = {
    "schools": [
        Col("slug", required=True),
        Col("type", required=True),
        Col("name_ja", required=True),
        Col("name_en"),
        Col("ownership", required=True),
        Col("prefecture", required=True),
        Col("city_ja"),
        Col("city_en"),
        Col("website"),
        Col("intl_student_page"),
        Col("description_en"),
        Col("description_ja"),
        Col("eju_required", "bool"),
        Col("has_english_program", "bool"),
        Col("has_dormitory", "bool"),
        Col("photo_url"),
        Col("photo_credit"),
        Col("emblem_url"),
        Col("source_url"),
    ],
    "campuses": [
        Col("school_slug", required=True),
        Col("name_ja", required=True),
        Col("name_en"),
        Col("prefecture"),
        Col("city_ja"),
        Col("city_en"),
        Col("address_ja"),
    ],
    "majors": [
        Col("school_slug", required=True),
        Col("code", required=True),
        Col("campus_name_ja"),
        Col("faculty_ja"),
        Col("faculty_en"),
        Col("name_ja", required=True),
        Col("name_en"),
        Col("field", required=True),
        Col("degree"),
        Col("duration_years", "int"),
        Col("capacity", "int"),
        Col("capacity_whole_faculty", "bool"),
        Col("intl_quota", "int"),
        Col("intl_quota_whole_faculty", "bool"),
        Col("intl_quota_few", "bool"),
        Col("tuition_yearly", "int"),
        Col("entrance_fee", "int"),
        Col("eju_required", "bool"),
        Col("description_en"),
        Col("description_ja"),
        Col("source_url"),
    ],
    "admissions": [
        Col("school_slug", required=True),
        Col("major_code", required=True),
        Col("year", "int", required=True),
        Col("name_ja"),
        Col("name_en"),
        Col("exam_types", "list"),
        Col("eju_required", "bool"),
        Col("eju_subjects", "list"),
        Col("jlpt_min_level", "jlpt"),
        Col("application_start", "date"),
        Col("application_end", "date"),
        Col("exam_date", "date"),
        Col("result_date", "date"),
        Col("source_url"),
    ],
    "scholarships": [
        Col("slug", required=True),
        Col("name_ja", required=True),
        Col("name_en"),
        Col("provider_ja", required=True),
        Col("provider_en"),
        Col("provider_type", required=True),
        Col("amount_type", required=True),
        Col("amount", "int"),
        Col("reduction_rate", "int"),
        Col("period_ja"),
        Col("period_en"),
        Col("language_school_ok", "bool"),
        Col("apply_before_entry", "bool"),
        Col("can_combine", "bool"),
        Col("jlpt_min_level", "jlpt"),
        Col("tags_en", "list"),
        Col("tags_ja", "list"),
        Col("school_slugs", "list"),
        Col("application_start", "date"),
        Col("application_end", "date"),
        Col("url"),
        Col("description_en"),
        Col("description_ja"),
        Col("source_url"),
    ],
    "open_campus_events": [
        Col("school_slug", required=True),
        Col("campus_name_ja"),
        Col("title_ja", required=True),
        Col("title_en"),
        Col("start_at", "datetime", required=True),
        Col("end_at", "datetime"),
        Col("place_ja"),
        Col("place_en"),
        Col("is_online", "bool"),
        Col("for_international", "bool"),
        Col("reservation_url"),
        Col("source_url"),
    ],
}

# Order to import in: later files point to records from earlier ones.
KINDS = list(COLUMNS)

"""Checks across fields, used when saving AND when approving a change.

Approving re-checks because the data may have changed since the proposal was
made (e.g. someone else took the slug, or a campus was removed).
"""

import sqlalchemy as sa

from app.errors import APIError
from app.extensions import db
from app.models import Campus, Major, Scholarship, School


def field_error(field: str, message: str, code: str = "validation_error", status: int = 422):
    raise APIError(status, code, message, details={"json": {field: [message]}})


def check_unique(model, column: str, value, exclude_id: int | None = None, **scope) -> None:
    """slug / code must not be used by another record (code: only inside its school)."""
    query = sa.select(model.id).where(getattr(model, column) == value)
    for key, scope_value in scope.items():
        query = query.where(getattr(model, key) == scope_value)
    if exclude_id is not None:
        query = query.where(model.id != exclude_id)
    if db.session.scalar(query) is not None:
        field_error(column, f"This {column} is already used.", code=f"{column}_taken", status=409)


def check_campus(school_id: int, campus_id: int | None) -> None:
    if campus_id is None:
        return
    campus = db.session.get(Campus, campus_id)
    if campus is None or campus.school_id != school_id:
        field_error("campus_id", "This campus does not belong to the school.")


def check_order(values: dict, start: str, end: str) -> None:
    """End must not be before start. `values` = the record's values with the changes in."""
    first, last = values.get(start), values.get(end)
    if first and last and last < first:
        field_error(end, f"Must be on or after {start}.")


def check_schools_exist(ids: list[int]) -> None:
    found = set(db.session.scalars(sa.select(School.id).where(School.id.in_(ids))))
    missing = sorted(set(ids) - found)
    if missing:
        field_error("school_ids", f"Unknown school ids: {missing}.")


def check_record(table: str, obj, changes: dict) -> None:
    """Every cross-field rule for one record, with `changes` applied on top of it."""
    merged = {c.key: getattr(obj, c.key) for c in sa.inspect(type(obj)).column_attrs}
    merged.update(changes)
    if table == "schools" and "slug" in changes:
        check_unique(School, "slug", changes["slug"], exclude_id=obj.id)
    if table == "majors":
        if "code" in changes:
            check_unique(Major, "code", changes["code"], exclude_id=obj.id, school_id=obj.school_id)
        if "campus_id" in changes:
            check_campus(obj.school_id, changes["campus_id"])
    if table == "open_campus_events":
        if "campus_id" in changes:
            check_campus(obj.school_id, changes["campus_id"])
        check_order(merged, "start_at", "end_at")
    if table in ("admissions", "scholarships"):
        check_order(merged, "application_start", "application_end")
    if table == "scholarships":
        if "slug" in changes:
            check_unique(Scholarship, "slug", changes["slug"], exclude_id=obj.id)
        if "school_ids" in changes:
            check_schools_exist(changes["school_ids"])

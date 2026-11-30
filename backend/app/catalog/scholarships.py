"""Scholarship search and detail (design p.10)."""

import sqlalchemy as sa
from sqlalchemy.orm import selectinload

from app.catalog import like_pattern, published
from app.errors import APIError
from app.extensions import db
from app.models import Scholarship, School, scholarship_schools
from app.models.enums import AmountType, PublishStatus
from app.timeutil import today_jst

# Yen per month, so monthly and yearly scholarships can be compared.
# One-time payments and tuition reductions have no monthly amount.
MONTHLY_AMOUNT = sa.case(
    (Scholarship.amount_type == AmountType.MONTHLY, Scholarship.amount),
    (Scholarship.amount_type == AmountType.YEARLY, Scholarship.amount / 12),
)


def _filters(args: dict) -> list:
    conditions = [published(Scholarship)]
    if args.get("provider_type"):
        conditions.append(Scholarship.provider_type.in_(args["provider_type"]))
    for flag in ("language_school_ok", "apply_before_entry", "can_combine"):
        if args.get(flag):
            conditions.append(getattr(Scholarship, flag).is_(True))
    if args.get("amount_min") is not None:
        conditions.append(MONTHLY_AMOUNT >= args["amount_min"])
    if args.get("school") is not None:
        conditions.append(
            sa.exists().where(
                scholarship_schools.c.scholarship_id == Scholarship.id,
                scholarship_schools.c.school_id == args["school"],
            )
        )
    text = (args.get("q") or "").strip()
    if text:
        pattern = like_pattern(text)
        conditions.append(
            sa.or_(
                *[
                    column.ilike(pattern, escape="\\")
                    for column in (
                        Scholarship.name_ja,
                        Scholarship.name_en,
                        Scholarship.provider_ja,
                        Scholarship.provider_en,
                    )
                ]
            )
        )
    return conditions


def search_scholarships(args: dict) -> tuple[list[Scholarship], int]:
    today = today_jst()
    name = sa.func.coalesce(Scholarship.name_en, Scholarship.name_ja)
    # "Deadline": open deadlines first (soonest on top), then closed or unknown ones.
    still_open = sa.case((Scholarship.application_end >= today, 0), else_=1)
    order = {
        "deadline": [still_open, Scholarship.application_end.asc().nulls_last(), name],
        "amount": [MONTHLY_AMOUNT.desc().nulls_last(), name],
        "name": [name],
    }[args.get("sort") or "deadline"]

    base = sa.select(Scholarship).where(*_filters(args))
    total = db.session.scalar(sa.select(sa.func.count()).select_from(base.subquery()))
    page, per_page = args["page"], args["per_page"]
    items = db.session.scalars(
        base.order_by(*order, Scholarship.id).offset((page - 1) * per_page).limit(per_page)
    ).all()
    return list(items), total


def scholarship_detail(key: str) -> dict:
    condition = Scholarship.id == int(key) if key.isdigit() else Scholarship.slug == key
    scholarship = db.session.scalar(
        sa.select(Scholarship)
        .where(condition, published(Scholarship))
        .options(selectinload(Scholarship.schools))
    )
    if scholarship is None:
        raise APIError(404, "not_found", "Scholarship not found.")
    columns = {c.key: getattr(scholarship, c.key) for c in sa.inspect(Scholarship).column_attrs}
    # Only link to schools students can see.
    schools: list[School] = [s for s in scholarship.schools if s.status == PublishStatus.PUBLISHED]
    return {**columns, "schools": schools}

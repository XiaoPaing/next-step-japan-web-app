"""Fill the database with sample data: `flask seed` (see app/cli.py).

Creates 5 fictional schools (one still a draft), their campuses, majors,
admissions and open campus events, 6 scholarships, the Japanese study items (real content),
today's 3 hot topics, and two demo accounts with a few favorites and comments.
"""

import os
from dataclasses import dataclass

import sqlalchemy as sa
from flask import current_app

from app.extensions import db
from app.jp_content import load_items
from app.models import Comment, Favorite, JpItem, NotificationSettings, School, User
from app.models.enums import Role
from app.security import hash_password
from app.seed.sample_data import (
    build_hot_topics,
    build_scholarships,
    build_schools,
)
from app.timeutil import now_utc, today_jst

DEMO_STUDENT_EMAIL = "demo.student@example.com"
DEMO_ADMIN_EMAIL = "demo.admin@example.com"
# Only allowed outside production. Production must set SEED_DEMO_PASSWORD.
DEFAULT_DEMO_PASSWORD = "nxtstep-demo"


class SeedError(Exception):
    pass


@dataclass
class SeedResult:
    counts: dict[str, int]
    demo_password_is_default: bool


def demo_password() -> tuple[str, bool]:
    password = os.environ.get("SEED_DEMO_PASSWORD", "").strip()
    if password:
        return password, False
    if current_app.config.get("ENV_NAME") == "production":
        raise SeedError("Set SEED_DEMO_PASSWORD before seeding a production database.")
    return DEFAULT_DEMO_PASSWORD, True


def empty_all_tables() -> None:
    tables = ", ".join(t.name for t in db.Model.metadata.sorted_tables)
    db.session.execute(sa.text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


def run_seed(reset: bool = False) -> SeedResult:
    if reset:
        if current_app.config.get("ENV_NAME") == "production":
            raise SeedError("--reset is not allowed in production.")
        empty_all_tables()
    elif db.session.scalar(sa.select(sa.func.count()).select_from(School)):
        raise SeedError(
            "The database already has data. Run `flask seed --reset` to delete it "
            "and start again with fresh sample data."
        )

    password, is_default = demo_password()
    today = today_jst()
    now = now_utc()

    # Demo accounts (HLD §13: must exist before deploying)
    admin = User(
        email=DEMO_ADMIN_EMAIL,
        display_name="Demo Admin",
        role=Role.ADMIN,
        password_hash=hash_password(password),
        email_verified=True,
    )
    student = User(
        email=DEMO_STUDENT_EMAIL,
        display_name="Hset",
        role=Role.STUDENT,
        jlpt_level=2,
        password_hash=hash_password(password),
        email_verified=True,
    )
    for user in (admin, student):
        user.notification_settings = NotificationSettings()
    db.session.add_all([admin, student])
    db.session.flush()

    # Catalog
    schools = build_schools(today, now)
    for school in schools:
        school.updated_by = admin.id
    db.session.add_all(schools)
    by_slug = {s.slug: s for s in schools}
    scholarships = build_scholarships(today, now, by_slug)
    db.session.add_all(scholarships)

    # Japanese learning
    # The real study content from backend/data/japanese (step 3.1)
    db.session.execute(sa.insert(JpItem), load_items())
    db.session.add_all(build_hot_topics(today, now))
    db.session.flush()

    # The demo student's favorites and comments (matches the "My page" design)
    minato = by_slug["minato-intl"]
    db.session.add_all(
        [
            Favorite(user_id=student.id, target_type="school", target_id=minato.id),
            Favorite(user_id=student.id, target_type="major", target_id=minato.majors[1].id),
            Favorite(
                user_id=student.id, target_type="school", target_id=by_slug["shibuya-digital"].id
            ),
            Favorite(user_id=student.id, target_type="scholarship", target_id=scholarships[0].id),
            Favorite(
                user_id=student.id,
                target_type="event",
                target_id=by_slug["naniwa-tech"].events[0].id,
            ),
            Comment(
                user_id=student.id,
                target_type="school",
                target_id=minato.id,
                body="[Sample comment] The online open campus explained the EJU "
                "requirements clearly. Ask about the interview format.",
            ),
            Comment(
                user_id=student.id,
                target_type="major",
                target_id=minato.majors[1].id,
                body="[Sample comment] Campus is easy to reach by train. The international "
                "office answered my email quickly.",
            ),
        ]
    )
    db.session.commit()

    return SeedResult(counts=count_rows(), demo_password_is_default=is_default)


def count_rows() -> dict[str, int]:
    return {
        t.name: db.session.scalar(sa.select(sa.func.count()).select_from(t))
        for t in db.Model.metadata.sorted_tables
    }

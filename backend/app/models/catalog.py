"""School catalog: schools, campuses, majors, admissions, scholarships, events (HLD §6).

Text shown to users has _ja and _en columns. If _en is empty, the UI shows the
Japanese text with a small "JA only" label (HLD §10).
Money is stored as whole yen (integers).
"""

from datetime import date, datetime

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.base import PublicDataMixin, TimestampMixin
from app.models.enums import (
    AmountType,
    EjuSubject,
    ExamType,
    Ownership,
    ProviderType,
    SchoolType,
    enum_column,
)


def trigram_index(table: str, column: str) -> sa.Index:
    """Index for fuzzy name search (finds 'Wasada' -> 'Waseda'), using pg_trgm."""
    return sa.Index(
        f"ix_{table}_{column}_trgm",
        column,
        postgresql_using="gin",
        postgresql_ops={column: "gin_trgm_ops"},
    )


scholarship_schools = sa.Table(
    "scholarship_schools",
    db.Model.metadata,
    sa.Column(
        "scholarship_id",
        sa.ForeignKey("scholarships.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    sa.Column("school_id", sa.ForeignKey("schools.id", ondelete="CASCADE"), primary_key=True),
)


class School(PublicDataMixin, TimestampMixin, db.Model):
    """One table for every school type: university, 短期大学, 専門学校, college."""

    __tablename__ = "schools"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Short unique code, e.g. "waseda". CSV files use it to link majors and events
    # to their school, because database ids are not known in advance.
    slug: Mapped[str] = mapped_column(sa.String(60), unique=True, nullable=False)
    type: Mapped[SchoolType] = mapped_column(enum_column(SchoolType), nullable=False, index=True)
    name_ja: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    name_en: Mapped[str | None] = mapped_column(sa.String(200))
    ownership: Mapped[Ownership] = mapped_column(enum_column(Ownership), nullable=False)
    # Prefecture as a lower-case English code, e.g. "tokyo", "osaka". The UI translates it.
    prefecture: Mapped[str] = mapped_column(sa.String(20), nullable=False, index=True)
    city_ja: Mapped[str | None] = mapped_column(sa.String(100))
    city_en: Mapped[str | None] = mapped_column(sa.String(100))
    website: Mapped[str | None] = mapped_column(sa.String(500))
    intl_student_page: Mapped[str | None] = mapped_column(sa.String(500))
    description_ja: Mapped[str | None] = mapped_column(sa.Text)
    description_en: Mapped[str | None] = mapped_column(sa.Text)
    # Card tags (UI design). The EJU tag is worked out from this checkbox, the majors'
    # checkboxes and the admission routes (see catalog/schools.py).
    # Ticked by an admin when every route into this school needs the EJU.
    eju_required: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    has_english_program: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    has_dormitory: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    emblem_url: Mapped[str | None] = mapped_column(sa.String(500))
    photo_url: Mapped[str | None] = mapped_column(sa.String(500))
    # Who took the photo and its licence, e.g. "Kakidai, CC BY-SA 4.0" (free photos
    # from Wikimedia Commons must name the photographer). Empty = the school's own photo.
    photo_credit: Mapped[str | None] = mapped_column(sa.String(200))

    campuses: Mapped[list["Campus"]] = relationship(
        back_populates="school", cascade="all, delete-orphan", order_by="Campus.sort_order"
    )
    majors: Mapped[list["Major"]] = relationship(
        back_populates="school", cascade="all, delete-orphan"
    )
    events: Mapped[list["OpenCampusEvent"]] = relationship(
        back_populates="school", cascade="all, delete-orphan"
    )
    scholarships: Mapped[list["Scholarship"]] = relationship(
        secondary=scholarship_schools, back_populates="schools"
    )

    __table_args__ = (
        trigram_index("schools", "name_ja"),
        trigram_index("schools", "name_en"),
    )

    def __repr__(self) -> str:
        return f"<School {self.id} {self.name_ja}>"


class Campus(TimestampMixin, db.Model):
    """Added to the HLD model: the UI shows campuses on the school page and per major."""

    __tablename__ = "campuses"

    id: Mapped[int] = mapped_column(primary_key=True)
    school_id: Mapped[int] = mapped_column(
        sa.ForeignKey("schools.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name_ja: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    name_en: Mapped[str | None] = mapped_column(sa.String(100))
    prefecture: Mapped[str | None] = mapped_column(sa.String(20))
    city_ja: Mapped[str | None] = mapped_column(sa.String(100))
    city_en: Mapped[str | None] = mapped_column(sa.String(100))
    address_ja: Mapped[str | None] = mapped_column(sa.String(300))
    sort_order: Mapped[int] = mapped_column(nullable=False, default=0, server_default="0")

    school: Mapped[School] = relationship(back_populates="campuses")


class Major(PublicDataMixin, TimestampMixin, db.Model):
    __tablename__ = "majors"

    id: Mapped[int] = mapped_column(primary_key=True)
    school_id: Mapped[int] = mapped_column(
        sa.ForeignKey("schools.id", ondelete="CASCADE"), nullable=False, index=True
    )
    campus_id: Mapped[int | None] = mapped_column(sa.ForeignKey("campuses.id", ondelete="SET NULL"))
    # Short code, unique inside its school, e.g. "pse". CSV admissions rows use it.
    code: Mapped[str] = mapped_column(sa.String(60), nullable=False)
    faculty_ja: Mapped[str | None] = mapped_column(sa.String(200))
    faculty_en: Mapped[str | None] = mapped_column(sa.String(200))
    name_ja: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    name_en: Mapped[str | None] = mapped_column(sa.String(200))
    # Field code used by filters: "it", "business", "design", "japanese", "engineering", ...
    field: Mapped[str] = mapped_column(sa.String(32), nullable=False, index=True)
    # e.g. "bachelor", "associate", "diploma", "advanced_diploma"
    degree: Mapped[str | None] = mapped_column(sa.String(32))
    duration_years: Mapped[int | None] = mapped_column(sa.SmallInteger)
    capacity: Mapped[int | None]
    intl_quota: Mapped[int | None]
    # 若干名 ("a few"): many schools give no number for international students.
    intl_quota_few: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    # The number is for the whole faculty (学部全体), not only this major.
    intl_quota_whole_faculty: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    capacity_whole_faculty: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    tuition_yearly: Mapped[int | None] = mapped_column(index=True)
    entrance_fee: Mapped[int | None]
    # Ticked by an admin when this major needs the EJU, even before its routes are entered
    eju_required: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    description_ja: Mapped[str | None] = mapped_column(sa.Text)
    description_en: Mapped[str | None] = mapped_column(sa.Text)

    school: Mapped[School] = relationship(back_populates="majors")
    campus: Mapped["Campus | None"] = relationship()
    admissions: Mapped[list["Admission"]] = relationship(
        back_populates="major", cascade="all, delete-orphan"
    )

    __table_args__ = (
        sa.UniqueConstraint("school_id", "code"),
        trigram_index("majors", "name_ja"),
        trigram_index("majors", "name_en"),
        sa.CheckConstraint("tuition_yearly >= 0", name="tuition_not_negative"),
        sa.CheckConstraint("entrance_fee >= 0", name="entrance_fee_not_negative"),
    )

    def __repr__(self) -> str:
        return f"<Major {self.id} {self.name_ja}>"


class Admission(PublicDataMixin, TimestampMixin, db.Model):
    """One admission route of a major for one admission year,
    e.g. "2027 · 私費外国人留学生入試" with EJU + documents + interview.

    Kept per year (HLD §8), so 2027 data does not overwrite 2026 data.
    """

    __tablename__ = "admissions"

    id: Mapped[int] = mapped_column(primary_key=True)
    major_id: Mapped[int] = mapped_column(
        sa.ForeignKey("majors.id", ondelete="CASCADE"), nullable=False, index=True
    )
    year: Mapped[int] = mapped_column(sa.SmallInteger, nullable=False, index=True)
    name_ja: Mapped[str | None] = mapped_column(sa.String(200))
    name_en: Mapped[str | None] = mapped_column(sa.String(200))
    # Parts of the selection, e.g. ["eju", "documents", "interview"]
    exam_types: Mapped[list[str]] = mapped_column(
        ARRAY(sa.String(32)), nullable=False, default=list, server_default="{}"
    )
    eju_required: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    # EJU subject codes, e.g. ["japanese", "science", "math2"] (see EjuSubject)
    eju_subjects: Mapped[list[str]] = mapped_column(
        ARRAY(sa.String(64)), nullable=False, default=list, server_default="{}"
    )
    # Easiest JLPT level accepted, 1-5 (N2 = 2). Empty = not required.
    jlpt_min_level: Mapped[int | None] = mapped_column(sa.SmallInteger)
    application_start: Mapped[date | None]
    application_end: Mapped[date | None] = mapped_column(index=True)
    exam_date: Mapped[date | None]
    result_date: Mapped[date | None]
    # Anything else from the 募集要項 that doesn't fit a column.
    details_json: Mapped[dict] = mapped_column(
        JSONB, nullable=False, default=dict, server_default="{}"
    )

    major: Mapped[Major] = relationship(back_populates="admissions")

    __table_args__ = (
        sa.CheckConstraint("jlpt_min_level BETWEEN 1 AND 5", name="jlpt_min_level_range"),
        sa.CheckConstraint(
            "exam_types <@ ARRAY[{}]::varchar[]".format(
                ", ".join(f"'{e.value}'" for e in ExamType)
            ),
            name="exam_types_allowed",
        ),
        sa.CheckConstraint(
            "eju_subjects <@ ARRAY[{}]::varchar[]".format(
                ", ".join(f"'{s.value}'" for s in EjuSubject)
            ),
            name="eju_subjects_allowed",
        ),
        sa.CheckConstraint(
            "application_end IS NULL OR application_start IS NULL "
            "OR application_end >= application_start",
            name="application_dates_order",
        ),
    )


class Scholarship(PublicDataMixin, TimestampMixin, db.Model):
    __tablename__ = "scholarships"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Short unique code, e.g. "jasso-honors". Used by CSV files.
    slug: Mapped[str] = mapped_column(sa.String(60), unique=True, nullable=False)
    name_ja: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    name_en: Mapped[str | None] = mapped_column(sa.String(200))
    provider_ja: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    provider_en: Mapped[str | None] = mapped_column(sa.String(200))
    provider_type: Mapped[ProviderType] = mapped_column(
        enum_column(ProviderType), nullable=False, index=True
    )
    amount_type: Mapped[AmountType] = mapped_column(enum_column(AmountType), nullable=False)
    # Yen per month / year / once. Empty for tuition reductions.
    amount: Mapped[int | None] = mapped_column(index=True)
    # Percent off tuition, only for tuition reductions.
    reduction_rate: Mapped[int | None] = mapped_column(sa.SmallInteger)
    period_ja: Mapped[str | None] = mapped_column(sa.String(100))
    period_en: Mapped[str | None] = mapped_column(sa.String(100))
    # Eligibility filters on the scholarships page (UI design)
    language_school_ok: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    apply_before_entry: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    can_combine: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    jlpt_min_level: Mapped[int | None] = mapped_column(sa.SmallInteger)
    # Short labels shown on the card, in both languages like every other text:
    # tags_en ["IT majors", "Essay"], tags_ja ["IT系学科", "作文"]
    tags_en: Mapped[list[str]] = mapped_column(
        ARRAY(sa.String(50)), nullable=False, default=list, server_default="{}"
    )
    tags_ja: Mapped[list[str]] = mapped_column(
        ARRAY(sa.String(50)), nullable=False, default=list, server_default="{}"
    )
    eligibility_json: Mapped[dict] = mapped_column(
        JSONB, nullable=False, default=dict, server_default="{}"
    )
    description_ja: Mapped[str | None] = mapped_column(sa.Text)
    description_en: Mapped[str | None] = mapped_column(sa.Text)
    application_start: Mapped[date | None]
    application_end: Mapped[date | None] = mapped_column(index=True)
    url: Mapped[str | None] = mapped_column(sa.String(500))

    schools: Mapped[list[School]] = relationship(
        secondary=scholarship_schools, back_populates="scholarships"
    )

    @property
    def school_ids(self) -> list[int]:
        """Ids of the schools this scholarship is for (used by the admin forms)."""
        return sorted(school.id for school in self.schools)

    __table_args__ = (
        trigram_index("scholarships", "name_ja"),
        trigram_index("scholarships", "name_en"),
        sa.CheckConstraint("reduction_rate BETWEEN 1 AND 100", name="reduction_rate_range"),
        sa.CheckConstraint("jlpt_min_level BETWEEN 1 AND 5", name="jlpt_min_level_range"),
    )


class OpenCampusEvent(PublicDataMixin, TimestampMixin, db.Model):
    __tablename__ = "open_campus_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    school_id: Mapped[int] = mapped_column(
        sa.ForeignKey("schools.id", ondelete="CASCADE"), nullable=False, index=True
    )
    campus_id: Mapped[int | None] = mapped_column(sa.ForeignKey("campuses.id", ondelete="SET NULL"))
    title_ja: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    title_en: Mapped[str | None] = mapped_column(sa.String(200))
    start_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), nullable=False, index=True
    )
    end_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    place_ja: Mapped[str | None] = mapped_column(sa.String(200))
    place_en: Mapped[str | None] = mapped_column(sa.String(200))
    is_online: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    for_international: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    reservation_url: Mapped[str | None] = mapped_column(sa.String(500))

    school: Mapped[School] = relationship(back_populates="events")
    campus: Mapped["Campus | None"] = relationship()

    __table_args__ = (
        sa.CheckConstraint("end_at IS NULL OR end_at >= start_at", name="event_times_order"),
    )

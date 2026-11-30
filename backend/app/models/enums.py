"""Fixed lists of allowed values ("enums").

They are stored as plain text in the database, with a CHECK constraint that
only allows these values. Plain text is easier to change later than a native
PostgreSQL enum type.
"""

from enum import StrEnum

import sqlalchemy as sa


def enum_column(enum_cls: type[StrEnum], **kwargs) -> sa.Enum:
    """Column type for a StrEnum: stored as text, values checked by the database."""
    return sa.Enum(
        enum_cls,
        native_enum=False,
        create_constraint=True,
        length=32,
        values_callable=lambda e: [m.value for m in e],
        validate_strings=True,
        name=enum_cls.__name__.lower(),
        **kwargs,
    )


# ---------- Users ----------
class Role(StrEnum):
    STUDENT = "student"
    ADMIN = "admin"


class Lang(StrEnum):
    EN = "en"
    JA = "ja"


# ---------- Public data ----------
class PublishStatus(StrEnum):
    DRAFT = "draft"
    PUBLISHED = "published"
    ARCHIVED = "archived"


class SchoolType(StrEnum):
    UNIVERSITY = "university"
    JUNIOR_COLLEGE = "junior_college"  # 短期大学
    VOCATIONAL = "vocational"  # 専門学校
    COLLEGE = "college"


class Ownership(StrEnum):
    NATIONAL = "national"
    PUBLIC = "public"
    PRIVATE = "private"


class ProviderType(StrEnum):
    GOVERNMENT = "government"  # incl. JASSO
    PRIVATE_FOUNDATION = "private_foundation"
    LOCAL_GOVERNMENT = "local_government"
    SCHOOL = "school"


class AmountType(StrEnum):
    MONTHLY = "monthly"
    YEARLY = "yearly"
    ONE_TIME = "one_time"
    TUITION_REDUCTION = "tuition_reduction"


class EjuSubject(StrEnum):
    """EJU (日本留学試験) subjects. Stored as codes; the website translates them."""

    JAPANESE = "japanese"  # 日本語 (Japanese as a Foreign Language)
    SCIENCE = "science"  # 理科 (physics / chemistry / biology)
    JAPAN_AND_WORLD = "japan_and_world"  # 総合科目 (Japan and the World)
    MATH1 = "math1"  # 数学コース1
    MATH2 = "math2"  # 数学コース2


class ExamType(StrEnum):
    EJU = "eju"
    OWN_EXAM = "own_exam"
    INTERVIEW = "interview"
    ESSAY = "essay"
    DOCUMENTS = "documents"


# ---------- User activity ----------
class FavoriteTarget(StrEnum):
    SCHOOL = "school"
    MAJOR = "major"
    SCHOLARSHIP = "scholarship"
    EVENT = "event"


class CompareTarget(StrEnum):
    SCHOOL = "school"
    MAJOR = "major"


class CommentTarget(StrEnum):
    SCHOOL = "school"
    MAJOR = "major"


class CommentStatus(StrEnum):
    VISIBLE = "visible"
    HIDDEN = "hidden"
    DELETED = "deleted"


class ReportStatus(StrEnum):
    OPEN = "open"
    RESOLVED = "resolved"


class ReportAction(StrEnum):
    HIDDEN = "hidden"
    DELETED = "deleted"
    DISMISSED = "dismissed"
    FIXED = "fixed"  # data reports: the data was corrected


class DataTarget(StrEnum):
    SCHOOL = "school"
    MAJOR = "major"
    ADMISSION = "admission"
    SCHOLARSHIP = "scholarship"
    EVENT = "event"


class NotificationKind(StrEnum):
    OPEN_CAMPUS_REMINDER = "open_campus_reminder"
    DEADLINE_REMINDER = "deadline_reminder"
    DATA_CHANGE = "data_change"


# ---------- Japanese learning ----------
class JpCategory(StrEnum):
    VOCAB = "vocab"
    KANJI = "kanji"
    GRAMMAR = "grammar"
    READING = "reading"


class TopicStatus(StrEnum):
    DRAFT = "draft"
    PUBLISHED = "published"


class VocabSource(StrEnum):
    HOT_TOPIC = "hot_topic"
    STUDY = "study"


# ---------- Data pipeline ----------
class JobKind(StrEnum):
    CSV = "csv"
    CRAWLER = "crawler"


class JobStatus(StrEnum):
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"


class ProposalSource(StrEnum):
    ADMIN_EDIT = "admin_edit"
    CSV = "csv"
    CRAWLER = "crawler"


class ProposalStatus(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"

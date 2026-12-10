"""All database models. Importing this package registers every table with SQLAlchemy,
which Alembic needs to create migrations.

Table groups (HLD §6):
  users.py     users, notification_settings, refresh_tokens
  catalog.py   schools, campuses, majors, admissions, scholarships,
               scholarship_schools, open_campus_events
  activity.py  favorites, compare_lists, comments, reports, data_reports, notifications_log
  japanese.py  jp_items, hot_topics, hot_topic_vocab, saved_vocab, saved_topics
  pipeline.py  import_jobs, change_proposals, audit_log, job_runs
"""

from app.models.activity import (
    Comment,
    CompareList,
    DataReport,
    Favorite,
    NotificationLog,
    Report,
)
from app.models.catalog import (
    Admission,
    Campus,
    Major,
    OpenCampusEvent,
    Scholarship,
    School,
    scholarship_schools,
)
from app.models.japanese import HotTopic, HotTopicVocab, JpItem, SavedTopic, SavedVocab
from app.models.pipeline import AuditLog, ChangeProposal, ImportJob, JobRun, SourcePage
from app.models.users import NotificationSettings, RefreshToken, User

__all__ = [
    "Admission",
    "AuditLog",
    "Campus",
    "ChangeProposal",
    "Comment",
    "CompareList",
    "DataReport",
    "Favorite",
    "HotTopic",
    "HotTopicVocab",
    "ImportJob",
    "JobRun",
    "SourcePage",
    "JpItem",
    "Major",
    "NotificationLog",
    "NotificationSettings",
    "OpenCampusEvent",
    "RefreshToken",
    "Report",
    "SavedTopic",
    "SavedVocab",
    "Scholarship",
    "School",
    "User",
    "scholarship_schools",
]

"""All API route groups ("blueprints"). Each new module adds one line here."""

from app.api import (
    admin,
    admin_hot_topics,
    admin_imports,
    auth,
    calendar,
    compare,
    favorites,
    health,
    japanese,
    me,
    meta,
    notifications,
    saved_words,
    scholarships,
    schools,
)

BLUEPRINTS = [
    health.blp,
    auth.blp,
    me.blp,
    meta.blp,
    schools.blp,
    scholarships.blp,
    japanese.blp,
    saved_words.blp,
    favorites.blp,
    compare.blp,
    calendar.blp,
    notifications.blp,
    notifications.jobs,
    admin.blp,
    admin_imports.blp,
    admin_hot_topics.blp,
]


def register_blueprints(api) -> None:
    for blp in BLUEPRINTS:
        api.register_blueprint(blp)

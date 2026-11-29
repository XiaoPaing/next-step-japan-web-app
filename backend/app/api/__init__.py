"""All API route groups ("blueprints"). Each new module adds one line here."""

from app.api import health

BLUEPRINTS = [
    health.blp,
]


def register_blueprints(api) -> None:
    for blp in BLUEPRINTS:
        api.register_blueprint(blp)

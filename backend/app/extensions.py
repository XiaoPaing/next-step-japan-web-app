"""Flask extensions, created once here and connected to the app in create_app().

- db:      SQLAlchemy, the ORM. Python classes <-> database tables.
- migrate: Alembic via Flask-Migrate. Tracks schema changes as migration files.
- jwt:     Flask-JWT-Extended. Sign-in tokens (access + refresh).
- limiter: Flask-Limiter. Blocks too many requests (e.g. password guessing).
"""

from flask_jwt_extended import JWTManager
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import MetaData
from sqlalchemy.orm import DeclarativeBase

# Fixed names for indexes and constraints, so migrations are the same on every PC.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


db = SQLAlchemy(model_class=Base)
migrate = Migrate()
jwt = JWTManager()
# Counts requests per IP address. Limits are set on each route, e.g. login 5/min.
limiter = Limiter(key_func=get_remote_address)

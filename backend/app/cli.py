"""Our own `flask` commands.

    flask seed              fill an empty database with sample data
    flask seed --reset      delete ALL data, then fill with fresh sample data
    flask create-admin      create an admin account (or make a user an admin)

Admin accounts are never created through public sign-up (HLD §2).
"""

import re

import click
import sqlalchemy as sa
from flask import Flask

from app.extensions import db
from app.models import NotificationSettings, User
from app.models.enums import Role
from app.security import MIN_PASSWORD_LENGTH, hash_password

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def register_cli(app: Flask) -> None:
    app.cli.add_command(seed_command)
    app.cli.add_command(create_admin_command)


@click.command("seed")
@click.option("--reset", is_flag=True, help="Delete ALL data first, then add sample data.")
def seed_command(reset: bool) -> None:
    """Fill the database with sample schools, scholarships and demo accounts."""
    from app.seed import DEMO_ADMIN_EMAIL, DEMO_STUDENT_EMAIL, SeedError, run_seed

    if reset:
        click.confirm("This deletes ALL data in the database. Continue?", abort=True)
    try:
        result = run_seed(reset=reset)
    except SeedError as err:
        raise click.ClickException(str(err)) from None

    click.secho("Sample data added.", fg="green")
    for table, count in sorted(result.counts.items()):
        if count:
            click.echo(f"  {table:<22} {count}")
    click.echo("\nDemo accounts:")
    click.echo(f"  student  {DEMO_STUDENT_EMAIL}")
    click.echo(f"  admin    {DEMO_ADMIN_EMAIL}")
    if result.demo_password_is_default:
        click.echo("  password nxtstep-demo  (set SEED_DEMO_PASSWORD in .env to change it)")
    else:
        click.echo("  password from SEED_DEMO_PASSWORD")


@click.command("create-admin")
@click.option("--email", prompt=True, help="Admin's email address.")
@click.option("--name", "display_name", default="Admin", show_default=True)
@click.password_option(help="At least 8 characters. Asked twice, hidden.")
def create_admin_command(email: str, display_name: str, password: str) -> None:
    """Create an admin account, or make an existing user an admin."""
    email = email.strip().lower()
    if not EMAIL_PATTERN.match(email):
        raise click.BadParameter("That does not look like an email address.", param_hint="email")
    if len(password) < MIN_PASSWORD_LENGTH:
        raise click.BadParameter(
            f"Use at least {MIN_PASSWORD_LENGTH} characters.", param_hint="password"
        )

    user = db.session.scalar(sa.select(User).where(User.email == email))
    if user:
        user.role = Role.ADMIN
        user.password_hash = hash_password(password)
        message = f"{email} is now an admin (password updated)."
    else:
        user = User(
            email=email,
            display_name=display_name,
            role=Role.ADMIN,
            password_hash=hash_password(password),
            email_verified=True,
            notification_settings=NotificationSettings(),
        )
        db.session.add(user)
        message = f"Admin account created: {email}"
    db.session.commit()
    click.secho(message, fg="green")

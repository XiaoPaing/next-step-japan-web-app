"""Our own `flask` commands.

    flask seed              fill an empty database with sample data
    flask seed --reset      delete ALL data, then fill with fresh sample data
    flask create-admin      create an admin account (or make a user an admin)
    flask demo-accounts     create only the two demo accounts (production, step 2.5)
    flask send-reminders    send today's reminder emails now (the daily job, by hand)
    flask jp-import         load the Japanese study content from backend/data/japanese
    flask hot-topics        draft today's hot topics with AI now (the 05:00 job, by hand)
    flask publish-hot-topics  publish today's draft topics (the 07:00 job, by hand)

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
    app.cli.add_command(demo_accounts_command)
    app.cli.add_command(send_reminders_command)
    app.cli.add_command(jp_import_command)
    app.cli.add_command(hot_topics_command)
    app.cli.add_command(publish_hot_topics_command)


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


@click.command("demo-accounts")
def demo_accounts_command() -> None:
    """Create the demo admin and demo student (HLD §13), without any sample schools.

    Safe to run again: existing accounts are left as they are. In production the
    password comes from SEED_DEMO_PASSWORD.
    """
    from app.seed import DEMO_ADMIN_EMAIL, DEMO_STUDENT_EMAIL, SeedError, demo_password

    try:
        password, _ = demo_password()
    except SeedError as err:
        raise click.ClickException(str(err)) from None
    for email, name, role in [
        (DEMO_ADMIN_EMAIL, "Demo Admin", Role.ADMIN),
        (DEMO_STUDENT_EMAIL, "Demo Student", Role.STUDENT),
    ]:
        if db.session.scalar(sa.select(User).where(User.email == email)):
            click.echo(f"{email} already exists: left as it is.")
            continue
        user = User(
            email=email,
            display_name=name,
            role=role,
            password_hash=hash_password(password),
            email_verified=True,
        )
        db.session.add(user)
        db.session.flush()
        db.session.add(NotificationSettings(user_id=user.id))
        click.echo(f"Created {email} ({role.value}).")
    db.session.commit()


@click.command("send-reminders")
@click.option(
    "--date", "day", type=click.DateTime(["%Y-%m-%d"]), help="Run as if today were this day."
)
def send_reminders_command(day) -> None:
    """Send today's reminder emails (the same job the scheduler runs at 08:00 JST)."""
    from app.notifications import daily_reminders

    result = daily_reminders(day.date() if day else None)
    sent = f"{result.users_emailed} ({result.reminders} reminders)"
    click.echo(f"Emails sent: {sent}, errors: {result.errors}")
    for line in result.details:
        click.echo(f"  {line}")


@click.command("jp-import")
def jp_import_command() -> None:
    """Load the Japanese study content (step 3.1). Safe to run again.

    Adds new items, updates changed ones, removes ones no longer in the files.
    Render runs it on every start, so pushed changes to the files go live.
    """
    from app.jp_content import ContentError, sync

    try:
        result = sync()
    except ContentError as err:
        raise click.ClickException(str(err)) from None
    click.echo(
        f"Japanese study items: {result.added} added, {result.updated} updated, "
        f"{result.removed} removed, {result.unchanged} unchanged."
    )


@click.command("hot-topics")
@click.option("--date", "day", type=click.DateTime(["%Y-%m-%d"]), help="Default: today (JST)")
def hot_topics_command(day) -> None:
    """Draft the day's hot topics with AI (the same job the scheduler runs at 05:00 JST)."""
    from app.hot_topics import generate

    result = generate(day.date() if day else None)
    click.secho(result.message, fg="green" if result.ok else "red")


@click.command("publish-hot-topics")
@click.option("--date", "day", type=click.DateTime(["%Y-%m-%d"]), help="Default: today (JST)")
def publish_hot_topics_command(day) -> None:
    """Publish the day's draft topics (the same job the scheduler runs at 07:00 JST)."""
    from app.hot_topics import publish_drafts

    click.echo(publish_drafts(day.date() if day else None).message)

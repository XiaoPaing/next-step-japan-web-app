"""Open campus calendar (HLD M5, flow F4).

GET  /api/v1/events?from=2026-12-01&to=2026-12-31&mine=true   events + deadlines
GET  /api/v1/events/{id}.ics?lang=ja        one event as a file (Apple, Outlook)
GET  /api/v1/deadlines/{id}.ics?lang=ja     one application deadline as a file
GET  /api/v1/calendar/{token}.ics           my personal feed (no sign-in: the token is the key)
GET  /api/v1/me/calendar-feed               my feed token (made on first use)
POST /api/v1/me/calendar-feed               make a new token (the old link stops working)
"""

from flask import Response
from flask_jwt_extended import verify_jwt_in_request
from flask_smorest import Blueprint

from app import calendar, ics
from app.auth import AUTH_DOC, current_user, login_required
from app.schemas.calendar import CalendarArgs, CalendarSchema, FeedSchema, LangArgs

blp = Blueprint("calendar", __name__, url_prefix="/api/v1", description="Open campus calendar")

ICS_DOC = {"responses": {"200": {"content": {"text/calendar": {}}, "description": ".ics file"}}}


def ics_response(text: str, filename: str | None = None) -> Response:
    response = Response(text, mimetype="text/calendar")
    response.headers["Content-Type"] = "text/calendar; charset=utf-8"
    if filename:
        response.headers["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


@blp.route("/events", methods=["GET"])
@blp.arguments(CalendarArgs, location="query")
@blp.response(200, CalendarSchema)
def list_events(args):
    """Open campus events and application deadlines in a date range"""
    start, end = args["from_"], args["to"]
    calendar.check_range(start, end)
    user = None
    if args["mine"]:
        verify_jwt_in_request(locations=["headers"])  # "my favorites" needs sign-in (401)
        user = current_user()
    return {
        "events": calendar.events_between(start, end, user),
        "deadlines": calendar.deadlines_between(start, end, user),
    }


@blp.route("/events/<int:event_id>.ics", methods=["GET"])
@blp.arguments(LangArgs, location="query")
@blp.doc(**ICS_DOC)
def event_ics(args, event_id: int):
    """One open campus event as an .ics file"""
    event = calendar.find_event(event_id)
    text = ics.calendar([calendar.ics_event(event, args["lang"])])
    return ics_response(text, f"nxtstep-open-campus-{event_id}.ics")


@blp.route("/deadlines/<int:admission_id>.ics", methods=["GET"])
@blp.arguments(LangArgs, location="query")
@blp.doc(**ICS_DOC)
def deadline_ics(args, admission_id: int):
    """One application deadline as an all-day .ics file"""
    admission = calendar.find_deadline(admission_id)
    text = ics.calendar([calendar.ics_deadline(admission, args["lang"])])
    return ics_response(text, f"nxtstep-deadline-{admission_id}.ics")


@blp.route("/calendar/<token>.ics", methods=["GET"])
@blp.doc(**ICS_DOC)
def feed(token: str):
    """My personal feed: my favorites' events and deadlines (calendar apps read it)"""
    return ics_response(calendar.personal_feed(token))


@blp.route("/me/calendar-feed", methods=["GET"])
@blp.doc(**AUTH_DOC)
@blp.response(200, FeedSchema)
@login_required
def get_feed():
    """My personal feed token (made on first use)"""
    return {"token": calendar.feed_token(current_user())}


@blp.route("/me/calendar-feed", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.response(200, FeedSchema)
@login_required
def reset_feed():
    """Make a new feed token; the old link stops working"""
    return {"token": calendar.feed_token(current_user(), reset=True)}

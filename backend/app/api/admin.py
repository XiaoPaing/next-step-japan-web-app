"""Admin API for catalog data (HLD M9, flow F7). Admins only.

    GET   /api/v1/admin/summary                    counts for the sidebar badges
    GET   /api/v1/admin/proposals                  unreviewed changes (review page: step 1.9)

    GET   /api/v1/admin/schools                    all schools, drafts included
    POST  /api/v1/admin/schools                    new school (starts as a draft)
    GET   /api/v1/admin/schools/{id}               school + campuses + majors + events
    PATCH /api/v1/admin/schools/{id}               edit (draft: saved; published: proposals)

    POST   /api/v1/admin/schools/{id}/campuses     add a campus
    PATCH  /api/v1/admin/campuses/{id}             edit a campus
    DELETE /api/v1/admin/campuses/{id}             remove a campus

    POST  /api/v1/admin/schools/{id}/majors        new major (draft)
    GET   /api/v1/admin/majors/{id}                major + its admission routes
    PATCH /api/v1/admin/majors/{id}

    POST  /api/v1/admin/majors/{id}/admissions     new admission route (draft)
    GET   /api/v1/admin/admissions/{id}
    PATCH /api/v1/admin/admissions/{id}

    POST  /api/v1/admin/schools/{id}/events        new open campus event (draft)
    GET   /api/v1/admin/events/{id}
    PATCH /api/v1/admin/events/{id}

    GET   /api/v1/admin/scholarships               all scholarships, drafts included
    POST  /api/v1/admin/scholarships               new scholarship (draft)
    GET   /api/v1/admin/scholarships/{id}
    PATCH /api/v1/admin/scholarships/{id}

Campuses have no draft/published status, so campus edits are saved directly
(and written to the audit log).
"""

import sqlalchemy as sa
from flask_smorest import Blueprint

from app import notifications
from app.admin.changes import (
    MODELS,
    apply_values,
    as_json,
    audit,
    create,
    pending_counts,
    pending_values,
    save,
)
from app.admin.review import approve, reject, request_publish, unpublish, verify
from app.admin.rules import check_campus, check_record, check_schools_exist, check_unique
from app.api.admin_hot_topics import drafts_today
from app.auth import AUTH_DOC, admin_required, current_user
from app.catalog import like_pattern
from app.comments import open_report_count
from app.errors import APIError
from app.extensions import db
from app.models import (
    Admission,
    Campus,
    ChangeProposal,
    Major,
    OpenCampusEvent,
    Scholarship,
    School,
    User,
)
from app.models.enums import ProposalStatus, PublishStatus
from app.pagination import page_response, paged_schema
from app.schemas.admin import (
    AdmissionAdminOut,
    AdmissionAdminSchema,
    ApproveSchema,
    BulkIdsSchema,
    CampusAdminSchema,
    CampusOut,
    EventAdminOut,
    EventAdminSchema,
    ListArgs,
    MajorAdminOut,
    MajorAdminSchema,
    ProposalListArgs,
    ProposalRow,
    PublishResultSchema,
    PublishSchema,
    SaveResultSchema,
    ScholarshipAdminOut,
    ScholarshipAdminSchema,
    ScholarshipListRow,
    SchoolAdminOut,
    SchoolAdminSchema,
    SchoolListRow,
    SummarySchema,
)

blp = Blueprint(
    "admin", __name__, url_prefix="/api/v1/admin", description="Admin: catalog data (admins only)"
)


# ---------- Helpers ----------


def get_or_404(model, record_id: int, label: str):
    obj = db.session.get(model, record_id)
    if obj is None:
        raise APIError(404, "not_found", f"{label} not found.")
    return obj


def saved(table: str, obj, data: dict) -> dict:
    check_record(table, obj, data)  # slug/code unique, campus, date order...
    result = save(table, obj, data, current_user())
    db.session.commit()
    return result


def with_pending(table: str, obj, **extra) -> dict:
    return {"_obj": obj, "pending": pending_values(table, obj.id), **extra}


def dump_record(obj_dict: dict) -> dict:
    """Merge a model row with extra keys for the *Out schemas."""
    obj = obj_dict.pop("_obj")
    columns = {c.key: getattr(obj, c.key) for c in sa.inspect(type(obj)).column_attrs}
    if isinstance(obj, Scholarship):
        columns["school_ids"] = obj.school_ids
    return {**columns, **obj_dict}


# ---------- Summary and proposals ----------


@blp.route("/summary")
@blp.doc(**AUTH_DOC)
@blp.response(200, SummarySchema)
@admin_required
def summary():
    """Counts for the admin sidebar badges"""

    def count(query):
        return db.session.scalar(sa.select(sa.func.count()).select_from(query.subquery()))

    return {
        "pending_proposals": count(
            sa.select(ChangeProposal.id).where(ChangeProposal.status == ProposalStatus.PENDING)
        ),
        "draft_schools": count(sa.select(School.id).where(School.status == PublishStatus.DRAFT)),
        "draft_scholarships": count(
            sa.select(Scholarship.id).where(Scholarship.status == PublishStatus.DRAFT)
        ),
        "draft_hot_topics": drafts_today(),
        "open_reports": open_report_count(),
    }


def _labels(table: str, ids: set[int]) -> dict[int, str]:
    """A readable name for each changed record, for the review list."""
    if not ids:
        return {}

    def name(ja, en):
        return en or ja

    if table == "schools":
        rows = db.session.execute(
            sa.select(School.id, School.name_ja, School.name_en).where(School.id.in_(ids))
        )
        return {i: name(ja, en) for i, ja, en in rows}
    if table == "majors":
        rows = db.session.execute(
            sa.select(Major.id, School.name_ja, School.name_en, Major.name_ja, Major.name_en)
            .join(School)
            .where(Major.id.in_(ids))
        )
        return {i: f"{name(sja, sen)} · {name(ja, en)}" for i, sja, sen, ja, en in rows}
    if table == "admissions":
        rows = db.session.execute(
            sa.select(Admission.id, Admission.year, Major.name_ja, Major.name_en)
            .join(Major)
            .where(Admission.id.in_(ids))
        )
        return {i: f"{name(ja, en)} · {year}" for i, year, ja, en in rows}
    if table == "open_campus_events":
        rows = db.session.execute(
            sa.select(OpenCampusEvent.id, OpenCampusEvent.title_ja, OpenCampusEvent.title_en).where(
                OpenCampusEvent.id.in_(ids)
            )
        )
        return {i: name(ja, en) for i, ja, en in rows}
    if table == "scholarships":
        rows = db.session.execute(
            sa.select(Scholarship.id, Scholarship.name_ja, Scholarship.name_en).where(
                Scholarship.id.in_(ids)
            )
        )
        return {i: name(ja, en) for i, ja, en in rows}
    return {}


def _current_value(p: ChangeProposal):
    """The live value now (it may differ from old_value if something changed since)."""
    obj = db.session.get(MODELS[p.target_table], p.target_id)
    if obj is None:
        return None
    if p.field == "status":
        return str(obj.status)
    return as_json(p.target_table, obj).get(p.field)


@blp.route("/proposals")
@blp.doc(**AUTH_DOC)
@blp.arguments(ProposalListArgs, location="query")
@blp.response(200, paged_schema(ProposalRow, "ProposalPage"))
@admin_required
def list_proposals(args):
    """Changes: waiting (default), or the last 200 approved / rejected ones"""
    rows = db.session.execute(
        sa.select(ChangeProposal, User.display_name)
        .outerjoin(User, User.id == ChangeProposal.created_by)
        .where(ChangeProposal.status == args["status"])
        .order_by(ChangeProposal.created_at.desc(), ChangeProposal.id)
        .limit(200)
    ).all()
    by_table: dict[str, set[int]] = {}
    for proposal, _ in rows:
        by_table.setdefault(proposal.target_table, set()).add(proposal.target_id)
    labels = {table: _labels(table, ids) for table, ids in by_table.items()}
    items = [
        {
            **{c.key: getattr(p, c.key) for c in sa.inspect(ChangeProposal).column_attrs},
            "target_label": labels[p.target_table].get(p.target_id, f"#{p.target_id}"),
            "created_by_name": author,
            "current_value": _current_value(p),
        }
        for p, author in rows
    ]
    return page_response(items, len(items), 1, max(len(items), 1))


# ---------- Schools ----------


@blp.route("/schools")
@blp.doc(**AUTH_DOC)
@blp.arguments(ListArgs, location="query")
@blp.response(200, paged_schema(SchoolListRow, "AdminSchoolPage"))
@admin_required
def list_schools(args):
    """All schools, drafts included"""
    query = sa.select(School)
    if args.get("q"):
        pattern = like_pattern(args["q"].strip())
        query = query.where(
            sa.or_(
                School.name_ja.ilike(pattern, escape="\\"),
                School.name_en.ilike(pattern, escape="\\"),
                School.slug.ilike(pattern, escape="\\"),
            )
        )
    if args.get("status"):
        query = query.where(School.status == args["status"])
    total = db.session.scalar(sa.select(sa.func.count()).select_from(query.subquery()))
    schools = db.session.scalars(
        query.order_by(School.updated_at.desc(), School.id)
        .offset((args["page"] - 1) * args["per_page"])
        .limit(args["per_page"])
    ).all()
    ids = [s.id for s in schools]
    majors = dict(
        db.session.execute(
            sa.select(Major.school_id, sa.func.count())
            .where(Major.school_id.in_(ids))
            .group_by(Major.school_id)
        ).all()
    )
    pending = pending_counts("schools", ids)
    items = [
        {
            **{c.key: getattr(s, c.key) for c in sa.inspect(School).column_attrs},
            "majors_count": majors.get(s.id, 0),
            "pending_count": pending.get(s.id, 0),
        }
        for s in schools
    ]
    return page_response(items, total, args["page"], args["per_page"])


def school_out(school: School) -> dict:
    majors = sorted(school.majors, key=lambda m: m.name_en or m.name_ja)
    events = sorted(school.events, key=lambda e: e.start_at)
    major_pending = pending_counts("majors", [m.id for m in majors])
    event_pending = pending_counts("open_campus_events", [e.id for e in events])
    return dump_record(
        with_pending(
            "schools",
            school,
            campuses=school.campuses,
            majors=[
                {
                    "id": m.id,
                    "code": m.code,
                    "name_ja": m.name_ja,
                    "name_en": m.name_en,
                    "campus": m.campus,
                    "status": m.status,
                    "pending_count": major_pending.get(m.id, 0),
                }
                for m in majors
            ],
            events=[
                {
                    "id": e.id,
                    "title_ja": e.title_ja,
                    "title_en": e.title_en,
                    "start_at": e.start_at,
                    "status": e.status,
                    "pending_count": event_pending.get(e.id, 0),
                }
                for e in events
            ],
        )
    )


@blp.route("/schools", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(SchoolAdminSchema)
@blp.response(201, SchoolAdminOut)
@admin_required
def create_school(data):
    """New school. It starts as a draft, hidden from students."""
    check_unique(School, "slug", data["slug"])
    school = School()
    apply_values("schools", school, data)
    create("schools", school, current_user())
    db.session.commit()
    return school_out(school)


@blp.route("/schools/<int:school_id>")
@blp.doc(**AUTH_DOC)
@blp.response(200, SchoolAdminOut)
@admin_required
def get_school(school_id):
    """One school with campuses, majors and events (all statuses)"""
    return school_out(get_or_404(School, school_id, "School"))


@blp.route("/schools/<int:school_id>", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(SchoolAdminSchema(partial=True))
@blp.response(200, SaveResultSchema)
@admin_required
def update_school(data, school_id):
    """Edit a school. Draft: saved now. Published: sent to review."""
    school = get_or_404(School, school_id, "School")
    return saved("schools", school, data)


# ---------- Campuses ----------


@blp.route("/schools/<int:school_id>/campuses", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(CampusAdminSchema)
@blp.response(201, CampusOut)
@admin_required
def create_campus(data, school_id):
    """Add a campus to a school (saved directly)"""
    school = get_or_404(School, school_id, "School")
    campus = Campus(school_id=school.id, **data)
    if "sort_order" not in data:
        campus.sort_order = len(school.campuses) + 1
    db.session.add(campus)
    db.session.flush()
    audit(current_user(), "create", "campuses", campus.id, school_id=school.id)
    db.session.commit()
    return campus


@blp.route("/campuses/<int:campus_id>", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(CampusAdminSchema(partial=True))
@blp.response(200, CampusOut)
@admin_required
def update_campus(data, campus_id):
    """Edit a campus (saved directly)"""
    campus = get_or_404(Campus, campus_id, "Campus")
    for key, value in data.items():
        setattr(campus, key, value)
    audit(current_user(), "update", "campuses", campus.id, fields=sorted(data))
    db.session.commit()
    return campus


@blp.route("/campuses/<int:campus_id>", methods=["DELETE"])
@blp.doc(**AUTH_DOC)
@blp.response(204)
@admin_required
def delete_campus(campus_id):
    """Remove a campus. Majors and events on it keep existing, without a campus."""
    campus = get_or_404(Campus, campus_id, "Campus")
    audit(current_user(), "delete", "campuses", campus.id, name_ja=campus.name_ja)
    db.session.delete(campus)
    db.session.commit()


# ---------- Majors ----------


def major_out(major: Major) -> dict:
    admissions = sorted(major.admissions, key=lambda a: (-a.year, a.id))
    return dump_record(
        with_pending(
            "majors",
            major,
            school=major.school,
            campuses=major.school.campuses,
            admissions=[dump_record(with_pending("admissions", a)) for a in admissions],
        )
    )


@blp.route("/schools/<int:school_id>/majors", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(MajorAdminSchema)
@blp.response(201, MajorAdminOut)
@admin_required
def create_major(data, school_id):
    """New major for a school (draft)"""
    school = get_or_404(School, school_id, "School")
    check_unique(Major, "code", data["code"], school_id=school.id)
    check_campus(school.id, data.get("campus_id"))
    major = Major(school_id=school.id)
    apply_values("majors", major, data)
    create("majors", major, current_user())
    db.session.commit()
    return major_out(major)


@blp.route("/majors/<int:major_id>")
@blp.doc(**AUTH_DOC)
@blp.response(200, MajorAdminOut)
@admin_required
def get_major(major_id):
    """One major with its admission routes"""
    return major_out(get_or_404(Major, major_id, "Major"))


@blp.route("/majors/<int:major_id>", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(MajorAdminSchema(partial=True))
@blp.response(200, SaveResultSchema)
@admin_required
def update_major(data, major_id):
    """Edit a major"""
    major = get_or_404(Major, major_id, "Major")
    return saved("majors", major, data)


# ---------- Admission routes ----------


@blp.route("/majors/<int:major_id>/admissions", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(AdmissionAdminSchema)
@blp.response(201, AdmissionAdminOut)
@admin_required
def create_admission(data, major_id):
    """New admission route for a major (draft)"""
    major = get_or_404(Major, major_id, "Major")
    admission = Admission(major_id=major.id)
    apply_values("admissions", admission, data)
    create("admissions", admission, current_user())
    db.session.commit()
    return dump_record(with_pending("admissions", admission))


@blp.route("/admissions/<int:admission_id>")
@blp.doc(**AUTH_DOC)
@blp.response(200, AdmissionAdminOut)
@admin_required
def get_admission(admission_id):
    """One admission route"""
    return dump_record(
        with_pending("admissions", get_or_404(Admission, admission_id, "Admission route"))
    )


@blp.route("/admissions/<int:admission_id>", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(AdmissionAdminSchema(partial=True))
@blp.response(200, SaveResultSchema)
@admin_required
def update_admission(data, admission_id):
    """Edit an admission route"""
    admission = get_or_404(Admission, admission_id, "Admission route")
    return saved("admissions", admission, data)


# ---------- Open campus events ----------


def event_out(event: OpenCampusEvent) -> dict:
    return dump_record(
        with_pending(
            "open_campus_events", event, school=event.school, campuses=event.school.campuses
        )
    )


@blp.route("/schools/<int:school_id>/events", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(EventAdminSchema)
@blp.response(201, EventAdminOut)
@admin_required
def create_event(data, school_id):
    """New open campus event (draft)"""
    school = get_or_404(School, school_id, "School")
    check_campus(school.id, data.get("campus_id"))
    event = OpenCampusEvent(school_id=school.id)
    apply_values("open_campus_events", event, data)
    create("open_campus_events", event, current_user())
    db.session.commit()
    return event_out(event)


@blp.route("/events/<int:event_id>")
@blp.doc(**AUTH_DOC)
@blp.response(200, EventAdminOut)
@admin_required
def get_event(event_id):
    """One open campus event"""
    return event_out(get_or_404(OpenCampusEvent, event_id, "Event"))


@blp.route("/events/<int:event_id>", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(EventAdminSchema(partial=True))
@blp.response(200, SaveResultSchema)
@admin_required
def update_event(data, event_id):
    """Edit an open campus event"""
    event = get_or_404(OpenCampusEvent, event_id, "Event")
    return saved("open_campus_events", event, data)


# ---------- Scholarships ----------


@blp.route("/scholarships")
@blp.doc(**AUTH_DOC)
@blp.arguments(ListArgs, location="query")
@blp.response(200, paged_schema(ScholarshipListRow, "AdminScholarshipPage"))
@admin_required
def list_scholarships(args):
    """All scholarships, drafts included"""
    query = sa.select(Scholarship)
    if args.get("q"):
        pattern = like_pattern(args["q"].strip())
        query = query.where(
            sa.or_(
                Scholarship.name_ja.ilike(pattern, escape="\\"),
                Scholarship.name_en.ilike(pattern, escape="\\"),
                Scholarship.slug.ilike(pattern, escape="\\"),
            )
        )
    if args.get("status"):
        query = query.where(Scholarship.status == args["status"])
    total = db.session.scalar(sa.select(sa.func.count()).select_from(query.subquery()))
    rows = db.session.scalars(
        query.order_by(Scholarship.updated_at.desc(), Scholarship.id)
        .offset((args["page"] - 1) * args["per_page"])
        .limit(args["per_page"])
    ).all()
    pending = pending_counts("scholarships", [s.id for s in rows])
    items = [
        {
            **{c.key: getattr(s, c.key) for c in sa.inspect(Scholarship).column_attrs},
            "pending_count": pending.get(s.id, 0),
        }
        for s in rows
    ]
    return page_response(items, total, args["page"], args["per_page"])


@blp.route("/scholarships", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(ScholarshipAdminSchema)
@blp.response(201, ScholarshipAdminOut)
@admin_required
def create_scholarship(data):
    """New scholarship (draft)"""
    check_unique(Scholarship, "slug", data["slug"])
    check_schools_exist(data.get("school_ids", []))
    scholarship = Scholarship()
    apply_values("scholarships", scholarship, data)
    create("scholarships", scholarship, current_user())
    db.session.commit()
    return dump_record(with_pending("scholarships", scholarship))


@blp.route("/scholarships/<int:scholarship_id>")
@blp.doc(**AUTH_DOC)
@blp.response(200, ScholarshipAdminOut)
@admin_required
def get_scholarship(scholarship_id):
    """One scholarship"""
    return dump_record(
        with_pending("scholarships", get_or_404(Scholarship, scholarship_id, "Scholarship"))
    )


@blp.route("/scholarships/<int:scholarship_id>", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(ScholarshipAdminSchema(partial=True))
@blp.response(200, SaveResultSchema)
@admin_required
def update_scholarship(data, scholarship_id):
    """Edit a scholarship"""
    scholarship = get_or_404(Scholarship, scholarship_id, "Scholarship")
    return saved("scholarships", scholarship, data)


# ---------- Review: approve / reject (HLD flow F7) ----------


def _proposals(ids: list[int]) -> list[ChangeProposal]:
    found = db.session.scalars(
        sa.select(ChangeProposal).where(ChangeProposal.id.in_(ids)).order_by(ChangeProposal.id)
    ).all()
    if len(found) != len(set(ids)):
        raise APIError(404, "not_found", "Change not found.")
    return list(found)


@blp.route("/proposals/<int:proposal_id>/approve", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(ApproveSchema)
@blp.response(204)
@admin_required
def approve_one(data, proposal_id):
    """Approve one change. Send `new_value` to correct the value first."""
    proposal = _proposals([proposal_id])[0]
    overrides = {proposal.id: data["new_value"]} if "new_value" in data else {}
    changed = approve([proposal], current_user(), overrides)
    db.session.commit()
    notifications.data_changed(changed)  # "this school updated its info" emails


@blp.route("/proposals/<int:proposal_id>/reject", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.response(204)
@admin_required
def reject_one(proposal_id):
    """Reject one change: nothing is written."""
    reject(_proposals([proposal_id]), current_user())
    db.session.commit()


@blp.route("/proposals/approve", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(BulkIdsSchema)
@blp.response(204)
@admin_required
def approve_many(data):
    """Approve several changes together (e.g. one whole save). All or nothing."""
    changed = approve(_proposals(data["ids"]), current_user(), {})
    db.session.commit()
    notifications.data_changed(changed)


@blp.route("/proposals/reject", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(BulkIdsSchema)
@blp.response(204)
@admin_required
def reject_many(data):
    """Reject several changes together."""
    reject(_proposals(data["ids"]), current_user())
    db.session.commit()


# ---------- Publish / unpublish / mark as checked ----------

KINDS = {
    "schools": "schools",
    "majors": "majors",
    "admissions": "admissions",
    "events": "open_campus_events",
    "scholarships": "scholarships",
}


def _record(kind: str, record_id: int):
    if kind not in KINDS:
        raise APIError(404, "not_found", "Not found.")
    table = KINDS[kind]
    return table, get_or_404(MODELS[table], record_id, "Record")


@blp.route("/<string:kind>/<int:record_id>/publish", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(PublishSchema)
@blp.response(200, PublishResultSchema)
@admin_required
def publish(data, kind, record_id):
    """Ask to publish (goes to review). Schools/majors can include their draft parts."""
    table, obj = _record(kind, record_id)
    change_set_id, count = request_publish(table, obj, current_user(), data["include_children"])
    db.session.commit()
    return {"change_set_id": change_set_id, "proposals": count}


@blp.route("/<string:kind>/<int:record_id>/unpublish", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.response(204)
@admin_required
def unpublish_record(kind, record_id):
    """Hide from students right away (status "archived")."""
    table, obj = _record(kind, record_id)
    unpublish(table, obj, current_user())
    db.session.commit()


@blp.route("/<string:kind>/<int:record_id>/verify", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.response(204)
@admin_required
def verify_record(kind, record_id):
    """Mark as checked today ("Last checked"), when the data is still correct."""
    table, obj = _record(kind, record_id)
    verify(table, obj, current_user())
    db.session.commit()

"""Approving and rejecting change proposals, publishing and unpublishing (HLD flow F7).

approve   the proposed value is written to the live record, "Last checked"
          becomes now, and it is logged. An admin may correct the value first.
reject    nothing changes; the proposal is closed.
publish   a draft (or archived record) gets a proposal "status -> published";
          optionally its draft majors / admission routes / events too.
unpublish the record is hidden right away ("archived"): wrong data must
          disappear fast, so this does not wait for review.
verify    "Last checked" becomes now, for data that was re-checked unchanged.
"""

import uuid
from datetime import UTC, datetime

import sqlalchemy as sa
from marshmallow import ValidationError

from app.admin.changes import MODELS, SCHEMAS, apply_values, audit
from app.admin.rules import check_record
from app.errors import APIError
from app.extensions import db
from app.models import ChangeProposal, Major, School, User
from app.models.enums import ProposalSource, ProposalStatus, PublishStatus

# The proposal's own value is used unless the reviewer sent a corrected one.
MISSING = object()


def _load_value(proposal: ChangeProposal, value):
    """A proposal's JSON value -> a checked Python value for the record."""
    if proposal.field == "status":
        if value not in (PublishStatus.PUBLISHED, PublishStatus.DRAFT, PublishStatus.ARCHIVED):
            raise APIError(422, "validation_error", "Unknown status.")
        return PublishStatus(value)
    try:
        loaded = SCHEMAS[proposal.target_table]().load({proposal.field: value}, partial=True)
    except ValidationError as err:
        raise APIError(
            422,
            "validation_error",
            "The value is not valid.",
            details={"json": err.messages, "proposal_id": proposal.id},
        ) from None
    return loaded[proposal.field]


def approve(
    proposals: list[ChangeProposal], admin: User, overrides: dict[int, object]
) -> list[tuple[str, int]]:
    """Approve proposals together. All are checked first; if one fails, none is applied.

    Returns the records whose information changed (not only published), so the
    caller can email students who favorited them AFTER saving (step 2.4).
    """
    for p in proposals:
        if p.status != ProposalStatus.PENDING:
            raise APIError(409, "already_reviewed", "This change was already reviewed.")

    # Group by record, so changes to the same record are checked together
    # (e.g. a new start AND a new end date).
    by_record: dict[tuple[str, int], list[ChangeProposal]] = {}
    for p in proposals:
        by_record.setdefault((p.target_table, p.target_id), []).append(p)

    now = datetime.now(UTC)
    changed: list[tuple[str, int]] = []
    for (table, target_id), group in by_record.items():
        obj = db.session.get(MODELS[table], target_id)
        if obj is None:
            raise APIError(410, "record_gone", "The record for this change no longer exists.")
        values = {}
        for p in group:
            value = overrides.get(p.id, MISSING)
            json_value = p.new_value if value is MISSING else value
            values[p.field] = _load_value(p, json_value)
            p.new_value = json_value  # keep what was really approved
        check_record(table, obj, {k: v for k, v in values.items() if k != "status"})

        apply_values(table, obj, values)
        obj.last_verified_at = now
        obj.updated_by = admin.id
        for p in group:
            p.status = ProposalStatus.APPROVED
            p.reviewed_by = admin.id
            p.reviewed_at = now
            audit(admin, "approve", table, target_id, field=p.field, proposal_id=p.id)
        if any(p.field != "status" for p in group):
            changed.append((table, target_id))
    return changed


def reject(proposals: list[ChangeProposal], admin: User) -> None:
    now = datetime.now(UTC)
    for p in proposals:
        if p.status != ProposalStatus.PENDING:
            raise APIError(409, "already_reviewed", "This change was already reviewed.")
        p.status = ProposalStatus.REJECTED
        p.reviewed_by = admin.id
        p.reviewed_at = now
        audit(admin, "reject", p.target_table, p.target_id, field=p.field, proposal_id=p.id)


def _children(table: str, obj) -> list[tuple[str, object]]:
    """Draft records that belong to this one (published together with it)."""
    found: list[tuple[str, object]] = []
    if table == "schools":
        school: School = obj
        for major in school.majors:
            if major.status != PublishStatus.PUBLISHED:
                found.append(("majors", major))
            found += _children("majors", major)
        found += [
            ("open_campus_events", e) for e in school.events if e.status != PublishStatus.PUBLISHED
        ]
    if table == "majors":
        major: Major = obj
        found += [
            ("admissions", a) for a in major.admissions if a.status != PublishStatus.PUBLISHED
        ]
    return found


def request_publish(table: str, obj, admin: User, include_children: bool) -> tuple[str | None, int]:
    """Create "status -> published" proposals. Returns (change_set_id, how many)."""
    records = [] if obj.status == PublishStatus.PUBLISHED else [(table, obj)]
    if include_children:
        records += _children(table, obj)
    if not records:
        return None, 0

    change_set_id = str(uuid.uuid4())
    for record_table, record in records:
        db.session.execute(
            sa.delete(ChangeProposal).where(
                ChangeProposal.target_table == record_table,
                ChangeProposal.target_id == record.id,
                ChangeProposal.field == "status",
                ChangeProposal.status == ProposalStatus.PENDING,
            )
        )
        db.session.add(
            ChangeProposal(
                change_set_id=change_set_id,
                target_table=record_table,
                target_id=record.id,
                field="status",
                old_value=str(record.status),
                new_value=PublishStatus.PUBLISHED.value,
                source=ProposalSource.ADMIN_EDIT,
                evidence_url=getattr(record, "source_url", None),
                created_by=admin.id,
            )
        )
    audit(
        admin, "propose_publish", table, obj.id, records=len(records), change_set_id=change_set_id
    )
    return change_set_id, len(records)


def unpublish(table: str, obj, admin: User) -> None:
    obj.status = PublishStatus.ARCHIVED
    obj.updated_by = admin.id
    # A waiting "publish" proposal would bring it back: close it.
    db.session.execute(
        sa.update(ChangeProposal)
        .where(
            ChangeProposal.target_table == table,
            ChangeProposal.target_id == obj.id,
            ChangeProposal.field == "status",
            ChangeProposal.status == ProposalStatus.PENDING,
        )
        .values(status=ProposalStatus.REJECTED, reviewed_by=admin.id, reviewed_at=datetime.now(UTC))
    )
    audit(admin, "unpublish", table, obj.id)


def verify(table: str, obj, admin: User) -> None:
    obj.last_verified_at = datetime.now(UTC)
    audit(admin, "verify", table, obj.id)

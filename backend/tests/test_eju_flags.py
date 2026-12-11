"""The "EJU required" checkbox on schools and majors, and the EJU tag on cards.

Missing data must never look like "No EJU": a school whose routes aren't entered
yet shows no EJU tag at all.
"""

from app.compare import _majors, _schools
from app.models import Admission, Major, School


def school(slug, eju_required=False):
    return School(
        slug=slug,
        type="university",
        name_ja=f"{slug}大学",
        ownership="private",
        prefecture="osaka",
        status="published",
        eju_required=eju_required,
    )


def major(owner, code="econ", eju_required=False, route_eju=None):
    """A published major; with route_eju True/False it gets one published route."""
    m = Major(
        school=owner,
        code=code,
        name_ja="経済学科",
        field="economics",
        status="published",
        eju_required=eju_required,
    )
    if route_eju is not None:
        m.admissions.append(Admission(year=2027, eju_required=route_eju, status="published"))
    return m


def cards(client, query=""):
    res = client.get(f"/api/v1/schools{query}")
    assert res.status_code == 200, res.get_json()
    return {c["slug"]: c["eju_required"] for c in res.get_json()["items"]}


def test_the_tag_comes_from_routes_and_is_unknown_without_them(client, db):
    no_routes, with_eju, without_eju = school("kindai"), school("with-eju"), school("no-eju")
    db.session.add_all(
        [
            major(no_routes),
            major(with_eju, route_eju=True),
            major(without_eju, route_eju=False),
        ]
    )
    db.session.commit()

    assert cards(client) == {"kindai": None, "with-eju": True, "no-eju": False}


def test_a_ticked_school_needs_the_eju(client, db):
    kindai = school("kindai", eju_required=True)
    db.session.add_all([major(kindai), major(kindai, "law", route_eju=False)])
    db.session.commit()

    assert cards(client) == {"kindai": True}
    assert cards(client, "?no_eju=true") == {}
    assert _schools([kindai.id])[kindai.id]["eju"] == "required"


def test_a_ticked_major_needs_the_eju(client, db):
    kindai = school("kindai")
    ticked = major(kindai, eju_required=True, route_eju=False)
    db.session.add(ticked)
    db.session.commit()

    assert cards(client) == {"kindai": True}
    assert cards(client, "?no_eju=true") == {}
    detail = client.get(f"/api/v1/majors/{ticked.id}").get_json()
    assert detail["eju_required"] is True
    assert _majors([ticked.id])[ticked.id]["eju"] == "required"


def test_one_ticked_major_does_not_tick_the_whole_school(client, db):
    kindai = school("kindai")
    db.session.add_all([major(kindai, eju_required=True), major(kindai, "art", route_eju=False)])
    db.session.commit()

    assert cards(client) == {"kindai": False}  # the art route needs no EJU
    assert cards(client, "?no_eju=true") == {"kindai": False}


def test_the_major_page_shows_the_school_checkbox(client, db):
    kindai = school("kindai", eju_required=True)
    m = major(kindai)
    db.session.add(m)
    db.session.commit()

    assert client.get(f"/api/v1/majors/{m.id}").get_json()["eju_required"] is True

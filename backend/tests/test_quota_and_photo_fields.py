"""International quota "若干名" / whole-faculty numbers, and the photo credit.

Many schools publish 若干名 ("a few") instead of a number, or one number for the
whole faculty (学部). The site must show that, not "no data" or a wrong number.
"""

from app.compare import _majors
from app.models import Major, School


def test_school_page_sends_the_photo_credit_and_major_numbers(client, db):
    school = School(
        slug="quota-u",
        type="university",
        name_ja="枠大学",
        ownership="private",
        prefecture="tokyo",
        status="published",
        photo_url="https://upload.wikimedia.org/wikipedia/commons/4/48/Photo.jpg",
        photo_credit="Kakidai, CC BY-SA 4.0",
    )
    few = Major(
        school=school,
        code="few",
        name_ja="経済学科",
        field="economics",
        status="published",
        intl_quota_few=True,
        intl_quota_whole_faculty=True,
    )
    numbered = Major(
        school=school,
        code="num",
        name_ja="法学科",
        field="law",
        status="published",
        capacity=720,
        capacity_whole_faculty=True,
        intl_quota=20,
    )
    db.session.add_all([school, few, numbered])
    db.session.commit()

    page = client.get("/api/v1/schools/quota-u").get_json()
    assert page["photo_credit"] == "Kakidai, CC BY-SA 4.0"
    majors = {m["code"]: m for m in page["majors"]}
    assert majors["few"]["intl_quota"] is None
    assert majors["few"]["intl_quota_few"] is True
    assert majors["few"]["intl_quota_whole_faculty"] is True
    assert majors["num"]["capacity_whole_faculty"] is True
    assert majors["num"]["intl_quota_few"] is False

    compared = _majors([few.id, numbered.id])
    assert compared[few.id]["intl_quota_few"] is True
    assert compared[numbered.id]["capacity_whole_faculty"] is True

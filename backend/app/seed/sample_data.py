"""Sample data for development and the demo.

EVERY SCHOOL AND SCHOLARSHIP HERE IS FICTIONAL. Names, fees and dates are made up,
so nobody mistakes them for real information. The team's real schools come in
through CSV import (step 1.12).

Dates are relative to the day you run `flask seed`, so open campus days and
deadlines are always in the near future (useful for testing reminders).
"""

from datetime import date, timedelta

from app.models import (
    Admission,
    Campus,
    HotTopic,
    HotTopicVocab,
    JpItem,
    Major,
    OpenCampusEvent,
    Scholarship,
    School,
)
from app.models.enums import PublishStatus as S
from app.timeutil import jst

SAMPLE_URL = "https://example.com/sample"
SAMPLE_NOTE_EN = "(Sample data for development. This school does not exist.)"
SAMPLE_NOTE_JA = "（開発用のサンプルデータです。実在の学校ではありません。）"

# EJU subject codes (see EjuSubject): 日本語 + 数学コース1, or 日本語 + 理科 + 数学コース2
EJU_JFL_MATH1 = ["japanese", "math1"]
EJU_JFL_SCI_MATH2 = ["japanese", "science", "math2"]


def build_schools(today: date, verified_at) -> list[School]:
    def d(days: int) -> date:
        return today + timedelta(days=days)

    def public(status=S.PUBLISHED, path=""):
        """Columns every public record shares."""
        return dict(
            status=status,
            source_url=f"{SAMPLE_URL}/{path}",
            last_verified_at=verified_at if status == S.PUBLISHED else None,
        )

    schools: list[School] = []

    # ---------- 1. University, Tokyo, private ----------
    s = School(
        slug="minato-intl",
        type="university",
        name_ja="港国際大学",
        name_en="Minato International University",
        ownership="private",
        prefecture="tokyo",
        city_ja="港区",
        city_en="Minato",
        website=f"{SAMPLE_URL}/minato",
        intl_student_page=f"{SAMPLE_URL}/minato/international",
        description_en="English-taught business and IT programs in central Tokyo, "
        "with a large international student community. " + SAMPLE_NOTE_EN,
        description_ja="東京都心で英語による経営・ITの授業を提供。留学生が多く在籍。"
        + SAMPLE_NOTE_JA,
        has_english_program=True,
        has_dormitory=True,
        **public(path="minato"),
    )
    shibaura = Campus(
        name_ja="芝浦キャンパス",
        name_en="Shibaura",
        prefecture="tokyo",
        city_ja="港区",
        city_en="Minato",
        sort_order=1,
    )
    shirokane = Campus(
        name_ja="白金キャンパス",
        name_en="Shirokane",
        prefecture="tokyo",
        city_ja="港区",
        city_en="Minato",
        sort_order=2,
    )
    s.campuses = [shibaura, shirokane]
    s.majors = [
        Major(
            code="intl-business",
            campus=shibaura,
            faculty_ja="国際経営学部",
            faculty_en="Faculty of International Business",
            name_ja="国際経営学科",
            name_en="International Business",
            field="business",
            degree="bachelor",
            duration_years=4,
            capacity=200,
            intl_quota=30,
            tuition_yearly=1_150_000,
            entrance_fee=250_000,
            admissions=[
                Admission(
                    year=2027,
                    name_ja="私費外国人留学生入試",
                    name_en="International student admission",
                    exam_types=["eju", "documents", "interview"],
                    eju_required=True,
                    eju_subjects=EJU_JFL_MATH1,
                    jlpt_min_level=2,
                    application_start=d(10),
                    application_end=d(40),
                    exam_date=d(60),
                    result_date=d(75),
                    **public(path="minato/admissions"),
                )
            ],
            **public(path="minato/business"),
        ),
        Major(
            code="computer-science",
            campus=shibaura,
            faculty_ja="情報科学部",
            faculty_en="Faculty of Informatics",
            name_ja="情報科学科",
            name_en="Computer Science",
            field="it",
            degree="bachelor",
            duration_years=4,
            capacity=120,
            intl_quota=20,
            tuition_yearly=1_380_000,
            entrance_fee=250_000,
            admissions=[
                Admission(
                    year=2027,
                    name_ja="私費外国人留学生入試",
                    name_en="International student admission",
                    exam_types=["eju", "documents", "interview"],
                    eju_required=True,
                    eju_subjects=EJU_JFL_SCI_MATH2,
                    jlpt_min_level=2,
                    application_start=d(10),
                    application_end=d(40),
                    exam_date=d(60),
                    result_date=d(75),
                    **public(path="minato/admissions"),
                )
            ],
            **public(path="minato/cs"),
        ),
        Major(
            code="japanese-studies",
            campus=shirokane,
            faculty_ja="文学部",
            faculty_en="Faculty of Letters",
            name_ja="日本語日本文化学科",
            name_en="Japanese Language and Culture",
            field="japanese",
            degree="bachelor",
            duration_years=4,
            capacity=80,
            intl_quota=15,
            tuition_yearly=1_050_000,
            entrance_fee=250_000,
            admissions=[
                Admission(
                    year=2027,
                    name_ja="私費外国人留学生入試",
                    name_en="International student admission",
                    exam_types=["eju", "documents", "essay"],
                    eju_required=True,
                    eju_subjects=["japanese"],
                    jlpt_min_level=1,
                    application_start=d(10),
                    application_end=d(40),
                    exam_date=d(60),
                    result_date=d(75),
                    **public(path="minato/admissions"),
                )
            ],
            **public(path="minato/japanese"),
        ),
    ]
    s.events = [
        OpenCampusEvent(
            campus=shibaura,
            title_ja="留学生向けオープンキャンパス",
            title_en="Open Campus for international students",
            start_at=jst(d(12), 10),
            end_at=jst(d(12), 15),
            place_ja="芝浦キャンパス",
            place_en="Shibaura campus",
            for_international=True,
            reservation_url=f"{SAMPLE_URL}/minato/oc",
            **public(path="minato/oc"),
        )
    ]
    schools.append(s)

    # ---------- 2. University, Osaka, public ----------
    s = School(
        slug="naniwa-tech",
        type="university",
        name_ja="浪速工科大学",
        name_en="Naniwa University of Technology",
        ownership="public",
        prefecture="osaka",
        city_ja="吹田市",
        city_en="Suita",
        website=f"{SAMPLE_URL}/naniwa",
        intl_student_page=f"{SAMPLE_URL}/naniwa/international",
        description_en="A public university of engineering and information science. "
        + SAMPLE_NOTE_EN,
        description_ja="工学・情報科学の公立大学。" + SAMPLE_NOTE_JA,
        has_dormitory=True,
        **public(path="naniwa"),
    )
    suita = Campus(
        name_ja="吹田キャンパス",
        name_en="Suita",
        prefecture="osaka",
        city_ja="吹田市",
        city_en="Suita",
        sort_order=1,
    )
    s.campuses = [suita]
    s.majors = [
        Major(
            code="mechanical",
            campus=suita,
            faculty_ja="工学部",
            faculty_en="Faculty of Engineering",
            name_ja="機械工学科",
            name_en="Mechanical Engineering",
            field="engineering",
            degree="bachelor",
            duration_years=4,
            capacity=150,
            intl_quota=10,
            tuition_yearly=535_800,
            entrance_fee=282_000,
            admissions=[
                Admission(
                    year=2027,
                    name_ja="私費外国人留学生特別選抜",
                    name_en="Special selection for international students",
                    exam_types=["eju", "documents"],
                    eju_required=True,
                    eju_subjects=EJU_JFL_SCI_MATH2,
                    jlpt_min_level=1,
                    application_start=d(20),
                    application_end=d(35),
                    exam_date=d(55),
                    result_date=d(70),
                    **public(path="naniwa/admissions"),
                )
            ],
            **public(path="naniwa/mech"),
        ),
        Major(
            code="info-engineering",
            campus=suita,
            faculty_ja="工学部",
            faculty_en="Faculty of Engineering",
            name_ja="情報工学科",
            name_en="Information Engineering",
            field="it",
            degree="bachelor",
            duration_years=4,
            capacity=100,
            intl_quota=8,
            tuition_yearly=535_800,
            entrance_fee=282_000,
            admissions=[
                Admission(
                    year=2027,
                    name_ja="私費外国人留学生特別選抜",
                    name_en="Special selection for international students",
                    exam_types=["eju", "documents"],
                    eju_required=True,
                    eju_subjects=EJU_JFL_SCI_MATH2,
                    jlpt_min_level=1,
                    application_start=d(20),
                    application_end=d(35),
                    exam_date=d(55),
                    result_date=d(70),
                    **public(path="naniwa/admissions"),
                )
            ],
            **public(path="naniwa/info"),
        ),
    ]
    s.events = [
        OpenCampusEvent(
            title_ja="オンライン大学説明会",
            title_en="Online information session",
            start_at=jst(d(19), 13),
            end_at=jst(d(19), 14, 30),
            place_ja="オンライン（Zoom）",
            place_en="Online (Zoom)",
            is_online=True,
            for_international=True,
            reservation_url=f"{SAMPLE_URL}/naniwa/oc",
            **public(path="naniwa/oc"),
        )
    ]
    schools.append(s)

    # ---------- 3. Vocational school (専門学校), Tokyo ----------
    s = School(
        slug="shibuya-digital",
        type="vocational",
        name_ja="渋谷デジタルアーツ専門学校",
        name_en="Shibuya Digital Arts College",
        ownership="private",
        prefecture="tokyo",
        city_ja="渋谷区",
        city_en="Shibuya",
        website=f"{SAMPLE_URL}/shibuya",
        intl_student_page=f"{SAMPLE_URL}/shibuya/international",
        description_en="Two-year programs in game programming and graphic design. "
        + SAMPLE_NOTE_EN,
        description_ja="ゲームプログラミングとグラフィックデザインの2年制学科。" + SAMPLE_NOTE_JA,
        **public(path="shibuya"),
    )
    s.majors = [
        Major(
            code="game-programming",
            name_ja="ゲームプログラミング科",
            name_en="Game Programming",
            field="it",
            degree="diploma",
            duration_years=2,
            capacity=40,
            intl_quota=15,
            tuition_yearly=1_100_000,
            entrance_fee=150_000,
            admissions=[
                Admission(
                    year=2027,
                    name_ja="留学生入試",
                    name_en="International student admission",
                    exam_types=["own_exam", "interview"],
                    eju_required=False,
                    jlpt_min_level=2,
                    application_start=d(-5),
                    application_end=d(25),
                    exam_date=d(32),
                    result_date=d(39),
                    **public(path="shibuya/admissions"),
                )
            ],
            **public(path="shibuya/game"),
        ),
        Major(
            code="graphic-design",
            name_ja="グラフィックデザイン科",
            name_en="Graphic Design",
            field="design",
            degree="diploma",
            duration_years=2,
            capacity=40,
            intl_quota=10,
            tuition_yearly=1_050_000,
            entrance_fee=150_000,
            admissions=[
                Admission(
                    year=2027,
                    name_ja="留学生入試",
                    name_en="International student admission",
                    exam_types=["documents", "interview"],
                    eju_required=False,
                    jlpt_min_level=2,
                    application_start=d(-5),
                    application_end=d(25),
                    exam_date=d(32),
                    result_date=d(39),
                    **public(path="shibuya/admissions"),
                )
            ],
            **public(path="shibuya/design"),
        ),
    ]
    s.events = [
        OpenCampusEvent(
            title_ja="体験入学（ゲーム・デザイン）",
            title_en="Trial class: games and design",
            start_at=jst(d(5), 11),
            end_at=jst(d(5), 16),
            place_ja="本校舎",
            place_en="Main building",
            reservation_url=f"{SAMPLE_URL}/shibuya/oc",
            **public(path="shibuya/oc"),
        )
    ]
    schools.append(s)

    # ---------- 4. Junior college (短期大学), Fukuoka ----------
    s = School(
        slug="hakata-business",
        type="junior_college",
        name_ja="博多ビジネス短期大学",
        name_en="Hakata Business Junior College",
        ownership="private",
        prefecture="fukuoka",
        city_ja="福岡市博多区",
        city_en="Hakata, Fukuoka",
        website=f"{SAMPLE_URL}/hakata",
        intl_student_page=f"{SAMPLE_URL}/hakata/international",
        description_en="Two-year business and IT programs with job-hunting support. "
        + SAMPLE_NOTE_EN,
        description_ja="就職支援が充実した2年制のビジネス・IT学科。" + SAMPLE_NOTE_JA,
        has_dormitory=True,
        **public(path="hakata"),
    )
    s.majors = [
        Major(
            code="business-it",
            name_ja="ビジネスIT学科",
            name_en="Business IT",
            field="it",
            degree="associate",
            duration_years=2,
            capacity=60,
            intl_quota=20,
            tuition_yearly=900_000,
            entrance_fee=200_000,
            admissions=[
                Admission(
                    year=2027,
                    name_ja="留学生選抜",
                    name_en="International student selection",
                    exam_types=["documents", "interview", "essay"],
                    eju_required=False,
                    jlpt_min_level=3,
                    application_start=d(0),
                    application_end=d(30),
                    exam_date=d(37),
                    result_date=d(44),
                    **public(path="hakata/admissions"),
                )
            ],
            **public(path="hakata/bit"),
        ),
        Major(
            code="tourism",
            name_ja="観光ビジネス学科",
            name_en="Tourism Business",
            field="business",
            degree="associate",
            duration_years=2,
            capacity=50,
            intl_quota=20,
            tuition_yearly=880_000,
            entrance_fee=200_000,
            admissions=[
                Admission(
                    year=2027,
                    name_ja="留学生選抜",
                    name_en="International student selection",
                    exam_types=["documents", "interview"],
                    eju_required=False,
                    jlpt_min_level=3,
                    application_start=d(0),
                    application_end=d(30),
                    exam_date=d(37),
                    result_date=d(44),
                    **public(path="hakata/admissions"),
                )
            ],
            **public(path="hakata/tourism"),
        ),
    ]
    s.events = [
        OpenCampusEvent(
            title_ja="オープンキャンパス",
            title_en="Open Campus",
            start_at=jst(d(26), 10),
            end_at=jst(d(26), 13),
            place_ja="博多キャンパス",
            place_en="Hakata campus",
            for_international=True,
            reservation_url=f"{SAMPLE_URL}/hakata/oc",
            **public(path="hakata/oc"),
        )
    ]
    schools.append(s)

    # ---------- 5. DRAFT: vocational school, Kanagawa (hidden from students) ----------
    s = School(
        slug="yokohama-it",
        type="vocational",
        name_ja="横浜ITカレッジ",
        name_en="Yokohama IT College",
        ownership="private",
        prefecture="kanagawa",
        city_ja="横浜市",
        city_en="Yokohama",
        description_en="Web and AI courses. Still a draft: students cannot see it. "
        + SAMPLE_NOTE_EN,
        **public(status=S.DRAFT, path="yokohama"),
    )
    s.majors = [
        Major(
            code="web-ai",
            name_ja="Web・AI学科",
            name_en="Web & AI",
            field="it",
            degree="diploma",
            duration_years=2,
            capacity=40,
            intl_quota=20,
            tuition_yearly=980_000,
            entrance_fee=100_000,
            **public(status=S.DRAFT, path="yokohama/web-ai"),
        )
    ]
    s.events = [
        OpenCampusEvent(
            title_ja="学校説明会",
            title_en="School information session",
            start_at=jst(d(8), 14),
            **public(status=S.DRAFT, path="yokohama/oc"),
        )
    ]
    schools.append(s)

    return schools


def build_scholarships(today: date, verified_at, schools: dict[str, School]) -> list[Scholarship]:
    def d(days: int) -> date:
        return today + timedelta(days=days)

    common = dict(
        status=S.PUBLISHED, last_verified_at=verified_at, source_url=f"{SAMPLE_URL}/scholarships"
    )
    return [
        Scholarship(
            slug="sample-gov-study",
            name_ja="留学生学習奨励費（サンプル）",
            name_en="Study Encouragement Scholarship (sample)",
            provider_ja="政府系機関（サンプル）",
            provider_en="Government agency (sample)",
            provider_type="government",
            amount_type="monthly",
            amount=48_000,
            period_ja="1年間",
            period_en="1 year",
            language_school_ok=True,
            can_combine=False,
            jlpt_min_level=2,
            tags_en=["Language school OK", "JLPT N2+"],
            tags_ja=["日本語学校在学中OK", "JLPT N2以上"],
            application_start=d(5),
            application_end=d(45),
            url=f"{SAMPLE_URL}/gov",
            **common,
        ),
        Scholarship(
            slug="sakura-foundation",
            name_ja="さくら国際交流財団奨学金",
            name_en="Sakura International Exchange Foundation Scholarship",
            provider_ja="さくら国際交流財団",
            provider_en="Sakura International Exchange Foundation",
            provider_type="private_foundation",
            amount_type="monthly",
            amount=50_000,
            period_ja="2年間",
            period_en="2 years",
            apply_before_entry=True,
            tags_en=["Apply before entry", "Interview"],
            tags_ja=["入学前に応募", "面接あり"],
            application_start=d(0),
            application_end=d(21),
            url=f"{SAMPLE_URL}/sakura",
            **common,
        ),
        Scholarship(
            slug="minato-ward",
            name_ja="港区留学生奨学金（サンプル）",
            name_en="Minato Ward Scholarship (sample)",
            provider_ja="港区（サンプル）",
            provider_en="Minato Ward (sample)",
            provider_type="local_government",
            amount_type="monthly",
            amount=30_000,
            period_ja="1年間",
            period_en="1 year",
            can_combine=True,
            tags_en=["Live in the area"],
            tags_ja=["区内在住"],
            application_start=d(15),
            application_end=d(50),
            url=f"{SAMPLE_URL}/ward",
            **common,
        ),
        Scholarship(
            slug="minato-tuition-reduction",
            name_ja="港国際大学 授業料減免",
            name_en="Minato International University Tuition Reduction",
            provider_ja="港国際大学",
            provider_en="Minato International University",
            provider_type="school",
            amount_type="tuition_reduction",
            reduction_rate=30,
            period_ja="1年間（更新可）",
            period_en="1 year (renewable)",
            can_combine=True,
            tags_en=["Enrolled students", "Grades"],
            tags_ja=["在学生", "成績基準あり"],
            application_start=d(60),
            application_end=d(90),
            url=f"{SAMPLE_URL}/minato/reduction",
            schools=[schools["minato-intl"]],
            **common,
        ),
        Scholarship(
            slug="mirai-tech",
            name_ja="未来テック財団奨学金",
            name_en="Mirai Tech Foundation Scholarship",
            provider_ja="未来テック財団",
            provider_en="Mirai Tech Foundation",
            provider_type="private_foundation",
            amount_type="monthly",
            amount=40_000,
            period_ja="1年間",
            period_en="1 year",
            jlpt_min_level=2,
            tags_en=["IT majors", "Essay"],
            tags_ja=["IT系学科", "作文あり"],
            application_start=d(3),
            application_end=d(33),
            url=f"{SAMPLE_URL}/mirai",
            **common,
        ),
        Scholarship(
            slug="shibuya-first-year",
            name_ja="渋谷デジタルアーツ 新入生奨学金",
            name_en="Shibuya Digital Arts First-year Scholarship",
            provider_ja="渋谷デジタルアーツ専門学校",
            provider_en="Shibuya Digital Arts College",
            provider_type="school",
            amount_type="yearly",
            amount=200_000,
            period_ja="1年次のみ",
            period_en="First year only",
            tags_en=["First year only"],
            tags_ja=["1年次のみ"],
            application_start=d(-5),
            application_end=d(25),
            url=f"{SAMPLE_URL}/shibuya/sch",
            schools=[schools["shibuya-digital"]],
            **common,
        ),
    ]


def build_jp_items() -> list[JpItem]:
    source = "NxtStep sample (replaced by an open dataset in Phase 3)"

    def vocab(level, order, word, reading, meaning, example):
        return JpItem(
            level=level,
            category="vocab",
            title=word,
            sort_order=order,
            source=source,
            content_json={
                "word": word,
                "reading": reading,
                "meaning_en": meaning,
                "example_ja": example,
            },
        )

    return [
        vocab(2, 1, "挑戦", "ちょうせん", "challenge", "新しいことに挑戦する。"),
        vocab(2, 2, "申請", "しんせい", "application (official)", "ビザを申請する。"),
        vocab(2, 3, "締め切り", "しめきり", "deadline", "締め切りは来週です。"),
        vocab(2, 4, "奨学金", "しょうがくきん", "scholarship", "奨学金に応募した。"),
        vocab(2, 5, "募集", "ぼしゅう", "recruitment", "留学生を募集している。"),
        vocab(2, 6, "提出", "ていしゅつ", "submission", "書類を提出する。"),
        vocab(3, 1, "準備", "じゅんび", "preparation", "試験の準備をする。"),
        vocab(3, 2, "説明", "せつめい", "explanation", "先生が説明してくれた。"),
        vocab(3, 3, "経験", "けいけん", "experience", "いい経験になった。"),
        vocab(1, 1, "懸念", "けねん", "concern", "費用について懸念がある。"),
        vocab(1, 2, "顕著", "けんちょ", "remarkable", "顕著な成果を上げた。"),
        JpItem(
            level=2,
            category="kanji",
            title="募",
            sort_order=1,
            source=source,
            content_json={
                "kanji": "募",
                "on": ["ボ"],
                "kun": ["つの(る)"],
                "meaning_en": "recruit, gather",
                "examples": ["募集", "応募"],
            },
        ),
        JpItem(
            level=2,
            category="kanji",
            title="締",
            sort_order=2,
            source=source,
            content_json={
                "kanji": "締",
                "on": ["テイ"],
                "kun": ["し(める)"],
                "meaning_en": "tighten, close",
                "examples": ["締め切り"],
            },
        ),
        JpItem(
            level=2,
            category="grammar",
            title="〜にもかかわらず",
            sort_order=1,
            source=source,
            content_json={
                "pattern": "〜にもかかわらず",
                "meaning_en": "despite, although",
                "example_ja": "雨にもかかわらず、多くの人が来た。",
            },
        ),
        JpItem(
            level=2,
            category="grammar",
            title="〜に応じて",
            sort_order=2,
            source=source,
            content_json={
                "pattern": "〜に応じて",
                "meaning_en": "depending on, in response to",
                "example_ja": "成績に応じて奨学金の額が決まる。",
            },
        ),
        JpItem(
            level=2,
            category="reading",
            title="留学生の一日",
            sort_order=1,
            source=source,
            content_json={
                "text_ja": "私は毎朝七時に起きて、日本語学校へ行きます。午後は"
                "アルバイトをして、夜は大学の入試の勉強をしています。",
                "questions": [{"q": "午後は何をしますか。", "a": "アルバイト"}],
            },
        ),
    ]


def build_hot_topics(today: date, verified_at) -> list[HotTopic]:
    def topic(position, title, summary, words):
        return HotTopic(
            topic_date=today,
            position=position,
            title_ja=title,
            summary_ja=summary,
            source_url=f"{SAMPLE_URL}/news/{position}",
            status="published",
            published_at=verified_at,
            vocab=[
                HotTopicVocab(word=w, reading=r, meaning_en=m, jlpt_level=lv, sort_order=i)
                for i, (w, r, m, lv) in enumerate(words)
            ],
        )

    return [
        topic(
            1,
            "【サンプル】大学の入試説明会が増えています",
            "留学生のための入試説明会をオンラインで開く大学が増えています。"
            "自分の国から参加できるので、便利だという声があります。",
            [
                ("挑戦", "ちょうせん", "challenge", 2),
                ("申請", "しんせい", "application", 2),
                ("懸念", "けねん", "concern", 1),
            ],
        ),
        topic(
            2,
            "【サンプル】冬の電気代を節約する方法",
            "寒い季節は電気代が高くなります。専門家は、カーテンを厚くすることや"
            "部屋の温度を少し下げることをすすめています。",
            [("節約", "せつやく", "saving", 3), ("温度", "おんど", "temperature", 3)],
        ),
        topic(
            3,
            "【サンプル】新しい奨学金の募集が始まりました",
            "ある財団が、ITを勉強する留学生のための奨学金の募集を始めました。"
            "締め切りは来月の末です。",
            [
                ("募集", "ぼしゅう", "recruitment", 2),
                ("締め切り", "しめきり", "deadline", 2),
                ("財団", "ざいだん", "foundation", 1),
            ],
        ),
    ]

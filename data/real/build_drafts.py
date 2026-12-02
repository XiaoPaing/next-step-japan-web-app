"""Builds the first draft of the real school data (step 1.12).

    py data/real/build_drafts.py      -> writes the CSV files next to this script

Claude wrote these rows from general knowledge and checked that every website
address exists (2026-12-02). They are DRAFTS: the team must check every row
against the school's official pages before an admin publishes it
(see CHECKLIST.md). Unsure values are left blank on purpose.

After the team has started editing the CSV files, edit the CSV files directly
and stop using this script (running it again would overwrite your fixes).
"""

import csv
from pathlib import Path

HERE = Path(__file__).parent

# ---------- schools ----------
# slug, type, name_ja, name_en, ownership, prefecture, city_ja, city_en, website,
# description_en, description_ja, has_english_program
S = [
    # Tokyo: universities
    ("tokyo-univ-technology", "university", "東京工科大学", "Tokyo University of Technology", "private", "tokyo",
     "八王子市", "Hachioji", "https://www.teu.ac.jp/",
     "Private university with campuses in Hachioji and Kamata, strong in computer science, media and design.",
     "八王子と蒲田にキャンパスを持つ私立大学。コンピュータサイエンス・メディア・デザインに強い。", ""),
    ("univ-tokyo", "university", "東京大学", "The University of Tokyo", "national", "tokyo",
     "文京区", "Bunkyo", "https://www.u-tokyo.ac.jp/",
     "National university in Tokyo. The PEAK programs are taught in English.",
     "東京の国立大学。PEAKプログラムは英語で学べる。", "yes"),
    ("waseda", "university", "早稲田大学", "Waseda University", "private", "tokyo",
     "新宿区", "Shinjuku", "https://www.waseda.jp/",
     "Large private university with many international students and English-taught degree programs.",
     "留学生が多く、英語で学位が取れるプログラムもある大規模な私立大学。", "yes"),
    ("keio", "university", "慶應義塾大学", "Keio University", "private", "tokyo",
     "港区", "Minato", "https://www.keio.ac.jp/",
     "One of Japan's oldest private universities, with English-taught programs in some faculties.",
     "日本で最も歴史のある私立大学の一つ。一部の学部に英語で学べるプログラムがある。", "yes"),
    ("sophia", "university", "上智大学", "Sophia University", "private", "tokyo",
     "千代田区", "Chiyoda", "https://www.sophia.ac.jp/",
     "Private university in central Tokyo; the Faculty of Liberal Arts teaches in English.",
     "東京都心の私立大学。国際教養学部は英語で授業を行う。", "yes"),
    ("meiji", "university", "明治大学", "Meiji University", "private", "tokyo",
     "千代田区", "Chiyoda", "https://www.meiji.ac.jp/",
     "Large private university in Tokyo with business, Japanese studies and science faculties.",
     "経営・国際日本学・理工などの学部がある東京の大規模私立大学。", ""),
    ("toyo", "university", "東洋大学", "Toyo University", "private", "tokyo",
     "文京区", "Bunkyo", "https://www.toyo.ac.jp/",
     "Private university in Tokyo; its INIAD faculty focuses on information networking and design.",
     "東京の私立大学。情報連携学部（INIAD）では情報とデザインを学ぶ。", ""),
    ("takushoku", "university", "拓殖大学", "Takushoku University", "private", "tokyo",
     "文京区", "Bunkyo", "https://www.takushoku-u.ac.jp/",
     "Private university with a long history of accepting international students.",
     "留学生の受け入れに長い歴史がある私立大学。", ""),
    # Osaka: universities
    ("osaka-u", "university", "大阪大学", "Osaka University", "national", "osaka",
     "吹田市", "Suita", "https://www.osaka-u.ac.jp/",
     "National university in Osaka with campuses in Suita and Toyonaka.",
     "吹田と豊中にキャンパスがある大阪の国立大学。", "yes"),
    ("kansai-u", "university", "関西大学", "Kansai University", "private", "osaka",
     "吹田市", "Suita", "https://www.kansai-u.ac.jp/",
     "Large private university in Osaka with commerce, informatics and engineering faculties.",
     "商学・総合情報・理工系の学部がある大阪の大規模私立大学。", ""),
    ("kindai", "university", "近畿大学", "Kindai University", "private", "osaka",
     "東大阪市", "Higashiosaka", "https://www.kindai.ac.jp/",
     "Large private university in Higashiosaka with informatics and business faculties.",
     "情報学部や経営学部がある東大阪市の大規模私立大学。", ""),
    ("omu", "university", "大阪公立大学", "Osaka Metropolitan University", "public", "osaka",
     "", "", "https://www.omu.ac.jp/",
     "Public university founded in 2022 by merging Osaka City University and Osaka Prefecture University.",
     "2022年に大阪市立大学と大阪府立大学が統合してできた公立大学。", ""),
    # Fukuoka: universities
    ("kyushu-u", "university", "九州大学", "Kyushu University", "national", "fukuoka",
     "福岡市", "Fukuoka", "https://www.kyushu-u.ac.jp/",
     "National university in Fukuoka; most faculties are on the Ito campus.",
     "福岡の国立大学。多くの学部が伊都キャンパスにある。", "yes"),
    ("fukuoka-u", "university", "福岡大学", "Fukuoka University", "private", "fukuoka",
     "福岡市", "Fukuoka", "https://www.fukuoka-u.ac.jp/",
     "Large private university in Fukuoka City with commerce and engineering faculties.",
     "商学部や工学部がある福岡市の大規模私立大学。", ""),
    ("seinan", "university", "西南学院大学", "Seinan Gakuin University", "private", "fukuoka",
     "福岡市", "Fukuoka", "https://www.seinan-gu.ac.jp/",
     "Private university in Fukuoka City known for international and cultural studies.",
     "国際文化学部などで知られる福岡市の私立大学。", ""),
    # 専門学校 (vocational)
    ("nihon-kogakuin", "vocational", "日本工学院専門学校", "Nihon Kogakuin College", "private", "tokyo",
     "大田区", "Ota", "https://www.neec.ac.jp/",
     "Large vocational college in Kamata, Tokyo, with IT, game, CG and engineering courses.",
     "東京・蒲田の大規模な専門学校。IT・ゲーム・CG・工学系の学科がある。", ""),
    ("hal-tokyo", "vocational", "専門学校HAL東京", "HAL Tokyo", "private", "tokyo",
     "新宿区", "Shinjuku", "https://www.hal.ac.jp/tokyo",
     "Vocational college in Shinjuku for IT, games, CG and design.",
     "新宿にあるIT・ゲーム・CG・デザインの専門学校。", ""),
    ("bunka-fashion", "vocational", "文化服装学院", "Bunka Fashion College", "private", "tokyo",
     "渋谷区", "Shibuya", "https://www.bunka-fc.ac.jp/",
     "Fashion college in Tokyo with many international students.",
     "留学生も多いファッションの専門学校。", ""),
    ("tsuji", "vocational", "辻調理師専門学校", "Tsuji Culinary Institute", "private", "osaka",
     "大阪市", "Osaka", "https://www.tsuji.ac.jp/",
     "Culinary school in Osaka teaching Japanese, Western and Chinese cooking.",
     "日本料理・西洋料理・中国料理などを学ぶ大阪の調理師専門学校。", ""),
    ("hal-osaka", "vocational", "専門学校HAL大阪", "HAL Osaka", "private", "osaka",
     "大阪市", "Osaka", "https://www.hal.ac.jp/osaka",
     "Vocational college near Osaka Station for IT, games, CG and design.",
     "大阪駅近くにあるIT・ゲーム・CG・デザインの専門学校。", ""),
    ("fukuoka-tech", "vocational", "福岡デザイン&テクノロジー専門学校", "Fukuoka Design & Technology College",
     "private", "fukuoka", "福岡市", "Fukuoka", "https://www.fca.ac.jp/",
     "Vocational college in Fukuoka for design, games and technology.",
     "デザイン・ゲーム・テクノロジーを学ぶ福岡の専門学校。", ""),
    # 短期大学 (junior colleges)
    ("otsuma-jc", "junior_college", "大妻女子大学短期大学部", "Otsuma Women's University Junior College",
     "private", "tokyo", "千代田区", "Chiyoda", "https://www.otsuma.ac.jp/",
     "Women's junior college in central Tokyo.", "東京都心にある女子の短期大学。", ""),
    ("toita-jc", "junior_college", "戸板女子短期大学", "Toita Women's College", "private", "tokyo",
     "港区", "Minato", "https://www.toita.ac.jp/",
     "Women's junior college in Minato, Tokyo.", "東京・港区にある女子の短期大学。", ""),
    ("osaka-jogakuin-jc", "junior_college", "大阪女学院短期大学", "Osaka Jogakuin Junior College",
     "private", "osaka", "大阪市", "Osaka", "https://www.wilmina.ac.jp/",
     "Junior college in Osaka known for English education.", "英語教育で知られる大阪の短期大学。", ""),
    ("fukuoka-jc", "junior_college", "福岡短期大学", "Fukuoka Junior College", "private", "fukuoka",
     "太宰府市", "Dazaifu", "https://www.fukuoka-wjc.ac.jp/",
     "Junior college in Fukuoka Prefecture (formerly a women's college; co-ed from April 2026).",
     "福岡県の短期大学（旧・福岡女子短期大学。2026年4月から男女共学）。", ""),
]

# ---------- campuses ----------
# school_slug, name_ja, name_en, prefecture, city_ja, city_en
C = [
    ("tokyo-univ-technology", "八王子キャンパス", "Hachioji", "tokyo", "八王子市", "Hachioji"),
    ("tokyo-univ-technology", "蒲田キャンパス", "Kamata", "tokyo", "大田区", "Ota"),
    ("nihon-kogakuin", "蒲田キャンパス", "Kamata", "tokyo", "大田区", "Ota"),
    ("waseda", "早稲田キャンパス", "Waseda", "tokyo", "新宿区", "Shinjuku"),
    ("waseda", "西早稲田キャンパス", "Nishi-Waseda", "tokyo", "新宿区", "Shinjuku"),
    ("toyo", "白山キャンパス", "Hakusan", "tokyo", "文京区", "Bunkyo"),
    ("toyo", "赤羽台キャンパス", "Akabanedai", "tokyo", "北区", "Kita"),
    ("osaka-u", "吹田キャンパス", "Suita", "osaka", "吹田市", "Suita"),
    ("osaka-u", "豊中キャンパス", "Toyonaka", "osaka", "豊中市", "Toyonaka"),
    ("kyushu-u", "伊都キャンパス", "Ito", "fukuoka", "福岡市", "Fukuoka"),
]

# ---------- majors ----------
# school_slug, code, campus_name_ja, faculty_ja, faculty_en, name_ja, name_en, field, degree, duration_years
B, A, D, AD = "bachelor", "associate", "diploma", "advanced_diploma"
M = [
    ("tokyo-univ-technology", "computer-science", "八王子キャンパス", "コンピュータサイエンス学部", "School of Computer Science",
     "コンピュータサイエンス学科", "Computer Science", "it", B, 4),
    ("tokyo-univ-technology", "media-science", "八王子キャンパス", "メディア学部", "School of Media Science",
     "メディア学科", "Media Science", "design", B, 4),
    ("tokyo-univ-technology", "design", "蒲田キャンパス", "デザイン学部", "School of Design",
     "デザイン学科", "Design", "design", B, 4),
    ("tokyo-univ-technology", "mechanical-engineering", "八王子キャンパス", "工学部", "School of Engineering",
     "機械工学科", "Mechanical Engineering", "engineering", B, 4),
    ("univ-tokyo", "peak-japan-east-asia", "", "教養学部", "College of Arts and Sciences",
     "国際日本研究コース（PEAK）", "Japan in East Asia (PEAK)", "humanities", B, 4),
    ("waseda", "liberal-studies", "早稲田キャンパス", "国際教養学部", "School of International Liberal Studies",
     "国際教養学科", "International Liberal Studies", "humanities", B, 4),
    ("waseda", "economics", "早稲田キャンパス", "政治経済学部", "School of Political Science and Economics",
     "経済学科", "Economics", "economics", B, 4),
    ("waseda", "computer-science", "西早稲田キャンパス", "基幹理工学部", "School of Fundamental Science and Engineering",
     "情報理工学科", "Computer Science and Communications Engineering", "it", B, 4),
    ("keio", "economics", "", "経済学部", "Faculty of Economics", "経済学科", "Economics", "economics", B, 4),
    ("sophia", "liberal-arts", "", "国際教養学部", "Faculty of Liberal Arts",
     "国際教養学科", "Liberal Arts", "humanities", B, 4),
    ("sophia", "management", "", "経済学部", "Faculty of Economics", "経営学科", "Management", "business", B, 4),
    ("meiji", "business-administration", "", "経営学部", "School of Business Administration",
     "経営学科", "Business Administration", "business", B, 4),
    ("meiji", "japanese-studies", "", "国際日本学部", "School of Global Japanese Studies",
     "国際日本学科", "Global Japanese Studies", "humanities", B, 4),
    ("meiji", "computer-science", "", "理工学部", "School of Science and Technology",
     "情報科学科", "Computer Science", "it", B, 4),
    ("toyo", "iniad", "赤羽台キャンパス", "情報連携学部", "Faculty of Information Networking for Innovation and Design",
     "情報連携学科", "Information Networking for Innovation and Design", "it", B, 4),
    ("toyo", "business-administration", "白山キャンパス", "経営学部", "Faculty of Business Administration",
     "経営学科", "Business Administration", "business", B, 4),
    ("takushoku", "business-administration", "", "商学部", "Faculty of Commerce",
     "経営学科", "Business Administration", "business", B, 4),
    ("takushoku", "computer-science", "", "工学部", "Faculty of Engineering",
     "情報工学科", "Computer Science", "it", B, 4),
    ("osaka-u", "information-science", "豊中キャンパス", "基礎工学部", "School of Engineering Science",
     "情報科学科", "Information and Computer Sciences", "it", B, 4),
    ("osaka-u", "economics", "豊中キャンパス", "経済学部", "School of Economics",
     "経済・経営学科", "Economics and Business", "economics", B, 4),
    ("kansai-u", "commerce", "", "商学部", "Faculty of Commerce", "商学科", "Commerce", "business", B, 4),
    ("kansai-u", "informatics", "", "総合情報学部", "Faculty of Informatics",
     "総合情報学科", "Informatics", "it", B, 4),
    ("kindai", "informatics", "", "情報学部", "Faculty of Informatics", "情報学科", "Informatics", "it", B, 4),
    ("kindai", "business-administration", "", "経営学部", "Faculty of Business Administration",
     "経営学科", "Business Administration", "business", B, 4),
    ("omu", "economics", "", "経済学部", "School of Economics", "経済学科", "Economics", "economics", B, 4),
    ("omu", "information-engineering", "", "工学部", "School of Engineering",
     "情報工学科", "Information Engineering", "it", B, 4),
    ("kyushu-u", "economics", "伊都キャンパス", "経済学部", "School of Economics",
     "経済・経営学科", "Economics and Business Administration", "economics", B, 4),
    ("kyushu-u", "electrical-information", "伊都キャンパス", "工学部", "School of Engineering",
     "電気情報工学科", "Electrical Engineering and Computer Science", "it", B, 4),
    ("fukuoka-u", "commerce", "", "商学部", "Faculty of Commerce", "商学科", "Commerce", "business", B, 4),
    ("fukuoka-u", "electronics-computer", "", "工学部", "Faculty of Engineering",
     "電子情報工学科", "Electronics Engineering and Computer Science", "it", B, 4),
    ("seinan", "intercultural-studies", "", "国際文化学部", "Faculty of Intercultural Studies",
     "国際文化学科", "Intercultural Studies", "humanities", B, 4),
    ("seinan", "business-administration", "", "商学部", "Faculty of Commerce",
     "経営学科", "Business Administration", "business", B, 4),
    ("nihon-kogakuin", "it-specialist", "蒲田キャンパス", "テクノロジーカレッジ", "Technology College",
     "ITスペシャリスト科", "IT Specialist", "it", AD, 4),
    ("nihon-kogakuin", "information-processing", "蒲田キャンパス", "テクノロジーカレッジ", "Technology College",
     "情報処理科", "Information Processing", "it", D, 2),
    ("nihon-kogakuin", "cg-animation", "蒲田キャンパス", "クリエイターズカレッジ", "Creators College",
     "CG映像科", "CG and Visual Arts", "design", D, 2),
    ("hal-tokyo", "game-development", "", "", "", "ゲーム制作学科", "Game Development", "it", AD, 4),
    ("hal-tokyo", "advanced-it", "", "", "", "高度情報処理学科", "Advanced Information Technology", "it", AD, 4),
    ("hal-osaka", "game-development", "", "", "", "ゲーム制作学科", "Game Development", "it", AD, 4),
    ("hal-osaka", "advanced-it", "", "", "", "高度情報処理学科", "Advanced Information Technology", "it", AD, 4),
    ("bunka-fashion", "fashion", "", "", "", "服装科", "Fashion", "design", D, 2),
    ("tsuji", "culinary", "", "", "", "調理師本科", "Culinary Arts", "other", "", 1),
    ("otsuma-jc", "english", "", "", "", "英文科", "English", "humanities", A, 2),
    ("toita-jc", "intl-communication", "", "", "", "国際コミュニケーション学科", "International Communication",
     "humanities", A, 2),
    ("osaka-jogakuin-jc", "english", "", "", "", "英語科", "English", "humanities", A, 2),
]

# ---------- scholarships ----------
# slug, name_ja, name_en, provider_ja, provider_en, provider_type, amount_type, amount,
# apply_before_entry, tags_en, tags_ja, school_slugs, url, description_en, description_ja
SC = [
    ("jasso-honors", "文部科学省外国人留学生学習奨励費",
     "Monbukagakusho Honors Scholarship for Privately-Financed International Students",
     "独立行政法人日本学生支援機構（JASSO）", "Japan Student Services Organization (JASSO)", "government",
     "monthly", "48000", "", "Government;Apply through your school", "政府;学校を通して応募", "",
     "https://www.jasso.go.jp/",
     "Monthly scholarship for privately-financed international students, applied for through the school.",
     "私費外国人留学生向けの月額奨学金。在籍する学校を通して応募する。"),
    ("mext-embassy-undergraduate", "国費外国人留学生（学部・大使館推薦）",
     "MEXT Scholarship (Undergraduate, Embassy Recommendation)", "文部科学省",
     "Ministry of Education, Culture, Sports, Science and Technology (MEXT)", "government",
     "monthly", "117000", "yes", "Government;Apply before entry;Apply in your country",
     "政府;入学前に応募;自国で応募", "", "https://www.studyinjapan.go.jp/",
     "Japanese government scholarship applied for through the Japanese embassy in your country.",
     "自国の日本大使館を通して応募する日本政府の奨学金。"),
    ("rotary-yoneyama", "ロータリー米山記念奨学金", "Rotary Yoneyama Memorial Scholarship",
     "公益財団法人ロータリー米山記念奨学会", "Rotary Yoneyama Memorial Foundation", "private_foundation",
     "monthly", "100000", "no", "Foundation;Apply through your school", "財団;学校を通して応募", "",
     "https://www.rotary-yoneyama.or.jp/",
     "Scholarship from the Rotary clubs in Japan; recipients also join local Rotary club activities.",
     "日本のロータリークラブによる奨学金。地域のロータリークラブの活動にも参加する。"),
    ("sato-yo", "佐藤陽国際奨学財団 奨学金", "Sato Yo International Scholarship Foundation Scholarship",
     "公益財団法人佐藤陽国際奨学財団", "Sato Yo International Scholarship Foundation", "private_foundation",
     "monthly", "", "", "Foundation", "財団", "", "https://www.sisf.or.jp/",
     "Scholarship for international students from Asian countries studying in Japan.",
     "日本で学ぶアジア出身の留学生のための奨学金。"),
    ("kyoritsu", "共立国際交流奨学財団 奨学金", "Kyoritsu International Foundation Scholarship",
     "一般財団法人共立国際交流奨学財団", "Kyoritsu International Foundation", "private_foundation",
     "monthly", "", "", "Foundation", "財団", "", "https://www.kif-org.com/",
     "Scholarship for international students at universities in Japan.",
     "日本の大学で学ぶ留学生のための奨学金。"),
    ("tut-tuition-reduction", "東京工科大学 私費外国人留学生授業料減免",
     "Tokyo University of Technology Tuition Reduction for International Students", "東京工科大学",
     "Tokyo University of Technology", "school", "tuition_reduction", "", "no", "School;Tuition reduction",
     "学校;授業料減免", "tokyo-univ-technology", "https://www.teu.ac.jp/",
     "Tuition reduction for privately-financed international students.", "私費外国人留学生の授業料を減免する制度。"),
    ("neec-tuition-reduction", "日本工学院専門学校 留学生学費減免", "Nihon Kogakuin College Tuition Reduction for International Students",
     "日本工学院専門学校", "Nihon Kogakuin College", "school", "tuition_reduction", "", "", "School;Tuition reduction",
     "学校;授業料減免", "nihon-kogakuin", "https://www.neec.ac.jp/",
     "Tuition reduction for international students.", "留学生の学費を減免する制度。"),
    ("waseda-tuition-reduction", "早稲田大学 私費外国人留学生学費減免奨学金",
     "Waseda University Tuition Reduction Scholarship for International Students", "早稲田大学", "Waseda University",
     "school", "tuition_reduction", "", "no", "School;Tuition reduction", "学校;授業料減免", "waseda",
     "https://www.waseda.jp/",
     "Tuition reduction for privately-financed international students.", "私費外国人留学生の学費を減免する制度。"),
    ("osaka-u-tuition-exemption", "大阪大学 授業料免除", "Osaka University Tuition Exemption", "大阪大学",
     "Osaka University", "school", "tuition_reduction", "", "no", "School;Tuition exemption", "学校;授業料免除",
     "osaka-u", "https://www.osaka-u.ac.jp/",
     "Full or half tuition exemption for students who need financial support.", "経済的な支援が必要な学生の授業料を全額または半額免除する制度。"),
    ("kyushu-u-tuition-exemption", "九州大学 授業料免除", "Kyushu University Tuition Exemption", "九州大学",
     "Kyushu University", "school", "tuition_reduction", "", "no", "School;Tuition exemption", "学校;授業料免除",
     "kyushu-u", "https://www.kyushu-u.ac.jp/",
     "Full or half tuition exemption for students who need financial support.", "経済的な支援が必要な学生の授業料を全額または半額免除する制度。"),
]


def write(name: str, header: list[str], rows: list[dict]) -> None:
    with open(HERE / name, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=header, lineterminator="\r\n")
        w.writeheader()
        w.writerows(rows)
    print(f"{name}: {len(rows)} rows")


def main() -> None:
    website = {s[0]: s[8] for s in S}
    write(
        "schools.csv",
        ["slug", "type", "name_ja", "name_en", "ownership", "prefecture", "city_ja", "city_en", "website",
         "intl_student_page", "description_en", "description_ja", "has_english_program", "has_dormitory",
         "source_url"],
        [dict(slug=s[0], type=s[1], name_ja=s[2], name_en=s[3], ownership=s[4], prefecture=s[5], city_ja=s[6],
              city_en=s[7], website=s[8], description_en=s[9], description_ja=s[10], has_english_program=s[11],
              source_url=s[8]) for s in S],
    )
    write(
        "campuses.csv",
        ["school_slug", "name_ja", "name_en", "prefecture", "city_ja", "city_en", "address_ja"],
        [dict(school_slug=c[0], name_ja=c[1], name_en=c[2], prefecture=c[3], city_ja=c[4], city_en=c[5]) for c in C],
    )
    write(
        "majors.csv",
        ["school_slug", "code", "campus_name_ja", "faculty_ja", "faculty_en", "name_ja", "name_en", "field", "degree",
         "duration_years", "capacity", "intl_quota", "tuition_yearly", "entrance_fee", "description_en",
         "description_ja", "source_url"],
        [dict(school_slug=m[0], code=m[1], campus_name_ja=m[2], faculty_ja=m[3], faculty_en=m[4], name_ja=m[5],
              name_en=m[6], field=m[7], degree=m[8], duration_years=m[9], source_url=website[m[0]]) for m in M],
    )
    write(
        "scholarships.csv",
        ["slug", "name_ja", "name_en", "provider_ja", "provider_en", "provider_type", "amount_type", "amount",
         "reduction_rate", "period_ja", "period_en", "language_school_ok", "apply_before_entry", "can_combine",
         "jlpt_min_level", "tags_en", "tags_ja", "school_slugs", "application_start", "application_end", "url",
         "description_en", "description_ja", "source_url"],
        [dict(slug=s[0], name_ja=s[1], name_en=s[2], provider_ja=s[3], provider_en=s[4], provider_type=s[5],
              amount_type=s[6], amount=s[7], apply_before_entry=s[8], tags_en=s[9], tags_ja=s[10],
              school_slugs=s[11], url=s[12], description_en=s[13], description_ja=s[14], source_url=s[12])
         for s in SC],
    )


if __name__ == "__main__":
    main()

"""Turn the downloaded open datasets into our own vocab.csv and kanji.csv (step 3.1).

You only need this to UPDATE the word lists. The results are already in git.

1. Download into an empty folder (outside the repo):
     https://raw.githubusercontent.com/jamsinclair/open-anki-jlpt-decks/main/src/n1.csv
     .../src/n2.csv  and  .../src/n3.csv
     https://raw.githubusercontent.com/davidluzgouveia/kanji-data/master/kanji.json
2. Run from the backend folder:
     python data/japanese/convert_sources.py <that folder>
3. Check the changes with `git diff`, then `flask jp-import`.

Licenses: see SOURCES.md. We keep only what we use, and drop the WaniKani
fields of kanji.json (WaniKani content is not openly licensed).
"""

import csv
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
LEVELS = (3, 2, 1)  # easiest first: a word listed in N3 and N2 stays in N3


def to_hiragana(text: str) -> str:
    """For sorting only: カード and かーど sort together; "(かさを～) さす" sorts as かさをさす."""
    kana = "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in text)
    return re.sub(r"[^぀-ゟー一-鿿]", "", kana)


def convert_vocab(src: Path) -> list[dict]:
    rows, seen = [], set()
    for level in LEVELS:
        with open(src / f"n{level}.csv", encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                word, reading = row["expression"].strip(), row["reading"].strip()
                meaning = " ".join(row["meaning"].split())
                if not word or not meaning or (word, reading) in seen:
                    continue
                seen.add((word, reading))
                rows.append(
                    {"level": level, "word": word, "reading": reading, "meaning_en": meaning}
                )
    rows.sort(key=lambda r: (-r["level"], to_hiragana(r["reading"] or r["word"]), r["word"]))
    return rows


def kun(reading: str) -> str:
    """KANJIDIC writes the okurigana after a dot: "か.つ" -> "か(つ)"."""
    if "." in reading:
        stem, rest = reading.split(".", 1)
        return f"{stem}({rest})"
    return reading


def convert_kanji(src: Path) -> list[dict]:
    data = json.loads((src / "kanji.json").read_text(encoding="utf-8"))
    rows = []
    for char, info in data.items():
        level = info.get("jlpt_new")
        if level not in LEVELS:
            continue
        meanings = [m for m in info.get("meanings") or [] if "Radical (no." not in m]
        rows.append(
            {
                "level": level,
                "kanji": char,
                "meanings": "; ".join(m.lower() for m in meanings),
                "on": "; ".join(info.get("readings_on") or []),
                "kun": "; ".join(kun(r) for r in info.get("readings_kun") or []),
                "strokes": info.get("strokes") or "",
                "_freq": info.get("freq") or 9999,  # most used kanji first
            }
        )
    rows.sort(key=lambda r: (-r["level"], r["_freq"], r["strokes"] or 99, r["kanji"]))
    for row in rows:
        del row["_freq"]
    return rows


def write_csv(path: Path, rows: list[dict]) -> None:
    with open(path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(f"{path.name}: {len(rows)} rows")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python data/japanese/convert_sources.py <download folder>")
    source = Path(sys.argv[1])
    write_csv(HERE / "vocab.csv", convert_vocab(source))
    write_csv(HERE / "kanji.csv", convert_kanji(source))

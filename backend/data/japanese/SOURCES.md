# Japanese study content: sources and licenses (step 3.1)

`flask jp-import` loads these files into the `jp_items` table. The website's
**About** page (`/about`) credits the same sources, as the licenses require.

| File | Items | Where it comes from | License |
|---|---|---|---|
| `vocab.csv` | 6,650 words, N3–N1 | JLPT word lists by **Jonathan Waller** ([tanos.co.uk](https://www.tanos.co.uk/jlpt/)), via [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks) by Jamie Sinclair | Word lists: [CC BY](https://creativecommons.org/licenses/by/4.0/) ("use anything here however you like, but credit my site"). Repository: MIT |
| `kanji.csv` | 1,966 kanji, N3–N1 | **KANJIDIC** by the [Electronic Dictionary Research and Development Group](https://www.edrdg.org/) (meanings, readings, strokes), JLPT levels by Jonathan Waller, via [kanji-data](https://github.com/davidluzgouveia/kanji-data) by David Gouveia | KANJIDIC: [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html). Repository: MIT |
| `grammar.json` | 47 grammar points | Written by the NxtStep team (Group 6) | Our own |
| `reading.json` | 6 short texts with questions | Written by the NxtStep team (Group 6) | Our own |

## What the licenses ask of us

- **Credit** (CC BY, CC BY-SA, MIT): the About page names every source with a link.
- **Share alike** (CC BY-SA, kanji only): `kanji.csv` is a changed version of
  KANJIDIC, so it is shared under CC BY-SA 4.0 too. Anyone may reuse that file
  on the same terms.
- **Not used:** kanji-data also contains WaniKani content. WaniKani's content is
  not openly licensed, so `convert_sources.py` drops those fields.

Downloaded and checked on 2026-12-04. Grammar lists from tanos.co.uk (also CC BY)
were not available then, so the team wrote the grammar points and texts itself.

## Changing the content

- **Words / kanji:** run `convert_sources.py` (instructions at its top), or fix a
  row in the CSV by hand.
- **Grammar / reading:** edit the JSON. Each item has a fixed `key`: keep it when
  you change the text, so the item is updated rather than replaced.
- Then run `flask jp-import` (Render runs it on every start).

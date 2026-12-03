# Reader (Listen & Practise)

The reader shows the Qur'an one Madinah Mushaf page at a time (604 pages), with a verse-by-verse List view, Surah / Juz / Hizb / Page navigation and verse audio. Routes: `/listen` (resumes where the learner was), `/listen/page/:n?v=SURAH:VERSE`. Older links (`/listen/2?v=255`, `?from=&to=`) redirect to the page that holds the verse.

## Why the old page said the exact Mushaf page could not be loaded
It depended on a live Quran Foundation line-layout API call for every page. The test (prelive) account serves only Surahs 1 and 2, so every other page failed and fell back to flowing text. The reader no longer depends on that call: the text, page, Juz and Hizb data are **bundled with the backend** and served by `/api/reader/*` with no provider and no account. Only the audio still comes from the audio providers.

## Where the data comes from
| Data | Source | Licence |
|---|---|---|
| Uthmani text (Hafs), 6,236 verses | `quran-transcript` (Python) export | MIT |
| Page, Juz and Hizb-quarter starts (604 / 30 / 240) | `quran-meta@7.0.0`, Hafs, Madinah Mushaf | MIT |
| Surah names and meanings | `quran-json` chapters | CC-BY-4.0 |
| Font | Amiri Quran via `@fontsource/amiri-quran` | OFL-1.1 |

Files: `backend/data/mushaf/uthmani.json`, `layout.json`. Regenerate with `backend/scripts/build-mushaf-data.mjs` (usage at the top of the script). `backend/services/mushafData.js` refuses to start on malformed data.

## What was checked
- The text was compared with a second, independent text (`quran-json`): the letters were identical after normalising only hamza-carrier encodings and spacing; six verses differ in word spacing only.
- Counts: 114 Surahs, 6,236 verses, 604 pages, 30 Juz, 240 quarters; every page starts on a verse boundary; verses are in Mushaf order.
- Automated tests on real references (backend `mushaf-data.test.js`, browser test): Al-Kahf starts on page 293, Juz 30 on page 582, Hizb 60 on page 591, page 42 holds 2:255 and is Juz 3 / Hizb 5, page 604 ends at 114:6, page 1 is Al-Fatihah with 7 text lines plus a heading.
- **Not checked against a printed Mushaf by a person.** Page numbers come from `quran-meta`; nobody has compared all 604 pages by eye. Have a qualified reader spot-check before relying on it.

## Honest limits
- **Page boundaries are exact; line breaks are not the printed ones.** The bundled data has no printed line breaks, so Riwaq spreads each page's words over 15 lines (8 on page 1) as evenly as it can (`frontend/src/lib/typeset.js`). Words, order, diacritics and verse markers are never changed. Lines will not match a printed Mushaf line for line.
- The optional exact-lines reader that uses the Quran Foundation page fonts (`components/MushafReader.jsx`, `/api/mushaf/pages/:n`) is kept but is not the main experience; it needs production API access.
- Rendering was checked in headless Chromium only (bundled Amiri Quran). Not tested on real phones, Safari/iOS or with screen readers.
- On a phone a full page is small (as in print). The A−/A+ control only applies to wider screens; use List view for large text.
- The Mu'allim recording (Al-Minshawi) is still not available from any licensed source; the reciter list says so.

## Audio
Reciter choice, Play/Pause/Replay, previous/next verse (continues across pages), repeat each verse, and a repeat range (set a start and an end verse; it loops between them). The verse being recited is highlighted, and the position (page and verse) is remembered in the browser and restored by `/listen`.

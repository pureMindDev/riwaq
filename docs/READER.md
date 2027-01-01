# Reader (Listen & Practise)

The reader shows the Qur'an one Madinah Mushaf page at a time (604 pages), with a verse-by-verse List view, Surah / Juz / Hizb / Page / Ayah navigation and verse audio. Routes: `/listen` (resumes where the learner was), `/listen/page/:n?v=SURAH:VERSE`. Older links (`/listen/2?v=255`, `?from=&to=`) redirect to the page that holds the verse.

## Why the old page said the exact Mushaf page could not be loaded
It depended on a live Quran Foundation line-layout call for every page. The test (prelive) account serves only Surahs 1 and 2, so every other page failed. The text, pages, Juz, Hizb and printed line breaks are now **bundled with the backend** (`/api/reader/*`, no provider, no account). Only audio still comes from the audio providers.

## Data and where it comes from
| File | What | Source (licence) |
|---|---|---|
| `backend/data/mushaf/uthmani.json` | Uthmani (Hafs) text, 6,236 verses | `quran-transcript` export (MIT) |
| `layout.json` | start verse of each of 604 pages, 30 Juz, 240 quarters; Surah names | `quran-meta@7.0.0` (MIT); names from `quran-json` (CC-BY-4.0) |
| `lines.json` | the printed line breaks of every page (counts of our own words per line, plus where headings and Bismillah sit) | `quran-madina-html@2.2.2`, database "Madina-1405H" (Waqf General Public License 2.0). Only the break positions are used; the words stay ours. |
| Font | Amiri Quran (`@fontsource/amiri-quran`) | OFL-1.1 |

Regenerate: `scripts/build-mushaf-data.mjs` (text and layout) and `scripts/build-mushaf-lines.mjs` (printed lines; stops with an error if any printed line does not end exactly on one of our word boundaries). The server refuses to start if the lines of any page do not add up to that page's words and verse markers.

## What was verified (3 Dec 2026)
Checked against a second, independent line-by-line copy of the Madinah layout (`zonetecde/mushaf-layout`, 604 pages; not bundled because it has no licence) with `scripts/verify-mushaf-oracle.mjs`:
- **Page mapping: 604 of 604 pages contain exactly the same verses**, in the same order.
- **Text: every verse has the same letters except one**: 11:13, where that copy spells ٱفْتَرَىٰهُ with a plain alef. Riwaq's spelling matches `quran-json` and both print databases, so Riwaq's text is kept. A qualified reader should confirm.
- **Line structure: 601 of 604 pages are identical** (which rows are headings, Bismillah or text, and the letter count of every text line). On 3 pages (207, 586, 590) the two sources place the Surah heading row differently (at the bottom of the page in the print data; at the top, or missing, in the other copy). The printed 1405H data gives 15 rows on every page (8 on pages 1 and 2), so it is used; this is not confirmed by the second source.
- Also in the automated tests: 604 pages each rebuild their own text exactly, 114 Surah headings, Al-Kahf on page 293, Juz 30 on 582, Hizb 60 on 591, 2:255 on page 42, 36:58 on page 444, page 604 ends at 114:6, An-Nisa's heading is the last row of page 76. A browser run rendered all 604 pages with the right number of lines, headings and words and no overflow or errors.

## What this does not claim
- **Not verified by a person against a printed copy.** Both sources are digital. Have a qualified reader spot-check pages before telling learners it is exact.
- **Line breaks and page contents follow the 1405H print; the letter shapes do not.** The screen font does not stretch letters as the print does, so a justified line looks different (word spacing instead of stretched letters), and a line's width differs from print. Do not describe this as a facsimile or "exact replica"; "follows the printed page and line breaks" is accurate.
- Centred lines are the last line of a Surah (a rule, not read from the print data). Sajdah signs (۩) are not drawn.
- Tested in headless Chromium only (Amiri Quran). Not tested on real phones, Safari/iOS or with screen readers.
- Because print lines are uneven in width, the text size is set by the widest line, so it is smaller than the earlier typeset version. A−/A+ widens the page; on phones the biggest setting zooms past the screen width and the page pans sideways. List view is the large-text option.
- The Mu'allim recording (Al-Minshawi) is still not available from any licensed source.

## Layout and audio
- The page area scrolls inside the space between the top bar and the player, so the player never covers verses. "Hide player details" shrinks it to a slim bar (default on phones). On very short windows the page scrolls normally.
- Audio, the highlighted verse, the position bar and the URL (`?v=`) are one state: playing advances all of them, in both Mushaf and List views and across page turns; picking a verse while listening plays that verse. Switching Mushaf/List keeps the verse and scrolls it into view.
- Go to: Surah (search by name, meaning or number; type `2:255` to jump to a verse; Makki/Madani, length, order), Juz, Hizb, Page, Ayah. The current Surah, Juz and Hizb are marked.
- Repeat a range: set a start verse and an end verse; playback loops between them until cleared.
- Position (page and verse), view, page size and player size are remembered in the browser.

## Desktop layout (1000px and wider)
Follows the supplied mock-up: search bar and "My Progress" on top; Surah / Juz / Page / Ayah selectors with Previous, Next and "Go to…"; a framed Mushaf page; a right panel with Reciter, Player Controls (previous, play/pause, next, replay, progress and time, Repeat Ayah, Repeat Page), View Mode (Mushaf | List) and a tip; a bottom bar with Translation, Font Size, Theme and Full Screen. Phones and tablets keep the compact layout.
- Themes (green, sand, white, night) are CSS variables and are remembered in the browser. The page frame is drawn in CSS only.
- **Differences from the mock-up:** the reciter photo is an initials avatar (no licensed photo); the Translation switch is present but disabled ("Not available yet") because no licensed translation is bundled; "My Progress" opens Home (there is no separate progress page); the real 15-line page is shown, so its text is smaller than the mock-up's illustration. The right panel scrolls inside itself on shorter windows.
- Repeat Page loops the current page; Repeat Ayah repeats the selected verse.

## Phone and tablet reader (below 1000px)

- `/quran` is the index: search (name or `2:255`), last read, quick links, and tabs Surah / Page / Juz / Hizb / Ruku' / Saved.
- `/listen/page/:n?v=KEY&by=KIND` is one continuous scroll. `by` decides how far the text runs (surah, page, juz, hizb, ruku'); more pages load as you scroll up or down. The URL follows your position, so reload and back keep your place.
- Tap a verse for: play this verse, play from here, repeat, use as start/end of a selection, save, copy, share.
- Audio: range, repeat the selection, repeat each verse (none/1/3/5/11/19/until I stop), pause between verses, speed (0.75/1/1.25), stop when the selection ends (on by default), scroll to the verse being played. Mini player with prev/next/seek; lock-screen controls via Media Session.
- Auto-scroll with five speeds. Settings: view by, text style, Arabic size, page colour.
- Ruku' starts come from `quran-meta` (`backend/scripts/build-ruku.mjs` -> `backend/data/mushaf/ruku.json`, 556 entries, validated).
- Tested in headless Chromium at 390px and 820px (desktop 1280px unchanged), against the mock provider. Not tested: real phones, Safari/iOS, the live Quran Foundation API.
- Translation, tafsir and Tajweed colours (settings sheet): `GET /api/reader/resources`, `/api/reader/pages/:n/content?translation=ID&tajweed=1`, `/api/reader/tafsir?verse=K&id=ID`. The server reduces the provider's HTML to plain text (footnotes removed; Tajweed becomes `{t, c}` segments with a strictly checked class name), so no provider HTML reaches the browser. Nothing is stored or cached. With a translation on, the text switches to verse by verse. Arabic off blurs the text for testing memory. Tafsir is read per verse ("Read tafsir" in the verse menu).
- **Not verified against the live Quran Foundation API**: tested only against `dev/mock-provider.js`, which follows the documented shapes. Check on your account: the `translations` / `tafsirs` params on `verses/by_page`, the `text_uthmani_tajweed` field, `tafsirs/{id}/by_ayah/{key}`, and the Tajweed class names used for colours.
- Not built: word-by-word, offline/download audio, word-by-word audio highlight.

## Recite from memory ("Test me", phone reader)
Choose up to 15 verses of one Surah; their text is blurred while you record; the recording goes to `POST /api/recitation/analyze` (the same AI checker as the Recite page; practice only, it never changes Hifz or Muraja'ah progress); the text is then revealed with each word coloured. Verses with a wrong, skipped or unreached word go to the **Review** tab of `/quran` (device only, `prefs.weak`); verses recited cleanly leave it.
Tested in the browser with the analyze and status endpoints answered by the test (the AI engine cannot run in the build sandbox): this checks the screens and flow, **not** the AI. Colouring splits the verse text on spaces; if the word count differs from the checker's, the whole verse is coloured by its worst word.
Not built: live word-by-word follow-along while you recite (needs a streaming speech model that can be tested), word-by-word translation, offline audio.

## Live marking while reciting
In "Test me", while you record, the recording so far is sent to `POST /api/recitation/live` every ~2.5 s (one request at a time per learner; a second one gets 429 `BUSY`; about 90 s of audio at most, `LIVE_RATE_LIMIT_MAX` per 15 min, default 600). The same engine marks the words reached so far; the rest come back `not_reached` and stay blurred; the newest word stays neutral ("pending") because its sound may still be cut off. Pressing Stop runs the full check (`/recitation/analyze`), which is the result that is shown and saved to Review.
Tested: the endpoint's guards (backend tests) and the screens/timing in a browser with scripted responses. **Not tested: how fast or accurate the real engine is on partial audio.** Each live check re-listens to the whole recording so far, so the server does more work than one check at the end; watch CPU on Render. If it is too slow, raise the interval in `PhoneReader.jsx` (2500 ms) or switch live marking to a model that runs in the phone's browser.

### Live marking on the Muallim screens
`MuallimRecitation` takes an optional `passage={{surah, from, to}}`. When it is given (Muraja'ah revise, Tahfidh learn, Foundation read-aloud) the same live checks run while recording and the words appear as they are recited (reached words coloured, newest neutral, the rest blurred). Stop still submits the final recording through the usual `submit()`, and that result is what counts for passing/finishing.

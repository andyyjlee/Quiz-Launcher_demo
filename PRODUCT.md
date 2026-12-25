# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are people the developer (YJ Lee) shares the app with directly — friends and students learning a foreign language (initially Japanese, via the built-in JLPT N4 word list) — not the general public. Each user plays solo, on their own device, self-quizzing to memorize vocabulary.

## Product Purpose

A gamified vocabulary-memorization quiz. The player answers meaning-matching questions against a word list under survival-game pressure (3 lives, escalating streak/combo, timed fever bursts) instead of static flashcard review. Success means the player retains vocabulary while staying engaged through the arcade-style tension.

A word list reaches the game one of three ways: the built-in JLPT N4 set, a file the player uploads, or a list the player builds word-by-word with the AI Dictionary. All three feed the identical game.

## Positioning

Three mechanisms are equally core and none substitutes for another:

- **Survival-arcade mechanics**: lives, combo/streak, fever time, and score create urgency and momentum that a plain flashcard app does not have.
- **Bring-your-own word list**: anyone can upload a CSV/XLSX/DOCX/PDF word list (word + meaning columns) and get the same game treatment immediately, not just the built-in JLPT N4 set.
- **AI Dictionary list-building**: the player looks up a word in any language and gets a meaning, part of speech, and example sentence back, then saves it into a new or existing list — building a study set from scratch without sourcing a file first. It is a first-class way to author a list, not a helper bolted onto upload.

## Operating Context

- Mobile-first, played in a browser inside a fixed-width (440px) "stage" — designed for phone-sized viewports.
- No accounts, no login, no user-facing backend. All data (settings, custom word lists, per-list progress, personal top-10 scores, missed-word review queue) lives in the browser's `localStorage`, scoped to that device/browser only. The one server touchpoint is `/api/define`, a stateless serverless proxy for AI Dictionary lookups that keeps no database and stores nothing.
- "최고기록" (leaderboard) is a personal local score history, not a shared/competitive leaderboard across users.
- Supports Korean and English UI/meaning display (`lang: 'ko' | 'en'`); example sentences on the built-in list are Japanese with Korean translations.
- Two visual themes the player can switch between: Vintage LCD (default) and Clean.
- Deployed as a static site on Vercel.

## Capabilities and Constraints

- Word list import accepts CSV, XLSX, DOCX, and PDF (table with word/meaning columns); minimum 4 words required to save an uploaded list. PDF is a supported format; extraction is done from text positions on the page, so a cleanly tabular PDF works best.
- AI Dictionary: the player enters a word plus a language — six presets (Japanese, German, English, French, Spanish, Chinese) or a free-text language name — and `/api/define` returns a meaning, part of speech, example sentence, and example translation, localized to the UI language (Korean or English). The result can be saved into a newly created list or appended to an existing custom list; duplicates are detected by the word and the player chooses whether to overwrite. The built-in list can never be a save target. The 4-word minimum does not apply to AI-built lists — they grow one lookup at a time.
- AI Dictionary quota guards for the shared free-tier Gemini key (client-side, `localStorage`, best-effort — not security): 50 lookups per device per day, a minimum 4-second gap between lookups, and a 20-second request timeout. These keep a small known audience comfortably under the shared key's ~1,000/day and ~15/minute budget. The server also rejects a word over 100 or a language over 50 characters.
- Game modes filter by word category (noun / verb / i-adjective / na-adjective / adverb) where the list has categories; custom lists (uploaded or AI-built) do not carry categories.
- Settings: toggle time limit, toggle infinite lives, mute sound, switch language, switch theme.
- Spaced review: a missed word is saved the moment it is missed and returns after 1, 3, then 7 days (device-local midnight). Three on-time correct answers graduate it; any miss restarts it. A review has no lives, repeats misses until they are answered, and never enters the high scores. Correct answers in a normal game do not advance the schedule.
- Backup and sharing are files, not a server: a full backup (lists, scores, review schedule, known marks; not settings) merges into the device's data with the device winning conflicts, and a single custom list can be shared as a words-only file that always arrives as a separate list.
- No server-side validation, sync, or multi-device continuity — a device's data is fully local, and if browser storage is cleared only a backup file the player saved can restore it.

## Brand Commitments

- App title: "Quiz Launcher". Footer credit: "Created by YJ Lee" (do not remove or genericize).
- Tagline (ko): "외국어 단어 암기, 이제 게임처럼 재미있게!" ("Foreign vocabulary memorization — now as fun as a game!").

## Evidence on Hand

- Built-in word list: JLPT N4 Japanese vocabulary with readings, Korean meaning, English meaning, category, and example sentences (Japanese + Korean). No other real content, testimonials, or usage data exists — do not fabricate any.
- AI Dictionary output is model-generated and unverified — it is a study aid the player chooses to save, not curated or authoritative content, and product copy should not present it as guaranteed correct.

## Product Principles

1. The survival-game feel (tension, momentum, feedback) is not decoration — it is the retention mechanism and must not be diluted into a flat flashcard UI.
2. Every word list — uploaded, AI-built, or built-in — must get first-class game treatment identical to the built-in list; the game must never assume Japanese-specific structure (e.g. readings) is present.
3. Zero-backend for user data is a deliberate, durable constraint, not a gap to fill — do not introduce accounts, servers, cross-device sync, or any store of player data. The one permitted server component is `/api/define`: a stateless proxy that keeps the shared Gemini key off the client, holds no data, has no database, and enables the AI Dictionary pillar without weakening the local-only guarantee. Any future server code must clear the same bar.
4. The AI Dictionary runs on a single shared free-tier key. Client-side quota guards (daily cap, request spacing, timeout) are part of the product, not optional polish — never ship a lookup path that can hammer the shared key.
5. The player's own device is the only source of truth; never design a flow that silently loses local data without a clear, confirmed action (e.g. list deletion already warns that scores and review words go with it).
6. Small-scale, personal/shared-with-known-people distribution — design for a trusted, informal audience, not public-scale abuse cases (spam uploads, moderation, etc.).

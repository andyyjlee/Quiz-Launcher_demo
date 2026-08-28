# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are people the developer (YJ Lee) shares the app with directly — friends and students learning a foreign language (initially Japanese, via the built-in JLPT N4 word list) — not the general public. Each user plays solo, on their own device, self-quizzing to memorize vocabulary.

## Product Purpose

A gamified vocabulary-memorization quiz. The player answers meaning-matching questions against a word list under survival-game pressure (3 lives, escalating streak/combo, timed fever bursts) instead of static flashcard review. Success means the player retains vocabulary while staying engaged through the arcade-style tension.

## Positioning

Two mechanisms are equally core and neither substitutes for the other:

- **Survival-arcade mechanics**: lives, combo/streak, fever time, and score create urgency and momentum that a plain flashcard app does not have.
- **Bring-your-own word list**: anyone can upload a CSV/XLSX/DOCX word list (word + meaning columns) and get the same game treatment immediately, not just the built-in JLPT N4 set.

## Operating Context

- Mobile-first, played in a browser inside a fixed-width (440px) "stage" — designed for phone-sized viewports.
- No accounts, no login, no backend. All data (settings, custom word lists, per-list progress, personal top-10 scores, missed-word review queue) lives in the browser's `localStorage`, scoped to that device/browser only.
- "최고기록" (leaderboard) is a personal local score history, not a shared/competitive leaderboard across users.
- Supports Korean and English UI/meaning display (`lang: 'ko' | 'en'`); example sentences on the built-in list are Japanese with Korean translations.
- Two visual themes the player can switch between: Vintage LCD (default) and Clean.
- Deployed as a static site on Vercel.

## Capabilities and Constraints

- Word list import accepts CSV, XLSX, and DOCX (table with word/meaning columns); minimum 4 words required to save a list.
- Game modes filter by word category (noun / verb / i-adjective / na-adjective / adverb) where the list has categories; custom-uploaded lists do not carry categories.
- Settings: toggle time limit, toggle infinite lives, mute sound, switch language, switch theme.
- Wrong answers are logged per list and feed a dedicated word-reader review screen.
- No server-side validation, sync, or multi-device continuity — a device's data is fully local and non-recoverable if browser storage is cleared.

## Brand Commitments

- App title: "Quiz Launcher". Footer credit: "Created by YJ Lee" (do not remove or genericize).
- Tagline (ko): "외국어 단어 암기, 이제 게임처럼 재미있게!" ("Foreign vocabulary memorization — now as fun as a game!").

## Evidence on Hand

- Built-in word list: JLPT N4 Japanese vocabulary with readings, Korean meaning, English meaning, category, and example sentences (Japanese + Korean). No other real content, testimonials, or usage data exists — do not fabricate any.

## Product Principles

1. The survival-game feel (tension, momentum, feedback) is not decoration — it is the retention mechanism and must not be diluted into a flat flashcard UI.
2. Any word list a user uploads must get first-class game treatment identical to the built-in list; the game must never assume Japanese-specific structure (e.g. readings) is present.
3. Zero-backend is a deliberate, durable constraint, not a gap to fill — do not introduce accounts, servers, or cross-device sync. (Sole exception: `/api/define`, one stateless serverless function that proxies a single word to the Gemini API so the shared API key is never shipped to the browser. It holds no data, has no database, and does not enable sync — all word lists still live only in `localStorage`.)
4. The player's own device is the only source of truth; never design a flow that silently loses local data without a clear, confirmed action (e.g. list deletion already warns that scores go with it).
5. Small-scale, personal/shared-with-known-people distribution — design for a trusted, informal audience, not public-scale abuse cases (spam uploads, moderation, etc.).

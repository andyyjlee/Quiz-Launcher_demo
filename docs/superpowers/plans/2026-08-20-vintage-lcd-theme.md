# Vintage LCD Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the "Retro Arcade" (`playful`) theme with a "Vintage Handheld Console" (`vintage`) LCD aesthetic — muted olive/parchment palette, dark-olive pixel drop-shadows, CSS dot-grid body texture.

**Architecture:** Pure CSS-variable theming. Rename the `'playful'` key to `'vintage'` everywhere, add a localStorage migration for existing users, then replace all neon color values with the new soft palette. No new components or logic.

**Tech Stack:** CSS custom properties, Tailwind CSS, React + TypeScript, localStorage

## Global Constraints
- No font changes — Space Grotesk / Noto Sans KR stays unchanged
- Theme key: `'vintage'` (replaces `'playful'` everywhere)
- TypeScript union: `'vintage' | 'clean'`
- All palette and component style changes stay in `src/index.css`
- Parchment `#D4CF9C` is the card/surface color and light-on-dark text color
- Dark olive `#2E2C18` is the universal ink/border/shadow color

---

### Task 1: Rename theme identifier in TypeScript, storage, and i18n

**Files:**
- Modify: `src/utils/storage.ts` (lines 13–17)
- Modify: `src/context/AppContext.tsx` (lines 25, 36, 52, 65)
- Modify: `src/components/screens/SettingsScreen.tsx` (lines 40–41)
- Modify: `src/i18n/index.ts` (lines 86, 177)

**Interfaces:**
- Produces: `theme: 'vintage' | 'clean'` union type consumed by AppContext, SettingsScreen, storage, and i18n

- [ ] **Step 1: Update `src/utils/storage.ts`** — rename union type, add migration for old `'playful'` localStorage value, change default to `'vintage'`

Replace (lines 13–17):
```ts
// OLD:
export function loadSettings(): { lang: 'ko' | 'en'; muted: boolean; theme: 'playful' | 'clean' } {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') || { lang: 'ko', muted: false, theme: 'clean' } }
  catch { return { lang: 'ko', muted: false, theme: 'clean' } }
}
export function saveSettings(s: Partial<{ lang: 'ko' | 'en'; muted: boolean; theme: 'playful' | 'clean' }>) {

// NEW:
export function loadSettings(): { lang: 'ko' | 'en'; muted: boolean; theme: 'vintage' | 'clean' } {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') || { lang: 'ko', muted: false, theme: 'vintage' }
    if (raw.theme === 'playful') raw.theme = 'vintage'
    return raw
  }
  catch { return { lang: 'ko', muted: false, theme: 'vintage' } }
}
export function saveSettings(s: Partial<{ lang: 'ko' | 'en'; muted: boolean; theme: 'vintage' | 'clean' }>) {
```

- [ ] **Step 2: Update `src/context/AppContext.tsx`** — four type references

```ts
// Line 25 OLD:   theme: 'playful' | 'clean'
// Line 25 NEW:   theme: 'vintage' | 'clean'

// Line 36 OLD:   setTheme: (v: 'playful' | 'clean') => void
// Line 36 NEW:   setTheme: (v: 'vintage' | 'clean') => void

// Line 52 OLD:   const [theme, setThemeState] = useState<'playful' | 'clean'>(initial.theme ?? 'playful')
// Line 52 NEW:   const [theme, setThemeState] = useState<'vintage' | 'clean'>(initial.theme ?? 'vintage')

// Line 65 OLD:   function setTheme(v: 'playful' | 'clean') {
// Line 65 NEW:   function setTheme(v: 'vintage' | 'clean') {
```

- [ ] **Step 3: Update `src/components/screens/SettingsScreen.tsx`** — condition and i18n key

```tsx
// Lines 40–41 OLD:
        <ModeButton active={theme === 'playful'} onClick={() => setTheme('playful')}>
          {t('settings_theme_playful', lang)}

// Lines 40–41 NEW:
        <ModeButton active={theme === 'vintage'} onClick={() => setTheme('vintage')}>
          {t('settings_theme_vintage', lang)}
```

- [ ] **Step 4: Update `src/i18n/index.ts`** — rename key and label in both locales (use replace_all, both occurrences are identical strings)

```ts
// OLD (appears at line 86 in ko, line 177 in en — identical):
    settings_theme_playful: 'Retro Arcade',

// NEW (replace_all: true):
    settings_theme_vintage: 'Vintage LCD',
```

- [ ] **Step 5: Verify TypeScript compiles cleanly**

```bash
npx tsc --noEmit
```
Expected: zero errors.

- [ ] **Step 6: Commit**

```bash
git add src/utils/storage.ts src/context/AppContext.tsx src/components/screens/SettingsScreen.tsx src/i18n/index.ts
git commit -m "refactor: rename theme key playful→vintage, add localStorage migration"
```

---

### Task 2: CSS — global selector rename and variables block

**Files:**
- Modify: `src/index.css`

**Interfaces:**
- Consumes: `data-theme="vintage"` attribute set on `<html>` by App.tsx
- Produces: CSS custom properties under `[data-theme="vintage"]` consumed by all component overrides

- [ ] **Step 1: Global CSS selector rename** — replace ALL occurrences of `[data-theme="playful"]` in the file at once

Use Edit tool with `replace_all: true`:
```
old_string: [data-theme="playful"]
new_string: [data-theme="vintage"]
```
This renames every selector and every comment that contains the selector string. There are ~14 occurrences.

- [ ] **Step 2: Fix header comment** — the replace_all leaves "Playful Learner overrides" behind

```css
// OLD (line ~8):
   [data-theme="vintage"] = Playful Learner overrides

// NEW:
   [data-theme="vintage"] = Vintage LCD overrides
```

- [ ] **Step 3: Replace variables block content** — the full block (originally lines 62–113, still 52 lines)

Replace the complete old block:
```css
[data-theme="vintage"] {
  /* ── Base Colors ── */
  --color-primary:   #FF2D78;   /* Hot Neon Pink  – main CTA & borders    */
  --color-secondary: #00EEFF;   /* Electric Cyan  – secondary accent       */
  --color-accent:    #FFE600;   /* Pixel Yellow   – scores & highlights    */
  --color-bg:        #0A0812;   /* Deep CRT Black – body / modal bg        */
  --color-ink:       #E8E4FF;   /* Soft CRT White – body text              */
  --color-danger:    #FF3333;   /* Neon Red       – wrong / danger         */

  /* ── Pixel Drop Shadows ── */
  --shadow-lg:      6px 6px 0 #FF2D78;
  --shadow-md:      3px 3px 0 #FF2D78;
  --shadow-btn:     4px 4px 0 #00EEFF;
  --shadow-pressed: 1px 1px 0 #FF2D78;

  /* ── Progress Bars ── */
  --timer-track-bg: #1C1830;
  --combo-track-bg: #1C1830;
  --timer-fill:     linear-gradient(90deg, #FF2D78, #00EEFF);
  --combo-fill:     linear-gradient(90deg, #FFE600, #FF2D78);

  /* ── Misc ── */
  --footer-text: rgba(232, 228, 255, 0.30);

  /* ── Landing Screen ── */
  --landing-title-gradient: linear-gradient(120deg, #FF2D78 0%, #00EEFF 100%);
  --badge-bg:          #1C1830;
  --badge-border:      #FF2D78;
  --badge-val-color:   #FFE600;
  --ring-track:        #1C1830;
  --ring-fill:         #00EEFF;
  --preview-bg:        #1C1830;
  --preview-accent:    #FF2D78;

  /* ── Buttons ── */
  --btn-start-bg:           #FF2D78;
  --btn-start-border:       #E8E4FF;
  --btn-start-color:        #E8E4FF;
  --btn-start-shadow:       4px 4px 0 #00EEFF;
  --btn-secondary-bg:       transparent;
  --btn-secondary-border:   #4A3F7A;
  --btn-secondary-color:    #E8E4FF;
  --btn-secondary-hover-bg: rgba(0, 238, 255, 0.10);
  --badge-count-bg:         #00EEFF;
  --badge-count-color:      #0A0812;
  --settings-btn-color:     #E8E4FF;
  --settings-btn-hover-color: #FF2D78;
  --btn-read-bg:            #FFE600;
  --btn-read-border:        #E8E4FF;
  --btn-read-color:         #0A0812;
  --btn-read-shadow:        4px 4px 0 #00EEFF;
}
```

With the new vintage block:
```css
[data-theme="vintage"] {
  /* ── Base Colors ── */
  --color-primary:   #7B4038;   /* Muted brick red  – main CTA & borders  */
  --color-secondary: #6A7C4A;   /* Dusty sage green – secondary accent     */
  --color-accent:    #B0A050;   /* Faded amber      – scores & highlights  */
  --color-bg:        #C8C390;   /* Warm olive       – LCD panel background */
  --color-ink:       #2E2C18;   /* Dark olive       – body text            */
  --color-danger:    #8C4030;   /* Faded rust       – wrong / danger       */

  /* ── Pixel Drop Shadows ── */
  --shadow-lg:      6px 6px 0 #2E2C18;
  --shadow-md:      3px 3px 0 #2E2C18;
  --shadow-btn:     4px 4px 0 #2E2C18;
  --shadow-pressed: 1px 1px 0 #2E2C18;

  /* ── Progress Bars ── */
  --timer-track-bg: #AEA870;
  --combo-track-bg: #AEA870;
  --timer-fill:     linear-gradient(90deg, #7B4038, #B0A050);
  --combo-fill:     linear-gradient(90deg, #6A7C4A, #B0A050);

  /* ── Misc ── */
  --footer-text: rgba(46, 44, 24, 0.40);

  /* ── Landing Screen ── */
  --landing-title-gradient: linear-gradient(120deg, #7B4038 0%, #6A7C4A 100%);
  --badge-bg:          #D4CF9C;
  --badge-border:      #2E2C18;
  --badge-val-color:   #2E2C18;
  --ring-track:        #AEA870;
  --ring-fill:         #7B4038;
  --preview-bg:        #D4CF9C;
  --preview-accent:    #7B4038;

  /* ── Buttons ── */
  --btn-start-bg:           #7B4038;
  --btn-start-border:       #2E2C18;
  --btn-start-color:        #D4CF9C;
  --btn-start-shadow:       4px 4px 0 #2E2C18;
  --btn-secondary-bg:       transparent;
  --btn-secondary-border:   #2E2C18;
  --btn-secondary-color:    #2E2C18;
  --btn-secondary-hover-bg: rgba(46, 44, 24, 0.08);
  --badge-count-bg:         #B0A050;
  --badge-count-color:      #2E2C18;
  --settings-btn-color:     #2E2C18;
  --settings-btn-hover-color: #7B4038;
  --btn-read-bg:            #6A7C4A;
  --btn-read-border:        #2E2C18;
  --btn-read-color:         #D4CF9C;
  --btn-read-shadow:        4px 4px 0 #2E2C18;
}
```

- [ ] **Step 4: Replace body background** — swap CRT scanline for LCD dot-grid

```css
// OLD:
/* Retro Arcade body — CRT scanline effect */
[data-theme="vintage"] body {
  background:
    repeating-linear-gradient(
      0deg,
      transparent,
      transparent 2px,
      rgba(0, 0, 0, 0.13) 2px,
      rgba(0, 0, 0, 0.13) 4px
    ),
    radial-gradient(ellipse at 50% 0%, #1C0F35 0%, #0A0812 65%);
  font-family: 'Space Grotesk', 'Noto Sans KR', sans-serif;
}

// NEW:
/* Vintage LCD body — dot-matrix texture */
[data-theme="vintage"] body {
  background-color: #C8C390;
  background-image: radial-gradient(circle, rgba(46,44,24,0.10) 1px, transparent 1px);
  background-size: 4px 4px;
  font-family: 'Space Grotesk', 'Noto Sans KR', sans-serif;
}
```

- [ ] **Step 5: Commit**

```bash
git add src/index.css
git commit -m "style: replace Retro Arcade CSS selectors and variables with Vintage LCD palette"
```

---

### Task 3: CSS — component overrides

**Files:**
- Modify: `src/index.css`

**Interfaces:**
- Consumes: CSS custom properties from Task 2's variables block

- [ ] **Step 1: Update `opt-btn.correct` and `opt-btn.wrong`** (in CLEAN BLUE OVERRIDES section, around line 277)

```css
// OLD:
/* Correct = Neon Green in Retro Arcade */
[data-theme="vintage"] .opt-btn.correct {
  background: #001F10;
  border-color: #00FF88;
  color: #00FF88;
  box-shadow: 3px 3px 0 #00FF88;
}
/* Wrong = Neon Red in Retro Arcade */
[data-theme="vintage"] .opt-btn.wrong {
  background: #200000;
  border-color: #FF3333;
  color: #FF3333;
  box-shadow: 3px 3px 0 #FF3333;
}

// NEW:
/* Correct = dusty sage in Vintage LCD */
[data-theme="vintage"] .opt-btn.correct {
  background: #7A9858;
  border-color: #2E2C18;
  color: #2E2C18;
  box-shadow: 3px 3px 0 #2E2C18;
}
/* Wrong = faded rust in Vintage LCD */
[data-theme="vintage"] .opt-btn.wrong {
  background: #8C4030;
  border-color: #2E2C18;
  color: #D4CF9C;
  box-shadow: 3px 3px 0 #2E2C18;
}
```

- [ ] **Step 2: Replace the RETRO ARCADE / VINTAGE LCD COMPONENT OVERRIDES section** (around line 302)

```css
// OLD:
/* ═══════════════════════════════════════════════════════
   RETRO ARCADE COMPONENT OVERRIDES
════════════════════════════════════════════════════════ */

/* Card — dark panel with neon pink border */
[data-theme="vintage"] .card {
  background: #100E22;
  border-color: #FF2D78;
}

/* Primary action button — neon pink */
[data-theme="vintage"] .btn-neo {
  background: #FF2D78;
  border-color: #E8E4FF;
  color: #E8E4FF;
}

/* Mode / toggle buttons — dark with muted purple border */
[data-theme="vintage"] .btn-mode {
  background: #1C1830;
  border-color: #4A3F7A;
  color: #E8E4FF;
}
[data-theme="vintage"] .btn-mode.active {
  background: #FF2D78;
  border-color: #E8E4FF;
  color: #E8E4FF;
}

/* Option answer buttons — dark base, idle muted purple border */
[data-theme="vintage"] .opt-btn {
  background: #1C1830;
  border-color: #4A3F7A;
  color: #E8E4FF;
}
[data-theme="vintage"] .opt-btn:hover:not(:disabled):not(.correct):not(.wrong):not(.hint) {
  background: #221D40;
  border-color: #00EEFF;
  color: #00EEFF;
}

/* Quit-confirm modal cancel button — dark instead of white */
[data-theme="vintage"] .bg-bg .bg-white {
  background: #2A2448;
}

// NEW:
/* ═══════════════════════════════════════════════════════
   VINTAGE LCD COMPONENT OVERRIDES
════════════════════════════════════════════════════════ */

/* Card — parchment panel with dark olive border */
[data-theme="vintage"] .card {
  background: #D4CF9C;
  border-color: #2E2C18;
}

/* Primary action button — muted brick red */
[data-theme="vintage"] .btn-neo {
  background: #7B4038;
  border-color: #2E2C18;
  color: #D4CF9C;
}

/* Mode / toggle buttons — olive base, dark olive border */
[data-theme="vintage"] .btn-mode {
  background: #C8C390;
  border-color: #2E2C18;
  color: #2E2C18;
}
[data-theme="vintage"] .btn-mode.active {
  background: #B0A050;
  border-color: #2E2C18;
  color: #2E2C18;
}

/* Option answer buttons — parchment base, dark olive border */
[data-theme="vintage"] .opt-btn {
  background: #D4CF9C;
  border-color: #2E2C18;
  color: #2E2C18;
}
[data-theme="vintage"] .opt-btn:hover:not(:disabled):not(.correct):not(.wrong):not(.hint) {
  background: #BEB87A;
  border-color: #2E2C18;
  color: #2E2C18;
}

/* Quit-confirm modal cancel button */
[data-theme="vintage"] .bg-bg .bg-white {
  background: #D4CF9C;
}
```

- [ ] **Step 3: Verify TypeScript + build**

```bash
npx tsc --noEmit
npm run build
```
Expected: zero TypeScript errors, build succeeds with no warnings about missing exports.

- [ ] **Step 4: Visual verification** — run dev server and check each screen

```bash
npm run dev
```

Open `http://localhost:5173`. Go to Settings → switch to "Vintage LCD". Check:

| Element | Expected |
|---------|----------|
| Body background | Warm olive `#C8C390` with faint 4px dot grid |
| Card | Parchment `#D4CF9C`, thick dark-olive border, 6px offset shadow |
| Start / action buttons | Brick red `#7B4038`, parchment text, dark-olive 4px shadow |
| Mode toggle active | Faded amber `#B0A050` |
| Option buttons (idle) | Parchment with dark-olive border |
| Option button hover | Slightly deeper olive `#BEB87A` |
| Correct answer | Dusty sage `#7A9858`, dark-olive text + 3px shadow |
| Wrong answer | Rust `#8C4030`, parchment text + 3px shadow |
| Progress timer bar | Olive track, brick→amber gradient fill |
| Settings label | "Vintage LCD" |

- [ ] **Step 5: Final commit**

```bash
git add src/index.css
git commit -m "style: apply Vintage LCD component overrides — parchment, sage, brick palette"
```

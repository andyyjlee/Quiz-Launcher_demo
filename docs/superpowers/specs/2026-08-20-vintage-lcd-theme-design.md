# Vintage LCD Theme — Design Spec
Date: 2026-08-20

## Overview
Replace the existing "Retro Arcade" (`playful`) theme with a "Vintage Handheld Console" aesthetic inspired by early 1989-era LCD handhelds (Game Boy DMG-01). Uses muted olive/parchment palette with subtle CSS LCD dot-grid texture. No font changes.

## Theme Key Changes
| Item | Before | After |
|------|--------|-------|
| CSS selector | `[data-theme="playful"]` | `[data-theme="vintage"]` |
| TypeScript type | `'playful' \| 'clean'` | `'vintage' \| 'clean'` |
| Default theme | `'playful'` | `'vintage'` |
| i18n label (ko) | `Retro Arcade` | `Vintage LCD` |
| i18n label (en) | `Retro Arcade` | `Vintage LCD` |

## Color Palette

| Token | Hex | Role |
|-------|-----|------|
| `--color-bg` | `#C8C390` | Body background — warm olive (LCD panel off-color) |
| `--color-ink` | `#2E2C18` | Text & borders — dark olive (not pure black) |
| `--color-primary` | `#7B4038` | CTA buttons — muted brick red |
| `--color-secondary` | `#6A7C4A` | Secondary accent — dusty sage green |
| `--color-accent` | `#B0A050` | Scores & highlights — faded amber |
| `--color-danger` | `#8C4030` | Wrong answer — faded rust |

### Supporting Palette
| Name | Hex | Role |
|------|-----|------|
| Parchment | `#D4CF9C` | Card BG, button text on dark BG |
| Olive Track | `#AEA870` | Progress bar tracks |
| Hover Olive | `#BEB87A` | opt-btn hover state |

## Shadows (Pixel Drop-Shadow, dark olive)
```
--shadow-lg:      6px 6px 0 #2E2C18
--shadow-md:      3px 3px 0 #2E2C18
--shadow-btn:     4px 4px 0 #2E2C18
--shadow-pressed: 1px 1px 0 #2E2C18
```

## Body Background Texture
```css
background-color: #C8C390;
background-image: radial-gradient(circle, rgba(46,44,24,0.10) 1px, transparent 1px);
background-size: 4px 4px;
font-family: 'Space Grotesk', 'Noto Sans KR', sans-serif;
```
4px dot grid at 10% dark-olive opacity — simulates unlit LCD sub-pixel texture.

## Progress Bars
```
--timer-track-bg: #AEA870
--combo-track-bg: #AEA870
--timer-fill:     linear-gradient(90deg, #7B4038, #B0A050)
--combo-fill:     linear-gradient(90deg, #6A7C4A, #B0A050)
```

## Footer / Misc
```
--footer-text: rgba(46, 44, 24, 0.40)
```

## Landing Screen Variables
```
--landing-title-gradient: linear-gradient(120deg, #7B4038 0%, #6A7C4A 100%)
--badge-bg:               #D4CF9C
--badge-border:           #2E2C18
--badge-val-color:        #2E2C18
--ring-track:             #AEA870
--ring-fill:              #7B4038
--preview-bg:             #D4CF9C
--preview-accent:         #7B4038
--btn-start-bg:           #7B4038
--btn-start-border:       #2E2C18
--btn-start-color:        #D4CF9C
--btn-start-shadow:       4px 4px 0 #2E2C18
--btn-secondary-bg:       transparent
--btn-secondary-border:   #2E2C18
--btn-secondary-color:    #2E2C18
--btn-secondary-hover-bg: rgba(46,44,24,0.08)
--badge-count-bg:         #B0A050
--badge-count-color:      #2E2C18
--settings-btn-color:     #2E2C18
--settings-btn-hover-color: #7B4038
--btn-read-bg:            #6A7C4A
--btn-read-border:        #2E2C18
--btn-read-color:         #D4CF9C
--btn-read-shadow:        4px 4px 0 #2E2C18
```

## Component Overrides (`[data-theme="vintage"]`)

### Card
```css
background: #D4CF9C;
border-color: #2E2C18;
```

### btn-neo
```css
background: #7B4038;
border-color: #2E2C18;
color: #D4CF9C;
```

### btn-mode
```css
background: #C8C390;
border-color: #2E2C18;
color: #2E2C18;
```
Active state:
```css
background: #B0A050;
border-color: #2E2C18;
color: #2E2C18;
```

### opt-btn
Default:
```css
background: #D4CF9C;
border-color: #2E2C18;
color: #2E2C18;
```
Hover:
```css
background: #BEB87A;
border-color: #2E2C18;
color: #2E2C18;
```
Correct:
```css
background: #7A9858;
border-color: #2E2C18;
color: #2E2C18;
box-shadow: 3px 3px 0 #2E2C18;
```
Wrong:
```css
background: #8C4030;
border-color: #2E2C18;
color: #D4CF9C;
box-shadow: 3px 3px 0 #2E2C18;
```

### Quit-confirm modal cancel button
```css
background: #D4CF9C;
```

### btn-start active
```css
transform: translate(4px, 4px);
```

### btn-secondary-outline active
```css
transform: translate(3px, 3px);
```

### word-reader-list-btn active
```css
transform: translate(2px, 2px);
```

## Files to Change
1. `src/index.css` — replace all `[data-theme="playful"]` with `[data-theme="vintage"]`, update CSS variables and component overrides
2. `src/context/AppContext.tsx` — update TypeScript union type and default value
3. `src/components/screens/SettingsScreen.tsx` — update theme button condition
4. `src/i18n/index.ts` — rename label in ko + en

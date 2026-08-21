---
target: whole app (src/components/screens)
total_score: 20
max_score: 40
na_heuristics: 
p0_count: 2
p1_count: 4
timestamp: 2026-08-21T07-06-12Z
slug: src-components-screens
---
Method: dual-agent (A: design review, isolated; B: detector + contrast evidence, isolated).

Caveats: no browser visualization (no browser automation tool exposed, no dev server running), so no overlay exists. The detector install at ~/.claude/skills/impeccable lacks node_modules and runs in degraded regex mode (1 finding); Assessment B mirrored it to scratchpad with htmlparser2/css-select/css-tree/domutils installed and re-ran at full fidelity (11 findings). All numbers below are full-fidelity.

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2 | Excellent in-game; absent elsewhere. Delete gives zero confirmation (ListScreen.tsx:43-51). No pending state on XLSX/DOCX parse. |
| 2 | Match System / Real World | 2 | Button says 최고기록; screen it opens is titled 이용 통계 (LeaderboardScreen.tsx:54). "/ 30회" never explained. |
| 3 | User Control and Freedom | 2 | No Escape on modals, no focus trap, no undo after delete, no pause, browser Back unwired. |
| 4 | Consistency and Standards | 1 | Vintage .btn-neo (0,2,0) beats bg-white/bg-danger utilities (0,1,0): every variant renders identical sage, including Delete. Two modal implementations. BackButton uses raw bg-white in a no-white palette. |
| 5 | Error Prevention | 2 | Delete confirm never names the list (ListScreen.tsx:69-72). Save disabled with no :disabled style. |
| 6 | Recognition Rather Than Recall | 2 | 1-4 shortcuts advertised at ~10px/50% opacity. Cannot preview a list from the picker. Achievements shown once then unreachable. |
| 7 | Flexibility and Efficiency | 3 | Shortcuts, two retry paths, category filters, toggles. But timeLimitEnabled/infiniteLivesEnabled never persisted (AppContext.tsx:53-54). |
| 8 | Aesthetic and Minimalist Design | 2 | Vintage has conviction. ResultScreen stacks 8 unlabeled blocks in a scroll container with no affordance; Landing says nothing about the product. |
| 9 | Error Recovery | 2 | Good upload copy, but no role="status", no reason given for disabled Save, all parse failures collapse to one message. |
| 10 | Help and Documentation | 2 | Two good explainer strings, nothing else. Review button help is a title attribute, invisible on touch. |
| **Total** | | **20/40** | **Acceptable (bottom of band)** |

## Design Specificity Verdict

A genuinely authored skin over a category-interchangeable structure. Vintage LCD is a real position (4px radial dot-grid, offset-solid pixel shadows, parchment-on-black) including theme-specific interaction physics: Vintage translate(4px,4px) matching its 4px shadow vs Clean translateY(1px); landing-wobble vs landing-shine.

But every screen is the same object: Card -> BackButton -> h1.font-black.text-[1.35rem].mb-1.tracking-tight -> body -> full-width button. That class string appears verbatim in four files. Start/List/Upload/Settings/Leaderboard are structurally indistinguishable; only GameScreen breaks the mold, and only because the mechanic forced it. The Clean theme is the default Tailwind-blue SaaS starter: not a second brand expression, the absence of one.

Most damning: index.css:463-487 defines 25 lines of .landing-word-preview / .word-preview-* for a "word from your list" Landing teaser. No component references any of it. The one element that would make Landing unmistakably this product is dead CSS.

Deterministic scan: 11 findings, 6 rules, exit code 2.
- overused-font x5: index.css:130, 203, 210, 287, 291
- side-tab x2: ResultScreen.tsx:69, index.css:468
- gradient-text x1: index.css:393 (.landing-title)
- layout-transition x1: ResultScreen.tsx:101 (width 0.7s)
- bounce-easing x1: index.css:542 (landing-wobble)
- codex-grid-background x1: index.css:206

False positives (2, dismissed): codex-grid-background targets hairline LINEAR blueprint grids; this is a RADIAL 4px dot matrix simulating unlit LCD sub-pixels, the most load-bearing element of the brief. bounce-easing is justified by physical realism, which does not govern a deliberately cartoon retro game UI, and it is gated under prefers-reduced-motion at index.css:793.

Convergences between the two isolated assessments:
- Detector flagged side-tab at index.css:468; the design review independently found that whole rule block is DEAD CODE. Deleting it removes the finding.
- Detector flagged gradient-text at index.css:393; the design review independently found the same pattern inline at ResultScreen.tsx:67-83 on the 3rem score WITHOUT the filter:brightness(0.68) rescue that .landing-title gets at index.css:397-399, so the biggest number on the most important screen fades to ~1.6:1. Gradient text is physically impossible on a 4-shade LCD panel.
- overused-font on Space Grotesk: a generic 2020s geometric grotesque where a DMG-01 brief calls for bitmap or condensed. Currently the loudest thing undercutting the aesthetic commitment.

Visual overlays: none. No browser injection attempted; no overlay exists.

## Overall Impression

The 200ms around a fever trigger is the best thing here and is genuinely good; the reward for a streak is MORE TIME, which points mechanic and learning goal the same direction. Everything wrapped around it works against it: the player reaches it only after an 11-control settings form, and leaves through a 700ms punishment shake into a screen whose largest words are 게임 오버. Biggest opportunity: the peak is built, fix the ends.

## What's Working

1. Vintage LCD is a defensible point of view, including theme-specific interaction physics rather than just a palette.
2. The reduced-motion implementation is complete, not performative: index.css:784-796 kills all five shakes plus shine, wobble, gear, ring; and ResultScreen.tsx:53-62 renders a STATIC replacement banner so the high-score message survives the animation being dropped.
3. The fever loop teaches itself in two rounds with no instruction.

## Priority Issues

[P0] Delete confirmation is unreadable in the default theme, including its Cancel button.
ListScreen.tsx:65 uses bg-bg; Vintage --color-bg is #000000 with inherited --color-ink #2E2C18, about 1.4:1. The fix applied to the other modal (index.css:336-339) requires a .bg-black/60 ancestor, but this overlay sets background:rgba(0,0,0,0.55) INLINE at ListScreen.tsx:58, so the selector never matches. Compounds: Cancel is btn-neo bg-white; Vintage .btn-neo sets its label to #D4CF9C over a #C8C390 fill, about 1.13:1, invisible. This is the only guard on the app's single irreversible action in a zero-backend product (violates PRODUCT.md principle 4), and it never names which list is being deleted.
Fix: bg-bg -> card on ListScreen.tsx:65; delete the index.css:336-343 patches and replace with a theme-agnostic .modal-panel / .modal-btn-cancel pair used by both modals; interpolate the list name into the copy.
Command: /impeccable harden

[P0] Correctness is conveyed by color alone; zero focus indicators anywhere; no live regions.
(a) .opt-btn.correct and .wrong differ only in background and border color (index.css:258-283): sage #7A9858 vs rust #8C4030, near-indistinguishable under deuteranopia. (b) grep -n "focus" src/index.css returns NOTHING across 796 lines, covering every custom control. (c) No aria-live reports score, lives, streak, or correctness; lives is an aria-label on a role-less div (GameScreen.tsx:237-243). A colorblind or screen-reader user gets no feedback about whether any answer was right, which is the entire content of the product. Focus is also destroyed every question: disabled={answered} (GameScreen.tsx:292) drops focus to body, forcing a full re-traverse about 20+ times per run.
Fix: :focus-visible { outline: 3px solid var(--color-accent); outline-offset: 3px } on all custom controls; add check/cross glyphs via .opt-btn.correct::before and .wrong::before; add a visually-hidden aria-live="assertive" region announcing correctness plus lives plus score on each answer.
Command: /impeccable audit

[P1] Vintage collapses every Button variant to one color, and that color is the app's worst contrast pair.
[data-theme="vintage"] .btn-neo (index.css:305-309, specificity 0,2,0) beats the bg-white/bg-danger/bg-accent utilities (0,1,0) that Button.tsx:11-17 relies on. ResultScreen's three actions render identical green; ListScreen's Delete renders green identical to Play; the modal confirm-Delete is green too. And #D4CF9C on #6A7C4A is 2.87:1, the worst real pair in the app, sitting on the primary CTA label.
Fix: token-driven variants (btn-neo--primary/--plain/--danger with --btn-bg/--btn-fg defined per theme block, .btn-neo reading background: var(--btn-bg)). For the sage: darken to #4A5732 (4.89:1), or reuse the amber already shipping on .btn-read, #2E2C18 on #B0A050 = 5.36:1.
Command: /impeccable polish

[P1] Both themes fail contrast systematically, in structurally different ways.
VINTAGE: 11 pairs below threshold, clustered as an opacity de-emphasis ladder pushed past legibility. .opt-btn.hint at .4 = 2.10:1; .word-preview-tag / .word-reader-reading / .game-quit-btn at .45 = 2.34:1; .word-preview-reading / .word-reader-count / .ring-sub at .5 = 2.61:1; .badge-lbl at .55 = 2.95:1; .landing-sub at .6 = 3.31:1; --footer-text = 3.53:1; .word-preview-meaning at .7 = 4.21:1; .opt-btn.correct = 4.34:1 (marginal); .landing-word-preview left border = 2.87:1. Also .card border #2E2C18 on the near-black body = 1.38:1, so the pixel border, a core brief element, does not read at the card's outer edge.
CLEAN: 14 UI-boundary pairs under 2:1. Card surface vs body 1.06:1 (essentially no figure/ground). .opt-btn and .btn-mode borders 1.23:1, so the answer buttons have no perceptible edge. Timer and combo fill at low values 2.25-2.27:1, and the timer is safety-critical feedback. --footer-text 1.78:1. .landing-settings-btn glyph 2.56:1. Text failures: .opt-btn.wrong 3.95:1, .landing-sub 4.04:1, .btn-mode.active 4.24:1, .badge-lbl 3.43:1, hint 2.36:1.
Note .game-quit-btn sits at opacity .45 until hover, and hover does not exist on touch, so it is permanently at 45% for the entire mobile audience.
Fix: replace opacity-based de-emphasis with explicit tokens computed to 4.5:1; give Clean a real border token at 3:1 or better. Computed targets: .opt-btn.correct #7A9858 -> #8AA868 (5.29:1); Clean .opt-btn.wrong #DC2626 -> #B91C1C (5.30:1); Clean .btn-mode.active #2563EB -> #1D4ED8 (5.49:1).
Command: /impeccable audit

[P1] Invincible mode has no ending, so it produces no result, no score, and no record.
Game over fires only at !infiniteLivesRef.current && livesRef.current <= 0 (useGameLogic.ts:161). nextQuestion refills the order and loops forever (useGameLogic.ts:186). The only exit is Quit -> Landing, which discards the run: no saveProgress, no saveScoreEntry, no Result screen. handleGameOver's infinite-lives branch (GameScreen.tsx:81-86) and result_infinite_lives_badge (ResultScreen.tsx:110-117) are both unreachable code. This is the mode a nervous learner picks, exactly the audience PRODUCT.md names.
Fix: end an infinite-lives run when qIndexRef.current >= orderRef.current.length (one full pass through the list) and route to Result with the badge that already exists; relabel Quit to 결과 보기 in that mode so exiting saves rather than discards.
Command: /impeccable onboard

[P1] The upload flow's two pivotal controls are unstyled and dishonest.
(a) UploadScreen.tsx:74-79 is a raw <input type="file"> with no label, no aria-label, and no styling: the OS default at about 13px, roughly a 20px tap target, in a foreign visual language, as the make-or-break control of the flow. (b) UploadScreen.tsx:107 disables Save, but .btn-neo has NO :disabled rule anywhere in index.css, so it renders at full sage green with cursor:pointer and gives absolute silence on tap. "Bring your own word list" is one of two co-equal positioning pillars per PRODUCT.md.
Fix: wrap the input in a styled <label className="btn-read"> with <input className="sr-only">, showing the chosen filename after selection; add .btn-neo:disabled { opacity:.45; cursor:not-allowed; box-shadow:none }; render a helper line when parsedWords.length < 4.
Command: /impeccable clarify

## Cognitive Load: 6 of 8 checks fail, HIGH / CRITICAL

Failing: single focus, chunking, visual hierarchy, one-decision-at-a-time, minimal choices, working memory, progressive disclosure. Passing (marginal): visual grouping.

Decision points over the 4-option limit: StartScreen with the built-in list has 11 interactive controls (6 flex-1 category chips wrapping unevenly at 440px, plus 2 time-limit, 2 lives, and Start); Landing has 5 co-equal actions; Settings has 6 toggles across 3 unrelated axes; ListScreen in manage mode shows N green Delete buttons.

Working memory: the user must exit the picker to Landing, enter Word Reader, and come back just to learn what is in a list. The Leaderboard BEST badge reads getProgress(BUILTIN_LIST_ID) only (LeaderboardScreen.tsx:47) while the TOP 10 beneath it mixes every list.

## Emotional Journey

Arc: flat menu -> settings homework -> genuine tension (this part works) -> violent punishment -> an undifferentiated wall of numbers headed 게임 오버.

Peak: the fever trigger (sound, shake, banner scaling 0 to 1.15 to 1, particle burst). Correctly placed and well built.

End: actively bad, and it is the half of peak-end that people carry away. shakeGameOver runs 700ms, then a 700ms dead pause (useGameLogic.ts:170), then a screen whose largest word is 게임 오버. No count of what was answered correctly, no comparison to the last run, no acknowledgment of effort. result_accuracy exists at 0.88rem, buried below the score.

Reassurance audit: losing the last life gives NONE, and the state is not even signalled beforehand (hearts go full/empty/empty with no color, size, or pulse escalation; onDanger fires on the timer, not on low lives). Deleting a list gives a warning only, does not name the target, offers no undo, and is unreadable in the default theme. A failed upload is partial: the best error copy in the app, but a bare red line with no icon, no retry affordance, no aria-live. A new high score is present and good (role=status aria-live=polite with a reduced-motion fallback), then immediately undercut by the 게임 오버 h1 directly beneath it.

## Persona Red Flags

Casey (distracted mobile user): the game controls were sized for thumbs, the navigation was not. BackButton about 33px; .landing-settings-btn hard-coded 34x34; .list-manage-toggle 36px; ListScreen Play squeezed to about 39px by !py-2; every .btn-mode about 37px. Only .opt-btn (~47px), .btn-start (~60px), and .game-quit-btn (explicit 44x44) pass. Interruption destroys the run silently: no beforeunload, screen is not persisted, no pause; and the browser back gesture, the most reflexive one-handed action on mobile, is unwired, so a back-swipe mid-game leaves the app. Minimal typing PASSES: the only text field is auto-filled from the filename.

Jordan (confused first-timer): 새 게임 and 단어장 읽기 are near-twins, both full-width saturated fills only 4px apart in padding, so Jordan must read to choose. The Review button is a dead end: disabled below 4 wrong words, explained only by a title tooltip, which is hover-only on a mobile-first product. The gear is the app's only icon-only control, with aria-label="Settings" hard-coded in English, at 34x34, in the corner Jordan looks at least. Nothing confirms success: upload teleports into StartScreen with no message, delete flashes Landing and returns silently. Jordan cannot distinguish a success from a bug.

Sam (accessibility-dependent user): see P0 above. Additionally neither modal traps focus, autofocuses, or handles Escape; GameScreen.tsx:184-210 has no role="dialog", no aria-modal, and no aria-labelledby, so Sam can Tab straight past the quit confirmation into the live game behind it. The timer floors at 3000ms with no pause and no extend, and the only relief, the time-limit toggle, resets to true every session because it is not persisted, which fails WCAG 2.2.1 as shipped. <html lang="ko"> is static at index.html:2 and never updates on language switch, so English UI is read with Korean phonetics. Two h1 elements on LeaderboardScreen (lines 54 and 75); WordReaderScreen's top heading is an h2 with no h1 above it.

Minji (JLPT N4 learner on a 20-minute bus commute; derived from the PRODUCT.md audience): the example sentence, Japanese plus Korean translation and the richest asset the product owns, is on screen about 1.3 seconds and cannot be held, paused, or reached again (GameScreen.tsx:311-318, useGameLogic.ts:172-181). On a wrong answer the correct option shows only its MEANING; furigana renders only for the question word (GameScreen.tsx:280-282), so she learns she was wrong without learning how to read what was right. Math.max(3000, 6500 - streak*150) reaches the floor at a 24-streak, so succeeding converts a vocabulary test into a reading-speed test. She is pushed toward the mode that records nothing. Word Reader is reachable only from Landing, never from ListScreen or StartScreen. Custom lists hard-code hasCategories:false (UploadScreen.tsx:47) and nothing in the UI explains why the category chips vanished.

## Minor Observations

- index.html:2 ships data-theme="clean" while AppContext.tsx:55 defaults to vintage; App.tsx:16-18 corrects it after first paint, so every cold load flashes blue before snapping to the Game Boy palette.
- index.html:6 title is "Quiz Launcher Demo" while PRODUCT.md pins "Quiz Launcher". No meta description, OG tags, or theme-color, and distribution is literally pasting a link to friends.
- Archivo Black has no Korean glyphs, so font-black headings fall through to Noto Sans KR in the ko locale: downloaded and effectively unused. Four font families load in total.
- t() is bypassed with inline ternaries in 6 files while the matching i18n keys sit unused; nav_my_wordlists is fully orphaned.
- setScreen is called during render at StartScreen.tsx:16 and ResultScreen.tsx:24; StrictMode will warn and it risks a render loop.
- The example-sentence block always occupies space including its dashed top rule even when currentWord.ex is undefined, so every uploaded non-Japanese list plays with a permanent empty bordered region.
- .card-scroll has no scroll affordance (index.css:355-358); on a long ResultScreen the three retry buttons sit below an invisible fold.
- Achievements are write-only: four are defined (GameScreen.tsx:77-80), shown once in a Result banner, stored, and never listed anywhere. LeaderboardScreen, titled 이용 통계, is the obvious home.
- UploadScreen.tsx:83 uses text-green-700, a raw Tailwind color present in neither theme.
- layout-transition at ResultScreen.tsx:101 animates width; transform: scaleX() with transform-origin: left is the cheap fix. Genuinely low impact.

## Questions to Consider

1. If the survival mechanic is the retention mechanism, why is it invisible until after the user clears a settings form? What if Landing WERE the game: one live word from the most-played list, four tappable meanings, tapping one starts the run already in progress? The .landing-word-preview styles are already written and dead.
2. Why does the climax use the vocabulary of failure? What would the end screen say if it led with what was learned and treated the score as the subhead?
3. Two themes, or one theme and its absence? If Clean's answer is readability, build it as a deliberate high-contrast mode with its own conviction. If there is no answer, one committed theme deletes an entire class of the P0/P1 specificity bugs.
4. What is a session in this product? What if a run were one pass through the list, with lives as a difficulty modifier rather than the terminal condition? That closes the Invincible dead end and makes the "/ 30회" ring mean something.
5. The app knows exactly which words each user gets wrong and does almost nothing with it. Why not surface a repeat-miss count during play, weight the question pool toward weak words, or make Review the primary Landing action once the queue is non-empty?

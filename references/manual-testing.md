# Manual testing — what automation can't catch

Automated tools catch roughly 30% of real accessibility barriers. This file is the checklist to hand users (or walk through with them) after the automated passes are clean. Frame it as verification, not optional polish.

## The 15-minute keyboard pass

Unplug the mouse metaphorically. Every interactive element must be reachable and operable:

1. **Tab through the page top to bottom.** For each stop: can you see where focus is? Does the order make sense (roughly visual order)? Does anything focusable do nothing, or anything functional never receive focus?
2. **Shift+Tab backwards** — same checks in reverse. Traps often only exist in one direction.
3. **Every modal**: open it, try to Tab out of it (should be impossible), Escape (should close), is focus back on the trigger?
4. **Every custom dropdown/menu**: arrow keys move inside, Enter selects, Escape closes, focus returns.
5. **Forms**: fill with keyboard only — including any date pickers, autocomplete, file upload, and the error-recovery path (submit empty, fix errors, resubmit).
6. **The skip link**: press Tab once on a fresh load — "Skip to main content" should appear as the first stop and actually move focus past the nav.
7. Count Tab stops to reach the main content. More than ~5 means the skip link matters even more.

## Screen reader quickstart

The user doesn't need expertise — a 20-minute smoke test catches the worst issues.

**Windows — NVDA (free):**
- Download from nvaccess.org. Start it, then: `Insert+↓` reads continuously, `Ctrl` stops speech, `H` jumps headings, `D` jumps landmarks, `T` tables, `F` form fields, `B` buttons, `K` links, `Insert+F7` lists all elements.
- Smoke test: close your eyes. Navigate the homepage by headings, then try to complete the site's core task (signup, checkout, search).

**macOS — VoiceOver (built-in):**
- `Cmd+F5` toggles. `Ctrl+Option+→/←` move, `Ctrl+Option+U` opens the rotor (headings/links/landmarks menus), `Ctrl+Option+Space` activates.

**Mobile — important and forgotten:**
- iOS VoiceOver: Settings → Accessibility. Swipe right/left to move through elements.
- Android TalkBack: similar gesture model.
- Test the mobile viewport — touch-target size and gesture-only interactions surface here.

**What to listen for:**
- Do link/button names make sense out of context? ("click here" ×14 = fail)
- Are images announced usefully — or as filenames/gibberish?
- Do form fields announce their labels and errors?
- Are dynamic updates (toasts, cart counts, validation) announced at all?
- Is anything read twice (duplicate alt + visible text), or meaningful content silent?

## Zoom and reflow

- **200% browser zoom** (SC 1.4.4, AA): all content and functionality preserved. Text overlap or truncation = fail.
- **320px width** (SC 1.4.10 reflow, equivalent to 400% zoom on desktop): no horizontal scrolling, nothing clipped or overlapping. Sticky headers eating half the viewport are the classic fail.
- **Windows High Contrast / forced-colors mode** (`forced-colors: active` media query): custom focus styles and icons that rely on background images often vanish. Test `Ctrl+Alt+Shift+P`? No — enable via OS settings.

## Motion and vestibular

- OS-level "reduce motion" on, then check: parallax, autoplaying video backgrounds, smooth-scroll hijacking — all should be quiet.
- Anything flashing more than 3×/second is a seizure risk (SC 2.3.1) — hard-fail, never ship.

## Pointer and motor

- Click targets: visually measure the small ones — icon buttons in table rows, close ×'s, pagination dots. Under 24×24 CSS px = WCAG 2.2 AA failure (SC 2.5.8).
- Drag-only interactions (sliders, kanban boards, crop boxes): is there a click/keyboard alternative? (SC 2.5.7)
- Hover-only reveals: can keyboard focus reach the same content? Can touch users?
- Accidental-activation check: does the action fire on down-event or up-event? Up-event is required (SC 2.5.2) so users can slide off to cancel.

## Cognitive

- Session timeouts: is the user warned and can they extend? (SC 2.2.1)
- Auth steps: no puzzle/memory-test CAPTCHA as the only path (SC 3.3.8) — copy-paste of credentials and password-manager use must not be blocked.
- Error recovery: can users review/confirm before final submission of financial/legal data? (SC 3.3.4)
- Consistent help: if there's a help/contact link, it must be in the same relative position across pages (WCAG 2.2 SC 3.2.6).

## What to write in the handoff

For each item: pass / fail / couldn't-test + one-line evidence. Never write "appears accessible" — write what was verified and what wasn't. Suggest this minimal statement when everything within scope passes:

> "Automated scans (axe-core + custom static analysis) pass with zero detectable WCAG 2.2 A/AA failures on the audited pages, and a manual keyboard pass was completed. Screen reader and cognitive verification [was performed on X / remains outstanding]. Automated testing covers roughly 30% of WCAG criteria; full conformance requires the remaining manual verification."

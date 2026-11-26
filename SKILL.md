---
name: ramp
description: |
  Web accessibility (a11y) enforcement for UI code. Use when writing, reviewing, or fixing HTML, JSX, TSX, Vue, Svelte, CSS, or server templates — and whenever the user mentions accessibility, a11y, WCAG, ARIA, screen readers, keyboard navigation, focus management, color contrast, alt text, form labels, or legal compliance (ADA, EAA, Section 508, AODA). Prevents inaccessible patterns before they are written, audits existing markup with bundled machine-readable scripts, and triages findings into autofixable, decision-needed, and human-verified. Covers WCAG 2.2 AA, WAI-ARIA APG widget patterns, and the six error categories that make up 96% of real-world failures.
license: MIT
metadata:
  author: arxhr007
  version: "1.0.0"
---

# Ramp — ship UI everyone can use

95.9% of home pages fail WCAG (WebAIM Million, 2026). AI coding agents learn from that web, so they reproduce its failures by default: div-buttons, unlabeled inputs, invisible focus, contrast violations. Your job when this skill is active: **do not write those patterns, and catch them when they exist.**

## The Six

96% of all detected accessibility errors fall into six categories — the same six for eight years running. Memorize this table. Never produce any of them. When auditing, check them first.

| # | Failure | % of pages | Rule |
|---|---------|-----------|------|
| 1 | Low contrast text | 83.9% | 4.5:1 normal text, 3:1 large text (≥24px or ≥18.66px bold), 3:1 for icons/UI parts |
| 2 | Missing alt text | 53.1% | Every `<img>` has `alt`. Decorative → `alt=""` (empty, not missing) |
| 3 | Missing form labels | 51.0% | Every input has a `<label for>`, wrapping label, or `aria-label`. Placeholders are NOT labels |
| 4 | Empty links | 46.3% | Every `<a>` has discernible text — including icon-only links (`aria-label`) |
| 5 | Empty buttons | 30.6% | Every `<button>` has discernible text — including icon-only buttons |
| 6 | Missing document language | 13.5% | `<html lang="en">` always; foreign passages get their own `lang` |

Details, detection methods, and exact fixes: [references/the-six.md](references/the-six.md)

## Mode 1 — Writing UI (prevention-first)

This is the mode that matters most. Errors you never write don't need fixing.

**Semantic HTML first.** Native elements ship keyboard support, focus behavior, and screen-reader semantics for free. ARIA is a repair tool for cases HTML can't express — the first rule of ARIA is *don't use ARIA* when a native element exists.

Translate instinctive divsoup into real elements:

| Never write | Write instead |
|-------------|---------------|
| `<div onClick={...}>` / `<span onClick>` | `<button type="button">` |
| `<div class="link">` | `<a href="...">` |
| `<input placeholder="Email">` (as label) | `<label for="email">Email</label>` + `<input id="email">` |
| `<div class="modal">` | `<dialog>` or APG modal pattern |
| `<select>`-mimicking divs | `<select>` until you truly can't |
| `<img src="icon.svg">` with no alt | decorative: `alt=""` — meaningful: real alt |

Before writing ANY interactive component, check the pattern in [references/apg-patterns.md](references/apg-patterns.md) — modals, tabs, comboboxes, menus, disclosures, toasts. Focus management and arrow-key behavior are where agents fail hardest.

Hard rules — never do these:
- `tabindex` with a positive value (`tabindex="3"`) — always wrong, use `0` or `-1`
- `outline: none` / `outline: 0` without a replacement `:focus-visible` style
- `user-scalable=no` or `maximum-scale` < 2 in the viewport meta
- icon-only buttons/links without `aria-label` or visible text
- meaning conveyed by color alone (red border = error needs text/icon too)
- autoplaying media with sound; carousels without pause control
- motion without a `prefers-reduced-motion` fallback
- click targets smaller than 24×24 CSS px (WCAG 2.2, SC 2.5.8)
- `aria-label` on non-interactive elements (`<div>`, `<span>`) — it does nothing there
- CAPTCHA-style puzzles as the only auth verification (WCAG 2.2, SC 3.3.8)
- drag-only interactions with no single-pointer alternative (SC 2.5.7)

Full writing guidance: [references/writing-ui.md](references/writing-ui.md)

## Mode 2 — Auditing existing UI

Machine-first workflow. Don't eyeball what a script can verify.

1. **Static pass** — run the bundled analyzer (zero dependencies, no browser needed):
   ```bash
   node scripts/audit-html.mjs <file-or-dir> [...more paths]
   ```
   It emits machine-readable JSON findings: WCAG criterion, severity, autonomy tier, line number, suggested fix. For JSX/TSX sources it still catches most patterns; for rendered DOM use step 2.
2. **Runtime pass** — for hydrated apps, computed contrast, and focus behavior:
   ```bash
   node scripts/axe-scan.mjs <url>            # needs playwright + network or local axe-core
   node scripts/contrast.mjs "#hex1" "#hex2"  # spot-check any color pair
   node scripts/contrast.mjs --scan styles.css # verify color/background pairs in CSS
   ```
3. **Triage every finding** into three tiers — this ordering is the point:
   - **Safe to fix now** — mechanical, no judgment needed: missing `lang`, missing `alt` on clearly decorative images, `for`/`id` label wiring, empty-button text, positive tabindex removal, viewport meta. Fix these immediately and say what you changed.
   - **Needs a decision** — restructuring ARIA roles, modal focus management, heading restructure, alt text *content* for meaningful images (you can draft it, the human approves tone), color palette changes (brand implications).
   - **Human must verify** — screen reader output quality, focus order sanity in complex flows, cognitive load, anything automation can't detect (roughly 70% of real issues). Never claim these pass. Hand them off as a checklist — see [references/manual-testing.md](references/manual-testing.md).
4. **Report** grouped by tier, not by severity. Every finding cites its WCAG success criterion (e.g. "SC 1.4.3 Contrast (Minimum), Level AA"). Users forward these reports to managers and lawyers — precision matters.

## Mode 3 — Fixing

- Batch the green tier, one commit if the repo conventions allow.
- Never "fix" contrast by guessing hex values — compute with `scripts/contrast.mjs` and show the ratio before/after.
- Never remove a visible focus style "because it looks bad" — replace it with a better `:focus-visible` treatment.
- Never fix missing alt by writing `alt="image"` or the filename — that's worse than empty. Decorative → `alt=""`; meaningful → describe function/content; if unsure, ask.
- After fixing, re-run the audit and show the delta.

## When the user needs the business case

Legal deadlines, lawsuit exposure, and jurisdiction specifics (EU EAA in force since June 2025, US ADA Title II deadlines April 2026/2027, Section 508, AODA): [references/legal-deadlines.md](references/legal-deadlines.md). Use it to answer "why should we care" — not as a substitute for doing the work.

## Honesty rules

- Automated tools detect ~30% of real accessibility barriers. A clean script run means "no *detectable* failures," never "this page is accessible." Say exactly that.
- Don't claim screen-reader compatibility you haven't observed. Recommend the manual pass.
- WCAG conformance is per-page, not per-component. Don't certify a whole site from one audit.

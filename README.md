# ramp

**Stop shipping inaccessible UI.** WCAG 2.2 enforcement for Claude Code, Cursor, Codex, Copilot, and every agent that reads the Agent Skills standard.

![demo — ramp auditing a page and checking contrast](assets/demo.gif)

```
95.9% of home pages fail WCAG.          — WebAIM Million, 2026
```

In 2026 — the year AI codegen went mainstream — web accessibility **reversed six years of progress** and got measurably *worse* (95.9% failure rate, up from 94.8%; 56.1 errors per page, up 10% in one year). It's not a mystery why: coding agents learned from the 95.9%. They reproduce div-buttons, unlabeled inputs, invisible focus rings, and contrast violations at scale — because that's what the training data looks like.

ramp is the counterweight: an agent skill that stops inaccessible patterns **before they're written**, audits what exists with machine-readable checks, and triages what it finds into what the agent can fix, what needs your decision, and what only a human can verify.

## Why ramp and not another audit tool

Existing accessibility tooling audits *after the fact* and hands you a flat list of 200 violations sorted by severity. ramp is built around how agent workflows actually proceed:

| | audit suites | overlay widgets | **ramp** |
|---|---|---|---|
| prevents errors while writing | no | no | **yes** — APG patterns loaded before the agent writes a modal |
| machine-verifiable findings | sometimes | no | **yes** — 29 static checks + axe-core runtime + contrast math, zero deps |
| triaged by *who can fix it* | no | no | **yes** — autofix / decision / human-verify tiers |
| actually makes sites conformant | yes, with work | **no — they never did** | yes, with work |

On overlays: the FTC fined accessiBe $1M in 2025 for deceptive claims, and sites using overlays continue to be sued at the same rate. There is no shortcut layer. Fix the code.

## The Six

96% of all detected accessibility errors fall into six categories — the same six for eight years running. ramp drills these into your agent's generation path and checks them first in every audit:

| failure | % of all pages | |
|---|---|---|
| low contrast text | 83.9% | |
| missing alt text | 53.1% | |
| missing form labels | 51.0% | |
| empty links | 46.3% | |
| empty buttons | 30.6% | |
| missing document language | 13.5% | |

Fix the six and you're ahead of 95.9% of the web. Plaintiffs' firms scan for exactly these — they're the lawsuit surface.

## What's in the pack

- **29 static checks** (`scripts/audit-html.mjs`) — zero dependencies, no browser needed, runs on HTML/JSX/TSX/Vue/Svelte, machine-readable JSON, CI-friendly exit codes. Fragment-aware: no false document-level warnings on components.
- **Contrast engine** (`scripts/contrast.mjs`) — real WCAG luminance math. Spot-check pairs or scan stylesheets. Agents verify numbers instead of guessing hexes.
- **Runtime scanning** (`scripts/axe-scan.mjs`) — axe-core in a real browser for hydrated apps, computed styles, and rendered contrast.
- **14 APG widget patterns** (`references/apg-patterns.md`) — modals, tabs, comboboxes, menus, disclosures, toasts — with exact keyboard contracts, including the focus-return-on-close step everyone forgets.
- **The legal map** (`references/legal-deadlines.md`) — EU EAA (in force since June 2025), ADA Title II deadlines (April 2026 passed for large entities, April 2027 for the rest), Section 508, AODA, 10 jurisdictions — for when someone asks "why is this urgent."
- **Prevention-first writing rules** (`references/writing-ui.md`) — the divsoup translation table, framework-specific traps (React/Vue/Svelte/Tailwind), and the red-flag grep list.
- **The manual pass** (`references/manual-testing.md`) — the 15-minute keyboard test and screen-reader quickstart, because automation only catches ~30% of real barriers and this pack never pretends otherwise.

## Install

The repo root *is* the skill — copy it into whichever skills directory your agent reads:

```bash
# Claude Code
git clone https://github.com/arxhr007/ramp ~/.claude/skills/ramp

# Cursor
git clone https://github.com/arxhr007/ramp ~/.cursor/skills/ramp

# Codex / Gemini CLI / others — use your client's skills path,
# or drop it into .agents/skills/ramp in your project
```

Or with the skills CLI: `npx skills add arxhr007/ramp`

No dependencies, no build step, no API keys. The scripts need only Node.js (18+).

## Try it in 10 seconds

The repo ships with a deliberately inaccessible demo page. After cloning:

```bash
node scripts/audit-html.mjs example/    # 21 findings, triaged by fix-autonomy
node scripts/contrast.mjs "#9ca3af" "#ffffff"
```

## What it looks like

```
$ node scripts/audit-html.mjs src/

## SAFE TO FIX NOW — mechanical, no judgment needed (3)

  ERROR   src/index.html:2  html-missing-lang
           <html> — no lang attribute; screen readers can't pick pronunciation rules
           WCAG 3.1.1 Language of Page (A)
           fix: add lang attribute, e.g. <html lang="en">
  ...

## NEEDS A DECISION — judgment or restructuring required (7)

  ERROR   src/components/Nav.tsx:14  divsoup-click
           <div> — click handler without keyboard operability
           WCAG 2.1.1 Keyboard (A) / 4.1.2 (A)
           fix: convert to <button type="button">; last resort: role="button"
                tabindex="0" + keydown for Enter AND Space
  ...

11 findings — 7 errors, 4 warnings
Triage order: batch the autofix tier first, propose the decision tier, hand off human verification.
```

```
$ node scripts/contrast.mjs "#71717a" "#ffffff"
contrast ratio: 4.83:1 — passes AA (not AAA)
```

## The honesty contract

ramp is opinionated about not lying:

- Automated tools catch **~30%** of real accessibility barriers. A clean scan means *"no detectable failures"* — never *"this page is accessible"*, and the skill says exactly that.
- Screen-reader quality, focus-order sanity, and cognitive load can't be verified by scripts. ramp hands them off as a checklist instead of claiming they pass.
- Fixes never sacrifice truth for green checkmarks: no `alt="image"`, no guessed hex values, no removing focus outlines because they "look bad."

## License

MIT. Use it, fork it, ship it in your product.

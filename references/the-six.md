# The Six — deep reference

96% of all detected accessibility errors fall into these six categories (WebAIM Million 2026, 56.1 errors/page average across the top million home pages). Each entry: what the rule actually is, how to detect it, how to fix it, and the mistakes agents make when fixing.

---

## 1. Low contrast text — 83.9% of pages

**The rules (WCAG SC 1.4.3, Level AA):**
- Normal text: contrast ratio ≥ **4.5:1** against its background
- Large text: ≥ **3:1** — large means ≥ 24px, or ≥ 18.66px (14pt) **and bold** (≥ 700 weight)
- Incidental text (disabled, decorative, logos) is exempt — but don't abuse this. "Disabled-looking" is not the same as actually disabled.
- Non-text contrast (SC 1.4.11): UI component boundaries and icons needed to *identify* the control need ≥ **3:1** against adjacent colors. Focus indicators too (and WCAG 2.2 SC 2.4.13 at AAA pushes further).

**How ratios are computed:** relative luminance per sRGB channel linearization — `scripts/contrast.mjs` implements it. Never estimate by eye; human brightness perception is wrong about blue especially.

**Detect:**
```bash
node scripts/contrast.mjs "#71717a" "#ffffff"     # one pair
node scripts/contrast.mjs --scan styles.css        # pairs found in CSS rules
node scripts/axe-scan.mjs http://localhost:3000    # computed styles, real rendering
```

**Fix correctly:**
- Darken the foreground or lighten the background until the script passes — show before/after ratios.
- Text on images/gradients: measure against the *worst-case* pixel of the background, or add a scrim overlay. Don't measure against the average.
- Beware alpha/opacity: `opacity: 0.6` on text reduces effective contrast. Compute the composited color.
- Beware inherited backgrounds: the element's own background may be transparent; the effective background is whatever is behind it.

**Agent mistakes:** fixing the one flagged instance but missing the design-token definition; making text pass but leaving placeholder text (which also needs 4.5:1 in most interpretations); "fixing" by boldening text — bold doesn't exempt normal-size text.

---

## 2. Missing alternative text — 53.1% of pages

**The rule (WCAG SC 1.1.1):** every `<img>` must have an `alt` attribute. What goes *in* it depends on purpose:

| Image type | Correct alt |
|------------|-------------|
| Decorative (adds no information) | `alt=""` — empty. The attribute must be present; a *missing* alt makes screen readers read the filename, which is worse |
| Informative (conveys content) | Concise description of what it communicates: `alt="Sales doubled in Q3"` for a chart, not `alt="chart"` |
| Functional (inside a link/button) | Describe the *action*, not the image: `alt="Print"` not `alt="printer icon"` |
| Complex (charts, diagrams, maps) | Short alt + adjacent long description or data table |
| Text-as-image | The text itself (but fix the root cause: use real text) |

**Detect:** `node scripts/audit-html.mjs` flags missing `alt`. Presence of `alt` with a filename value (`alt="IMG_2041.jpg"`) is a failure too — flag it in review.

**Agent mistakes:**
- Writing `alt="image"` or `alt="photo of image"` — noise, worse than empty.
- Starting with "Image of…" / "Picture of…" — screen readers already announce "graphic".
- Alt text longer than ~125 characters — long alts can't be paused or re-read easily; move detail to adjacent text.
- `<svg>` icons inline: decorative SVGs need `aria-hidden="true"`, meaningful ones need `role="img"` + `<title>` or `aria-label`. Icon fonts need `aria-hidden="true"` plus a text alternative on the control.
- Avatars: if adjacent to the user's name in text, `alt=""` (the name is already there). If standalone, the person's name.

---

## 3. Missing form input labels — 51.0% of pages

**The rule (WCAG SC 1.3.1, 3.3.2, 4.1.2):** every input needs a programmatically associated label. Association methods, best first:

1. `<label for="email">Email</label>` + `<input id="email">` — clicking the label focuses the input, screen readers announce it, voice-control users can say "click Email"
2. Wrapping: `<label>Email <input></label>` — no `for`/`id` needed
3. `aria-label="Search"` — for icon-only search boxes etc. (no visible label — use sparingly: visible labels help everyone)
4. `aria-labelledby="id-of-visible-text"` — when visible text exists elsewhere

**Not labels:** `placeholder` (disappears on input, often fails contrast, not announced reliably), `title` attribute (mouse-only), adjacent unassociated `<span>`.

**Also required:**
- `autocomplete` attributes for personal data fields (SC 1.3.5): `autocomplete="email"`, `"given-name"`, `"postal-code"`… — aids cognitive accessibility and password managers.
- Error handling (SC 3.3.1, 3.3.3): identify the field *in text*, describe the problem, suggest the fix. `aria-invalid="true"` + `aria-describedby` pointing at the error message. Red border alone is color-only meaning (SC 1.4.1 failure).
- Required fields: indicate with text or `required`/`aria-required` — not color alone, not asterisk-only without explanation.
- Don't re-ask for information already provided in the same session (WCAG 2.2 SC 3.3.7) — e.g., don't make users re-type their email on the payment screen.

**Agent mistakes:** `<label>` rendered but not wired (missing `for`/`id` match — very common in JSX where ids must be unique per instance, so use `useId()` in React); labels on custom dropdowns missing entirely; error messages rendered but not associated via `aria-describedby`.

---

## 4. Empty links — 46.3% of pages

**The rule (WCAG SC 2.4.4, 4.1.2):** every link needs a discernible accessible name. The accessible name computation uses (first wins): `aria-labelledby` → `aria-label` → text content (including alt of enclosed images) → `title` (unreliable).

**Common causes:**
- Icon-only links: `<a href="/cart"><svg cart icon></a>` → add `aria-label="Shopping cart"` to the link, `aria-hidden="true"` on the SVG
- `<a href="#">` placeholders — if it doesn't navigate, it's a button: use `<button>`
- "Click here" / "Read more" — technically non-empty but useless out of context; links must make sense alone (SC 2.4.4). Fix: `aria-label="Read more about pricing"` or descriptive text
- Image links where the image has empty/missing alt

**Agent mistakes:** adding `aria-label` to the inner icon instead of the link; `role="button"` + no keyboard handler instead of just using `<button>`.

---

## 5. Empty buttons — 30.6% of pages

Same mechanics as empty links (SC 4.1.2). Close buttons (`×`), hamburger menus, icon actions in table rows — the usual suspects.

```html
<!-- wrong -->
<button><svg>...</svg></button>

<!-- right -->
<button type="button" aria-label="Close dialog">
  <svg aria-hidden="true">...</svg>
</button>
```

**Agent mistakes:** `title="Close"` as the only name (mouse-only, unreliable in the name computation); forgetting `type="button"` inside forms (default is `submit` — causes surprise submissions); using `<div onClick>` so there's no button to name in the first place — fix the element first, then the name.

---

## 6. Missing document language — 13.5% of pages

**The rule (WCAG SC 3.1.1):** `<html lang="en">` — always. Screen readers use it to pick the pronunciation rules; wrong or missing language means garbled speech. In JSX/Next.js it's set once in the root layout — easy to forget in SPAs, emails, iframes, and error pages.

**Language of parts (SC 3.1.2, AA):** foreign-language passages need their own `lang`: `<span lang="fr">Bonjour</span>`. Proper names and loanwords are exempt.

**Agent mistakes:** hardcoding `lang="en"` in apps that serve other locales — wire it to the i18n system; forgetting `iframe` documents need their own `<html lang>`; missing `xml:lang` in SVG documents.

---

## Beyond The Six — the rest of the top offenders

Worth checking in every audit even though they're outside the six biggest categories:

- **Heading order** — headings that skip levels (`h1` → `h3`) or exist only for styling. Use CSS for size, headings for structure. One `h1` per page is a useful convention (not a hard WCAG rule).
- **Missing skip link** — "Skip to main content" as the first focusable element (SC 2.4.1); also use `<main>` landmark.
- **Tables** — `<th>` with `scope` for data tables; never use tables for layout; complex tables need headers/id wiring.
- **Keyboard traps** — custom widgets that capture Tab. Tab must always move focus forward.
- **Missing landmarks** — `header/nav/main/aside/footer` let screen-reader users jump around.
- **Duplicate IDs** — breaks `for`/`aria-labelledby` references and is invalid HTML.
- **`role` misuse** — `role="button"` on a div is a downgrade from `<button>` (no keyboard behavior for free); invalid roles are worse than none.

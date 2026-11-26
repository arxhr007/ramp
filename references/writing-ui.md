# Writing UI accessibly — prevention-first reference

Read this before writing new components. Errors never written don't need fixing. The patterns here are the ones agents get wrong most often.

## The element ladder

When you need interactivity, pick the highest native element that fits. Only drop lower when the one above genuinely can't do it:

```
1. Native HTML element          <button>, <a>, <select>, <dialog>, <details>, <input>
2. Native element + CSS         styled <select>, styled <details> disclosure
3. ARIA-enhanced native         <button aria-expanded>, <input role="combobox">
4. Full APG composite widget    custom listbox, tabs, grid   ← last resort, see apg-patterns.md
```

Every step down the ladder, you re-implement keyboard behavior, focus management, and state announcements by hand. Most "design system needs" are step 2 problems solved at step 4 cost.

## Component recipes

### Buttons
```html
<button type="button">Save</button>
```
- Always explicit `type` inside forms (default is `submit`).
- Icon-only: `aria-label` + `aria-hidden` on the icon. Visible text is better when space allows.
- Toggle buttons: `aria-pressed="true|false"`. Switches: `role="switch" aria-checked`.
- Loading state: `aria-busy="true"` + don't remove the label; disable with `disabled` (and nothing else needed — disabled elements are exempt from contrast).

### Links vs buttons
Navigates somewhere (even in SPA routing) → `<a href>`. Triggers an action → `<button>`. The test: "does pressing this change the URL or the view?" — then it's a link. Users open links in new tabs; middle-click must work. Never `<a>` without `href`, never `<button>` for navigation.

### Forms
- One visible `<label>` per input, wired with `for`/`id`. In React use `useId()`; in Vue/Svelte generate unique ids per instance — copy-pasted hardcoded ids break when the component renders twice.
- Group related inputs with `<fieldset>` + `<legend>` (radio groups, address blocks).
- Errors: text message adjacent to the field, `aria-invalid="true"` on the input, `aria-describedby` pointing at the error id, and move focus to the first error on submit failure (or use an error summary at the top).
- `autocomplete` tokens for personal data — full list matters: `name`, `given-name`, `family-name`, `email`, `tel`, `street-address`, `postal-code`, `cc-number` (yes, browsers handle it safely), `one-time-code` for OTP inputs (enables SMS autofill!).
- Don't disable paste — it breaks password managers and aids users with motor/memory impairments.
- Don't use `maxlength` without visible character counting.

### Modals / dialogs
The highest-failure component in AI-generated code. The full contract:
1. Opens: focus moves inside (first focusable, or the dialog itself with `tabindex="-1"`)
2. `aria-modal="true"`, `role="dialog"`, accessible name via `aria-labelledby` pointing at the title
3. Focus is **trapped** — Tab at the last element wraps to the first; background is inert
4. `Escape` closes
5. Closes: focus **returns to the trigger**. This is the step everyone forgets.
6. Background content hidden from screen readers (the `inert` attribute is now the simple way)

`<dialog>` with `.showModal()` gives you 2–4 nearly free — prefer it over divs. Details: [apg-patterns.md](apg-patterns.md#dialog-modal).

### Navigation
```html
<nav aria-label="Main">  <!-- multiple navs need distinguishing labels -->
  <ul><li><a href="/" aria-current="page">Home</a></li>…
```
- `aria-current="page"` on the active link — not just a visual class.
- Breadcrumbs: `<nav aria-label="Breadcrumb">` with an ordered list.
- Skip link as the first focusable element: `<a href="#main" class="skip-link">Skip to main content</a>` — visible on focus, plus `<main id="main" tabindex="-1">`.

### Tables
- Data tables: `<th scope="col">` / `<th scope="row">`, `<caption>` for the table's name.
- Layout tables: don't. If a legacy one can't be removed, `role="presentation"` neutralizes it.
- Sortable columns: the sort control is a real `<button>` inside the `<th>`, with `aria-sort` on the column header.
- Never use a table because you want alignment — use CSS grid.

### Images, icons, SVG
- Decorative inline SVG: `<svg aria-hidden="true" focusable="false">` (focusable=false is for legacy IE/Edge bugs, harmless now).
- Meaningful standalone SVG: `role="img"` + `aria-label` or `<title>`.
- Icon fonts: `aria-hidden="true"`, always paired with text or the control's `aria-label`.
- Never put interactive handlers on `<img>`.

### Toasts / live regions
- Status messages that appear without focus moving: `role="status"` (polite) or `role="alert"` (assertive — errors only).
- The region should exist in the DOM *before* content is injected into it — create it at page load, update its text.
- Don't auto-dismiss critical errors; if toasts disappear, the same info must be reachable elsewhere.
- Loading spinners announced once, not repeatedly.

### Custom dropdowns / comboboxes / autocomplete
Before writing one: could `<select>` or `<input list="datalist">` work? If genuinely custom, this is a full APG composite widget — keyboard map, `aria-expanded`, `aria-activedescendant`, typeahead. Do not improvise: [apg-patterns.md](apg-patterns.md#combobox).

### Tabs
Composite widget with specific keyboard behavior (arrow keys move between tabs, not Tab). See [apg-patterns.md](apg-patterns.md#tabs). Common agent failure: Tab-key moving through every tab *and* panel content wrongly, or all panels mounted and visible to screen readers.

## CSS rules that ship accessibility

```css
/* Focus: never remove without replacing */
:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}

/* Motion: respect the OS setting */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}

/* Don't disable zoom — check the viewport meta */
<!-- <meta name="viewport" content="width=device-width, initial-scale=1">  — nothing else -->

/* Targets: 24×24 CSS px minimum (WCAG 2.2 SC 2.5.8) */
.icon-button { min-width: 24px; min-height: 24px; }  /* incl. padding, not just the icon */
```

- Don't use `display: none` or `visibility: hidden` for content screen readers should read; use the visually-hidden pattern when content must be SR-only:
```css
.visually-hidden {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap;
}
```
- Conversely: if it's hidden visually, it must be hidden from AT — don't leave offscreen focusable elements.
- `px` vs `rem` for text: use `rem` so browser font-size settings work; test 200% zoom (SC 1.4.4) and 400% reflow at 320px width (SC 1.4.10) — no horizontal scrolling, no clipped content.
- `text-transform: uppercase` in CSS is fine; writing actual uppercase text makes screen readers sometimes spell it out.

## Framework-specific traps

**React/Next.js**
- `useId()` for label wiring — never `Math.random()` at render time (breaks SSR hydration and re-renders).
- Next.js: `<html lang>` lives in the root layout; `next/font` doesn't affect it. Set `lang` dynamically if localized (`next-intl` etc.).
- Effects that move focus must run after paint and target a real, focusable element.
- React fragments don't take attributes — aria props on `<>…</>` silently vanish. Actually they cause type errors in TS, but in plain JSX they fail silently.

**Vue**
- `v-html` content bypasses any template-level a11y checking — audit the injected HTML too.
- `<label>` inside reusable components: expose an `id` prop or use a composable for unique ids.

**Svelte**
- Svelte's compiler warns on some a11y issues (`a11y-*` warnings) — never suppress them with comments; fix or escalate.

**Tailwind**
- `sr-only` = the visually-hidden pattern — use it for screen-reader-only text.
- `focus:outline-none` is in countless copy-paste snippets — strip it or pair with a visible `focus-visible:` replacement.
- Color pairs in Tailwind config still need real contrast verification — `text-gray-400` on white fails (3.5:1), `text-gray-500` passes at exactly 4.6:1 (borderline — verify with the script).

## Red flags in existing code — audit magnet list

Grep these; each hit is probably a finding:
```
onClick= on a <div> or <span>          → should be <button>
tabindex="[1-9]"                        → positive tabindex, always wrong
outline:none | outline: none | outline:0 → focus killer unless replaced
user-scalable=no | maximum-scale=1      → zoom disabled
placeholder= without an associated label → missing label
role="button" on non-button             → downgrade, use real button
aria-label on <div>/<span> static text  → does nothing
href="#" or href="javascript:"          → fake link, use button
autoplay (with sound)                   → SC 1.4.2 failure
<title> as only accessible name         → unreliable
```

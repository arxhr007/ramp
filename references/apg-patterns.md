# APG patterns — composite widgets done right

Condensed from the WAI-ARIA Authoring Practices Guide. Read the section matching the component you're building or fixing. These are the exact contracts; partial implementations are worse than none because they teach users wrong expectations.

General rules for all composite widgets:
- **Tab enters and leaves the widget.** Inside, arrow keys move between items. Users expect one Tab stop per composite widget (roving tabindex or `aria-activedescendant`), not ten.
- Roving tabindex: the active item has `tabindex="0"`, all others `tabindex="-1"`. Moving focus updates them.
- Every role has required states/properties — a `role` without its required ARIA attributes is invalid.

---

## Button
`<button>` — done. Space **and** Enter both activate. (Divs pretending to be buttons usually miss Space, miss keyup/keydown ordering, and don't prevent scrolling on Space.)

## Link
`<a href>` — Enter activates. Space does **not** (it scrolls). Disabled links don't exist — remove `href` or use a button.

## Dialog (modal)
```html
<div role="dialog" aria-modal="true" aria-labelledby="dialog-title">
  <h2 id="dialog-title">Delete file?</h2>
  …
</div>
```
Keyboard contract:
| Key | Behavior |
|-----|----------|
| Tab | Moves forward **within** the dialog; wraps from last to first |
| Shift+Tab | Backward within; wraps first→last |
| Escape | Closes |

Open/close contract: on open, focus lands inside (first focusable, or dialog itself with `tabindex="-1"` if it has no obvious first control); on close, **focus returns to the element that opened it**. Background inert — the `inert` attribute on the page root behind the modal is the modern way. `<dialog>` + `showModal()` gives trap + Escape + inertness natively; you still owe labeling and focus-return. Alertdialog (`role="alertdialog"`) for destructive confirmations — same contract.

## Tabs
```html
<div role="tablist" aria-label="Settings">
  <button role="tab" aria-selected="true" aria-controls="panel-1" id="tab-1">General</button>
  <button role="tab" aria-selected="false" aria-controls="panel-2" id="tab-2" tabindex="-1">Advanced</button>
</div>
<div role="tabpanel" id="panel-1" aria-labelledby="tab-1">…</div>
<div role="tabpanel" id="panel-2" aria-labelledby="tab-2" hidden>…</div>
```
| Key | Behavior |
|-----|----------|
| Tab | Into the active tab, then out to the panel — does NOT cycle all tabs |
| ← → | Move between tabs (vertical tablist: ↑ ↓, with `aria-orientation="vertical"`) |
| Home/End | First/last tab |
Activation: manual activation (arrow moves focus only, Enter/Space activates) is the recommended default for performance; automatic activation (selection follows focus) is acceptable when panels load instantly. Inactive panels must be `hidden` — not just visually, and never focusable.

## Combobox (autocomplete / editable select)
The pattern most often botched. Structure:
```html
<label for="state-combo">State</label>
<input id="state-combo" role="combobox" aria-expanded="false"
       aria-controls="state-listbox" aria-autocomplete="list"
       autocomplete="off">
<ul role="listbox" id="state-listbox" hidden>
  <li role="option" id="opt-1" aria-selected="false">Alabama</li>
  …
</ul>
```
| Key | Behavior |
|-----|----------|
| ↓ | Open if closed; move highlight to next option |
| ↑ | Previous option |
| Enter | Select highlighted option, close, keep focus in input |
| Escape | Close without selecting |
| Typing | Filter/update options per `aria-autocomplete` |
Use `aria-activedescendant="opt-1"` on the input to track the highlighted option — DOM focus stays in the input. Never move real focus into the listbox in an editable combobox. Results count changes ("5 results") should go to a `role="status"` live region.

## Listbox (non-editable select replacement)
`role="listbox"` with `tabindex="0"` on the container (or roving tabindex on options), `role="option"` children, `aria-selected` on selection. ↑↓ navigate, typeahead by first letter, Home/End jump. Multi-select: `aria-multiselectable="true"`, Space toggles.

## Menu button (dropdown actions)
Use ONLY for menus of *actions* (File/Edit style) — not navigation lists, not select replacements. Most web "menus" should actually be disclosure buttons or plain lists.
```html
<button aria-haspopup="menu" aria-expanded="false" aria-controls="actions-menu">Actions</button>
<ul role="menu" id="actions-menu" hidden>
  <li role="menuitem" tabindex="-1">Rename</li>
</ul>
```
| Key | Behavior |
|-----|----------|
| Enter/Space/↓ on button | Open, focus first item |
| ↑↓ in menu | Move between items |
| Escape | Close, focus returns to button |
| Tab | Closes the menu (menus are transient) |
Navigation menus (the site header kind): use `<nav>` with links and disclosure buttons for submenus — the menubar pattern is for desktop-app-style UIs and annoys users when misapplied to websites.

## Disclosure / accordion
```html
<button aria-expanded="false" aria-controls="section-1">Pricing details</button>
<div id="section-1" hidden>…</div>
```
That's the whole pattern — a button, `aria-expanded`, controlled region. No extra roles. `<details>`/`<summary>` gives it free (keyboard included); `<summary>` styling quirks are the only reason to hand-roll. Accordion = a stack of disclosures; each header is a button inside a heading (`<h3><button …>`) so screen-reader users can navigate by headings.

## Tooltip
- Trigger is focusable; tooltip content appears on hover **and focus**, dismisses with Escape, persists while hovered.
- `aria-describedby` (not `aria-label`) links trigger to tooltip — tooltips supplement, never replace, the accessible name.
- No interactive content inside tooltips (that's a popover/dialog job). `role="tooltip"` on the content.
- Never use tooltips for essential information — touch users can't hover.

## Switch
```html
<button role="switch" aria-checked="false">…</button>
```
Space/Enter toggle. Label stays constant — don't rename the button per state ("on"/"off" as visible inner text is fine, the name shouldn't flip).

## Alert / status
- `role="status"` — polite announcements (saved, copied, results count). Implicit `aria-live="polite"`.
- `role="alert"` — assertive, interrupts (errors, session expiring). Use sparingly.
- `role="progressbar"` or `aria-busy` for loading states.
- The live region must exist in the initial DOM; only its content updates.

## Radio group
`<fieldset>` + `<legend>` + native `<input type="radio" name="same-name">` — native radios give arrow-key group navigation for free. Custom radios: `role="radiogroup"` wrapper, roving tabindex, arrows move **and select** (selection follows focus — a difference from tabs!).

## Grid (interactive data grid)
`role="grid"` is for *interactive* spreadsheets-like widgets where cells contain focusable/edit controls — almost never what you want for a data table. Read-only data = plain `<table>`. If genuinely building a grid: arrows move cell-to-cell, Enter enters "edit mode", Escape exits. This is expert-level; push back on the requirement first.

## Carousel
- Don't. If you must: no auto-rotation (or a visible pause button — SC 2.2.2), slides as a list, previous/next real buttons, current slide announced via `aria-roledescription="carousel"` + slide numbering ("2 of 5"). Auto-playing carousels fail WCAG outright if they can't be paused.

## Focus management cheatsheet (the highest-value section)

| Situation | Correct focus behavior |
|-----------|------------------------|
| Modal opens | Focus moves inside; trapped; Escape closes; returns to trigger |
| Modal/dialog closes | Focus returns to the trigger element |
| Content deleted (the thing focus is on) | Focus moves to logical nearby element — never dropped to `<body>` |
| Route change (SPA) | Focus to the new page's `<h1>` (with `tabindex="-1"`) or skip-target; announce via document title change too |
| Form submit fails | First invalid field, or error summary |
| New content inserted above focus | Don't move focus; announce via live region if important |
| Menu/popover closes | Back to the invoking button |
Moving focus without user action is always suspicious — the cases above are the exceptions.

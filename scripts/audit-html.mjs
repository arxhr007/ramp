#!/usr/bin/env node
/**
 * audit-html.mjs — static accessibility analyzer for HTML/JSX/TSX/Vue/Svelte. Zero dependencies.
 *
 * Usage:
 *   node audit-html.mjs <file-or-dir> [...more]   human-readable report grouped by fix autonomy
 *   node audit-html.mjs src/ --json               machine-readable JSON for agent consumption
 *
 * Exit code: 1 if any error/warning findings, 0 if clean (or only info). CI-friendly.
 *
 * Scope honesty: static analysis of source markup — it detects a subset of issues. It does NOT
 * execute JS, compute styles, or see the rendered DOM. Use axe-scan.mjs for runtime analysis.
 * Absence of findings here is NOT evidence of accessibility.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const SCAN_EXTENSIONS = new Set(['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte']);
const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const INTERACTIVE_TAGS = new Set(['button', 'a', 'input', 'select', 'textarea', 'summary']);
const VALID_ROLES = new Set([
  'alert', 'alertdialog', 'application', 'article', 'banner', 'button', 'cell', 'checkbox',
  'columnheader', 'combobox', 'complementary', 'contentinfo', 'definition', 'dialog', 'directory',
  'document', 'feed', 'figure', 'form', 'grid', 'gridcell', 'group', 'heading', 'img', 'link',
  'list', 'listbox', 'listitem', 'log', 'main', 'marquee', 'math', 'menu', 'menubar', 'menuitem',
  'menuitemcheckbox', 'menuitemradio', 'navigation', 'none', 'note', 'option', 'presentation',
  'progressbar', 'radio', 'radiogroup', 'region', 'row', 'rowgroup', 'rowheader', 'scrollbar',
  'search', 'searchbox', 'separator', 'slider', 'spinbutton', 'status', 'switch', 'tab', 'table',
  'tablist', 'tabpanel', 'term', 'textbox', 'timer', 'toolbar', 'tooltip', 'tree', 'treegrid', 'treeitem',
]);

function parseAttrs(inner) {
  const attrs = {};
  let hasSpread = false;
  const re = /\{[^}]*\}|([\w:.@-]+)(\s*=\s*("([^"]*)"|'([^']*)'|([^\s>"']+)))?/g;
  let m;
  while ((m = re.exec(inner))) {
    if (m[0].startsWith('{')) { hasSpread = true; continue; }
    const name = m[1].toLowerCase();
    let value = true;
    if (m[2] !== undefined) value = m[4] !== undefined ? m[4] : m[5] !== undefined ? m[5] : m[6] !== undefined ? m[6] : '';
    attrs[name] = value;
  }
  return { attrs, hasSpread };
}

/**
 * Single-pass tolerant parser. Produces a tree where each node records its open-tag end
 * offset and close-tag start offset, so inner content can be sliced directly.
 * Never throws on malformed input — best effort by design.
 */
function parseTree(src) {
  const stripped = src
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<script\b[\s\S]*?<\/script>/gi, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<style\b[\s\S]*?<\/style>/gi, (m) => m.replace(/[^\n]/g, ' '));

  const root = { tag: '#root', attrs: {}, children: [], line: 0, parent: null, openEnd: 0, closeStart: src.length };
  const stack = [root];
  const tagRe = /<\/?[a-zA-Z][^<>]*?>/g;
  // incremental line tracking — tags are processed in document order, so counting
  // newlines only between consecutive matches keeps parsing O(n) instead of O(n²)
  let curIdx = 0;
  let curLine = 1;
  const advanceLine = (idx) => {
    for (let i = curIdx; i < idx && i < stripped.length; i++) if (stripped[i] === '\n') curLine++;
    curIdx = Math.max(curIdx, idx);
    return curLine;
  };
  let m;
  while ((m = tagRe.exec(stripped))) {
    const raw = m[0];
    if (/^<[!?]/.test(raw)) continue;
    const nameMatch = raw.match(/^<\/?\s*([\w:-]+)/);
    if (!nameMatch) continue;
    const tag = nameMatch[1].toLowerCase();
    const isClose = /^<\//.test(raw);

    if (isClose) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) {
          stack[i].closeStart = m.index;
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const selfClose = /\/\s*>$/.test(raw) || VOID_ELEMENTS.has(tag);
    const tagEnd = m.index + raw.length;
    const inner = raw.slice(raw.indexOf(tag) + tag.length, raw.length - (/\/\s*>$/.test(raw) ? 2 : 1));
    const { attrs, hasSpread } = parseAttrs(inner);
    const node = {
      tag, attrs, hasSpread, children: [], line: advanceLine(m.index),
      parent: stack[stack.length - 1], openEnd: tagEnd, closeStart: selfClose ? tagEnd : stripped.length,
    };
    node.parent.children.push(node);
    if (!selfClose) stack.push(node);
  }

  // finalize inner content
  const finalize = (node) => {
    for (const child of node.children) {
      if (child.closeStart > child.openEnd) {
        const innerSlice = stripped.slice(child.openEnd, child.closeStart);
        child.innerText = innerSlice
          .replace(/<[^>]*>/g, ' ')
          .replace(/\{[^}]*\}/g, ' ')
          .replace(/\s+/g, ' ');
        child.innerAlts = [...innerSlice.matchAll(/<img\b[^>]*?\balt\s*=\s*["']([^"']*)["']/gi)].map((mm) => mm[1]);
      } else {
        child.innerText = '';
        child.innerAlts = [];
      }
      finalize(child);
    }
  };
  finalize(root);
  return root;
}

function attr(node, ...names) {
  for (const n of names) {
    if (node.attrs[n] !== undefined) return node.attrs[n] === true ? '' : node.attrs[n];
  }
  return undefined;
}

function hasAttr(node, ...names) {
  return names.some((n) => node.attrs[n] !== undefined);
}

function allNodes(root) {
  const out = [];
  (function collect(node) {
    for (const child of node.children) { out.push(child); collect(child); }
  })(root);
  return out;
}

function closest(node, tag) {
  let p = node.parent;
  while (p) {
    if (p.tag === tag) return p;
    p = p.parent;
  }
  return null;
}

function isWrappedInLabel(node) {
  return !!closest(node, 'label');
}

/** Simplified accessible-name computation. */
function accessibleName(node) {
  const labelledby = attr(node, 'aria-labelledby');
  if (labelledby && labelledby.trim()) return { name: labelledby, source: 'aria-labelledby' };
  const ariaLabel = attr(node, 'aria-label');
  if (ariaLabel && ariaLabel.trim()) return { name: ariaLabel, source: 'aria-label' };
  if (node.innerText && node.innerText.trim()) return { name: node.innerText.trim(), source: 'content' };
  const altText = (node.innerAlts || []).find((a) => a.trim());
  if (altText) return { name: altText, source: 'img alt' };
  const title = attr(node, 'title');
  if (title && title.trim()) return { name: title, source: 'title-only' };
  return { name: '', source: 'none' };
}

export function auditSource(src, filename) {
  const root = parseTree(src);
  const nodes = allNodes(root);
  const findings = [];
  const isFragment = !nodes.some((n) => n.tag === 'html');

  const add = (rule, node, wcag, severity, tier, message, fix) => {
    findings.push({
      file: filename, line: node ? node.line : 1, rule, wcag, severity, tier,
      element: node ? `<${node.tag}>` : undefined, message, fix,
    });
  };

  // index ids and label associations
  const ids = new Map();
  const labelFors = new Set();
  for (const n of nodes) {
    const id = attr(n, 'id');
    if (id) {
      if (ids.has(id)) {
        add('duplicate-id', n, '4.1.1 parsing (robustness)', 'error', 'decision',
          `duplicate id "${id}" — ids referenced by label[for], aria-labelledby, aria-describedby must be unique`,
          'rename one instance and update every reference');
      }
      ids.set(id, n);
    }
    if (n.tag === 'label') {
      const f = attr(n, 'for', 'htmlfor');
      if (f) labelFors.add(f);
    }
  }

  for (const n of nodes) {
    const t = n.tag;

    // document language
    if (t === 'html' && !hasAttr(n, 'lang', 'xml:lang')) {
      add('html-missing-lang', n, '3.1.1 Language of Page (A)', 'error', 'autofix',
        '<html> has no lang attribute — screen readers cannot pick correct pronunciation rules',
        'add lang attribute, e.g. <html lang="en"> (wire to i18n if localized)');
    }

    // images
    if (t === 'img') {
      if (!hasAttr(n, 'alt') && !n.hasSpread) {
        add('img-missing-alt', n, '1.1.1 Non-text Content (A)', 'error', 'decision',
          '<img> without alt — screen reader will read the filename instead',
          'decorative → alt=""; meaningful → concise description; inside link/button → describe the action');
      }
      const altVal = attr(n, 'alt');
      if (altVal && (/\.(jpe?g|png|gif|webp|avif|svg)$/i.test(altVal.trim()) || /^img[_\s]?\d/i.test(altVal.trim()))) {
        add('img-alt-filename', n, '1.1.1 Non-text Content (A)', 'warning', 'decision',
          `alt text "${altVal.slice(0, 40)}" looks like a filename — not a useful description`,
          'describe what the image communicates, or alt="" if purely decorative');
      }
      if (altVal && /^(image|picture|photo|graphic)\s+of\b/i.test(altVal.trim())) {
        add('img-alt-redundant', n, '1.1.1 Non-text Content (A)', 'info', 'autofix',
          `alt starts with "image/picture of" — screen readers already announce "graphic"`,
          'drop the redundant prefix');
      }
    }

    // form fields
    if (['input', 'select', 'textarea'].includes(t)) {
      const type = (attr(n, 'type') || '').toLowerCase();
      const labelNeeded = !(t === 'input' && ['hidden', 'submit', 'button', 'reset'].includes(type));
      if (labelNeeded && !n.hasSpread) {
        const id = attr(n, 'id');
        const hasLabel =
          (id && labelFors.has(id)) ||
          hasAttr(n, 'aria-label', 'aria-labelledby') ||
          isWrappedInLabel(n);
        if (!hasLabel) {
          const hints = [];
          if (hasAttr(n, 'placeholder')) hints.push('a placeholder is NOT a label — it disappears on input and is announced unreliably');
          if (hasAttr(n, 'title')) hints.push('a title attribute is mouse-only, not a reliable name');
          add('input-missing-label', n, '1.3.1 / 3.3.2 Labels or Instructions (A)', 'error', 'decision',
            `<${t}> has no programmatically associated label` + (hints.length ? ` — ${hints.join('; ')}` : ''),
            'add <label for="id"> with visible text, wrap the input in a <label>, or aria-label for icon-only cases');
        }
      }
      if (t === 'input' && type === 'image' && !hasAttr(n, 'alt')) {
        add('input-image-no-alt', n, '1.1.1 Non-text Content (A)', 'error', 'decision',
          '<input type="image"> acts as a submit button and needs alt text describing the action',
          'add alt describing the action, e.g. alt="Search"');
      }
    }

    // links
    if (t === 'a') {
      if (!hasAttr(n, 'href') && !n.hasSpread) {
        add('link-no-href', n, '2.1.1 Keyboard (A)', 'warning', 'decision',
          '<a> without href is not focusable — if it triggers an action it should be a <button>',
          'navigates → add href; acts → convert to <button type="button">');
      } else {
        const href = (attr(n, 'href') || '').trim();
        if (href === '#' || href.toLowerCase().startsWith('javascript:')) {
          add('fake-link', n, '2.1.1 Keyboard (A)', 'warning', 'decision',
            `href="${href.slice(0, 20)}" — a link that doesn't navigate should be a <button>`,
            'convert to <button type="button"> (links navigate, buttons act)');
        }
      }
      if (!n.hasSpread) {
        const nameInfo = accessibleName(n);
        if (!nameInfo.name.trim()) {
          add('empty-link', n, '2.4.4 Link Purpose (A) / 4.1.2 (A)', 'error', 'decision',
            'link has no discernible text — screen reader users hear nothing or a raw URL',
            'add visible text, or aria-label describing the destination (icon-only links)');
        } else if (nameInfo.source === 'title-only') {
          add('link-title-only', n, '4.1.2 Name Role Value (A)', 'warning', 'decision',
            'link name comes only from a title attribute — unreliable across assistive tech',
            'use visible text or aria-label instead');
        }
      }
    }

    // buttons
    if (t === 'button') {
      if (!n.hasSpread) {
        const nameInfo = accessibleName(n);
        if (!nameInfo.name.trim()) {
          add('empty-button', n, '4.1.2 Name, Role, Value (A)', 'error', 'decision',
            'button has no discernible text — screen reader users hear only "button"',
            'add visible text or aria-label describing the action; hide icons with aria-hidden="true"');
        } else if (nameInfo.source === 'title-only') {
          add('button-title-only', n, '4.1.2 Name Role Value (A)', 'warning', 'decision',
            'button name comes only from a title attribute — unreliable across assistive tech',
            'use visible text or aria-label instead');
        }
      }
      if (!hasAttr(n, 'type') && closest(n, 'form')) {
        add('button-missing-type', n, 'robustness (accidental submit)', 'warning', 'autofix',
          '<button> inside a form without type defaults to submit — causes accidental form submissions',
          'add type="button" (or type="submit" if intended)');
      }
    }

    // divsoup click handlers
    if (!INTERACTIVE_TAGS.has(t) && hasAttr(n, 'onclick', '@click', 'v-on:click', 'on:click')) {
      const role = attr(n, 'role');
      if (!(role === 'button' && hasAttr(n, 'tabindex'))) {
        add('divsoup-click', n, '2.1.1 Keyboard (A) / 4.1.2 (A)', 'error', 'decision',
          `<${t}> has a click handler but no keyboard operability — keyboard/screen-reader users cannot activate it`,
          'convert to <button type="button">; last resort: role="button" tabindex="0" + keydown for Enter AND Space');
      } else {
        add('role-button-reinvention', n, '4.1.2 Name Role Value (A)', 'warning', 'decision',
          `<${t}> reinvents a button with role+tabindex — easy to get wrong (Space, keyup/keydown order, disabled state)`,
          'use a real <button type="button"> and delete the reimplementation');
      }
    }

    // positive tabindex
    const ti = attr(n, 'tabindex');
    if (ti !== undefined && ti !== '' && !isNaN(parseInt(ti, 10)) && parseInt(ti, 10) > 0) {
      add('positive-tabindex', n, '2.4.3 Focus Order (A)', 'error', 'autofix',
        `tabindex="${ti}" — positive tabindex breaks natural focus order, always wrong`,
        'remove tabindex (rely on DOM order), use "0" for natural inclusion or "-1" for script-only focus');
    }

    // aria-label on static elements
    if (['div', 'span', 'p'].includes(t) && hasAttr(n, 'aria-label', 'aria-labelledby') && !hasAttr(n, 'role') && !hasAttr(n, 'tabindex')) {
      add('aria-on-static', n, '4.1.2 Name Role Value (A)', 'warning', 'decision',
        `aria-label on a non-interactive <${t}> is ignored by most screen readers`,
        'intended as a widget → give it the correct role; static text → the label does nothing, restructure');
    }

    // invalid roles
    const roleVal = attr(n, 'role');
    if (roleVal && roleVal.trim() && !VALID_ROLES.has(roleVal.trim().toLowerCase())) {
      add('invalid-role', n, '4.1.2 Name Role Value (A)', 'error', 'decision',
        `role="${roleVal.trim()}" is not a valid ARIA role — assistive tech will ignore or mishandle it`,
        'check spelling against the ARIA role list; when no role fits, remove it — no role beats a wrong one');
    }

    // iframe title
    if (t === 'iframe' && !hasAttr(n, 'title') && !n.hasSpread) {
      add('iframe-missing-title', n, '4.1.2 / 2.4.1 (A)', 'error', 'decision',
        '<iframe> without title — screen reader users cannot tell what the frame contains',
        'add title describing the frame, e.g. title="Payment form"');
    }

    // autoplay media
    if (['video', 'audio'].includes(t) && hasAttr(n, 'autoplay')) {
      const muted = hasAttr(n, 'muted');
      add('autoplay-media', n, muted ? '2.2.2 Pause, Stop, Hide (A)' : '1.4.2 Audio Control (A)', muted ? 'warning' : 'error', 'decision',
        `<${t}> autoplays${muted ? ' — muted, so no audio violation, but motion still needs a pause control' : ' — audio without user consent fails WCAG outright'}`,
        muted ? 'provide a visible pause control' : 'remove autoplay, or mute AND provide pause/stop controls');
    }

    // viewport zoom blocking
    if (t === 'meta' && (attr(n, 'name') || '').toLowerCase() === 'viewport') {
      const content = (attr(n, 'content') || '').toLowerCase();
      if (/user-scalable\s*=\s*(no|0)/.test(content)) {
        add('viewport-no-zoom', n, '1.4.4 Resize Text (AA)', 'error', 'autofix',
          'viewport disables zoom — low-vision users cannot magnify the page',
          'remove user-scalable=no from the content attribute');
      }
      const maxScale = content.match(/maximum-scale\s*=\s*([\d.]+)/);
      if (maxScale && parseFloat(maxScale[1]) < 2) {
        add('viewport-max-scale', n, '1.4.4 Resize Text (AA)', 'error', 'autofix',
          `maximum-scale=${maxScale[1]} caps zoom below the 200% requirement`,
          'remove maximum-scale or raise it to at least 2');
      }
    }

    // autofocus
    if (hasAttr(n, 'autofocus')) {
      add('autofocus', n, '2.4.3 Focus Order (A) / 3.2.1 On Focus (A)', 'warning', 'decision',
        'autofocus yanks focus on load — disorienting for screen-reader and keyboard users. Exception: inside a modal dialog, moving focus into the dialog on open is correct practice',
        'if page-load content: remove autofocus and move focus only in response to user action; if inside a modal, this is fine — dismiss the finding');
    }

    // marquee/blink
    if (['marquee', 'blink'].includes(t)) {
      add('moving-content-element', n, '2.2.2 Pause, Stop, Hide (A)', 'error', 'autofix',
        `<${t}> moving content cannot be paused — vestibular/attention hazard`,
        `remove the <${t}> element entirely`);
    }

    // inline outline removal
    const style = typeof attr(n, 'style') === 'string' ? attr(n, 'style') : '';
    if (/outline\s*:\s*(none|0)\b/.test(style) && INTERACTIVE_TAGS.has(t)) {
      add('inline-outline-none', n, '2.4.7 Focus Visible (AA)', 'warning', 'decision',
        'inline style removes the focus outline on an interactive element',
        'remove the reset, or replace with a stronger :focus-visible style');
    }
  }

  // document-level checks — skipped for fragments/components
  if (!isFragment) {
    if (!nodes.some((n) => n.tag === 'main' || attr(n, 'role') === 'main')) {
      add('missing-main-landmark', null, '1.3.1 / 2.4.1 Bypass Blocks (A)', 'warning', 'decision',
        'no <main> landmark found — screen-reader users cannot jump straight to content',
        'wrap primary content in <main> (one per page)');
    }
    const headings = nodes.filter((n) => /^h[1-6]$/.test(n.tag)).sort((a, b) => a.line - b.line);
    let prev = 0;
    for (const h of headings) {
      const level = parseInt(h.tag[1], 10);
      if (prev && level > prev + 1) {
        add('heading-level-skip', h, '1.3.1 Info and Relationships (A)', 'warning', 'decision',
          `heading jumps from h${prev} to h${level} — breaks the outline screen-reader users navigate by`,
          `use h${prev + 1} and control size with CSS, or restructure the outline`);
      }
      prev = Math.max(prev, level);
    }
  }

  // tables are component-local — checked for fragments and documents alike
  for (const n of nodes) {
    if (n.tag === 'table') {
      const descendants = allNodes(n);
      const hasTh = descendants.some((c) => c.tag === 'th');
      const hasTd = descendants.some((c) => c.tag === 'td');
      if (hasTd && !hasTh) {
        add('table-no-headers', n, '1.3.1 Info and Relationships (A)', 'error', 'decision',
          'data table has no <th> header cells — screen readers cannot announce row/column context',
          'mark headers as <th scope="col"> / <th scope="row">; if a layout table, use CSS layout instead');
      }
    }
  }

  return { findings, isFragment };
}

// ---------- file collection + reporting ----------

function collectFiles(paths) {
  const files = [];
  const walkDir = (dir) => {
    for (const entry of readdirSync(dir)) {
      if (entry.startsWith('.') || entry === 'node_modules' || entry === 'dist' || entry === 'build') continue;
      const full = join(dir, entry);
      try {
        const st = statSync(full);
        if (st.isDirectory()) walkDir(full);
        else if (SCAN_EXTENSIONS.has(extname(entry).toLowerCase())) files.push(full);
      } catch { /* unreadable entries are skipped */ }
    }
  };
  for (const p of paths) {
    const st = statSync(p, { throwIfNoEntry: false });
    if (!st) { console.error(`not found: ${p}`); continue; }
    if (st.isDirectory()) walkDir(p);
    else files.push(p);
  }
  return files;
}

const TIER_ORDER = { autofix: 0, decision: 1, human: 2 };
const TIER_LABEL = {
  autofix: 'SAFE TO FIX NOW — mechanical, no judgment needed',
  decision: 'NEEDS A DECISION — judgment or restructuring required',
  human: 'HUMAN MUST VERIFY — automation cannot confirm',
};
const SEV_ORDER = { error: 0, warning: 1, info: 2 };

export function formatReport(allFindings, jsonOut) {
  allFindings.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);
  const byTier = {};
  const bySeverity = {};
  for (const f of allFindings) {
    byTier[f.tier] = (byTier[f.tier] || 0) + 1;
    bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1;
  }
  if (jsonOut) {
    return JSON.stringify({
      summary: {
        findings: allFindings.length, by_tier: byTier, by_severity: bySeverity,
        note: 'static analysis only — detects a subset of issues; absence of findings is NOT evidence of accessibility. Run axe-scan.mjs for runtime checks.',
      },
      findings: allFindings,
    }, null, 2);
  }
  if (!allFindings.length) {
    return 'No detectable findings — meaning "no statically detectable failures", not "accessible".\nRun runtime checks (axe-scan.mjs) and the manual pass (references/manual-testing.md).';
  }
  const lines = [];
  let currentTier = null;
  for (const f of allFindings) {
    if (f.tier !== currentTier) {
      currentTier = f.tier;
      lines.push(`\n## ${TIER_LABEL[currentTier]} (${byTier[currentTier]})`, '');
    }
    lines.push(
      `  ${f.severity.toUpperCase().padEnd(7)} ${f.file}:${f.line}  ${f.rule}`,
      `           ${f.element || '(document)'} — ${f.message}`,
      `           WCAG ${f.wcag}`,
      `           fix: ${f.fix}`,
    );
  }
  lines.push(
    '',
    `${allFindings.length} findings — ${bySeverity.error || 0} errors, ${bySeverity.warning || 0} warnings, ${bySeverity.info || 0} info`,
    'Triage order: batch the autofix tier first, propose the decision tier, hand off human verification.',
  );
  return lines.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  const jsonOut = args.includes('--json');
  const paths = args.filter((a) => !a.startsWith('--'));
  if (!paths.length) {
    console.error('usage: node audit-html.mjs <file-or-dir> [...] [--json]');
    process.exit(2);
  }
  const files = collectFiles(paths);
  if (!files.length) {
    console.error('no matching files found (.html .htm .jsx .tsx .vue .svelte)');
    process.exit(2);
  }
  const allFindings = [];
  for (const file of files) {
    try {
      const src = readFileSync(file, 'utf8');
      const { findings } = auditSource(src, file);
      allFindings.push(...findings);
    } catch (err) {
      console.error(`error reading ${file}: ${err.message}`);
    }
  }
  console.log(formatReport(allFindings, jsonOut));
  const failing = allFindings.filter((f) => f.severity === 'error' || f.severity === 'warning');
  process.exit(failing.length ? 1 : 0);
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop());
if (isMain) main();

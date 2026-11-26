#!/usr/bin/env node
/**
 * contrast.mjs — WCAG contrast ratio calculator. Zero dependencies.
 *
 * Usage:
 *   node contrast.mjs "#1a73e8" "#ffffff"     ratio + verdicts for one pair
 *   node contrast.mjs --scan <file.css> [...] test color/background pairs in CSS
 *   node contrast.mjs --scan file.css --json machine-readable output
 *
 * Exit code: 0 if all checked pairs pass AA normal text, 1 otherwise.
 */

import { readFileSync } from 'node:fs';

const NAMED = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000',
  blue: '#0000ff', yellow: '#ffff00', gray: '#808080', grey: '#808080',
  silver: '#c0c0c0', maroon: '#800000', purple: '#800080', fuchsia: '#ff00ff',
  lime: '#00ff00', olive: '#808000', navy: '#000080', teal: '#008080',
  aqua: '#00ffff', orange: '#ffa500', pink: '#ffc0cb', brown: '#a52a2a',
  transparent: null,
};

export function parseColor(input) {
  if (!input) return null;
  let c = String(input).trim().toLowerCase();
  if (NAMED[c] !== undefined) c = NAMED[c];
  if (c === null || c === undefined) return null;

  // hex: #rgb #rgba #rrggbb #rrggbbaa
  const hex = c.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join('');
    if (h.length === 6) h += 'ff';
    if (h.length !== 8) return null;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: parseInt(h.slice(6, 8), 16) / 255,
    };
  }

  // rgb()/rgba() — including space-slash modern syntax
  const rgb = c.match(/^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (rgb) {
    const ch = (v) => v.endsWith('%') ? (parseFloat(v) / 100) * 255 : parseFloat(v);
    const alpha = rgb[4] === undefined ? 1 : rgb[4].endsWith('%') ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
    return { r: ch(rgb[1]), g: ch(rgb[2]), b: ch(rgb[3]), a: alpha };
  }

  // hsl()/hsla()
  const hsl = c.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (hsl) {
    const h = parseFloat(hsl[1]) / 360, s = parseFloat(hsl[2]) / 100, l = parseFloat(hsl[3]) / 100;
    const alpha = hsl[4] === undefined ? 1 : parseFloat(hsl[4]);
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const conv = (t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return { r: conv(h + 1 / 3) * 255, g: conv(h) * 255, b: conv(h - 1 / 3) * 255, a: alpha };
  }
  return null;
}

/** Composite a foreground color with alpha over a background. */
export function composite(fg, bg) {
  if (fg.a >= 1) return { ...fg, a: 1 };
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  };
}

function channelLum(v) {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance (0 black – 1 white). */
export function luminance(color) {
  return 0.2126 * channelLum(color.r) + 0.7152 * channelLum(color.g) + 0.0722 * channelLum(color.b);
}

/** WCAG contrast ratio (1–21). */
export function ratio(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

export function verdict(r) {
  return {
    ratio: Math.round(r * 100) / 100,
    aa_normal: r >= 4.5,
    aa_large: r >= 3,       // >= 24px, or >= 18.66px bold
    aa_nontext: r >= 3,     // UI components, icons, focus indicators
    aaa_normal: r >= 7,
    aaa_large: r >= 4.5,
  };
}

function verdictLabel(v) {
  if (!v.aa_large) return 'FAIL all text';
  if (!v.aa_normal) return 'passes AA large text only — FAILS normal text';
  if (!v.aaa_normal) return 'passes AA (not AAA)';
  return 'passes AA + AAA';
}

function colorPairReport(fg, bg, alphaWarning, fgLabel, bgLabel) {
  const r = ratio(fg, bg);
  const v = verdict(r);
  return { foreground: fgLabel ?? fg, background: bgLabel ?? bg, ...v, warning: alphaWarning || undefined };
}

function extractPairsFromCss(css) {
  // Strip comments, then walk rule blocks; pair color/background(-color) within each block.
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const pairs = [];
  const blockRe = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = blockRe.exec(clean))) {
    const selector = m[1].trim();
    const body = m[2];
    const colors = [];
    const backgrounds = [];
    const propRe = /(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g;
    let p;
    while ((p = propRe.exec(body))) {
      const prop = p[1].toLowerCase();
      const val = p[2].trim();
      if (prop === 'color') {
        const parsed = parseColor(val);
        if (parsed) colors.push({ raw: val, parsed });
      }
      if (prop === 'background' || prop === 'background-color') {
        // shorthand can contain a color anywhere in the value
        const tokens = val.split(/\s+/);
        for (const t of tokens.concat(val.includes('rgb') || val.includes('hsl') ? [val] : [])) {
          const parsed = parseColor(t);
          if (parsed) { backgrounds.push({ raw: t, parsed }); break; }
        }
      }
    }
    for (const fg of colors) {
      for (const bg of backgrounds) {
        pairs.push({ selector, fg, bg });
      }
    }
  }
  return pairs;
}

function main() {
  const args = process.argv.slice(2);
  const jsonOut = args.includes('--json');
  const scanIdx = args.indexOf('--scan');

  if (scanIdx !== -1) {
    const files = args.slice(scanIdx + 1).filter((a) => !a.startsWith('--'));
    if (!files.length) {
      console.error('usage: node contrast.mjs --scan <file.css> [...]');
      process.exit(2);
    }
    const results = [];
    for (const file of files) {
      let css;
      try {
        css = readFileSync(file, 'utf8');
      } catch {
        console.error(`cannot read ${file}`);
        process.exit(2);
      }
      for (const pair of extractPairsFromCss(css)) {
        let fg = pair.fg.parsed;
        let alphaWarning;
        if (fg.a < 1) {
          alphaWarning = 'foreground has alpha — evaluated composited over its background';
          fg = composite(fg, pair.bg.parsed);
        }
        results.push({
          file,
          selector: pair.selector,
          ...colorPairReport(fg, pair.bg.parsed, alphaWarning, pair.fg.raw, pair.bg.raw),
          foreground_raw: pair.fg.raw,
        });
      }
    }
    const failures = results.filter((r) => !r.aa_normal);
    if (jsonOut) {
      console.log(JSON.stringify({ pairs_tested: results.length, failures: failures.length, results }, null, 2));
    } else {
      if (!results.length) {
        console.log('No color/background pairs found in the same CSS rule blocks.');
        console.log('Note: this scans pairs declared together; cross-rule inheritance needs runtime analysis (axe-scan.mjs).');
      }
      for (const r of results) {
        const mark = r.aa_normal ? 'PASS' : 'FAIL';
        console.log(`${mark}  ${r.ratio}:1  ${r.selector}  (${r.foreground_raw} on ${r.background})  — ${verdictLabel(r)}`);
      }
      console.log(`\n${results.length} pairs tested, ${failures.length} failing AA normal text`);
    }
    process.exit(failures.length ? 1 : 0);
  }

  // single pair mode
  const positional = args.filter((a) => !a.startsWith('--'));
  if (positional.length !== 2) {
    console.error('usage: node contrast.mjs "#foreground" "#background"');
    console.error('       node contrast.mjs --scan file.css [--json]');
    process.exit(2);
  }
  let fg = parseColor(positional[0]);
  const bg = parseColor(positional[1]);
  if (!fg || !bg) {
    console.error(`unparseable color — use hex (#fff/#ffffff), rgb(), hsl(), or a basic color name`);
    process.exit(2);
  }
  let alphaWarning;
  if (fg.a < 1) {
    alphaWarning = 'foreground has alpha — evaluated composited over the background';
    fg = composite(fg, bg);
  }
  const report = colorPairReport(fg, bg, alphaWarning, positional[0], positional[1]);
  if (jsonOut) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`contrast ratio: ${report.ratio}:1 — ${verdictLabel(report)}`);
    console.log(`  AA normal text (4.5:1):  ${report.aa_normal ? 'PASS' : 'FAIL'}`);
    console.log(`  AA large text (3:1):     ${report.aa_large ? 'PASS' : 'FAIL'}`);
    console.log(`  AA non-text/UI (3:1):    ${report.aa_nontext ? 'PASS' : 'FAIL'}`);
    console.log(`  AAA normal text (7:1):   ${report.aaa_normal ? 'PASS' : 'FAIL'}`);
    if (report.warning) console.log(`  note: ${report.warning}`);
  }
  process.exit(report.aa_normal ? 0 : 1);
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop());
if (isMain) main();

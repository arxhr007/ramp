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

// All 148 CSS named colors (minus transparent, handled specially)
const NAMED = Object.fromEntries(
  'aliceblue:f0f8ff,antiquewhite:faebd7,aqua:00ffff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,black:000000,blanchedalmond:ffebcd,blue:0000ff,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,chartreuse:7fff00,chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:00ffff,darkblue:00008b,darkcyan:008b8b,darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkgrey:a9a9a9,darkkhaki:bdb76b,darkmagenta:8b008b,darkolivegreen:556b2f,darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksalmon:e9967a,darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,darkslategrey:2f4f4f,darkturquoise:00ced1,darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dimgrey:696969,dodgerblue:1e90ff,firebrick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:ff00ff,gainsboro:dcdcdc,ghostwhite:f8f8ff,gold:ffd700,goldenrod:daa520,gray:808080,green:008000,greenyellow:adff2f,grey:808080,honeydew:f0fff0,hotpink:ff69b4,indianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,lemonchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgoldenrodyellow:fafad2,lightgray:d3d3d3,lightgreen:90ee90,lightgrey:d3d3d3,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:87cefa,lightslategray:778899,lightslategrey:778899,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:00ff00,limegreen:32cd32,linen:faf0e6,magenta:ff00ff,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba55d3,mediumpurple:9370db,mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise:48d1cc,mediumvioletred:c71585,midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhite:ffdead,navy:000080,oldlace:fdf5e6,olive:808000,olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d6,palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,palevioletred:db7093,papayawhip:ffefd5,peachpuff:ffdab9,peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,rebeccapurple:663399,red:ff0000,rosybrown:bc8f8f,royalblue:4169e1,saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,seagreen:2e8b57,seashell:fff5ee,sienna:a0522d,silver:c0c0c0,skyblue:87ceeb,slateblue:6a5acd,slategray:708090,slategrey:708090,snow:fffafa,springgreen:00ff7f,steelblue:4682b4,tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,violet:ee82ee,wheat:f5deb3,white:ffffff,whitesmoke:f5f5f5,yellow:ffff00,yellowgreen:9acd32'
    .split(',')
    .map((e) => { const [k, v] = e.split(':'); return [k, '#' + v]; })
);
NAMED.transparent = null;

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
  const skipped = [];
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
        else skipped.push({ selector, prop, raw: val });
      }
      if (prop === 'background' || prop === 'background-color') {
        // shorthand can contain a color anywhere in the value
        let found = false;
        const tokens = val.split(/\s+/);
        for (const t of tokens.concat(val.includes('rgb') || val.includes('hsl') ? [val] : [])) {
          const parsed = parseColor(t);
          if (parsed) { backgrounds.push({ raw: t, parsed }); found = true; break; }
        }
        if (!found) skipped.push({ selector, prop, raw: val });
      }
    }
    for (const fg of colors) {
      for (const bg of backgrounds) {
        pairs.push({ selector, fg, bg });
      }
    }
  }
  return { pairs, skipped };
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
    const allSkipped = [];
    for (const file of files) {
      let css;
      try {
        css = readFileSync(file, 'utf8');
      } catch {
        console.error(`cannot read ${file}`);
        process.exit(2);
      }
      const { pairs, skipped } = extractPairsFromCss(css);
      for (const s of skipped) allSkipped.push({ file, ...s });
      for (const pair of pairs) {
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
      console.log(JSON.stringify({ pairs_tested: results.length, failures: failures.length, results, skipped: allSkipped }, null, 2));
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
      if (allSkipped.length) {
        console.log(`\n${allSkipped.length} declaration(s) NOT tested — unparsable colors (often CSS variables or gradients):`);
        for (const s of allSkipped) console.log(`  ${s.selector} — ${s.prop}: ${s.raw}`);
        console.log('These were neither passed nor failed; verify them manually or with axe-scan.mjs.');
      }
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

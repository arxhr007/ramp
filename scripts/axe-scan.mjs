#!/usr/bin/env node
/**
 * axe-scan.mjs — runtime accessibility scan of a live page using axe-core in a real browser.
 *
 * Usage:
 *   node axe-scan.mjs <url> [--json] [--timeout=15000]
 *
 * Requirements (either):
 *   - playwright installed in the current project (npm i -D playwright) + `npx playwright install chromium`
 *   - or globally: npm i -g playwright
 * Network access is needed once to inject axe-core from CDN, unless axe-core is installed locally.
 *
 * Why runtime matters: the static analyzer (audit-html.mjs) sees source markup. This sees the
 * rendered DOM — hydrated components, computed styles, real contrast, focus behavior.
 *
 * Exit code: 1 if violations found, 0 if clean, 2 if setup incomplete.
 */

const url = process.argv.slice(2).find((a) => !a.startsWith('--'));
const jsonOut = process.argv.includes('--json');

if (!url) {
  console.error('usage: node axe-scan.mjs <url> [--json]');
  process.exit(2);
}

async function loadPlaywright() {
  // Resolve from the user's project (cwd) rather than this script's location —
  // the skill lives in a central skills dir, playwright lives in the user's project.
  const { createRequire } = await import('node:module');
  const bases = [process.cwd() + '/'];
  try {
    const { execSync } = await import('node:child_process');
    bases.push(execSync('npm root -g', { encoding: 'utf8' }).trim() + '/');
  } catch { /* global root unavailable */ }
  for (const base of bases) {
    for (const pkg of ['playwright', 'playwright-core']) {
      try {
        return createRequire(base)(pkg);
      } catch { /* try next */ }
    }
  }
  return null;
}

async function loadAxeSource(page) {
  // prefer local axe-core if installed
  try {
    const { createRequire } = await import('node:module');
    const require = createRequire(process.cwd() + '/');
    const axePath = require.resolve('axe-core/axe.min.js');
    const { readFileSync } = await import('node:fs');
    return readFileSync(axePath, 'utf8');
  } catch { /* fall through to CDN */ }
  const res = await fetch('https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js');
  if (!res.ok) throw new Error(`failed to fetch axe-core from CDN (HTTP ${res.status}) — install axe-core locally instead: npm i -D axe-core`);
  return res.text();
}

async function main() {
  const pw = await loadPlaywright();
  if (!pw) {
    console.error('playwright not found. Setup:');
    console.error('  npm i -D playwright && npx playwright install chromium');
    console.error('Then re-run. (One-time setup; scan itself takes seconds.)');
    process.exit(2);
  }

  const chromium = pw.chromium || pw.default?.chromium;
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (err) {
    console.error(`browser launch failed: ${err.message}`);
    console.error('run: npx playwright install chromium');
    process.exit(2);
  }

  try {
    const page = await browser.newPage();
    const timeoutArg = process.argv.find((a) => a.startsWith('--timeout='));
    const timeout = timeoutArg ? parseInt(timeoutArg.split('=')[1], 10) : 15000;
    await page.goto(url, { waitUntil: 'networkidle', timeout }).catch(async () => {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
    });
    const axeSource = await loadAxeSource(page);
    await page.evaluate(axeSource);
    const results = await page.evaluate(async () => {
      const res = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      });
      return {
        url: res.url,
        violations: res.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          wcag: v.tags.filter((t) => t.startsWith('wcag')),
          description: v.description,
          help: v.help,
          helpUrl: v.helpUrl,
          nodes: v.nodes.slice(0, 10).map((n) => ({
            target: n.target.join(' '),
            html: n.html.slice(0, 200),
            failureSummary: n.failureSummary,
          })),
          more: Math.max(0, v.nodes.length - 10),
        })),
        incomplete_count: res.incomplete.length,
        passes_count: res.passes.length,
      };
    });

    const impactOrder = { critical: 0, serious: 1, moderate: 2, minor: 3 };
    results.violations.sort((a, b) => (impactOrder[a.impact] ?? 4) - (impactOrder[b.impact] ?? 4));

    if (jsonOut) {
      console.log(JSON.stringify({
        summary: {
          url: results.url,
          violation_types: results.violations.length,
          total_nodes: results.violations.reduce((acc, v) => acc + v.nodes.length + v.more, 0),
          incomplete_checks: results.incomplete_count,
          passing_checks: results.passes_count,
          note: 'axe-core runtime scan of the rendered DOM. Automated checks cover roughly 30% of WCAG — absence of violations is NOT evidence of accessibility.',
        },
        violations: results.violations,
      }, null, 2));
    } else {
      if (!results.violations.length) {
        console.log(`No violations detected on ${results.url} (${results.passes_count} checks passed).`);
        console.log('This means "no automatically detectable failures" — NOT "accessible". Manual verification still required.');
      } else {
        for (const v of results.violations) {
          console.log(`\n[${(v.impact || 'unknown').toUpperCase()}] ${v.id} — ${v.help}`);
          console.log(`  ${v.description}`);
          console.log(`  WCAG: ${v.wcag.join(', ')}  |  ${v.helpUrl}`);
          for (const n of v.nodes) {
            console.log(`    → ${n.target}`);
            console.log(`      ${n.failureSummary?.replace(/\n/g, ' ').slice(0, 160)}`);
          }
          if (v.more) console.log(`    … and ${v.more} more instances`);
        }
        console.log(`\n${results.violations.length} violation types found. Fix critical+serious first — they are the lawsuit-scan surface.`);
      }
    }
    process.exit(results.violations.length ? 1 : 0);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(`scan failed: ${err.message}`);
  process.exit(2);
});

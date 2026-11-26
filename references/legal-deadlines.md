# Legal landscape — the business case for accessibility

Use this when the user asks *why* accessibility matters commercially, when prioritizing fixes, or when writing justifications for stakeholders. Not legal advice — flag that counsel should verify obligations for the user's specific situation. Facts below current as of late 2026; regulations evolve, so verify dates before quoting them externally.

## The short version for stakeholders

- Web accessibility is **legally required** for most commercial and public websites in the US and EU, not a nice-to-have.
- Digital accessibility lawsuits in the US number in the **thousands per year** (roughly 4,000+ federal filings annually in recent years per UsableNet tracking, plus state filings and far more demand letters that never reach court). Most settle — typical cost is five to six figures once legal fees are counted.
- Plaintiffs' firms use automated scanners to find targets. **The Six are exactly what they scan for** — the same machine-detectable failures this skill catches.

## European Union — European Accessibility Act (EAA)

- Directive (EU) 2019/882, **in force since June 28, 2025**. Already applicable — this is not upcoming.
- Covers products and services including: **e-commerce, banking, e-books and their readers, ticketing/check-in, transport services, consumer banking, ATMs, computers/phones, and audiovisual media access**.
- Applies to companies **selling into the EU regardless of where the company is based** — like GDPR, it follows the market, not the HQ.
- Microenterprises (fewer than 10 employees, turnover ≤ €2M) are exempt for *services* — but not for products they manufacture/import.
- Enforcement and fines are set per member state — penalties vary widely (tens of thousands to several hundred thousand euros depending on country and severity), and market-surveillance authorities can order products/services withdrawn.
- The technical presumption of conformity: meeting **EN 301 549** (which references WCAG 2.1 AA, moving toward 2.2) — in practice, **target WCAG 2.2 AA**.

## United States

**ADA Title III (private businesses):**
- Courts and the DOJ have consistently treated websites of businesses open to the public as covered "places of public accommodation."
- No explicit technical standard in the statute — but DOJ positions and settlements consistently reference **WCAG 2.x AA** as the benchmark.
- Serial litigation is an industry: a small number of firms file most cases, using scanner output. Retail/e-commerce, food service, and hospitality are the most-targeted sectors. New York, Florida, and California dominate filings; California adds state-law damages exposure (Unruh Act).

**ADA Title II (state & local government) — final rule April 2024:**
- Requires **WCAG 2.1 Level AA** for state/local government web content and mobile apps.
- Compliance deadlines: **April 24, 2026** for public entities serving populations of 50,000+ — **already in force** — and **April 26, 2027** for smaller entities and special district governments.
- If the user builds software for municipalities, schools, transit, or public universities: the large-entity deadline has passed; non-compliant vendors are now procurement liabilities.

**Section 508 (federal):**
- US federal agencies and **vendors selling software/web to them** must conform to the Revised 508 standards, which incorporate WCAG 2.0 AA (target 2.x AA in practice).
- Procurement gate: non-conforming products can be excluded from federal contracts. VPAT/ACR documentation is how conformance is represented in procurement.

## Canada

- **AODA (Ontario)**: organizations with 50+ employees must meet WCAG 2.0 AA for web content. Enforcement ramping.
- **Accessible Canada Act**: federally regulated entities (banks, telecoms, transport) — accessibility plans and progress reports required.

## Elsewhere (quick reference)

- **UK**: Public Sector Bodies Accessibility Regulations 2018 (WCAG 2.x AA for public sector); Equality Act 2010 covers private services broadly.
- **Australia**: DDA + AHRC guidance treats WCAG 2.x AA as the benchmark.
- **Japan, Israel, India, South Korea, Brazil**: all have web accessibility statutes referencing WCAG variants.

## How to use this in practice

1. **Severity ordering**: legal exposure concentrates on machine-detectable A/AA failures (what scanners and plaintiffs measure) — so fixing The Six first is both the ethical and the risk-reduction priority. This aligns incentives nicely; use it.
2. **Don't overclaim**: fixing automated-scan findings reduces exposure but doesn't guarantee conformance — courts look at real barriers. Manual testing remains necessary (see manual-testing.md).
3. **Overlay widgets are not a defense**: accessibility overlay products (accessiBe-style) do not make sites conformant — the FTC fined accessiBe $1M in 2025 for deceptive claims, and overlay users continue to be sued at similar rates. If the user's site has an overlay, recommend removing it and fixing the actual code. This is a strong, evidence-backed opinion — state it plainly.
4. **Documentation helps**: an accessibility statement page + evidence of ongoing remediation meaningfully improves legal posture in most jurisdictions.

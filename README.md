# NOMI GLOBAL — static landing website

A static bilingual website for **NOMI GLOBAL**, with an English homepage (`index.html`) and a separately addressable Chinese homepage (`zh.html`). The Chinese page is generated from the English source to keep shared layout and content synchronized.

> This repository hosts a marketing/landing website only. NOMI GLOBAL is an export-growth **services** provider (market research, buyer and channel mapping, certification readiness, export-ready websites/SEO, export readiness assessment). This is **not** a supplier database product.

## Contents

- [Files](#files)
- [Requirements](#requirements)
- [Local preview](#local-preview)
- [Static deployment](#static-deployment)
- [Editing contact details](#editing-contact-details)
- [The inquiry form and its limitation](#the-inquiry-form-and-its-limitation)
- [Private lead-intake plan](#private-lead-intake-plan)
- [Overseas market and buyer research](#overseas-market-and-buyer-research)
- [Export readiness assessment playbook](#export-readiness-assessment-playbook)
- [Client onboarding pack](#client-onboarding-pack)
- [Project delivery SOP](#project-delivery-sop)
- [Service scope and acceptance](#service-scope-and-acceptance)
- [Content and compliance notes](#content-and-compliance-notes)
- [Browser support](#browser-support)

## Files

| File | Purpose |
| --- | --- |
| `index.html` | English-default homepage with an in-page Chinese language toggle. |
| `zh.html` | Independently crawlable Chinese-language homepage generated from `index.html`. |
| `scripts/build-zh-page.mjs` | Deterministic Chinese-page generator and synchronization check. |
| `favicon.svg` | Lightweight NOMI GLOBAL browser icon. |
| `robots.txt` | Basic public crawler policy. |
| `README.md` | Setup, maintenance and release notes. |
| `docs/export-readiness-assessment-playbook.md` | Internal seven-dimension method for evidence-based export-readiness assessments, prioritization and closure tracking. |
| `docs/export-readiness-report-template.md` | Reusable client report structure for scope, evidence, findings, risk, priorities and action plan. |
| `docs/market-and-buyer-research-playbook.md` | Research method for market selection, buyer mapping, public evidence, qualification, freshness and source controls. |
| `docs/market-buyer-research-report-template.md` | Reusable market and buyer research report with prospect register, source log, exclusions and next steps. |
| `docs/search-and-ai-visibility-methodology.md` | Evidence-led method for technical discoverability, entity consistency, product content, search/AI observations, prioritization and retesting. |
| `docs/search-and-ai-visibility-report-template.md` | Bilingual report template for technical baseline, query observations, source quality, content gaps, action plan and retesting. |
| `docs/illustrative-buyer-research-deliverable.md` | Clearly hypothetical buyer-research example showing fit levels, evidence and non-guarantee boundaries. |
| `docs/private-lead-intake-plan.md` | Private lead-intake architecture proposal; not enabled and subject to security, privacy and owner approval. |
| `docs/client-onboarding-pack.md` | Client and product intake fields, evidence register and permission gates. |
| `docs/project-delivery-sop.md` | Project stages, ownership, QA, change control and closeout. |
| `docs/service-scope-and-acceptance-matrix.md` | Service work units, quotation structure, exclusions and acceptance criteria. |
| `docs/client-discovery-and-proposal-worksheet.md` | Internal discovery-call guide, four service-specific qualification questions, scope units, quote structure and project-start checklist. |
| `docs/client-proposal-template.md` | Bilingual client proposal template with scope, deliverables, milestones, acceptance, fees, exclusions, change control and approvals. |
| `docs/project-kickoff-and-handover-pack.md` | Bilingual kickoff, material collection, roles, cadence, milestone, change, access, acceptance and closeout pack. |
| `docs/client-website-delivery-and-acceptance-checklist.md` | Bilingual website project inputs, scope control, responsive/accessibility, localization, SEO, privacy, security, testing and acceptance checklist. |
| `docs/project-change-request-and-acceptance-forms.md` | Bilingual reusable forms for scoped change requests, written approvals, objective deliverable review, corrections and acceptance records. |
| `docs/bilingual-client-input-checklist.md` | Client-ready bilingual minimum inputs by service line, evidence preparation, data minimization and project next steps. |
| `docs/service-engagement-options.md` | Client-facing starting scopes, required inputs, acceptance criteria, exclusions and project-start rules for four paid service lines. |
| `docs/website-launch-qa-checklist.md` | Manual desktop/mobile, bilingual, form, privacy, SEO and release acceptance checklist. |
| `docs/illustrative-export-readiness-assessment.md` | Clearly hypothetical client-readable assessment example with evidence, gap, standards-coordination and acceptance boundaries. |
| `docs/illustrative-certification-readiness-pack.md` | Client-readable certification document inventory, independent-provider questions, status controls and acceptance checklist. |
| `docs/lead-intake-security-and-privacy-checklist.md` | Pre-implementation security, data-minimization, retention, deletion, incident and release controls. |
| `docs/gpt-overseas-opportunity-email-data-format.md` | GPT daily overseas-opportunity email subject, structured JSON schema, record types and evidence/confidence rules for n8n ingestion. |
| `docs/overseas-opportunity-intake-pipeline.md` | Local overseas-opportunity email intake pipeline: strict contract validation, SQLite storage, quarantine/replay, n8n workflow and synthetic end-to-end tests. |

## Requirements

None beyond a modern web browser and a static file server. There is nothing to install, compile or build.

## Local preview

Both language routes are self-contained HTML files. Open `index.html` for English or `zh.html` for Chinese:

```text
Open either `index.html` or `zh.html` in your browser (double-click it, or drag it into a browser window).
```

If you prefer a local HTTP server (useful for testing how it behaves on a real origin), run one of the following from the repository root:

```bash
# Python 3
python3 -m http.server 8000

# Node (no install required if you already have npx)
npx --yes serve .
```

Then visit `http://localhost:8000/`.

To check the mobile layout, open the browser dev tools, enable a narrow viewport (for example 390px wide) and confirm that the hamburger "Menu" button reveals the navigation, the English page language toggle works, and the Chinese page links back to English.

## Static deployment

Any static host works. Publish both `index.html` and `zh.html`, along with `favicon.svg` and `robots.txt`, to the same web root, or publish the repository contents as a static site.

- **GitHub Pages:** the file is already at the repository root as `index.html`, so enabling Pages on the `main` branch serves it at `https://&lt;owner&gt;.github.io/&lt;repo&gt;/`.
- **Netlify / Vercel / Cloudflare Pages:** set the build command to none and the publish/output directory to the repository root. No framework preset is needed.
- **Any nginx/Apache/object-storage host:** upload both `index.html` and `zh.html` and serve them as `text/html`.

There are no environment variables, no server-side code and no API endpoints to configure.

There is no runtime framework build. For content updates, edit `index.html` and its `ZH` dictionary, then run `node scripts/build-zh-page.mjs --write` to regenerate `zh.html`. CI runs the same generator in check-only mode. Do not edit `zh.html` directly.

## Editing contact details

All editable site configuration lives in one place near the top of the inline script in `index.html`:

```js
var SITE_CONFIG = {
  contactEmail: ""   /* e.g. "you@example.com" -- edit this line */
};
```

- **To publish a contact email address:** replace the empty string with the real address, for example `contactEmail: "hello@example.com"`. Save and redeploy.
- **To leave it unpublished:** keep the value as an empty string. The page then never claims an address exists, and the footer states that no office address, phone number or email address is published on this site yet.

Other text you may want to change is stored in the same inline script, in the `ZH` translation object. Each entry is keyed (for example `"hero.title"`, `"form.submit"`) and pairs an English string that is written directly in the HTML with its Chinese equivalent. To edit the English copy, change the text inside the element that carries the matching `data-i18n` attribute; to edit the Chinese copy, change the matching key in `ZH`. The English page updates its visible language and document `lang` attribute through the toggle. The Chinese route is generated with Chinese text already present in its HTML; after editing the source copy or `ZH` dictionary, regenerate it with `node scripts/build-zh-page.mjs --write`.

Design tokens (deep navy, warm off-white, lime accent, radii, shadows, max width) are CSS custom properties at the top of the `&lt;style&gt;` block:

```css
:root{
  --navy:#0a1f33;
  --cream:#faf7f1;
  --lime:#c8e94a;
  /* ... */
}
```

## Industry-specific buyer mapping

The homepage now explains buyer-role research for six industrial groups: power and grid components; solar and storage; heat pump and HVAC components; machining and hardware; industrial equipment and engineered parts; and OEM / ODM programs. Each group shows example buyer channels and the product / procurement evidence used to qualify candidates. These are research hypotheses and buyer categories, not claims of confirmed purchasing intent.

## Export readiness assessment

The homepage now explains the export-readiness review as seven practical dimensions:

1. Product and factory evidence.
2. Target-market fit.
3. Standards and compliance preparation.
4. Product information and sales materials.
5. Website and digital visibility.
6. Buyer and channel access.
7. Commercial and delivery readiness.

Typical outputs may include an evidence checklist, a prioritized gap register, unresolved market questions and a sequenced action plan. The exact deliverables must be agreed for each project. This is a business-readiness review, not a formal audit, laboratory test, certification decision or guarantee of market access.

## Export readiness assessment playbook

The internal operating procedure, client intake checklist, evidence-confidence system, seven-dimension scoring rubric, priority gap register, report structure, sector prompts and client disclaimer are documented in [docs/export-readiness-assessment-playbook.md](docs/export-readiness-assessment-playbook.md). It is a working methodology, not a certification or formal audit. A reusable client-facing report structure is available in [docs/export-readiness-report-template.md](docs/export-readiness-report-template.md).

## Overseas market and buyer research

The internal research procedure defines product-to-buyer mapping, source hierarchy, Q1/Q2/Q3 qualification, freshness and public-contact rules, sector-specific checks and quality gates in [docs/market-and-buyer-research-playbook.md](docs/market-and-buyer-research-playbook.md). A reusable client report structure is available in [docs/market-buyer-research-report-template.md](docs/market-buyer-research-report-template.md). Research qualification is not confirmation of purchasing intent.

## Illustrative buyer-research deliverable

[docs/illustrative-buyer-research-deliverable.md](docs/illustrative-buyer-research-deliverable.md) shows the structure and evidence discipline of a buyer-research handover using a clearly hypothetical product scenario. It contains no fabricated prospect identities, market statistics or purchasing-intent claims; replace placeholders only with source-backed research in a commissioned project.

## Certification readiness and coordination

[docs/illustrative-certification-readiness-pack.md](docs/illustrative-certification-readiness-pack.md) demonstrates document inventory, questions for qualified independent providers, third-party cost separation, controlled status vocabulary and client acceptance. NOMI GLOBAL coordinates agreed work; it does not test, audit or issue certificates.

## Illustrative export-readiness assessment

[docs/illustrative-export-readiness-assessment.md](docs/illustrative-export-readiness-assessment.md) demonstrates a client-readable seven-dimension review, evidence register, priority gaps and action plan. It is explicitly hypothetical and does not claim a real audit, test, certification decision or compliance result.

## Client onboarding pack

Use [docs/client-onboarding-pack.md](docs/client-onboarding-pack.md) to collect only the company, product, factory, market and evidence details required by the agreed service. It includes a minimum-start gate, evidence naming rules and client confirmation / publication permissions. Client-supplied information must not be represented as independently verified.

## Project delivery SOP

[docs/project-delivery-sop.md](docs/project-delivery-sop.md) defines the standard stages from inquiry triage through closeout, project ownership, evidence controls, work-package QA, change control, client review and acceptance. Use one written scope and one project record as the source of truth.

## Service scope and acceptance

[docs/service-scope-and-acceptance-matrix.md](docs/service-scope-and-acceptance-matrix.md) turns each service line into measurable work units, complexity drivers, proposal fields, explicit exclusions and objective deliverable acceptance checklists. It is an internal quoting guide, not a public price list or binding offer.

## Private lead-intake plan

A privacy-first Cloudflare Worker + D1 design, cost boundaries, threat model, data-lifecycle decisions, anti-abuse controls and release gates are documented in [docs/private-lead-intake-plan.md](docs/private-lead-intake-plan.md). This is a design record only; no server-side collection is deployed or enabled. In particular, the Turnstile Free plan is not available in China, so it is not treated as a mandatory gate for China-based manufacturers.

## The inquiry form and its limitation

The inquiry form is **client-side only**. This repository contains no backend, no form handler and no third-party form service, so:

- Nothing typed into the form is transmitted, uploaded or stored by the page.
- The page says this plainly, both next to the form and in the footer. The contact-section introduction also makes clear that no inquiry is delivered to NOMI GLOBAL until a monitored contact channel is configured; it does not promise a reply or a free review.
- On submit the form validates the required fields (company, product sector, and a message of at least 20 characters). Name and email are optional; an email address is validated only when supplied. Input lengths are bounded to keep the generated summary manageable.
- The prepare action is a JavaScript-only `type="button"`, not a native submit button. If JavaScript is disabled, the page displays a notice and the form cannot fall back to a browser GET submission that places entered values in the URL.
- The visitor can copy the summary or download it as a UTF-8 text file. The file is generated in the browser and is not uploaded to the website. The form warns visitors not to enter trade secrets, unpublished drawings, credentials, financial details or customer personal data; it is not a secure file-transfer channel.

What happens next depends on `SITE_CONFIG.contactEmail`:

1. **If a contact email is configured**, the page builds a `mailto:` link with a prefilled subject and body and navigates to it, so the visitor's own email client opens a draft addressed to that inbox. Nothing is sent by the website; the visitor still has to press send in their mail client. A read-only copy of the same text is shown with "Copy inquiry text" and "Download inquiry (.txt)" actions as fallbacks. Note that `mailto:` behaviour varies by operating system and browser, some visitors have no default mail client, and very long messages can be truncated by mail clients.
2. **If no contact email is configured (the default)**, the page does not attempt to open anything. Instead it shows an honest message explaining that this is a static site with no backend, that nothing has been sent or stored, and that no contact email has been configured yet — then displays the composed inquiry text in a read-only box with "Copy inquiry text" and "Download inquiry (.txt)" actions so the visitor can paste or attach it to their own email or messaging tool.

The copy button uses the async Clipboard API when available and falls back to `document.execCommand("copy")`. The download action creates a UTF-8 text file locally in the browser; it does not transmit the inquiry. Clipboard writes generally require a secure (HTTPS) context or `localhost`; if copying is blocked, the message tells the visitor to select the text manually.

If you need submissions to arrive automatically, you must add a backend or a form-processing service and replace the submit handler in `index.html`. That is intentionally out of scope for this repository, and the current code does not pretend otherwise.

## Content and compliance notes

The page is deliberately conservative about claims:

- No client logos, no testimonials, no named or implied customers.
- No certification marks, certificate numbers or accreditations.
- No office address, phone number, email address or social profiles.
- No performance statistics, years-in-business figures or outcome guarantees.

The certification section states explicitly that NOMI GLOBAL provides **readiness assessment, documentation preparation, application coordination and project management only**; that all **testing, audits and the issuing of certificates are performed by independent qualified certification bodies and laboratories**; and that **no certification, approval or market admission is guaranteed**. The same disclaimer is repeated in the footer.

## Browser support

Targeted at current evergreen desktop and mobile browsers (Chrome, Edge, Firefox, Safari). The layout uses CSS Grid and Flexbox, honours `prefers-reduced-motion`, and both routes retain their respective language content with JavaScript disabled. The English-page language toggle and the local-draft inquiry form require JavaScript; with JavaScript disabled, the inquiry form is explicitly non-submitting and displays a notice.

## Search and brand foundations

- `favicon.svg` provides a lightweight NOMI GLOBAL browser icon.
- `robots.txt` permits standard public crawling.
- `index.html` includes a Schema.org Organization description and a service catalog for machine-readable discovery.
- The canonical URL, sitemap, absolute Open Graph image, and production social preview are intentionally not set until the production domain and share image are confirmed. Do not invent a domain or publish placeholder URLs.

## Production release gates

Do not treat this repository as production-ready until all of the following are complete:

1. Confirm the public domain and the legal/business identity that should appear in the footer and structured data.
2. Configure a real monitored contact address or an approved private form endpoint. The current form is a local browser-side draft/copy helper; it does not deliver or store leads.
3. Publish and review a privacy notice that matches the actual hosting, analytics, and lead-handling setup.
4. Add the production canonical URL, sitemap, absolute social preview image, and final metadata.
5. Test the English and Chinese layouts, mobile navigation, keyboard access, validation, copy fallback, and mail-client fallback in current desktop and mobile browsers.
6. Enable static hosting only after the owner approves the public release.

No paid services, paid subscriptions, external tracking scripts, or customer-data processors are added by these changes.


## Lead-intake security and privacy controls

[docs/lead-intake-security-and-privacy-checklist.md](docs/lead-intake-security-and-privacy-checklist.md) defines pre-implementation controls for data minimization, server-side validation, administrator access, retention, deletion, incidents and release approval. It is not a privacy notice and does not authorize collection. The current inquiry form remains local-only.


## Client discovery and proposal workflow

[docs/client-discovery-and-proposal-worksheet.md](docs/client-discovery-and-proposal-worksheet.md) is an internal working sheet for qualifying inquiries and turning them into measurable project scopes, proposals and acceptance criteria. It contains no public prices or unapproved payment/legal terms.


## Bilingual client proposal template

[docs/client-proposal-template.md](docs/client-proposal-template.md) is a reusable Chinese-English proposal template. It keeps prices, tax treatment, payment terms, cancellation rules and legal clauses as explicit approval fields rather than inventing commercial terms.

After the proposal is accepted, use [docs/project-kickoff-and-handover-pack.md](docs/project-kickoff-and-handover-pack.md) to baseline the approved scope, assign decision rights, collect client materials, agree communication and review cadence, track milestones and changes, record access approvals, and complete handover and closeout.


## Search and AI visibility review

Use [docs/search-and-ai-visibility-methodology.md](docs/search-and-ai-visibility-methodology.md) to define the technical, entity, product-content and dated query-observation method. Record project findings with [docs/search-and-ai-visibility-report-template.md](docs/search-and-ai-visibility-report-template.md). The service measures scoped observations and evidence; it does not promise rankings, traffic, AI citations or commercial results.

import { readFileSync, existsSync, readdirSync } from "node:fs";
import vm from "node:vm";

const fail = (message) => {
  console.error("FAIL: " + message);
  process.exitCode = 1;
};
const pass = (message) => console.log("PASS: " + message);

for (const path of ["index.html", "zh.html", "scripts/build-zh-page.mjs", "favicon.svg", "robots.txt", "docs/export-readiness-assessment-playbook.md", "docs/export-readiness-report-template.md", "docs/market-and-buyer-research-playbook.md", "docs/market-buyer-research-report-template.md", "docs/search-and-ai-visibility-methodology.md", "docs/search-and-ai-visibility-report-template.md", "docs/illustrative-buyer-research-deliverable.md", "docs/private-lead-intake-plan.md", "docs/client-onboarding-pack.md", "docs/project-delivery-sop.md", "docs/service-scope-and-acceptance-matrix.md", "docs/client-discovery-and-proposal-worksheet.md", "docs/project-kickoff-and-handover-pack.md", "docs/client-website-delivery-and-acceptance-checklist.md", "docs/bilingual-client-input-checklist.md", "docs/project-change-request-and-acceptance-forms.md", "docs/client-proposal-template.md", "docs/illustrative-export-readiness-assessment.md", "docs/illustrative-certification-readiness-pack.md", "docs/lead-intake-security-and-privacy-checklist.md"]) {
  if (!existsSync(path)) fail("Missing required file: " + path);
}
const readme = readFileSync("README.md", "utf8");
const fileTableStart = readme.indexOf("| File | Purpose |");
const fileTableEnd = readme.indexOf("\n## ", fileTableStart);
const fileTable = fileTableStart >= 0
  ? readme.slice(fileTableStart, fileTableEnd >= 0 ? fileTableEnd : undefined)
  : "";
const unindexedDocs = readdirSync("docs")
  .filter((name) => name.endsWith(".md"))
  .filter((name) => !fileTable.includes("`docs/" + name + "`"));
if (!fileTable || unindexedDocs.length) {
  fail("README file index is missing documentation entries: " + unindexedDocs.join(", "));
} else pass("README file index lists all " + readdirSync("docs").filter((name) => name.endsWith(".md")).length + " documentation files");

const changeAcceptance = readFileSync("docs/project-change-request-and-acceptance-forms.md", "utf8");
const changeAcceptanceRequirements = [
  "Project change request", "Impact assessment before approval",
  "Written decision", "Deliverable review and acceptance record",
  "Objective review", "Review outcome", "deemed acceptance",
  "No work on the requested change starts before written approval"
];
if (!changeAcceptanceRequirements.every((term) => changeAcceptance.toLowerCase().includes(term.toLowerCase())) ||
    !changeAcceptance.includes("双方授权代表书面批准前") ||
    !changeAcceptance.includes("silence, missed review date or lack of response is deemed acceptance")) {
  fail("Change and acceptance forms must require written change approval, objective review and explicit non-deemed-acceptance safeguards");
} else pass("Bilingual change and acceptance forms include approval, impact, evidence and acceptance safeguards");

if (process.exitCode) process.exit(1);

const html = readFileSync("index.html", "utf8");
if (html.includes('data-i18n="form.optional"')) {
  fail("Optional form labels must not use nested translation targets that are detached when their parent label is translated");
} else if (!html.includes('"form.website.label":"公司网站（选填）"') ||
           !html.includes('"form.market.label":"目标市场或国家（选填）"') ||
           !html.includes('"form.services.legend":"您感兴趣的服务（选填）"')) {
  fail("Chinese translations must retain optional markers for website, target market and service interests");
} else pass("Chinese optional form labels remain visible after language switching");
if (!html.includes('<html lang="en">')) fail('Document must declare English as the initial language');
else pass('Document declares its initial language');
const h1Count = [...html.matchAll(/<h1\b/gi)].length;
if (h1Count !== 1) fail('Page must contain exactly one primary h1 heading');
else pass('Page contains exactly one primary h1 heading');
if (!/<title>[^<]+<\/title>/i.test(html) || !html.includes('<meta name="description"')) fail('Page title and meta description are required');
else pass('Page title and meta description are present');
const imageTags = [...html.matchAll(/<img\b[^>]*>/gi)];
const imagesWithoutAlt = imageTags.filter((match) => !/\balt=/i.test(match[0]));
if (imagesWithoutAlt.length) fail('Every image must declare an alt attribute');
else pass('All images declare alternative text or an explicit decorative alt');
const linkTags = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
const unnamedLinks = linkTags.filter((match) => !match[2].replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ').trim() && !/\baria-label=/i.test(match[1]) && !/\baria-labelledby=/i.test(match[1]));
if (unnamedLinks.length) fail('Links must have visible text or an accessible name');
else pass('All links have visible text or an accessible name');
const headingLevels = [...html.matchAll(/<h([1-6])\b/gi)].map((match) => Number(match[1]));
const skippedHeading = headingLevels.some((level, index) => index > 0 && level > headingLevels[index - 1] + 1);
if (skippedHeading) fail('Heading levels must not skip hierarchy levels');
else pass('Heading levels do not skip hierarchy levels');
if (!html.includes('data-i18n-aria="nav.aria"') || !html.includes('"nav.aria":"主要导航"') || !html.includes('querySelectorAll("[data-i18n-aria]")') || !html.includes('ariaEl.setAttribute("aria-label"')) {
  fail('Primary navigation accessible name must follow the selected language');
} else pass('Primary navigation accessible name follows the selected language');

const languageToggleMarkup = html.slice(html.indexOf('id="langToggle"'), html.indexOf(">", html.indexOf('id="langToggle"')));
if (!languageToggleMarkup.includes('aria-label="Switch language to Chinese"') ||
    !html.includes('(lang === "zh") ? "切换语言为英文" : "Switch language to Chinese"')) {
  fail("Language toggle accessible name must describe the destination language in the current page language");
} else pass("Language toggle accessible name matches the current page language");

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
if (duplicateIds.length) fail("Duplicate HTML IDs: " + [...new Set(duplicateIds)].join(", "));
else pass("HTML IDs are unique (" + ids.length + ")");

const idSet = new Set(ids);
const anchors = [...html.matchAll(/href=["']#([^"']+)["']/g)].map((match) => match[1]);
const brokenAnchors = [...new Set(anchors.filter((id) => !idSet.has(id)))];
if (brokenAnchors.length) fail("Broken in-page links: " + brokenAnchors.join(", "));
else pass("In-page links resolve (" + anchors.length + ")");

const describedBy = [...html.matchAll(/aria-describedby=["']([^"']+)["']/g)]
  .flatMap((match) => match[1].split(/\s+/));
const brokenDescriptions = [...new Set(describedBy.filter((id) => !idSet.has(id)))];
if (brokenDescriptions.length) fail("Broken aria-describedby targets: " + brokenDescriptions.join(", "));
else pass("aria-describedby references resolve");

const zhMatch = html.match(/var ZH = \{([\s\S]*?)\n  \};/);
if (!zhMatch) {
  fail("Could not locate the Chinese translation dictionary");
} else {
  const keys = new Set([...zhMatch[1].matchAll(/["']([^"']+)["']\s*:/g)].map((match) => match[1]));
  const referenced = [
    ...[...html.matchAll(/data-i18n=["']([^"']+)["']/g)].map((match) => match[1]),
    ...[...html.matchAll(/data-i18n-ph=["']([^"']+)["']/g)].map((match) => match[1]),
    ...[...html.matchAll(/data-i18n-aria=["']([^"']+)["']/g)].map((match) => match[1])
  ];
  const missing = [...new Set(referenced.filter((key) => !keys.has(key)))];
  if (missing.length) fail("Missing Chinese translation keys: " + missing.join(", "));
  else pass("Chinese translations cover all referenced keys (" + referenced.length + ")");
}

const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
for (const [index, match] of scripts.entries()) {
  if (/application\/ld\+json/i.test(match[1])) {
    try {
      JSON.parse(match[2]);
      pass("JSON-LD parses as valid JSON");
    } catch (error) {
      fail("Invalid JSON-LD: " + error.message);
    }
  } else {
    try {
      new vm.Script(match[2], { filename: "inline-script-" + (index + 1) + ".js" });
      pass("Inline JavaScript syntax valid (script " + (index + 1) + ")");
    } catch (error) {
      fail("Invalid inline JavaScript: " + error.message);
    }
  }
}

const researchPlaybook = readFileSync("docs/market-and-buyer-research-playbook.md", "utf8");
if (!researchPlaybook.includes("Q1 — Strong fit") ||
    !researchPlaybook.includes("Q3 — Possible fit") ||
    !researchPlaybook.includes("publicly displayed business contact channels") ||
    !researchPlaybook.includes("does not guarantee replies")) {
  fail("Market and buyer research playbook is missing qualification or contact safeguards");
} else pass("Market and buyer research playbook includes qualification, public-contact and outcome safeguards");

const buyerTemplate = readFileSync("docs/market-buyer-research-report-template.md", "utf8");
if (!buyerTemplate.includes("Prospect register") ||
    !buyerTemplate.includes("Source log") ||
    !buyerTemplate.includes("Exclusions and duplicates") ||
    !buyerTemplate.includes("Recommended outreach sequence")) {
  fail("Buyer research report template is missing core deliverable sections");
} else pass("Buyer research report template contains prospect, source, exclusion and next-step sections");

if (/<script\b[^>]*\bsrc=/i.test(html)) fail("Unexpected external JavaScript dependency");
else pass("No external JavaScript dependency");
if (/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']https?:/i.test(html)) fail("Unexpected external stylesheet");
else pass("No external stylesheet dependency");

if (!html.includes('id="inquiryForm"') || !html.includes('id="formStatus"')) {
  fail("Inquiry form or live status region is missing");
} else pass("Inquiry form and live status region are present");

const summaryBuilder = html.slice(html.indexOf("function buildText(d)"), html.indexOf("function isEmail"));
if (!summaryBuilder.includes('if (d.name){ lines.push(t("Name:"') ||
    !summaryBuilder.includes('if (d.email){ lines.push(t("Email:"')) {
  fail("Optional name and email fields must be omitted from the inquiry summary when empty");
} else pass("Inquiry summary omits blank optional name and email fields");

if (!html.includes('"form.email.label":"您的邮箱（选填；如需回复请填写）"') ||
    !html.includes("include it if you would like a reply")) {
  fail("Inquiry email field must explain that a reply requires a contact email");
} else pass("Inquiry email field explains the optional follow-up contact purpose");

const mailtoEncoderMatch = html.match(/function encodeMailtoAddress\(address\)\s*\{[\s\S]*?\n  \}/);
if (!mailtoEncoderMatch || !html.includes('"mailto:" + encodeMailtoAddress(email)')) {
  fail("Mailto recipient construction must preserve the address separator and encode only address components");
} else {
  try {
    const encodeMailtoAddress = vm.runInNewContext("(" + mailtoEncoderMatch[0] + ")");
    const cases = [
      ["sales@example.com", "sales@example.com"],
      ["sales+export@example.com", "sales%2Bexport@example.com"],
      ["team.name@sub.example.co.uk", "team.name@sub.example.co.uk"]
    ];
    const valid = cases.every(([input, expected]) => {
      const result = encodeMailtoAddress(input);
      return result === expected && (result.match(/@/g) || []).length === 1 && !result.includes("%40");
    });
    if (valid) pass("Mailto recipient encoding preserves @ and safely encodes plus-addressing");
    else fail("Mailto recipient encoding failed a standard or plus-address test");
  } catch (error) {
    fail("Mailto recipient encoding test could not run: " + error.message);
  }
}

const serviceSummarySection = html.slice(html.indexOf("function collect()"), html.indexOf("function buildText"));
if (!serviceSummarySection.includes('boxes[i].parentNode.querySelector("span")') ||
    serviceSummarySection.includes("services.push(boxes[i].value)")) {
  fail("Inquiry summary must use the visitor-visible translated service labels, not internal option values");
} else pass("Inquiry summary uses the selected service labels shown in the active language");

if (!html.includes("Nothing is sent to NOMI GLOBAL or stored by this page.") ||
    !html.includes("Nothing you type is uploaded or stored by this page.")) {
  fail("Inquiry form delivery limitation must remain explicit");
} else pass("Inquiry form limitation is explicit");

if (!html.includes('id=\\\"downloadBtn\\\"') || !html.includes("function downloadText") ||
    !html.includes("URL.createObjectURL") || !html.includes("URL.revokeObjectURL")) {
  fail("Local inquiry download action is incomplete");
} else pass("Local inquiry download action and object-URL cleanup are present");

const playbook = readFileSync("docs/export-readiness-assessment-playbook.md", "utf8");
const dimensions = [...playbook.matchAll(/^### Dimension [A-G] —/gm)];
if (dimensions.length !== 7) fail("Assessment playbook must define exactly seven dimensions");
else pass("Assessment playbook defines all seven dimensions");
if (!playbook.includes("V1 — Primary evidence") ||
    !playbook.includes("V4 — Unverified / missing") ||
    !playbook.includes("Seven-dimension scoring rubric")) {
  fail("Assessment evidence-confidence rubric is incomplete");
} else pass("Assessment evidence-confidence and scoring rubrics are present");
if (!playbook.includes("does not guarantee certification") ||
    !playbook.includes("not a formal audit")) {
  fail("Assessment playbook disclaimer is incomplete");
} else pass("Assessment playbook states its service boundaries");

const reportTemplate = readFileSync("docs/export-readiness-report-template.md", "utf8");
if (!reportTemplate.includes("Seven-dimension summary") ||
    !reportTemplate.includes("Priority gap register") ||
    !reportTemplate.includes("Evidence register") ||
    !reportTemplate.includes("Client factual review")) {
  fail("Client report template is missing required report sections");
} else pass("Client report template contains assessment, gap, evidence and review sections");

const favicon = readFileSync("favicon.svg", "utf8");
if (!/<svg[\s>]/i.test(favicon)) fail("favicon.svg is not an SVG document");
else pass("Favicon SVG exists");

const robots = readFileSync("robots.txt", "utf8");
if (!/^User-agent:\s*\*/m.test(robots) || !/^Allow:\s*\//m.test(robots)) {
  fail("robots.txt does not contain the expected public crawl policy");
} else pass("robots.txt contains the public crawl policy");


const onboarding = readFileSync("docs/client-onboarding-pack.md", "utf8");
if (!onboarding.includes("Intake completeness gate") ||
    !onboarding.includes("Client confirmation before research or publication") ||
    !onboarding.includes("Data minimization and retention") ||
    !onboarding.includes("MOQ")) {
  fail("Client onboarding pack is missing its readiness, permission, data or product controls");
} else pass("Client onboarding pack includes intake, evidence, permission and data-minimization controls");

const deliverySop = readFileSync("docs/project-delivery-sop.md", "utf8");
if (!deliverySop.includes("Standard project stages") ||
    !deliverySop.includes("Change control") ||
    !deliverySop.includes("Internal quality gate") ||
    !deliverySop.includes("Client review and acceptance")) {
  fail("Project delivery SOP is missing stage, change, QA or acceptance controls");
} else pass("Project delivery SOP includes lifecycle, change control, QA and acceptance");

const scopeMatrix = readFileSync("docs/service-scope-and-acceptance-matrix.md", "utf8");
if (!scopeMatrix.includes("Service packaging matrix") ||
    !scopeMatrix.includes("Proposal template") ||
    !scopeMatrix.includes("Deliverable acceptance checklists") ||
    !scopeMatrix.includes("Commercial safeguards")) {
  fail("Service scope matrix is missing quoting or acceptance sections");
} else pass("Service scope matrix includes measurable packages, proposal and acceptance controls");


const claims = [
  "Help China manufacturers build a practical path to overseas growth.",
  "Handover, permitted use and access rights for project files are defined in the written agreement.",
  "帮助中国制造企业建立可执行的出海增长路径。",
  "项目文件的交付方式、允许用途和访问权限会在书面协议中明确。"
];
if (!claims.every((claim) => html.includes(claim)) ||
    html.includes("Help China manufacturers win overseas orders.") ||
    html.includes("You keep every document and dataset produced during the project.") ||
    html.includes("项目中产生的所有文件与数据均归您所有。")) {
  fail("Website outcome or project-file rights wording is missing or contains an outdated absolute claim");
} else pass("Website avoids implied sales guarantees and defines project-file handover by written agreement");


const formMarkup = html.slice(html.indexOf('id="inquiryForm"'), html.indexOf("</form>", html.indexOf('id="inquiryForm"')));
const serviceCheckboxes = [...formMarkup.matchAll(/name="services" value="([^"]+)"/g)].map((match) => match[1]);
if (serviceCheckboxes.length !== 6 ||
    !["market-research", "buyer-research", "certification", "web-seo", "readiness", "unsure"].every((value) => serviceCheckboxes.includes(value))) {
  fail("Inquiry form must preserve the six documented service-interest choices");
} else pass("Inquiry form preserves all six service-interest choices");
const hasRequired = (id) => new RegExp('id="' + id + '"[^>]*required').test(formMarkup);
if (hasRequired("name") ||
    hasRequired("email") ||
    !hasRequired("company") ||
    !hasRequired("sector") ||
    !hasRequired("message") ||
    !formMarkup.includes('data-i18n="form.sensitive"') ||
    !html.includes('maxlength="3000"')) {
  fail("Inquiry form must keep only company, sector and message required, bound input, and show sensitive-data warning");
} else pass("Inquiry form uses minimal required fields, bounded input and sensitive-data warning");

const launchChecklist = readFileSync("docs/website-launch-qa-checklist.md", "utf8");
if (!launchChecklist.includes("Desktop and mobile") ||
    !launchChecklist.includes("Language and accessibility") ||
    !launchChecklist.includes("Inquiry form and privacy") ||
    !launchChecklist.includes("release authorization") ||
    !launchChecklist.includes("at least 4.5:1") ||
    !launchChecklist.includes("3:1 threshold") ||
    !launchChecklist.includes("the inquiry preparation control is inert")) {
  fail("Website launch QA checklist is missing responsive, privacy or measurable WCAG contrast acceptance gates");
} else pass("Website launch QA checklist covers responsive, language, privacy and measurable WCAG contrast gates");


const certificationPack = readFileSync("docs/illustrative-certification-readiness-pack.md", "utf8");
const certificationLower = certificationPack.toLowerCase();
if (!certificationPack.includes("Hypothetical process example only") ||
    !certificationPack.includes("Requirement-confirmation matrix") ||
    !certificationLower.includes("independent qualified laboratory") ||
    !certificationLower.includes("does not perform tests") ||
    !certificationPack.includes("Third-party control and cost separation") ||
    !certificationPack.includes("Client acceptance checklist")) {
  fail("Certification readiness pack is missing hypothetical labeling, independent-provider boundaries, cost controls or acceptance");
} else pass("Certification readiness pack separates NOMI coordination from independent decisions and third-party costs");

const assessmentSample = readFileSync("docs/illustrative-export-readiness-assessment.md", "utf8");
if (!assessmentSample.includes("Hypothetical demonstration only") ||
    !assessmentSample.includes("Seven-dimension assessment snapshot") ||
    !assessmentSample.includes("Evidence register") ||
    !assessmentSample.includes("Priority gap register") ||
    !assessmentSample.includes("Standards and certification coordination boundary") ||
    !assessmentSample.includes("does not guarantee certification")) {
  fail("Illustrative export-readiness assessment is missing hypothetical labeling, evidence, gap or certification boundaries");
} else pass("Illustrative export-readiness assessment is hypothetical and includes evidence, gaps, action and certification boundaries");

const intakePlan = readFileSync("docs/private-lead-intake-plan.md", "utf8");
if (!intakePlan.includes("Security review: threat model and data lifecycle") ||
    !intakePlan.includes("Retention") ||
    !intakePlan.includes("Release gates and rollback") ||
    !intakePlan.includes("local-only form remains the correct production behaviour")) {
  fail("Private lead-intake plan is missing security, lifecycle or activation gates");
} else pass("Private lead-intake plan documents threat model, data lifecycle and activation gates");

const sampleLinks = [
  "https://github.com/zhufengwei/server/blob/main/docs/illustrative-buyer-research-deliverable.md",
  "https://github.com/zhufengwei/server/blob/main/docs/illustrative-export-readiness-assessment.md",
  "https://github.com/zhufengwei/server/blob/main/docs/illustrative-certification-readiness-pack.md"
];
if (!sampleLinks.every((url) => html.includes(url)) ||
    !html.includes('data-i18n="del.samples.title"') ||
    !html.includes('"del.samples.title"')) {
  fail("Public deliverable examples must be linked from the bilingual website");
} else pass("Website links to the buyer, readiness and certification deliverable examples");

const visibilityMethod = readFileSync("docs/search-and-ai-visibility-methodology.md", "utf8");
const visibilityReport = readFileSync("docs/search-and-ai-visibility-report-template.md", "utf8");
if (!visibilityMethod.includes("Technical discoverability") ||
    !visibilityMethod.includes("Search and AI answer observation") ||
    !visibilityMethod.includes("does not guarantee indexing") ||
    !visibilityMethod.includes("Do not bypass logins")) {
  fail("Search and AI visibility methodology must cover technical discovery, dated observations and platform/privacy boundaries");
} else pass("Search and AI visibility methodology includes evidence, platform limits and privacy controls");
if (!visibilityReport.includes("Search and AI query observation log") ||
    !visibilityReport.includes("Citation and source review") ||
    !visibilityReport.includes("Prioritized action plan") ||
    !visibilityReport.includes("Retest record") ||
    !visibilityReport.includes("does not guarantee indexing")) {
  fail("Search and AI visibility report template must include query evidence, source review, actions and retesting");
} else pass("Search and AI visibility report template records query evidence, actions and limits");
const visibilityLinks = html.slice(html.indexOf('id="deliverables"'), html.indexOf('id="certification"'));
if (!visibilityLinks.includes("docs/search-and-ai-visibility-methodology.md") ||
    !visibilityLinks.includes("docs/search-and-ai-visibility-report-template.md") ||
    !visibilityLinks.includes('"del.ai.method"') || !visibilityLinks.includes('"del.ai.report"')) {
  fail("Homepage must link the search and AI visibility methodology and report template in both languages");
} else pass("Homepage links search and AI visibility methodology and report template in both languages");

const engagementCatalog = readFileSync("docs/service-engagement-options.md", "utf8");
if (!engagementCatalog.includes("Typical starting scope") ||
    !engagementCatalog.includes("Acceptance") ||
    !engagementCatalog.includes("No project work or third-party spending begins") ||
    !engagementCatalog.includes("NOMI does not issue or guarantee certificates")) {
  fail("Service engagement catalogue must define scope, acceptance and commercial / certification boundaries");
} else pass("Service engagement catalogue defines measurable scopes, inputs, acceptance and exclusions");

const engagementSection = html.slice(html.indexOf('id="engagements"'), html.indexOf('id="deliverables"'));
if (!engagementSection ||
    !["eng.assess.title", "eng.buyers.title", "eng.cert.title", "eng.web.title", "eng.commercial.title"].every((key) => engagementSection.includes('data-i18n="' + key + '"'))) {
  fail("Homepage must present all four scoped engagement options and the project-start rule");
} else pass("Homepage presents four scoped engagement options and a written-proposal start rule");

const sampleBuyerReport = readFileSync("docs/illustrative-buyer-research-deliverable.md", "utf8");
if (!sampleBuyerReport.includes("Illustrative example only") ||
    !sampleBuyerReport.includes("Q1 — strong fit") ||
    !sampleBuyerReport.includes("confirmed demand, budget") ||
    !sampleBuyerReport.includes("Source ID") ||
    !sampleBuyerReport.includes("Client review and acceptance") ||
    !sampleBuyerReport.includes("Do not guess email addresses")) {
  fail("Illustrative buyer-research deliverable is missing hypothetical labeling, evidence, qualification or privacy safeguards");
} else pass("Illustrative buyer-research deliverable is clearly hypothetical and includes evidence, qualification and privacy safeguards");

const buyerSectionStart = html.indexOf('id="buyer-mapping"');
const buyerSectionEnd = html.indexOf("</section>", buyerSectionStart);
const buyerSection = buyerSectionStart >= 0 && buyerSectionEnd > buyerSectionStart
  ? html.slice(buyerSectionStart, buyerSectionEnd)
  : "";
const buyerTerms = [
  "buyers.power.types", "buyers.energy.types", "buyers.hvac.types",
  "buyers.machine.types", "buyers.industrial.types", "buyers.oem.types",
  "buyers.note", "buyers.cta"
];
if (!buyerSection || !buyerTerms.every((term) => buyerSection.includes('data-i18n="' + term + '"')) ||
    !buyerSection.includes("electrical wholesalers") ||
    !buyerSection.includes("heat-pump and HVAC OEMs") ||
    !buyerSection.includes("current purchasing intent")) {
  fail("Industry-specific buyer mapping must cover all six sectors, buyer roles, fit evidence and intent boundary");
} else pass("Industry-specific buyer mapping covers six industrial groups and avoids implying confirmed buyer intent");

const leadPrivacy = readFileSync("docs/lead-intake-security-and-privacy-checklist.md", "utf8");
if (!leadPrivacy.includes("current website form remains local-only") ||
    !leadPrivacy.includes("Retention") ||
    !leadPrivacy.includes("Incident response minimum") ||
    !leadPrivacy.includes("Owner explicitly approves collection and deployment")) {
  fail("Lead-intake privacy checklist is missing current-state, retention, incident or owner-approval controls");
} else pass("Lead-intake checklist preserves local-only state and requires privacy, incident and owner gates");

const formStart = html.indexOf('id="inquiryForm"');
const formEnd = html.indexOf("</form>", formStart);
const formHtml = formStart >= 0 && formEnd > formStart ? html.slice(formStart, formEnd) : "";
const labelledControlIds = new Set([...formHtml.matchAll(/<label\b[^>]*for=["']([^"']+)["']/gi)].map((match) => match[1]));
const formControls = [...formHtml.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)];
const unlabelledControls = formControls.filter((match) => {
  const attrs = match[2];
  if (/\btype=["']hidden["']/i.test(attrs)) return false;
  const id = (attrs.match(/\bid=["']([^"']+)["']/i) || [])[1];
  return id && !labelledControlIds.has(id) && !/\baria-label=/i.test(attrs);
});
if (!formHtml || unlabelledControls.length) {
  fail("Inquiry form contains controls without an associated label or accessible name");
} else pass("Inquiry form controls have associated labels or accessible names");

const blankTargetLinks = [...html.matchAll(/<a\b[^>]*target=["']_blank["'][^>]*>/gi)].map((match) => match[0]);
if (blankTargetLinks.some((tag) => !/\brel=["'][^"']*noopener/i.test(tag))) {
  fail("Links opening a new tab must include rel=noopener");
} else pass("New-tab links include opener isolation");

const buttonTags = [...html.matchAll(/<button\b([^>]*)>/gi)];
if (buttonTags.some((match) => !/\btype=/i.test(match[1]))) {
  fail("Every button must declare an explicit type");
} else pass("All buttons declare an explicit type");

if (!html.includes('id="formStatus" role="status" aria-live="polite"') ||
    !html.includes('aria-controls="primaryNav"') ||
    !html.includes('aria-expanded="false"') ||
    !html.includes('t("Inquiry summary", "咨询摘要")')) {
  fail("Live feedback, mobile navigation or generated inquiry-summary accessibility labels are missing");
} else pass("Live feedback, mobile navigation and generated summary have accessible names");

const kickoffPack = readFileSync("docs/project-kickoff-and-handover-pack.md", "utf8");
const kickoffRequirements = [
  "Scope baseline", "Roles and decision rights", "Client material collection register",
  "Communication and review cadence", "Milestone and deliverable tracker",
  "Decision, issue and change log", "Data access and authorization register",
  "Final handover and acceptance", "Closeout checklist"
];
if (!kickoffRequirements.every((term) => kickoffPack.includes(term))) {
  fail("Project kickoff pack must cover roles, inputs, cadence, milestones, changes, access and closeout");
} else pass("Bilingual kickoff pack covers project control, material intake, authorization and handover");

const kickoffHomepage = html.slice(html.indexOf('id="engagements"'), html.indexOf('id="deliverables"'));
if (!kickoffHomepage.includes("docs/project-kickoff-and-handover-pack.md") ||
    !kickoffHomepage.includes("docs/client-proposal-template.md") ||
    !kickoffHomepage.includes('data-i18n="eng.docs.title"') ||
    !kickoffHomepage.includes('"eng.docs.kickoff"')) {
  fail("Homepage engagement section must link the client proposal and kickoff pack in both languages");
} else pass("Homepage links the client proposal and kickoff pack in both languages");


const websiteAcceptance = readFileSync("docs/client-website-delivery-and-acceptance-checklist.md", "utf8");
const websiteAcceptanceRequirements = [
  "Project baseline", "Client inputs and publication rights", "Information architecture and page content",
  "Design, responsive layout and accessibility", "Language and localization",
  "Search visibility and structured data", "Forms, privacy and integrations",
  "Performance, security and technical checks", "Test record and defect handling",
  "Launch and handover", "Acceptance record"
];
if (!websiteAcceptanceRequirements.every((term) => websiteAcceptance.includes(term)) ||
    !websiteAcceptance.includes("SEO implementation does not guarantee indexing") ||
    !websiteAcceptance.includes("Never place API keys")) {
  fail("Website delivery checklist must cover scope, content rights, QA, privacy, security and outcome boundaries");
} else pass("Bilingual website delivery checklist covers inputs, acceptance and release safeguards");
const websiteEngagementSection = html.slice(html.indexOf('id="engagements"'), html.indexOf('id="deliverables"'));
if (!websiteEngagementSection.includes("docs/client-website-delivery-and-acceptance-checklist.md") ||
    !websiteEngagementSection.includes('"eng.docs.website"')) {
  fail("Homepage engagement section must link the website delivery and acceptance checklist in both languages");
} else pass("Homepage links the website delivery and acceptance checklist in both languages");

const clientInputChecklist = readFileSync("docs/bilingual-client-input-checklist.md", "utf8");
const clientInputRequirements = [
  "Start with four basic facts", "Export-readiness diagnostic", "Overseas market and buyer research",
  "Certification-readiness coordination", "Bilingual export website", "File and evidence preparation",
  "Information you should not send through an ordinary inquiry form", "What happens next"
];
if (!clientInputRequirements.every((term) => clientInputChecklist.includes(term)) ||
    !clientInputChecklist.includes("does not transmit files or inquiry details to NOMI GLOBAL") ||
    !clientInputChecklist.includes("does not guarantee commercial results")) {
  fail("Bilingual client input checklist must cover service-specific minimums, data minimization and outcome boundaries");
} else pass("Bilingual client input checklist covers four service lines and safe intake boundaries");
const clientInputLinks = html.slice(html.indexOf('id="engagements"'), html.indexOf('id="deliverables"'));
if (!clientInputLinks.includes("docs/bilingual-client-input-checklist.md") ||
    !clientInputLinks.includes('"eng.docs.inputs"')) {
  fail("Homepage engagement section must link the bilingual client input checklist");
} else pass("Homepage links the bilingual client input checklist in both languages");

const proposalDoc = readFileSync("docs/client-proposal-template.md", "utf8");
const proposalWebsiteSection = proposalDoc.slice(proposalDoc.indexOf("### D. 双语出海官网"), proposalDoc.indexOf("## 4."));
const websiteEngagement = readFileSync("docs/service-engagement-options.md", "utf8");
const websiteSop = readFileSync("docs/project-delivery-sop.md", "utf8");
const scopeMatrixDoc = readFileSync("docs/service-scope-and-acceptance-matrix.md", "utf8");
const aiScopeTerms = [
  "SEO and AI search discoverability method",
  "query themes/sample count",
  "AI-answer observation log",
  "prioritized content/technical backlog"
];
if (!aiScopeTerms.every((term) => proposalWebsiteSection.includes(term)) ||
    !websiteEngagement.includes("scoped AI-answer observation") ||
    !websiteEngagement.includes("sample counts and evidence fields") ||
    !websiteSop.includes("distinguish cited, mentioned, not observed and not tested") ||
    !scopeMatrixDoc.includes("query themes/sample count, AI platforms and observation rounds") ||
    !scopeMatrixDoc.includes("ranking/citation guarantees")) {
  fail("SEO and AI discoverability must be explicitly scoped and consistently reflected in proposal, service catalogue, SOP and quotation matrix");
} else pass("SEO and AI discoverability scope is aligned across proposal, service catalogue, SOP and quotation matrix");

const discoveryGuide = readFileSync("docs/client-discovery-and-proposal-worksheet.md", "utf8");
const requiredDiscoverySections = [
  "20–30 分钟需求访谈流程",
  "四类服务的关键追问",
  "客户适配度与承接判断",
  "报价拆分方法（不填虚构单价）",
  "项目范围确认单（复制填写）",
  "开始条件",
  "未经客户书面许可"
];
if (!requiredDiscoverySections.every((section) => discoveryGuide.includes(section))) {
  fail("Client discovery guide must include qualification, measurable scoping, commercial safeguards and approval gates");
} else pass("Client discovery guide includes qualification, proposal and project-start safeguards");

const proposalTemplate = readFileSync("docs/client-proposal-template.md", "utf8");
const proposalSections = [
  "工作范围与数量 / Scope and quantities",
  "交付计划与里程碑 / Delivery plan and milestones",
  "客户需提供的资料与责任 / Client inputs and responsibilities",
  "验收标准 / Acceptance criteria",
  "费用与商务条件 / Fees and commercial terms",
  "明确排除项与结果边界 / Exclusions and outcome boundaries",
  "变更控制 / Change control",
  "项目启动确认 / Project commencement confirmation",
  "本模板本身不替代正式合同"
];
if (!proposalSections.every((section) => proposalTemplate.includes(section))) {
  fail("Bilingual proposal template is missing scope, acceptance, commercial or approval safeguards");
} else pass("Bilingual proposal template includes scope, acceptance, fees, exclusions and approval gates");


const descriptionMatch = html.match(/<meta name="description" content="([^"]+)"/i);
const ogDescriptionMatch = html.match(/<meta property="og:description" content="([^"]+)"/i);
const twitterDescriptionMatch = html.match(/<meta name="twitter:description" content="([^"]+)"/i);
const descriptions = [descriptionMatch?.[1], ogDescriptionMatch?.[1], twitterDescriptionMatch?.[1]].filter(Boolean).map((value) => value.toLowerCase());
if (descriptions.length !== 3 ||
    descriptions.some((value) => !value.includes("ai search visibility")) ||
    !descriptions[0].includes("not a supplier database") ||
    !descriptions[1].includes("overseas market and buyer research") ||
    !descriptions[2].includes("overseas market and buyer research")) {
  fail("Search and social descriptions must consistently describe the approved services, including AI search visibility");
} else pass("Search, Open Graph and social descriptions consistently describe the approved services");

const homepageClaimChecks = [
  ["structured for search-engine and AI-assisted discoverability", "NOMI GLOBAL"],
  ["Review timelines and decisions are controlled by that body", "certification"],
  ["Where ongoing support is included", "ongoing support"],
  ["where included in the agreed scope", "scope"],
  ["有利于搜索引擎与 AI 搜索发现", "Chinese hero"],
  ["审查时间和最终决定由该机构控制", "Chinese certification"],
  ["仅在项目包含持续支持时", "Chinese ongoing support"]
];
if (!homepageClaimChecks.every(([phrase]) => html.includes(phrase)) ||
    html.includes("findable by search engines and AI assistants") ||
    html.includes("complete and on schedule") ||
    html.includes("We close the gaps that block inquiries") ||
    html.includes("We support live inquiries")) {
  fail("Homepage claims must reflect scoped delivery, independent certification decisions and non-guaranteed discoverability");
} else pass("Homepage claims align with scoped delivery and independent third-party boundaries");

const releaseGuardExternalHrefs = [...html.matchAll(/(?:href|src)=["'](https?:\/\/[^"']+)["']/gi)].map((match) => match[1]);
const releaseGuardInsecureExternalHrefs = releaseGuardExternalHrefs.filter((url) => url.startsWith("http://"));
if (releaseGuardInsecureExternalHrefs.length) {
  fail("External resources and links must use HTTPS: " + releaseGuardInsecureExternalHrefs.join(", "));
} else pass("External links and resources use HTTPS");

const releaseGuardRemoteScripts = [...html.matchAll(/<script\b([^>]*)>/gi)]
  .filter((match) => /\bsrc=["']https?:\/\//i.test(match[1]));
const releaseGuardRemoteStylesheets = [...html.matchAll(/<link\b([^>]*)>/gi)]
  .filter((match) => /\brel=["'][^"']*stylesheet/i.test(match[1]) && /\bhref=["']https?:\/\//i.test(match[1]));
if (releaseGuardRemoteScripts.length || releaseGuardRemoteStylesheets.length) {
  fail("The public landing page must not silently load third-party scripts or stylesheets");
} else pass("No third-party scripts or stylesheets are loaded");

const releaseGuardMainLandmarks = [...html.matchAll(/<main\b/gi)].length;
const releaseGuardH1Count = [...html.matchAll(/<h1\b/gi)].length;
const releaseGuardSkipLink = /<a\b[^>]*class=["'][^"']*\bskip\b[^"']*["'][^>]*href=["']#main["']/i.test(html) ||
  /<a\b[^>]*href=["']#main["'][^>]*class=["'][^"']*\bskip\b[^"']*["']/i.test(html);
if (releaseGuardMainLandmarks !== 1 || releaseGuardH1Count !== 1 || !releaseGuardSkipLink) {
  fail("Page must have one main landmark, one primary heading and a skip link to main content");
} else pass("Primary landmark, heading and skip navigation are present");

const releaseGuardControlledIds = [...html.matchAll(/aria-controls=["']([^"']+)["']/gi)].map((match) => match[1]);
const releaseGuardMissingControlledTargets = [...new Set(releaseGuardControlledIds.filter((id) => !idSet.has(id)))];
if (releaseGuardMissingControlledTargets.length) {
  fail("aria-controls references missing elements: " + releaseGuardMissingControlledTargets.join(", "));
} else pass("aria-controls references resolve");

const releaseGuardViewportMeta = /<meta\s+name=["']viewport["']\s+content=["'][^"']*width=device-width/i.test(html);
const releaseGuardReducedMotion = /@media\s*\(prefers-reduced-motion:\s*reduce\)/i.test(html);
const releaseGuardResponsiveBreakpoints = [...html.matchAll(/@media\s*\(max-width:\s*(\d+)px\)/gi)].map((match) => Number(match[1]));
if (!releaseGuardViewportMeta || !releaseGuardReducedMotion || !releaseGuardResponsiveBreakpoints.some((width) => width <= 600)) {
  fail("Responsive viewport, mobile breakpoint and reduced-motion support are required");
} else pass("Viewport, mobile breakpoint and reduced-motion support are present");

const releaseGuardInquiryFormTag = html.match(/<form\b([^>]*)id=["']inquiryForm["']([^>]*)>/i);
const releaseGuardInquiryFormHasAction = releaseGuardInquiryFormTag && /\baction\s*=/i.test(releaseGuardInquiryFormTag[0]);
const releaseGuardInquiryFormUsesLocalClick = /prepareBtn\.addEventListener\(["']click["']/.test(html);
const releaseGuardPrepareButtonIsNonSubmit = /<button\b(?=[^>]*\bid=["']prepareInquiryBtn["'])(?=[^>]*\btype=["']button["'])[^>]*>/i.test(html);
if (!releaseGuardInquiryFormTag || releaseGuardInquiryFormHasAction ||
    !releaseGuardInquiryFormUsesLocalClick || !releaseGuardPrepareButtonIsNonSubmit) {
  fail("Inquiry form must remain local-only and use a non-submitting JavaScript-only preparation control");
} else pass("Inquiry form remains local-only and has no native submit path");

const workflowConfig = readFileSync(".github/workflows/site-check.yml", "utf8");
if (!workflowConfig.includes("actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1") ||
    !workflowConfig.includes("actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce") ||
    !workflowConfig.includes("node-version: 24") ||
    !workflowConfig.includes("package-manager-cache: false") ||
    workflowConfig.includes("actions/checkout@v4") ||
    workflowConfig.includes("actions/setup-node@v4")) {
  fail("CI must pin Node 24-compatible official actions to verified immutable SHAs");
} else pass("CI uses immutable Node 24-compatible official action pins");

const localizedRouteHtml = readFileSync("zh.html", "utf8");
const bilingualLaunchChecklist = readFileSync("docs/website-launch-qa-checklist.md", "utf8");
if (!localizedRouteHtml.startsWith('<!DOCTYPE html>\n<html lang="zh-CN">') ||
    !localizedRouteHtml.includes('<title>NOMI GLOBAL｜中国制造企业出海增长服务</title>') ||
    !localizedRouteHtml.includes('name="description" content="NOMI GLOBAL 为中国制造企业') ||
    !localizedRouteHtml.includes('property="og:locale" content="zh_CN"') ||
    !localizedRouteHtml.includes('href="./index.html" lang="en">English page</a>') ||
    localizedRouteHtml.includes("Help China manufacturers build a practical path") ||
    !localizedRouteHtml.includes("帮助中国制造企业建立可执行的出海增长路径。") ||
    localizedRouteHtml.includes('id="langToggle"') ||
    localizedRouteHtml.includes("var ZH =") ||
    localizedRouteHtml.includes("function applyLang") ||
    localizedRouteHtml.includes("data-i18n=") ||
    !localizedRouteHtml.includes('var lang = "zh";') ||
    !localizedRouteHtml.includes("function t(en, zh)")) {
  fail("Standalone Chinese route must expose Chinese language metadata and a route back to English");
} else pass("Standalone Chinese route has localized metadata and cross-language navigation");

if (!bilingualLaunchChecklist.includes('lang="zh-CN"') ||
    !bilingualLaunchChecklist.includes("Chinese search/social descriptions") ||
    !bilingualLaunchChecklist.includes("reciprocal hreflang links are added") ||
    !bilingualLaunchChecklist.includes("With JavaScript disabled, the Chinese route")) {
  fail("Launch QA checklist must test both language routes and domain-dependent hreflang setup");
} else pass("Launch QA checklist covers both language routes and domain-dependent SEO links");



// Run structural checks against both published routes. The generated Chinese page
// is independently crawlable HTML and must not inherit untested markup regressions.
function validateRoute(routeHtml, routeName, expectedLang) {
  const routeFail = (message) => fail(routeName + ": " + message);
  const routePass = (message) => pass(routeName + ": " + message);
  const ids = [...routeHtml.matchAll(/\bid=["']([^"']+)["']/gi)].map((m) => m[1]);
  const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  if (duplicates.length) routeFail("duplicate IDs: " + duplicates.join(", "));
  else routePass("IDs are unique (" + ids.length + ")");
  const idSet = new Set(ids);
  const anchors = [...routeHtml.matchAll(/\bhref=["']#([^"']+)["']/gi)].map((m) => m[1]);
  const brokenAnchors = [...new Set(anchors.filter((id) => !idSet.has(id)))];
  if (brokenAnchors.length) routeFail("broken in-page links: " + brokenAnchors.join(", "));
  else routePass("in-page links resolve (" + anchors.length + ")");
  const ariaRefs = [...routeHtml.matchAll(/\baria-(?:controls|describedby|labelledby)=["']([^"']+)["']/gi)]
    .flatMap((m) => m[1].trim().split(/\s+/));
  const brokenAria = [...new Set(ariaRefs.filter((id) => !idSet.has(id)))];
  if (brokenAria.length) routeFail("unresolved ARIA references: " + brokenAria.join(", "));
  else routePass("ARIA references resolve");
  const missingAlt = [...routeHtml.matchAll(/<img\b([^>]*)>/gi)].filter((m) => !/\balt\s*=/.test(m[1]));
  if (missingAlt.length) routeFail("images missing alt attributes (" + missingAlt.length + ")");
  else routePass("all images have alt attributes");
  const buttons = [...routeHtml.matchAll(/<button\b([^>]*)>/gi)];
  if (buttons.some((m) => !/\btype\s*=/.test(m[1]))) routeFail("button missing explicit type");
  else routePass("all buttons declare explicit type");
  const blankLinks = [...routeHtml.matchAll(/<a\b[^>]*target=["']_blank["'][^>]*>/gi)].map((m) => m[0]);
  if (blankLinks.some((tag) => !/\brel=["'][^"']*noopener/i.test(tag))) routeFail("new-tab link missing rel=noopener");
  else routePass("new-tab links isolate the opener");
  const links = [...routeHtml.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
  const unnamed = links.filter((m) => !m[2].replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;/g, " ").trim() &&
    !/\baria-label=/i.test(m[1]) && !/\baria-labelledby=/i.test(m[1]));
  if (unnamed.length) routeFail("links lack visible or accessible names (" + unnamed.length + ")");
  else routePass("all links have accessible names");
  const mainCount = [...routeHtml.matchAll(/<main\b/gi)].length;
  const h1Count = [...routeHtml.matchAll(/<h1\b/gi)].length;
  const skip = /<a\b[^>]*class=["'][^"']*\bskip\b[^"']*["'][^>]*href=["']#main["']/i.test(routeHtml) ||
    /<a\b[^>]*href=["']#main["'][^>]*class=["'][^"']*\bskip\b[^"']*["']/i.test(routeHtml);
  if (mainCount !== 1 || h1Count !== 1 || !skip) routeFail("requires one main, one h1 and a skip link");
  else routePass("main landmark, primary heading and skip link are present");
  const lang = routeHtml.match(/<html\b[^>]*\blang=["']([^"']+)["']/i)?.[1];
  if (lang !== expectedLang) routeFail("expected lang=" + expectedLang + ", found " + (lang || "missing"));
  else routePass("document language is " + expectedLang);
  const formStart = routeHtml.indexOf('id="inquiryForm"');
  const formEnd = routeHtml.indexOf("</form>", formStart);
  const form = formStart >= 0 && formEnd > formStart ? routeHtml.slice(formStart, formEnd) : "";
  const labelFor = new Set([...form.matchAll(/<label\b[^>]*for=["']([^"']+)["']/gi)].map((m) => m[1]));
  const controls = [...form.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)];
  const unlabelled = controls.filter((m) => {
    const attrs = m[2];
    if (/\btype=["']hidden["']/i.test(attrs) || /\baria-label(?:ledby)?=["']/i.test(attrs)) return false;
    const id = (attrs.match(/\bid=["']([^"']+)["']/i) || [])[1];
    if (!id || labelFor.has(id)) return false;
    const before = form.slice(0, m.index);
    return !(before.lastIndexOf("<label") > before.lastIndexOf("</label>"));
  });
  if (!form || unlabelled.length) routeFail("form controls lack associated labels (" + unlabelled.length + ")");
  else routePass("form controls have associated labels");
  const insecure = [...routeHtml.matchAll(/(?:href|src)=["'](http:\/\/[^"']+)["']/gi)].map((m) => m[1]);
  if (insecure.length) routeFail("insecure external URLs: " + insecure.join(", "));
  else routePass("external URLs use HTTPS");
  if (/<script\b[^>]*\bsrc=["']https?:\/\//i.test(routeHtml) ||
      /<link\b[^>]*\brel=["'][^"']*stylesheet[^>]*\bhref=["']https?:\/\//i.test(routeHtml)) {
    routeFail("unexpected third-party script or stylesheet");
  } else routePass("no third-party script or stylesheet");
}
validateRoute(html, "English route", "en");
validateRoute(localizedRouteHtml, "Chinese route", "zh-CN");


function validateTextContrast(routeHtml, routeName) {
  const getColor = (name) => {
    const match = routeHtml.match(new RegExp("--" + name + "\\s*:\\s*(#[0-9a-f]{6})", "i"));
    return match ? match[1] : null;
  };
  const luminance = (hex) => {
    const rgb = hex.slice(1).match(/.{2}/g).map((part) => parseInt(part, 16) / 255);
    const linear = rgb.map((channel) => channel <= 0.04045
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4));
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  };
  const ratio = (foreground, background) => {
    const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };
  const pairs = [
    ["ink", "cream", 4.5, "body text on page background"],
    ["ink-soft", "cream", 4.5, "muted text on page background"],
    ["ink-soft", "cream-2", 4.5, "muted text on alternate section background"],
    ["lime-deep", "cream", 4.5, "section kicker text on page background"],
    ["lime-deep", "cream-2", 4.5, "section kicker text on alternate section background"],
    ["navy", "white", 4.5, "headings on white cards"],
    ["navy-700", "cream", 4.5, "links on page background"],
    ["navy-700", "cream-2", 4.5, "links on alternate section background"],
    ["lime", "navy", 4.5, "lime text on navy surfaces"]
  ];
  const failures = [];
  for (const [foregroundName, backgroundName, minimum, label] of pairs) {
    const foreground = getColor(foregroundName);
    const background = getColor(backgroundName);
    if (!foreground || !background || ratio(foreground, background) < minimum) {
      failures.push(label + " (minimum " + minimum + ":1)");
    }
  }
  for (const backgroundName of ["cream", "cream-2"]) {
    const foreground = getColor("lime-deep");
    const background = getColor(backgroundName);
    if (!foreground || !background || ratio(foreground, background) < 3) {
      failures.push("visible focus outline against " + backgroundName + " (minimum 3:1)");
    }
  }
  if (!routeHtml.includes(".skip:focus-visible,.site-header :focus-visible,.hero :focus-visible,.site-footer :focus-visible{outline-color:var(--lime)}")) {
    failures.push("dark-surface focus outlines must switch to the high-contrast lime token");
  }
  if (failures.length) fail(routeName + ": WCAG contrast failures: " + failures.join("; "));
  else pass(routeName + ": primary text and focus colors meet WCAG AA contrast thresholds");
}
validateTextContrast(html, "English route");
validateTextContrast(localizedRouteHtml, "Chinese route");



function validateNoScriptFormSafety(routeHtml, routeName, expectedNotice) {
  const start = routeHtml.indexOf('id="inquiryForm"');
  const end = routeHtml.indexOf("</form>", start);
  const form = start >= 0 && end > start ? routeHtml.slice(start, end) : "";
  const prepare = form.match(/<button\b([^>]*)\bid=["']prepareInquiryBtn["'][^>]*>/i);
  const noNativeSubmit = !/<button\b[^>]*\btype=["']submit["']/i.test(form) &&
    !/\baction=["']/i.test(form) && !/\bmethod=["']/i.test(form);
  const noScriptNotice = routeHtml.match(/<noscript>([\s\S]*?)<\/noscript>/i)?.[1] || "";
  const clickHandler = routeHtml.includes('prepareBtn.addEventListener("click"');
  const submitHandler = routeHtml.includes('form.addEventListener("submit"');
  if (!form || !prepare || !/\btype=["']button["']/i.test(prepare[1]) ||
      !noNativeSubmit || !clickHandler || submitHandler ||
      !noScriptNotice.includes(expectedNotice)) {
    fail(routeName + ": inquiry form must not natively submit and must explain its JavaScript-only behavior");
  } else pass(routeName + ": no-script inquiry form cannot send field values through a native GET/POST submission");
}
validateNoScriptFormSafety(
  html,
  "English route",
  "JavaScript is disabled. This local form cannot prepare a summary, and no information will be submitted."
);
validateNoScriptFormSafety(
  localizedRouteHtml,
  "Chinese route",
  "当前浏览器未启用 JavaScript，无法生成本地咨询摘要；表单不会提交任何信息。"
);



const localizedSchemaMatch = localizedRouteHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
if (!localizedSchemaMatch) {
  fail("Chinese route is missing its JSON-LD organization schema");
} else {
  try {
    const localizedSchema = JSON.parse(localizedSchemaMatch[1]);
    const expectedTopics = ["海外工业市场研究", "国际 B2B 买家研究", "工业品经销商与渠道开发", "认证准备与合规文件", "出口网站建设", "搜索引擎优化", "AI 搜索可见度", "中国制造与 OEM/ODM"];
    const expectedServices = ["海外市场研究与机会情报", "国际买家、经销商与渠道研究", "认证准备与申请协调", "出口网站建设、SEO 与 AI 搜索可见度", "出口准备度评估"];
    const actualServices = localizedSchema.hasOfferCatalog?.itemListElement?.map((offer) => offer.itemOffered?.name) || [];
    if (localizedSchema.hasOfferCatalog?.name !== "NOMI GLOBAL 出海增长服务" ||
        !expectedTopics.every((topic) => localizedSchema.knowsAbout?.includes(topic)) ||
        expectedServices.length !== actualServices.length ||
        !expectedServices.every((service, index) => actualServices[index] === service)) {
      fail("Chinese route JSON-LD must localize industry topics and all five service names");
    } else pass("Chinese route JSON-LD uses Chinese industry topics and service names");
  } catch (error) {
    fail("Chinese route JSON-LD is invalid: " + error.message);
  }
}

if (process.exitCode) process.exit(1);
console.log("All site checks passed.");

import { readFileSync, writeFileSync } from "node:fs";

const source = readFileSync("index.html", "utf8");
const dictionaryMatch = source.match(/var ZH = (\{[\s\S]*?\n  \});/);
if (!dictionaryMatch) throw new Error("Could not find the Chinese translation dictionary");
const dictionaryJson = dictionaryMatch[1].replace(/,\s*}/g, "}");
const translations = JSON.parse(dictionaryJson);

const replacements = [
  ['<html lang="en">', '<html lang="zh-CN">'],
  ['<title>NOMI GLOBAL | Export Growth Services for China Manufacturers</title>', '<title>NOMI GLOBAL｜中国制造企业出海增长服务</title>'],
  ['<meta name="description" content="NOMI GLOBAL helps China manufacturers with overseas market and buyer research, certification-readiness coordination, bilingual export websites, technical SEO and AI search visibility, and export-readiness assessments. NOMI GLOBAL is a services provider, not a supplier database.">', '<meta name="description" content="NOMI GLOBAL 为中国制造企业提供海外市场与买家研究、认证准备协调、双语出口网站建设、技术 SEO 与 AI 搜索可见度服务，以及出口准备度评估。NOMI GLOBAL 是服务机构，不是供应商数据库。">'],
  ['<meta property="og:title" content="NOMI GLOBAL | Export Growth Services for China Manufacturers">', '<meta property="og:title" content="NOMI GLOBAL｜中国制造企业出海增长服务">'],
  ['<meta property="og:description" content="Overseas market and buyer research, certification-readiness coordination, bilingual export websites, technical SEO and AI search visibility, and export-readiness assessments for China manufacturers.">', '<meta property="og:description" content="为中国制造企业提供海外市场与买家研究、认证准备协调、双语出口网站建设、技术 SEO、AI 搜索可见度及出口准备度评估。">'],
  ['<meta property="og:locale" content="en_US">', '<meta property="og:locale" content="zh_CN">'],
  ['<meta property="og:locale:alternate" content="zh_CN">', '<meta property="og:locale:alternate" content="en_US">'],
  ['<meta name="twitter:title" content="NOMI GLOBAL | Export Growth Services for China Manufacturers">', '<meta name="twitter:title" content="NOMI GLOBAL｜中国制造企业出海增长服务">'],
  ['<meta name="twitter:description" content="Overseas market and buyer research, certification-readiness coordination, bilingual export websites, technical SEO and AI search visibility, and export-readiness assessments for China manufacturers.">', '<meta name="twitter:description" content="为中国制造企业提供海外市场与买家研究、认证准备协调、双语出口网站建设、技术 SEO、AI 搜索可见度及出口准备度评估。">'],
  ['"description": "Export growth services for China-based manufacturers, including overseas market research, buyer and distributor research, certification readiness coordination, export website development, SEO, AI search visibility and export readiness assessments.",', '"description": "为中国制造企业提供海外市场与买家研究、认证准备协调、出口网站建设、SEO、AI 搜索可见度及出口准备度评估。",'],
  ['<a class="lang-route-link" href="./zh.html" lang="zh-CN">中文页面</a>', '<a class="lang-route-link" href="./index.html" lang="en">English page</a>'],
  ['<button class="lang-toggle" id="langToggle" type="button" aria-label="Switch language to Chinese">中文</button>', ''],
  ['var lang = "en";', 'var lang = "zh";'],
  ['  langBtn.addEventListener("click", function(){ applyLang(lang === "en" ? "zh" : "en"); });\n', '']
];

let output = source;
for (const [before, after] of replacements) {
  const occurrences = output.split(before).length - 1;
  if (occurrences !== 1) {
    throw new Error("Expected exactly one source marker (" + occurrences + "): " + before.slice(0, 100));
  }
  output = output.replace(before, after);
}

const escapeAttribute = (value) => String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const setAttribute = (tag, name, value) => {
  const pattern = new RegExp("\\b" + name + "=(\"[^\"]*\"|'[^']*')");
  if (!pattern.test(tag)) throw new Error("Missing " + name + " attribute while localizing Chinese page");
  return tag.replace(pattern, name + '="' + escapeAttribute(value) + '"');
};

output = output.replace(/<([a-z][\w:-]*)\b([^>]*\bdata-i18n=["']([^"']+)["'][^>]*)>([\s\S]*?)<\/\1>/gi,
  (whole, tagName, attributes, key) => {
    if (!Object.prototype.hasOwnProperty.call(translations, key)) {
      throw new Error("Missing Chinese translation for " + key);
    }
    return "<" + tagName + attributes + ">" + translations[key] + "</" + tagName + ">";
  });

output = output.replace(/<([a-z][\w:-]*)\b([^>]*\bdata-i18n-aria=["']([^"']+)["'][^>]*)>/gi,
  (whole, tagName, attributes, key) => {
    if (!Object.prototype.hasOwnProperty.call(translations, key)) {
      throw new Error("Missing Chinese aria-label translation for " + key);
    }
    return "<" + tagName + setAttribute(attributes, "aria-label", translations[key]) + ">";
  });

output = output.replace(/<([a-z][\w:-]*)\b([^>]*\bdata-i18n-ph=["']([^"']+)["'][^>]*)>/gi,
  (whole, tagName, attributes, key) => {
    if (!Object.prototype.hasOwnProperty.call(translations, key)) {
      throw new Error("Missing Chinese placeholder translation for " + key);
    }
    return "<" + tagName + setAttribute(attributes, "placeholder", translations[key]) + ">";
  });

const languageRuntimeStart = output.indexOf("  var ZH = {");
const mobileNavigationStart = output.indexOf("  /* ---------------- Mobile navigation ---------------- */", languageRuntimeStart);
if (languageRuntimeStart < 0 || mobileNavigationStart < 0) {
  throw new Error("Could not isolate the client-side language runtime for the Chinese route");
}
output = output.slice(0, languageRuntimeStart) + '  var lang = "zh";\n\n' + output.slice(mobileNavigationStart);
output = output.replace(/\sdata-i18n(?:-aria|-ph)?=["'][^"']*["']/g, "");

// Localize the JSON-LD organization data for the Chinese route.
const schemaMatch = output.match(/<script type="application\\/ld\\+json">([\\s\\S]*?)<\\/script>/);
if (!schemaMatch) throw new Error("Missing JSON-LD organization schema");
const schema = JSON.parse(schemaMatch[1]);
schema.knowsAbout = ["海外工业市场研究", "国际 B2B 买家研究", "工业品经销商与渠道开发", "认证准备与合规文件", "出口网站建设", "搜索引擎优化", "AI 搜索可见度", "中国制造与 OEM/ODM"];
schema.hasOfferCatalog.name = "NOMI GLOBAL 出海增长服务";
const localizedNames = ["海外市场研究与机会情报", "国际买家、经销商与渠道研究", "认证准备与申请协调", "出口网站建设、SEO 与 AI 搜索可见度", "出口准备度评估"];
if (!Array.isArray(schema.hasOfferCatalog.itemListElement) || schema.hasOfferCatalog.itemListElement.length !== localizedNames.length) throw new Error("Unexpected offer catalog structure");
schema.hasOfferCatalog.itemListElement.forEach((offer, index) => { offer.itemOffered.name = localizedNames[index]; });
output = output.replace(schemaMatch[0], '<script type="application/ld+json">\\n' + JSON.stringify(schema, null, 2) + '\\n</script>');

if (output.includes('id="langToggle"') || output.includes("var ZH =") || output.includes("function applyLang") || output.includes("data-i18n=")) {
  throw new Error("Chinese route must use the explicit English route link, not an inert language toggle");
}
if (process.argv.includes("--write")) {
  writeFileSync("zh.html", output, "utf8");
  console.log("Generated statically translated zh.html from index.html");
} else {
  const existing = readFileSync("zh.html", "utf8");
  if (existing !== output) {
    console.error("zh.html is stale. Run: node scripts/build-zh-page.mjs --write");
    process.exit(1);
  }
  console.log("Chinese page is synchronized and its content is pre-rendered");
}

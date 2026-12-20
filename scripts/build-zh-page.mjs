import { readFileSync, writeFileSync } from "node:fs";

const source = readFileSync("index.html", "utf8");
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
  ['<button class="lang-toggle" id="langToggle" type="button" aria-label="Switch language to Chinese">中文</button>', '<button class="lang-toggle" id="langToggle" type="button" aria-label="切换语言为英文">English</button>'],
  ['var lang = "en";', 'var lang = "zh";'],
  ['langBtn.addEventListener("click", function(){ applyLang(lang === "en" ? "zh" : "en"); });', 'langBtn.addEventListener("click", function(){ applyLang(lang === "en" ? "zh" : "en"); });\n  applyLang("zh");']
];

let output = source;
for (const [before, after] of replacements) {
  const occurrences = output.split(before).length - 1;
  if (occurrences !== 1) {
    throw new Error("Expected exactly one source marker (" + occurrences + "): " + before.slice(0, 100));
  }
  output = output.replace(before, after);
}

if (process.argv.includes("--write")) {
  writeFileSync("zh.html", output, "utf8");
  console.log("Generated zh.html from index.html");
} else {
  const existing = readFileSync("zh.html", "utf8");
  if (existing !== output) {
    console.error("zh.html is stale. Run: node scripts/build-zh-page.mjs --write");
    process.exit(1);
  }
  console.log("Chinese page is synchronized with the English source");
}

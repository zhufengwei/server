import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { PRODUCT_LINES, validateSubject } from "../intake/contract.mjs";
import { extractJsonBlock, normalizeEmailEnvelope, parseInboundEmail } from "../intake/parser.mjs";
import { ingestEmail, queryRecords, replayQuarantine } from "../intake/service.mjs";
import { createIntakeServer, assertServerAuthConfig, isLoopbackHost } from "../intake/server.mjs";
import { createSqliteStore } from "../intake/store.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = path.join(ROOT, "intake", "fixtures");

function loadFixture(name) {
  return JSON.parse(readFileSync(path.join(FIXTURES, name), "utf8"));
}

let sequence = 0;
function nextMessageId(prefix = "synthetic") {
  sequence += 1;
  return `<${prefix}-${sequence}-${process.pid}@example.test>`;
}

function customer(overrides = {}) {
  return {
    record_type: "customer",
    company: "Example Buyer GmbH (Synthetic)",
    country: "德国",
    contact_name: "Synthetic Buyer Contact",
    email: "buyer@example-buyer.example",
    website: "https://example-buyer.example",
    demand: "Synthetic demand for solar mounting brackets",
    product_line: "光伏配件",
    source_url: "https://example-buyer.example/rfq/1001",
    record_date: "2026-12-20",
    confidence: 0.85,
    verification_status: "已核实",
    outreach_eligible: true,
    evidence: "Synthetic fixture: buyer requested mounting brackets",
    ...overrides,
  };
}

function supplier(overrides = {}) {
  return {
    record_type: "supplier",
    company: "Example Precision Factory (Synthetic)",
    country: "中国",
    contact_name: "Synthetic Factory Contact",
    email: "sales@example-factory.example",
    website: "https://example-factory.example",
    demand: "Synthetic supply capability for custom CNC parts",
    product_line: "定制机床加工",
    source_url: "https://example-factory.example/catalog/2001",
    record_date: "2026-12-19",
    confidence: 0.8,
    verification_status: "已核实",
    outreach_eligible: false,
    evidence: "Synthetic fixture: supplier capability page",
    ...overrides,
  };
}

function procurementSignal(overrides = {}) {
  return {
    record_type: "procurement_signal",
    company: "",
    country: "意大利",
    contact_name: "",
    email: "",
    website: "",
    demand: "Synthetic anonymous demand for connectors and cables",
    product_line: "光伏配件",
    source_url: "https://example-leads.example/signals/3001",
    record_date: "2026-12-18",
    confidence: 0.4,
    verification_status: "待核实",
    outreach_eligible: false,
    evidence: "Synthetic fixture: anonymous request without company or contact",
    ...overrides,
  };
}

function dataSource(overrides = {}) {
  return {
    record_type: "data_source",
    company: "Example Solar Leads Directory (Synthetic)",
    country: "",
    contact_name: "",
    email: "",
    website: "https://example-leads.example/directory",
    demand: "Synthetic fixture: publicly accessible directory used for test data",
    product_line: "光伏配件",
    source_url: "https://example-leads.example/directory",
    record_date: "",
    confidence: 0.7,
    verification_status: "已核实",
    outreach_eligible: false,
    evidence: "Synthetic fixture: test data source",
    ...overrides,
  };
}

function makeEnvelope(records, options = {}) {
  const document = {
    schema_version: options.schema_version ?? "1.0",
    data_date: options.data_date ?? "2026-12-21",
    email_summary: options.email_summary ?? "合成测试摘要：用于自动化验证。",
    records,
  };
  const bodyText =
    options.textPlain ??
    `合成测试邮件（非真实商机）。\n\n\`\`\`json\n${JSON.stringify(document, null, 2)}\n\`\`\`\n`;
  return {
    subject: options.subject ?? "五类产品海外商机数据｜2026-12-21",
    from: options.from ?? "NOMI Synthetic Research <synthetic-research@example.test>",
    to: options.to ?? "intake@example.test",
    date: options.date ?? "2026-12-21T03:00:00.000Z",
    messageId: options.messageId ?? nextMessageId(),
    textPlain: bodyText,
  };
}

function makeRawEnvelope(bodyText, options = {}) {
  return {
    subject: options.subject ?? "五类产品海外商机数据｜2026-12-21",
    from: options.from ?? "NOMI Synthetic Research <synthetic-research@example.test>",
    to: options.to ?? "intake@example.test",
    date: options.date ?? "2026-12-21T03:00:00.000Z",
    messageId: options.messageId ?? nextMessageId("raw"),
    textPlain: bodyText,
  };
}

function assertErrorCode(result, code) {
  assert.ok(
    result.errors.some((error) => error.code === code),
    `Expected error code ${code}, got: ${JSON.stringify(result.errors)}`,
  );
}

test("valid mixed fixture classifies and stores four categories separately", () => {
  const store = createSqliteStore(":memory:");
  try {
    const result = ingestEmail(loadFixture("valid-mixed-email.json"), {
      store,
      now: "2026-12-21T03:10:00.000Z",
    });
    assert.equal(result.status, "accepted");
    assert.equal(result.counts.records.accepted, 4);
    assert.equal(result.counts.records.duplicate, 0);
    assert.equal(result.counts.records.rejected, 0);
    assert.deepEqual(store.countRecordsByCategory(), {
      china_supply: 1,
      data_source: 1,
      market_signal: 1,
      overseas_demand: 1,
    });
    assert.equal(queryRecords(store, { category: "overseas_demand" })[0].company, "Example Solar GmbH (Synthetic)");
    assert.equal(queryRecords(store, { category: "china_supply" })[0].company, "示例精密制造厂（合成）");
    assert.equal(queryRecords(store, { category: "market_signal" })[0].company, "");
    assert.equal(queryRecords(store, { category: "data_source" })[0].company, "Example Solar Leads Directory (Synthetic)");
    const storedCustomer = queryRecords(store, { category: "overseas_demand" })[0];
    assert.equal(storedCustomer.phone, "+49 30 0000000");
    assert.equal(storedCustomer.outreach_eligible, true);
    assert.ok(storedCustomer.source_url.startsWith("https://"));
    assert.ok(storedCustomer.evidence.includes("Synthetic fixture"));
    assert.equal(storedCustomer.collected_at, "2026-12-21T03:10:00.000Z");
    assert.equal(storedCustomer.observed_at, "2026-12-21T01:00:00.000Z");
    const supplierRecord = queryRecords(store, { category: "china_supply" })[0];
    assert.equal(supplierRecord.phone, "+86 000 00000000");
    const signal = queryRecords(store, { category: "market_signal" })[0];
    assert.equal(signal.phone, "");
    assert.equal(signal.outreach_eligible, false);
    assert.equal(signal.verification_status, "待核实");
    assert.equal(store.getSummary().messages.accepted, 1);
  } finally {
    store.close();
  }
});

test("supports both contract subjects and rejects malformed subjects or dates", () => {
  assert.equal(validateSubject("五类产品海外商机数据｜2026-12-21").ok, true);
  assert.equal(validateSubject("NOMI Daily Leads 2026-12-21").ok, true);
  assert.equal(validateSubject("NOMI Daily Leads 2026-02-31").error.code, "SUBJECT_DATE_INVALID");
  assert.equal(validateSubject("Daily Leads 2026-12-21").error.code, "SUBJECT_UNSUPPORTED");
  assert.equal(validateSubject("").error.code, "SUBJECT_EMPTY");

  const store = createSqliteStore(":memory:");
  try {
    for (const subject of ["五类产品海外商机数据｜2026-12-21", "NOMI Daily Leads 2026-12-21"]) {
      const result = ingestEmail(makeEnvelope([dataSource()], { subject, email_summary: "合成测试：主题格式验证。" }), {
        store,
      });
      assert.equal(result.status, "accepted", subject);
    }
    const bad = ingestEmail(
      makeEnvelope([dataSource()], { subject: "NOMI Daily Leads 2026-02-31", email_summary: "合成测试：非法日期。" }),
      { store },
    );
    assert.equal(bad.status, "quarantined");
    assertErrorCode(bad, "SUBJECT_DATE_INVALID");
  } finally {
    store.close();
  }
});

test("accepts all seven product lines and rejects an invalid enum value", () => {
  const store = createSqliteStore(":memory:");
  try {
    const records = PRODUCT_LINES.map((productLine, index) =>
      customer({
        company: `Example Product Line Buyer ${index} (Synthetic)`,
        email: `buyer${index}@example-buyer.example`,
        website: `https://buyer-${index}.example-buyer.example`,
        source_url: `https://buyer-${index}.example-buyer.example/rfq/${index}`,
        product_line: productLine,
      }),
    );
    const result = ingestEmail(makeEnvelope(records, { email_summary: "合成测试：七项产品线枚举。" }), {
      store,
    });
    assert.equal(result.status, "accepted");
    assert.equal(result.counts.records.accepted, 7);
    for (const productLine of PRODUCT_LINES) {
      const found = queryRecords(store, { product_line: productLine });
      assert.equal(found.length, 1, productLine);
      assert.equal(found[0].product_line, productLine);
    }

    const invalid = ingestEmail(
      makeEnvelope([customer({ company: "Bad Enum Buyer (Synthetic)", product_line: "未知产品线" })], {
        email_summary: "合成测试：非法产品线。",
      }),
      { store },
    );
    assert.equal(invalid.status, "quarantined");
    assertErrorCode(invalid, "PRODUCT_LINE_INVALID");
    assert.equal(store.getSummary().records.total, 7);
  } finally {
    store.close();
  }
});

test("anonymous or incomplete customers are rejected instead of entering customer category", () => {
  const cases = [
    {
      name: "anonymous (no company)",
      record: customer({
        company: "",
        contact_name: "",
        email: "",
        website: "",
        outreach_eligible: false,
      }),
      expected: "ANONYMOUS_MUST_BE_PROCUREMENT_SIGNAL",
    },
    {
      name: "no contact channel",
      record: customer({ contact_name: "", email: "", website: "", outreach_eligible: false }),
      expected: "MISSING_CONTACT_MUST_BE_PROCUREMENT_SIGNAL",
    },
    {
      name: "low confidence",
      record: customer({ confidence: 0.4, outreach_eligible: false }),
      expected: "LOW_CONFIDENCE_MUST_BE_PROCUREMENT_SIGNAL",
    },
    {
      name: "unverified",
      record: customer({ verification_status: "待核实", outreach_eligible: false }),
      expected: "UNVERIFIED_MUST_BE_PROCUREMENT_SIGNAL",
    },
    {
      name: "outreach true below threshold",
      record: customer({ confidence: 0.65, outreach_eligible: true }),
      expected: "OUTREACH_ELIGIBLE_INVALID",
    },
  ];

  for (const item of cases) {
    const store = createSqliteStore(":memory:");
    try {
      const result = ingestEmail(makeEnvelope([item.record], { email_summary: "合成测试：无效客户。" }), {
        store,
      });
      assert.equal(result.status, "quarantined", item.name);
      assertErrorCode(result, item.expected);
      assert.equal(store.getSummary().records.total, 0, item.name);
      assert.equal(store.getSummary().quarantine.open, 1, item.name);
    } finally {
      store.close();
    }
  }

  const store = createSqliteStore(":memory:");
  try {
    const noEmailCustomer = customer({
      email: "",
      outreach_eligible: false,
    });
    const result = ingestEmail(makeEnvelope([noEmailCustomer], { email_summary: "合成测试：无邮箱客户。" }), {
      store,
    });
    assert.equal(result.status, "accepted");
    const stored = queryRecords(store, { category: "overseas_demand" })[0];
    assert.equal(stored.outreach_eligible, false);
    assert.equal(stored.email, "");
  } finally {
    store.close();
  }
});

test("optional phone is validated, stored, backward-compatible and can be a contact channel", () => {
  const store = createSqliteStore(":memory:");
  try {
    const legacySupplier = supplier({
      company: "Legacy No Phone Supplier (Synthetic)",
      email: "legacy@example-factory.example",
      website: "https://legacy.example-factory.example",
      source_url: "https://legacy.example-factory.example/catalog",
    });
    const legacyResult = ingestEmail(
      makeEnvelope([legacySupplier], { email_summary: "合成测试：旧邮件不含 phone 字段。" }),
      { store },
    );
    assert.equal(legacyResult.status, "accepted");
    const legacyStored = queryRecords(store, { category: "china_supply" }).find((record) =>
      record.company.startsWith("Legacy No Phone"),
    );
    assert.equal(legacyStored.phone, "");

    const phoneOnlySupplier = supplier({
      company: "Phone Only Factory (Synthetic)",
      contact_name: "",
      email: "",
      website: "",
      phone: "+86 755 00000000",
      source_url: "https://example-factory.example/phone-only",
    });
    const phoneOnlyCustomer = customer({
      company: "Phone Only Buyer (Synthetic)",
      email: "",
      phone: "+49 30 0000000",
      outreach_eligible: false,
    });
    const phoneResult = ingestEmail(
      makeEnvelope([phoneOnlySupplier, phoneOnlyCustomer], {
        email_summary: "合成测试：仅公开电话的联系方式应可入库。",
      }),
      { store },
    );
    assert.equal(phoneResult.status, "accepted");
    const storedSupplier = queryRecords(store, { category: "china_supply" }).find(
      (record) => record.company === "Phone Only Factory (Synthetic)",
    );
    assert.equal(storedSupplier.phone, "+86 755 00000000");
    const storedCustomer = queryRecords(store, { category: "overseas_demand" })[0];
    assert.equal(storedCustomer.phone, "+49 30 0000000");
    assert.equal(storedCustomer.outreach_eligible, false);

    const invalidCases = [
      ["phone contains label text", supplier({ phone: "WhatsApp +86 151 6777 7322" }), "PHONE_INVALID", "records[0].phone"],
      ["phone too short", supplier({ phone: "123" }), "PHONE_INVALID", "records[0].phone"],
      ["phone wrong type", supplier({ phone: 8613800000000 }), "FIELD_TYPE_INVALID", "records[0].phone"],
      ["data source phone must be empty", dataSource({ phone: "+86 10 00000000" }), "DATA_SOURCE_CONTACT_MUST_BE_EMPTY", "records[0].contact_name"],
    ];
    for (const [name, record, code, pathValue] of invalidCases) {
      const badStore = createSqliteStore(":memory:");
      try {
        const result = ingestEmail(makeEnvelope([record], { email_summary: "合成测试：非法电话校验。" }), {
          store: badStore,
        });
        assert.equal(result.status, "quarantined", name);
        const error = result.errors.find((item) => item.code === code);
        assert.ok(error, `${name}: expected ${code}, got ${JSON.stringify(result.errors)}`);
        assert.equal(error.path, pathValue, name);
      } finally {
        badStore.close();
      }
    }
  } finally {
    store.close();
  }
});

test("structural and semantic validation returns actionable errors", () => {
  const cases = [
    ["missing field", (() => { const { company, ...rest } = customer(); return rest; })(), "FIELD_MISSING", "records[0].company"],
    ["wrong confidence type", customer({ confidence: "0.9" }), "FIELD_TYPE_INVALID", "records[0].confidence"],
    ["confidence out of range", customer({ confidence: 1.5 }), "CONFIDENCE_OUT_OF_RANGE", "records[0].confidence"],
    ["invalid record date", customer({ record_date: "2026-13-40" }), "RECORD_DATE_INVALID", "records[0].record_date"],
    ["invalid website URL", customer({ website: "ftp://bad.example" }), "URL_INVALID", "records[0].website"],
    ["invalid source URL", customer({ source_url: "not-a-url" }), "SOURCE_URL_INVALID", "records[0].source_url"],
    ["google redirect URL", customer({ source_url: "https://www.google.com/url?q=https://example.com/rfq" }), "SOURCE_URL_GOOGLE_REDIRECT", "records[0].source_url"],
    ["invalid verification status", customer({ verification_status: "匿名线索" }), "VERIFICATION_STATUS_INVALID", "records[0].verification_status"],
    ["invalid record type", customer({ record_type: "lead" }), "RECORD_TYPE_INVALID", "records[0].record_type"],
    ["data source with contact", dataSource({ contact_name: "Should Not Exist" }), "DATA_SOURCE_CONTACT_MUST_BE_EMPTY", "records[0].contact_name"],
    ["procurement signal verified", procurementSignal({ verification_status: "已核实" }), "PROCUREMENT_SIGNAL_MUST_BE_PENDING", "records[0].verification_status"],
    ["missing evidence", customer({ evidence: "" }), "EVIDENCE_REQUIRED", "records[0].evidence"],
    ["invalid email", customer({ email: "not-an-email", outreach_eligible: false }), "EMAIL_INVALID", "records[0].email"],
  ];

  for (const [name, record, code, pathValue] of cases) {
    const store = createSqliteStore(":memory:");
    try {
      const result = ingestEmail(makeEnvelope([record], { email_summary: "合成测试：字段校验。" }), { store });
      assert.equal(result.status, "quarantined", name);
      const error = result.errors.find((item) => item.code === code);
      assert.ok(error, `${name}: expected ${code}, got ${JSON.stringify(result.errors)}`);
      assert.equal(error.path, pathValue, name);
      assert.ok(error.message.length > 0, name);
      assert.equal(store.getSummary().records.total, 0, name);
    } finally {
      store.close();
    }
  }

  const store = createSqliteStore(":memory:");
  try {
    const notArray = ingestEmail(
      makeRawEnvelope("Report\n\n```json\n" + JSON.stringify({ schema_version: "1.0", data_date: "2026-12-21", email_summary: "合成测试。", records: {} }) + "\n```"),
      { store },
    );
    assert.equal(notArray.status, "quarantined");
    assertErrorCode(notArray, "RECORDS_NOT_ARRAY");

    const badSchema = ingestEmail(makeEnvelope([dataSource()], { schema_version: "2.0" }), { store });
    assertErrorCode(badSchema, "SCHEMA_VERSION_UNSUPPORTED");

    const badDate = ingestEmail(makeEnvelope([dataSource()], { data_date: "2026-02-30" }), { store });
    assertErrorCode(badDate, "DATA_DATE_INVALID");

    const longSummary = ingestEmail(makeEnvelope([dataSource()], { email_summary: "长".repeat(121) }), { store });
    assertErrorCode(longSummary, "EMAIL_SUMMARY_TOO_LONG");
  } finally {
    store.close();
  }
});

test("parses exactly one valid JSON code block and never extracts records from prose", () => {
  const missingStore = createSqliteStore(":memory:");
  let missing;
  try {
    missing = ingestEmail(
      makeRawEnvelope("说明文字里写了 company: Prose Fake Co，但没有任何 JSON 代码块。"),
      { store: missingStore },
    );
  } finally {
    missingStore.close();
  }
  assert.equal(missing.status, "quarantined");
  assertErrorCode(missing, "JSON_BLOCK_MISSING");

  const record = dataSource();
  const block = "```json\n" + JSON.stringify({ schema_version: "1.0", data_date: "2026-12-21", email_summary: "合成测试。", records: [record] }) + "\n```";
  const multiple = extractJsonBlock(`${block}\n\n${block}`);
  assert.equal(multiple.ok, false);
  assert.equal(multiple.error.code, "JSON_BLOCK_MULTIPLE");

  const malformed = extractJsonBlock("报告\n\n```json\n{\"schema_version\":\"1.0\"");
  assert.equal(malformed.ok, false);
  assert.equal(malformed.error.code, "JSON_BLOCK_MALFORMED");

  const invalidJson = extractJsonBlock("报告\n\n```json\n{not-json}\n```");
  assert.equal(invalidJson.ok, false);
  assert.equal(invalidJson.error.code, "JSON_INVALID");

  const notObject = extractJsonBlock("报告\n\n```json\n[1,2,3]\n```");
  assert.equal(notObject.ok, false);
  assert.equal(notObject.error.code, "JSON_NOT_OBJECT");

  const store = createSqliteStore(":memory:");
  try {
    const body = `报告里提到 Prose Fake Co 不应被提取。\n\n\`\`\`text\nThis is a non-JSON note in prose.\n\`\`\`\n\n${block}\n`;
    const result = ingestEmail(makeRawEnvelope(body), { store });
    assert.equal(result.status, "accepted");
    assert.equal(result.records.length, 1);
    assert.equal(store.getSummary().records.total, 1);
    assert.equal(queryRecords(store).some((item) => item.company.includes("Prose Fake Co")), false);
  } finally {
    store.close();
  }
});

test("duplicate delivery and cross-message record replay are idempotent", () => {
  const store = createSqliteStore(":memory:");
  try {
    const valid = loadFixture("valid-mixed-email.json");
    const first = ingestEmail(valid, { store, now: "2026-12-21T04:00:00.000Z" });
    assert.equal(first.status, "accepted");
    assert.equal(first.counts.records.accepted, 4);

    const second = ingestEmail(valid, { store, now: "2026-12-21T04:01:00.000Z" });
    assert.equal(second.status, "duplicate");
    assert.equal(second.counts.messages.duplicate, 1);
    assert.equal(second.counts.records.duplicate, 4);
    assert.equal(store.getSummary().records.total, 4);
    assert.equal(store.getSummary().messages.accepted, 1);

    const document = JSON.parse(valid.textPlain.match(/```json\n([\s\S]*?)```/)[1]);
    const replayedMessage = makeEnvelope(document.records, {
      email_summary: "合成测试：不同邮件重复记录。",
    });
    const result = ingestEmail(replayedMessage, { store, now: "2026-12-21T04:02:00.000Z" });
    assert.equal(result.status, "accepted");
    assert.equal(result.counts.records.accepted, 0);
    assert.equal(result.counts.records.duplicate, 4);
    assert.equal(store.getSummary().records.total, 4);
    assert.equal(store.getSummary().messages.accepted, 2);
  } finally {
    store.close();
  }
});

test("invalid mail is quarantined with reasons, retried, replayed and resolved", () => {
  const store = createSqliteStore(":memory:");
  try {
    const invalid = loadFixture("invalid-anonymous-customer-email.json");
    const corrected = loadFixture("corrected-procurement-signal-email.json");

    const first = ingestEmail(invalid, { store, now: "2026-12-21T05:00:00.000Z" });
    assert.equal(first.status, "quarantined");
    assert.ok(first.quarantine_id > 0);
    assert.equal(first.quarantine_attempts, 1);
    assertErrorCode(first, "ANONYMOUS_MUST_BE_PROCUREMENT_SIGNAL");
    assertErrorCode(first, "LOW_CONFIDENCE_MUST_BE_PROCUREMENT_SIGNAL");
    assertErrorCode(first, "OUTREACH_ELIGIBLE_INVALID");
    assert.equal(store.getSummary().records.total, 0);
    assert.equal(store.listQuarantine({ status: "open" }).length, 1);

    const duplicateInvalid = ingestEmail(invalid, { store, now: "2026-12-21T05:01:00.000Z" });
    assert.equal(duplicateInvalid.status, "quarantined");
    assert.equal(duplicateInvalid.quarantine_id, first.quarantine_id);
    assert.equal(duplicateInvalid.quarantine_attempts, 2);

    const retrySame = replayQuarantine(first.quarantine_id, { store, now: "2026-12-21T05:02:00.000Z" });
    assert.equal(retrySame.status, "quarantined");
    assert.equal(retrySame.quarantine_attempts, 3);

    const replayed = replayQuarantine(first.quarantine_id, {
      store,
      rawEmail: corrected,
      now: "2026-12-21T05:03:00.000Z",
    });
    assert.equal(replayed.status, "accepted");
    assert.equal(replayed.resolved_quarantine_id, first.quarantine_id);
    assert.equal(replayed.quarantine_status, "resolved");
    assert.equal(store.getSummary().records.total, 1);
    assert.equal(store.getSummary().quarantine.open, 0);
    assert.equal(store.getSummary().quarantine.resolved, 1);
    assert.equal(queryRecords(store, { category: "market_signal" }).length, 1);

    const duplicateCorrected = replayQuarantine(first.quarantine_id, {
      store,
      rawEmail: corrected,
      now: "2026-12-21T05:04:00.000Z",
    });
    assert.equal(duplicateCorrected.status, "duplicate");
    assert.equal(store.getSummary().records.total, 1);

    const missing = replayQuarantine(999999, { store });
    assert.equal(missing.status, "not_found");
    assert.equal(missing.error.code, "QUARANTINE_NOT_FOUND");

    const otherEnvelope = makeEnvelope([procurementSignal()], { messageId: nextMessageId("replay-override") });
    const secondInvalid = makeEnvelope([customer({ company: "", contact_name: "", email: "", website: "", outreach_eligible: false })]);
    const secondQuarantine = ingestEmail(secondInvalid, { store });
    assert.equal(secondQuarantine.status, "quarantined");
    const overrideReplay = replayQuarantine(secondQuarantine.quarantine_id, {
      store,
      rawEmail: otherEnvelope,
    });
    assert.equal(overrideReplay.status, "accepted");
    assert.equal(overrideReplay.resolved_quarantine_id, secondQuarantine.quarantine_id);
    assert.equal(store.getSummary().records.total, 2);
  } finally {
    store.close();
  }
});

test("query filters isolate category, country and product line", () => {
  const store = createSqliteStore(":memory:");
  try {
    const records = [
      customer({ company: "Germany Solar Buyer (Synthetic)", country: "德国", product_line: "光伏配件", email: "de@example-buyer.example", website: "https://de.example-buyer.example", source_url: "https://de.example-buyer.example/rfq" }),
      customer({ company: "US Heat Pump Buyer (Synthetic)", country: "美国", product_line: "热泵及配件", email: "us@example-buyer.example", website: "https://us.example-buyer.example", source_url: "https://us.example-buyer.example/rfq" }),
      supplier({ company: "China Storage Supplier (Synthetic)", country: "中国", product_line: "储能配套配件", source_url: "https://factory.example-factory.example/storage" }),
    ];
    const result = ingestEmail(makeEnvelope(records, { email_summary: "合成测试：查询隔离。" }), { store });
    assert.equal(result.status, "accepted");
    assert.equal(queryRecords(store, { category: "overseas_demand" }).length, 2);
    assert.equal(queryRecords(store, { category: "china_supply" }).length, 1);
    assert.equal(queryRecords(store, { country: "德国" }).length, 1);
    assert.equal(queryRecords(store, { country: "德国" })[0].company, "Germany Solar Buyer (Synthetic)");
    assert.equal(queryRecords(store, { product_line: "热泵及配件" }).length, 1);
    assert.equal(queryRecords(store, { category: "overseas_demand", country: "美国" }).length, 1);
    assert.equal(queryRecords(store, { category: "china_supply", country: "德国" }).length, 0);
    assert.equal(queryRecords(store, { record_type: "supplier" }).length, 1);
    assert.equal(queryRecords(store, { verification_status: "待核实" }).length, 0);
  } finally {
    store.close();
  }
});

test("Issue 59 real public sample fixture maps conservatively with provenance and category isolation", () => {
  const store = createSqliteStore(":memory:");
  try {
    const fixture = loadFixture("real-public-sample-2026-12-21.json");
    const result = ingestEmail(fixture, { store, now: "2026-12-21T08:00:00.000Z" });
    assert.equal(result.status, "accepted");
    assert.equal(result.counts.records.accepted, 27);
    assert.equal(store.getSummary().records.total, 27);
    assert.deepEqual(store.countRecordsByCategory(), {
      china_supply: 12,
      market_signal: 15,
    });
    assert.deepEqual(store.countRecordsByType(), {
      procurement_signal: 15,
      supplier: 12,
    });

    const all = queryRecords(store, { limit: 1000 });
    assert.equal(all.length, 27);
    for (const record of all) {
      assert.equal(record.outreach_eligible, false);
      assert.ok(record.source_url.startsWith("https://"));
      assert.ok(record.evidence.length > 0);
      assert.equal(record.observed_at, "2026-12-21T00:00:00.000Z");
      assert.equal(record.collected_at, "2026-12-21T08:00:00.000Z");
      assert.ok(PRODUCT_LINES.includes(record.product_line));
      if (record.record_type === "supplier") {
        assert.equal(record.category, "china_supply");
        assert.equal(record.country, "中国");
        assert.equal(record.verification_status, "已核实");
        assert.ok(record.email.length > 0);
      }
      if (record.record_type === "procurement_signal") {
        assert.equal(record.category, "market_signal");
        assert.equal(record.verification_status, "待核实");
      }
    }

    assert.equal(queryRecords(store, { category: "overseas_demand" }).length, 0);
    assert.equal(queryRecords(store, { product_line: "电力配件" }).length, 8);
    assert.equal(queryRecords(store, { product_line: "光伏配件" }).length, 4);
    assert.equal(queryRecords(store, { product_line: "热泵及配件" }).length, 5);
    assert.equal(queryRecords(store, { product_line: "储能配套配件" }).length, 6);
    assert.equal(queryRecords(store, { product_line: "定制机床加工" }).length, 4);

    const solarJuice = all.find((record) => record.company === "Solar Juice");
    assert.equal(solarJuice.record_type, "procurement_signal");
    assert.equal(solarJuice.category, "market_signal");
    const thermalEarth = all.find((record) => record.company === "Thermal Earth");
    assert.equal(thermalEarth.email, "trade@thermalearth.co.uk");
    assert.equal(thermalEarth.phone, "+44 1269 833100");
    assert.equal(thermalEarth.verification_status, "待核实");
    const gmcc = all.find((record) => record.company === "GMCC");
    assert.equal(gmcc.category, "china_supply");
    assert.equal(gmcc.email, "gmccwelling@chinagmcc.com");
    assert.equal(gmcc.phone, "");

    assert.equal(all.filter((record) => record.phone !== "").length, 11);
    assert.equal(
      all.filter((record) => record.record_type === "supplier" && record.phone !== "").length,
      9,
    );
    const ggldf = all.find((record) => record.company.includes("GGLDF"));
    assert.equal(ggldf.phone, "+86 15825688289");
    const furen = all.find((record) => record.company === "Jiangsu Furen Energy Technology");
    assert.equal(furen.phone, "400-828-0555");
    const worldPrecision = all.find((record) => record.company === "World Precision Part");
    assert.equal(worldPrecision.phone, "+86 769 8920 2266");
    const treasun = all.find((record) => record.company.includes("Treasun"));
    assert.equal(treasun.phone, "");
    const taihan = all.find((record) => record.company === "Taihan Cable");
    assert.equal(taihan.record_type, "procurement_signal");
    assert.equal(taihan.category, "market_signal");
  } finally {
    store.close();
  }
});

test("existing SQLite databases without phone are migrated in place", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "nomi-intake-migrate-"));
  const dbPath = path.join(dir, "legacy.sqlite");
  try {
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      CREATE TABLE records (
        idempotency_key TEXT PRIMARY KEY,
        message_key TEXT NOT NULL,
        record_type TEXT NOT NULL,
        category TEXT NOT NULL,
        company TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT '',
        contact_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        website TEXT NOT NULL DEFAULT '',
        demand TEXT NOT NULL DEFAULT '',
        product_line TEXT NOT NULL DEFAULT '',
        source_url TEXT NOT NULL,
        record_date TEXT NOT NULL DEFAULT '',
        confidence REAL NOT NULL,
        verification_status TEXT NOT NULL,
        outreach_eligible INTEGER NOT NULL,
        evidence TEXT NOT NULL,
        source_ref TEXT,
        observed_at TEXT,
        collected_at TEXT NOT NULL
      );
    `);
    legacy.close();

    const store = createSqliteStore(dbPath);
    try {
      const columns = store.db.prepare("PRAGMA table_info(records)").all().map((column) => column.name);
      assert.ok(columns.includes("phone"));
      const result = ingestEmail(loadFixture("valid-mixed-email.json"), {
        store,
        now: "2026-12-21T06:30:00.000Z",
      });
      assert.equal(result.status, "accepted");
      const stored = queryRecords(store, { category: "china_supply" })[0];
      assert.equal(stored.phone, "+86 000 00000000");
    } finally {
      store.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("SQLite persistence survives reopen and retention purge removes old rows", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "nomi-intake-"));
  const dbPath = path.join(dir, "intake.sqlite");
  try {
    const firstStore = createSqliteStore(dbPath);
    ingestEmail(loadFixture("valid-mixed-email.json"), {
      store: firstStore,
      now: "2026-12-21T06:00:00.000Z",
    });
    firstStore.close();

    const secondStore = createSqliteStore(dbPath);
    try {
      assert.equal(secondStore.getSummary().records.total, 4);
      const duplicate = ingestEmail(loadFixture("valid-mixed-email.json"), {
        store: secondStore,
        now: "2026-12-21T06:01:00.000Z",
      });
      assert.equal(duplicate.status, "duplicate");

      const purged = secondStore.purgeBefore("2099-01-01T00:00:00.000Z");
      assert.equal(purged.records, 4);
      assert.equal(purged.messages, 1);
      assert.equal(secondStore.getSummary().records.total, 0);
    } finally {
      secondStore.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("n8n workflow JSON contains required routes, retry boundaries and no secrets", () => {
  const workflowPath = path.join(ROOT, "intake", "n8n", "overseas-opportunity-intake.n8n.json");
  const text = readFileSync(workflowPath, "utf8");
  const workflow = JSON.parse(text);
  const names = new Set(workflow.nodes.map((node) => node.name));
  const byName = Object.fromEntries(workflow.nodes.map((node) => [node.name, node]));

  assert.equal(workflow.active, false);
  assert.ok(byName["监听海外商机邮件"]);
  assert.equal(byName["监听海外商机邮件"].type, "n8n-nodes-base.emailReadImap");
  assert.ok(byName["合成邮件测试入口"]);
  assert.equal(byName["合成邮件测试入口"].type, "n8n-nodes-base.webhook");
  assert.equal(byName["合成邮件测试入口"].disabled, true);
  assert.equal(byName["整理邮件内容"].type, "n8n-nodes-base.code");
  assert.equal(byName["按主题过滤"].type, "n8n-nodes-base.if");

  const subjectFilter = JSON.stringify(byName["按主题过滤"].parameters);
  assert.ok(subjectFilter.includes("五类产品海外商机数据"));
  assert.ok(subjectFilter.includes("NOMI Daily Leads"));

  const core = byName["调用 intake 核心"];
  assert.equal(core.type, "n8n-nodes-base.httpRequest");
  assert.ok(core.parameters.url.includes("/ingest"));
  assert.ok(core.parameters.url.includes("OVERSEAS_INTAKE_URL"));
  assert.equal(core.retryOnFail, true);
  assert.ok(core.maxTries >= 2);
  assert.equal(core.onError, "continueErrorOutput");

  const errorLog = byName["写入错误日志"];
  assert.ok(errorLog.parameters.url.includes("/errors"));
  assert.equal(errorLog.retryOnFail, true);

  for (const nodeName of ["调用 intake 核心", "写入错误日志"]) {
    const httpNode = byName[nodeName];
    assert.equal(httpNode.parameters.sendHeaders, true);
    const header = httpNode.parameters.headerParameters?.parameters?.[0];
    assert.equal(header?.name, "X-Intake-Token");
    assert.ok(header?.value.includes("OVERSEAS_INTAKE_TOKEN"));
  }

  assert.ok(names.has("成功路由：已入库"));
  assert.ok(names.has("重复投递：幂等跳过"));
  assert.ok(names.has("隔离失败邮件"));
  assert.ok(names.has("忽略非商机邮件"));

  for (const node of workflow.nodes) {
    assert.equal(node.type.includes("emailSend"), false);
    assert.equal(node.credentials, undefined);
  }
  assert.equal(/"password"\s*:/i.test(text), false);
  assert.equal(/"apiKey"\s*:/i.test(text), false);
  assert.equal(/Bearer\s+[A-Za-z0-9._-]{8,}/.test(text), false);

  const connections = workflow.connections;
  for (const [source, outputs] of Object.entries(connections)) {
    assert.ok(names.has(source), `Unknown connection source: ${source}`);
    for (const branch of outputs.main) {
      for (const target of branch) assert.ok(names.has(target.node), `Unknown connection target: ${target.node}`);
    }
  }
  const coreTargets = connections["调用 intake 核心"].main;
  assert.equal(coreTargets.length, 2);
  assert.ok(coreTargets[1].some((connection) => connection.node === "记录传输错误"));
  const filterTargets = connections["按主题过滤"].main;
  assert.equal(filterTargets.length, 2);
  assert.ok(filterTargets[1].some((connection) => connection.node === "忽略非商机邮件"));
});

test("HTTP API requires a token on all non-health routes and fails closed without strong non-loopback auth", async () => {
  const store = createSqliteStore(":memory:");
  assert.throws(
    () => createIntakeServer({ store }),
    (error) => error.code === "INTAKE_TOKEN_REQUIRED",
  );
  assert.throws(
    () => assertServerAuthConfig({ host: "0.0.0.0", token: "" }),
    (error) => error.code === "INTAKE_TOKEN_REQUIRED",
  );
  assert.throws(
    () => assertServerAuthConfig({ host: "192.168.1.20", token: "short-token" }),
    (error) => error.code === "INTAKE_TOKEN_WEAK",
  );
  assert.equal(assertServerAuthConfig({ host: "0.0.0.0", token: "a".repeat(32) }), "a".repeat(32));
  assert.equal(isLoopbackHost("127.0.0.1"), true);
  assert.equal(isLoopbackHost("localhost"), true);
  assert.equal(isLoopbackHost("0.0.0.0"), false);

  const token = "short-token";
  const app = createIntakeServer({ store, token });
  let info;
  try {
    await assert.rejects(
      app.listen({ host: "0.0.0.0", port: 0 }),
      (error) => error.code === "INTAKE_TOKEN_WEAK",
    );
    info = await app.listen({ host: "127.0.0.1", port: 0 });
    const health = await fetch(`${info.url}/health`);
    assert.equal(health.status, 200);

    for (const [method, route] of [
      ["GET", "/stats"],
      ["GET", "/records"],
      ["GET", "/quarantine"],
      ["GET", "/errors"],
      ["POST", "/ingest"],
      ["POST", "/replay"],
      ["POST", "/errors"],
    ]) {
      const noToken = await fetch(`${info.url}${route}`, {
        method,
        headers: { "content-type": "application/json" },
        body: method === "POST" ? "{}" : undefined,
      });
      assert.equal(noToken.status, 401, `missing token ${method} ${route}`);
      const noTokenJson = await noToken.json();
      assert.equal(noTokenJson.error.code, "UNAUTHORIZED");

      const wrongToken = await fetch(`${info.url}${route}`, {
        method,
        headers: { "content-type": "application/json", authorization: "Bearer wrong-token" },
        body: method === "POST" ? "{}" : undefined,
      });
      assert.equal(wrongToken.status, 401, `wrong token ${method} ${route}`);
    }

    const bearer = await fetch(`${info.url}/stats`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(bearer.status, 200);
    const xHeader = await fetch(`${info.url}/stats`, {
      headers: { "x-intake-token": token },
    });
    assert.equal(xHeader.status, 200);
  } finally {
    if (info) await app.close();
    store.close();
  }
});

test("HTTP server synthetic end-to-end flow supports ingest, duplicate, quarantine and replay", async () => {
  const store = createSqliteStore(":memory:");
  const token = "test-intake-token-http-flow";
  const auth = { "content-type": "application/json", "x-intake-token": token };
  const app = createIntakeServer({ store, token });
  let info;
  try {
    info = await app.listen({ host: "127.0.0.1", port: 0 });
    const valid = loadFixture("valid-mixed-email.json");
    const invalid = loadFixture("invalid-anonymous-customer-email.json");
    const corrected = loadFixture("corrected-procurement-signal-email.json");

    const health = await fetch(`${info.url}/health`).then((response) => response.json());
    assert.equal(health.ok, true);

    const accepted = await fetch(`${info.url}/ingest`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify(valid),
    }).then((response) => response.json());
    assert.equal(accepted.status, "accepted");
    assert.equal(accepted.counts.records.accepted, 4);

    const duplicate = await fetch(`${info.url}/ingest`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify(valid),
    }).then((response) => response.json());
    assert.equal(duplicate.status, "duplicate");

    const records = await fetch(`${info.url}/records?category=china_supply`, { headers: auth }).then((response) => response.json());
    assert.equal(records.count, 1);
    assert.equal(records.records[0].category, "china_supply");

    const quarantined = await fetch(`${info.url}/ingest`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify(invalid),
    }).then((response) => response.json());
    assert.equal(quarantined.status, "quarantined");
    assert.ok(quarantined.quarantine_id > 0);

    const quarantineList = await fetch(`${info.url}/quarantine?status=open`, { headers: auth }).then((response) => response.json());
    assert.equal(quarantineList.count, 1);

    const replayed = await fetch(`${info.url}/replay`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ quarantine_id: quarantined.quarantine_id, raw_email: corrected }),
    }).then((response) => response.json());
    assert.equal(replayed.status, "accepted");
    assert.equal(replayed.quarantine_status, "resolved");

    const openQuarantine = await fetch(`${info.url}/quarantine?status=open`, { headers: auth }).then((response) => response.json());
    assert.equal(openQuarantine.count, 0);

    const stats = await fetch(`${info.url}/stats`, { headers: auth }).then((response) => response.json());
    assert.equal(stats.records.total, 5);
    assert.deepEqual(stats.records.by_category, {
      china_supply: 1,
      data_source: 1,
      market_signal: 2,
      overseas_demand: 1,
    });

    const errorResponse = await fetch(`${info.url}/errors`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ source: "synthetic-test", message: "Synthetic transport error", detail: "demo" }),
    });
    assert.equal(errorResponse.status, 200);
    const errors = await fetch(`${info.url}/errors`, { headers: auth }).then((response) => response.json());
    assert.equal(errors.count, 1);

    const missingQuarantine = await fetch(`${info.url}/replay`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({}),
    });
    assert.equal(missingQuarantine.status, 400);

    const badJson = await fetch(`${info.url}/ingest`, {
      method: "POST",
      headers: auth,
      body: "{bad json",
    });
    assert.equal(badJson.status, 400);
  } finally {
    await app.close();
    store.close();
  }
});

test("CLI synthetic demo is reproducible and reports counts by category", () => {
  const output = execFileSync(
    process.execPath,
    [path.join(ROOT, "intake", "cli.mjs"), "demo", "--json"],
    { cwd: ROOT, encoding: "utf8" },
  );
  const report = JSON.parse(output);
  assert.equal(report.synthetic_only, true);
  assert.equal(report.steps.valid_ingest.status, "accepted");
  assert.equal(report.steps.valid_duplicate.status, "duplicate");
  assert.equal(report.steps.invalid_ingest.status, "quarantined");
  assert.equal(report.steps.invalid_replay_same.status, "quarantined");
  assert.equal(report.steps.invalid_replay_corrected.status, "accepted");
  assert.equal(report.steps.corrected_replay_duplicate.status, "duplicate");
  assert.deepEqual(report.summary.records.by_category, {
    china_supply: 1,
    data_source: 1,
    market_signal: 2,
    overseas_demand: 1,
  });
  assert.equal(report.summary.records.total, 5);
  assert.equal(report.summary.quarantine.open, 0);
  assert.equal(report.summary.quarantine.resolved, 1);
  assert.equal(report.sample_records.length, 5);
  assert.equal(report.sample_records[0].idempotency_key.startsWith("rec_"), true);
});

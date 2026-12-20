import { createHash } from "node:crypto";
import {
  CATEGORY_BY_RECORD_TYPE,
  isPlainObject,
  makeError,
  validateEmailDocument,
  validateSubject,
} from "./contract.mjs";

export function sha256Hex(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

function normalizeLineEndings(value) {
  return String(value ?? "").replace(/\r\n?/g, "\n");
}

export function stripHtml(html) {
  return normalizeLineEndings(html)
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'");
}

function normalizeAddress(value) {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value.map(normalizeAddress).filter(Boolean).join(", ");
  }
  if (isPlainObject(value)) {
    if (Array.isArray(value.value) && value.value[0]?.address) {
      return String(value.value[0].address).trim();
    }
    if (value.value?.address) return String(value.value.address).trim();
    if (typeof value.text === "string") return value.text.trim();
  }
  return "";
}

export function normalizeEmailEnvelope(input) {
  const raw =
    input && isPlainObject(input.body) && !input.subject && !input.textPlain
      ? input.body
      : input ?? {};
  const mail = isPlainObject(raw.email) ? raw.email : raw;

  const subject = typeof mail.subject === "string" ? mail.subject.trim() : "";
  const plainSource =
    typeof mail.textPlain === "string" && mail.textPlain.trim()
      ? mail.textPlain
      : typeof mail.text === "string" && mail.text.trim()
        ? mail.text
        : typeof mail.body === "string"
          ? mail.body
          : "";
  const htmlSource = typeof mail.textHtml === "string" ? mail.textHtml : "";
  const bodyText = normalizeLineEndings(
    plainSource ? plainSource : htmlSource ? stripHtml(htmlSource) : "",
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const messageId = String(mail.messageId ?? mail.message_id ?? "").trim();
  const uid = mail.uid ?? null;
  const from = normalizeAddress(mail.from);
  const to = normalizeAddress(mail.to);
  const date = String(mail.date ?? mail.receivedAt ?? "").trim();
  const sourceRef = messageId
    ? messageId
    : uid !== null && uid !== undefined && uid !== ""
      ? `imap-uid:${uid}`
      : `subject:${subject}`;

  const keyBasis = messageId
    ? `message|${messageId.toLowerCase()}|${subject}`
    : `message|${subject}|${bodyText}`;

  return {
    subject,
    from,
    to,
    date,
    messageId,
    uid,
    bodyText,
    sourceRef,
    message_key: `msg_${sha256Hex(keyBasis).slice(0, 32)}`,
  };
}

export function extractJsonBlock(body) {
  const bodyText = normalizeLineEndings(body).trim();
  if (!bodyText) {
    return {
      ok: false,
      error: makeError("JSON_BLOCK_MISSING", "body", "Email body is empty; expected one JSON code block"),
    };
  }

  const matches = [
    ...bodyText.matchAll(/```json[ \t]*\n([\s\S]*?)```/gi),
  ];
  if (matches.length === 0) {
    if (/```json\b/i.test(bodyText)) {
      return {
        ok: false,
        error: makeError(
          "JSON_BLOCK_MALFORMED",
          "body",
          "JSON code block is malformed or not properly closed",
        ),
      };
    }
    return {
      ok: false,
      error: makeError(
        "JSON_BLOCK_MISSING",
        "body",
        "Email body must contain one fenced ```json code block",
      ),
    };
  }
  if (matches.length > 1) {
    return {
      ok: false,
      error: makeError(
        "JSON_BLOCK_MULTIPLE",
        "body",
        `Expected exactly one JSON code block, found ${matches.length}`,
      ),
    };
  }

  const rawJson = matches[0][1].trim();
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    return {
      ok: false,
      error: makeError("JSON_INVALID", "body", `JSON code block is not valid JSON: ${error.message}`),
    };
  }
  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      error: makeError("JSON_NOT_OBJECT", "$", "Top-level JSON must be an object"),
    };
  }
  return { ok: true, value: parsed, rawJson };
}

export function canonicalUrlKey(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return "";
  try {
    const url = new URL(raw);
    url.hash = "";
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    const kept = [...url.searchParams.entries()]
      .filter(([key]) => !/^(utm_.*|gclid|fbclid|mc_.*|ref|source)$/i.test(key))
      .sort(([a], [b]) => a.localeCompare(b));
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const query = kept.length ? `?${new URLSearchParams(kept).toString()}` : "";
    const port = url.port ? `:${url.port}` : "";
    return `${url.protocol}//${url.hostname}${port}${path}${query}`;
  } catch {
    return raw.toLowerCase().replace(/\/+$/, "");
  }
}

export function domainOf(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return "";
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function normalizeCompanyKey(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function computeRecordKey(record) {
  const type = record.record_type;
  let basis;
  if (type === "data_source") {
    basis = `data_source|${canonicalUrlKey(record.source_url || record.website)}|${normalizeCompanyKey(record.company)}`;
  } else if (type === "procurement_signal") {
    const demandKey = normalizeCompanyKey(record.demand).slice(0, 120);
    basis = `procurement_signal|${canonicalUrlKey(record.source_url)}|${normalizeCompanyKey(record.company)}|${demandKey}`;
  } else {
    const identity = domainOf(record.website) || record.email.toLowerCase() || canonicalUrlKey(record.source_url);
    basis = `${type}|${normalizeCompanyKey(record.company)}|${identity}`;
  }
  return `rec_${sha256Hex(basis).slice(0, 32)}`;
}

export function classifyRecord(record) {
  return CATEGORY_BY_RECORD_TYPE[record.record_type];
}

export function parseInboundEmail(input) {
  const envelope = normalizeEmailEnvelope(input);
  const subjectCheck = validateSubject(envelope.subject);
  if (!subjectCheck.ok) {
    return {
      ok: false,
      envelope,
      subjectCheck,
      errors: [subjectCheck.error],
      document: null,
      records: [],
    };
  }

  const block = extractJsonBlock(envelope.bodyText);
  if (!block.ok) {
    return {
      ok: false,
      envelope,
      subjectCheck,
      errors: [block.error],
      document: null,
      records: [],
    };
  }

  const validation = validateEmailDocument(block.value);
  if (!validation.ok) {
    return {
      ok: false,
      envelope,
      subjectCheck,
      errors: validation.errors,
      document: null,
      records: [],
    };
  }

  const records = validation.normalized.records.map((record) => ({
    ...record,
    category: classifyRecord(record),
    idempotency_key: computeRecordKey(record),
    source_ref: envelope.sourceRef,
    observed_at: envelope.date || null,
  }));

  return {
    ok: true,
    envelope,
    subjectCheck,
    errors: [],
    document: validation.normalized,
    records,
  };
}

export const SCHEMA_VERSION = "1.0";

export const RECORD_TYPES = ["customer", "supplier", "procurement_signal", "data_source"];

export const PRODUCT_LINES = [
  "电力配件",
  "光伏配件",
  "热泵及配件",
  "储能配套配件",
  "液冷组件",
  "消防模块",
  "定制机床加工",
];

export const VERIFICATION_STATUSES = ["已核实", "待核实"];

export const CATEGORY_BY_RECORD_TYPE = {
  customer: "overseas_demand",
  supplier: "china_supply",
  procurement_signal: "market_signal",
  data_source: "data_source",
};

export const RECORD_FIELDS = [
  "record_type",
  "company",
  "country",
  "contact_name",
  "email",
  "phone",
  "website",
  "demand",
  "product_line",
  "source_url",
  "record_date",
  "confidence",
  "verification_status",
  "outreach_eligible",
  "evidence",
];

export const OPTIONAL_RECORD_FIELDS = new Set(["phone"]);

export const STRING_RECORD_FIELDS = [
  "record_type",
  "company",
  "country",
  "contact_name",
  "email",
  "phone",
  "website",
  "demand",
  "product_line",
  "source_url",
  "record_date",
  "verification_status",
  "evidence",
];

const SUBJECT_PATTERNS = [
  { format: "五类产品海外商机数据", regex: /^五类产品海外商机数据｜(\d{4}-\d{2}-\d{2})$/u },
  { format: "NOMI Daily Leads", regex: /^NOMI Daily Leads (\d{4}-\d{2}-\d{2})$/ },
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[0-9+()\-.\s]{6,32}$/;

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function makeError(code, path, message) {
  return { code, path, message };
}

export function isValidDateString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function validateSubject(value) {
  const subject = typeof value === "string" ? value.trim() : "";
  if (!subject) {
    return { ok: false, error: makeError("SUBJECT_EMPTY", "subject", "Email subject is empty") };
  }
  for (const { format, regex } of SUBJECT_PATTERNS) {
    const match = subject.match(regex);
    if (!match) continue;
    const date = match[1];
    if (!isValidDateString(date)) {
      return {
        ok: false,
        error: makeError(
          "SUBJECT_DATE_INVALID",
          "subject",
          `Subject date is not a valid YYYY-MM-DD date: ${date}`,
        ),
      };
    }
    return { ok: true, subject, format, date };
  }
  return {
    ok: false,
    error: makeError(
      "SUBJECT_UNSUPPORTED",
      "subject",
      "Subject must match 五类产品海外商机数据｜YYYY-MM-DD or NOMI Daily Leads YYYY-MM-DD",
    ),
  };
}

export function validateEmailAddress(value) {
  return typeof value === "string" && EMAIL_REGEX.test(value.trim());
}

export function validatePhoneNumber(value) {
  const phone = typeof value === "string" ? value.trim() : "";
  if (!phone || !PHONE_REGEX.test(phone)) return false;
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 6 && digits.length <= 20;
}

export function validateDirectUrl(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) {
    return { ok: false, empty: true, code: "URL_REQUIRED", message: "URL is empty" };
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, code: "URL_INVALID", message: `Invalid URL: ${raw}` };
  }
  if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) {
    return { ok: false, code: "URL_INVALID", message: `URL must use http/https: ${raw}` };
  }
  const isGoogleHost = /^(www\.)?google\.[^/]+$/i.test(parsed.hostname);
  if (
    isGoogleHost &&
    (parsed.pathname === "/url" || parsed.searchParams.has("q") || parsed.searchParams.has("url"))
  ) {
    return {
      ok: false,
      code: "URL_GOOGLE_REDIRECT",
      message: "Google redirect URLs are not allowed; use the direct target URL",
    };
  }
  return { ok: true, value: raw, url: parsed };
}

function stringValue(raw, field) {
  return typeof raw[field] === "string" ? raw[field].trim() : "";
}

export function normalizeRecord(raw) {
  const normalized = {};
  for (const field of RECORD_FIELDS) {
    if (field === "confidence") normalized[field] = raw[field];
    else if (field === "outreach_eligible") normalized[field] = raw[field];
    else normalized[field] = stringValue(raw, field);
  }
  return normalized;
}

export function validateRecord(raw, index) {
  const errors = [];
  const path = `records[${index}]`;

  if (!isPlainObject(raw)) {
    return {
      errors: [makeError("FIELD_TYPE_INVALID", path, "Record must be a JSON object")],
      normalized: null,
    };
  }

  let structurallyValid = true;
  for (const field of RECORD_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(raw, field)) {
      if (OPTIONAL_RECORD_FIELDS.has(field)) continue;
      errors.push(makeError("FIELD_MISSING", `${path}.${field}`, `Missing required field: ${field}`));
      structurallyValid = false;
      continue;
    }
    if (STRING_RECORD_FIELDS.includes(field) && typeof raw[field] !== "string") {
      errors.push(
        makeError("FIELD_TYPE_INVALID", `${path}.${field}`, `Field ${field} must be a string`),
      );
      structurallyValid = false;
    }
  }

  if (Object.prototype.hasOwnProperty.call(raw, "confidence")) {
    if (typeof raw.confidence !== "number" || !Number.isFinite(raw.confidence)) {
      errors.push(
        makeError(
          "FIELD_TYPE_INVALID",
          `${path}.confidence`,
          "Field confidence must be a finite number between 0 and 1",
        ),
      );
      structurallyValid = false;
    } else if (raw.confidence < 0 || raw.confidence > 1) {
      errors.push(
        makeError(
          "CONFIDENCE_OUT_OF_RANGE",
          `${path}.confidence`,
          "Field confidence must be between 0 and 1",
        ),
      );
      structurallyValid = false;
    }
  }

  if (Object.prototype.hasOwnProperty.call(raw, "outreach_eligible")) {
    if (typeof raw.outreach_eligible !== "boolean") {
      errors.push(
        makeError(
          "FIELD_TYPE_INVALID",
          `${path}.outreach_eligible`,
          "Field outreach_eligible must be a boolean",
        ),
      );
      structurallyValid = false;
    }
  }

  if (!structurallyValid) {
    return { errors, normalized: null };
  }

  const record = normalizeRecord(raw);
  const recordType = record.record_type;
  const confidence = record.confidence;
  const verification = record.verification_status;

  if (!RECORD_TYPES.includes(recordType)) {
    errors.push(
      makeError(
        "RECORD_TYPE_INVALID",
        `${path}.record_type`,
        `record_type must be one of: ${RECORD_TYPES.join(", ")}`,
      ),
    );
  }

  if (record.product_line !== "" && !PRODUCT_LINES.includes(record.product_line)) {
    errors.push(
      makeError(
        "PRODUCT_LINE_INVALID",
        `${path}.product_line`,
        `product_line must be one of the 7 contract values or an empty string`,
      ),
    );
  }

  if (!VERIFICATION_STATUSES.includes(verification)) {
    errors.push(
      makeError(
        "VERIFICATION_STATUS_INVALID",
        `${path}.verification_status`,
        `verification_status must be one of: ${VERIFICATION_STATUSES.join(", ")}`,
      ),
    );
  }

  if (record.record_date !== "" && !isValidDateString(record.record_date)) {
    errors.push(
      makeError(
        "RECORD_DATE_INVALID",
        `${path}.record_date`,
        "record_date must be YYYY-MM-DD or an empty string",
      ),
    );
  }

  const emailValid = record.email === "" || validateEmailAddress(record.email);
  if (!emailValid) {
    errors.push(
      makeError("EMAIL_INVALID", `${path}.email`, "email must be a valid address or an empty string"),
    );
  }

  const phoneValid = record.phone === "" || validatePhoneNumber(record.phone);
  if (!phoneValid) {
    errors.push(
      makeError(
        "PHONE_INVALID",
        `${path}.phone`,
        "phone must be a valid phone number (digits with optional +, spaces, dashes or parentheses) or an empty string",
      ),
    );
  }

  if (record.website !== "") {
    const websiteCheck = validateDirectUrl(record.website);
    if (!websiteCheck.ok) {
      errors.push(
        makeError(
          websiteCheck.code,
          `${path}.website`,
          `website ${websiteCheck.message}`,
        ),
      );
    }
  }

  if (record.source_url === "") {
    errors.push(
      makeError("SOURCE_URL_MISSING", `${path}.source_url`, "source_url is required for provenance"),
    );
  } else {
    const sourceCheck = validateDirectUrl(record.source_url);
    if (!sourceCheck.ok) {
      errors.push(
        makeError(
          sourceCheck.code === "URL_REQUIRED" ? "SOURCE_URL_MISSING" : `SOURCE_URL_${sourceCheck.code.replace(/^URL_/, "")}`,
          `${path}.source_url`,
          `source_url ${sourceCheck.message}`,
        ),
      );
    }
  }

  if (record.evidence === "") {
    errors.push(
      makeError("EVIDENCE_REQUIRED", `${path}.evidence`, "evidence must describe the source basis"),
    );
  }

  const hasCompany = record.company.length > 0;
  const hasEmail = record.email !== "" && emailValid;
  const hasPhone = record.phone !== "" && phoneValid;
  const hasContact =
    hasEmail || hasPhone || record.contact_name.length > 0 || record.website.length > 0;

  if (recordType === "customer") {
    if (!hasCompany) {
      errors.push(
        makeError(
          "ANONYMOUS_MUST_BE_PROCUREMENT_SIGNAL",
          `${path}.record_type`,
          "customer requires a company name; anonymous or company-less leads must be procurement_signal",
        ),
      );
    }
    if (!hasContact) {
      errors.push(
        makeError(
          "MISSING_CONTACT_MUST_BE_PROCUREMENT_SIGNAL",
          `${path}.record_type`,
          "customer requires a contact name, valid email, phone, or website; otherwise use procurement_signal",
        ),
      );
    }
    if (confidence < 0.6) {
      errors.push(
        makeError(
          "LOW_CONFIDENCE_MUST_BE_PROCUREMENT_SIGNAL",
          `${path}.record_type`,
          "Records with confidence < 0.6 must be procurement_signal with verification_status 待核实",
        ),
      );
    }
    if (verification !== "已核实") {
      errors.push(
        makeError(
          "UNVERIFIED_MUST_BE_PROCUREMENT_SIGNAL",
          `${path}.record_type`,
          "Unverified leads (待核实) must be procurement_signal",
        ),
      );
    }
    if (record.outreach_eligible && !(hasEmail && confidence >= 0.7 && verification === "已核实")) {
      errors.push(
        makeError(
          "OUTREACH_ELIGIBLE_INVALID",
          `${path}.outreach_eligible`,
          "outreach_eligible may be true only for a verified customer with valid email and confidence >= 0.7",
        ),
      );
    }
  } else if (recordType === "supplier") {
    if (!hasCompany) {
      errors.push(
        makeError(
          "SUPPLIER_MISSING_COMPANY",
          `${path}.company`,
          "supplier requires a company or factory name",
        ),
      );
    }
    if (!hasContact) {
      errors.push(
        makeError(
          "MISSING_CONTACT_MUST_BE_PROCUREMENT_SIGNAL",
          `${path}.record_type`,
          "supplier requires a contact name, valid email, phone, or website; otherwise use procurement_signal",
        ),
      );
    }
    if (confidence < 0.6) {
      errors.push(
        makeError(
          "LOW_CONFIDENCE_MUST_BE_PROCUREMENT_SIGNAL",
          `${path}.record_type`,
          "Records with confidence < 0.6 must be procurement_signal with verification_status 待核实",
        ),
      );
    }
    if (verification !== "已核实") {
      errors.push(
        makeError(
          "UNVERIFIED_MUST_BE_PROCUREMENT_SIGNAL",
          `${path}.record_type`,
          "Unverified leads (待核实) must be procurement_signal",
        ),
      );
    }
    if (record.outreach_eligible) {
      errors.push(
        makeError(
          "OUTREACH_ELIGIBLE_INVALID",
          `${path}.outreach_eligible`,
          "outreach_eligible is only allowed for verified customer records",
        ),
      );
    }
  } else if (recordType === "procurement_signal") {
    if (verification !== "待核实") {
      errors.push(
        makeError(
          "PROCUREMENT_SIGNAL_MUST_BE_PENDING",
          `${path}.verification_status`,
          "procurement_signal must use verification_status 待核实",
        ),
      );
    }
    if (record.outreach_eligible) {
      errors.push(
        makeError(
          "OUTREACH_ELIGIBLE_INVALID",
          `${path}.outreach_eligible`,
          "outreach_eligible is only allowed for verified customer records",
        ),
      );
    }
  } else if (recordType === "data_source") {
    if (!hasCompany) {
      errors.push(
        makeError(
          "DATA_SOURCE_MISSING_COMPANY",
          `${path}.company`,
          "data_source requires a source title or platform name in company",
        ),
      );
    }
    if (record.website === "") {
      errors.push(
        makeError(
          "DATA_SOURCE_MISSING_WEBSITE",
          `${path}.website`,
          "data_source requires a direct website URL",
        ),
      );
    }
    if (record.contact_name !== "" || record.email !== "" || record.phone !== "") {
      errors.push(
        makeError(
          "DATA_SOURCE_CONTACT_MUST_BE_EMPTY",
          `${path}.contact_name`,
          "data_source must leave contact_name, email and phone empty",
        ),
      );
    }
    if (record.outreach_eligible) {
      errors.push(
        makeError(
          "OUTREACH_ELIGIBLE_INVALID",
          `${path}.outreach_eligible`,
          "outreach_eligible is only allowed for verified customer records",
        ),
      );
    }
  }

  return { errors, normalized: record };
}

export function validateEmailDocument(document) {
  const errors = [];

  if (!isPlainObject(document)) {
    return {
      ok: false,
      errors: [makeError("JSON_NOT_OBJECT", "$", "Top-level JSON must be an object")],
      normalized: null,
    };
  }

  if (document.schema_version !== SCHEMA_VERSION) {
    errors.push(
      makeError(
        "SCHEMA_VERSION_UNSUPPORTED",
        "schema_version",
        `schema_version must be "${SCHEMA_VERSION}"`,
      ),
    );
  }

  const dataDate = typeof document.data_date === "string" ? document.data_date.trim() : "";
  if (!isValidDateString(dataDate)) {
    errors.push(
      makeError("DATA_DATE_INVALID", "data_date", "data_date must be a valid YYYY-MM-DD date"),
    );
  }

  const summary = typeof document.email_summary === "string" ? document.email_summary.trim() : "";
  if (!summary) {
    errors.push(
      makeError("EMAIL_SUMMARY_REQUIRED", "email_summary", "email_summary must be a non-empty string"),
    );
  } else if (Array.from(summary).length > 120) {
    errors.push(
      makeError(
        "EMAIL_SUMMARY_TOO_LONG",
        "email_summary",
        "email_summary must be no more than 120 characters",
      ),
    );
  }

  const records = [];
  if (!Array.isArray(document.records)) {
    errors.push(makeError("RECORDS_NOT_ARRAY", "records", "records must be an array"));
  } else {
    document.records.forEach((rawRecord, index) => {
      const result = validateRecord(rawRecord, index);
      errors.push(...result.errors);
      if (result.normalized) records.push(result.normalized);
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors, normalized: null };
  }

  return {
    ok: true,
    errors: [],
    normalized: {
      schema_version: SCHEMA_VERSION,
      data_date: dataDate,
      email_summary: summary,
      records,
    },
  };
}

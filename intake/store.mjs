import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS messages (
  message_key TEXT PRIMARY KEY,
  message_id TEXT,
  subject TEXT NOT NULL,
  sender TEXT NOT NULL DEFAULT '',
  recipient TEXT NOT NULL DEFAULT '',
  email_date TEXT NOT NULL DEFAULT '',
  data_date TEXT NOT NULL DEFAULT '',
  email_summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('accepted', 'quarantined')),
  record_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  processed_at TEXT
);

CREATE TABLE IF NOT EXISTS records (
  idempotency_key TEXT PRIMARY KEY,
  message_key TEXT NOT NULL,
  record_type TEXT NOT NULL,
  category TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  contact_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  demand TEXT NOT NULL DEFAULT '',
  product_line TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL,
  record_date TEXT NOT NULL DEFAULT '',
  confidence REAL NOT NULL,
  verification_status TEXT NOT NULL,
  outreach_eligible INTEGER NOT NULL CHECK (outreach_eligible IN (0, 1)),
  evidence TEXT NOT NULL,
  source_ref TEXT,
  observed_at TEXT,
  collected_at TEXT NOT NULL,
  FOREIGN KEY (message_key) REFERENCES messages(message_key)
);

CREATE INDEX IF NOT EXISTS idx_records_message_key ON records(message_key);
CREATE INDEX IF NOT EXISTS idx_records_category ON records(category);
CREATE INDEX IF NOT EXISTS idx_records_country ON records(country);
CREATE INDEX IF NOT EXISTS idx_records_product_line ON records(product_line);
CREATE INDEX IF NOT EXISTS idx_records_record_type ON records(record_type);
CREATE INDEX IF NOT EXISTS idx_records_verification ON records(verification_status);

CREATE TABLE IF NOT EXISTS quarantine (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_key TEXT NOT NULL UNIQUE,
  subject TEXT NOT NULL DEFAULT '',
  source_ref TEXT NOT NULL DEFAULT '',
  raw_email TEXT NOT NULL,
  errors TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS pipeline_errors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  message TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
`;

function rowToRecord(row) {
  if (!row) return null;
  return {
    idempotency_key: row.idempotency_key,
    message_key: row.message_key,
    record_type: row.record_type,
    category: row.category,
    company: row.company,
    country: row.country,
    contact_name: row.contact_name,
    email: row.email,
    phone: row.phone ?? "",
    website: row.website,
    demand: row.demand,
    product_line: row.product_line,
    source_url: row.source_url,
    record_date: row.record_date,
    confidence: row.confidence,
    verification_status: row.verification_status,
    outreach_eligible: Boolean(row.outreach_eligible),
    evidence: row.evidence,
    source_ref: row.source_ref ?? "",
    observed_at: row.observed_at ?? "",
    collected_at: row.collected_at,
  };
}

function rowToQuarantine(row) {
  if (!row) return null;
  return {
    id: row.id,
    message_key: row.message_key,
    subject: row.subject,
    source_ref: row.source_ref,
    raw_email: row.raw_email,
    errors: JSON.parse(row.errors),
    attempts: row.attempts,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    resolved_at: row.resolved_at,
  };
}

function rowToMessage(row) {
  if (!row) return null;
  return { ...row };
}

export class SqliteIntakeStore {
  constructor(dbPath = ":memory:") {
    if (dbPath !== ":memory:" && !dbPath.startsWith("file:")) {
      mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    this.dbPath = dbPath;
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA foreign_keys = ON");
    this.db.exec("PRAGMA busy_timeout = 5000");
    if (dbPath !== ":memory:") {
      this.db.exec("PRAGMA journal_mode = WAL");
    }
    this.db.exec(SCHEMA);
    this.migrate();
  }

  migrate() {
    const columns = this.db.prepare("PRAGMA table_info(records)").all();
    if (!columns.some((column) => column.name === "phone")) {
      this.db.exec("ALTER TABLE records ADD COLUMN phone TEXT NOT NULL DEFAULT ''");
    }
  }

  close() {
    this.db.close();
  }

  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  getMessage(messageKey) {
    const row = this.db.prepare("SELECT * FROM messages WHERE message_key = ?").get(messageKey);
    return rowToMessage(row);
  }

  upsertQuarantinedMessage({
    messageKey,
    messageId = "",
    subject = "",
    sender = "",
    recipient = "",
    emailDate = "",
    sourceRef = "",
    rawEmail,
    errors = [],
    now,
  }) {
    const existingMessage = this.getMessage(messageKey);
    if (!existingMessage) {
      this.db
        .prepare(
          `INSERT INTO messages (
            message_key, message_id, subject, sender, recipient, email_date, status,
            record_count, error_count, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'quarantined', 0, ?, ?, ?)`,
        )
        .run(messageKey, messageId, subject, sender, recipient, emailDate, errors.length, now, now);
    } else if (existingMessage.status === "quarantined") {
      this.db
        .prepare(
          `UPDATE messages SET message_id = ?, subject = ?, sender = ?, recipient = ?, email_date = ?,
             error_count = ?, updated_at = ? WHERE message_key = ?`,
        )
        .run(messageId, subject, sender, recipient, emailDate, errors.length, now, messageKey);
    }

    const errorsJson = JSON.stringify(errors);
    const existingQuarantine = this.db
      .prepare("SELECT * FROM quarantine WHERE message_key = ?")
      .get(messageKey);
    if (!existingQuarantine) {
      const info = this.db
        .prepare(
          `INSERT INTO quarantine (
            message_key, subject, source_ref, raw_email, errors, attempts, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 1, 'open', ?, ?)`,
        )
        .run(messageKey, subject, sourceRef, JSON.stringify(rawEmail), errorsJson, now, now);
      return Number(info.lastInsertRowid);
    }

    this.db
      .prepare(
        `UPDATE quarantine SET subject = ?, source_ref = ?, raw_email = ?, errors = ?,
           attempts = attempts + 1, status = 'open', updated_at = ?, resolved_at = NULL
         WHERE message_key = ?`,
      )
      .run(subject, sourceRef, JSON.stringify(rawEmail), errorsJson, now, messageKey);
    return Number(existingQuarantine.id);
  }

  saveAcceptedMessage({
    messageKey,
    messageId = "",
    subject = "",
    sender = "",
    recipient = "",
    emailDate = "",
    dataDate = "",
    emailSummary = "",
    recordCount = 0,
    now,
  }) {
    const existing = this.getMessage(messageKey);
    if (!existing) {
      this.db
        .prepare(
          `INSERT INTO messages (
            message_key, message_id, subject, sender, recipient, email_date, data_date, email_summary,
            status, record_count, error_count, created_at, updated_at, processed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'accepted', ?, 0, ?, ?, ?)`,
        )
        .run(
          messageKey,
          messageId,
          subject,
          sender,
          recipient,
          emailDate,
          dataDate,
          emailSummary,
          recordCount,
          now,
          now,
          now,
        );
    } else {
      this.db
        .prepare(
          `UPDATE messages SET message_id = ?, subject = ?, sender = ?, recipient = ?, email_date = ?,
             data_date = ?, email_summary = ?, status = 'accepted', record_count = ?, error_count = 0,
             updated_at = ?, processed_at = ? WHERE message_key = ?`,
        )
        .run(
          messageId,
          subject,
          sender,
          recipient,
          emailDate,
          dataDate,
          emailSummary,
          recordCount,
          now,
          now,
          messageKey,
        );
    }

    this.db
      .prepare(
        `UPDATE quarantine SET status = 'resolved', resolved_at = ?, updated_at = ? WHERE message_key = ? AND status = 'open'`,
      )
      .run(now, now, messageKey);
  }

  insertRecordIfAbsent(record, { messageKey, now }) {
    const info = this.db
      .prepare(
        `INSERT OR IGNORE INTO records (
          idempotency_key, message_key, record_type, category, company, country, contact_name, email,
          phone, website, demand, product_line, source_url, record_date, confidence, verification_status,
          outreach_eligible, evidence, source_ref, observed_at, collected_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.idempotency_key,
        messageKey,
        record.record_type,
        record.category,
        record.company,
        record.country,
        record.contact_name,
        record.email,
        record.phone ?? "",
        record.website,
        record.demand,
        record.product_line,
        record.source_url,
        record.record_date,
        record.confidence,
        record.verification_status,
        record.outreach_eligible ? 1 : 0,
        record.evidence,
        record.source_ref ?? "",
        record.observed_at ?? "",
        now,
      );
    return { inserted: info.changes === 1, key: record.idempotency_key };
  }

  getRecord(idempotencyKey) {
    const row = this.db
      .prepare("SELECT * FROM records WHERE idempotency_key = ?")
      .get(idempotencyKey);
    return rowToRecord(row);
  }

  queryRecords(filters = {}) {
    const allowed = {
      category: "category",
      country: "country",
      product_line: "product_line",
      record_type: "record_type",
      verification_status: "verification_status",
      message_key: "message_key",
    };
    const where = [];
    const params = [];
    for (const [key, column] of Object.entries(allowed)) {
      if (filters[key] !== undefined && filters[key] !== null && filters[key] !== "") {
        where.push(`${column} = ?`);
        params.push(String(filters[key]));
      }
    }
    const limit = Number.isInteger(filters.limit) && filters.limit > 0 ? Math.min(filters.limit, 1000) : 200;
    const offset = Number.isInteger(filters.offset) && filters.offset >= 0 ? filters.offset : 0;
    const sql = `SELECT * FROM records ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY collected_at DESC, idempotency_key ASC LIMIT ? OFFSET ?`;
    const rows = this.db.prepare(sql).all(...params, limit, offset);
    return rows.map(rowToRecord);
  }

  countRecordsByCategory() {
    const rows = this.db
      .prepare("SELECT category, COUNT(*) AS count FROM records GROUP BY category ORDER BY category")
      .all();
    return Object.fromEntries(rows.map((row) => [row.category, row.count]));
  }

  countRecordsByType() {
    const rows = this.db
      .prepare("SELECT record_type, COUNT(*) AS count FROM records GROUP BY record_type ORDER BY record_type")
      .all();
    return Object.fromEntries(rows.map((row) => [row.record_type, row.count]));
  }

  getQuarantine(id) {
    const row = this.db.prepare("SELECT * FROM quarantine WHERE id = ?").get(id);
    return rowToQuarantine(row);
  }

  getQuarantineByMessageKey(messageKey) {
    const row = this.db
      .prepare("SELECT * FROM quarantine WHERE message_key = ?")
      .get(messageKey);
    return rowToQuarantine(row);
  }

  listQuarantine({ status } = {}) {
    const rows = status
      ? this.db.prepare("SELECT * FROM quarantine WHERE status = ? ORDER BY id DESC").all(status)
      : this.db.prepare("SELECT * FROM quarantine ORDER BY id DESC").all();
    return rows.map(rowToQuarantine);
  }

  recordPipelineError({ source = "unknown", message, detail = "", now }) {
    const info = this.db
      .prepare("INSERT INTO pipeline_errors (source, message, detail, created_at) VALUES (?, ?, ?, ?)")
      .run(String(source), String(message ?? "unknown error"), String(detail ?? ""), now);
    return Number(info.lastInsertRowid);
  }

  listPipelineErrors(limit = 100) {
    const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
    return this.db
      .prepare("SELECT * FROM pipeline_errors ORDER BY id DESC LIMIT ?")
      .all(safeLimit)
      .map((row) => ({ ...row }));
  }

  getSummary() {
    const messageRows = this.db
      .prepare("SELECT status, COUNT(*) AS count FROM messages GROUP BY status")
      .all();
    const messages = { accepted: 0, quarantined: 0 };
    for (const row of messageRows) messages[row.status] = row.count;

    const quarantineRows = this.db
      .prepare("SELECT status, COUNT(*) AS count FROM quarantine GROUP BY status")
      .all();
    const quarantine = { open: 0, resolved: 0 };
    for (const row of quarantineRows) quarantine[row.status] = row.count;

    const recordsTotal = this.db.prepare("SELECT COUNT(*) AS count FROM records").get().count;
    const pipelineErrors = this.db.prepare("SELECT COUNT(*) AS count FROM pipeline_errors").get().count;

    return {
      messages,
      records: {
        total: recordsTotal,
        by_category: this.countRecordsByCategory(),
        by_record_type: this.countRecordsByType(),
      },
      quarantine,
      pipeline_errors: pipelineErrors,
    };
  }

  purgeBefore(cutoffIso) {
    const now = new Date().toISOString();
    return this.transaction(() => {
      const recordInfo = this.db
        .prepare(
          `DELETE FROM records WHERE message_key IN (
            SELECT message_key FROM messages WHERE created_at < ?
          )`,
        )
        .run(cutoffIso);
      const messageInfo = this.db
        .prepare("DELETE FROM messages WHERE created_at < ?")
        .run(cutoffIso);
      const quarantineInfo = this.db
        .prepare("DELETE FROM quarantine WHERE created_at < ?")
        .run(cutoffIso);
      const errorInfo = this.db
        .prepare("DELETE FROM pipeline_errors WHERE created_at < ?")
        .run(cutoffIso);
      return {
        purged_at: now,
        cutoff: cutoffIso,
        records: Number(recordInfo.changes),
        messages: Number(messageInfo.changes),
        quarantine: Number(quarantineInfo.changes),
        pipeline_errors: Number(errorInfo.changes),
      };
    });
  }
}

export function createSqliteStore(dbPath = ":memory:") {
  return new SqliteIntakeStore(dbPath);
}

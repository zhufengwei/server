import { parseInboundEmail } from "./parser.mjs";

function countRejectedRecords(errors) {
  const indexes = new Set();
  for (const error of errors ?? []) {
    const match = String(error.path ?? "").match(/^records\[(\d+)\]/);
    if (match) indexes.add(match[1]);
  }
  return indexes.size > 0 ? indexes.size : 1;
}

function timestampOf(now) {
  return typeof now === "function" ? now() : now || new Date().toISOString();
}

export function ingestEmail(rawEmail, { store, now, messageKeyOverride = null } = {}) {
  if (!store) throw new Error("ingestEmail requires a store");
  const parsed = parseInboundEmail(rawEmail);
  const envelope = parsed.envelope;
  const messageKey = messageKeyOverride || envelope.message_key;
  const nowIso = timestampOf(now);
  const existingMessage = store.getMessage(messageKey);

  if (existingMessage?.status === "accepted") {
    return {
      status: "duplicate",
      duplicate_reason: "message_already_accepted",
      message_key: messageKey,
      subject: existingMessage.subject,
      data_date: existingMessage.data_date,
      email_summary: existingMessage.email_summary,
      counts: {
        records: { accepted: 0, duplicate: existingMessage.record_count ?? 0, rejected: 0 },
        messages: { accepted: 0, duplicate: 1, quarantined: 0 },
      },
      records: [],
      duplicate_record_keys: [],
      errors: [],
      quarantine_id: null,
      quarantine_status: null,
    };
  }

  if (!parsed.ok) {
    const quarantineId = store.transaction(() =>
      store.upsertQuarantinedMessage({
        messageKey,
        messageId: envelope.messageId,
        subject: envelope.subject,
        sender: envelope.from,
        recipient: envelope.to,
        emailDate: envelope.date,
        sourceRef: envelope.sourceRef,
        rawEmail,
        errors: parsed.errors,
        now: nowIso,
      }),
    );
    const quarantine = store.getQuarantine(quarantineId);
    return {
      status: "quarantined",
      message_key: messageKey,
      subject: envelope.subject,
      data_date: "",
      email_summary: "",
      counts: {
        records: { accepted: 0, duplicate: 0, rejected: countRejectedRecords(parsed.errors) },
        messages: { accepted: 0, duplicate: 0, quarantined: 1 },
      },
      records: [],
      duplicate_record_keys: [],
      errors: parsed.errors,
      quarantine_id: quarantineId,
      quarantine_attempts: quarantine?.attempts ?? 1,
      quarantine_status: quarantine?.status ?? "open",
    };
  }

  const existingQuarantine = store.getQuarantineByMessageKey(messageKey);
  return store.transaction(() => {
    store.saveAcceptedMessage({
      messageKey,
      messageId: envelope.messageId,
      subject: envelope.subject,
      sender: envelope.from,
      recipient: envelope.to,
      emailDate: envelope.date,
      dataDate: parsed.document.data_date,
      emailSummary: parsed.document.email_summary,
      recordCount: parsed.records.length,
      now: nowIso,
    });

    const insertedKeys = [];
    const duplicateKeys = [];
    const results = [];
    for (const record of parsed.records) {
      const outcome = store.insertRecordIfAbsent(record, {
        messageKey,
        now: nowIso,
      });
      if (outcome.inserted) insertedKeys.push(record.idempotency_key);
      else duplicateKeys.push(record.idempotency_key);
      results.push({
        ...record,
        is_new: outcome.inserted,
        collected_at: nowIso,
      });
    }

    return {
      status: "accepted",
      message_key: messageKey,
      subject: envelope.subject,
      data_date: parsed.document.data_date,
      email_summary: parsed.document.email_summary,
      counts: {
        records: {
          accepted: insertedKeys.length,
          duplicate: duplicateKeys.length,
          rejected: 0,
        },
        messages: { accepted: 1, duplicate: 0, quarantined: 0 },
      },
      records: results,
      duplicate_record_keys: duplicateKeys,
      errors: [],
      quarantine_id: null,
      quarantine_status: null,
      resolved_quarantine_id: existingQuarantine?.id ?? null,
    };
  });
}

export function replayQuarantine(quarantineId, { store, rawEmail, now } = {}) {
  if (!store) throw new Error("replayQuarantine requires a store");
  const row = store.getQuarantine(Number(quarantineId));
  if (!row) {
    return {
      status: "not_found",
      error: {
        code: "QUARANTINE_NOT_FOUND",
        path: "quarantine_id",
        message: `Quarantine record ${quarantineId} was not found`,
      },
    };
  }
  let candidate;
  if (rawEmail !== undefined && rawEmail !== null) {
    candidate = rawEmail;
  } else {
    try {
      candidate = JSON.parse(row.raw_email);
    } catch {
      return {
        status: "quarantined",
        message_key: row.message_key,
        quarantine_id: row.id,
        quarantine_status: row.status,
        quarantine_attempts: row.attempts,
        errors: [
          {
            code: "QUARANTINE_RAW_EMAIL_INVALID",
            path: "raw_email",
            message: "Stored raw email is not valid JSON; provide rawEmail explicitly",
          },
        ],
        counts: {
          records: { accepted: 0, duplicate: 0, rejected: 1 },
          messages: { accepted: 0, duplicate: 0, quarantined: 1 },
        },
        records: [],
        duplicate_record_keys: [],
      };
    }
  }

  const result = ingestEmail(candidate, { store, now, messageKeyOverride: row.message_key });
  return {
    ...result,
    replay_of: row.id,
    quarantine_status: store.getQuarantine(row.id)?.status ?? result.quarantine_status ?? null,
    quarantine_attempts: store.getQuarantine(row.id)?.attempts ?? result.quarantine_attempts ?? null,
  };
}

export function queryRecords(store, filters = {}) {
  return store.queryRecords(filters);
}

export function getIntakeSummary(store) {
  return store.getSummary();
}

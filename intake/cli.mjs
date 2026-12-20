import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getIntakeSummary, ingestEmail, queryRecords, replayQuarantine } from "./service.mjs";
import { createSqliteStore } from "./store.mjs";
import { startIntakeServerFromEnv } from "./server.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURES_DIR = path.join(HERE, "fixtures");

export function loadFixture(name) {
  return JSON.parse(readFileSync(path.join(FIXTURES_DIR, name), "utf8"));
}

function stepSummary(result) {
  return {
    status: result.status,
    message_key: result.message_key,
    counts: result.counts,
    errors: result.errors,
    quarantine_id: result.quarantine_id ?? null,
    quarantine_status: result.quarantine_status ?? null,
    quarantine_attempts: result.quarantine_attempts ?? null,
    replay_of: result.replay_of ?? null,
    duplicate_reason: result.duplicate_reason ?? null,
  };
}

export function runDemo({ dbPath = ":memory:" } = {}) {
  const store = createSqliteStore(dbPath);
  try {
    const valid = loadFixture("valid-mixed-email.json");
    const invalid = loadFixture("invalid-anonymous-customer-email.json");
    const corrected = loadFixture("corrected-procurement-signal-email.json");

    const validIngest = ingestEmail(valid, { store, now: "2026-12-21T02:10:00.000Z" });
    const validDuplicate = ingestEmail(valid, { store, now: "2026-12-21T02:11:00.000Z" });
    const invalidIngest = ingestEmail(invalid, { store, now: "2026-12-21T02:12:00.000Z" });
    const quarantineId = invalidIngest.quarantine_id;
    const invalidReplaySame = replayQuarantine(quarantineId, {
      store,
      now: "2026-12-21T02:13:00.000Z",
    });
    const invalidReplayCorrected = replayQuarantine(quarantineId, {
      store,
      rawEmail: corrected,
      now: "2026-12-21T02:14:00.000Z",
    });
    const correctedReplayDuplicate = replayQuarantine(quarantineId, {
      store,
      rawEmail: corrected,
      now: "2026-12-21T02:15:00.000Z",
    });

    const summary = getIntakeSummary(store);
    const records = queryRecords(store, { limit: 1000 }).map((record) => ({
      idempotency_key: record.idempotency_key,
      record_type: record.record_type,
      category: record.category,
      company: record.company,
      country: record.country,
      email: record.email,
      phone: record.phone,
      website: record.website,
      product_line: record.product_line,
      source_url: record.source_url,
      confidence: record.confidence,
      verification_status: record.verification_status,
      outreach_eligible: record.outreach_eligible,
    }));

    return {
      synthetic_only: true,
      db: dbPath,
      steps: {
        valid_ingest: stepSummary(validIngest),
        valid_duplicate: stepSummary(validDuplicate),
        invalid_ingest: stepSummary(invalidIngest),
        invalid_replay_same: stepSummary(invalidReplaySame),
        invalid_replay_corrected: stepSummary(invalidReplayCorrected),
        corrected_replay_duplicate: stepSummary(correctedReplayDuplicate),
      },
      summary,
      sample_records: records,
    };
  } finally {
    store.close();
  }
}

export function runIngestFile({ file, dbPath }) {
  const email = JSON.parse(readFileSync(path.resolve(file), "utf8"));
  const store = createSqliteStore(dbPath);
  try {
    return ingestEmail(email, { store });
  } finally {
    store.close();
  }
}

export function runQuery({ dbPath, filters = {} }) {
  const store = createSqliteStore(dbPath);
  try {
    return {
      records: queryRecords(store, filters),
      summary: getIntakeSummary(store),
    };
  } finally {
    store.close();
  }
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        args[key] = next;
        i += 1;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0] || "demo";
  const dbPath = args.db || "data/overseas-intake.sqlite";

  if (command === "demo") {
    const report = runDemo({ dbPath: args.db || ":memory:" });
    if (args.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log("Synthetic overseas opportunity intake demo (no real mailbox, no production DB)");
      console.log(JSON.stringify(report, null, 2));
    }
    return;
  }

  if (command === "ingest") {
    if (!args.file) throw new Error("ingest requires --file <email-envelope.json>");
    const result = runIngestFile({ file: args.file, dbPath });
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (command === "query") {
    const filters = {};
    for (const key of [
      "category",
      "country",
      "product_line",
      "record_type",
      "verification_status",
      "message_key",
    ]) {
      if (args[key]) filters[key] = args[key];
    }
    if (args.limit) filters.limit = Number(args.limit);
    if (args.offset) filters.offset = Number(args.offset);
    const result = runQuery({ dbPath, filters });
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (command === "stats") {
    const store = createSqliteStore(dbPath);
    try {
      console.log(JSON.stringify(getIntakeSummary(store), null, 2));
    } finally {
      store.close();
    }
    return;
  }

  if (command === "purge") {
    if (!args.before) throw new Error("purge requires --before <ISO timestamp>");
    const cutoff = new Date(args.before);
    if (Number.isNaN(cutoff.getTime())) throw new Error("--before must be a valid ISO timestamp");
    const store = createSqliteStore(dbPath);
    try {
      console.log(JSON.stringify(store.purgeBefore(cutoff.toISOString()), null, 2));
    } finally {
      store.close();
    }
    return;
  }

  if (command === "serve") {
    await startIntakeServerFromEnv();
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

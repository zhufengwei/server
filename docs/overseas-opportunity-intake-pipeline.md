# Overseas opportunity email intake pipeline (local implementation)

> **Status:** local, dependency-free Node 24 implementation with a local SQLite adapter and a testable HTTP/n8n boundary. This delivery does **not** connect to a real mailbox, production database, DNS, deployment or external outreach service. No production migration or deployment was performed.

## 1. Repository audit and platform decision

Audit performed against `main` at base commit `89b317a53e7cda5d0cafb52987c87a47774ccdfe`:

- This repository contains the static bilingual NOMI GLOBAL website, its generated Chinese page, validation scripts and documentation.
- It contains **no existing n8n workflow**, database schema/migration, data-pool service or production database configuration for this pipeline.
- Therefore no existing production platform or table was assumed, connected or modified.
- The local test storage is Node 24's built-in `node:sqlite` (`DatabaseSync`). It requires no npm dependencies, paid service, credentials or external service.
- A separate local workstation n8n 3.6.8 instance exists outside this repository; it was not connected to this pipeline, a real mailbox or production data. The workflow JSON in this change is importable and uses credential references/placeholders only.

## 2. Architecture

```text
Email (IMAP / synthetic webhook input)
  -> n8n workflow: normalize envelope, subject filter, retry/error boundary
  -> local intake HTTP server (intake/server.mjs)
  -> intake/parser.mjs + intake/contract.mjs
       subject validation, single JSON code-block extraction, strict schema validation,
       business-rule enforcement, classification, stable idempotency keys
  -> intake/service.mjs
       message/record idempotency, atomic accept or quarantine, replay, queries
  -> intake/store.mjs (SQLite local adapter)
       messages / records / quarantine / pipeline_errors
```

Files:

| File | Purpose |
| --- | --- |
| `intake/contract.mjs` | Contract constants, subject patterns, enums, URL/date/email checks and record business-rule validation. |
| `intake/parser.mjs` | Email envelope normalization, single JSON fenced-block extraction, classification, canonical idempotency keys. |
| `intake/service.mjs` | Ingest orchestration, duplicate detection, quarantine, retry/replay, queries. |
| `intake/store.mjs` | Private-by-default local SQLite adapter (`:memory:` for tests, file path for local persistence), indexes, summary and retention purge. |
| `intake/server.mjs` | Local HTTP API used by the n8n workflow and synthetic tests. Binds `127.0.0.1` by default and requires a configured API token on every non-`/health` route. |
| `intake/cli.mjs` | Reproducible synthetic demo, ingest, query, stats, purge and serve commands. |
| `intake/n8n/overseas-opportunity-intake.n8n.json` | Importable n8n workflow with email trigger, synthetic webhook test entry, subject filter, core HTTP call, retry/error log and status routes. |
| `intake/fixtures/` | Synthetic-only email envelopes plus the Issue #59 public research sample fixture (conservatively mapped, with optional public `phone` values). |
| `tests/overseas-intake.test.mjs` | Automated contract, idempotency, quarantine/replay, query isolation, persistence, n8n JSON and HTTP end-to-end tests. |

## 3. Data contract and field mapping

The authoritative contract is [`docs/gpt-overseas-opportunity-email-data-format.md`](gpt-overseas-opportunity-email-data-format.md) (merged in PR #58 and corrected by PR #60; the optional `phone` field is added in PR #61 and remains backward-compatible with emails that omit it).

### Subject formats

Only these subjects are accepted:

- `五类产品海外商机数据｜YYYY-MM-DD`
- `NOMI Daily Leads YYYY-MM-DD`

The date must be a real calendar date. `五类产品` is a legacy trigger keyword; `product_line` still uses all seven enum values.

### JSON envelope and record fields

The email body must contain **exactly one** fenced ```` ```json ```` code block. Data in prose outside the block is never extracted. Missing, multiple, malformed or non-object JSON blocks are quarantined with an actionable error code.

| JSON field | SQLite `records` column | Notes |
| --- | --- | --- |
| `schema_version` | message metadata | Must be `"1.0"`. |
| `data_date` | `messages.data_date` | `YYYY-MM-DD`, validated calendar date. |
| `email_summary` | `messages.email_summary` | Non-empty, maximum 120 characters. |
| `record_type` | `record_type` | `customer`, `supplier`, `procurement_signal` or `data_source`. |
| `company` | `company` | Required for `customer`, `supplier` and `data_source`; may be empty for an anonymous signal. |
| `country` | `country` | Preserved for query isolation. |
| `contact_name`, `email`, `phone`, `website` | same columns | Contact evidence; `email` must be valid when non-empty; `phone` is optional (missing/empty stored as `""`) and, when present, must be a phone number using digits with optional `+`, spaces, dashes or parentheses; URLs must be direct HTTP(S) URLs, never Google redirect links. |
| `demand` | `demand` | Preserved lead/source detail. |
| `product_line` | `product_line` | Empty or one of the 7 enum values: 电力配件、光伏配件、热泵及配件、储能配套配件、液冷组件、消防模块、定制机床加工. |
| `source_url` | `source_url` | Required direct URL; provenance is always retained. |
| `record_date` | `record_date` | Empty or valid `YYYY-MM-DD` (published/observed date of this record). |
| `confidence` | `confidence` | Finite number between 0 and 1. |
| `verification_status` | `verification_status` | Only `已核实` or `待核实`. |
| `outreach_eligible` | `outreach_eligible` | Boolean; `true` is allowed only for a verified `customer` with a valid email and confidence >= 0.7. Current phase sends no outreach. |
| `evidence` | `evidence` | Required source-basis sentence. |
| — | `category` | Derived classification (see below). |
| — | `idempotency_key` | Stable `rec_<sha256 prefix>` key. |
| — | `source_ref`, `observed_at`, `collected_at` | Message reference, email/observed timestamp and ingestion timestamp. |

### Category and organization classification

| `record_type` | `category` | Meaning |
| --- | --- | --- |
| `customer` | `overseas_demand` | Overseas demand-side organizations (buyers, distributors, EPCs, installers, project owners). |
| `supplier` | `china_supply` | Chinese manufacturers/factories/suppliers. |
| `procurement_signal` | `market_signal` | Anonymous, incomplete, low-confidence or unverified non-company market signals. |
| `data_source` | `data_source` | Source/platform/directory evidence record. |

Overseas demand and Chinese supply records are stored and queried as separate categories; queries can also filter by country, product line, record type, verification status and message key.

### Business-rule enforcement

- Anonymous, company-less, contact-less (`contact_name`, `email`, `phone`, `website` all empty), low-confidence (`confidence < 0.6`) or `待核实` company leads cannot be `customer` or `supplier`; validation fails with an actionable error instead of silently reclassifying or storing them.
- `procurement_signal` must use `verification_status = 待核实` and `outreach_eligible = false`.
- `data_source` keeps `contact_name`, `email` and `phone` empty, has a source title in `company`, a direct `website` URL and `outreach_eligible = false`; its status may be `已核实` or `待核实`.
- `phone` is optional in incoming JSON; missing values are normalized to `""`, and existing local SQLite files are migrated by adding the `phone` column. A valid phone counts as a contact channel, but `outreach_eligible` still requires a valid email.
- Google redirect URLs (`google.*/url?q=...`) are rejected with `SOURCE_URL_GOOGLE_REDIRECT` / `URL_GOOGLE_REDIRECT`.
- Subject and body validation errors quarantine the entire message atomically: no partial record is inserted.

Actionable error codes include `SUBJECT_UNSUPPORTED`, `SUBJECT_DATE_INVALID`, `JSON_BLOCK_MISSING`, `JSON_BLOCK_MULTIPLE`, `JSON_BLOCK_MALFORMED`, `JSON_INVALID`, `JSON_NOT_OBJECT`, `FIELD_MISSING`, `FIELD_TYPE_INVALID`, `RECORD_TYPE_INVALID`, `PRODUCT_LINE_INVALID`, `VERIFICATION_STATUS_INVALID`, `RECORD_DATE_INVALID`, `URL_INVALID`, `SOURCE_URL_GOOGLE_REDIRECT`, `EMAIL_INVALID`, `PHONE_INVALID`, `CONFIDENCE_OUT_OF_RANGE`, `ANONYMOUS_MUST_BE_PROCUREMENT_SIGNAL`, `MISSING_CONTACT_MUST_BE_PROCUREMENT_SIGNAL`, `LOW_CONFIDENCE_MUST_BE_PROCUREMENT_SIGNAL`, `UNVERIFIED_MUST_BE_PROCUREMENT_SIGNAL`, `OUTREACH_ELIGIBLE_INVALID`, `DATA_SOURCE_CONTACT_MUST_BE_EMPTY`, `PROCUREMENT_SIGNAL_MUST_BE_PENDING` and `EVIDENCE_REQUIRED`. Each error carries `code`, `path` and `message`.

## 4. Idempotency, quarantine and replay

### Stable keys

- **Message key:** `msg_<sha256 prefix>` based on Gmail/IMAP `Message-ID` plus subject when available; otherwise a hash of subject plus normalized body.
- **Record key:** `rec_<sha256 prefix>` based on a type-specific canonical payload, not just a title:
  - `customer` / `supplier`: normalized company + website domain, email or canonical source URL.
  - `procurement_signal`: canonical source URL + normalized company + normalized demand.
  - `data_source`: canonical source/website URL + normalized company.
- Re-delivering an accepted message returns `status: "duplicate"` with zero new records.
- Replaying the same record from a new message returns `accepted` with `accepted: 0` and `duplicate: N`; the `records` table keeps one row per `idempotency_key`.

### Quarantine and replay

- Invalid messages are stored in `quarantine` with raw envelope JSON, categorized errors, attempt count and `open`/`resolved` status. Repeated delivery increments attempts instead of creating duplicates.
- `POST /replay` with `{ "quarantine_id": ..., "raw_email": ... }` re-runs the contract checks against stored or corrected raw input under the same message key. A valid replay moves the message to `accepted`, resolves the quarantine row and inserts records atomically; repeating it is idempotent.
- `GET /quarantine?status=open` lists unresolved failures with reasons and attempt counts.

## 5. Local setup and tests

Requirements: Node.js 24+ (built-in `node:sqlite`), no `npm install` or third-party dependencies.

```bash
# Run automated tests
node --test tests/*.test.mjs

# Run the reproducible synthetic end-to-end demo (in-memory SQLite)
node intake/cli.mjs demo --json

# Generate a local API token and start the intake API
export OVERSEAS_INTAKE_TOKEN="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
node intake/server.mjs

# Optional file-based CLI operations
node intake/cli.mjs ingest --db data/overseas-intake.sqlite --file intake/fixtures/valid-mixed-email.json
node intake/cli.mjs query --db data/overseas-intake.sqlite --category overseas_demand
node intake/cli.mjs stats --db data/overseas-intake.sqlite
node intake/cli.mjs purge --db data/overseas-intake.sqlite --before 2027-01-01T00:00:00.000Z
```

Environment variables for `intake/server.mjs`:

| Variable | Default | Notes |
| --- | --- | --- |
| `OVERSEAS_INTAKE_DB` | `data/overseas-intake.sqlite` | Local private SQLite file; ignored by git. |
| `OVERSEAS_INTAKE_HOST` | `127.0.0.1` | Keep localhost unless n8n in Docker must reach it on a trusted private network. |
| `OVERSEAS_INTAKE_PORT` | `5681` | HTTP port. |
| `OVERSEAS_INTAKE_URL` | workflow fallback `http://host.docker.internal:5681` | Set in the n8n environment to point the workflow at the intake service. |
| `OVERSEAS_INTAKE_TOKEN` | none — **required** | API token (never commit it). Server refuses to start without it; non-loopback bind also requires at least 16 characters. Clients send `Authorization: Bearer <token>` or `X-Intake-Token: <token>`; only `GET /health` is unauthenticated. |

### API authentication

All routes except `GET /health` return `401 UNAUTHORIZED` when the bearer token / `X-Intake-Token` header is missing or wrong. The server fails closed at startup when `OVERSEAS_INTAKE_TOKEN` is absent, and rejects a non-loopback `listen()` when the token is shorter than 16 characters. Keep tokens in the shell/n8n environment or a secret manager; never commit them to the workflow JSON or repository.

```bash
curl -s http://127.0.0.1:5681/health
curl -s -H "X-Intake-Token: $OVERSEAS_INTAKE_TOKEN" http://127.0.0.1:5681/stats
```

The synthetic demo uses `intake/fixtures/valid-mixed-email.json` (1 customer, 1 supplier, 1 procurement signal, 1 data source), re-delivers it as a duplicate, ingests an invalid anonymous-customer email into quarantine, retries it, replays a corrected signal, and prints status/category counts and sanitized synthetic records.

### Issue #59 public research sample fixture

`intake/fixtures/real-public-sample-2026-12-21.json` maps the 2026-12-21 public research sample from Issue #59 (27 records) conservatively under the PR #58/#60 contract with the optional `phone` field added in PR #61:

- 12 Chinese manufacturers/factories → `supplier` / `china_supply` (`已核实` against their public official websites; independent identity/capacity/certification due diligence remains a separate step), with only explicitly published emails and websites.
- 13 overseas channel/project organizations and 2 macro market signals → `procurement_signal` / `market_signal` / `待核实`, because the sample does not establish confirmed purchases from Chinese suppliers; none is misclassified as `customer` or marked `outreach_eligible`.
- Provenance fields `source_url`, `record_date`, `observed_at`/`collected_at`, `country`, `product_line` and `evidence` are preserved for every record.
- Publicly listed phone numbers from the source sample are stored in the optional `phone` field (11 of 27 records: 9 Chinese suppliers plus Thermal Earth and Hawco); records without a published phone store `""`. No contacts, phone numbers or dates were invented.

## 6. n8n workflow setup

Workflow file: `intake/n8n/overseas-opportunity-intake.n8n.json`.

1. Import the JSON in n8n (keep it inactive until checked).
2. On `监听海外商机邮件` (`Email Trigger (IMAP)`) select your n8n Email (IMAP) credential. **No credential, password or token is stored in the workflow JSON.**
3. Start `node intake/server.mjs` with `OVERSEAS_INTAKE_TOKEN` set. Set the same `OVERSEAS_INTAKE_TOKEN` and `OVERSEAS_INTAKE_URL` in the n8n environment; both HTTP nodes send `X-Intake-Token: {{ $env.OVERSEAS_INTAKE_TOKEN }}`. For n8n in Docker on the same workstation, bind the intake service to a private/trusted interface (at least 16-character token required) or use an equivalent private network; do not expose it publicly. The API has no user login beyond the shared API token and is intended for localhost/private use only.
4. The workflow nodes provide:
   - email trigger plus a disabled synthetic webhook test entry (`POST /webhook/overseas-opportunity-intake-synthetic`);
   - envelope normalization and strict subject filter;
   - HTTP call to `/ingest` with `retryOnFail`, `maxTries: 3` and `continueErrorOutput`;
   - error branch that posts transport errors to `/errors` and ends;
   - routes for `accepted` (success), `duplicate` (idempotent skip) and `quarantined` (failure isolation);
   - no outbound email/outreach node.
5. Synthetic workflow test without a mailbox: temporarily enable `合成邮件测试入口` and POST a fixture from `intake/fixtures/` to its webhook path while the local server is running. Live mailbox ingestion was **not** tested and must not be enabled without owner approval.

### Synthetic n8n execution verification (isolated n8n 3.6.8)

The workflow was executed in a throwaway n8n 3.6.8 container against the local intake server with `OVERSEAS_INTAKE_URL` and `OVERSEAS_INTAKE_TOKEN` supplied as environment variables. The throwaway copy enabled only the synthetic Webhook node and disabled the IMAP trigger; no mailbox credential was used. The HTTP Request node's JSON body (`={{ JSON.stringify($json) }}` with `specifyBody: "json"`) arrived at `/ingest` as a parsed JSON object and authenticated with `X-Intake-Token`:

```text
valid fixture    -> HTTP 200, status=accepted,    records accepted=4, duplicate=0, rejected=0
same fixture     -> HTTP 200, status=duplicate,   records accepted=0, duplicate=4, rejected=0
invalid fixture  -> HTTP 200, status=quarantined, records accepted=0, duplicate=0, rejected=1
server /stats    -> messages accepted=1 quarantined=1; records total=4 (one per category); quarantine open=1
replay corrected -> HTTP 200, status=accepted, quarantine_status=resolved
server /stats    -> messages accepted=2 quarantined=0; records total=5; quarantine open=0 resolved=1
```

The isolated workflow copy was discarded after the test; the committed workflow remains inactive with the IMAP trigger unconfigured and the synthetic webhook disabled by default.

## 7. Operational controls

- **Private by default:** server binds `127.0.0.1`, requires `OVERSEAS_INTAKE_TOKEN` on all non-health routes, and stores its SQLite file under `data/` (git-ignored). Do not commit database files, tokens or raw email fixtures containing real personal data.
- **Monitoring:** `GET /health` (unauthenticated liveness), `GET /stats` (message status, record totals by category/type, quarantine open/resolved, pipeline error count), `GET /records` filters, `GET /quarantine?status=open`, `GET /errors` (all non-health endpoints require the token).
- **Retention/deletion:** use `purgeBefore(cutoffIso)` / `node intake/cli.mjs purge --before ...` to delete messages, records, quarantine rows and pipeline errors older than a cutoff. Choose a retention period with the owner before production use.
- **Production database boundary:** `SqliteIntakeStore` in `intake/store.mjs` is the local adapter. A production adapter must implement the same methods (`getMessage`, `transaction`, `insertRecordIfAbsent`, `saveAcceptedMessage`, `upsertQuarantinedMessage`, `queryRecords`, `getSummary`, `purgeBefore`, quarantine/error methods) and be injected into `intake/service.mjs`; no production adapter or migration is included or claimed.

## 8. Explicit scope boundaries

- No real mailbox connected; no live email fetched or sent.
- No production database, Notion workspace, DNS record or deployment touched.
- No automatic outreach or cold-email sending in this phase.
- No credentials or secrets committed; no credentials were requested in GitHub comments.
- Live n8n runtime with a real IMAP mailbox was not exercised; the workflow was executed with the synthetic Webhook entry against the local service (see above). Tests cover contract validation, local SQLite core, authenticated HTTP server end-to-end flow, CLI demo, Issue #59 public sample mapping, and workflow JSON structure.

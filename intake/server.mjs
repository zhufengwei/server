import { createServer } from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { getIntakeSummary, ingestEmail, queryRecords, replayQuarantine } from "./service.mjs";
import { createSqliteStore } from "./store.mjs";

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

async function readJsonBody(req, maxBodyBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBodyBytes) {
      const error = new Error("Request body is too large");
      error.code = "BODY_TOO_LARGE";
      throw error;
    }
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch (cause) {
    const error = new Error(`Request body is not valid JSON: ${cause.message}`);
    error.code = "REQUEST_JSON_INVALID";
    throw error;
  }
}

export function createIntakeServer({ store, maxBodyBytes = 2 * 1024 * 1024 } = {}) {
  if (!store) throw new Error("createIntakeServer requires a store");
  let activeStore = store;

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const route = url.pathname.replace(/\/+$/, "") || "/";

      if (req.method === "GET" && route === "/health") {
        sendJson(res, 200, {
          ok: true,
          service: "overseas-opportunity-intake",
          time: new Date().toISOString(),
        });
        return;
      }

      if (req.method === "GET" && route === "/stats") {
        sendJson(res, 200, getIntakeSummary(activeStore));
        return;
      }

      if (req.method === "GET" && route === "/records") {
        const filters = {};
        for (const key of [
          "category",
          "country",
          "product_line",
          "record_type",
          "verification_status",
          "message_key",
        ]) {
          if (url.searchParams.has(key)) filters[key] = url.searchParams.get(key);
        }
        for (const key of ["limit", "offset"]) {
          if (url.searchParams.has(key)) {
            const value = Number(url.searchParams.get(key));
            if (Number.isInteger(value)) filters[key] = value;
          }
        }
        const records = queryRecords(activeStore, filters);
        sendJson(res, 200, { filters, count: records.length, records });
        return;
      }

      if (req.method === "GET" && route === "/quarantine") {
        const status = url.searchParams.get("status") || undefined;
        const items = activeStore.listQuarantine({ status });
        sendJson(res, 200, {
          count: items.length,
          quarantine: items.map((item) => ({
            id: item.id,
            message_key: item.message_key,
            subject: item.subject,
            source_ref: item.source_ref,
            errors: item.errors,
            attempts: item.attempts,
            status: item.status,
            created_at: item.created_at,
            updated_at: item.updated_at,
            resolved_at: item.resolved_at,
          })),
        });
        return;
      }

      if (req.method === "GET" && route === "/errors") {
        const limit = Number(url.searchParams.get("limit") ?? 100);
        const errors = activeStore.listPipelineErrors(limit);
        sendJson(res, 200, { count: errors.length, errors });
        return;
      }

      if (req.method === "POST" && route === "/ingest") {
        const body = await readJsonBody(req, maxBodyBytes);
        const result = ingestEmail(body, { store: activeStore });
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "POST" && route === "/replay") {
        const body = await readJsonBody(req, maxBodyBytes);
        if (body.quarantine_id === undefined || body.quarantine_id === null) {
          sendJson(res, 400, {
            error: {
              code: "QUARANTINE_ID_REQUIRED",
              message: "quarantine_id is required",
            },
          });
          return;
        }
        const result = replayQuarantine(body.quarantine_id, {
          store: activeStore,
          rawEmail: body.raw_email,
        });
        sendJson(res, result.status === "not_found" ? 404 : 200, result);
        return;
      }

      if (req.method === "POST" && route === "/errors") {
        const body = await readJsonBody(req, maxBodyBytes);
        const id = activeStore.recordPipelineError({
          source: body.source ?? "http",
          message: body.message ?? "Unknown pipeline error",
          detail: typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? ""),
          now: new Date().toISOString(),
        });
        sendJson(res, 200, { ok: true, id });
        return;
      }

      if (["GET", "POST", "PUT", "PATCH", "DELETE"].includes(req.method ?? "")) {
        sendJson(res, 404, {
          error: { code: "NOT_FOUND", message: `No route for ${req.method} ${route}` },
        });
        return;
      }
      sendJson(res, 405, { error: { code: "METHOD_NOT_ALLOWED", message: "Method not allowed" } });
    } catch (error) {
      if (error.code === "BODY_TOO_LARGE") {
        sendJson(res, 413, { error: { code: error.code, message: error.message } });
        return;
      }
      if (error.code === "REQUEST_JSON_INVALID") {
        sendJson(res, 400, { error: { code: error.code, message: error.message } });
        return;
      }
      sendJson(res, 500, {
        error: {
          code: "INTERNAL_ERROR",
          message: error.message ?? "Internal server error",
        },
      });
    }
  });

  return {
    server,
    store: activeStore,
    listen({ host = "127.0.0.1", port = 5681 } = {}) {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          const address = server.address();
          const actualPort = typeof address === "object" && address ? address.port : port;
          resolve({
            host,
            port: actualPort,
            url: `http://${host === "0.0.0.0" ? "127.0.0.1" : host}:${actualPort}`,
          });
        });
      });
    },
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

export function startIntakeServerFromEnv() {
  const dbPath = path.resolve(process.cwd(), process.env.OVERSEAS_INTAKE_DB || "data/overseas-intake.sqlite");
  const host = process.env.OVERSEAS_INTAKE_HOST || "127.0.0.1";
  const port = Number(process.env.OVERSEAS_INTAKE_PORT || 5681);
  const store = createSqliteStore(dbPath);
  const app = createIntakeServer({ store });
  return app
    .listen({ host, port })
    .then((info) => {
      console.log(`[overseas-intake] listening on ${info.url} (db: ${dbPath})`);
      if (host === "0.0.0.0") {
        console.warn("[overseas-intake] WARNING: bound to 0.0.0.0; keep this service on a private trusted network only.");
      }
      const shutdown = async () => {
        await app.close();
        store.close();
        process.exit(0);
      };
      process.on("SIGINT", shutdown);
      process.on("SIGTERM", shutdown);
      return { ...app, info, dbPath };
    })
    .catch((error) => {
      store.close();
      throw error;
    });
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  startIntakeServerFromEnv().catch((error) => {
    console.error("[overseas-intake] failed to start:", error.message);
    process.exit(1);
  });
}

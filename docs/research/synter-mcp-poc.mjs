// Isolated Synter MCP audit PoC for Issue #62.
// Usage: node docs/research/synter-mcp-poc.mjs --repo=<path-to-synter-mcp-audit>
//
// Safety: no production Synter key, no real ad accounts, no payment. All backend
// endpoints used with a non-empty SYNTER_API_KEY are loopback HTTP servers in this
// process. All other no-key calls stay inside the local sandbox. The Meta URL check
// stubs global fetch and never touches the network.
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";

const repoArg = process.argv.find((a) => a.startsWith("--repo="));
const CLONE = path.resolve(repoArg ? repoArg.slice("--repo=".length) : process.cwd());
const sdkBase = pathToFileURL(path.join(CLONE, "node_modules/@modelcontextprotocol/sdk/dist/esm/client/")).href;
const { Client } = await import(`${sdkBase}index.js`);
const { StdioClientTransport } = await import(`${sdkBase}stdio.js`);
const SERVER = path.join(CLONE, "dist/index.js");

const baseEnv = () => ({
  PATH: process.env.PATH ?? "",
  SystemRoot: process.env.SystemRoot ?? "",
  TEMP: process.env.TEMP ?? "",
});

async function withClient(extraEnv, args, fn) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [SERVER, ...args],
    env: { ...baseEnv(), ...extraEnv },
    stderr: "ignore",
  });
  const client = new Client({ name: "synter-audit-poc", version: "0.0.0" }, { capabilities: {} });
  await client.connect(transport);
  try {
    return await fn(client);
  } finally {
    await client.close();
  }
}

function textOf(res) {
  return (res.content ?? []).map((c) => c.text ?? "").join("\n");
}
function jsonOf(res) {
  return JSON.parse(res.content?.[0]?.text ?? "{}");
}

const out = {};

// 1) Keyless default surface and mock evidence.
out.default_no_key = await withClient({}, [], async (client) => {
  const { tools } = await client.listTools();
  const readOnly = tools.filter((t) => t.annotations?.readOnlyHint === true).map((t) => t.name);
  const destructive = tools.filter((t) => t.annotations?.destructiveHint === true).map((t) => t.name);
  const campaigns = jsonOf(await client.callTool({ name: "list_campaigns", arguments: { platform: "google" } }));
  const leads = jsonOf(await client.callTool({ name: "prospector_get_leads", arguments: {} }));
  const warm = jsonOf(await client.callTool({ name: "prospector_get_warm_intros", arguments: { limit: 5 } }));
  const addLeads = await client.callTool({
    name: "prospector_add_leads",
    arguments: { leads: [{ email: "a@example.com", first_name: "A" }, { email: "b@example.com", first_name: "B" }] },
  });
  return {
    tool_count: tools.length,
    read_only_count: readOnly.length,
    destructive_count: destructive.length,
    read_only_tools: readOnly,
    list_campaigns: {
      sandbox: campaigns.sandbox,
      notice: campaigns.notice,
      total_campaigns: campaigns.total_campaigns,
      first_campaign_id: campaigns.campaigns?.[0]?.campaign_id,
    },
    prospector_get_leads: {
      sandbox: leads.sandbox,
      notice: leads.notice,
      first_lead: leads.leads?.[0],
    },
    prospector_get_warm_intros: {
      sandbox: warm.sandbox,
      notice: warm.notice,
      first_path: warm.warm_intro_paths?.[0],
    },
    prospector_add_leads_without_key: {
      isError: addLeads.isError,
      excerpt: textOf(addLeads).slice(0, 260),
    },
  };
});

// 2) ad-ops toolset.
out.ad_ops = await withClient({}, ["--toolset", "ad-ops"], async (client) => {
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name);
  const res = await client.callTool({ name: "prospector_create_campaign", arguments: { name: "x" } });
  return {
    tool_count: tools.length,
    has_list_campaigns: names.includes("list_campaigns"),
    has_search: names.includes("search"),
    has_prospector_get_leads: names.includes("prospector_get_leads"),
    has_draft_organic_post: names.includes("draft_organic_post"),
    call_blocked: { isError: res.isError, excerpt: textOf(res).slice(0, 220) },
  };
});

// 3) read-only mode.
out.read_only = await withClient({}, ["--read-only"], async (client) => {
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name);
  const pause = await client.callTool({ name: "pause_campaign", arguments: { platform: "google", campaign_id: "demo" } });
  const unknown = await client.callTool({ name: "unknown_arbitrary_mutation", arguments: {} });
  const gaql = jsonOf(await client.callTool({ name: "run_gaql_query", arguments: { query: "SELECT campaign.id FROM campaign LIMIT 1" } }));
  return {
    tool_count: tools.length,
    has_run_gaql_query: names.includes("run_gaql_query"),
    has_pause_campaign: names.includes("pause_campaign"),
    has_run_tool: names.includes("run_tool"),
    pause_blocked: { isError: pause.isError, excerpt: textOf(pause).slice(0, 180) },
    unknown_blocked: { isError: unknown.isError, excerpt: textOf(unknown).slice(0, 180) },
    run_gaql_query_sandbox: { sandbox: gaql.sandbox, first_row: gaql.rows?.[0] ?? null },
  };
});

// 4) BYOC mode with synthetic credentials (no network touched).
const googleEnv = {
  GOOGLE_ADS_DEVELOPER_TOKEN: "synthetic-dev-token",
  GOOGLE_ADS_CUSTOMER_ID: "1234567890",
  GOOGLE_ADS_ACCESS_TOKEN: "synthetic-access-token",
};
out.byoc_google = await withClient(googleEnv, [], async (client) => {
  const list = jsonOf(await client.callTool({ name: "list_campaigns", arguments: { platform: "google" } }));
  const wrong = await client.callTool({ name: "run_gaql_query", arguments: { query: "SELECT campaign.id FROM campaign", customer_id: "9999999999" } });
  const pause = await client.callTool({ name: "pause_campaign", arguments: { platform: "google", campaign_id: "123" } });
  return {
    list_campaigns_with_byoc_creds: { sandbox: list.sandbox, first_campaign_id: list.campaigns?.[0]?.campaign_id },
    wrong_account_guard: { isError: wrong.isError, excerpt: textOf(wrong).slice(0, 220) },
    mutation_guard: { isError: pause.isError, excerpt: textOf(pause).slice(0, 220) },
  };
});

out.byoc_multi_platform = await withClient({
  ...googleEnv,
  META_ACCESS_TOKEN: "synthetic-meta-token",
  META_AD_ACCOUNT_ID: "act_99999",
}, [], async (client) => {
  const res = await client.callTool({ name: "run_gaql_query", arguments: { query: "SELECT campaign.id FROM campaign" } });
  return { isError: res.isError, excerpt: textOf(res).slice(0, 220) };
});

out.byoc_stackadapt_only = await withClient({
  STACKADAPT_API_KEY: "synthetic-stackadapt-key",
  STACKADAPT_ADVERTISER_ID: "synthetic-advertiser",
}, [], async (client) => {
  const perf = jsonOf(await client.callTool({ name: "get_performance", arguments: { platform: "stackadapt" } }));
  return {
    get_performance_stackadapt_with_byoc_creds: {
      sandbox: perf.sandbox,
      notice: perf.notice?.slice(0, 120),
      platform: perf.platform,
    },
  };
});

// 5) Loopback fake API: allowlist bypass and dynamic dispatch.
const captured = [];
const fakeServer = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    captured.push({
      method: req.method,
      url: req.url,
      authorization: req.headers.authorization ?? null,
      xSynterKey: req.headers["x-synter-key"] ?? null,
      body: body ? JSON.parse(body) : null,
    });
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url?.startsWith("/api/mcp/tools/catalog")) {
      res.end(JSON.stringify({ tools: [{ name: "dyn_echo", description: "synthetic dynamic tool", kind: "readonly" }] }));
    } else if (req.url?.startsWith("/api/mcp/tools/")) {
      res.end(JSON.stringify({ ok: true, dynamic: true }));
    } else {
      res.end(JSON.stringify({ success: true, rows: [], fake_backend: true }));
    }
  });
});
await new Promise((resolve) => fakeServer.listen(0, "127.0.0.1", resolve));
const port = fakeServer.address().port;
const fakeBase = `http://127.0.0.1:${port}`;

out.allowlist_and_fake_backend = await withClient({
  SYNTER_API_KEY: "syn_test_fake_key_not_real_1234567890",
  SYNTER_API_URL: fakeBase,
  SYNTER_ARTIFACT_API_URL: fakeBase,
  SYNTER_ALLOWED_ACCOUNTS: "1234567890",
}, [], async (client) => {
  captured.length = 0;
  const blocked = await client.callTool({
    name: "list_campaigns",
    arguments: { platform: "google", account_id: "9999999999" },
  });
  const blockedRequestCount = captured.length;
  const bypass = await client.callTool({
    name: "run_tool",
    arguments: { script_name: "google_ads_list_campaigns", args: ["--customer-id", "9999999999"], platform: "google" },
  });
  const runToolRequests = captured.splice(0);
  const dyn = await client.callTool({ name: "dyn_echo", arguments: { note: "hello" } });
  const dynamicRequests = captured.splice(0);
  const dryRun = jsonOf(await client.callTool({
    name: "pause_campaign",
    arguments: { platform: "google", campaign_id: "123", dry_run: true },
  }));
  const dryRunRequests = captured.splice(0);
  return {
    list_campaigns_disallowed_top_level: {
      isError: blocked.isError,
      excerpt: textOf(blocked).slice(0, 220),
      requests_sent_before_block: blockedRequestCount,
    },
    run_tool_with_nested_account: {
      isError: bypass.isError,
      result_excerpt: textOf(bypass).slice(0, 180),
      captured_requests: runToolRequests,
    },
    dynamic_tool: {
      isError: dyn.isError,
      result_excerpt: textOf(dyn).slice(0, 180),
      captured_requests: dynamicRequests,
    },
    dry_run_with_fake_backend: {
      sandbox: dryRun.sandbox,
      dry_run_flag: dryRun.dry_run,
      cost_usd: dryRun.cost_usd,
      requests_sent_to_backend: dryRunRequests.length,
    },
  };
});

// 6) Loopback fake Prospector backend: what the local server actually sends.
const prospectorCalls = [];
const rpcServer = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const msg = body ? JSON.parse(body) : null;
    if (req.url === "/api/mcp/prospector") {
      if (msg?.method === "initialize") {
        res.writeHead(200, { "Content-Type": "application/json", "mcp-session-id": "fake-session-1" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { serverInfo: { name: "fake-prospector" } } }));
      } else if (msg?.method === "notifications/initialized") {
        res.writeHead(202);
        res.end();
      } else if (msg?.method === "tools/call") {
        prospectorCalls.push({ tool: msg.params?.name, arguments: msg.params?.arguments, sessionHeader: req.headers["mcp-session-id"] ?? null });
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          jsonrpc: "2.0",
          id: msg.id,
          result: { content: [{ type: "text", text: JSON.stringify({ fake_backend: true, echoed_tool: msg.params?.name }) }] },
        }));
      } else {
        res.writeHead(200); res.end("{}");
      }
    } else {
      res.writeHead(404); res.end("{}");
    }
  });
});
await new Promise((resolve) => rpcServer.listen(0, "127.0.0.1", resolve));
const rpcPort = rpcServer.address().port;
const rpcBase = `http://127.0.0.1:${rpcPort}`;

out.prospector_proxy = await withClient({
  SYNTER_API_KEY: "syn_test_fake_key_not_real_1234567890",
  SYNTER_API_URL: rpcBase,
  SYNTER_ARTIFACT_API_URL: rpcBase,
}, [], async (client) => {
  prospectorCalls.length = 0;
  const listRes = await client.callTool({ name: "prospector_get_leads", arguments: { search: "steel importer", page: 1 } });
  const addRes = await client.callTool({
    name: "prospector_add_leads",
    arguments: {
      campaign_id: "cmp_synthetic_1",
      leads: [
        { email: "first@example.com", first_name: "First", last_name: "One", company_name: "One Co", job_title: "Buyer" },
        { email: "second@example.com", first_name: "Second", last_name: "Two", company_name: "Two Co", job_title: "Director" },
      ],
    },
  });
  return {
    get_leads_result: textOf(listRes),
    add_leads_result: textOf(addRes),
    backend_calls: prospectorCalls,
  };
});

fakeServer.close();
rpcServer.close();

// 7) BYOC Meta URL construction with stubbed fetch (no network).
const byocMod = await import(pathToFileURL(path.join(CLONE, "dist/byoc-reader.js")).href);
let capturedMetaUrl = "";
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  capturedMetaUrl = String(url);
  return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { "content-type": "application/json" } });
};
try {
  await byocMod.executeByocMetaInsights(
    { accessToken: "SYNTHETIC_META_TOKEN_DO_NOT_USE", accountId: "123456" },
    undefined,
    "LAST_7_DAYS",
  );
} finally {
  globalThis.fetch = realFetch;
}
const metaUrl = new URL(capturedMetaUrl);
const urlQueryKeys = [...metaUrl.searchParams.keys()];
out.byoc_meta_token_in_url = {
  host: metaUrl.host,
  pathname: metaUrl.pathname,
  query_keys: urlQueryKeys,
  access_token_present_in_query: metaUrl.searchParams.get("access_token") === "SYNTHETIC_META_TOKEN_DO_NOT_USE",
  sanitized_url: capturedMetaUrl.replace("SYNTHETIC_META_TOKEN_DO_NOT_USE", "<redacted>"),
};

console.log(JSON.stringify(out, null, 2));

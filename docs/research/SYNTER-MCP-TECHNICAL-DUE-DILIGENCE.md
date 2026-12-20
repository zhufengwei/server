# Synter MCP 源码、海外客户开发能力与安全尽调报告（Issue #62）

- **审查日期**：2026-12-21（UTC+8；对应 UTC 2026-12-20T18:45Z）
- **审查对象**：`https://github.com/Synter-Media-AI/mcp-server`（公开仓库，MIT）
- **固定上游基线**：`main` 分支 HEAD `75b13347c262314b870f2cf09c41240e36a54943`（commit date `2026-12-20 09:13:26 -0800`，`Merge pull request #69 from Synter-Media-AI/staging`）；tag `v1.4.18` 指向同一提交；`package.json` / `manifest.json` / `server.json` version 均为 `1.4.18`。
- **npm 发布核验**：`@synterai/mcp-server@1.4.18` 已于 `2026-12-20T17:16:58Z` 发布，`dist-tags.latest = 1.4.18`，`fileCount=121`，`unpackedSize=889362`，带 SLSA provenance 声明；发布 Tarball SHA-256 `8c8f6947cc4c67078c6fc0409c9ed0288b8d1406437fe9b45eca181b706d8855`。下载 tarball 后逐文件对比 `dist/*.js`（CRLF 归一化），与上述 SHA 的源码 `npm run build` 产物完全一致（0 个差异）。
  - 注意：本次审查环境默认 npm 镜像是 `registry.npmmirror.com`，它当时仍返回 `latest=1.4.17`；直接查 `registry.npmjs.org` 和下载 tarball 才是 `1.4.18`。这属于镜像同步延迟，不是上游版本不一致；但国内镜像使用者可能实际安装到旧版 1.4.17，生产使用应锁定精确版本与 integrity。
- **审查范围**：完整阅读 `src/` 14 个 TypeScript 文件（8,122 行）、`test/` 16 个 `.test.mjs`（3,276 行）、`scripts/` 3 个脚本、`.github/workflows/` 5 个工作流、`platforms/` 61 个平台文档、`skills/` / `commands/` / `agents/` / `evals/` / `docs/`、所有 manifest；执行隔离构建、测试、npm 包核对与本报告配套的本地 PoC（`docs/research/synter-mcp-poc.mjs`）。
- **执行边界声明**：本次仅做静态研究、源码审查和隔离 PoC。**未**注册/登录 Synter 账户，**未**使用真实或生产 `SYNTER_API_KEY`，**未**购买任何套餐或创建付费资源，**未**连接或授权任何真实广告账户，**未**把 Synter 接入 NOMI GLOBAL 生产系统或 n8n，**未**部署，**未**修改本仓库现有业务代码，**未**合并其他 PR。PoC 中的 `syn_test_fake_key_not_real_1234567890`、`synthetic-*` 及 `example.com` 均为本地回环测试用合成值，不是真实凭据或真实客户数据。
- **未验证边界**：Synter 托管后端、托管 MCP（`https://mcp.synterai.com`）、OAuth 2.1/PKCE 实现、账户/workspace 隔离、计费/额度、Agent Shield 服务端策略、动态目录真实内容、`prospector_*` 的真实后端数据源与数据质量，均不在本开源仓库中。没有 API Key / Synter 账户 / 付费测试，**不能把文档或 changelog 的描述当作已验证事实**；本报告对这些项目明确标注“未验证”。

## 0. 结论摘要

**最终结论：不建议采用（Not Recommended）作为 NOMI GLOBAL 的海外客户开发、采购情报或日常商机数据源；仅在“未来确有付费广告账户运营需求”时，作为一个需要先修复安全问题的“部分可复用”广告操作连接器候选。**

关键理由：

1. **本地开源 MCP 没有任何真实的海外客户发现/数据采集引擎。** 16 个 `prospector_*` 工具全部只是本地薄代理：映射到托管后端 MCP 工具名，经 `POST ${SYNTER_API_URL}/api/mcp/prospector` 以 JSON-RPC 转发，且必须提供 `SYNTER_API_KEY`（`src/index.ts:2024-2147, 2169-2203, 2537-2544`）。没有 `SYNTER_API_KEY` 时，其中 9 个“读取类”工具直接返回 `src/demo-sandbox.ts` 的确定性 mock 数据（例如 `lead_demo_01` / `sarah.chen@example.com` / `Acme Cloud` / `ScaleFlow AI`）。
2. **没有证据表明它能发现进口商、经销商、制造商、采购商或提供采购联系人。** 本地 schema/代码没有进口/出口/海关/招标/采购需求/公司网址/国家/业务类型/来源 URL/采集时间等字段；`prospector_get_leads` 只是调用后端 `list_leads`，描述为“在 outbound outreach 数据库中搜索或列出现有线索”，不是公网搜索或发现工具。`prospector_get_warm_intros` / `prospector_get_intro_paths` 仅按工具描述依赖“1st-degree LinkedIn connections”，后端实现与授权方式未验证。**企业线索不等于采购需求/采购意向**，本项目也没有采购需求判定工具。
3. **本地广告能力主要是“Synter 托管 API 客户端 + 路由表”，不是本地平台集成。** 除 BYOC 的 Google GAQL 和 Meta insights 两个有限读取路径外，本地代码把工具请求转发到 Synter REST/MCP；没有任何本地 Google/Meta/LinkedIn Ads SDK 调用。`dry_run: true` 在本地直接短路到 mock 数据（0 次网络请求），不执行后端 payload/policy 校验（`src/index.ts:2375-2380`，PoC 实证）。
4. **安全审查发现 2 个 High、多个 Medium 问题。** 最突出的是 `--allow-accounts` 客户端账户白名单只检查顶层 `account_id/customer_id/advertiser_id`，可通过 `run_tool` 的 `args` 数组（`--customer-id`）绕过（High，PoC 实证）；以及 BYOC Meta 把 access token 放在 URL query 中（High，`src/byoc-reader.ts:193-195`，PoC 实证）。另有安装器覆盖损坏 JSON、明文写 key、MCP Apps 卡片 `postMessage` 缺少 origin/source 校验、同意标记过期后仍只 warn、发布链路未锁定依赖/动作等 Medium 问题，详见第 5 节。
5. **NOMI GLOBAL / n8n 复用评估**：本地 stdio MCP 可由 Claude Code 调用，也可无 key 做只读 demo；但本地没有 HTTP 服务，n8n 直接调用需要托管 MCP（需 Synter 账户/OAuth/可能付费）或自建 stdio↔HTTP 桥接；没有内置 PostgreSQL 写入/同步或调度；没有免费方式验证真实 `prospector_*` 数据（文档称无免费试用，且第三方数据读取需付费计划）。不适合当前“GPT 找客户 → n8n 自动收信/写信/入池”的海外商机环线。

---

## 1. 审查对象、版本与可复核证据

### 1.1 固定元数据

| 项目 | 结果 | 证据/命令 |
| --- | --- | --- |
| 上游仓库 | `https://github.com/Synter-Media-AI/mcp-server` | GitHub 公开仓库 |
| 默认分支 | `main` | `git branch --show-current` |
| HEAD SHA | `75b13347c262314b870f2cf09c41240e36a54943` | `git rev-parse HEAD` |
| HEAD 提交时间/主题 | `2026-12-20 09:13:26 -0800`，`Merge pull request #69 from Synter-Media-AI/staging` | `git log -1 --format='%H%n%ci%n%s'` |
| Tag / Release | `v1.4.18`（指向同一 SHA）；GitHub Release `v1.4.18` 发布于 `2026-12-20T17:18:38Z` | `git rev-parse v1.4.18^{}`；`gh release view v1.4.18 -R Synter-Media-AI/mcp-server` |
| Release 资产 | `synter.mcpb`，size `4130420`，SHA-256 `7d04701e5846130bea9a4402f6e022fb1d4c9d7c782720d5b5f97b2f548ab015` | GitHub Release API |
| 发布工作流 | `Publish to npm and MCP Registry` run `50655227560`（tag `v1.4.18`）结论 `success`，publish 与 mcpb 两个 job 均成功 | `gh run view 50655227560` |
| 源码版本 | `package.json:3` = `1.4.18`；`manifest.json:4`、`server.json:10,16` = `1.4.18` | 文件内容 |
| npm 包 | `@synterai/mcp-server@1.4.18`，`latest=1.4.18`，发布时间 `2026-12-20T17:16:58Z`，`integrity=sha512-ZzsuvUUhxiyPqeMh3QZvZl09hdhPe544gN24E5a5V4i4CO91zc1hWKRAzecgXLZtIJvxNV28cK7vLEo0XjuBdg==`，`provenance=true` | `npm view ... --registry=https://registry.npmjs.org --json`；`curl https://registry.npmjs.org/@synterai%2fmcp-server/1.4.18` |
| License | MIT，`Copyright (c) 2026 Synter Media, Inc.` | `LICENSE:1-3` |
| 周依赖 | 运行时仅 `@modelcontextprotocol/sdk ^1.32.2`（安装解析到 1.32.2，MIT）；开发依赖 `@types/node ^20.11.0`（安装 20.19.37，MIT）、`typescript ^5.3.3`（安装 5.9.3，Apache-2.0） | `package.json:81-86`；`node_modules/*/package.json` |

### 1.2 源码与发布包一致性

- 本地按 tag `v1.4.18` 安装依赖（`npm install --ignore-scripts --no-audit --no-fund`，added 98 packages）并 `npm run build`（`tsc` 成功）。
- 下载 npm tarball 到隔离目录解包，`pkg/package/package.json` 为 `@synterai/mcp-server@1.4.18`；tarball 包含 `LICENSE`、`README.md`、`dist/`、`llms.txt`、`package.json`、`platforms/`（与 `package.json:59-65` 的 `files` 一致；不含 `manifest.json`/`server.json`）。
- 逐文件对比 `pkg/package/dist/*.js` 与本地 `dist/*.js`：仅 CRLF/LF 换行差异，**归一化后 0 个文件不同**；`README.md`、`LICENSE`、`platforms/google-ads.md` 也与 tag 源码一致。
- `npm audit --registry=https://registry.npmjs.org`（含 dev）结果：`found 0 vulnerabilities`（2026-12-21）。
- **口径问题**：
  - `CHANGELOG.md:3` 仍写 `## 1.4.18 - Unreleased`，但 tag、GitHub Release、npm 均已发布 1.4.18。
  - `package-lock.json` **已被 git 跟踪**（`git ls-files --error-unmatch package-lock.json` 成功，`v1.4.17 → v1.4.18` diff 中包含它），但 `.github/workflows/ci.yml:65-68` 注释声称它被 `.gitignore` 忽略，发布工作流 `.github/workflows/publish-mcp-registry.yml:35` 还显式用了 `npm install --no-package-lock`。见第 5 节供应链问题。

### 1.3 实际测试环境与结果

| 环境 | 命令 | 结果 |
| --- | --- | --- |
| Windows 11 Pro 10.0.26300，Git Bash，Node `v24.16.0`，npm `11.13.0` | `npm test` | **144 tests / 81 pass / 63 fail**。失败全是测试脚本用 `new URL(...).pathname` 构造 Windows 路径（生成 `/D:/...`，Node 不能加载），例如 `test/stdio-tools-list.test.mjs:85`、`test/read-only.test.mjs:27`、`test/discovery-metadata.test.mjs:93`；产品服务本身在 Windows 下可正常运行（见 PoC）。 |
| Linux `node:22-alpine` Docker 容器 | `cp -a /src /app && cd /app && npm install --ignore-scripts --no-audit --no-fund && npm test` | **144 tests / 144 pass / 0 fail**（3.9s）。CI 注释声明支持 Node 18/22，本次在 Node 22 全量通过。 |
| Windows 直接校验 | `node scripts/validate-discovery.mjs` | 输出 `Public Synter MCP discovery metadata is internally consistent.`（`test/discovery-metadata.test.mjs` 在 Windows 失败是 `.pathname` 调用方式导致，不是 validator 逻辑失败）。 |

> Windows 下 63 个测试失败属于测试可移植性缺陷，**不**应当被写成“Synter 服务不可用”；同样，Linux 下 144/144 通过也不能证明真实平台/托管后端/数据质量，因为测试全部使用 sandbox 或本地 loopback stub（`CLAUDE.md` 亦要求 tests 无网络调用）。

---

## 2. 能力分层：本地开源、托管后端、第三方凭证与未验证项

### 2.1 四类能力对照

| 分类 | 能力/工具 | 代码证据 | 结论 |
| --- | --- | --- | --- |
| **A. 开源本地可直接运行（无需任何凭证）** | 所有工具在 `--demo`、`SYNTER_DEMO=1` 或无 `SYNTER_API_KEY` 时，读取类工具返回确定性 sandbox 数据；写入类工具返回注册卡片（`MissingKeyError`）；`dry_run: true` 在本地短路为 mock；`--toolset ad-ops`、`--read-only` 本地过滤/拦截；`validate:discovery`、demo 报告 CLI。 | `src/index.ts:87-165, 183-196, 2375-2380, 2403-2418, 2513-2515, 2530-2540, 2558-2563, 2602-2604, 2624-2626, 2957-2959, 3136-3139, 3379-3467`；`src/demo-sandbox.ts:1-1673` | **是**。但真实数据为零；全部是 sandbox/mock，**不能当成真实海外客户或真实广告数据**。 |
| **A2. 开源本地直接读平台（需用户自有平台凭证，不经过 Synter key）** | 仅实现两条：Google Ads `run_gaql_query` → Google Ads API v19；Meta `get_performance` / `get_daily_spend` → Graph API v21.0 insights。其余读取在 BYOC 下会回落到 sandbox；StackAdapt 仅在 `detectByocConfig` 中被识别，没有执行分支。 | `src/byoc-reader.ts:36-101, 106-212`；`src/index.ts:2384-2400`；PoC `byoc_google` / `byoc_stackadapt_only` | **有限可用，且与 README 的 BYOC 宣传不符**；需要真实 Google/Meta 广告账户凭据（本次未使用）。 |
| **B. 需要 Synter API Key + 托管后端** | 绝大多数真实读写工具：REST `/api/v1/...`、MCP 工具代理 `/api/mcp/tools/<name>`、文档代理 `/api/mcp/documents`、Prospector `/api/mcp/prospector`、动态目录 `/api/mcp/tools/catalog`、连接状态/工作区查询、受众 artifact 上传。 | `src/index.ts:1905-2022, 2024-2147, 2205-2250, 2306-2328, 2979-2997, 3078-3104` | **是，仅作为客户端**；后端实现、计费、账户隔离、数据源均不在仓库内，未验证。 |
| **C. 需要第三方平台 OAuth / API 凭证** | 托管 MCP 的 OAuth 2.1/PKCE、平台连接授权（Google/Meta/LinkedIn 等）、Prospector 的 LinkedIn 1st-degree 关系、`send_outreach_email` 的 Microsoft 365 Exchange / Resend、`post_linkedin_*` 的 Synter LinkedIn OAuth、Hosted 平台连接。 | 文档：`README.md:20-26, 90-99, 241`；`skills/synter-ads/SKILL.md:48-70, 95-102`；工具描述：`src/index.ts:1661-1694, 1798-1898`；本地无 OAuth 实现；运行时靠托管后端 | **本地源码未实现 OAuth**；需要平台/第三方授权，授权范围、token 存储与合规性未验证。 |
| **D. 仅文档/目录/changelog 提及，未能验证** | `enrich_contacts`、SpyFu `competitor_ad_intel` / `keyword_research`、`run_llm_visibility_scan`；43+ 平台 / 140+ 后端脚本 / 300+ catalog 工具；Agent Shield 服务端策略（PAUSED-on-create、2.0x 上限、$5,000/日熔断、审计日志、PII 哈希）；Scoped API Keys / workspace 隔离；SCALE 的 CRM/warehouse 同步与 Autopilot；托管计费/免费读取；`prospector_*` 真实后端行为与数据；`update_google_sheet`。 | `README.md:164-165, 175, 201-235`；`skills/synter-ads/SKILL.md:74-109`；`CHANGELOG.md`；`src/index.ts:3269-3293`（本地仅硬编码返回 `status:"ENFORCING"` 文本，不是实际控制） | **未验证 / 不可作为已具备能力**。需要 Synter 账户/API Key/付费，且后端源码不公开；本次不购买、不授权。 |

### 2.2 工具数量与宣传口径差异

- **实际 curated 工具数**：`src/index.ts` 中 61 个工具 schema；PoC `tools/list`（无 key）返回 **61 个工具**：**29 个 `readOnlyHint:true`，32 个 `destructiveHint:true`**。`test/stdio-tools-list.test.mjs:108-110` 明确断言 61 个；`test/tool-annotations.test.mjs:96` 断言 61 个。
- **`--toolset ad-ops`**：PoC 返回 **35 个工具**；`test/read-only.test.mjs:148-151` 也断言 35（34 paid-ad + `search`），并排除 8 个 organic、2 个文档、16 个 prospector 工具。
- **与 README/帮助文本不一致**：
  - `README.md:164-165`、`src/index.ts:183`、`llms.txt:63`、`AGENTS.md:7,42`、`skills/synter-ads/SKILL.md:12-14` 写 **57 个默认工具 / 33 个 ad-ops 工具**；实际为 **61 / 35**。
  - `manifest.json:41` 的 `tools` 数组只列 **33** 个工具（未包含 organic、prospector、document 等），与默认 61 不一致。
- **平台口径**：`ADVERTISED_PLATFORMS` 有 **32** 个规范平台（`src/platform-routing.ts:342-375`）；`PLATFORM_CARDS` 32 个（`src/connect-card.ts:40-73`）；`platforms/*.md` 有 **61** 个文档文件；README 说本地 **16 core**（`README.md:10`）、托管 30+（`README.md:175`）、扩展平台表列出一批名字并称 `run_tool` 可达 140+ 脚本（`README.md:175,195`）；`README.md` 头部/技能文档又说 **43+**（`skills/synter-ads/SKILL.md:3,48-50`）；`search` 工具描述写 **300+ tools**（`src/index.ts` search schema）。这些口径互不一致，**“43+”不是本地已验证的 43 个平台实现**。

---

## 3. 海外客户开发（`prospector_*`）审查

### 3.1 调用链与结论

本地调用链（全部 16 个工具一致）：

1. `CallToolRequestSchema` 处理器检查 ad-ops / read-only 模式（`src/index.ts:3379-3412`）。
2. `handleTool` 命中 `PROSPECTOR_MCP_TOOL_MAP`（`src/index.ts:2537-2544`）。
3. 若 `!SYNTER_API_KEY && isReadOnlyTool` → 直接返回 `getSandboxToolResult(name,args)`（mock，`src/index.ts:2538-2540`）。
4. 否则调用 `callSynterProspectorTool(backendTool, mappedArgs)`（`src/index.ts:2541-2543`）。
5. `callSynterProspectorTool` 要求 `SYNTER_API_KEY`，否则 `MissingKeyError`（`src/index.ts:2028-2030`）；随后向 `${SYNTER_API_URL}/api/mcp/prospector` 发三次 HTTP POST：
   - JSON-RPC `initialize`（`src/index.ts:2039-2052`），读取响应头 `mcp-session-id`（`:2054-2057`）；
   - `notifications/initialized`（`:2059-2067`）；
   - `tools/call`，`name` 为映射后的后端工具名，`arguments` 为调用参数（`:2069-2081`）；
   - 解析 SSE `data:` 行或纯 JSON（`:2083-2104`），检查 `structuredContent.billing_refusal` / legacy billing 错误（`:2106-2116`）；
   - 返回 `content[0].text` 尝试 `JSON.parse`，否则 `{result: text}`；无 content 时返回原始 result 或 `{ok:true}`（`:2137-2146`）。
6. **本地没有任何客户发现、网页抓取、公司库查询、LinkedIn API 调用、导入/导出/海关数据查询、联系人补全、去重、来源校验或采购意向分析代码。**

### 3.2 16 个 `prospector_*` 工具逐项清单

> 认证要求：全部 live 调用都需要 `SYNTER_API_KEY`（`src/index.ts:2028-2030`）。前 9 个标记 `readOnlyHint:true`；无 key 时返回 sandbox mock。后 7 个标记 `destructiveHint:true`；无 key 时通常返回 `MissingKeyError` 注册卡片，`dry_run:true` 则在 `handleTool` 顶部短路返回 mock。全部真实目标均为托管 MCP（不是本地实现）。输出字段由后端决定，本地无 schema/验证。

| 工具名 | 输入参数（schema） | 映射的后端工具（`src/index.ts:2169-2203`） | 认证/真实执行性质 | 本地输出/证据 |
| --- | --- | --- | --- | --- |
| `prospector_get_pipeline_summary` | `{}` | `get_pipeline_summary` | 需 key；仅代理；无 key sandbox | 无输出 schema；sandbox 字段 `active_campaigns,total_leads,emails_sent_30d,replies_30d,positive_replies_30d,reply_rate_pct,inbox_health_score`（`demo-sandbox.ts:1354-1366`，mock） |
| `prospector_get_campaigns` | `{status?}` | `list_campaigns` | 同上 | sandbox `campaigns[{id,name,status,emails_sent,replied,interested}]`（`:1368-1391`，mock） |
| `prospector_get_campaign` | `{campaign_id}` 必填 | `get_campaign` | 同上 | 无输出 schema；后端定义，未验证 |
| `prospector_get_campaign_performance` | `{campaign_id, start_date?, end_date?}` | `get_campaign_stats` | 同上 | sandbox `metrics{sent,opened,replied,bounced,interested,reply_rate_pct}`（`:1393-1410`，mock） |
| `prospector_get_leads` | `{search?, page?}` | `list_leads` | 同上；**仅列出/搜索已有 outbound 数据库，不是发现客户** | sandbox `leads[{id,first_name,last_name,email,company_name,job_title,status}]`（`:1412-1428`，mock） |
| `prospector_get_inbox_health` | `{}` | `get_inbox_health` | 同上 | sandbox `accounts[{email,provider,warmup_score,daily_limit,status}]`（`:1430-1444`，mock） |
| `prospector_get_pending_replies` | `{status?, limit?}` | `get_pending_replies` | 同上 | sandbox `replies[{reply_id,from_email,from_name,company,classification,phone_enriched,notified_Slack,draft_reply}]`（`:1446-1463`，mock） |
| `prospector_get_intro_paths` | `{company_or_domain}` 必填 | `get_intro_paths_for_company` | 同上；描述称通过 1st-degree LinkedIn connections 找暖介绍路径 | 无输出 schema；后端依赖未验证；sandbox `warm_intro_paths`（`:1465-1488`，mock） |
| `prospector_get_warm_intros` | `{limit?, min_strength?}` | `find_warm_intros_to_icp` | 同上；描述称发现 ICP 目标（CMO/VP Growth/CEO/Hiring Managers），通过 1st-degree LinkedIn 暖介绍 | 同上 |
| `prospector_create_campaign` | `{name, max_emails_per_day?, dry_run?}` | `create_campaign` | 需 key；写；代理 | 后端定义 |
| `prospector_update_campaign_sequence` | `{campaign_id, title, steps[], dry_run?}` | `create_sequence_steps` | 需 key；写；代理 | 后端定义 |
| `prospector_add_leads` | `{leads[{email,first_name,last_name,company_name,job_title}], campaign_id?, dry_run?}` | `create_lead` | 需 key；写；代理；**mapArgs 只取 `leads[0]`**（`:2184-2198`） | PoC 实证第二个 lead 被丢弃（见 §7） |
| `prospector_create_reply` | `{reply_id, edited_text?, dry_run?}` | `approve_and_send_reply` | 需 key；写；代理 | 后端定义 |
| `prospector_send_outreach_email` | `{to_email, to_name?, subject, body_text, body_html?, dry_run?}` | `send_outreach_email` | 需 key；写；代理（描述称经 Microsoft 365 Exchange 或 Resend） | 后端定义 |
| `prospector_post_linkedin_document` | `{text, document_url, document_title?, author_type?, first_comment?, dry_run?}` | `post_linkedin_document` | 需 key；写；代理（描述称 Synter LinkedIn OAuth） | 后端定义 |
| `prospector_post_linkedin_comment` | `{post_id, text, author_type?, dry_run?}` | `post_linkedin_comment` | 需 key；写；代理（描述称 Synter LinkedIn OAuth） | 后端定义 |

**PoC 证据（本地回环假后端，非真实 Synter）**：
- 调用 `prospector_get_leads({search:"steel importer", page:1})` 时，本地服务只向后端发送 `tools/call {name:"list_leads", arguments:{search:"steel importer", page:1}}`（见 §7 `backend_calls`），没有任何额外公网搜索/数据库查询。
- 调用 `prospector_add_leads` 传入两个 lead 时，后端只收到第一条：`{email:"first@example.com", first_name:"First", last_name:"One", company_name:"One Co", job_title:"Buyer", campaign_id:"cmp_synthetic_1"}`；第二条 `second@example.com` 被静默丢弃（`src/index.ts:2186-2196`）。

### 3.3 数据来源与字段能力核查

| 问题 | 审查结果 | 证据 |
| --- | --- | --- |
| 数据来源是公开网页、第三方供应商、LinkedIn、CRM、用户上传，还是 Synter 后端？ | **本地源码只证明两类**：① 用户通过 `prospector_add_leads` 手工上传（仅 email/姓名/公司/职位，单条转发）；② 其余全部委托给不透明的 Synter 托管后端 `/api/mcp/prospector`。工具描述提到“1st-degree LinkedIn connections”，暗示后端使用 LinkedIn 关系数据，但本地无 LinkedIn API/OAuth/抓取/存储代码。文档提到第三方 `enrich_contacts`（付费数据供应商读取），但不在本地 curated 工具内，未验证。未发现进口/出口/海关/企业注册/招投标/采购需求数据源。 | `src/index.ts:1613-1629, 1661-1694, 1749-1771, 2024-2147, 2169-2203`；`skills/synter-ads/SKILL.md:88` |
| 能否发现海外进口商、经销商、制造商、采购商和联系人？ | **无法从本地开源能力得出肯定结论；标记“未验证/无证据”**。没有按国家/地区、行业、进口/经销/制造/采购角色检索的工具参数；`prospector_get_leads` 只有 `search`（name/email/company domain）与 `page`，且是查询已有线索；`prospector_get_warm_intros` 只是暖介绍目标发现，描述中的 ICP 是 CMO/VP Growth/CEO/Hiring Managers，不是进口商/经销商/采购商发现。 | schema `src/index.ts:1548-1898`；映射 `2169-2203`；`demo-sandbox.ts:1412-1488` |
| 是否可获得公司网址、国家、业务类型、联系人姓名/职位/公开商务联系方式、来源 URL、采集时间？ | **本地 schema 与 sandbox 输出均未提供这些字段**；sandbox lead 仅 `id/first_name/last_name/email/company_name/job_title/status`；`prospector_add_leads` 输入甚至没有 country/website/business_type/source_url/collected_at/phone；本地代码也不解析/校验/透传这些结构化字段（`args` 整体透传给后端，但 schema 未定义）。后端是否返回这些字段为**未验证**。 | `src/index.ts:1613-1629, 1749-1771`；`demo-sandbox.ts:1412-1428, 1450-1462` |
| 是企业线索还是真实采购需求/采购意向？ | 这是 **outbound sales engagement / 外联 CRM** 类工具集（campaign、sequence、reply、send email、LinkedIn post/comment、warm intro），不是采购需求/招标/询盘数据。**没有采购意向判定、RFQ/招标/进口记录或采购联系人验证工具**。普通公司资料/联系人不能当作采购需求。 | 工具清单 `src/index.ts:1548-1898`；调用链 `2024-2147`；sandbox 注释 `demo-sandbox.ts:1352` |

### 3.4 去重、新鲜度、分页、限流、重试、筛选能力

| 维度 | 本地证据 | 结论 |
| --- | --- | --- |
| 去重 | `prospector_add_leads` 无本地去重；`get_leads` 无去重；`list_leads` 直接透传。 | 未实现，可能由后端处理但**未验证**。 |
| 新鲜度 / 采集时间 | 本地无 `collected_at`/freshness 字段、无缓存/抓取逻辑。 | 未实现/未验证。 |
| 来源可追溯 | 本地无 `source_url`/出处字段；sandbox 不提供。 | 未实现/未验证。 |
| 分页 | 仅 `prospector_get_leads` 有 `page`（schema `1624-1627`），`pending_replies` 有 `limit`，`warm_intros` 有 `limit`；无 cursor/total/has_more 处理。 | 只透传，后端行为未验证。 |
| 速率限制 | 本地 `callSynterProspectorTool` 无限流/退避；`skills/synter-ads/SKILL.md:89` 声称托管默认 60 req/min、HTTP 429/Retry-After，但**未验证**；本地无 `429` 重试逻辑。 | 未验证。 |
| 失败重试 | 三次 `fetch` 无重试、无超时/AbortSignal（`src/index.ts:2039-2081`）；只有 `notifications/initialized` 的 fetch 有 `.catch(()=>undefined)`，未检查 `initRes.ok` 或 session 建立失败。 | 未实现/可靠性缺口。 |
| 地区/行业筛选 | 16 个 schema 无 country/region/industry/business_type/import/export 参数；`get_warm_intros` 只有 `limit`/`min_strength`；`get_leads` 只有 `search`/`page`。 | **不支持本地筛选**；后端若支持也未暴露/未验证。 |
| 数据质量/付费验证 | 无 key 时只有 mock；真实数据需 Synter key 与托管后端；文档称 SOLO $20/mo、SCALE $500/mo、CUSTOM；第三方 vendor reads $0.05–$0.50 且需付费计划；技能文档写“There are no free trials”（`skills/synter-ads/SKILL.md:138`）。本次未注册/未付费，**无法验证真实数据是否存在、准确、可导出**。 | **未验证**；不得把 `lead_demo_01`、`Alex Rivera`、`ScaleFlow AI`、`+1-415-555-0192` 等 sandbox 数据当真实客户。 |

---

## 4. 广告与营销模块

### 4.1 本地平台能力矩阵（按代码实现）

| 平台组 | 规范 `platform` 值 | 本地直接工具/路由 | 读写能力与边界 |
| --- | --- | --- | --- |
| 核心 16（README 称 “core full-write + read”） | `google`, `meta`, `linkedin`, `microsoft`, `reddit`, `tiktok`, `x`, `pinterest`, `snapchat`, `spotify`, `amazon_ads`, `amazon_dsp`, `the_trade_desk`, `openai`, `dv360`, `stackadapt` | `list_campaigns`, `get_performance`, `get_daily_spend`, `pause_campaign`, `update_campaign_budget` 对 32 个 `ADVERTISED_PLATFORMS` 有 schema 枚举/路由表；创建/专用写入工具通过 `toolMappings` 映射到后端脚本（`src/index.ts:2665-2948`）；`run_tool` 可传任意 `script_name/args`。 | 读/写都依赖 Synter API key + 托管 `/api/v1/tools/run`（除下文 BYOC 两条外）；本地无平台 SDK 实现。写操作在非 read-only 模式下可调用；`dry_run:true` 本地直接 mock，不走后端。 |
| 扩展 16 | `criteo`, `walmart_connect`, `instacart_ads`, `target_roundel`, `apple_search_ads`, `taboola`, `vibe_co`, `demandbase`, `freewheel`, `cm360`, `sa360`, `ebay`, `applovin`, `impact`, `roku`, `samsung` | 32 平台枚举覆盖 `list_campaigns/get_performance/get_daily_spend/pause_campaign/update_campaign_budget`；无平台专属 typed create 工具（除 `run_tool` 任意后端脚本 / hosted MCP `execute` 等文档能力，未验证）。 | 映射表存在若干疑似错误：`pause_campaign` / `update_campaign_budget` 对 `vibe_co, demandbase, freewheel, cm360, sa360, impact, roku, samsung` 映射到 `*_get_*` / `pull_*` 等读取/性能脚本（`src/platform-routing.ts:256-265, 305-314`）；`list_campaigns` 对 freewheel 用 `freewheel_get_performance`、cm360 用 `pull_cm360`、sa360 用 `sa360_get_campaigns`（`:35-37`）；`get_performance` 的 `sa360` 映射到 `sa360_get_campaigns`（`:90`）。需真实后端凭证与 `script_catalog.json` 才能确认是否实际可用——**未验证，代码层面存在明显不一致**。 |
| 引用为 hosted-only / 目录宣称 | README/README 扩展列表中的 CM360、Walmart、Instacart、Target、Criteo、FreeWheel、SA360、Apple、Demandbase、Taboola、Outbrain、AppLovin、Yahoo DSP、Teads、Viant、Basis、MediaMath、Magnite、PubMatic、Index Exchange、TripleLift、GumGum、Dianomi、Quora、Nextdoor、Twitch、Yelp、Samsung、Roku、impact 等 | 本地部分值已在 32 枚举内；其余仅文档/`run_tool` 名称或 hosted MCP 声称（`README.md:175,195`；`platforms/*.md` 61 个文件）。 | **未验证**；“43+/30+/140+/300+”口径冲突见 §2.2；不应把文档列名视为本地已实现。 |

补充：`list_ad_accounts` 工具描述为“List all connected ad accounts across platforms”（`src/index.ts:1239-1245`），但 `toolMappings` 固定映射 `google_ads_list_customers`、`platform:"google"`（`src/index.ts:2930-2934`），与描述不符。`diagnose_tracking` schema 要求 `url`（`src/index.ts:765-778`），但 `argMapper` 完全忽略 `url`（`src/index.ts:2816-2823`），实际脚本无该 flag、从环境读账号，可能检查的不是用户传入网站（代码注释承认会成功返回其他账号诊断）。`upload_image`、`create_conversion` 等也固定 Google 脚本（`:2801-2810, 2935-2942`）。

### 4.2 各核心平台读/写/dry-run/只读/账户隔离/认证/收费边界

| 平台 | 本地读取 | 本地写入 | dry-run | read-only | 账户隔离 | 认证 | 收费边界 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Google | `list_campaigns`, `get_performance`, `get_daily_spend`, `pacing_report`, `user_budget_pacing_report`, `optimize_budget`, `list_conversions`, `diagnose_tracking`, `run_gaql_query`, `list_ad_accounts`；BYOC `run_gaql_query` 可直接调用 Google Ads API v19 | `create_search/display/pmax_campaign`, `pause_campaign`, `update_campaign_budget`, `add_keywords`, `add_negative_keywords`, `create_conversion`, `manage_audience`, `stage_audience_artifact`, `sync_audience`, `upload_image`；托管脚本执行 | `dry_run:true` 本地 mock，不调用后端；无 key 写入返回注册卡 | `--read-only` 本地只列 29 个只读工具并拦截写/未知；`run_gaql_query` 可只读 | 顶层 allowlist 检查 `account_id/customer_id`；**`run_tool` 嵌套参数可绕过**；BYOC 严格单账号检查；托管 workspace 隔离未验证 | 本地 `SYNTER_API_KEY`（Bearer）或 BYOC `GOOGLE_ADS_*`；无本地 OAuth | 本地开源 MIT；live 由 Synter 后端计费（文档：读 $0.00、写 $0.05-$5.00、SOLO/SCALE/CUSTOM）；**未能验证免费边界**；BYOC 直接使用 Google API（可能受 Google 配额限制，未验证） |
| Meta | `list_campaigns`, `get_performance`, `get_daily_spend`, `pacing_report`, `optimize_budget`；BYOC 仅 `get_performance`/`get_daily_spend` 可直接调 Graph insights | `create_meta_campaign`, `pause_campaign`, `update_campaign_budget`, `stage_audience_artifact`, `sync_audience`, `upload_image`，及 `run_tool` 脚本 | 同上 | 同上 | 同上；BYOC 单账号严格比较（`:172-180`）；**BYOC token 在 URL query** | 本地 key 或 BYOC `META_ACCESS_TOKEN`+`META_AD_ACCOUNT_ID` | 同 Google；BYOC 直接 Meta API |
| LinkedIn | `list_campaigns`, `get_performance`, `get_daily_spend`, `pacing_report`, `optimize_budget`（无 BYOC 直接 API 实现） | `create_linkedin_campaign`（要求 `group_id`）、`pause_campaign`、`update_campaign_budget`、`sync_audience`、`upload_image`，及 `run_tool` 脚本；有机发布/Prospector LinkedIn 工具依赖托管 Synter OAuth（本地无实现） | 同上 | 同上 | 同上；本地无 OAuth/token 管理 | 本地 `SYNTER_API_KEY`；平台连接在托管方完成 | 同上；托管 OAuth/授权未验证 |
| Microsoft/Reddit/TikTok/X/Amazon/DSP/TTD/OpenAI/DV360/StackAdapt | `list_campaigns/get_performance/get_daily_spend/pacing_report/optimize_budget`（均走托管 `tools/run` 或 sandbox）；StackAdapt 无 BYOC 执行 | 对应创建工具/脚本 + `pause_campaign`/`update_campaign_budget` + `sync_audience`（部分平台）/`upload_image`（部分）；脚本名在本地表，后端实现未验证 | 同上 | 同上 | 同上；StackAdapt BYOC 仅检测未实现 | 本地 `SYNTER_API_KEY` + 托管平台连接 | 同上 |

### 4.3 本地 `dry_run`、read-only、账户隔离的实际行为

- **read-only（已验证，正向）**：`CallTool` 在调用 `handleTool` 前检查 `tools.find(name)` 且 `readOnlyHint === true`；未知/动态工具直接拒绝（`src/index.ts:3399-3412`）。PoC `--read-only` 列出 29 个工具，`pause_campaign` 和 `unknown_arbitrary_mutation` 均返回 `isError:true`；`run_tool` 不在列表中且被拦截；`run_gaql_query` 以 sandbox 返回。这覆盖所有本地 curated 写入路径与动态 dispatch（动态因不在静态工具表而 fail-closed）。
- **dry-run（重要缺陷）**：`handleTool` 顶部 `if (IS_DEMO || args.dry_run === true)` 直接 `getSandboxToolResult(name,args)` 并附加 `dry_run:true, cost_usd:"$0.00"`（`src/index.ts:2375-2380`）。PoC 在配置假 API key + 回环假后端时调用 `pause_campaign({dry_run:true})`，捕获到 `requests_sent_to_backend: 0`，返回 `dry_run_flag:true, cost_usd:"$0.00"`，`sandbox:false`（因为 mock 的 pause 分支在 dry-run 时把 sandbox 设为 false）。因此本地 dry-run **不是** `skills/synter-ads/SKILL.md:108` 所称的“validate arguments and inspect planned payload and Agent Shield verdict”；它无法发现真实平台参数/策略问题，也不能作为真实变更前验证。
- **账户隔离**：`--allow-accounts` 只检查顶层 `args.account_id`, `args.customer_id`, `args.advertiser_id`（`src/index.ts:2353-2355`），且为空/未传时直接通过（`checkAccountAllowed` 在 undefined/null 时返回，`:138`）。`run_tool` 的 `args` 是任意字符串数组，可包含 `--customer-id`、`--account-id` 等（`:2943-2947`），未被递归检查；PoC 实证顶层 `list_campaigns({account_id:"9999999999"})` 被拦截且 0 请求，而 `run_tool({script_name:"google_ads_list_campaigns",args:["--customer-id","9999999999"]})` 被发往后端。README 宣称该参数能“restrict the MCP server so AI agents can only interact with verified client accounts”（`README.md:234-235`），本地实现不满足该保证。后端 workspace 隔离未验证，不能假设后端一定兜底。
- **认证/收费**：本地没有 API key 注册、OAuth 流程或计费数据库；只校验 `SYNTER_API_KEY` 非空并转发到配置的 `SYNTER_API_URL` / `SYNTER_ARTIFACT_API_URL`。错误 402/429 等由托管返回，`billing-refusal.ts` 负责展示升级卡（SOLO $20/mo、SCALE $500/mo、CUSTOM；`src/upgrade-card.ts:12-15,194-205`）。本地无法强制“读免费/写收费/速率限制”；这些只能由托管后端决定，**未付费验证**。

---

## 5. 安全审查

### 5.1 分级汇总

> 范围：仅评公开仓库本地源码与发布链；托管后端、托管 OAuth、Synter 账户/workspace 服务端隔离不在仓库内，未审计。**未发现可证明的 Critical 级本地漏洞**；以下是已由代码/隔离 PoC 证实的本地问题。严重度按“在本模块威胁模型下、结合文档承诺”的影响评估。

| 编号 | 级别 | 问题 | 关键位置 |
| --- | --- | --- | --- |
| H-1 | **High** | `--allow-accounts` 账户边界只检查顶层三个字段，可通过 `run_tool.args`/嵌套参数绕过，与 README 承诺不符 | `src/index.ts:137-146, 2353-2355, 2943-2947` |
| H-2 | **High** | BYOC Meta 将 access token 放入 URL query（且通过 GET 发送） | `src/byoc-reader.ts:193-195` |
| M-1 | **Medium** | `run_tool` 与 `stage_audience_artifact` 接受任意 `script_name`/参数，无本地脚本白名单；默认模式/API key 下扩大可调用后端脚本面 | `src/index.ts:2421-2429, 2943-2947` |
| M-2 | **Medium** | 本地 `dry_run:true` 直接返回 mock，不请求后端校验，却显示 `$0.00` 预览；与“validate payload/policy”文档不符 | `src/index.ts:2375-2380`；`skills/synter-ads/SKILL.md:108` |
| M-3 | **Medium** | 安装器遇损坏 JSON 将其重置为 `{}` 并覆盖整个编辑器配置（数据丢失）；API key 明文写入 workspace/global 配置；`--api-key` 出现在进程命令行 | `src/installer.ts:28,37,46,56,102,112,117-123,125-151,162-176` |
| M-4 | **Medium** | MCP Apps 连接卡/升级卡 `postMessage` 使用 `'*'` 且接收端不校验 `event.source`/`event.origin`，可被任意可 postMessage 的来源伪造卡片/响应 | `src/connect-card-ui.ts:49-51,136-149`；`src/upgrade-card-ui.ts:54-56,113-126` |
| M-5 | **Medium** | `i_have_consent` 约定的 `2026-05-21` 强制期限已过，本地仍只 `console.warn` 后继续发送受众/PII 到后端 | `src/index.ts:2215-2223, 2440-2453` |
| M-6 | **Medium** | 发布/构建供应链未固定：发布忽略已提交 lockfile、CI 用 `npm install` 且注释错误、actions 未 pin commit、`npm@latest`、curl 最新 mcp-publisher 无校验、mcpb 用 `npx @anthropic-ai/mcpb@2`；发布 job 有 `id-token: write` | `.github/workflows/publish-mcp-registry.yml:15,20,24,30,35,75`；`.github/workflows/ci.yml:56,59,65-68`；`scripts/build-mcpb.mjs:47-52` |
| M-7 | **Medium** | BYOC 宣传与实际实现不符：StackAdapt 仅检测无执行器；Google/Meta 仅少数读取路径可用，其他读取在 BYOC 凭据存在时回落到 sandbox mock，可能把模拟数据误当真实数据 | `src/byoc-reader.ts:70-79`；`src/index.ts:2384-2400, 2558-2563, 2602-2604, 2624-2626`；`README.md:219-227` |
| M-8 | **Medium** | `prospector_add_leads` 批量导入只发送第一条，后续静默丢失 | `src/index.ts:2184-2198` |
| L-1 | **Low** | Prospector 解析失败错误回显原始响应体前 200 字符；BYOC 错误回显完整 JSON body，可能泄露后端/平台细节 | `src/index.ts:2102`；`src/byoc-reader.ts:150,200` |
| L-2 | **Low** | 动态工具名直接拼入 URL 路径未编码/校验；虽然只匹配远程目录中的名字，但远程目录若含 `/`、`?`、`..` 会影响路径 | `src/index.ts:1969, 2330-2333, 2357-2370` |
| L-3 | **Low** | 大部分后端 `fetch` 无超时/重试/取消（仅 GitHub/connected-accounts 有 `AbortSignal.timeout`）；挂起请求可能长期占用 | `src/index.ts:1913,1941,1969,2003,2039,2059,2069,2230,2312`；对照 `:2984,3081` |
| L-4 | **Low** | Windows 测试套件 63/144 因 `new URL().pathname` 失败；README/help/manifest 工具数 57/33/33 与实际 61/35 不一致；CHANGELOG 仍写 Unreleased | `test/*.mjs`（如 `test/stdio-tools-list.test.mjs:85`、`test/discovery-metadata.test.mjs:93`）；`README.md:164-165`；`src/index.ts:183`；`manifest.json:41`；`CHANGELOG.md:3` |
| L-5 | **Low** | `build-mcpb.mjs` 将 `argv[2]` 解析为 out 路径并 `fs.rmSync(out)`，若被传入非预期路径可删除/覆盖本地文件（仅开发构建脚本） | `scripts/build-mcpb.mjs:15,51` |
| L-6 | **Low** | 连接卡/升级卡 `safeUrl` 同时接受 `http:`，且卡片 CSP 未设置 `frame-ancestors`；配合 M-4 可提高钓鱼链接风险 | `src/connect-card-ui.ts:62`；`src/upgrade-card-ui.ts:67`；`:12` 与 `:10` |
| L-7 | **Low / 未验证** | 工具参数中的外部 URL（`final_url`、`image_url`、`document_url`、`csv_url` 等）本地不 fetch、也不校验，全部透传后端；若后端抓取这些 URL，可能存在 SSRF（后端代码不可见） | `src/index.ts:2670-2720, 2826-2850, 2935-2942, 2263-2289`；远程后端未验证 |

### 5.2 关键问题详细说明与复现证据

#### H-1 账户 allowlist 可绕过（High）

- 实现：`handleTool` 只做三次顶层字段检查：
  - `if (args.account_id) checkAccountAllowed(args.account_id);`
  - `if (args.customer_id) checkAccountAllowed(args.customer_id);`
  - `if (args.advertiser_id) checkAccountAllowed(args.advertiser_id);`
  （`src/index.ts:2353-2355`）
- `run_tool` 将 `args.args` 原样作为 CLI 参数数组发送（`src/index.ts:2943-2947`）。`sync_audience` 的 `args.account_id` 是顶层所以会被查，但 `run_tool` 里 `--customer-id`/`--account-id`/`--advertiser-id` 不会被查；嵌套对象/其他键名的账户标识也不会被查；不带账户参数则直接走默认 workspace，不被 allowlist 限制。
- PoC 实证：设置 `SYNTER_ALLOWED_ACCOUNTS=1234567890` 与本地假 API：
  - 顶层 `list_campaigns({platform:"google", account_id:"9999999999"})` → `isError:true`，`requests_sent_before_block:0`；
  - `run_tool({script_name:"google_ads_list_campaigns", args:["--customer-id","9999999999"], platform:"google"})` → 收到假后端 `200`，捕获请求 body 为 `{"script_name":"google_ads_list_campaigns","args":["--customer-id","9999999999"],"platform":"google"}`。
- 影响：依赖该客户端边界防“跨客户账户误操作/泄漏”的部署失去保证。PoC 使用本地假后端，未证明能突破 Synter 服务端 workspace 权限（后端未审计）；但 README 将其描述为本地 guardrail，应按客户端控制失效处理。修复：递归校验所有账户相关字段/参数数组，对无法识别账户的调用拒绝或强制传 `account_id`，并为 `run_tool` 做脚本/参数白名单。

#### H-2 BYOC Meta access token 在 URL query（High）

- `src/byoc-reader.ts:193` 构造：
  `https://graph.facebook.com/v21.0/act_${accountId}/insights?fields=...&date_preset=...&access_token=${encodeURIComponent(meta.accessToken)}`
  随后 `fetch(url)`（`:195`）。
- PoC 通过 stub `globalThis.fetch`（不触网）验证实际请求 URL query keys 为 `["fields","date_preset","access_token"]`，`access_token_present_in_query:true`；脱敏 URL 为 `...?fields=...&date_preset=last_7d&access_token=<redacted>`。
- 本地源码未发现把该 URL 写入日志/遥测/错误消息（`console.*` 仅在 startup/GitHub/consent；`grep fetch` 未见 URL 日志）；但 Node fetch 会把完整 URL 发送到网络栈，企业代理、TLS inspection、APM/网络抓包、HTTP 调试日志可能记录 query。Meta access token 通常为长期凭据，泄漏会影响广告账户数据/操作。修复：改用 `Authorization: Bearer` 头或 POST body；限制 token 权限/有效期；避免 `encodeURIComponent` 式的 query 传参。对比 Google BYOC 使用 `Authorization` header（`:132-139`）与刷新 token POST body（`:214-224`），Meta 是唯一 query 例外。

#### M-1 任意后端脚本调用面（Medium）

- `stage_audience_artifact` 的 `script_name` 直接取 `args.script_name || "meta_ads_create_audience"` 并写入 payload（`src/index.ts:2421-2429, 2226`）；`run_tool` 直接取 `args.script_name`（`:2943-2947`）。本地无脚本白名单，只有 read-only 模式通过 `destructiveHint` 拦截 `run_tool`、以及 `stage_audience_artifact` 是 destructive 工具被 read-only 拦截（PoC `--read-only` 时 `run_tool` 不列出/调用报错）。
- 默认模式 + 有效 Synter key 下，agent 可让后端执行任意其 key 权限允许的脚本/参数；后端 `script_catalog.json` 与 scope 校验不在仓库内（`src/platform-routing.ts:61` 注释提到后端 `apps/ppc-backend/script_catalog.json`），无法验证是否存在服务端白名单/scope 限制。建议：客户端增加允许脚本/参数白名单，或要求后端按 key scope 严格拒绝，并在文档中明确 `run_tool` 的高风险。

#### M-2 本地 dry-run 仅 mock（Medium）

- 代码 `src/index.ts:2375-2380`：`args.dry_run === true` 与 `IS_DEMO` 一同进入 `getSandboxToolResult`，不进入 `callSynterAPI`。
- PoC 在假 key + 假 API 下调用 `pause_campaign({..., dry_run:true})`，`requests_sent_to_backend:0`、`dry_run:true`、`cost_usd:"$0.00"`。因此 `skills/synter-ads/SKILL.md:108` 所称“validate arguments and inspect planned payload and Agent Shield verdict”在本地不成立；它只验证工具名/渲染 mock。真实参数/策略校验只能由托管后端做，本地无法证明。建议：本地 dry-run 必须把 `dry_run:true` 转发后端（或明确标为 `local_mock`，不能与真实 dry-run 共用语义）。

#### M-3 安装器配置覆盖与明文 key（Medium）

- `safeJsonParse` 在 `JSON.parse` 失败时返回 `{}`（`src/installer.ts:117-123`），`updateConfigFile` 随后仅写入 `config[key].synter` 并覆盖目标文件（`:137-151`）。若用户已有无效/带注释 JSON（例如 JSONC 配置），会丢失整个文件的原有配置。
- API key 以明文写入 `.mcp.json` / `.cursor/mcp.json` / `.agents/mcp_config.json` / Windsurf / Cline / Zed 的 `X-Synter-Key` header（`:28,37,46,56,102,112,148-150`）；workspace 配置若被提交到 git 会泄漏 key。
- `--api-key <key>` 通过 argv 传入（`:162-176`），会暴露在进程列表、shell history、CI 日志中。修复：拒绝覆盖无法解析的配置并备份；交互式/环境变量输入，禁止 CLI 明文 key；提示用户不要提交 workspace 配置。

#### M-4 MCP Apps 卡片消息来源未校验（Medium）

- `connect-card-ui.ts:49-51` 与 `upgrade-card-ui.ts:54-56` 将 `hostOrigin` 初始化为 `'*'`，`send()` 用 `window.parent.postMessage(msg, '*')` 发送（scope 过宽）。
- `connect-card-ui.ts:136-149` 与 `upgrade-card-ui.ts:113-126` 的 `message` 监听只检查 `msg.jsonrpc === '2.0'`，**不检查 `ev.source === window.parent`，也不检查 `ev.origin`**；任意能向该 iframe postMessage 的窗口都可发送伪造的 `ui/notifications/tool-result`（或伪造 `pending` 响应），设置 `model`（包括 title/message/url/plans），用户点击后经 `ui/open-link` 打开攻击者控制的 `https://` URL（`safeUrl` 接受 http/https，`connect-card-ui.ts:62,72`、`upgrade-card-ui.ts:67-70`）。
- 对比：`src/campaign-view.ts:353-362` 正确检查 `event.source !== window.parent` 并在初始化后锁定 `event.origin === host`（测试 `test/campaign-view.test.mjs:84-122` 也覆盖）；连接卡/升级卡缺少同等校验。建议复制 campaign-view 的 origin/source 锁定，并将 CSP/`ui/open-link` 限制为 Synter 域或用户确认。

#### M-5 受众同意门槛未强制（Medium）

- `stage_audience_artifact` 在 `iHaveConsent === undefined` 时只 `console.warn`，注释写“soft-launch through 2026-05-21... After 2026-05-21 this will be required”，随后仍构造 payload 并 POST 到 `${SYNTER_ARTIFACT_API_URL}/artifacts/audience-sync-input`（`src/index.ts:2215-2241`）。`sync_audience` 在 `args.i_have_consent === undefined` 时同样只 warn 后调用 `callSynterAPI("tools/run", {...})`（`:2440-2453`）。
- 审查日期 2026-12-21 已过 2026-05-21，本地仍不阻断；本地也不校验哈希/最小化。说明：后端可能另行拒绝，但本地客户端会先发送受众数据（`stage_audience_artifact` 的 `body`、`sync_audience` 的 hashed 数据/标识符等）。涉及 GDPR/CCPA 与 Google Customer Match/Meta 条款，建议强制要求 `i_have_consent === true` 才发送，并明确数据保留/删除策略。

#### M-6 供应链与发布链（Medium）

- `package-lock.json` 在 git 中受跟踪，但：
  - `.github/workflows/ci.yml:56,59` 使用 `actions/checkout@v4`、`actions/setup-node@v4`（未 pin commit）；`:65-68` 注释错误地称 lockfile 被忽略，并运行 `npm install` 而非 `npm ci`。
  - `.github/workflows/publish-mcp-registry.yml:15` 赋予 `id-token: write`；`:20,24` actions 未 pin；`:30` `npm install -g npm@latest`；`:35` `npm install --no-package-lock` 显式忽略已提交 lockfile；`:75` `curl .../releases/latest/download/mcp-publisher_...tar.gz | tar xz` 无 checksum/签名校验。
  - `scripts/build-mcpb.mjs:47-52` 在临时目录 `npm install` 后运行 `npx --yes @anthropic-ai/mcpb@2 pack`（未锁定小版本/完整性）。
- 影响：如果上游 npm 依赖、GitHub Action、npm CLI、mcp-publisher release 或 `@anthropic-ai/mcpb` 被投毒，发布工作流有 OIDC 发布权限，可能影响 npm/Registry 发布物。当前 `npm audit` 0 漏洞且发布包与 tag 源码一致，未发现已被利用证据；属于供应链加固项。建议：`npm ci`、pin actions 到 commit SHA、固定 npm/mcp-publisher/mcpb 版本并校验 checksum/provenance、发布前生成并核对 SBOM/签名。

#### M-7 BYOC 宣称与实现不一致（Medium）

- `detectByocConfig` 识别 Google、Meta、StackAdapt 三组环境变量并按组数执行 1 平台限制（`src/byoc-reader.ts:36-93`）。但 `handleTool` 的 BYOC 执行分支只有：
  - `run_gaql_query` + `byoc.google` → `executeByocGoogleGaql`（`src/index.ts:2394-2396`）
  - `get_performance`/`get_daily_spend` + `platform==="meta"` + `byoc.meta` → `executeByocMetaInsights`（`:2397-2399`）
- StackAdapt 没有执行分支；只配置 StackAdapt 凭据时，`get_performance({platform:"stackadapt"})` 落到后续 `!SYNTER_API_KEY` 分支返回 sandbox mock（PoC 实证 `sandbox:true`、notice 为 `DEMO SANDBOX DATA`）。Google BYOC 下 `list_campaigns({platform:"google"})` 也返回 `demo-google-101` sandbox（PoC 实证），尽管 README `:219-227` 与 CHANGELOG 1.4.16 宣称本地直连读取。Meta BYOC 只有 insights 两条路径；其他读取同样可能返回 sandbox。
- 风险：用户看到 `sandbox` 可能忽略，或误把 mock 当成真实账户报告；与 README 安全承诺不一致。建议：对未实现的 BYOC 平台/工具明确报错 `BYOC_UNSUPPORTED`，绝不返回 sandbox；实现完整或修正 README。

#### M-8 `prospector_add_leads` 静默丢弃批量线索（Medium）

- schema 描述“Add one or more leads”（`src/index.ts:1749-1771`），但 `mapArgs` 只取 `leads[0]`（`:2184-2198`）。
- PoC 实证两个 lead 仅第一条发到假后端 `create_lead`，第二条丢失。会导致批量导入“看似成功但数据缺失”。修复：逐条调用 `create_lead` 或改后端批量接口，失败时返回明确结果/部分失败。

### 5.3 已确认的正向安全控制

- **read-only fail-closed**：静态工具白名单按 `readOnlyHint:true` 过滤；未知/动态工具在 `--read-only` 下因不在静态 `tools` 中而被拒（`src/index.ts:3399-3412`；PoC 29 个工具、写入和未知调用 `isError:true`）。
- **ad-ops 隔离**：列出并拦截 organic/document/prospector 工具（`src/index.ts:3382-3397, 3166-3177`；PoC 35 个工具）。
- **BYOC 已实现路径的单账户/只读保护**：Google GAQL 严格比较归一化 customer id（`src/byoc-reader.ts:111-120`），Meta 严格比较归一化 `act_` 账户（`:172-180`）；多平台凭证配置直接报错（`:83-90`）；BYOC 非只读工具被拒绝（`src/index.ts:2386-2393`）。PoC 验证了错误账户、多平台、pause 均被拦截。
- **API key 规范化与传输**：`normalizeApiKey` 忽略空串、`${...}` 占位符、`undefined`/`null`（`src/index.ts:87-93`）；Synter API 调用通过 `Authorization: Bearer` 或 `X-Synter-Key` header 发送（`:1917,1945,1973,2007,2036,2236,2313,2983,3079`），未发现本地代码将 Synter key 放入 URL query。
- **日志/遥测**：源码中未发现 telemetry/analytics；`console.error` 仅在启动、错误和 GitHub 连接失败事件（仅 event/platform/stage/reason，不含 key/response/conversation，`:3071-3073`）；`stageAudienceArtifact` 未记录 body/key。
- **Campaign UI 防护**：`campaign-panel.ts:81-107,128-133` 拒绝 `http(s)`/`@`/bearer/token/key/password 等文本，`destination_url` 仅显示通过严格 DNS/HTTPS 校验的主机和路径；`campaign-view.ts:31-36` HTML escape；`:353-362` 校验 parent/source/origin。
- **包与许可**：MIT LICENSE；无 install/postinstall 脚本（`package.json:66-75` 仅 build/test/prepublishOnly 等）；`npm audit` 0；npm tarball 带 provenance，构建产物与 tag 源码一致。

### 5.4 SSRF、任意 URL、命令注入、路径穿越、敏感日志核查

- **本地命令执行**：运行时 `src/` 未 import `child_process`/`exec`/`spawn`（grep 确认仅 `scripts/build-mcpb.mjs` 使用 `execFileSync` 执行 `npm`、`npx`）；工具参数不会被本地 shell 执行。
- **本地 SSRF/任意 URL**：本地 `fetch` 目标来自固定常量或环境变量（`SYNTER_API_URL`、`SYNTER_ARTIFACT_API_URL`、Google/Meta OAuth 地址、GitHub 固定地址）；**未发现**工具参数直接传给本地 `fetch` 的路径。工具参数中的 `final_url`、`image_url`、`document_url`、`csv_url` 等仅透传到后端；后端是否对这些 URL 发请求、是否有 SSRF 防护不在本仓库范围，**未验证**。
- **路径穿越**：`publish_plan_document` 对 `planId` 做 `encodeURIComponent`（`src/index.ts:2523-2526`），良好；`callSynterMcpTool` 的 `toolName` 未编码（`:1969`，L-2），但调用前必须精确匹配远程目录名（`:2330-2333, 2361-2369`）；`build-mcpb.mjs` 的 out 参数可指向任意路径并被 `rmSync`（L-5）。
- **日志**：本地无 URL/请求体/key 常规日志；L-1 的原始响应片段和 BYOC 完整 JSON 错误可能把后端/平台错误内容带入工具输出，应向用户提示而非直接回显过多细节；未发现 token 写日志的证据。
- **UI 注入**：campaign 视图使用 `textContent`/escape 且过滤危险文本；connect/upgrade 卡片也使用 `textContent` 渲染模型文本，无 `innerHTML`（grep 确认），主要问题是 M-4 origin/source 校验缺失与 `hostOrigin:'*'`。

### 5.5 API/OAuth、账户隔离与许可边界

- **OAuth**：本地源码没有 OAuth 2.1/PKCE、token 刷新（仅 Google BYOC refresh token）或本地回调服务器实现；托管 `https://mcp.synterai.com` 的 OAuth 只是 README/技能文档描述（`README.md:20-26, 90-99, 241`），**无法从本仓库审计其 token 存储、PKCE 实现、scope 校验、日志脱敏**。本地认证依赖 `SYNTER_API_KEY` 环境变量；安装器会把它明文写入编辑器配置（M-3）。
- **账户隔离**：本地 `--allow-accounts` 有 H-1 绕过；BYOC 1-account 对 Google/Meta 已实现路径严格（正向），但覆盖不完整（M-7）；托管 workspace/child key 隔离、scope、审计日志仅文档宣称（`README.md:229-235`；`src/index.ts:3269-3293` 本地资源只是硬编码 `status:"ENFORCING"`，不是实际策略执行），**未验证**。
- **许可边界**：源码 MIT（`LICENSE`）允许复制/修改/商用需保留版权声明；但这只覆盖仓库代码和文档（`files` 中的 `dist`、`platforms` 等）。**不覆盖**：① Synter 托管后端/API 的实现和服务条款；② 托管返回的数据（Prospector/广告/第三方 SpyFu/LinkedIn 等）及其使用许可；③ 平台商标/Logo（`platforms/`、`connect-card.ts` 的远程 logo URL）使用需遵守各自品牌规则；④ 第三方数据供应商（SpyFu、LinkedIn 等）条款；⑤ demo 数据为合成数据。仓库内未发现 vendored 第三方源码；直接依赖许可证为 MIT/Apache-2.0（宽松）。建议在接入前单独审查 Synter DPA/隐私政策及第三方数据转售/使用限制（本次未注册，无法获取/审查）。

---

## 6. 对 NOMI GLOBAL / n8n 的复用评估

### 6.1 七项评估

1. **能否独立部署？**
   - 本地 stdio MCP 可以独立运行（`npx -y @synterai/mcp-server@latest` 或自建 `node dist/index.js`），但**仅对 sandbox/有限 BYOC 有独立意义**；真实广告/Prospector 数据依赖 Synter 托管服务，无法自托管后端。
   - 无本地 HTTP 服务器/数据库/调度器；没有 Docker 镜像/部署文档；作为单进程 MCP 可被客户端拉起。
2. **能否接入 n8n（MCP/HTTP/CLI）？**
   - 本地包只提供 **stdio**（`src/index.ts:3471-3473`），n8n 的 MCP Client Tool 通常需要可连接的 HTTP/SSE/Streamable HTTP 端点，不能直接管理 stdio 子进程；需要自建 stdio↔HTTP 桥接或每次命令包装，增加运维复杂度。
   - 托管 MCP `https://mcp.synterai.com`（Streamable HTTP + OAuth 2.1/X-Synter-Key）可作为远程 MCP/HTTP 候选，但需要 Synter 账号/OAuth 授权或 API key；是否免费读取、是否需套餐、真实数据/限流均未验证（文档称无免费试用；第三方数据读取需付费计划）。
   - REST `POST https://synterai.com/api/v1/tools/run` 可被 n8n HTTP Request 节点调用（Bearer key），但非 Prospector 的普通 REST 接口；Prospector 是 `/api/mcp/prospector` 的 MCP JSON-RPC 握手（initialize + session header + tools/call），n8n 直接 HTTP 调用需要自行实现 JSON-RPC/SSE 解析，不推荐。
3. **能否由 Claude Code 调用？**
   - **可以**：本地 stdio MCP 支持标准 MCP client；Claude Code 可通过 `claude mcp add` 或 `.mcp.json` 以 `npx -y @synterai/mcp-server@latest --read-only --toolset ad-ops`（无 key 为 sandbox）启动；本次 PoC 用官方 MCP SDK Client 以 stdio 启动并完成了工具列表/调用验证（Windows Node 24），未修改本机 Claude 配置。
   - 若用托管端点，可配置远程 HTTP MCP + OAuth；本地 OAuth 未实现，不能期望本地包做浏览器登录。
4. **能否把结果规范化写入自有 PostgreSQL？**
   - 本地包**没有** PostgreSQL 客户端、迁移、同步、调度或标准输出 schema；`prospector_*`/广告工具输出是后端自由 JSON，很多工具无 schema/字段校验（本地只 `JSON.parse` 第一段文本）。
   - 需要 n8n/Claude/自研适配层做字段映射、去重、来源/时间戳补充、幂等写入；若托管后端允许 CRM/warehouse sync（SCALE 文档提及），本地代码未实现且未验证。本次审计未修改 NOMI 的 PostgreSQL/入库代码。
5. **是否适合海外客户开发和日常情报采集？**
   - **不适合 / 没有证据支持**。本地开源版本无真实客户发现/采集/采购情报能力；`prospector_*` 仅托管代理 + 外联 CRM；无进口商/经销商/制造商/采购商/联系人验证字段；无免费验证方式；不能将 mock 当真实线索或采购需求。托管后端真实能力未验证且需账户/付费。NOMI GLOBAL 当前“GPT 每日找客户 → n8n 收信/写信/入池”流程不应以 Synter 作为核心数据源。
6. **是否仅适合广告账户运营？**
   - **相对而言仅在广告账户报告/操作连接器层面有部分复用价值**：本地工具代码可读写广告活动/预算/关键词/受众，带 read-only、ad-ops、demo 和部分 BYOC；但真正执行依赖 Synter 托管后端；且存在 H-1/H-2/M-* 问题、dry-run 仅 mock、BYOC 不完整、写入路由疑似错误。若未来确有广告账户运营需求，应先 fork/修复、锁定版本、只读 PoC、再评估是否付费；当前 NOMI 场景无广告账户，不应接入。
7. **是否有不付费、不授权广告账户的测试方式？**
   - **有：本地 sandbox/demo 与 read-only 模式**：`node dist/index.js --demo`（或 `--demo --read-only`）无需 key/账户即可列出工具并返回带 `sandbox:true`、`DEMO SANDBOX DATA` 的合成数据；本次 PoC 已执行。`--read-only` 无 key 可用（读取返回 sandbox，写入拦截）。
   - **真实数据没有已验证的免费测试方式**：真实读取/Prospector 需要 Synter key/账户（或 BYOC 的 Google/Meta 真实广告凭证）；SpyFu/enrich 等第三方读取按文档需付费计划且按次 $0.05–$0.50；文档明确 no free trials。BYOC 需要真实平台开发者凭据，不属于“不授权广告账户”。

### 6.2 最小化 PoC 方案（已执行与提议）

**已执行（安全、无生产凭证）**：
- 在 `D:\nomi-workspaces\synter-mcp-audit` 固定 SHA `75b1334...` 克隆；`npm install --ignore-scripts --no-audit --no-fund && npm run build`。
- 运行配套脚本：`node docs/research/synter-mcp-poc.mjs --repo=D:/nomi-workspaces/synter-mcp-audit`（无真实 key/广告账户；含本地回环假 API 与 fetch stub）。
- 验证：无 key 默认列表 61 工具 / 29 只读 / 32 写；`ad-ops` 35；`read-only` 29；demo `list_campaigns`/`prospector_get_leads`/`warm_intros` 返回明确 sandbox mock；read-only 拦截写入/未知；BYOC 单账户/多平台/写入保护；allowlist 绕过；dry-run 0 请求；Prospector 代理请求形态；`prospector_add_leads` 只发第一条；BYOC Meta URL query 含 token。完整命令/输出见 §7。
- 未执行：任何真实 Synter API 调用、托管 MCP 连接、OAuth 登录、真实广告账户读取/写入、npm 包安装后运行真实服务（仅下载包内容做静态对比）、本机 Claude 配置修改。

**如未来需要进一步评估（仅提议，本次不执行）**：
- 若管理层批准外部账号，可申请 Synter 免费/最低成本测试并仅做只读验证：需要 **Synter 账户 + API key**，按文档可能需 SOLO `$20/月`（`README.md:206`、`skills/synter-ads/SKILL.md:81`）或更高；第三方 vendor reads 另计 `$0.05–$0.50/次`（`SKILL.md:88`）；测试前需明确预算上限、数据保留/合规和只读 scope；**本次未购买、未创建账户**。
- 最小本地只读 PoC 命令（无需账户）：
  ```powershell
  npx -y @synterai/mcp-server@1.4.18 --read-only --toolset ad-ops
  # 或本次已构建版本：
  node D:\nomi-workspaces\synter-mcp-audit\dist\index.js --demo --read-only
  ```
  在 MCP client 中调用 `list_campaigns({platform:"google"})`，只接受带 `sandbox:true` 的 mock；**禁止**将其中数据写入 NOMI 数据库或邮件。
- 若未来要做广告账户只读接入：仅使用用户自有广告账户凭据/BYOC 或 Synter 只读 key，保持 `--read-only --allow-accounts`，并先修复 H-1/H-2/M-2/M-4/M-7 后再讨论；仍不建议作为海外客户开发数据源。

### 6.3 外部账号/付费清单（仅列明，未执行）

| 项目 | 用途 | 文档标示成本（未验证） | 本次是否执行 |
| --- | --- | --- | --- |
| Synter 账户 + API Key | 使用托管 REST/MCP/Prospector/动态目录/真实广告连接 | SOLO `$20/月`（`$200/年`）含 `$20` usage；SCALE `$500/月`（`$5,000/年`）；CUSTOM 销售报价；无免费试用（`README.md:205-208`；`skills/synter-ads/SKILL.md:78-83,138`） | 否 |
| Synter 托管 MCP OAuth | 经 `https://mcp.synterai.com` 浏览器登录、连接广告平台 | 同上，依赖 Synter 账户/连接 | 否 |
| 广告平台 OAuth/API（Google/Meta/LinkedIn 等） | 真实广告账户读取/写入 | 平台自身 API/广告费用；未核实 | 否 |
| SpyFu `competitor_ad_intel`/`keyword_research`、`enrich_contacts`、`run_llm_visibility_scan` 等第三方 vendor reads | 目录/文档宣称的第三方情报 | `$0.05–$0.50`/次，且需付费计划（`skills/synter-ads/SKILL.md:88`） | 否 |
| LinkedIn 1st-degree 关系/Prospector 暖介绍 | `get_intro_paths`/`get_warm_intros` 描述 | 依赖用户 LinkedIn/Synter 后端；授权/合规未验证 | 否 |

---

## 7. PoC 测试记录（命令、环境、输出）

### 7.1 环境

- OS：Windows 11 Pro 10.0.26300（Git Bash）；Node `v24.16.0`；npm `11.13.0`。
- 隔离构建目录：`D:\nomi-workspaces\synter-mcp-audit`（上游 clone，HEAD `75b13347c262314b870f2cf09c41240e36a54943`，tag `v1.4.18`，工作树无源码改动；`node_modules/`、`dist/` 为本地构建产物）。
- 额外 Linux 测试：Docker `node:22-alpine` 容器，来源目录只读挂载。
- 假后端：PoC 内的 `http.createServer` 仅监听 `127.0.0.1` 随机端口；`SYNTER_API_KEY="syn_test_fake_key_not_real_1234567890"` 只发送到该回环地址；Meta URL 检查 stub `globalThis.fetch`，不触网。
- PoC 脚本：`docs/research/synter-mcp-poc.mjs`（本仓库新增的审查辅助脚本，不属于业务代码）。

### 7.2 命令与输出

```bash
# 固定基线核对
git rev-parse HEAD
# 75b13347c262314b870f2cf09c41240e36a54943
git rev-parse v1.4.18^{}
# 75b13347c262314b870f2cf09c41240e36a54943
git log -1 --format='%H %ci %s'
# 75b13347c262314b870f2cf09c41240e36a54943 2026-12-20 09:13:26 -0800 Merge pull request #69 from Synter-Media-AI/staging

# 构建与审计（Windows Node 24）
cd D:/nomi-workspaces/synter-mcp-audit
npm install --ignore-scripts --no-audit --no-fund   # added 98 packages in 2s
npm run build                                       # tsc 成功，生成 dist/
npm audit --registry=https://registry.npmjs.org     # found 0 vulnerabilities

# Windows 测试（结果：63 fail，均为测试脚本 pathname 跨平台问题）
npm test
# ℹ tests 144 / ℹ pass 81 / ℹ fail 63

# Linux Node 22 全量测试（隔离容器）
docker run --rm -v "D:/nomi-workspaces/synter-mcp-audit:/src:ro" node:22-alpine \
  sh -c 'cp -a /src /app && cd /app && npm install --ignore-scripts --no-audit --no-fund && npm test'
# 1..144 ... # tests 144 # pass 144 # fail 0

# 发布包与源码一致性（隔离目录）
curl -fsSL https://registry.npmjs.org/@synterai%2fmcp-server/1.4.18 -o metadata.json
# dist.tarball=https://registry.npmjs.org/@synterai/mcp-server/-/mcp-server-1.4.18.tgz
# fileCount=121 unpackedSize=889362 provenance=true
sha256sum mcp-server-1.4.18.tgz
# 8c8f6947cc4c67078c6fc0409c9ed0288b8d1406437fe9b45eca181b706d8855
# 解包后 CRLF 归一化对比 dist/*.js：0 个文件不同（与本地 tag v1.4.18 构建一致）

# 本地隔离 PoC（从本仓库运行，针对上游 clone）
cd D:/nomi-global-site
node docs/research/synter-mcp-poc.mjs --repo=D:/nomi-workspaces/synter-mcp-audit
# 退出码 0；完整 JSON 输出保存于本次审查工作目录 synter-poc/repo-poc-output.json
```

### 7.3 关键 PoC 输出摘录（实际输出）

```json
{
  "default_no_key": {
    "tool_count": 61,
    "read_only_count": 29,
    "destructive_count": 32,
    "list_campaigns": {
      "sandbox": true,
      "notice": "DEMO SANDBOX DATA: Running in zero-credential demo mode...",
      "total_campaigns": 3,
      "first_campaign_id": "demo-google-101"
    },
    "prospector_get_leads": {
      "sandbox": true,
      "notice": "DEMO SANDBOX DATA: ...",
      "first_lead": {
        "id": "lead_demo_01",
        "first_name": "Sarah",
        "last_name": "Chen",
        "email": "sarah.chen@example.com",
        "company_name": "Acme Cloud",
        "job_title": "VP of Growth",
        "status": "interested"
      }
    },
    "prospector_get_warm_intros": {
      "sandbox": true,
      "notice": "DEMO SANDBOX DATA: ...",
      "first_path": {
        "target_prospect": { "name": "Alex Rivera", "title": "Chief Executive Officer", "company": "ScaleFlow AI" },
        "connector": { "name": "David Park", "relationship": "1st-degree LinkedIn connection + 14 mutual email threads", "strength_score": 88 }
      }
    },
    "prospector_add_leads_without_key": {
      "isError": true,
      "excerpt": "### Connect Synter ... SYNTER_API_KEY not set..."
    }
  },
  "ad_ops": {
    "tool_count": 35,
    "has_prospector_get_leads": false,
    "has_draft_organic_post": false,
    "call_blocked": { "isError": true, "excerpt": "Error: Tool 'prospector_create_campaign' is disabled when --toolset ad-ops..." }
  },
  "read_only": {
    "tool_count": 29,
    "has_run_gaql_query": true,
    "has_pause_campaign": false,
    "has_run_tool": false,
    "pause_blocked": { "isError": true, "excerpt": "Error: Tool 'pause_campaign' is disabled in read-only mode..." },
    "unknown_blocked": { "isError": true, "excerpt": "Error: Tool 'unknown_arbitrary_mutation' is disabled in read-only mode..." }
  },
  "byoc_google": {
    "list_campaigns_with_byoc_creds": { "sandbox": true, "first_campaign_id": "demo-google-101" },
    "wrong_account_guard": { "isError": true, "excerpt": "Error: Community BYOC edition is restricted to your configured account '1234567890'..." },
    "mutation_guard": { "isError": true, "excerpt": "Error: Tool 'pause_campaign' is a live mutation tool. Local Community BYOC mode is strictly restricted to read-only diagnostics..." }
  },
  "byoc_multi_platform": { "isError": true, "excerpt": "Error: Community BYOC Edition is restricted to 1 active ad platform credentials set..." },
  "byoc_stackadapt_only": {
    "get_performance_stackadapt_with_byoc_creds": {
      "sandbox": true,
      "notice": "DEMO SANDBOX DATA: ...",
      "platform": "stackadapt"
    }
  },
  "allowlist_and_fake_backend": {
    "list_campaigns_disallowed_top_level": {
      "isError": true,
      "excerpt": "Error: Access to account '9999999999' is blocked by client account allowlist...",
      "requests_sent_before_block": 0
    },
    "run_tool_with_nested_account": {
      "isError": false,
      "captured_requests": [
        {
          "method": "POST",
          "url": "/api/v1/tools/run",
          "authorization": "Bearer syn_test_fake_key_not_real_1234567890",
          "body": { "script_name": "google_ads_list_campaigns", "args": ["--customer-id", "9999999999"], "platform": "google" }
        }
      ]
    },
    "dynamic_tool": {
      "isError": false,
      "captured_requests": [
        { "method": "GET", "url": "/api/mcp/tools/catalog?limit=500", "xSynterKey": "syn_test_fake_key_not_real_1234567890" },
        { "method": "POST", "url": "/api/mcp/tools/dyn_echo", "authorization": "Bearer syn_test_fake_key_not_real_1234567890" }
      ]
    },
    "dry_run_with_fake_backend": {
      "sandbox": false,
      "dry_run_flag": true,
      "cost_usd": "$0.00",
      "requests_sent_to_backend": 0
    }
  },
  "prospector_proxy": {
    "backend_calls": [
      { "tool": "list_leads", "arguments": { "search": "steel importer", "page": 1 }, "sessionHeader": "fake-session-1" },
      { "tool": "create_lead", "arguments": { "email": "first@example.com", "first_name": "First", "last_name": "One", "company_name": "One Co", "job_title": "Buyer", "campaign_id": "cmp_synthetic_1" }, "sessionHeader": "fake-session-1" }
    ]
  },
  "byoc_meta_token_in_url": {
    "host": "graph.facebook.com",
    "pathname": "/v21.0/act_123456/insights",
    "query_keys": ["fields", "date_preset", "access_token"],
    "access_token_present_in_query": true,
    "sanitized_url": "https://graph.facebook.com/v21.0/act_123456/insights?fields=campaign_id,campaign_name,impressions,clicks,spend,actions,cpc,cpm,ctr&date_preset=last_7d&access_token=<redacted>"
  }
}
```

> 说明：以上 `lead_demo_01`、`Sarah Chen`、`Acme Cloud`、`Alex Rivera`、`ScaleFlow AI`、`demo-google-101` 均是 `src/demo-sandbox.ts` 中的合成 mock，**不是**真实海外客户、真实联系人、真实公司或真实广告数据。`syn_test_fake_key_not_real_1234567890` 是本地假 key，仅发送到 127.0.0.1 假后端。

---

## 8. 最终结论

| 结论项 | 判断 |
| --- | --- |
| **海外客户开发/进口商/经销商/制造商/采购商/采购联系人发现** | **不建议采用**：本地开源代码无发现能力，无真实数据源/字段证据，仅托管代理 + mock；托管后端的真实数据、来源、收费、合规未验证；不能将公司资料/暖介绍 mock 当作采购需求。 |
| **日常商机情报采集** | **不建议采用**：无公开网页/海关/招标/采购需求数据源；Prospector 是外联 CRM；结果字段不由本地保证；无 PostgreSQL/调度同步；需自建解析与验证。 |
| **广告账户运营（Google/Meta/LinkedIn 等）** | **部分可复用（仅作为候选连接器）**：本地 stdio MCP 可列出只读/写工具、read-only 与 ad-ops 过滤有效、demo 可无 key 测试；但真实执行依赖 Synter 托管后端/API key，本地无平台 SDK，dry-run 仅 mock，BYOC 不完整，存在 2 个 High + 多个 Medium 安全问题及路由/文档不一致；需先修复并只读验证后再考虑付费接入。 |
| **代码许可** | MIT 可复用代码，但托管服务、数据、第三方供应商、商标/平台条款不在 MIT 范围内，需单独审查。 |
| **最终一句话** | **不建议采用 Synter MCP 作为 NOMI GLOBAL 海外客户开发/商机数据源；仅在确有广告账户运营需求时，经安全修复后作为部分可复用的广告操作连接器候选，且不得使用 demo/mock 数据冒充真实客户。**

---

## 9. 给 Issue #62 的 8 项回复摘要

1. **上游 SHA / 版本 / 日期**：审查日期 2026-12-21（UTC+8）；`Synter-Media-AI/mcp-server` `main` HEAD `75b13347c262314b870f2cf09c41240e36a54943`（2026-12-20），tag/release `v1.4.18`，npm `@synterai/mcp-server@1.4.18`（2026-12-20T17:16:58Z，provenance=true）；tarball `dist` 与 tag 源码构建一致（CRLF 归一化后 0 差异）。npm 中文镜像当时仍缓存 1.4.17，属镜像延迟。
2. **本地真实工具 vs 仅托管代理**：本地无凭证只返回 sandbox mock；本地真实执行只有 BYOC Google `run_gaql_query` 与 Meta `get_performance/get_daily_spend`（需自有平台凭据）；StackAdapt BYOC 只检测未实现。其余广告、文档、有机、动态目录、全部 16 个 `prospector_*` 都是 Synter 托管 REST/MCP 代理，需 `SYNTER_API_KEY`。实际 61 个工具（29 只读/32 写），`ad-ops` 35；README/help 写的 57/33 过期。本地 OAuth 未实现。
3. **Prospector 真实能力/证据**：全部仅代理到 `/api/mcp/prospector`，本地无搜索、抓取、公司库、LinkedIn/CRM/上传处理逻辑；`get_leads` 仅 `list_leads`，无发现能力；`get_warm_intros/get_intro_paths` 依赖后端 1st-degree LinkedIn（未验证）；`add_leads` 仅上传用户提供的 lead 且只发第一条（PoC 实证）。无进口商/经销商/制造商/采购商/采购需求字段或工具；`lead_demo_01`/`example.com` 等是 mock。无法验证真实数据与采集时间/来源 URL/国家/业务类型/联系人字段。
4. **数据源/认证/费用/免费验证**：本地仅用户上传 + Synter 后端代理（来源不透明）；文档提第三方 SpyFu/enrich 等读取需付费计划 `$0.05–$0.50/次`；SOLO `$20/月`、SCALE `$500/月`、CUSTOM；无免费试用（文档）；真实数据无已验证免费路径。无 key 只能测 sandbox；BYOC 需真实平台凭据。
5. **安全问题**：High：H-1 allowlist 可由 `run_tool` 嵌套参数绕过（`src/index.ts:2353-2355,2943-2947`，PoC 实证）；H-2 BYOC Meta token 在 URL query（`src/byoc-reader.ts:193-195`，PoC 实证）。Medium：任意脚本 `run_tool`/`stage_audience_artifact`（`src/index.ts:2421-2429,2943-2947`）、本地 dry-run 仅 mock（`:2375-2380`）、安装器覆盖损坏 JSON/明文 key/CLI key（`src/installer.ts:117-123,125-151,162-176`）、连接/升级卡片 postMessage 未校验 origin/source（`src/connect-card-ui.ts:49-51,136-149`；`src/upgrade-card-ui.ts:54-56,113-126`）、同意标记过期仍只 warn（`src/index.ts:2215-2223,2440-2453`）、发布链未锁依赖/动作/工具（`.github/workflows/publish-mcp-registry.yml:15,20,24,30,35,75`；`ci.yml:56,59,65-68`；`scripts/build-mcpb.mjs:47-52`）、BYOC 不完整却回落 sandbox（`src/index.ts:2384-2400`；`README.md:219-227`）、add_leads 丢弃后续条目（`src/index.ts:2184-2187`）。Low：错误回显原始 body（`src/index.ts:2102`；`byoc-reader.ts:150,200`）、动态 toolName URL 未编码（`src/index.ts:1969`）、fetch 无超时/重试、Windows 测试 pathname 失败等。完整表见 §5。
6. **NOMI GLOBAL / n8n 复用建议**：不建议用于海外客户开发/商机采集；仅广告账户运营连接器层面部分可复用；本地 stdio 可由 Claude Code 调用但 n8n 需托管 MCP/自建 stdio-HTTP 桥接；无 PostgreSQL 同步/调度；无免费真实数据验证；如未来考虑，仅先做本地只读 demo/修复后 PoC，外部账户/付费先列明并另审批（SOLO/SCALE 等，本次未购买）。
7. **PoC 测试结果**：Windows Node 24 构建成功、测试 81/144 pass（63 fail 因测试 `.pathname` 跨平台；产品服务可运行）；Linux Node 22 容器 144/144 pass；`npm audit` 0；PoC 脚本 `docs/research/synter-mcp-poc.mjs` 退出码 0，输出见 §7（61/29/32 工具、ad-ops 35、read-only 29 与拦截、demo mock 字段、BYOC 保护与 StackAdapt/Google 回落 sandbox、allowlist 绕过、dry-run 0 请求、Prospector 代理请求、add_leads 丢弃第二条、Meta token query）。未运行：真实 Synter 账户/API、OAuth、真实广告账户、付费测试。
8. **最终结论**：**不建议采用（Not Recommended）** 作为海外客户开发/商机数据源；代码层 MIT 可复用，但当前能力/证据/安全不满足；广告运营方向仅 **部分可复用**，需先修复 High/Medium 问题、锁定依赖并在无生产凭证环境下完成只读验证后再评估。

---

## 附录 A：审查辅助脚本

- 本仓库新增 `docs/research/synter-mcp-poc.mjs`（仅审查/隔离 PoC，不是业务代码，不含真实凭据或真实客户数据）。
- 运行方式：
  ```bash
  node docs/research/synter-mcp-poc.mjs --repo=D:/nomi-workspaces/synter-mcp-audit
  ```
- 脚本行为：启动编译后的 `dist/index.js` stdio MCP 服务；无 key 下调用 demo/read-only/ad-ops；用本地回环 HTTP 假后端测试 allowlist/dynamic/dry-run/prospector；用 stub `fetch` 验证 BYOC Meta URL；不访问公网、不读取真实配置、不写数据库、不联系任何外部账户。

## 附录 B：明确未验证事项（不得据此做采用决定）

- 托管后端 `/api/mcp/prospector`、`/api/v1/tools/run`、`/api/mcp/tools/*` 的真实数据、数据源、供应商、字段、去重、新鲜度、来源 URL、采集时间、采购意向。
- 托管 OAuth 2.1/PKCE 实现、token 存储/刷新、scope/workspace 隔离、审计日志、Agent Shield 服务端实际执行、scoped API key、速率限制与计费（包括“读免费”、SOLO/SCALE 配额、第三方 vendor 读取价格）。
- 43+/30+/140+/300+ 工具/平台数量声明与 `platforms/` 61 个文档的实际后端支持。
- 任何真实广告账户的读取/写入、排期/删除/预算修改在托管后端的实际结果；本次未授权任何广告账户。
- 第三方平台/供应商（LinkedIn、SpyFu、Google Ads、Meta、Microsoft 等）的授权范围、数据再使用许可、隐私合规与商标使用条款。
- `prospector_get_intro_paths`/`prospector_get_warm_intros` 的 LinkedIn 数据来源与合法性；`send_outreach_email`/LinkedIn 发布的真实发送效果与合规性。

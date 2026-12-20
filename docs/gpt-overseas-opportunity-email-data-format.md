# GPT 海外商机邮件数据格式规范（n8n 工作流 08）

本规范供 GPT 生成每日海外商机邮件时遵循，目的是让 n8n 稳定解析海外客户、供应商、采购信号与数据源，避免编造联系方式或把匿名线索误判为客户。

## 1. 邮件主题

每天发送的商机邮件主题使用以下两种格式之一：

- `五类产品海外商机数据｜YYYY-MM-DD`
- `NOMI Daily Leads YYYY-MM-DD`

> 说明：`五类产品海外商机数据` 是沿用的邮件触发关键词（便于 n8n 识别）；主题里的“五类产品”不代表只能提取五类，实际允许的 `product_line` 以第 4 节的 7 项枚举为准。

## 2. 邮件正文

正文先写简短的中文报告，然后附上一个合法的 JSON 代码块（以 ` ```json ` 开头）。JSON 必须只包含一个对象，结构如下：

```json
{
  "schema_version": "1.0",
  "data_date": "YYYY-MM-DD",
  "email_summary": "不超过 120 字的中文摘要",
  "records": [
    {
      "record_type": "customer | supplier | procurement_signal | data_source",
      "company": "",
      "country": "",
      "contact_name": "",
      "email": "",
      "phone": "",
      "website": "",
      "demand": "",
      "product_line": "",
      "source_url": "",
      "record_date": "",
      "confidence": 0.0,
      "verification_status": "已核实 | 待核实",
      "outreach_eligible": false,
      "evidence": ""
    }
  ]
}
```

## 3. 数据类型说明

`record_type` 只能是以下四种之一：

- `customer`：有明确海外公司或机构名称、有可核验的采购需求或询盘证据、有可追溯来源。匿名、没有公司名、没有联系方式的线索不能写成 `customer`。
- `supplier`：有明确公司或工厂名称、有可核验的供应能力或产品信息（包括国内厂家）。
- `procurement_signal`：匿名、缺少公司名、联系人、邮箱、电话、低可信度、历史/已售、待核实的采购需求线索。
- `data_source`：实际测试、验证或提到的数据源、平台、目录、榜单、定位器。

## 4. 字段与业务规则

1. 除可选字段 `phone` 外，所有字段都必须出现；没有信息的字段填空字符串 `""`，不要使用 `null`、`未知`、`N/A` 等占位符。`phone` 可以省略，也可以填空字符串 `""`。
2. 禁止编造或猜测公司名、联系人、邮箱、电话、网址、数量、日期等邮件中没有明确出现的信息。
3. `product_line` 只能是以下 7 项之一，无法判断时填空字符串：
   - 电力配件
   - 光伏配件
   - 热泵及配件
   - 储能配套配件
   - 液冷组件
   - 消防模块
   - 定制机床加工
4. `confidence` 是 0 到 1 之间的数字。
5. 低可信度（`confidence < 0.6`）、匿名、无公司名、无任何联系方式（`contact_name`、`email`、`phone`、`website` 均为空）或待核实的线索：
   - `record_type` 必须是 `procurement_signal`
   - `verification_status` 必须是 `待核实`
6. `verification_status` 只能是：`已核实`、`待核实`。低可信度、匿名、无公司名或无任何联系方式的线索统一使用 `待核实`。
7. `customer` 没有有效邮箱时，`outreach_eligible` 必须为 `false`。
8. 只有 `record_type` 为 `customer`、邮箱有效、`confidence >= 0.7` 且 `verification_status` 为 `已核实` 时，`outreach_eligible` 才能为 `true`；其他情况一律为 `false`。
9. `source_url` 和 `website` 必须是真实直达 URL，不要使用 Google 跳转链接；带跟踪参数时应去掉。
10. `record_date` 只填写该条记录自身在邮件中明确对应的需求日期或文章日期；没有则填空字符串，不要用邮件日期或采集日期填充。
11. `data_source` 记录：
    - `company` 填来源标题或平台名称
    - `website` 和 `source_url` 填真实网址
    - `demand` 填该来源的实测结果或备注
    - `contact_name`、`email`、`phone` 留空
    - 页面可直接访问并验证的填 `已核实`，访问受限或未确认的填 `待核实`
12. `evidence` 用一句简短原文依据说明该记录的来源。
13. 同一实体或同一来源不要拆成多条重复记录；没有可提取记录时，`records` 返回空数组 `[]`。
14. 不要从“Notion 写入结果、已入库记录、手动测试结果、测试建议”等说明段落里提取新的客户、供应商、信号或数据源。
15. `phone` 是可选的公开联系电话字段：有明确公开电话时填写号码本身（例如 `"+86 769 85371660"`、`"400-828-0555"`），没有则填空字符串 `""` 或省略该字段。只填写号码本身，不要写 `WhatsApp`、`电话`、`N/A`、`未知` 等标签或占位符；不要把带字母的说明塞进 `phone`，如有即时通讯方式说明可写在 `demand` 或 `evidence` 中。禁止猜测、补全或编造电话号码。

## 5. 示例

```json
{
  "schema_version": "1.0",
  "data_date": "2026-12-21",
  "email_summary": "本轮未发现可核验的新客户，仅记录 1 条匿名采购信号。",
  "records": [
    {
      "record_type": "procurement_signal",
      "company": "",
      "country": "意大利",
      "contact_name": "",
      "email": "",
      "phone": "",
      "website": "",
      "demand": "匿名连接器/电缆采购需求，待核实",
      "product_line": "光伏配件",
      "source_url": "https://example.com/leads/123",
      "record_date": "2026-12-21",
      "confidence": 0.4,
      "verification_status": "待核实",
      "outreach_eligible": false,
      "evidence": "页面显示匿名需求，未提供企业名称和联系方式。"
    }
  ]
}
```

## 6. 当前阶段边界

当前阶段 n8n 只负责读取邮件、AI 解析、清洗校验、去重、写入 Notion 和记录每日采集日志；**不会自动发送开发信**。所有 `outreach_eligible` 为 `true` 的客户也仅作为后续人工确认和自动开发流程的候选标记，不代表已经发送邮件。

# NOMI GLOBAL — Lead-intake security and privacy checklist

> **Pre-implementation control document.** This checklist does not authorize data collection, create a privacy policy, establish legal compliance or approve a deployment. The current website form remains local-only. Complete the owner-decision gates and obtain explicit approval before connecting any server-side endpoint.

## 1. Current-state invariant

Until an approved backend is implemented and released:
- The browser validates and prepares an inquiry summary locally.
- The page does not transmit or store inquiry data.
- No uploaded files are accepted.
- No email notification or CRM integration is active.
- Do not describe the form as a submission channel or promise a response.

Any change to this invariant requires a reviewed implementation, matching privacy notice and explicit owner approval.

## 2. Data inventory and minimization

| Data element | Proposed v1 treatment | Reason / control |
|---|---|---|
| Company name | Required | Identify the business inquiry |
| Product sector | Required | Route the inquiry |
| Inquiry description | Required, bounded length | Understand the requested service |
| Contact name | Optional | Avoid collecting more than necessary |
| Business email | Optional until a real reply channel is configured | Do not collect unusable contact data |
| Company website | Optional | Public business context |
| Target market | Optional | Scope context |
| Service interest | Optional controlled values | Routing |
| Created timestamp / workflow status | Store only if needed | Operational follow-up |
| Privacy notice version / consent event | Store only after consent design is approved | Evidence of notice and choice |
| Raw IP / full user-agent | Do not persist by default | Minimize personal/security data |
| Attachments | Exclude from v1 | Avoid file malware, storage and access-control risks |
| Credentials, identity documents, bank details, customer lists, unpublished drawings | Prohibit | Not required for initial inquiry |

Before launch, map each stored field to a defined purpose, authorized reader and deletion rule. Remove fields that do not have all three.

## 3. Threat and abuse controls

### Request handling
- Accept only POST to the exact inquiry route.
- Require the expected JSON content type and reject unsupported methods.
- Enforce a small total body limit and independent field-length limits.
- Validate type, encoding, allowed enum values and required fields on the server.
- Reject unexpected fields rather than storing arbitrary JSON.
- Normalize only where safe; preserve the original meaning of names and messages.
- Use parameterized database statements.
- Return generic client errors; never reveal database, stack trace, binding or account details.

### Browser and origin controls
- Configure an exact allowlist of production origins; do not use wildcard CORS.
- Treat Origin and Referer as defense-in-depth signals, not user authentication.
- Do not expose read, search, list, update or export routes publicly.
- Do not place API keys, database credentials or admin tokens in HTML, JavaScript, Git or build logs.
- Use HTTPS and secure platform configuration.

### Abuse resistance
- Use a hidden honeypot and a minimum plausible completion interval as weak signals, not as the only defense.
- Apply conservative rate limiting and monitor false positives.
- Keep CAPTCHA optional and provide a tested route for China-based visitors; do not require a service known to be inaccessible to the target audience.
- Add request identifiers that do not contain user data.
- Do not log message bodies, names or email addresses.
- Define a manual abuse-response process and a way to disable intake without deleting legitimate records.

### Database and administration
- Use prepared statements and least-privilege access.
- Keep database reads and exports behind authenticated account access with MFA where supported.
- Restrict access to named operators; review access when roles change.
- Never expose D1 admin credentials or an unauthenticated export endpoint.
- Encrypt platform-managed storage and backups where supported; document provider limitations.
- Test deletion against primary records, exports and backups according to the provider's retention behavior.

## 4. Privacy and retention decisions — owner approval required

Do not invent these values in code or policy. Record a signed-off decision before enabling collection:

| Decision | Required owner answer |
|---|---|
| Controller / public identity | Exact legal entity and public privacy contact |
| Purpose | Specific inquiry handling and sales follow-up purpose |
| Lawful basis / consent wording | To be reviewed for relevant jurisdictions |
| Notice | Final notice URL/version and effective date |
| Retention | Exact period for unqualified inquiries and closed leads |
| Active opportunity | Defined review point and retention trigger |
| Deletion | Who can request, approve and execute deletion; response target |
| Access | Named roles and authentication requirements |
| Processors | Hosting, database, email or analytics vendors actually enabled |
| Cross-border handling | Data location, transfer and access review where relevant |
| Incident handling | Owner, escalation path and notification assessment process |

A suggested policy structure (not a pre-approved retention period):
- Unqualified / spam inquiries: short, documented review and deletion cycle.
- Active business opportunities: retain only while there is a defined business purpose and review date.
- Closed / inactive opportunities: delete or anonymize after the owner-approved retention period.
- Backups and exports: document how deletion propagates and when residual copies expire.

## 5. User rights and operational workflow

Before collection, define a monitored contact route for privacy requests. The internal process should support:
1. Locate records using a verified business contact or inquiry reference.
2. Confirm identity proportionately without collecting excessive new information.
3. Correct inaccurate data when appropriate.
4. Delete or restrict data where required by the approved policy and applicable law.
5. Record the request, decision, completion date and any lawful exception.
6. Apply deletion to downstream exports and processor copies where supported.

Do not promise a statutory response time until jurisdiction and applicable obligations have been reviewed.

## 6. Incident response minimum

- Assign one accountable incident owner and backup.
- Maintain a private route to report suspected unauthorized access or disclosure.
- Preserve relevant security evidence without indiscriminately copying inquiry content.
- Contain the issue: disable intake, revoke credentials or restrict access as appropriate.
- Assess affected records, systems, jurisdictions and processor involvement.
- Obtain qualified legal/privacy advice on notification obligations.
- Record timeline, decisions, remediation and lessons.
- Reopen intake only after a documented security review and owner approval.

## 7. Release gates

- [ ] Exact domain and allowed origin confirmed.
- [ ] Public legal identity and privacy contact confirmed.
- [ ] Field-level data inventory and purpose approved.
- [ ] Retention, deletion and access policy approved.
- [ ] Privacy notice reviewed against actual vendors and data flows.
- [ ] Server-side validation, size limits and prepared statements tested.
- [ ] No public read/export endpoint exists.
- [ ] Authentication and MFA tested for lead administrators.
- [ ] Abuse controls and China-access fallback tested.
- [ ] Logging reviewed to ensure inquiry content is not captured.
- [ ] Deletion workflow tested, including exports/backups.
- [ ] Incident owner and disable-intake procedure documented.
- [ ] Owner explicitly approves collection and deployment.

## 8. Out of scope for v1

No attachments, public lead dashboard, CRM sync, marketing automation, tracking pixels, analytics, automated email, bulk export endpoint or third-party enrichment. Add any of these only through a separate data-flow, security and privacy review with explicit approval.

## 9. Review record

| Field | Entry |
|---|---|
| Reviewer | [Name / role] |
| Review date | [YYYY-MM-DD] |
| Code / architecture version | [Commit / version] |
| Owner decisions attached | [Reference] |
| Open risks | [List] |
| Approval to collect data | [Not granted / granted in writing with date] |
| Approval to deploy | [Not granted / granted in writing with date] |

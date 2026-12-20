# NOMI GLOBAL — Lead-intake security and privacy checklist

> **Pre-implementation control document.** This checklist does not authorize data collection, create a privacy policy, establish legal compliance or approve deployment. The current website form remains local-only. Complete owner-decision gates and obtain explicit approval before connecting a server-side endpoint.

## 1. Current-state invariant

Until an approved backend is implemented and released:
- The browser validates and prepares an inquiry summary locally.
- The page does not transmit or store inquiry data.
- No uploaded files, email notification or CRM integration are active.
- Do not describe the form as a submission channel or promise a response.

Any change requires reviewed implementation, a matching privacy notice and explicit owner approval.

## 2. Data inventory and minimization

| Data element | Proposed v1 treatment | Reason / control |
|---|---|---|
| Company name | Required | Identify the business inquiry |
| Product sector | Required | Route the inquiry |
| Inquiry description | Required, bounded length | Understand requested service |
| Contact name | Optional | Minimize collection |
| Business email | Optional until a real reply channel exists | Avoid unusable contact data |
| Company website / target market | Optional | Collect only when useful |
| Created timestamp / workflow status | Store only if needed | Operational follow-up |
| Privacy notice version / consent event | Only after consent design approval | Evidence of notice and choice |
| Raw IP / full user-agent | Do not persist by default | Minimize personal/security data |
| Attachments | Exclude from v1 | Avoid malware, storage and access risks |
| Credentials, identity documents, bank details, customer lists, unpublished drawings | Prohibit | Not needed for initial inquiry |

Map every stored field to a defined purpose, authorized reader and deletion rule. Remove fields that do not have all three.

## 3. Threat and abuse controls

### Request handling
- Accept only POST on the exact inquiry route.
- Require expected JSON content type and reject unsupported methods.
- Enforce a small total body limit and independent field-length limits.
- Validate type, encoding, allowed values and required fields on the server.
- Reject unexpected fields rather than storing arbitrary JSON.
- Use parameterized database statements.
- Return generic errors; never expose database, stack trace or account details.

### Browser and origin controls
- Configure an exact production-origin allowlist; no wildcard CORS.
- Treat Origin and Referer as defense-in-depth signals, not authentication.
- Do not expose public read, search, list, update or export routes.
- Keep API keys, database credentials and admin tokens out of HTML, JavaScript, Git and build logs.
- Use HTTPS and secure platform configuration.

### Abuse resistance
- Use a hidden honeypot and minimum completion-time heuristic as weak signals only.
- Apply conservative rate limiting and monitor false positives.
- Keep CAPTCHA optional and provide a tested path for China-based visitors.
- Add request identifiers that contain no user data.
- Do not log message bodies, names or email addresses.
- Define an abuse-response process and a way to disable intake without deleting legitimate records.

### Database and administration
- Use prepared statements and least-privilege access.
- Keep database reads and exports behind authenticated access with MFA where supported.
- Restrict access to named operators; review access when roles change.
- Never expose database admin credentials or an unauthenticated export endpoint.
- Document provider storage and backup protections.
- Test deletion against primary records, exports and backups.

## 4. Privacy and retention decisions — owner approval required

Do not invent these values in code or policy. Record a signed-off decision before collection.

| Decision | Required owner answer |
|---|---|
| Controller / public identity | Exact legal entity and public privacy contact |
| Purpose | Specific inquiry handling and sales follow-up purpose |
| Lawful basis / consent wording | Review for relevant jurisdictions |
| Notice | Final notice URL/version and effective date |
| Retention | Exact period for unqualified inquiries and closed leads |
| Active opportunity | Review point and retention trigger |
| Deletion | Who can request, approve and execute deletion |
| Access | Named roles and authentication requirements |
| Processors | Hosting, database, email or analytics vendors actually enabled |
| Cross-border handling | Data location, transfer and access review where relevant |
| Incident handling | Owner, escalation path and notification assessment |

Suggested policy structure, not a pre-approved retention period:
- Unqualified / spam inquiries: short, documented review and deletion cycle.
- Active opportunities: retain only while there is a defined business purpose and review date.
- Closed / inactive opportunities: delete or anonymize after the owner-approved period.
- Backups and exports: document deletion propagation and residual-copy expiry.

## 5. User rights and operational workflow

Before collection, define a monitored contact route for privacy requests. The internal process should support:
1. Locate records using a verified business contact or inquiry reference.
2. Confirm identity proportionately without excessive new collection.
3. Correct inaccurate data where appropriate.
4. Delete or restrict data where required by approved policy and applicable law.
5. Record request, decision, completion date and any lawful exception.
6. Apply deletion to downstream exports and processor copies where supported.

Do not promise a statutory response time until jurisdiction and obligations have been reviewed.

## 6. Incident response minimum

- Assign an accountable incident owner and backup.
- Maintain a private route to report suspected unauthorized access or disclosure.
- Preserve relevant security evidence without indiscriminately copying inquiry content.
- Contain the issue: disable intake, revoke credentials or restrict access.
- Assess affected records, systems, jurisdictions and processor involvement.
- Obtain qualified advice on notification obligations.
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

No attachments, public lead dashboard, CRM sync, marketing automation, tracking pixels, analytics, automated email, bulk export endpoint or third-party enrichment. Add these only through a separate data-flow, security and privacy review with explicit approval.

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

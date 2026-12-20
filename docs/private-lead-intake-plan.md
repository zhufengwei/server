# Private lead-intake plan (not deployed)

## Current state

The public page is a static bilingual website. Its inquiry form validates the fields in the browser and prepares a local text summary. It does not send or store the submission. The site intentionally does not publish a made-up contact address or promise that a visitor will receive a reply.

This document is a proposed implementation plan only. No endpoint, database, Cloudflare resource, email sender, or customer-data collection is enabled by this document.

## Recommended low-cost architecture

If the owner approves server-side lead collection, use the following small, separable design:

1. **Static website** remains in this repository.
2. **Cloudflare Worker** receives only `POST /api/inquiries`; it validates the request and returns a simple success/failure response.
3. **Cloudflare D1** stores the minimum inquiry fields needed for sales follow-up.
4. **Worker Rate Limiting binding** provides a coarse abuse-control layer. Cloudflare documents this as approximate and local to each Cloudflare location, so it must not be treated as a strict global quota.
5. **Email notification** is a separate optional adapter. It stays disabled until the owner authorizes a sender and recipient. No API key belongs in Git.
6. **Lead review** initially happens through authenticated Cloudflare account access to D1. Never create an unauthenticated public endpoint that lists or exports leads.

### Important China-access consideration

Cloudflare Turnstile's Free plan is listed as unavailable in China. Since many intended customers are China-based manufacturers, Turnstile must not be the only anti-spam control or a required step in the form. If used later for visitors outside mainland China, provide a tested fallback. Prefer layered server-side validation, a honeypot, minimum form-completion time, payload limits and the Worker Rate Limiting binding.

## Proposed stored fields

Only store information the visitor deliberately enters and the business needs to respond:

- Name and company.
- Business email.
- Optional company website and target market.
- Product sector and selected service interests.
- Inquiry message.
- Created timestamp and workflow status.
- Privacy-notice version and consent timestamp.

Do not store uploaded files in v1. Do not retain raw IP addresses, full user-agent strings, or unrelated tracking identifiers by default. If abuse investigations later require additional security data, document the purpose, access controls and retention period first.

## Required request protections

The Worker must:

- Accept only `POST` on the inquiry route and the expected JSON content type.
- Enforce a small request-body limit and per-field length limits.
- Validate every field again on the server; browser validation is not a security boundary.
- Allow only the confirmed production website origin.
- Use prepared D1 statements; never concatenate visitor input into SQL.
- Reject honeypot submissions and implausibly fast submissions.
- Apply a conservative rate limit and return a generic error without exposing internal details.
- Never echo submitted text as HTML.
- Keep database reads and lead export behind authenticated account access.
- Avoid logging the message body or email address in application logs.

## Privacy and operational decisions required before enabling collection

The following must be decided by the owner before the endpoint is connected:

1. The public legal/business identity and privacy contact.
2. The exact purpose of collecting inquiry details.
3. The retention period and deletion process for unqualified and closed leads.
4. Who can access leads and how account access is protected.
5. Whether email notifications are needed, and which verified sender/recipient may be used.
6. The privacy notice wording and an explicit consent control in the form.

Until these decisions are made, keep the current local-only form. Do not silently start collecting customer personal data.

## Free-plan cost boundaries (checked 20 Dec 2026)

Official Cloudflare documentation currently lists:

- Workers Free: 100,000 requests per day and 10 ms CPU time per HTTP request.
- D1 on Workers Free: 5 million rows read per day, 100,000 rows written per day and 5 GB total storage.
- Turnstile Free: free, up to 20 widgets and unlimited challenges, but not available in China.

When Workers Free daily request limits are exceeded, Cloudflare documents an error response. When D1 Free daily read/write limits are exceeded, queries fail until the daily reset; the free plan does not silently turn those excess requests into paid usage. Do not upgrade to Workers Paid or enable any paid add-on without explicit owner approval.

Official references:
- Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- D1 pricing and free-plan limit behavior: https://developers.cloudflare.com/d1/platform/pricing/
- Turnstile plans and China availability: https://developers.cloudflare.com/turnstile/plans/
- Workers Rate Limiting binding and its accuracy limits: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/

## Deployment gate

Implementation may be prepared in a separate branch, but connecting it to the public form requires all of the following: confirmed domain/origin, owner-approved privacy and retention decisions, an authorized Cloudflare account, confirmed lead-access method, and explicit approval to enable collection. Deployment remains a separate owner-approved action.


## Security review: threat model and data lifecycle

This section supplements the proposed design; it does not authorize collection or deployment.

### Assets and trust boundaries

- **Inquiry contents:** company identity, business contact details, product and project description.
- **Access credentials:** Cloudflare account identity, MFA and any future application credentials.
- **Stored records:** D1 rows, backups/exports if later introduced, operational metadata and deletion evidence.
- **Trust boundaries:** visitor browser → public Worker endpoint → D1 write path → authenticated operator access. Email notification, if ever enabled, is a separate processor and data disclosure.

### Minimum v1 data policy to approve

| Topic | Required decision / default proposal |
|---|---|
| Purpose | Respond to the specific inquiry and manage the requested business discussion only |
| Fields | Company, sector, message; name and business email optional; website / market only if genuinely needed |
| Sensitive content | Do not request identity documents, bank details, credentials, unpublished drawings or special-category personal data |
| Consent / notice | Show the approved privacy notice before submission; record its version and the visitor's affirmative action only after legal wording is approved |
| Retention | Owner must choose a concrete period before activation; no indefinite retention by default |
| Deletion | Document who can delete, how deletion is verified, and how any separately stored export or notification copy is handled |
| Access | Named operators only; MFA; least privilege; no public read/list/export endpoint |
| Hosting / location | Confirm account, service region, subprocessors, cross-border implications and applicable legal obligations before use |
| Incident handling | Name the responsible person and define triage, containment, evidence preservation and notification decisions before launch |

### Abuse and application-security checks

Before enabling a Worker:
- Validate method, route, content type, JSON shape, UTF-8 handling and maximum body size.
- Enforce server-side per-field limits, allow-listed fields and rejection of unexpected keys.
- Validate the exact production Origin; do not use wildcard CORS. Origin checks are not authentication and do not stop all scripted abuse.
- Use prepared D1 statements and least-privilege bindings.
- Use a honeypot and minimum completion-time heuristic as signals, not as proof of a human visitor.
- Apply rate limiting, while recognising the documented per-location / approximate behaviour.
- Return generic errors; never reveal stack traces, database details or whether an email address exists.
- Do not log message bodies, names, email addresses, cookies, tokens or raw request headers. Define a short, documented security-log retention policy if operational logs are needed.
- Escape content when rendering any future operator interface; use authenticated access and CSRF protection for state-changing admin actions.
- Test duplicate submission, malformed JSON, oversized payloads, Unicode, HTML/script strings, origin mismatch, rate-limit behaviour and database failure.
- Verify that deletion removes the record from the active store and identify any backup/export retention that cannot be immediately purged.

### Release gates and rollback

1. Owner approves the purpose, notice, consent wording, fields, retention, deletion, access roles and incident owner in writing.
2. Confirm the real domain/origin and Cloudflare account ownership; enable MFA.
3. Review current vendor terms, data location and any cross-border / privacy obligations with an appropriately qualified adviser where needed.
4. Test in a non-production environment using synthetic records only.
5. Verify access controls, logs, deletion and abuse controls; record test evidence.
6. Obtain separate explicit approval to connect the public form and begin collecting inquiries.
7. Keep a disable switch / rollback procedure; if unexpected collection or exposure occurs, disable intake first and follow the incident plan.

Until every gate is met, the local-only form remains the correct production behaviour. A written design, a successful static check or a preview deployment is not permission to collect personal data.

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

# NOMI GLOBAL — Website Launch QA Checklist

> This checklist is for a real browser review of a deployed preview or approved staging URL. Repository CI is not a substitute for visual, interaction, accessibility or real-device testing. Mark a check only after a person has performed it and record browser, device, date and result.

## 1. Test record

| Field | Value |
|---|---|
| Preview / staging URL | [ ] |
| Commit SHA | [ ] |
| Reviewer | [ ] |
| Test date and timezone | [ ] |
| Desktop browser / version | [ ] |
| Mobile device / browser / version | [ ] |
| Viewport sizes tested | [ ] |
| Result | Pass / pass with issues / blocked |

## 2. Desktop and mobile

- [ ] Desktop layout reviewed at a wide viewport (for example 1440 × 900).
- [ ] Tablet layout reviewed (for example 768 px wide).
- [ ] Mobile layout reviewed at 390 px and 320 px wide.
- [ ] No horizontal page overflow or clipped text.
- [ ] Header navigation opens, closes after a link is selected and closes with Escape.
- [ ] Sticky header does not obscure section headings or focused controls.
- [ ] Cards, form fields, buttons and footer stack in a readable order.
- [ ] Text remains readable at browser zoom 200%.
- [ ] Reduced-motion preference is respected.

## 3. Language and accessibility

- [ ] English route (`index.html`) loads with `lang="en"`, English title and English search/social descriptions.
- [ ] Chinese route (`zh.html`) loads directly with `lang="zh-CN"`, Chinese title and Chinese search/social descriptions.
- [ ] Both routes link to the other language route; the in-page language toggle remains available on the English route.
- [ ] Chinese page is regenerated from `index.html`; CI synchronization check passes.
- [ ] With JavaScript disabled, the Chinese route still displays Chinese page content in its HTML (not English fallback text).
- [ ] On the English route, the Chinese toggle translates visible content, form labels, placeholders, status messages and privacy warnings.
- [ ] On the English route, switching languages repeatedly does not duplicate or corrupt content.
- [ ] Keyboard-only user can reach and operate navigation, the English-route language toggle, cross-language route link, FAQ disclosures, form fields and buttons.
- [ ] Focus indicator is visible and focus order follows the visual reading order.
- [ ] Form errors are associated with their fields and the first invalid field receives focus.
- [ ] Status and copy/download feedback are announced by assistive technology.
- [ ] Normal text meets WCAG AA contrast (at least 4.5:1); large text and non-text controls / focus indicators meet the applicable 3:1 threshold.
- [ ] Review actual rendered text/background combinations, including hover, focus, error, status and footer states; static token checks do not replace visual review.

## 4. Inquiry form and privacy

Use dummy test data only; do not submit real personal or confidential information during QA.

- [ ] Empty submission shows errors for company, product sector and product / need description.
- [ ] Name may be left empty.
- [ ] Email may be left empty.
- [ ] A malformed email is rejected when supplied; a valid email is accepted.
- [ ] Website may be left empty; malformed website input is rejected.
- [ ] Message shorter than 20 characters is rejected.
- [ ] Message length limit is enforced.
- [ ] Reset clears text, selection, checkboxes, validation states and result panel.
- [ ] Valid submission produces a readable plain-text summary with the supplied optional fields.
- [ ] Copy works in a secure browser context; fallback/manual-copy guidance is understandable.
- [ ] UTF-8 text download opens correctly and Chinese characters are not garbled.
- [ ] Downloaded summary contains only the entered fields and generated timestamp.
- [ ] The page clearly states that submissions are not transmitted to NOMI GLOBAL or stored by the page.
- [ ] The warning against entering trade secrets, unpublished drawings, credentials, financial details and customer personal data is visible in both languages.
- [ ] No form data appears in URL query strings, browser console output, analytics or network requests initiated by the form.
- [ ] With JavaScript disabled, the inquiry preparation control is inert, the `noscript` notice is visible in both routes, and test values are not submitted through a native GET/POST request.
- [ ] If a real contact email is configured later, test the mailto draft on supported desktop and mobile clients; verify that no email is sent automatically.
- [ ] Confirm hosting-provider logging and privacy terms separately; the page's local-only form behaviour does not describe the host's own request logs.

## 5. Content, claims and links

- [ ] Company identity and all public contact details match owner-approved information.
- [ ] No invented address, phone, email, customer, testimonial, certification, accreditation or performance statistic appears.
- [ ] No sentence guarantees orders, revenue, certification, market access, search ranking or AI citations.
- [ ] Certification section clearly distinguishes NOMI GLOBAL coordination from independent testing, auditing and certification decisions.
- [ ] Every navigation link and CTA reaches the intended section.
- [ ] External links, if any, point to the intended destination and use appropriate security attributes.
- [ ] English and Chinese service scope, exclusions and disclaimers have equivalent meaning.
- [ ] Images, logos, customer references and product materials have publication permission.

## 6. SEO and technical release checks

- [ ] Page title and description accurately describe the service and target audience.
- [ ] Canonical URLs, sitemap, absolute Open Graph image URL and reciprocal hreflang links are added only after the production domain is confirmed.
- [ ] Favicon loads successfully.
- [ ] robots.txt is checked against the intended public indexing policy.
- [ ] JSON-LD parses and contains no invented address, phone, email, credentials or ratings.
- [ ] No unexpected third-party scripts, trackers, fonts, form processors or external dependencies load.
- [ ] HTTPS works and redirects are correct on the final domain.
- [ ] Error page / 404 behaviour is acceptable.
- [ ] Browser console has no material errors; network panel shows no unexpected data transmission.

## 7. Privacy, operations and release authorization

- [ ] Hosting provider, region, request-log behaviour and access controls are understood.
- [ ] Privacy notice matches the actual host, logs, contact channel and any enabled processors.
- [ ] If server-side inquiry collection is later enabled, access roles, retention, deletion, anti-abuse and incident handling are approved before activation.
- [ ] No customer inquiry is sent to public GitHub issues or public repositories.
- [ ] Domain, DNS and hosting account ownership are confirmed.
- [ ] Legal / public company name and publication permissions are approved.
- [ ] Monitored contact channel is configured and tested, or the site clearly remains a local-draft-only form.
- [ ] Owner has reviewed the final preview and explicitly approved public deployment.

## 8. Defect log and sign-off

| ID | Page / device | Steps to reproduce | Expected | Actual | Severity | Owner | Status |
|---|---|---|---|---|---|---|---|
| QA-001 | [ ] | [ ] | [ ] | [ ] | Blocker / major / minor | [ ] | Open |

Release decision:
- [ ] Approved for public deployment.
- [ ] Not approved — defects or launch gates remain.

Approver: [ ]
Approval date: [ ]
Approved commit SHA: [ ]

**Important:** Do not mark real-browser checks as complete based only on automated repository CI. Do not deploy or change DNS until the owner has approved the exact release candidate.

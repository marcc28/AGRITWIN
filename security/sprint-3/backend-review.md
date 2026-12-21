# Sprint 3 backend security review

> Owner review reverted market translation and login limits. The password-reset limit remains. Earlier findings below retain the original audit context.

Reviewed base: `68bcf4a069072943eddf381660c8e360a85444b2` (`origin/dev` at audit fetch). This is a source review and offline regression exercise, not a penetration test against a production deployment. No real credentials, databases, mail providers, payment providers or production mutations were used.

## Confirmed findings and implemented remediations

| ID | Severity | Evidence before change | Remediation |
|---|---|---|---|
| BACK-01 | Medium | Three product validators and profile/product/news storage helpers called `UploadFile.read()` without a size argument. Product size rejection occurred only after the entire spooled file had been copied into memory; news/profile helpers had no size ceiling. A malicious authenticated uploader could consume excessive worker memory. | Read at most 5 MB + 1 byte, reject oversized content with 413 before storage. News uploads are checked before creating their database row. Preserve permitted content bytes and the existing 5 MB product policy. |
| BACK-02 | Medium | Public localized market list, search and product-detail GET endpoints invoke the paid translation service. Language validation alone did not constrain request volume or aggregate provider cost. | Preserve anonymous catalogue access. Non-Catalan requests receive per-direct-peer admission (`PUBLIC_TRANSLATION_RATE_LIMIT`, default 20/minute) and a process-wide budget (`PUBLIC_TRANSLATION_GLOBAL_RATE_LIMIT`, default 100/minute), returning 429 + Retry-After. The source-language catalogue does not consume an AI budget. |
| BACK-03 | Medium | The OAuth callback allowlist accepted `http://agritwin.com/...` and HTTP URLs for other configured public hosts. A valid host/path therefore allowed a one-time authentication ticket to be sent over a public cleartext transport. | Reject HTTP for public hosts, even if allowlisted. Preserve HTTPS and HTTP loopback development callbacks. Tests cover built-in and custom allowed hosts. |
| BACK-04 | Medium | `/token` and `/forget-password` lacked request admission controls before expensive password work and account lookup/email scheduling. Repeated anonymous requests could amplify password guessing, CPU work and email-provider usage. | Add peer and worker-wide admission dependencies. Login defaults to 20/minute per peer and 200/minute per worker; reset defaults to 5/minute per peer and 100/minute per worker. Limits are configurable through AUTH_RATE_LIMIT, AUTH_GLOBAL_RATE_LIMIT, PASSWORD_RESET_RATE_LIMIT and PASSWORD_RESET_GLOBAL_RATE_LIMIT. Both return Retry-After with 429 before downstream work. Preserve the same generic reset response for existing and absent accounts. |

Severity is an engineering assessment of the source-confirmed control gap and reachable API behavior; no CVSS score or successful production exploit is asserted.

## Scope and compatibility verification

- Latest dev already protects `/users` and `/user_profile`: authentication is required and listing is denied; individual account/profile access and account updates are self-only. The Sprint 2 public-directory finding must not be repeated as if unchanged.
- Product-management mutations check product-manager status and product ownership. Public catalogue reads remain public by design. Providers are registered through their dedicated validated schema; the legacy user-registration schema limits account type to client.
- Basket endpoints authenticate users and service queries scope basket reads/writes by the authenticated user ID. Checkout obtains current product price/stock from server data. Stripe webhook processing requires a configured signing secret and signature verification. No payment or webhook was sent during this audit.
- Google identity handling requires verified email. Reset-token and refresh-token separation is already present in the access-token path; existing ticket consumption deletes the matching unexpired ticket atomically.
- Diagnosis history endpoints authenticate and verify field ownership; diagnosis upload reads are already bounded.

## Verification evidence

Before adding BACK-04, **134 focused tests passed** (including market/news/storage/translation limits/social callbacks/rate-limit tests). The final full backend suite passed 1,668 tests, including the new admission and capacity tests. This run used explicit dummy environment settings with dotenv disabled and MQTT disabled. All provider SDK actions in the affected tests were mocked. Ruff checks/formatting and Python syntax compilation passed for the changed files.

BACK-04 TestClient regressions passed, covering successful login, 429 before additional password work, identical known/unknown reset responses, and email scheduling only below the quota.

The limiter now reclaims expired buckets and rejects new identities at its 100,000-bucket capacity. A regression test covers capacity and expiry. The global test fixture resets in-memory admission buckets between independent test scenarios. It does not reset them within a scenario or bypass the actual limiter.

## Remaining limitations and policy questions

- News deletion currently permits any authenticated user, and the Anunce schema has no ownership field. Whether this is intentional shared publication/moderation or an authorization violation requires an explicit product authority policy. No arbitrary provider/admin role or invented ownership migration was imposed by this review.
- Rate limits are process-local. Multiple workers/replicas multiply budgets; production-wide guarantees require shared admission storage or an edge/API-gateway quota. The direct socket peer is used, not a caller-controlled forwarded-IP header; trusted-proxy configuration must be reviewed at deployment.
- Bounded reads protect application memory after multipart parsing. They do not establish an ingress body-size limit or eliminate disk-spooling exhaustion. The deployment proxy/server must also enforce request and multipart limits.
- MIME allowlists and size limits are not proof that uploaded bytes encode a valid, harmless image. No external malware scanner or native image-decoder fuzzing was performed.
- Cloud permissions, Supabase RLS/storage ACLs, Stripe account settings, callback registrations, real mail delivery, live provider quotas, deployed revision binding and integration behavior remain external deployment facts.

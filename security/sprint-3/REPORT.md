# AGRITWIN — Sprint 3 security audit

## Scope update

The MQTT transport and firmware changes, and the market translation and login
rate limits, were reverted after review to preserve compatibility with the
current deployment. The original findings remain open for a coordinated
migration. The password-reset limit remains in place. FAO crop selection now
uses the live catalogue with an attributed offline snapshot and app-language
labels. See `backend/data/README.md`.

## Review summary

- Branch `security-audit-sprint-3`, based on the fetched `origin/dev` at `68bcf4a069072943eddf381660c8e360a85444b2`.
- This review covers the source branch. Deployment and production configuration were not changed by the audit.
- The **High** MQTT finding remains open. Multiple **Medium** application control gaps were addressed in source. The historical CodeQL **High** alert's logging statement was removed. Its hosted alert remains open until a new analysis confirms closure.
- Local tests and dependency scans passed. Deployment readiness remains conditional on broker provisioning, BLE identity design and the external checks listed below. This review cannot certify the platform as free of vulnerabilities.

## Tools and results

| Tool | Execution and result | Severity / scope |
|---|---|---|
| npm audit | Fresh registry advisory query, before and after locked upgrades | Before 1 critical, 2 high, 43 moderate, 1 low affected package entries. After 0. Entries include transitive and development dependencies and inherited ratings. [Before](npm-before.json) · [After](npm-after.json) |
| pip-audit | Audited exported locked Python requirements | Before 5 affected packages, 14 advisory entries including possible aliases. After 0. [Before](python-before.json) · [After](python-after.json) |
| TruffleHog 3.100.2 | Offline detection, verification and update checks disabled. Source snapshot of 1,051 files, plus up to 100 commits on the branch | Snapshot 11 unverified matches. Eight were public GitHub commit references in historical documentation, two were URI fixtures, one was the Android Google services API key. History scan returned 0 matches. No live credential validity was tested. |
| OWASP ZAP 2.17.1 | Local passive proxy, eight selected GETs against the actual candidate FastAPI app with dummy configuration. Queue drained | 0 high/medium/low, 2 informational instances of Modern Web Application on docs and ReDoc. No active scan or authenticated authorization testing. [Local evidence](zap-local.json) |
| SonarCloud / SonarQube | Read public dev metrics and analysis revision | Quality Gate OK, 0 bugs, 0 vulnerabilities, 0 hotspots, reliability A, 91.6% coverage, 1.4% duplication. Analysis revision `7cfef3fe58a67b888066c7d4a903175ee9fe8ce8`. Only project-cost and burndown report artifacts differ between that revision and the audit base. No candidate analysis was published. [Metrics](sonar-dev-metrics.json) · [Analysis](sonar-dev-analysis.json) |
| CodeQL | Read open dev alerts through GitHub | One open high, #9, clear-text logging in the local preview harness. Removed the credential print. Hosted closure requires CI. [Alert snapshot](codeql-dev-open.json) |
| Jest / TypeScript / ESLint | 198 suites, 1,811 tests passed on Node 20.19.6 and Node 26.15.0. TypeScript passed. ESLint passed with 252 warnings and 0 errors | Local mocks and unit tests. Clean npm ci succeeded. Dependency compatibility tests passed on Node 20.19.6. |
| pytest / Ruff | 1,668 backend tests passed with dummy configuration, Ruff passed for changed Python files | Includes new security tests. Two additional spreadsheet-neutralization tests passed. |
| Cloudflare security-audit skill | Reviewed published methodology and used trust-boundary, evidence and severity checks | Partial methodology application. A full independent unit-review and verification ledger was not completed. |
| BLA | Reviewed upstream documentation | A release-hardening and reverse-engineering resistance tool. No release artifacts were hardened or scanned with BLA, and no security finding is attributed to it. |

The retained deployed ZAP report from [run 50563423816](https://github.com/marcc28/AGRITWIN/actions/runs/50563423816) recorded 0 medium, 9 low and 15 informational alerts. Its source commit was `5297dcd0cf8df58a9ad867be959fc59b352e8c0e` and the deployed revision was unverified. It was not a scan of these uncommitted changes. The local ZAP sample does not cover the whole API.

## [IOT] Secure the MQTT broker

| ID | Severity | Result |
|---|---|---|
| IOT-01 | High | Changes reverted. The existing public broker and legacy field topic remain in use. A coordinated broker and firmware migration is still required. |
| IOT-02 | Medium | Changes reverted with the MQTT migration. |
| IOT-03 | Medium | Changes reverted with the MQTT migration. |

[IoT review and migration instructions](iot-review.md). Existing devices require coordinated firmware and credential provisioning. Configure broker ACLs to restrict each board to its own topic and the backend to subscriptions. Verify anonymous, cross-device and revoked-credential rejection on an isolated broker before enabling production MQTT. Firmware compilation and real TLS handshakes remain unverified.

## [BACK] Protect the API and user data

| ID | Severity | Result |
|---|---|---|
| BACK-01 | Medium | Bounded upload reads and rejected oversized files before storage or news row creation. |
| BACK-02 | Medium | Market translation limits reverted at the owner’s request. |
| BACK-03 | Medium | Reject public HTTP OAuth redirect destinations, including allowlisted hosts. Loopback HTTP remains available for development. |
| BACK-04 | Medium | Login limits reverted. Password-reset admission limits remain. Reset responses remain generic. |
| BACK-05 | Medium | Bound rate-limit bucket cardinality and reclaim expired buckets. |
| CLIENT-01 | Medium | Isolated account generations, serialized credential writes, removed stale refresh tokens and discarded obsolete authenticated responses. |
| CLIENT-02 | Medium | Bound native OAuth callbacks to an initiated, expiring local flow and ticket. |
| CI-01 | High, historical CodeQL rating | Removed credential logging in the loopback preview launcher. The source contained demo credentials. Hosted reanalysis is pending. |
| REPORT-01 | Medium, engineering assessment | Neutralized spreadsheet formula prefixes in CSV text and wrote task text as text in XLSX. Added CSV regression tests. |

[Backend review](backend-review.md) · [Client review](client-review.md). User listing and individual profile routes already require authorization on current dev. Password-reset token purpose separation and product ownership checks were already present. Existing protections were retained.

Dependency updates include Authlib, certifi, dnspython, joserfc and OpenTelemetry API, plus patched npm transitive packages. Python minimum is now 3.11 for the patched dependency set. CI uses Python 3.13. The npm glob compatibility postinstall adapts upstream CommonJS exports for legacy consumers. Install scripts must remain enabled for this compatibility step. The new dependency regression test covers relevant legacy imports.

## [TEST] Test the security of the platform

The local ZAP sample requested `/ping`, `/docs`, `/redoc`, `/openapi.json`, `/health/mqtt`, `/api/v1/users`, `/api/v1/user_profile` and a missing route. The two user routes returned 401 and the missing route returned 404. The scan used a loopback-only API, in-memory SQLite configuration, dummy environment values and MQTT disabled. No real provider credentials were supplied.

Full local regression checks used mocked services and dummy credentials. No live OAuth, payments, mail delivery or real-device tests were performed. Hosted Sonar, CodeQL and ZAP must run on the eventual PR to establish results for the exact proposed revision. Sonar warnings and ZAP informational alerts require contextual review.

## [DOC] Document the process and the results

### Previous candidate review

Sprint 2's 15 candidates were preliminary and unrated. The following records explain the current disposition. They are not 15 confirmed vulnerabilities.

| Prior candidate | Sprint 3 disposition |
|---|---|
| C01 native callback | Fixed with local flow correlation and regression tests. Native device validation remains pending. |
| C02 cross-account retry | Fixed with generation checks and tests. |
| C03 late refresh | Fixed with serialized writes and generation checks. |
| C04 BLE credential recipient | **Needs validation, potentially High.** BLE discovery and self-reported identity do not establish trusted hardware identity. No authenticated provisioning protocol or trusted board identity is available in this repository. A hardware-backed pairing or verified out-of-band identity design and device tests are required before claiming closure. |
| C05 late garden cache | Session cache clearing and obsolete response guards added. Persisted-cache timing on real devices remains unverified. |
| C06 news deletion | **Policy decision needed.** Current deletion requires authentication. The shared news schema has no owner field or editorial authority model. Establish the intended moderator policy before changing access. |
| C07 reset token confusion | Current access-token validation rejects reset-purpose tokens. Existing protection retained. |
| C08 shared crop mutations | **Policy decision needed.** Authenticated crop mutations operate on a shared catalogue. Establish who may edit or delete shared entries. |
| C09 paid public translation | Market admission limits reverted for compatibility. Paid translation cost controls remain open. |
| C10 monitor retention | Monitor change reverted with the MQTT changes. |
| C11 MQTT identity | MQTT changes reverted. Authenticated transport and per-device ACLs remain pending. |
| C12 malformed MQTT | MQTT validation changes reverted with the MQTT changes. Existing callback exception containment remains. |
| C13 aggregate scheduled AI | **Needs validation.** Per-field claims and concurrency controls exist. A durable per-account budget for scheduled and lazy inference is not implemented. Define entitlements and shared accounting before closing. |
| C14 public user listing | Already addressed on latest dev. Local anonymous requests returned 401. |
| C15 spreadsheet formula | CSV neutralization and XLSX task text typing added. CSV regression passed. |

### Residual risks and release checks

1. **High / deployment** — Provision and verify the controlled MQTT broker, individual device credentials and ACLs. Rebuild and migrate boards. Keep production MQTT disabled until configured.
2. **Potential High / unresolved** — Authenticate BLE provisioning recipients using a trusted device identity. Validate with dummy devices and the shipped pairing policy. Avoid treating advertised names or UUIDs as proof.
3. **Medium / policy** — Decide editorial permissions for news and the shared crop catalogue. Add ownership or role enforcement and authorization tests once policy is defined.
4. **Medium / cost** — Define durable account-level AI budgets for scheduled and lazy inference, plus shared rate limits across workers. Current limits are process-local.
5. Configure ingress multipart/body limits. Application bounded reads do not prevent initial multipart spooling. Verify storage ACLs, RLS, proxy trust, provider callback registrations and secret rotation in the deployment.
6. Run authenticated staging ZAP and ownership tests with test accounts, a broker integration test, firmware build, and fresh Sonar/CodeQL scans on the proposed commit. Check deployed revision identity and retain scan artifacts.
7. Restrict the Google mobile API key by application identity and allowed APIs in the provider console. The bundled key was detected without verification. Rotate any credentials previously shared in chat if they were real, including server secrets and database passwords.

### Reproduction

From the repository root, install locked dependencies with `uv sync --frozen` in `backend` and `npm ci` in `agritwin-app`. Run `npm run test:security-dependencies`, `npm run typecheck`, `npm test -- --silent`, and `npm run lint` from the frontend. Run `pytest -q --disable-warnings` in the backend with dummy values for SECRET_KEY, DATABASE_URL, APP_HOST, FORGET_PASSWORD_URL, BREVO_API_KEY and BREVO_SENDER_EMAIL, with dotenv and MQTT disabled. Use `npm audit` and `pip-audit` on the exported frozen requirements to refresh advisory results. Advisory databases change over time.

Evidence was collected locally or read from existing public CI results. No report claims a deployed candidate passed a scan. Detailed source findings and migration steps are retained in the linked review files.

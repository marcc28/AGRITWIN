# Sprint 3 frontend security review

Reviewed base: `68bcf4a069072943eddf381660c8e360a85444b2` (`origin/dev`). Changes are uncommitted in the Sprint 3 worktree. No external provider login, production credential, payment, native-device run or cryptanalysis was performed.

## S3-CLIENT-01 — Medium: session transitions could retain or reuse another session's credentials

**Evidence:** `setAuth` previously preserved an existing refresh token when the new login did not supply one. Its optional refresh-token contract allowed the next account's access token to coexist with the previous account's refresh token. The session generation changed only after an asynchronous username read and only for a different username. Refresh and request guards also captured the generation after asynchronous credential reads. Native storage writes were not serialized. This left late refresh/request continuations insufficiently isolated across logout, account replacement, or a fresh login using the same username.

**Changes:** every account installation advances the session generation before its first await; missing refresh tokens remove old values. Credential mutations are serialized so native writes cannot overtake logout or replacement. Credential reads wait for outstanding writes. Account changes also clear the selected field, query cache and garden-chat memory. Refresh checks its captured generation before sending and before committing results. Authenticated requests reject obsolete responses and do not replay requests into another session. Expected expiration of the current invalid session still returns its original 401 and redirects to login.

**Validation:** existing web/native auth storage tests plus regression cases for stale refresh-token removal, same-username late refresh, cross-account stale successful responses, rejected refresh expiry and existing cross-account retry guards. The focused and full runs pass. Race fixes were tested with dummy credentials and mocked requests; real-device storage scheduling and remote provider behavior were not exercised.

## S3-CLIENT-02 — Medium: native OAuth callback lacked local login-flow correlation

**Evidence:** the native `/auth/oauth-callback` route previously accepted a provider and ticket from any deep-link entry, then exchanged the ticket and installed the returned account. It did not require a login initiated by this application instance. Backend ticket provider binding and single use alone do not establish that the receiving device initiated that flow. An unsolicited valid ticket could cause account confusion/login CSRF.

**Changes:** native login now creates a random flow ID using the existing `expo-crypto` dependency. The callback URI carries the ID; both callback entry paths require a matching locally pending provider and intent. Flows expire after ten minutes, bind to the first completing ticket, and are removed when the auth session ends/cancels. Identical callback tickets can still share the normal duplicate-completion path. Unknown, malformed, expired or substituted flows fail before ticket exchange or account installation. A process restart loses the pending flow and safely requires restarting login.

**Backend compatibility:** `validate_app_redirect_uri` preserves accepted URI query parameters and `add_ticket_to_redirect_uri` appends the ticket without dropping the flow ID. The backend review owns explicit server regression coverage.

**Validation:** real client flow manager with mocked browser/provider exchanges, accepted iOS/Android completion fixtures, unsolicited callback rejection before `setAuth`, provider/intent mismatch, malformed ID, substituted ticket, expiration, cancellation, and duplicate-ticket correlation. These are offline component/service checks, not a real OAuth-provider end-to-end or mobile-device test. A malicious app able to intercept a legitimate custom-scheme callback remains outside this local-flow guard's guarantee; platform verified links require separate deployment/provisioning work.

## SonarQube promise issues

Latest dev already uses `void loadData()` in `market.tsx` and catches the startup rejection in `AuthProvider.ts`. Those old issue descriptions should not be treated as proof the newest source still lacks markers; fresh Sonar analysis must determine their status. The native splash component still used `hideAsync().finally(...)`, which could propagate a rejected promise. It now handles fulfillment and rejection explicitly and starts its animation in either case. No Sonar issue was manually suppressed and no source exclusion was added.

## Reviewed boundaries and limitations

Reviewed auth storage/session lifecycle, request refresh/retry, OAuth callback entry, account-derived cache/field/chat state, map WebView navigation allow-list behavior, and checkout URL handling. Provider/admin UI visibility is not an authorization control; server ownership/admin checks are evaluated by the backend review. No clean result is inferred for an unaudited path or deployed platform. Pending asynchronous field/chat continuations and custom-scheme interception deserve continued integration coverage; no new final exploit severity is invented for them here.

## Checks

- Six focused Jest suites: **103 tests passed**.
- `tsc --noEmit`: **passed** with the independently installed worktree dependencies.
- ESLint on changed client implementation/tests: **0 errors**, warnings retained (test import/require style).
- Prettier applied to changed files.
- The full frontend suite passed 1,811 tests across 198 suites. The consolidated report records the dependency audit and remaining limitations.

Focused command:

```sh
node node_modules/jest/bin/jest.js __tests__/unit/services/socialLoginFlow.test.ts __tests__/unit/auth/social-oauth-callback.test.tsx __tests__/unit/components/SocialLoginButtons.test.tsx __tests__/unit/services/auth.test.ts __tests__/unit/services/auth-refresh.test.ts __tests__/unit/services/auth-cache.test.ts --runInBand
```

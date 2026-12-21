> **Superseded by owner review.** MQTT and firmware changes described below were reverted to preserve the deployed broker and legacy topic. The High finding remains open pending a coordinated migration.

# Sprint 3 MQTT / IoT review

Base: dev `68bcf4a069072943eddf381660c8e360a85444b2`. Local implementation changes only; no broker/database/provider connection and no board flashing performed.

## Findings and changes

| ID | Severity | Evidence | Change / status |
| --- | --- | --- | --- |
| IOT-01 | High | Subscriber and firmware defaulted to anonymous public HiveMQ port 1883. Registered-device lookup and field-topic matching cannot authenticate publishers who know a device id. | Production backend now rejects incomplete TLS/auth configuration and known public test brokers. TLS requires certificate/hostname verification. Production accepts only `agritwin/sensors/field_<id>/<device_id>` matching the registered device's field. Firmware uses WiFiClientSecure and per-board credentials/CA by default, with no silent plaintext fallback. **Actual controlled broker and per-device ACL provisioning remains required and unverified.** |
| IOT-02 | Medium | Unbounded JSON bytes were decoded and registered device sensor data was forwarded without shape/finite/range checks before privileged persistence calls. | Reject messages over 4096 bytes before decode or DB lookup, invalid identifier shapes, non-object sensor maps, unknown sensor keys, non-finite/bool/non-number/out-of-range sensor values. Null unavailable readings and historical optional timestamp behavior remain supported. Remove full-payload logging. |
| IOT-03 | Medium | Configuration failure after monitor startup leaked a background monitor; identifiers of removed devices remained indefinitely in last-seen state. | Configure client before starting monitor. Prune monitor identifiers against registered-device snapshot at each check. |

## Deployment migration (required before enabling production MQTT)

Backend settings: `ENVIRONMENT=production`, `MQTT_ENABLED=true`, explicit controlled `MQTT_BROKER`, TLS `MQTT_PORT` (normally 8883), `MQTT_TLS=true`, `MQTT_USERNAME`, `MQTT_PASSWORD`; optionally `MQTT_CA_CERT` for a private CA. System roots are used otherwise. There is no insecure certificate bypass.

Firmware `mqtt_secrets.h` is ignored by Git. Supply `MQTT_BROKER_HOST`, `MQTT_CA_CERT` (PEM), `MQTT_USERNAME`, `MQTT_PASSWORD`; `MQTT_TLS_ENABLED` defaults to 1 and port 8883. Existing boards need a coordinated firmware/configuration update. A deliberately plaintext development build requires both `MQTT_TLS_ENABLED=0` and `MQTT_ALLOW_INSECURE_DEVELOPMENT=1` plus an explicit host/port; production backend does not accept its legacy field-only topic.

Broker administrators must disable anonymous connections and enforce publisher ACLs binding each board credential to its exact field/device topic. The backend subscriber credential should have subscribe-only access to the telemetry namespace. A registered device id or a TLS connection alone does not enforce those ACLs. Verify cross-board, wrong-field, anonymous, invalid-certificate and revoked-credential cases on an isolated broker before production rollout. No server deployment, per-board secret distribution or broker ACL enforcement is claimed by this report.

The simulator is a development-only public-broker fixture and has not been used against real data during this audit. Actual production security depends on deploying the controlled broker and migrating firmware, not merely merging the code.

## Verification

Focused tests use mocked MQTT clients, persistence and device monitors. Command: `PYTHON_DOTENV_DISABLED=1 DATABASE_URL=sqlite+aiosqlite:///:memory: ENVIRONMENT=test MQTT_ENABLED=false backend/.venv/bin/python -m pytest tests/unit/test_mqtt_security.py tests/unit/test_mqtt_subscriber.py tests/unit/test_device_status_monitor.py -q --disable-warnings` (run from backend with dummy SECRET_KEY).

**60 focused MQTT / monitor / simulator tests passed** (including 16 new security cases). See [test output](iot-tests.txt). Ruff check passed for changed Python files. No Arduino toolchain was available; firmware compilation and real-device/TLS-handshake tests remain unverified. Python compatibility is tested against the worktree's exact locked backend environment.

CI read-only observation: a successful passive deployment-scan job reports execution success, not authenticated ownership or MQTT authorization coverage; root audit must bind deployment revision and retain alert counts separately from job exit status.

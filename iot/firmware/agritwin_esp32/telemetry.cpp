#include "telemetry.h"

#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <time.h>

#include "config.h"
#include "sensors.h"
#include "status_led.h"
#include "wifi_diag.h"

namespace {

// Any epoch after 2024-01-01 means NTP has synchronised the clock.
constexpr time_t kMinValidEpoch = 1704067200;

#if MQTT_TLS_ENABLED
WiFiClientSecure networkClient;
#else
WiFiClient networkClient;
#endif
bool mqttConfigured = false;
PubSubClient mqtt(networkClient);

DeviceSettings activeSettings;
String topic;
uint32_t lastMqttAttempt = 0;
uint32_t lastPublish = 0;
uint32_t lastWifiAttempt = 0;
bool wasWifiConnected = false;

bool clockIsSynced() { return time(nullptr) >= kMinValidEpoch; }

String isoTimestampUtc() {
  const time_t now = time(nullptr);
  struct tm utc;
  gmtime_r(&now, &utc);
  char buffer[25];
  strftime(buffer, sizeof(buffer), "%Y-%m-%dT%H:%M:%SZ", &utc);
  return String(buffer);
}

// Writes a JSON number with 2 decimals, or null when the value is missing.
String jsonNumber(bool valid, float value) {
  return valid ? String(value, 2) : String("null");
}

String buildPayload(const SensorReading& r) {
  String json;
  json.reserve(260);
  json += "{\"device_id\":\"" + deviceId() + "\",";
  json += "\"timestamp\":\"" + isoTimestampUtc() + "\",";
  json += "\"sensors\":{";
  json += "\"air_temperature_c\":" + jsonNumber(r.hasAir, r.airTemperatureC) + ",";
  json += "\"air_humidity_percent\":" + jsonNumber(r.hasAir, r.airHumidityPercent) + ",";
  json += "\"soil_moisture_percent\":" + jsonNumber(r.hasSoil, r.soilMoisturePercent) + ",";
  json += "\"light_intensity_lux\":" + jsonNumber(r.hasLight, r.lightLux);
  json += "}}";
  return json;
}

void ensureMqttConnected() {
  if (!mqttConfigured || mqtt.connected() || millis() - lastMqttAttempt < MQTT_RETRY_INTERVAL_MS) {
    return;
  }
  lastMqttAttempt = millis();
  setLedMode(LedMode::Connecting);
  Serial.printf("[MQTT] connecting to %s:%u ...\n", MQTT_BROKER_HOST,
                MQTT_BROKER_PORT);

  // Client ids identify sessions; broker credentials and ACLs authenticate boards.
  const bool connected = strlen(MQTT_USERNAME) > 0
      ? mqtt.connect(deviceId().c_str(), MQTT_USERNAME, MQTT_PASSWORD)
      : mqtt.connect(deviceId().c_str());
  if (connected) {
    Serial.printf("[MQTT] connected, publishing on %s\n", topic.c_str());
  } else {
    Serial.printf("[MQTT] failed, state %d, retry in %lus\n", mqtt.state(),
                  static_cast<unsigned long>(MQTT_RETRY_INTERVAL_MS / 1000));
  }
}

void publishReading() {
  const SensorReading reading = sensorsRead();
  printReading(reading);

  const String payload = buildPayload(reading);
  if (mqtt.publish(topic.c_str(), payload.c_str())) {
    Serial.printf("[MQTT] -> %s\n", payload.c_str());
  } else {
    Serial.println("[MQTT] publish failed");
  }
}

}  // namespace

void telemetryBegin(const DeviceSettings& settings) {
  activeSettings = settings;
  topic = String(MQTT_TOPIC_PREFIX) + String(settings.fieldId);
#if MQTT_TLS_ENABLED
  topic += "/" + deviceId();
#endif

  Serial.printf("[WIFI] connecting to \"%s\"\n", settings.wifiSsid.c_str());
  setLedMode(LedMode::Connecting);
  wifiDiagBegin();
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(settings.wifiSsid.c_str(), settings.wifiPassword.c_str());
  lastWifiAttempt = millis();

  // UTC time for the "timestamp" field (the backend stores UTC).
  configTime(0, 0, NTP_SERVER_1, NTP_SERVER_2);

#if MQTT_TLS_ENABLED
  mqttConfigured = strlen(MQTT_BROKER_HOST) > 0 && strlen(MQTT_CA_CERT) > 0 &&
      strlen(MQTT_USERNAME) > 0 && strlen(MQTT_PASSWORD) > 0;
  if (mqttConfigured) networkClient.setCACert(MQTT_CA_CERT);
#else
  mqttConfigured = MQTT_ALLOW_INSECURE_DEVELOPMENT && strlen(MQTT_BROKER_HOST) > 0;
#endif
  if (!mqttConfigured) {
    Serial.println("[MQTT] disabled: provision broker CA and board credentials; no insecure fallback");
  }
  mqtt.setServer(MQTT_BROKER_HOST, MQTT_BROKER_PORT);
  mqtt.setBufferSize(512);  // default 256 bytes is too close to the payload size
  mqtt.setKeepAlive(30);
}

void telemetryLoop() {
  const bool wifiConnected = WiFi.status() == WL_CONNECTED;
  if (wifiConnected != wasWifiConnected) {
    wasWifiConnected = wifiConnected;
    if (wifiConnected) {
      Serial.printf("[WIFI] connected, IP %s\n", WiFi.localIP().toString().c_str());
    } else {
      // The router may just be rebooting: the saved settings are kept and
      // a new attempt starts every WIFI_RETRY_INTERVAL_MS (see below).
      Serial.println("[WIFI] connection lost, retrying...");
      setLedMode(LedMode::Connecting);
    }
  }
  if (!wifiConnected) {
    // The network may be missing at boot or come back later (e.g. a phone
    // hotspot): do not rely only on auto-reconnect, start a new attempt.
    if (millis() - lastWifiAttempt >= WIFI_RETRY_INTERVAL_MS &&
        !wifiAssociatedWithoutIp()) {
      lastWifiAttempt = millis();
      Serial.printf("[WIFI] retrying \"%s\"...\n",
                    activeSettings.wifiSsid.c_str());
      WiFi.disconnect();
      WiFi.begin(activeSettings.wifiSsid.c_str(),
                 activeSettings.wifiPassword.c_str());
    }
    return;
  }

  ensureMqttConnected();
  if (!mqtt.connected()) {
    return;
  }
  mqtt.loop();
  setLedMode(LedMode::Online);

  // The backend needs a real timestamp, so wait for the NTP sync.
  if (!clockIsSynced()) {
    return;
  }
  if (millis() - lastPublish >= TELEMETRY_INTERVAL_MS) {
    lastPublish = millis();
    publishReading();
  }
}

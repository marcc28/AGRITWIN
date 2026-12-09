#include "settings.h"

#include <Preferences.h>
#include <esp_mac.h>

#include "config.h"

namespace {

constexpr const char* kNamespace = "agritwin";
constexpr const char* kKeySsid = "ssid";
// Name of the NVS entry holding the Wi-Fi pre-shared key (PSK). It is a key
// name, not a secret. Keep "pass": boards already set up stored it there.
constexpr const char* kKeyWifiPsk = "pass";
constexpr const char* kKeyField = "field";
constexpr const char* kKeyMqttUser = "mqtt_user";
constexpr const char* kKeyMqttPassword = "mqtt_pass";

String buildSerial() {
  uint8_t mac[6] = {0};
  esp_read_mac(mac, ESP_MAC_WIFI_STA);
  char buffer[13];
  snprintf(buffer, sizeof(buffer), "%02X%02X%02X%02X%02X%02X", mac[0], mac[1],
           mac[2], mac[3], mac[4], mac[5]);
  return String(buffer);
}

}  // namespace

bool loadSettings(DeviceSettings& out) {
  Preferences prefs;
  // Read-write mode creates the namespace on the very first boot, so the
  // core does not log a "NOT_FOUND" error.
  prefs.begin(kNamespace, false);
  out.wifiSsid = prefs.getString(kKeySsid, "");
  out.wifiPassword = prefs.getString(kKeyWifiPsk, "");
  out.fieldId = prefs.getLong(kKeyField, 0);
  out.mqttUsername = prefs.getString(kKeyMqttUser, "");
  out.mqttPassword = prefs.getString(kKeyMqttPassword, "");
  prefs.end();
  return out.wifiSsid.length() > 0 && out.fieldId > 0 &&
         out.mqttUsername.length() > 0 && out.mqttPassword.length() > 0;
}

void saveSettings(const DeviceSettings& settings) {
  Preferences prefs;
  prefs.begin(kNamespace, false);
  prefs.putString(kKeySsid, settings.wifiSsid);
  prefs.putString(kKeyWifiPsk, settings.wifiPassword);
  prefs.putLong(kKeyField, settings.fieldId);
  prefs.putString(kKeyMqttUser, settings.mqttUsername);
  prefs.putString(kKeyMqttPassword, settings.mqttPassword);
  prefs.end();
}

void clearSettings() {
  Preferences prefs;
  prefs.begin(kNamespace, false);
  prefs.clear();
  prefs.end();
}

const String& deviceSerial() {
  static const String serial = buildSerial();
  return serial;
}

const String& deviceId() {
  static const String id = String(DEVICE_ID_PREFIX) + deviceSerial();
  return id;
}

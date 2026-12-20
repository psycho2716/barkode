// barKode IoT ticket counter: shows seats left on the next departure from this booth's port.
// ESP32 DevKit V1 + MAX7219 4-in-1 LED matrix. Polls Supabase every 3 seconds over Wi-Fi.
//
// Libraries (Arduino Library Manager): MD_Parola, MD_MAX72XX, ArduinoJson (v7).
// Board: "ESP32 Dev Module" from the esp32 core by Espressif (3.x).

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <MD_Parola.h>
#include <MD_MAX72xx.h>
#include <SPI.h>
#include "config.h"

#define HARDWARE_TYPE MD_MAX72XX::FC16_HW
MD_Parola display(HARDWARE_TYPE, PIN_DIN, PIN_CLK, PIN_CS, MAX_DEVICES);

const unsigned long POLL_MS = 3000;     // how often to ask for the seat count
const unsigned long ALTERNATE_MS = 4000; // switch between seats and departure time
const int MAX_FAILURES = 3;             // show a dash after this many failed polls in a row

String seatsText = "...";
String timeText = "";
bool showTime = false;
int failures = 0;
unsigned long lastPoll = 0;
unsigned long lastSwitch = 0;

void show(const String &text) {
  static String current;
  if (text == current) return;
  current = text;
  display.displayClear();
  display.displayText(current.c_str(), PA_CENTER, 0, 0, PA_PRINT, PA_NO_EFFECT);
  display.displayAnimate();
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  show("WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) delay(250);
}

// Reads the first upcoming departure for this port from the public counter_board view.
// Returns true on success. "--" means no upcoming trips.
bool poll() {
  if (WiFi.status() != WL_CONNECTED) return false;
  WiFiClientSecure client;
  // The view is public and read-only, so the worst a spoofed server could do is show a wrong number.
  // For stricter checking, load a root CA with client.setCACert(...) instead.
  client.setInsecure();
  HTTPClient http;
  String url = String(SUPABASE_URL) +
               "/rest/v1/counter_board?select=seats_left,departs_local&origin_port_id=eq." + ORIGIN_PORT_ID +
               "&company_id=eq." + COMPANY_ID +
               "&order=departs_at.asc&limit=1";
  if (!http.begin(client, url)) return false;
  http.addHeader("apikey", SUPABASE_PUBLISHABLE_KEY);
  http.setTimeout(2500);
  int code = http.GET();
  if (code != 200) {
    http.end();
    return false;
  }
  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, http.getStream());
  http.end();
  if (err) return false;
  if (doc.size() == 0) {
    seatsText = "--";
    timeText = "";
    return true;
  }
  int seats = doc[0]["seats_left"] | 0;
  seatsText = seats > 0 ? String(seats) : "FULL";
  timeText = String((const char *)(doc[0]["departs_local"] | ""));
  return true;
}

void setup() {
  display.begin();
  display.setIntensity(6);  // 0-15; raise it if the booth is bright
  display.displayClear();
  connectWifi();
}

void loop() {
  unsigned long now = millis();
  if (now - lastPoll >= POLL_MS) {
    lastPoll = now;
    connectWifi();
    if (poll()) failures = 0;
    else failures++;
  }
  if (now - lastSwitch >= ALTERNATE_MS) {
    lastSwitch = now;
    showTime = !showTime && timeText.length() > 0;
  }
  if (failures >= MAX_FAILURES || WiFi.status() != WL_CONNECTED) show("-");
  else show(showTime ? timeText : seatsText);
  display.displayAnimate();
}

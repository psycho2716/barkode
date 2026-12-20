// Copy this file to config.h (git-ignored) and fill it in. Nothing here is secret except your Wi-Fi password:
// the Supabase publishable key only lets the counter read the public seats-left view.
#pragma once

#define WIFI_SSID "your-booth-wifi"
#define WIFI_PASSWORD "your-wifi-password"

#define SUPABASE_URL "https://lydwdeksznektmfqhvbs.supabase.co"
#define SUPABASE_PUBLISHABLE_KEY "sb_publishable_jLYelZ3l3cDrjt7rVaokeg_bL-fCTUL"

// The port this booth sells from. Get the id from the dashboard (Routes & fares) or:
// https://lydwdeksznektmfqhvbs.supabase.co/rest/v1/ports?select=id,name  (with the apikey header)
#define ORIGIN_PORT_ID "59e5c8b6-4e1d-4863-ab6d-6acf239e656f"  // Batangas Port (sample data)

// Your ferry company, since several companies can sail from the same port. The id is on the dashboard's
// Company page URL or: /rest/v1/companies?select=id,name  (with the apikey header)
#define COMPANY_ID "5a3b1e00-0000-4000-8000-000000000001"  // Sample Ferry Lines (sample data)

// MAX7219 wiring (VSPI pins on an ESP32 DevKit V1). VCC -> VIN (5 V), GND -> GND.
#define PIN_DIN 23
#define PIN_CLK 18
#define PIN_CS 5
#define MAX_DEVICES 4  // one 4-in-1 module = 32x8; use 8 for two chained modules

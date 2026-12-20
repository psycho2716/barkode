# barKode IoT ticket counter (ESP32 + MAX7219)

A seats-left display for the ticketing booth, so walk-in passengers see how many tickets are left on the
next departure. It reads the public `counter_board` view in Supabase every 3 seconds; it needs no account and
can't see any personal data.

## Parts

| Part | Qty |
| --- | --- |
| ESP32 DevKit V1 (ESP32-WROOM-32, 30-pin) | 1 |
| MAX7219 4-in-1 LED dot-matrix module (32×8) | 1 (2 to show seats and time side by side) |
| 5 V 2 A USB adapter + USB cable for the ESP32 | 1 |
| Female-to-female jumper wires | 5 |
| Half-size breadboard (for prototyping) | 1 |
| Project box with a clear or cut-out front | 1 |

## Wiring

| MAX7219 | ESP32 |
| --- | --- |
| VCC | VIN (5 V) |
| GND | GND |
| DIN | GPIO 23 |
| CS | GPIO 5 |
| CLK | GPIO 18 |

The display normally reads the ESP32's 3.3 V signals without a level shifter; add one only if it flickers.

## Flashing

1. Install the Arduino IDE (2.x), then **Boards Manager → esp32 by Espressif** (3.x) and **Library Manager →
   MD_Parola, MD_MAX72XX, ArduinoJson (7.x)**.
2. Copy `barkode-counter/config.example.h` to `barkode-counter/config.h` and set the booth Wi-Fi, and the
   `ORIGIN_PORT_ID` of the port this booth sells from and your `COMPANY_ID` (shown on the dashboard's Company page). `config.h` is git-ignored; never commit Wi-Fi passwords.
3. Open `barkode-counter/barkode-counter.ino`, choose **ESP32 Dev Module** and the USB port, and upload.

## What it shows

- The number of seats left (all classes) on the next departure from the port, alternating with its departure
  time (Philippine time), e.g. `212` then `14:00`.
- `FULL` when no seats are left, `--` when there are no upcoming trips, `-` when Wi-Fi or the server is
  unreachable (after 3 failed polls), `WiFi` while connecting.
- A trip leaves the board 10 minutes after its departure time, or when staff mark it departed or cancelled.

Check the endpoint from any computer:

```bash
curl "https://lydwdeksznektmfqhvbs.supabase.co/rest/v1/counter_board?select=seats_left,departs_local&origin_port_id=eq.<port id>&order=departs_at.asc&limit=1" \
  -H "apikey: sb_publishable_jLYelZ3l3cDrjt7rVaokeg_bL-fCTUL"
```

## Enclosure and mounting

Mount the module behind the clear front of the project box at eye level beside the booth window, with the
ESP32 on standoffs behind it and the USB cable through a grommet. Keep the box out of direct sun (the LEDs wash
out and the board heats up), and set `display.setIntensity()` between 4 and 10 to suit the light.

# What barKode can do

barKode is ferry ticketing and boarding by QR code. It has four parts: an Android app for passengers, a web dashboard for ferry companies (on a desktop or a phone), the database that enforces the rules, and an LED seat counter for the booth.

Payment is always taken in person at the booth. barKode does not process online payments.

## Who can do what

| Role | Where | Can |
| --- | --- | --- |
| Passenger | Android app | Book, pay at the booth, board, manage their own travelers and reservations |
| Booth staff | Web dashboard | Booth and trip manifests |
| Company admin | Web dashboard | Everything staff can, plus all management pages |

Every company's vessels, routes, trips, tickets and staff are separate. A passenger can book with any company.

## Passenger app (Android)

**Account**
- Sign up with name, mobile number, email and password; confirm by email.
- Sign in, and reset a forgotten password by email.
- Edit name and mobile number. Sign out.
- The Profile tab shows which app update is running.

**Finding a sailing**
- Location: detect it with the phone, or pick a province and city or municipality. It works without Google Play services.
- Only sailings handled by a company branch in that city or municipality are listed.
- Filter by origin and destination, or swap them. Trips are grouped by day for the coming week.
- Seats left, fares, schedules update live. Fares and vehicle rates show once both ports are picked.

**Travelers**
- Save yourself and the people you book for: name, birth date, address, mobile number and fare type (Regular, Student, Senior citizen, PWD).
- Add or replace a photo of an ID for a discount. Staff look at the physical ID at the booth; nothing is verified automatically.
- Edit a traveler (unpaid reservations and their QR codes follow), or remove one other than yourself.

**Booking**
- 1 to 10 passengers per reservation, each with their own class.
- Add vehicles or cargo, with plate number and driver where needed. Each rate sets how many passengers ride free with it, the driver first (none for a bicycle).
- The price is quoted by the server before reserving. Discounts apply at booking; senior discounts require the age.
- Reservations close 30 minutes before departure.

**My trips**
- Upcoming and past trips, with the next step (pay, boarding opens, boarding now) and time left.
- One signed QR code per reservation: shown to pay, then again to board.
- Cancel an unpaid reservation. Unpaid ones expire 30 minutes before departure.
- Book a past trip again with the same travelers.
- A notice when the company cancels a trip.
- "Delayed, was …" when a sailing is delayed (needs the next app update; the new time itself shows already).

## Web dashboard

Works on a desktop, tablet or phone. On a phone the menu is the button at the top right.

**Sign-in and registration**
- A ferry company registers itself: company details, location (its first branch) and admin account.
- Sign in, forgot password, reset password, and show or hide any password field.

### Booth (staff and admins)
- Scan a passenger's QR with a USB scanner or the device camera, or type the code.
- First scan: check details and IDs, take payment, issue tickets. Second scan at the gangway: board.
- Charge the regular fare to a passenger whose ID isn't valid (and undo it) before payment.
- Edit a scanned reservation before payment or boarding.
- Sell walk-in tickets for trips in the next 36 hours, including vehicles and cargo.
- Customer screen for a second monitor: "Open customer screen" on the Walk-in tab, drag the window over, press Full screen. It shows only the passengers' name, address, age and mobile number, the trip and the total. The passenger or the staff can type, and each sees the other's typing. Trip, class, fare type, vehicles and payment stay with staff.
- Refuses edited, cancelled, expired, already used and other companies' codes.

### Trip manifests (staff and admins)
- **Refunds to give:** paid bookings on cancelled sailings, with names, mobile, code and amount; mark each once the money is handed back (barKode records it, it doesn't send money). Payment is refused on a cancelled sailing.
- **At the pier now:** delay a sailing (new date and time), mark it departed (with an undo) or arrived. Paid passengers who haven't boarded become no-shows when it leaves. If nobody presses, the system closes it three hours after its time.
- Trips by date, with reserved, issued, boarded and seat counts.
- Per trip: every passenger and vehicle, with cancelled ones on request, and a printable version.

### Management (admins)

| Page | What you can do |
| --- | --- |
| Analytics | Last 30 days: passengers, revenue, load factor, share booked in the app, daily revenue, passengers per route, discount mix, trips with passengers |
| Schedules | Keep a weekly timetable (route, vessel, time, days of the week): sailings are created about two months ahead. Change or remove a departure (sailings with passengers stay as booked). Browse a week day by day; add a one-time sailing; cancel a day (unpaid reservations are cancelled, paid ones listed for refund) or restore it; open a manifest; delete an unused one-time sailing |
| Routes & fares | Add ports and routes; set fares per class; add and edit vehicle and cargo rates; activate or deactivate a route; delete a route or rate that was never used |
| Vessels & classes | Add vessels and accommodation classes; set seats per class; take a vessel out of service; delete unused vessels and classes |
| Discounts | Rename each fare type and set its percent |
| Accounts | List and filter staff and passengers; create staff accounts with a temporary password; change staff roles; remove someone from staff; suspend or reinstate passengers |
| Branches | Add, edit, close or delete branches and tick the routes each handles |
| Company | Edit name, registration number, contacts and address; copy the company ID for the seat counter |

Creating staff accounts needs `SUPABASE_SECRET_KEY` set on the server.

### Deleting

Deleting asks for confirmation, and is refused whenever there is history to protect.

| Item | Deletes when | Otherwise |
| --- | --- | --- |
| Trip | It has no reservations or tickets | Cancel it |
| Route | It has no trips. Its fares and rates go with it | Deactivate it |
| Vehicle or cargo rate | No reservation uses it | Untick "Offered" |
| Vessel | It has no trips. Its seat setup goes with it | Take it out of service |
| Accommodation class | It has no seats, fares or sailed trips | It stays on record |
| Branch | Any time. Routes no other open branch handles are hidden from passengers | Close it |
| Staff member | "Remove from staff" ends dashboard access; the sign-in and their ticket history stay. The same email can't be added back from the dashboard | |

Not deletable: **ports** (shared by all companies), the four **discount types** (built in) and **passenger accounts** (they belong to the passenger, who can use several companies; suspend instead).

### Customer screen: good to know
- Keep one Booth tab open: every Booth tab in the browser shares the screen.
- A USB scanner types like a keyboard, so click the Booth window before scanning.
- It's a second window of the staff member's browser, so it works only on the booth computer, not on another device.
- Both keyboards and mice plugged into that computer control the same pointer and cursor: typing goes to whichever window was clicked last.
- In full screen, Chrome and Edge keep browser shortcuts from leaving the form. Operating-system keys such as Ctrl+Alt+Del still work, so keep the computer within sight.

## Automatic rules

- Seats are counted by the database, and a trip can't be oversold.
- Every five minutes: boarding opens an hour before departure, unpaid reservations expire 30 minutes before it, no-shows are marked at departure and trips complete on arrival.
- QR codes are signed inside the database with a key nobody handles.
- Each company sees only its own data, enforced by Row Level Security.

## Seat counter

An ESP32 with an LED matrix at the booth shows the seats left on the next departure from its port, refreshed every few seconds. It reads public data only. See [`firmware/README.md`](../firmware/README.md).

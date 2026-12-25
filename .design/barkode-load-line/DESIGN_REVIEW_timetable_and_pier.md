# Review: weekly timetable and "At the pier now"

Date: 2026-12-25. A short pass over Schedules and Manifests against `DESIGN.md` and the Web Interface
Guidelines, with screenshots at 1280, 768 and 375 on local test data. Not a line-by-line audit.

## Fixed

- The dated manifest table ran past a tablet screen; it now becomes cards below 1280.
- An overdue sailing had no Departed button; the delayed note could stretch the departure column.

## Checked

Inputs are labelled, refusals use `role="alert"`, the two-step confirm announces itself, repeated buttons sit in a
group named after their sailing, notes use the warning colour with words (not colour alone).

## Could improve

- A successful action has no message of its own; the row changing is the only feedback.
- A full day of sailings makes "At the pier now" long on a phone.

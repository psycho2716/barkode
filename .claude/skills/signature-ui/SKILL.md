---
name: signature-ui
description: Design or redesign an app or site so it looks made for this product and nothing else - built around the users' two real questions and one signature element from the subject's own world, with measured accessibility and plain words. Use when asked to design, redesign, rebrand, or "make it look creative / not like AI slop", for web or mobile.
---

# Signature UI

A method for interfaces that could belong to only one product. It came from AniRomblon, a farm-to-market app:
*ani* means harvest; buyers ask "when is it picked?" and "is the price fair?", so every listing leads with a
tear-off calendar leaf (the date) and a price meter (farmer vs market price, with one plain sentence).
Copy the method, never that look.

Work through the steps in order. Show the result of steps 1-3, then two real screens, and get the person's OK
before restyling everything else.

## 1. Who, where, and the two questions
- Who uses it, on what phone or screen, where (sunlight, a queue, weak signal), with what digital literacy.
- Each screen has one job. Name it.
- Write the **two questions** users most need answered, in their own words. The design answers these first.

## 2. The idea and the signature
- One idea from the subject's world: its name, objects, materials, instruments, signs, paperwork.
- One or two **signature elements** that answer the two questions, shaped like something from that world
  (not a generic card, badge or progress bar). Each ends in one plain sentence that says the answer
  ("P15 cheaper than the market", "42 seats left. Book until 1:30 PM").
- Sketch at least two candidates and pick one; say why. Ask: could this element appear in an unrelated
  app unchanged? If yes, it is not a signature.
- **One bold element. Everything around it stays quiet.**

## 3. System
- **Colour follows the purpose.** Take 4-6 colours from the world of what the product does, name each after its
  source and give it one job; status colours should already mean that thing to the user (a ferry app: sea =
  act, starboard green = room, lifebuoy orange = hurry, port-light red = full). Never pick a palette for
  looks alone. Respect the brand's existing colour, logo and the person's stated likes and dislikes.
- **Measure contrast** for every text/background pair and record the ratios (4.5:1 text, 3:1 large text and controls).
- One or two typefaces chosen for the reader (legibility first). Body about 17 px, never below 15 px.
  Numbers that matter (times, prices, dates) heavy, large, tabular.
- Layout: one left-aligned column on phones; rows separated by lines for lists, boxed cards only for things
  you act on; touch targets at least 48-52 px; one full-width primary button per screen.
- Words: plain verbs, sentence case. A button says what happens ("Reserve 2 seats") and the confirmation
  reuses the verb ("Reserved"). Errors say what to do next.
- **States that must always be visible**: list them (offline, waiting, refused, empty, full, closing soon,
  unverified) and design each as a plain-language band, not a toast that disappears.
- Write "Rules" for what the product never does (e.g. no carousels, no decorative motion).

## 4. Record it
Keep a `DESIGN.md`: who it is for, idea, tokens with use and contrast, type, layout with an ASCII wireframe,
words, states, rules. Update it with the code.

## 5. Build and check
- Build with real content and data, not lorem. Restyle shared tokens and components first, then two key screens.
- Screenshot at 360 and 390 px (and desktop for web), with large text, long names, and every state above.
  Look at the screenshots; fix what you see before showing them.
- Don't change logic, permissions or native dependencies as part of a restyle. Say what a change to them would cost.
- Run an accessibility and design review before calling it done. Say plainly what was not tested on a device.

## Avoid
Templated defaults: cream + serif + terracotta; near-black + acid accent; identical rounded shadowed cards;
all-caps eyebrow labels; 01/02/03 where nothing is a sequence; decorative gradients; emoji standing in for
a real icon system (unless picturing the thing genuinely helps low-literacy users).

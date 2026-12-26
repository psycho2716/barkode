---
name: figma-handoff
description: Build a full developer handoff in Figma from a real codebase - tokens as variables with code names, text styles, components with states, every screen captured from the running product, and written specs. Use when asked for a developer handoff, design handoff, "put the UI in Figma", a Figma design system from code, or specs for developers, on any web or mobile project.
---

# Figma developer handoff from code

The code is the source of truth. The file records what is built, so a developer can rebuild or extend it
without guessing. Never invent values, screens or states; read them from the project.

## Before starting
- Load the Figma skills first: `figma-use` (every write), `figma-create-new-file`, `figma-generate-library`.
- `whoami`: if there is more than one plan, ask which. Without a project id the file is created as a draft.
- Check limits early: a Starter plan allows **3 pages** per file, so plan for:
  `1 · Foundations & specs`, `2 · Components`, `3 · Screens` (use sections inside pages).
- Check that the upload host (`mcp.figma.com`) is reachable. In a cloud session it may need to be added to
  the environment's allowed hosts; ask through the environment's approval card, and build everything that
  needs no upload while waiting.
- Check the brand fonts exist in Figma (`listAvailableFontsAsync`).

## 1. Collect from the repository
Token files (CSS variables, theme objects, Tailwind config), font setup, component files, route/screen files,
logo source, feature docs, and any design doc (trust code over stale docs). Note measured contrast pairs.

## 2. Foundations
- Variables: one colour collection with semantic names (`surface/canvas`, `text/ink`, `brand/default`,
  `status/warn`), each with **scopes**, **code syntax** for every platform (`var(--x)`, `colors.x`) and a
  one-line use. A size collection for spacing and radius.
- Text styles from the real type scale; effect styles for real shadows.

## 3. Components
Each reusable piece with every state the code has (default, hover, focus, disabled, error, empty, selected),
fills bound to variables, and a description naming its source file. Add the project's signature elements
(its own gauge, header, card), not only buttons and inputs.

## 4. Screens
- Run the product locally with **test data only** (never real people's data) and capture every screen at
  its real sizes: desktop, phone, and device or emulator shots for native apps. Include the states that
  matter (empty, error, cancelled, success).
- Make one labelled frame per screen at the image's size, then `upload_assets` with `nodeIds` and POST each
  file. Upload URLs expire in 10 minutes and work once.

## 5. Specs
Per screen: name, route and file, content and behaviour, states to build. Then project rules: breakpoints,
data formats and limits, accessibility, motion, forms, wording, icons, fonts, assets, and a component-to-file map.

## Gotchas
- `resize()` freezes an auto-layout axis: set `layoutSizingVertical = "HUG"` afterwards.
- `createAutoLayout()` frames have a white fill: clear `fills` on coloured cards.
- A component text property overrides per-variant text; only add one when all variants share the label.
- Screenshot each page after building and fix clipped, overlapping or empty content before reporting.

## Report
Give the file link, what is in it, and what is not (for example: screens are flat captures rather than
editable layers, states that weren't captured, anything that needs a paid plan).

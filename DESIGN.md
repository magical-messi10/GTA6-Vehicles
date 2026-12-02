---
name: VICE INDEX (GTA6 车辆速查)
description: Dual-world Vice City editorial design system uniting a midnight exhibition portal and a warm-paper automotive archive under one streamlined Vice Rose tonal scale.
colors:
  night-canvas: "#0c0d1b"
  night-elevated: "#111222"
  night-surface: "#18182d"
  paper-canvas: "#faf7f1"
  paper-cream: "#fff1dc"
  surface-inset: "#eee8e3"
  surface-chip: "#f3eaf0"
  surface-wash: "#e9dfe6"
  ink-primary: "#191923"
  ink-muted: "#524f61"
  ink-disabled: "#706b7c"
  mist-ink: "#c4c2e6"
  line-hairline: "#e2dad6"
  line-structural: "#d9d2d1"
  line-control: "#8c858d"
  vice-rose-ink: "#8e4776"
  vice-rose: "#b45b94"
  vice-rose-bright: "#cb7fb0"
  marque-dusk: "#4c5fca"
  marque-orchid: "#813dbb"
  marque-flamingo: "#cc46a0"
  marque-coral: "#f76685"
  marque-tangerine: "#ff885f"
  marque-amber: "#ffa948"
  gain-ink: "#1d6f42"
  gain-wash: "#dcefe3"
  loss-ink: "#a13654"
  loss-wash: "#f6e0e6"
typography:
  display:
    fontFamily: "\"Barlow Condensed\", \"Noto Sans SC\", system-ui, sans-serif"
    fontSize: "clamp(36px, 9vw, 57px)"
    fontWeight: 800
    lineHeight: 0.96
    letterSpacing: "0.015em"
  headline:
    fontFamily: "\"Barlow Condensed\", \"Noto Sans SC\", system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "0.02em"
  title:
    fontFamily: "Outfit, \"Noto Sans SC\", system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Outfit, \"Noto Sans SC\", system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Outfit, \"Noto Sans SC\", system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.02em"
rounded:
  none: "0px"
  portal-badge: "2px"
  portal-card: "5px"
  portal-chip: "6px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
  3xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.night-surface}"
    textColor: "{colors.paper-cream}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "10px 18px"
    height: "44px"
  portal-cta-skewed:
    backgroundColor: "transparent"
    textColor: "{colors.paper-cream}"
    accentColor: "{colors.vice-rose-bright}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 10px"
    height: "44px"
  portal-hero-prompt:
    backgroundColor: "transparent"
    textColor: "{colors.paper-cream}"
    accentColor: "{colors.vice-rose-bright}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    height: "44px"
  button-inline:
    backgroundColor: "transparent"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 10px"
    height: "38px"
  button-inline-active:
    backgroundColor: "{colors.surface-wash}"
    textColor: "{colors.vice-rose-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 10px"
    height: "38px"
  button-danger:
    backgroundColor: "{colors.loss-wash}"
    textColor: "{colors.loss-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "40px"
  control-outlined:
    backgroundColor: "transparent"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "40px"
  chip-stamped:
    backgroundColor: "{colors.surface-chip}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "4px 10px"
    height: "30px"
  list-row-open:
    backgroundColor: "transparent"
    textColor: "{colors.ink-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "10px 8px"
  input-search:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 12px"
    height: "43px"
  card-vehicle:
    backgroundColor: "transparent"
    textColor: "{colors.ink-primary}"
    typography: "{typography.title}"
    rounded: "{rounded.none}"
    padding: "7px 0 10px"
  panel-telemetry-inset:
    backgroundColor: "{colors.surface-inset}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "11px 12px 0"
---

# Design System: VICE INDEX (GTA6 车辆速查)

## Overview

**Creative North Star: "The Vice City Automotive Dossier"**

**VICE INDEX** unites two complementary visual worlds under one cohesive editorial grammar and **one streamlined single-hue brand accent family**: a **Midnight Exhibition Portal** (`#0c0d1b` / `#111222` / `#18182d`) for high-impact discovery (clean cover photography, the unified `VICE / INDEX` hero lockup, marque poster walls, prototype split-comparators, mod-shop directories) and a **Warm-Paper Automotive Archive** (`#faf7f1`) for high-frequency utility (vehicle search, multi-axis filtering, telemetry inspection, and baseline-anchored comparison).

Every redundant gray, warm charcoal, off-white, and stray pink/orange UI accent has been consolidated down to a lean, disciplined palette: **Midnight (`#0c0d1b` / `#111222` / `#18182d`)**, **Warm Paper & Cream (`#faf7f1` / `#fff1dc` / `#eee8e3`)**, **3 Ink & 3 Line neutrals**, and a **3-step Vice Rose (`322°`) tonal ramp (`#8e4776` / `#b45b94` / `#cb7fb0`)**—leaving the 6-color Marque Spectrum strictly quarantined inside brand-poster cards and semantic gain/loss strictly reserved for numeric deltas and destructive confirmation.

**Key Characteristics:**
- **Unified Rose & Cream Signature**: Both Portal and Archive share **Paper Cream** (`#fff1dc`), **Ink Primary** (`#191923`), unified midnight headers (`#111222` / `#0c0d1b`), `#18182d` solid dark anchors, and the **3-step Vice Rose tonal ramp** (`#8e4776` → `#b45b94` → `#cb7fb0`).
- **Strict Separation of UI Accent vs. Exhibition Palette**: `#4c5fca`, `#813dbb`, `#cc46a0`, `#f76685`, `#ff885f`, and `#ffa948` exist exclusively for Game Marque poster tiles—never for buttons, active tab underlines, CTA shadows, link hovers, or navigation chrome.
- **Zero Stray Data Rainbows**: Table tracker tiers (`无` / `普通` / `高级` / `军用`) map smoothly onto the unified neutral, rose, and danger hierarchy rather than introducing off-brand blue/brown/iOS `rgba` badges.
- **Crisp Geometric Craft**: Zero multi-stop rainbow gradient lines, zero neon glow halos, and a shared architectural **`VI` monogram** linking navbar badges directly into the `VICE / INDEX` hero lockup.
- **Compositor-First Motion**: Hardware-composited transforms, opacity, and clip-paths govern all transitions and cross-view morphs, with full reduced-motion visibility.

## Colors

The color system separates **The 3-Step Vice Rose Tonal Ramp**, **Consolidated Dual-World Neutrals**, **Quarantined Exhibition Swatches**, and **Minimal Gain/Loss Semantics**.

### 1. Primary Brand Accent: The 3-Step Vice Rose Ramp (`322°` Single-Hue Family)
Every interactive highlight, hard offset shadow, active underline, focus ring, and hero rose mark scales along one continuous Vice Rose ramp:
- **Vice Rose Ink** (`#8e4776` · Step 700): Text-grade rose strictly for readable copy on warm paper—highlighted headings, active toggle text, table column headings, real-world reference ranges, sell values, and `高级` tracker tags (`5.93:1` on `#faf7f1`, `4.88:1` on `#e9dfe6`).
- **Vice Rose** (`#b45b94` · Step 500): **Universal structural anchor** across both worlds—Workbench search trigger shadow (`4px 4px #b45b94`), topbar skewed plate shadow (`3px 3px #b45b94`), active card outlines, drawer/modal `2px` top borders, **Portal skewed CTA shadows** (`3px 3px #b45b94` / `4px 4px #b45b94`, `3.88:1` against `#fff1dc` & `4.47:1` against `#0c0d1b`), and mod-shop accents (`4.04:1` UI contrast on paper).
- **Vice Rose Bright** (`#cb7fb0` · Step 300): **Dark-surface luminous rose** calibrated for crisp readability on `#0c0d1b` (`6.61:1`), `#111222` (`6.35:1`), and `#18182d` (`5.96:1`)—used for the top `VICE` tier of the Hero lockup, Portal `2px` active tab underlines (`.home-nav-link`, `.va-tab`, `.sub-utab`), postcard active title rules, mod-shop hover bars & regional domain tags, dark HUD accents (replacing `#dca9c9`), and Portal CTA hover shadow lift.
- **Rose Surface Washes** (2 clean tiers, replacing `#f4edf2` drift):
  - **Surface Chip** (`#f3eaf0`): Soft hover tint on light paper and stamped filter/history chips.
  - **Surface Wash** (`#e9dfe6`): Active toggle, filter tile, `高级` tracker tier, and selected row fill.
  - **Paper Ambient Glow**: Single unified subtle radial tint (`color-mix(in srgb, var(--vice-rose) 11%, transparent)`) across light pages and `#searchOverlay`—eliminating `#f2e0e3`, `#f4dce8`, and `rgba(247, 102, 133, 0.12)` drift.

### 2. Consolidated Neutral Surfaces, Ink & Lines
- **Midnight World (3 Steps)**:
  - **Night Canvas** (`#0c0d1b`): Deepest portal background, hero stage, and footer backdrop.
  - **Night Elevated** (`#111222`): **Unified Portal Topbar surface** (`.home-nav`, `.va-topbar`) and portal chapter bands.
  - **Night Surface** (`#18182d`): Elevated dark cards, Workbench primary solid commit buttons (`完成 · 开始对比`, `应用`), and telemetry meter fills over `#eee8e3` (`15.63:1` cream text contrast; retiring `#3b3943`).
- **Light World (3 Surfaces + Input White)**:
  - **Paper Canvas** (`#faf7f1`): All Archive views, drawers, modals, and Prototype Ledger rows.
  - **Paper Cream** (`#fff1dc`, `--cream`): Universal warm ivory-cream for dark-ground headlines, hero `INDEX` tier, all `VI` monograms, and all skewed solid CTA plates (retiring `#fffaf4` / `#fffdf9`).
  - **Surface Inset** (`#eee8e3`): Single universal recessed warm-sand neutral used for `#detailDrawer .spec-performance`, neutral comparison deltas, `普通` tracker tags, and media placeholders (retiring `#ebe6e4` & `#e9e5e5`).
  - **Pure White** (`#ffffff`): Reserved strictly for crisp elevated search inputs (`#vaHeroSearch`, search overlay input) and bright skewed CTA hover plates.
- **Ink & Line Hierarchy (3 + 3 + Night Mist)**:
  - **Light-Paper Ink**: **Ink Primary** (`#191923`, `16.30:1`), **Ink Muted** (`#524f61`, `7.41:1` — also covering `Ink Subtle` roles), and **Ink Disabled** (`#706b7c`, `4.81:1`).
  - **Dark-Ground Secondary Ink**: **Mist Ink** (`#c4c2e6`) for secondary captions on midnight bands.
  - **Light Lines**: **Hairline** (`#e2dad6`), **Structural** (`#d9d2d1` — also covering scrollbar thumbs & progress tracks), and **Control** (`#8c858d`, `3.35:1` — standalone `<select>` and isolated empty-state buttons).
  - **Dark Lines**: **Hairline Dark** (`rgba(255, 241, 220, 0.14)`), **Structural Dark** (`rgba(255, 241, 220, 0.22)`).

### 3. Quarantined Exhibition Spectrum (Marque Posters Only)
- **Vice Marque Spectrum (6 Hues)**: `#4c5fca` Dusk, `#813dbb` Orchid, `#cc46a0` Flamingo, `#f76685` Coral, `#ff885f` Tangerine, `#ffa948` Amber. Used **exclusively** for Game Marque poster tiles (`#section-marques`, `#view-brands`). Never borrowed for UI buttons, topbar underlines, search shadows, hover outlines, or link accents.
  - *Cool Tiles* (`#4c5fca`, `#813dbb`, `#cc46a0`): Pair with `#fff1dc` (`--cream`) ink and `--art-dark` artwork.
  - *Warm Tiles* (`#f76685`, `#ff885f`, `#ffa948`): Pair strictly with `#191923` (`--ink`) (`5.97:1`, `7.42:1`, `9.15:1`).

### 4. Minimal Business Semantics & Unified Tracker Tiers
- **Telemetry Gain / Loss (4 Tokens)**: `#1d6f42` / `#dcefe3` (`+` delta) and `#a13654` / `#f6e0e6` (`-` delta & armed destructive actions).
- **Tracker Tier Hierarchy (Zero Extra Hues — Reuses Neutral/Rose/Loss Tokens)**:
  - `无`: `background: transparent`, `border: 1px solid #d9d2d1`, `color: #524f61`
  - `普通`: `background: #eee8e3`, `color: #191923`
  - `高级`: `background: #e9dfe6`, `color: #8e4776`
  - `军用`: `background: #f6e0e6`, `color: #a13654`

### Named Rules
**The Single-Hue Brand Accent & Tonal Polarity Rule.** Every UI accent outside marque swatches and gain/loss deltas uses ONLY the **3-step Vice Rose tonal ramp (`#8e4776` / `#b45b94` / `#cb7fb0`)**: `#8e4776` for readable paper text, paper-mode active nav bars (`is-paper-nav` / `.view-paper .va-topbar`), and borderless `VS` compare superscript; `#b45b94` for paper borders and lightweight popovers (`#vaHeroSearch` optional `2px` accent, `.glossary-popover`, `.toolbar-controls`); and `#cb7fb0` for dark-ground `VICE` hero lettering, Hero `F` key & topbar `F · 速查 →` highlights, `2px` active dark-tab underlines, and hover lifts. Zero `--sunset-*` rainbow borders, zero coral/flamingo/amber UI chrome leakage, and zero stray blue/brown/iOS `rgba` tracker badges.

**The Dual-World Topbar & Surface Consolidation Rule.** **All light-paper chrome headers** (`#appTopbar`, `.view-paper .va-topbar` on `#view-prototypes`, and `#homeNav.is-paper-nav` when scrolled over `#section-marques`) share the **high-density warm-paper frosted bar (`rgba(250, 247, 241, 0.96)` + `blur(8px)`) with a `14–16px` feathered bottom fade-out (`mask-image`)**, `#191923` `--nav-ink` text/`VI`/icons (preventing cream-on-paper invisible cancel/focus states), `#8e4776` active indicator/superscript `VS ⁴`, and zero `-11deg` skewed cream bricks or E01 flight boxes. Dark portal sections (`.home-nav`, `.view-night .va-topbar`) use translucent midnight glass (`rgba(17, 18, 34, 0.90)` + `blur(10px)` scrolled, borderless subtle dark wash over hero) with `#fff1dc` `VI` emblem. `#18182d` serves Workbench primary solid buttons and meter bars (retiring `#3b3943`); `#f3eaf0` serves both paper hover and stamped chips (retiring `#f4edf2`); `#eee8e3` serves telemetry trays, neutral deltas, `普通` tracker tags, and photo placeholders (retiring `#ebe6e4` & `#e9e5e5`); `#faf7f1` & `#fff1dc` cover all light/cream roles (retiring `#fffaf4` & `#fffdf9`); and `#524f61` + `#d9d2d1` absorb `#5c586b`, `#bdb4b7`, and `#706a78`.

**The Exhibition Swatch Polarity & Artwork Separation Rule.** `#f76685`, `#ff885f`, and `#ffa948` marque tiles strictly render `#191923` text; `#4c5fca`, `#813dbb`, `#cc46a0` render `#fff1dc` text; and whenever an emblem's dominant hue clashes with its card fill (e.g., red `Maibatsu` on coral, blue `Dinka` on indigo), switch to high-contrast dark/cream artwork (`>= 3:1`).

## Typography

**Display Font:** `Barlow Condensed` (weights 600, 700, 800; self-hosted WOFF2) with `Noto Sans SC` fallback.
**Body Font:** `Outfit` (weights 400–700 variable WOFF2) paired with `Noto Sans SC` (`PingFang SC`, `Microsoft YaHei`, `system-ui`).

**Brand Identity Lockup (`VICE / INDEX`)**:
- The official site brand is **`VICE INDEX`**.
- The Portal Hero displays an architectural two-tier monogram integrating the site's sharp monolithic `VI` geometry (`M3 3 H19.7 L24.4 13.4 L29.2 3 H61 V45 H45 V4.7 L24.4 45 Z`) seamlessly on the left:
  - **Upper Tier (`VICE`, `#cb7fb0` Vice Rose Bright)**: Enlarged `V` + upper ~66% of the `I` stem paired with angular squared-off condensed **`CE`** aligned along the top `y=3` horizon.
  - **Lower Tier (`INDEX`, `#fff1dc` Paper Cream)**: Lower ~34% of the shared `I` stem paired with **`NDEX`** sitting cleanly on the `y=45` baseline (`V` apex flush with baseline), proportional without horizontal stretching, and **strictly flush-right aligned between `E` and `X`**.
- Secondary domain copy stays isolated to the Lookup Workbench (`#vaIntro` displays the Chinese editorial kicker `雷奥奈达公路志` at `12px`, `0.14em` tracking, `#524f61` directly above `<h1>VICE INDEX.</h1>`; `.finale-sub` reads `VI · VICE INDEX`). Do **not** add `雷奥奈达公路志` or extra Chinese copy onto the Portal cover or `<title>` (`GTA 6 车辆速查`).

### Hierarchy
- **Display** (`800`, `clamp(36px, 9vw, 57px)`, `line-height: 0.96`, `letter-spacing: 0.015em`): Workbench hero heading (`VICE INDEX.`) and subpage display titles.
- **Headline** (`700–800`, `24px`, `line-height: 1.05`, `letter-spacing: 0.02em`): Brand group headers, section headings, modal titles.
- **Title** (`700`, `16px` desktop / `13px` mobile dense grid, `line-height: 1.25`, `letter-spacing: -0.015em`): Vehicle card titles, mod-shop headings, search results.
- **Body** (`400–500`, `14px` desktop / `16px` focused mobile inputs, `line-height: 1.5`): Prototype cross-references, notes, mod-shop copy, glossary.
- **Label** (`600–750`, `11.5px–13.5px`, `letter-spacing: 0.02em–0.16em`): Uppercase kickers (`>= 11px`, never `10px`), filter tabs, toolbar actions, table axes.

### Named Rules
**The Shared Monogram & Flush-Right Lockup Rule.** The Hero `VICE / INDEX` mark enlarges the exact angular `VI` geometry from the topbar so the entire site shares one unmistakable emblem. Both `CE` and `NDEX` match its crisp zero-radius cuts and share a razor-clean right margin without squishing `NDEX` horizontally, backed by a deep nocturnal central scrim (`rgba(12, 13, 27, 0.86)`) over mood-coherent dark car photography (never raw bright red or overcast gray patches directly behind `#cb7fb0`).

**The Single-Mention Data Rule.** Never duplicate identical brand names inside one card (`Name | Name` fallback rows in `#view-prototypes` or triple echoes in `#view-brands`). When no SVG emblem exists on a prototype row, collapse the logo column cleanly so the brand title aligns to the leading edge.

## Layout

The application runs on an isolated **Dual-Scroll Architecture** across two primary breakpoints (`720px`/`760px` mobile threshold and `1080px`/`1100px` desktop split-pane threshold):

- **Exhibition Portal**: Window scroll with fluid gutters (`clamp(16px, 3.6vw, 54px)`), balanced vertical chapter spacing, and horizontal containment (`overflow-x: clip`):
  - **Adaptive Portal Topbars (`.home-nav`, `.va-topbar`)**: `.home-nav` uses translucent midnight (`rgba(17, 18, 34, 0.90)` + `blur(10px)` scrolled; subtle borderless dark wash over hero) and switches smoothly to warm-paper frosted feathered chrome (`is-paper-nav`, `rgba(250, 247, 241, 0.96)` + `blur(8px)` + `14px` bottom fade + `#191923` ink) when scrolling over `#section-marques` (`厂牌.`); `#view-prototypes` (`.view-paper .va-topbar`) always uses that warm-paper frosted header while `#view-brands` / `#view-modshops` stay midnight frosted.
  - **Consistent Portal Navigation & Link Vocabulary**: `.home-nav-links` (`封面 | 原型 | 厂牌 | 改装点`) and `.va-tabs` (`速查 | 原型 | 厂牌 | 改装点`) share unified short labels; all three `.editorial-link` section links (`全部现实原型 →`, `全部厂牌档案 →`, `全部 14 家工坊 →`) include matching `→` motion affordances.
  - **Hero Collage Framing**: Five-panel imagery tuned for moody nocturnal coherence—no clipped foreground decals (`WARNING`) and no tonal dissonance behind the `VICE / INDEX` lockup.
  - **Mobile Filter Wrapping**: Multi-tab county filters (`.sub-utabs`) wrap (`flex-wrap: wrap`) on `<= 760px` so all 6 counties (`鲁莫科斯郡`, etc.) fit cleanly within `390px`.
  - **Desktop `#view-modshops` Balance**: Sticky left showcase includes county summary metadata beneath the postcard so the lower-left column stays visually anchored.
- **Lookup Workbench**: Locks outer viewport and scrolls inside `#appScroll` beneath sticky `58px` `#appTopbar` (high-density warm-paper frosted bar `rgba(250, 247, 241, 0.96)` + `blur(8px)` with `14–16px` feathered bottom fade).
  - **Desktop (`>= 1100px`)**: Left brand/filter rail (`1px solid #d9d2d1`), fluid catalog (4 cols / 2 cols) or data table, resizable right detail inspector (`1px solid #d9d2d1`). Floating utility docks anchor beneath the left rail.
  - **Tablet (`721px–1099px`)**: Drawer filters/detail, scrollable `.table-wrap`.
  - **Mobile (`<= 720px`)**: Single-column header, 4-column swipeable brand rail, 2-column vehicle grid (`>= 14px` column gap), physics-baked bottom sheet.

### Spatial Rhythm & Structural Separation
- **4 / 8 Base Grid**: Structural padding, gaps, and margins follow `4`, `8`, `12`, `16`, `24`, `32`, `48px`.
- **Zone Boundary Rule**: Separate control rows from result headers with a `1px solid #e2dad6` hairline or `>= 14px` spacing; `#vehiclePager` preserves `>= 8px` top padding clear of its top divider.
- **Multi-Column Card Alignment**: Flex-distributed cards pin expanded spec panels to the bottom (`margin-top: auto`) so divider baselines align cleanly.

### Named Rules
**The Non-Occluding Floating Bar & Non-Clipped CTA Rule.** Floating utility docks never cover card titles; mobile topbar CTAs animate strictly via `opacity` + `transform` with `overflow: visible`—never `max-width` + `overflow: hidden` slicing `-11deg` corners.

## Elevation & Depth

Depth follows a strict **three-tier hierarchy**:

- **Tier 0 — Flat Paper, Midnight Ledger & Hairlines (Default)**: Catalog cards, sidebar rails, chips, open list rows, mod-shop rows, and data tables carry `box-shadow: none`; hierarchy relies on surface tiers and subtle hairlines (`#e2dad6` light / `rgba(255, 241, 220, 0.14)` dark).
- **Tier 1 — Unified Editorial Hard Offset Shadow (`2px 2px #b45b94` or `3px 3px #b45b94`)**: Reserved strictly for dismissible popovers, transient notices, and compare search triggers (`#vaHeroSearch`, `.toolbar-controls`, `.glossary-popover` tuned down to lightweight `1px` borders + compact `2px 2px #b45b94` or borderless hover tint). Note: Both Hero `#heroEntryTrigger` and scrolled topbar `.home-nav-right` entry CTA are **background-less and shadow-less**.
- **Tier 2 — Soft Overlay Scrim, Showcase Lift & Quiet Utility Float**: Centered modals (`--compare-scrim`, `2px solid #b45b94` top bar, `0 20px 52px rgba(25, 25, 35, .18)`), mobile bottom sheets (`0 -10px 28px rgba(32, 22, 42, .13)`), Portal showcase frames (`#peelStage`, postcards with clean neutral `0 24px 60px -20px rgba(4, 5, 14, 0.85)` lift and zero colored halo glow), and `.floating-expand` (`rgba(250, 247, 241, 0.90)` + blur, `1px solid #d9d2d1`, `0 4px 14px rgba(25, 25, 35, 0.10)`).

### Named Rules
**The Contextual Shadow & Zero-Glow Rule.** Inline tiles, Hero typographic prompt (`#heroEntryTrigger`), topbar `F · 速查 →` CTA, and tabs remain shadowless; lightweight `#vaHeroSearch` and popovers share restrained `#b45b94` offset accents; and neither buttons, `#peelStage`, nor `.peel-blade` emit colored bloom glows.

## Shapes

- **Strict Dual-Zone Geometry**:
  - **Lookup Workbench**: Universal `0px` right-angle geometry across buttons, inputs, chips, cards, trays, meters, docks, drawers, modals, and the minimalist `#appTopbar`.
  - **Exhibition Portal**: Angular `VI` & `VICE / INDEX` hero geometry, **background-less typographic entry triggers (`按 F 进入 →` & `F · 速查 →` / `速查 →`)**, crisp `2px` `终极版` tags, `5px` postcard frames, and `6px` marque cards. Navigation links and topbar CTAs sit flat without brick wrappers.
- **Normalized Emblem Scale**: Marque/prototype emblems cap inside balanced `max-width` / `max-height` boxes with zero redundant corner watermarks.
- **Focus Geometry Parity**: `2px solid #b45b94` on rectangular paper controls (`#8e4776` ink focus inside docked search); `#fff1dc` skewed plate outlines on `-11deg` dark Portal CTAs.

## Components

Every UI element across **VICE INDEX** implements one of the **thirteen standard archetypes** below.

### 1. Primary Solid Actions (Workbench)
- **Standard**: `background: #18182d` (`--night-surface`), `color: #fff1dc`, `border: 0`, `border-radius: 0px`, `min-height: 44px`, `padding: 10px 18px`, `font-weight: 600`. Hover shifts to `#111222`; active compresses `scale(0.985)`.
- **Applies to**: Compare Picker `完成 · 开始对比`, Filter/Sort drawer `应用`, Empty-state primary reset CTA.

### 2. Inline Borderless Actions & Toggles
- **Standard**: Resting `background: transparent`, `border: 0`, `min-height: 38px` (`44px` mobile). Hover applies `#f3eaf0` + `#8e4776`. Active (`aria-pressed="true"` / `[open]`) applies `#e9dfe6` + `#8e4776` bold + `inset 0 -2px #b45b94`.
- **Applies to**: Toolbar toggles (`价值`, `性能`, `显示`), `.floating-expand-btn`, ghost triggers (`筛选`, `排序`, `清除筛选`), drawer/modal header controls, text action links.

### 3. Destructive Actions
- **Standard**: Resting `color: #a13654`, `border: 1px solid transparent`; hover `#f6e0e6`; armed `background: #f6e0e6`, `border-color: #a13654`, `font-weight: 700`.
- **Applies to**: Compare modal `清空` / `确认清空`.

### 4. Standalone Outlined Controls
- **Standard**: `background: transparent` (or `#ffffff` `<select>`), `1px solid #d9d2d1` (grouped links) or `1px solid #8c858d` (standalone empty/form controls); hover `#f3eaf0` + `#b45b94` border + `#8e4776` text.
- **Applies to**: Display popover `<select>`, empty-state secondary actions, Personal Drawer atlas links.

### 5. Stamped Status Chips, Mod-Shop Tags & Unified Tracker Badges
- **Standard**:
  - *Workbench Variant*: `#f3eaf0` (`--surface-chip`), `#191923` text, `1px solid rgba(180, 91, 148, 0.22)`, `0px`, `30px` height, `#8e4776` `×`, `::after` `>= 44px` tap target.
  - *Portal Dark Tag Variant (`.modshop-car-link`)*: `rgba(255, 241, 220, 0.08)` fill, `1px solid rgba(255, 241, 220, 0.16)`, `#fff1dc` text, `2px` radius, `padding: 5px 10px`. Hover shifts cleanly to `rgba(203, 127, 176, 0.14)` fill + `#cb7fb0` border.
  - *Table Tracker Tier Variant (`.tracker-chip`)*: Reuses existing hierarchy (`无`: transparent + `1px solid #d9d2d1` + `#524f61`; `普通`: `#eee8e3` + `#191923`; `高级`: `#e9dfe6` + `#8e4776`; `军用`: `#f6e0e6` + `#a13654`).
- **Applies to**: `#activeFilterChips`, `.history-chip`, `.modshop-car-link`, `.tracker-chip`.

### 6. Underline Tabs & Switches
- **Standard**: Transparent background, `border: 0`, **strictly single-hue Vice Rose underlines** (zero `--sunset-x` rainbow gradients).
  - *Workbench Light Variant*: `#524f61` → `#191923` hover → `#191923` bold + `2px solid #b45b94`.
  - *Portal Dark Variant*: `rgba(255, 241, 220, 0.68)` → `#fff1dc` hover → `#fff1dc` bold + `2px solid #cb7fb0` (`--vice-rose-bright`), wrapping cleanly (`flex-wrap: wrap`) on `<= 760px` multi-tab filters.
- **Applies to**: Brand mode tabs, Compare switches, `.home-nav-link`, `.va-tab`, `.sub-utab`.

### 7. Selectable Tiles & Open List Rows
- **Grid Tile Variant**: Borderless transparent at rest; Hover `#f3eaf0` + `#8e4776`; Selected `#e9dfe6` + `#8e4776` + `inset 0 -2px #b45b94`. (*Brand quick-rail, filters, sort choices.*)
- **Open List Row Variant**: `border-top: 1px solid #e2dad6`; Hover `#f3eaf0`; Selected `#e9dfe6` + `inset 3px 0 #b45b94`. (*Compare candidates, search rows, tables, `#view-prototypes` ledger rows.*)

### 8. Editorial Cards & Detail Panels
- **Catalog Card Standard**: Shadowless at rest; hover `inset 0 0 0 1.5px rgba(180, 91, 148, 0.56)` + `#8e4776` title + `1.022` zoom; inspected `0 0 0 2px #b45b94`; bottom-pinned metadata.
- **Transparent Metadata Panels**: `border-top: 1px solid #e2dad6`, transparent surface.
- **Recessed Telemetry Tray**: `#eee8e3`, `#18182d` bars on `#d9d2d1` tracks (`#detailDrawer .spec-performance` only).

### 9. Search Inputs, Floating Surfaces & Signature Patterns
- **Hero Search Input (`#vaHeroSearch`)**: `#ffffff` fill, `0px` corners, lightweight `1px solid #d9d2d1` (or `rgba(25, 25, 35, 0.22)`) border, optional subtle `2px 2px #b45b94` offset shadow (or borderless-shadow with `#8e4776` search icon and `#b45b94` focus outline), spaced `>= 16px` beneath `VICE INDEX.`. Compare/overlay inputs retain `#ffffff` + `1.5px #191923` + `3px/4px #b45b94` where elevated.
- **Docked Topbar Search (`#appTopbar.s1-docked`)**: Borderless minimalist trigger (`🔍 车名/品牌/原型`, `#524f61` ink, `#191923` hover) fading smoothly into the center of the feathered warm-paper header on scroll—zero `-11deg` skew, zero box border, and never swallowing `[VS]` / `[=]` icons.
- **Quiet Utility Dock & Feathered Sticky Chrome**: `.floating-expand` uses `rgba(250, 247, 241, 0.90)` + `blur(8px)` + `1px solid #d9d2d1` + `0 4px 14px rgba(25, 25, 35, 0.10)` (`44×44px` icon pair). Sticky drawer footers (`#vehiclePager`, `.filter-drawer-foot`) extend a `14px` upward feathered fade (`transparent -> rgba(250, 247, 241, 0.96)` + `blur(8px)`) above their action row.
- **Popovers, Drawers & Peel Comparator**: `#faf7f1` overlays with `#b45b94` shadow/border; `peelStage` with neutral dark shadow and crisp `2px` `#fff1dc` divider blade (zero purple `#6066c4` or pink bloom glow).

### 10. Portal Entry Prompt & Scrolled Topbar CTA (`#heroEntryTrigger`, `.home-nav-right .skew-btn`)
- **Hero Typographic Prompt (`#heroEntryTrigger`)**: Completely **background-less and borderless** across **both Desktop and Mobile** with identical copy **`按 F 进入 →`**, resting directly over `.hero-sculptural-title::before`'s midnight scrim (`>= 44px` tap target).
  - *Typography*: `按`, `进入`, and `→` in `#fff1dc` (`14px`, `font-weight: 600`, `letter-spacing: 0.14em`); key `F` in **`#cb7fb0`** (`Barlow Condensed 800`, `20px–22px`, optically balanced above baseline).
  - *Motion & Keyboard Affordance*: Subtle restrained `→` horizontal breathing motion (`0 -> 4px -> 0`) signals interactivity at rest (`prefers-reduced-motion` safe); hover, press, and real Hero `F` keypress (`KeyF`) flash `F` with crisp scale (`1.12 -> 0.94`) and slide `→` `+6px` right.
  - *Title-Anchored Cross-View Handoff (`morphHomeToLookup` / `morphLookupToHome`)*: Clicking `#heroEntryTrigger` or pressing `F` fades out `按 F 进入 →` cleanly (`0–130ms`) with **zero `searchGroup` white-box flash**, flies/recolors the shared `VICE INDEX` title into `#vaIntro h1` alongside the `#111222` → `#faf7f1` backdrop curtain, and floats in the `雷奥奈达公路志` kicker + lightweight `#vaHeroSearch` (`120–380ms`; symmetric reverse on return).
- **Borderless Scrolled Topbar Entry CTA (`.home-nav-right .home-nav-entry`)**: Replaces the heavy `-11deg` cream brick (`进入速查`) with matching background-less typography (`min-height: 44px`, zero skew, zero hard shadow): **`F · 速查 →`** on Desktop (`>= 761px`, highlighting `F` in `#cb7fb0` on dark / `#8e4776` on paper) and compact **`速查 →`** on Mobile (`<= 760px`), preserving visual balance across narrow `390px` viewports and adapting automatically when `.home-nav.is-paper-nav` is active.

### 11. Dual-World Header Architecture (`.home-nav`, `.va-topbar`, `#appTopbar`)
- **Portal Headers (`.home-nav`, `.va-topbar`)**: Dark portal bars (`#view-home`, `#view-brands`, `#view-modshops`) use `54px–56px` translucent midnight frost (`rgba(17, 18, 34, 0.90)` + `blur(10px)` scrolled; borderless subtle wash on hero) with `#fff1dc` `VI` SVG, `#cb7fb0` `2px` active underline, and flat `F · 速查 →` / `速查 →` CTA; **light paper views (`#homeNav.is-paper-nav` over `#section-marques` and `.view-paper .va-topbar` on `#view-prototypes`)** mirror the **Lookup Workbench `#appTopbar` warm-paper frosted feathered chrome** (`rgba(250, 247, 241, 0.96)` + `blur(8px)` + `14px` downward `mask-image` fade, `#191923` ink, `#8e4776` underline).
- **Lookup Workbench Header (`#appTopbar`)**: `58px` translucent warm-paper frosted bar (`rgba(250, 247, 241, 0.96)` + `blur(8px)`) with a `14–16px` feathered bottom fade-out (`mask-image`, zero hard edge), **`--nav-ink: #191923`** (ensuring cancel/focus visibility in mobile search), `#191923` ink `VI` SVG, borderless `#191923` right-side `[VS]` / `[=]` icons with **borderless `#8e4776` superscript compare digit (`VS ⁴`, transparent background, zero square pill box)**, minimalist borderless docked search (`s1-docked`), and flat borderless/lightweight E01 dock/flight carriers (`app.js` `.e01-dock`, `search-overlay.js` `.e01-flight`) with zero `-11deg` skewed cream plates.

### 12. Portal Poster Marque Tiles (`#section-marques`, `#view-brands`)
- **Standard**: Quarantined **Vice Marque Spectrum** plates (`#4c5fca`, `#813dbb`, `#cc46a0` + `#fff1dc`; `#f76685`, `#ff885f`, `#ffa948` + `#191923`). Single centered optically capped emblem, zero corner watermark clutter, zero same-hue SVG invisibility, and single non-duplicated monogram labels when no SVG exists.

### 13. Portal Directory & Mod-Shop Rows (`#view-prototypes`, `#view-modshops`)
- **Standard**: `#view-prototypes` uses open hairline ledger rows (`#e2dad6`) + search input, collapsing the logo gutter cleanly when no SVG exists (`Name | Name` eliminated); `#view-modshops` keeps balanced two-column desktop alignment, wraps all 6 county tabs (`#cb7fb0` active bar) inside `390px`, uses `#cb7fb0` regional domain labels, and styles shop titles with `#fff1dc` / `#b45b94` `终极版` tags + Archetype 5 Dark Tag chips.

## Do's and Don'ts

### Do:
- **Do** route every UI accent across Portal and Workbench through the 3-step **Vice Rose tonal ramp (`#8e4776` / `#b45b94` / `#cb7fb0`)** and **15-token core palette** so the entire product reads as one unified dossier.
- **Do** keep dark Portal headers on translucent midnight frost (`rgba(17, 18, 34, 0.90)` + `blur(10px)` scrolled), switch **all warm-paper headers** (`#appTopbar`, `.view-paper .va-topbar` on `#view-prototypes`, and `#homeNav.is-paper-nav` over `厂牌.`) to high-density warm-paper frosted chrome (`rgba(250, 247, 241, 0.96)` + `14–16px` bottom fade + `--nav-ink: #191923`), keep `VS` compare count (`#resultCompareCount`) as a borderless `#8e4776` superscript, and use `#18182d` for Workbench solid buttons/meters.
- **Do** unify Entry & Portal Links around background-less typography (`按 F 进入 →` identically on Desktop/Mobile Hero + `KeyF`, `F · 速查 →` / `速查 →` on scrolled topbar, `→` on all three `.editorial-link` section headers, unified `速查 | 原型 | 厂牌 | 改装点` tabs) and strip `-11deg` skewed cream plates from `e01-dock` / `e01-flight` carriers, transitioning via Title-Anchored Handoff (`雷奥奈达公路志` kicker isolated to Lookup `#vaIntro`, zero Chinese clutter on Portal/`<title>`).
- **Do** execute the Hero **`VICE / INDEX`** lockup from the exact topbar `VI` SVG geometry (`#cb7fb0` upper `VICE` tier + `#fff1dc` lower `I`-base + flush-right `NDEX`) over a dark radial scrim and moody nocturnal vehicle photography.
- **Do** map `.tracker-chip` tiers onto unified neutral/rose/loss tokens (`#d9d2d1` / `#eee8e3` / `#e9dfe6` / `#f6e0e6`), enforce dark `#191923` text on warm marque swatches, and keep kickers `>= 11px`.
- **Do** animate via `transform`, `opacity`, and `clip-path`, keep `>= 44×44px` mobile hit targets, and honor `prefers-reduced-motion`.

### Don't:
- **Don't** leave opaque `#111222` headers cutting across warm-paper views (`#view-prototypes`, `厂牌.`), keep `-11deg` skewed cream bricks in `.home-nav-right` / `.e01-dock` / `.e01-flight`, or leave `--nav-ink` as `#fff1dc` on `#appTopbar`.
- **Don't** wrap `#resultCompareCount` in a solid `#b45b94` pill/square box, add `雷奥奈达公路志` to `<title>` or Portal cover, or run the legacy `searchGroup` white-box morph from `#heroEntryTrigger`.
- **Don't** leak Marque Spectrum hues (`#f76685`, `#cc46a0`, `#ffa948`) onto buttons, active underlines, hard shadows, links, or mod-shop highlights, or keep legacy iOS `rgba` blue/green/orange `.tracker-chip` fills.
- **Don't** keep `#3b3943`, `#dca9c9`, `#f4edf2`, `#ebe6e4`, `#e9e5e5`, `#fffaf4`, `#fffdf9`, `#5c586b`, `#bdb4b7`, `#706a78`, `#f2e0e3`, or `#f4dce8` one-off hex drift.
- **Don't** stretch `NDEX` horizontally inside the `VICE / INDEX` SVG or allow bright red/gray photo hotspots under `#cb7fb0` typography.
- **Don't** apply `--sunset-*` rainbow gradients, blur glows, `max-width` CTA clipping, or duplicate `Name | Name` fallback rows.

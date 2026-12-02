---
name: VICE INDEX (GTA6 车辆速查)
description: Dual-world Vice City editorial design system uniting a midnight exhibition portal and a dual-layer warm-paper automotive archive under the official GTA 6 344° Flamingo Pink tonal scale.
colors:
  night-canvas: "#0c0d1b"
  night-elevated: "#111222"
  night-surface: "#18182d"
  paper-ground: "#f2ebe1"
  paper-canvas: "#faf7f1"
  paper-cream: "#fff1dc"
  surface-inset: "#e6dcd0"
  surface-chip: "#f7ebee"
  surface-wash: "#f1dce1"
  ink-primary: "#191923"
  ink-muted: "#524f61"
  ink-disabled: "#706b7c"
  mist-ink: "#c4c2e6"
  line-hairline: "#dbd0c5"
  line-structural: "#cec3b8"
  line-control: "#8c858d"
  vice-rose-ink: "#a63c5e"
  vice-rose: "#c85277"
  vice-rose-bright: "#ffb2c6"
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
    backgroundColor: "{colors.paper-canvas}"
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

**VICE INDEX** unites two complementary visual worlds under one cohesive editorial grammar anchored directly to Rockstar Games' official GTA 6 palette: a **Midnight Exhibition Portal** (`#0c0d1b` / `#111222` / `#18182d`) for high-impact discovery (clean cover photography, the unified `VICE / INDEX` hero lockup, marque poster walls, prototype split-comparators, mod-shop directories) and a **Dual-Layer Warm-Paper Automotive Archive** (`#f2ebe1` quieter ground + `#faf7f1` elevated reading focus, capped by a lightweight `#18182d` midnight indigo topbar) for high-frequency utility (vehicle search, multi-axis filtering, telemetry inspection, and baseline-anchored comparison).

Every redundant gray, sterile white (`#ffffff`), warm charcoal, and violet-rose UI accent has been unified into one lean, disciplined palette: **Midnight Indigo (`#0c0d1b` / `#111222` / `#18182d`)**, **Dual-Layer Warm Paper (`#f2ebe1` ground / `#faf7f1` elevated / `#fff1dc` cream / `#e6dcd0` inset)**, **3 Ink & 3 Line neutrals**, and the **3-step GTA 6 Flamingo Pink (`344°`) tonal ramp (`#a63c5e` / `#c85277` / `#ffb2c6`)**—leaving the 6-color Marque Spectrum strictly quarantined inside brand-poster cards and semantic gain/loss strictly reserved for numeric deltas and destructive confirmation.

**Key Characteristics:**
- **Official GTA 6 Midnight & Flamingo DNA**: Both Portal and Archive share **Paper Cream** (`#fff1dc`), **Ink Primary** (`#191923`), breathable midnight indigo headers (`#111222` / `#18182d`), and the **344° Flamingo Pink tonal ramp** (`#a63c5e` → `#c85277` → `#ffb2c6`, rooted directly in Rockstar's `#151628` + `#ffb2c6` official UI).
- **Figure-Ground Paper Hierarchy**: Listing grids rest on calmer warm sand (`#f2ebe1`), while `#vaHeroSearch`, drawers, and comparison modals step gently forward on brighter `#faf7f1`—eliminating full-screen glare and cold `#ffffff` form boxes without muddy dark-tan fills.
- **Strict Separation of UI Accent vs. Exhibition Palette**: `#4c5fca`, `#813dbb`, `#cc46a0`, `#f76685`, `#ff885f`, and `#ffa948` exist exclusively for Game Marque poster tiles—never for buttons, active tab underlines, CTA shadows, link hovers, or navigation chrome.
- **Zero Stray Data Rainbows**: Table tracker tiers (`无` / `普通` / `高级` / `军用`) map smoothly onto the unified neutral, flamingo-blush, and danger hierarchy rather than introducing off-brand blue/brown/iOS `rgba` badges.
- **Crisp Geometric Craft**: Zero multi-stop rainbow gradient lines, zero neon glow halos, and a shared architectural **`VI` monogram** linking navbar badges directly into the `VICE / INDEX` hero lockup.
- **Compositor-First Motion**: Hardware-composited transforms, opacity, and clip-paths govern all transitions and cross-view morphs, with full reduced-motion visibility.

## Colors

The color system separates **The 3-Step GTA 6 Flamingo Pink Ramp (`344°`)**, **Consolidated Dual-World Neutrals**, **Quarantined Exhibition Swatches**, and **Minimal Gain/Loss Semantics**.

### 1. Primary Brand Accent: The 3-Step Flamingo Pink Ramp (`344°` Official GTA 6 Family)
Every interactive highlight, subtle hard offset shadow, active underline, focus ring, and hero pink mark scales along one continuous `344°` Flamingo Pink ramp:
- **Flamingo Ink** (`#a63c5e` · Step 700, `--vice-rose-ink`): Text-grade deep flamingo pink strictly for readable copy on warm paper—highlighted headings, active toggle text, `#vaHeroSearch` search icon, table column headings, real-world reference ranges, sell values, borderless light-paper nav underlines, and `高级` tracker tags (`5.17:1` on `#f2ebe1`, `5.73:1` on `#faf7f1`, `4.68:1` on `#f1dce1`).
- **Flamingo Pink** (`#c85277` · Step 500, `--vice-rose`): **Universal structural anchor** across both worlds—light UI active underlines, focus rings (`#vaHeroSearch` / drawers / controls), card hover/inspected outlines, drawer/modal `2px` top borders, and compact popover shadows (`3.60:1` UI contrast on `#f2ebe1`, `3.98:1` on `#faf7f1`, `3.83:1` on `#fff1dc`).
- **Flamingo Bright** (`#ffb2c6` · Step 200, `--vice-rose-bright`): **Rockstar GTA 6 official pastel neon pink** calibrated for crisp legibility on `#0c0d1b` (`11.42:1`), `#111222` (`10.97:1`), and `#18182d` (`10.30:1`)—used for the top `VICE` tier of the Hero lockup, Hero `按 F 进入 →` & topbar `F · 速查 →` key `F` highlights, dark topbar `VS` compare count (`VS ⁴`) & docked search icon, Portal `2px` active tab underlines, postcard active rules, mod-shop hover bars & domain tags, and solid pastel pill accents paired with `#191923` ink (`10.32:1`).
- **Blush Surface Washes** (2 warm `344°` tiers replacing violet `#f3eaf0` / `#e9dfe6`):
  - **Surface Chip** (`#f7ebee`): Soft warm blush hover tint on paper and stamped filter/history chips.
  - **Surface Wash** (`#f1dce1`): Active toggle, filter tile, `高级` tracker tier, and selected row fill.
  - *Note on Top-Right Ambient Stain*: Remove `--rose-corner-light` pink water-stain radial tint behind light pages/topbars so `#f2ebe1` / `#faf7f1` paper reads uniformly clean.

### 2. Consolidated Neutral Surfaces, Ink & Lines
- **Midnight Indigo World (3 Steps, matching Rockstar `0sfaq` navy ladder)**:
  - **Night Canvas** (`#0c0d1b`): Deepest portal background, hero stage, and footer backdrop.
  - **Night Elevated** (`#111222`): Portal topbar & dark exhibition chapter bands (`.band-prototypes`, `#view-brands`).
  - **Night Surface** (`#18182d`): **Lookup Workbench Topbar (`#appTopbar`, translucent `rgba(24, 24, 45, 0.94)` + `blur(10px)`)**, elevated dark mod-shop cards, Workbench primary solid commit buttons (`完成 · 开始对比`, `应用`), and telemetry meter fills (`15.63:1` cream text contrast).
- **Dual-Layer Light Paper World (3 Papers + 1 Inset)**:
  - **Paper Ground** (`#f2ebe1`): Quieter warm sand paper (`lum=0.837`) for `#appScroll`, `.band-marques`, `#view-prototypes`, and `#searchOverlay`—cuts full-screen glare ~9.5% while preserving crisp studio vehicle card tones.
  - **Paper Canvas / Elevated Focus** (`#faf7f1`): Brighter archival warm paper (`lum=0.932`) reserved for `#vaHeroSearch`, `#detailDrawer`, `#filterDrawer`, `#sortDrawer`, `#compareModalBackdrop`, `#personalDrawer`, and popovers so active input/reading focus steps naturally forward (`law-of-figure-ground`, eliminating cold `#ffffff` input glare).
  - **Paper Cream** (`#fff1dc`, `--cream`): Universal warm ivory-cream for dark-ground headlines, dark topbar icons (`VI` / `VS` / `=`), hero `INDEX` tier, and `按 F 进入 →` label copy.
  - **Surface Inset** (`#e6dcd0`): Recessed warm-clay neutral (`lum=0.726`) seated below both `#faf7f1` and `#f2ebe1`—used for `#detailDrawer .spec-performance` trays, neutral comparison deltas, `普通` tracker tags, and media placeholders (`12.88:1` `#191923`, `4.52:1` `#a63c5e`).
- **Ink & Line Hierarchy (3 + 3 + Night Mist)**:
  - **Light-Paper Ink**: **Ink Primary** (`#191923`, `14.73:1` on `#f2ebe1`), **Ink Muted** (`#524f61`, `6.70:1`), and **Ink Disabled** (`#706b7c`, `4.35:1`).
  - **Dark-Ground Secondary Ink**: **Mist Ink** (`#c4c2e6`) for secondary captions on midnight bands.
  - **Light Lines**: **Hairline** (`#dbd0c5`, `1.28:1` on `#f2ebe1`), **Structural** (`#cec3b8`, `1.46:1`), and **Control** (`#8c858d`, `3.03:1` — standalone `<select>` and isolated empty-state buttons).
  - **Dark Lines**: **Hairline Dark** (`rgba(255, 241, 220, 0.14)`), **Structural Dark** (`rgba(255, 241, 220, 0.22)`).

### 3. Quarantined Exhibition Spectrum (Marque Posters Only)
- **Vice Marque Spectrum (6 Hues)**: `#4c5fca` Dusk, `#813dbb` Orchid, `#cc46a0` Flamingo, `#f76685` Coral, `#ff885f` Tangerine, `#ffa948` Amber. Used **exclusively** for Game Marque poster tiles (`#section-marques`, `#view-brands`). Never borrowed for UI buttons, topbar underlines, search shadows, hover outlines, or link accents.
  - *Cool Tiles* (`#4c5fca`, `#813dbb`, `#cc46a0`): Pair with `#fff1dc` (`--cream`) ink and `--art-dark` artwork.
  - *Warm Tiles* (`#f76685`, `#ff885f`, `#ffa948`): Pair strictly with `#191923` (`--ink`) (`5.97:1`, `7.42:1`, `9.15:1`).

### 4. Minimal Business Semantics & Unified Tracker Tiers
- **Telemetry Gain / Loss (4 Tokens)**: `#1d6f42` / `#dcefe3` (`+` delta) and `#a13654` / `#f6e0e6` (`-` delta & armed destructive actions).
- **Tracker Tier Hierarchy (Zero Extra Hues — Reuses Neutral/Blush/Loss Tokens)**:
  - `无`: `background: transparent`, `border: 1px solid #cec3b8`, `color: #524f61`
  - `普通`: `background: #e6dcd0`, `color: #191923`
  - `高级`: `background: #f1dce1`, `color: #a63c5e`
  - `军用`: `background: #f6e0e6`, `color: #a13654`

### Named Rules
**The Single-Hue Brand Accent & Tonal Polarity Rule.** Every UI accent outside marque swatches and gain/loss deltas uses ONLY the **3-step 344° Flamingo Pink ramp (`#a63c5e` / `#c85277` / `#ffb2c6`)**: `#a63c5e` for readable paper text, `#vaHeroSearch` search icon, and paper-nav active underlines; `#c85277` for paper borders, active tab bars, and compact popovers (`#vaHeroSearch` focus, `.glossary-popover`, `.toolbar-controls`); and `#ffb2c6` for dark-ground `VICE` hero lettering, Hero `F` key & topbar `F · 速查 →` highlights, dark `#appTopbar` borderless `VS ⁴` compare count & docked search icon, `2px` active dark-tab underlines, and dark metadata. Zero `--sunset-*` rainbow borders, zero coral/amber UI chrome leakage, and zero stray blue/brown/iOS `rgba` tracker badges.

**The Dual-World Topbar & Figure-Ground Paper Rule.** **All primary dark portal & workbench headers** (`.home-nav`, `.view-night .va-topbar`, and Lookup `#appTopbar`) share a lightweight **Midnight Indigo Frosted Chrome** (`rgba(24, 24, 45, 0.94)` on `#appTopbar` / `rgba(17, 18, 34, 0.90)` on portal + `blur(10px)`), compact `#fff1dc` `VI` & borderless `#fff1dc` icons (slim 2px-stroke `=`), `#ffb2c6` `VS ⁴` superscript, and zero `-11deg` skewed cream bricks or E01 flight bricks. Warm-paper sub-headers (`#homeNav.is-paper-nav` over `#section-marques` and `.view-paper .va-topbar` on `#view-prototypes`) use warm-sand frosted feathered chrome (`rgba(242, 235, 225, 0.96)` + `blur(8px)` + `14px` bottom fade + `#191923` `--nav-ink` + `#a63c5e` active bar). Across the light Archive, `#f2ebe1` forms the calm ground while `#faf7f1` elevates `#vaHeroSearch` and reading overlays (`#detailDrawer`, `#compareModalBackdrop`, `#filterDrawer`, `#sortDrawer`) with zero cold `#ffffff` glare. `#18182d` anchors solid buttons/meters; `#f7ebee` / `#f1dce1` replace violet blush washes; `#e6dcd0` anchors inset telemetry trays & `普通` chips; and `#dbd0c5` / `#cec3b8` replace faint `#e2dad6` / `#d9d2d1` lines.

**The Exhibition Swatch Polarity & Artwork Separation Rule.** `#f76685`, `#ff885f`, and `#ffa948` marque tiles strictly render `#191923` text; `#4c5fca`, `#813dbb`, `#cc46a0` render `#fff1dc` text; and whenever an emblem's dominant hue clashes with its card fill (e.g., red `Maibatsu` on coral, blue `Dinka` on indigo), switch to high-contrast dark/cream artwork (`>= 3:1`).

## Typography

**Display Font:** `Barlow Condensed` (weights 600, 700, 800; self-hosted WOFF2) with `Noto Sans SC` fallback.
**Body Font:** `Outfit` (weights 400–700 variable WOFF2) paired with `Noto Sans SC` (`PingFang SC`, `Microsoft YaHei`, `system-ui`).

**Brand Identity Lockup (`VICE / INDEX`)**:
- The official site brand is **`VICE INDEX`**.
- The Portal Hero displays an architectural two-tier monogram integrating the site's sharp monolithic `VI` geometry (`M3 3 H19.7 L24.4 13.4 L29.2 3 H61 V45 H45 V4.7 L24.4 45 Z`) seamlessly on the left:
  - **Upper Tier (`VICE`, `#ffb2c6` Flamingo Bright)**: Enlarged `V` + upper ~66% of the `I` stem paired with angular squared-off condensed **`CE`** aligned along the top `y=3` horizon (`11.42:1` over `#0c0d1b`).
  - **Lower Tier (`INDEX`, `#fff1dc` Paper Cream)**: Lower ~34% of the shared `I` stem paired with **`NDEX`** sitting cleanly on the `y=45` baseline (`V` apex flush with baseline), proportional without horizontal stretching, and **strictly flush-right aligned between `E` and `X`**.
- Secondary domain copy stays isolated to the Lookup Workbench (`#vaIntro` displays the Chinese editorial kicker `雷奥奈达公路志` at `12px`, `0.14em` tracking, `#524f61` directly above `<h1>VICE INDEX.</h1>`; `.finale-sub` reads `VI · VICE INDEX`). Do **not** add `雷奥奈达公路志` or extra Chinese copy onto the Portal cover or `<title>` (`GTA 6 车辆速查`).

### Hierarchy
- **Display** (`800`, `clamp(36px, 9vw, 57px)`, `line-height: 0.96`, `letter-spacing: 0.015em`): Workbench hero heading (`VICE INDEX.`) and subpage display titles.
- **Headline** (`700–800`, `24px`, `line-height: 1.05`, `letter-spacing: 0.02em`): Brand group headers, section headings, modal titles.
- **Title** (`700`, `16px` desktop / `13px` mobile dense grid, `line-height: 1.25`, `letter-spacing: -0.015em`): Vehicle card titles, mod-shop headings, search results.
- **Body** (`400–500`, `14px` desktop / `16px` focused mobile inputs, `line-height: 1.5`): Prototype cross-references, notes, mod-shop copy, glossary.
- **Label** (`600–750`, `11.5px–13.5px`, `letter-spacing: 0.02em–0.16em`): Uppercase kickers (`>= 11px`, never `10px`), filter tabs, toolbar actions, table axes.

### Named Rules
**The Shared Monogram & Flush-Right Lockup Rule.** The Hero `VICE / INDEX` mark enlarges the exact angular `VI` geometry from the topbar so the entire site shares one unmistakable emblem. Both `CE` and `NDEX` match its crisp zero-radius cuts and share a razor-clean right margin without squishing `NDEX` horizontally, backed by a deep nocturnal central scrim (`rgba(12, 13, 27, 0.86)`) over mood-coherent dark car photography (never raw bright red or overcast gray patches directly behind `#ffb2c6`).

**The Single-Mention Data Rule.** Never duplicate identical brand names inside one card (`Name | Name` fallback rows in `#view-prototypes` or triple echoes in `#view-brands`). When no SVG emblem exists on a prototype row, collapse the logo column cleanly so the brand title aligns to the leading edge.

## Layout

The application runs on an isolated **Dual-Scroll Architecture** across two primary breakpoints (`720px`/`760px` mobile threshold and `1080px`/`1100px` desktop split-pane threshold):

- **Exhibition Portal**: Window scroll with fluid gutters (`clamp(16px, 3.6vw, 54px)`), balanced vertical chapter spacing, and horizontal containment (`overflow-x: clip`):
  - **Adaptive Portal Topbars (`.home-nav`, `.va-topbar`)**: `.home-nav` uses translucent midnight (`rgba(17, 18, 34, 0.90)` + `blur(10px)` scrolled; subtle borderless dark wash over hero) and switches smoothly to warm-sand frosted feathered chrome (`is-paper-nav`, `rgba(242, 235, 225, 0.96)` + `blur(8px)` + `14px` bottom fade + `#191923` ink + `#a63c5e` active bar) when scrolling over `#section-marques` (`厂牌.`); `#view-prototypes` (`.view-paper .va-topbar`) always uses that warm-sand frosted header while `#view-brands` / `#view-modshops` stay midnight frosted.
  - **Consistent Portal Navigation & Link Vocabulary**: `.home-nav-links` (`封面 | 原型 | 厂牌 | 改装点`) and `.va-tabs` (`速查 | 原型 | 厂牌 | 改装点`) share unified short labels; all three `.editorial-link` section links (`全部现实原型 →`, `全部厂牌档案 →`, `全部 14 家工坊 →`) include matching `→` motion affordances.
  - **Hero Collage Framing**: Five-panel imagery tuned for moody nocturnal coherence—no clipped foreground decals (`WARNING`) and no tonal dissonance behind the `VICE / INDEX` lockup.
  - **Mobile Filter Wrapping**: Multi-tab county filters (`.sub-utabs`) wrap (`flex-wrap: wrap`) on `<= 760px` so all 6 counties (`鲁莫科斯郡`, etc.) fit cleanly within `390px`.
  - **Desktop `#view-modshops` Balance**: Sticky left showcase includes county summary metadata beneath the postcard so the lower-left column stays visually anchored.
- **Lookup Workbench**: Locks outer viewport and scrolls inside `#appScroll` (`#f2ebe1` Paper Ground) beneath sticky `54px` `#appTopbar` (**breathable `#18182d` midnight indigo frost `rgba(24, 24, 45, 0.94)` + `blur(10px)`**, `#fff1dc` icons, `#ffb2c6` `VS ⁴` & docked search icon).
  - **Desktop (`>= 1100px`)**: Left brand/filter rail (`1px solid #cec3b8`), fluid catalog (4 cols / 2 cols) or data table on `#f2ebe1`, resizable `#faf7f1` elevated right detail inspector (`1px solid #cec3b8`). Floating utility docks anchor beneath the left rail.
  - **Tablet (`721px–1099px`)**: Drawer filters/detail (`#faf7f1`), scrollable `.table-wrap`.
  - **Mobile (`<= 720px`)**: Single-column header, 4-column swipeable brand rail, 2-column vehicle grid (`>= 14px` column gap), physics-baked `#faf7f1` bottom sheet.

### Spatial Rhythm & Structural Separation
- **4 / 8 Base Grid**: Structural padding, gaps, and margins follow `4`, `8`, `12`, `16`, `24`, `32`, `48px`.
- **Zone Boundary Rule**: Separate control rows from result headers with a `1px solid #dbd0c5` hairline or `>= 14px` spacing; `#vehiclePager` preserves `>= 8px` top padding clear of its top divider.
- **Multi-Column Card Alignment**: Flex-distributed cards pin expanded spec panels to the bottom (`margin-top: auto`) so divider baselines align cleanly.

### Named Rules
**The Non-Occluding Floating Bar & Non-Clipped CTA Rule.** Floating utility docks never cover card titles; mobile topbar CTAs animate strictly via `opacity` + `transform` with `overflow: visible`—never `max-width` + `overflow: hidden` slicing `-11deg` corners.

## Elevation & Depth

Depth follows a strict **three-tier hierarchy**:

- **Tier 0 — Flat Paper, Midnight Ledger & Hairlines (Default)**: Catalog cards, sidebar rails, chips, open list rows, mod-shop rows, and data tables carry `box-shadow: none`; hierarchy relies on dual-layer paper elevation (`#f2ebe1` ground vs `#faf7f1` focus) and subtle hairlines (`#dbd0c5` light / `rgba(255, 241, 220, 0.14)` dark).
- **Tier 1 — Unified Editorial Hard Offset Shadow (`2px 2px #c85277` or `3px 3px #c85277`)**: Reserved strictly for dismissible popovers, transient notices, and compare search triggers (`.toolbar-controls`, `.glossary-popover` tuned down to lightweight `1px solid #cec3b8` borders + compact `2px 2px #c85277`; `#vaHeroSearch` elevates via `#faf7f1` paper + `1px solid #cec3b8` with zero heavy black border or shadow). Note: Both Hero `#heroEntryTrigger` and scrolled topbar `.home-nav-right` entry CTA are **background-less and shadow-less**.
- **Tier 2 — Soft Overlay Scrim, Showcase Lift & Quiet Utility Float**: Centered modals (`#faf7f1` over `--compare-scrim`, `2px solid #c85277` top bar, `0 20px 52px rgba(25, 25, 35, .18)`), mobile bottom sheets (`#faf7f1`, `0 -10px 28px rgba(32, 22, 42, .13)`), Portal showcase frames (`#peelStage`, postcards with clean neutral `0 24px 60px -20px rgba(4, 5, 14, 0.85)` lift and zero colored halo glow), and `.floating-expand` (`rgba(250, 247, 241, 0.92)` + blur, `1px solid #cec3b8`, `0 4px 14px rgba(25, 25, 35, 0.10)`).

### Named Rules
**The Contextual Shadow & Zero-Glow Rule.** Inline tiles, Hero typographic prompt (`#heroEntryTrigger`), topbar `F · 速查 →` CTA, and tabs remain shadowless; `#vaHeroSearch` separates gently by elevating `#faf7f1` over `#f2ebe1`; compact popovers share restrained `#c85277` offset accents; and neither buttons, `#peelStage`, nor `.peel-blade` emit colored bloom glows.

## Shapes

- **Strict Dual-Zone Geometry**:
  - **Lookup Workbench**: Universal `0px` right-angle geometry across buttons, inputs, chips, cards, trays, meters, docks, drawers, modals, and the minimalist `#18182d` `#appTopbar`.
  - **Exhibition Portal**: Angular `VI` & `VICE / INDEX` hero geometry, **background-less typographic entry triggers (`按 F 进入 →` & `F · 速查 →` / `速查 →`)**, crisp `2px` `终极版` tags, `5px` postcard frames, and `6px` marque cards. Navigation links and topbar CTAs sit flat without brick wrappers.
- **Normalized Emblem Scale**: Marque/prototype emblems cap inside balanced `max-width` / `max-height` boxes with zero redundant corner watermarks.
- **Focus Geometry Parity**: `2px solid #c85277` on rectangular paper controls; `#ffb2c6` focus outlines on dark `#appTopbar` and midnight Portal controls.

## Components

Every UI element across **VICE INDEX** implements one of the **thirteen standard archetypes** below.

### 1. Primary Solid Actions (Workbench)
- **Standard**: `background: #18182d` (`--night-surface`), `color: #fff1dc`, `border: 0`, `border-radius: 0px`, `min-height: 44px`, `padding: 10px 18px`, `font-weight: 600`. Hover shifts to `#111222`; active compresses `scale(0.985)`.
- **Applies to**: Compare Picker `完成 · 开始对比`, Filter/Sort drawer `应用`, Empty-state primary reset CTA.

### 2. Inline Borderless Actions & Toggles
- **Standard**: Resting `background: transparent`, `border: 0`, `min-height: 38px` (`44px` mobile). Hover applies `#f7ebee` + `#a63c5e`. Active (`aria-pressed="true"` / `[open]`) applies `#f1dce1` + `#a63c5e` bold + `inset 0 -2px #c85277`.
- **Applies to**: Toolbar toggles (`价值`, `性能`, `显示`), `.floating-expand-btn`, ghost triggers (`筛选`, `排序`, `清除筛选`), drawer/modal header controls, text action links.

### 3. Destructive Actions
- **Standard**: Resting `color: #a13654`, `border: 1px solid transparent`; hover `#f6e0e6`; armed `background: #f6e0e6`, `border-color: #a13654`, `font-weight: 700`.
- **Applies to**: Compare modal `清空` / `确认清空`.

### 4. Standalone Outlined Controls
- **Standard**: `background: transparent` (or `#faf7f1` `<select>`), `1px solid #cec3b8` (grouped links) or `1px solid #8c858d` (standalone empty/form controls); hover `#f7ebee` + `#c85277` border + `#a63c5e` text.
- **Applies to**: Display popover `<select>`, empty-state secondary actions, Personal Drawer atlas links.

### 5. Stamped Status Chips, Mod-Shop Tags & Unified Tracker Badges
- **Standard**:
  - *Workbench Variant*: `#f7ebee` (`--surface-chip`), `#191923` text, `1px solid rgba(200, 82, 119, 0.24)`, `0px`, `30px` height, `#a63c5e` `×`, `::after` `>= 44px` tap target.
  - *Portal Dark Tag Variant (`.modshop-car-link`)*: `rgba(255, 241, 220, 0.08)` fill, `1px solid rgba(255, 241, 220, 0.16)`, `#fff1dc` text, `2px` radius, `padding: 5px 10px`. Hover shifts cleanly to `rgba(255, 178, 198, 0.14)` fill + `#ffb2c6` border.
  - *Table Tracker Tier Variant (`.tracker-chip`)*: Reuses existing hierarchy (`无`: transparent + `1px solid #cec3b8` + `#524f61`; `普通`: `#e6dcd0` + `#191923`; `高级`: `#f1dce1` + `#a63c5e`; `军用`: `#f6e0e6` + `#a13654`).
- **Applies to**: `#activeFilterChips`, `.history-chip`, `.modshop-car-link`, `.tracker-chip`.

### 6. Underline Tabs & Switches
- **Standard**: Transparent background, `border: 0`, **strictly single-hue 344° Flamingo underlines** (zero `--sunset-x` rainbow gradients).
  - *Workbench Light Variant*: `#524f61` → `#191923` hover → `#191923` bold + `2px solid #c85277`.
  - *Portal Dark Variant*: `rgba(255, 241, 220, 0.68)` → `#fff1dc` hover → `#fff1dc` bold + `2px solid #ffb2c6` (`--vice-rose-bright`), wrapping cleanly (`flex-wrap: wrap`) on `<= 760px` multi-tab filters.
- **Applies to**: Brand mode tabs, Compare switches, `.home-nav-link`, `.va-tab`, `.sub-utab`.

### 7. Selectable Tiles & Open List Rows
- **Grid Tile Variant**: Borderless transparent at rest; Hover `#f7ebee` + `#a63c5e`; Selected `#f1dce1` + `#a63c5e` + `inset 0 -2px #c85277`. (*Brand quick-rail, filters, sort choices.*)
- **Open List Row Variant**: `border-top: 1px solid #dbd0c5`; Hover `#f7ebee`; Selected `#f1dce1` + `inset 3px 0 #c85277`. (*Compare candidates, search rows, tables, `#view-prototypes` ledger rows.*)

### 8. Editorial Cards & Detail Panels
- **Catalog Card Standard**: Shadowless at rest on `#f2ebe1`; hover `inset 0 0 0 1.5px rgba(200, 82, 119, 0.56)` + `#a63c5e` title + `1.022` zoom; inspected `0 0 0 2px #c85277`; bottom-pinned metadata.
- **Transparent Metadata Panels**: `border-top: 1px solid #dbd0c5`, transparent surface.
- **Recessed Telemetry Tray**: `#e6dcd0`, `#18182d` bars on `#cec3b8` tracks (`#detailDrawer .spec-performance` only).

### 9. Search Inputs, Floating Surfaces & Signature Patterns
- **Hero Search Input (`#vaHeroSearch`)**: **Elevated `#faf7f1` warm-paper slot** (`0px` corners) over `#f2ebe1` ground—**eliminating glaring `#ffffff` and heavy black borders**—with `1px solid #cec3b8`, `#a63c5e` search icon, `#524f61` copy, and `#c85277` hover/focus border, spaced `>= 16px` beneath `VICE INDEX.`. Compare/overlay inputs use `#faf7f1` + `1px solid #cec3b8` / `#c85277`.
- **Docked Topbar Search (`#appTopbar.s1-docked`)**: Compact recessed dark-indigo slot centered inside the `#18182d` topbar (`rgba(255, 241, 220, 0.08)` fill + `1px solid rgba(255, 241, 220, 0.16)`, `#ffb2c6` search icon, `#fff1dc` text)—zero `-11deg` skew, zero rose shadow, and never swallowing `[VS]` / `[=]` icons.
- **Quiet Utility Dock & Feathered Sticky Chrome**: `.floating-expand` uses `rgba(250, 247, 241, 0.92)` + `blur(8px)` + `1px solid #cec3b8` + `0 4px 14px rgba(25, 25, 35, 0.10)` (`44×44px` icon pair). Sticky drawer footers (`#vehiclePager`, `.filter-drawer-foot`) extend a `14px` upward feathered fade (`transparent -> rgba(250, 247, 241, 0.96)` + `blur(8px)`) above their action row inside `#faf7f1` drawers.
- **Popovers, Drawers & Peel Comparator**: `#faf7f1` overlays with `1px solid #cec3b8` & lightweight `2px 2px #c85277` popover accents; `peelStage` with neutral dark shadow and crisp `2px` `#fff1dc` divider blade (zero purple `#6066c4` or pink bloom glow).

### 10. Portal Entry Prompt & Scrolled Topbar CTA (`#heroEntryTrigger`, `.home-nav-right .home-nav-entry`)
- **Hero Typographic Prompt (`#heroEntryTrigger`)**: Completely **background-less and borderless** across **both Desktop and Mobile** with identical copy **`按 F 进入 →`**, resting directly over `.hero-sculptural-title::before`'s midnight scrim (`>= 44px` tap target).
  - *Typography*: `按`, `进入`, and `→` in `#fff1dc` (`14px`, `font-weight: 600`, `letter-spacing: 0.14em`); key `F` in **`#ffb2c6`** (`Barlow Condensed 800`, `20px–22px`, optically balanced above baseline).
  - *Motion & Keyboard Affordance*: Subtle restrained `→` horizontal breathing motion (`0 -> 4px -> 0`) signals interactivity at rest (`prefers-reduced-motion` safe); hover, press, and real Hero `F` keypress (`KeyF`) flash `F` with crisp scale (`1.12 -> 0.94`) and slide `→` `+6px` right.
  - *Title-Anchored Cross-View Handoff (`morphHomeToLookup` / `morphLookupToHome`)*: Clicking `#heroEntryTrigger` or pressing `F` fades out `按 F 进入 →` cleanly (`0–130ms`) with **zero `searchGroup` white-box flash**, flies/recolors the shared `VICE INDEX` title into `#vaIntro h1` alongside the `#111222` → `#f2ebe1` backdrop curtain, and floats in the `雷奥奈达公路志` kicker + elevated `#faf7f1` `#vaHeroSearch` (`120–380ms`; symmetric reverse on return).
- **Borderless Scrolled Topbar Entry CTA (`.home-nav-right .home-nav-entry`)**: Replaces the heavy `-11deg` cream brick (`进入速查`) with matching background-less typography (`min-height: 44px`, zero skew, zero hard shadow): **`F · 速查 →`** on Desktop (`>= 761px`, highlighting `F` in `#ffb2c6` on dark / `#a63c5e` on paper) and compact **`速查 →`** on Mobile (`<= 760px`), preserving visual balance across narrow `390px` viewports and adapting automatically when `.home-nav.is-paper-nav` is active.

### 11. Dual-World Header Architecture (`.home-nav`, `.va-topbar`, `#appTopbar`)
- **Portal Headers (`.home-nav`, `.va-topbar`)**: Dark portal bars (`#view-home`, `#view-brands`, `#view-modshops`) use `54px–56px` translucent midnight frost (`rgba(17, 18, 34, 0.90)` + `blur(10px)` scrolled; borderless subtle wash on hero) with `#fff1dc` `VI` SVG, `#ffb2c6` `2px` active underline, and flat `F · 速查 →` / `速查 →` CTA; **warm-paper portal chrome (`#homeNav.is-paper-nav` over `#section-marques` and `.view-paper .va-topbar` on `#view-prototypes`)** uses warm-sand frosted feathered chrome (`rgba(242, 235, 225, 0.96)` + `blur(8px)` + `14px` downward `mask-image` fade, `#191923` `--nav-ink`, `#a63c5e` underline).
- **Lookup Workbench Header (`#appTopbar`)**: `52px–54px` breathable **Midnight Indigo frosted bar (`rgba(24, 24, 45, 0.94)` + `blur(10px)` matching `--night-surface` `#18182d` / Rockstar `#151628`)**, zero `-11deg` cream skewed bricks, compact **`34×26px` `#fff1dc` `VI`** SVG, `#fff1dc` slim 2px-stroke `[VS]` / `[=]` icons with **borderless `#ffb2c6` superscript compare digit (`VS ⁴`, transparent background, zero square pill box)**, recessed dark-indigo docked search (`s1-docked`), and flat lightweight E01 dock/flight carriers (`app.js` `.e01-dock`, `search-overlay.js` `.e01-flight`) with zero `-11deg` skewed cream plates.

### 12. Portal Poster Marque Tiles (`#section-marques`, `#view-brands`)
- **Standard**: Quarantined **Vice Marque Spectrum** plates (`#4c5fca`, `#813dbb`, `#cc46a0` + `#fff1dc`; `#f76685`, `#ff885f`, `#ffa948` + `#191923`). Single centered optically capped emblem, zero corner watermark clutter, zero same-hue SVG invisibility, and single non-duplicated monogram labels when no SVG exists.

### 13. Portal Directory & Mod-Shop Rows (`#view-prototypes`, `#view-modshops`)
- **Standard**: `#view-prototypes` (`#f2ebe1` ground) uses open hairline ledger rows (`#dbd0c5`) + `#faf7f1` search input, collapsing the logo gutter cleanly when no SVG exists (`Name | Name` eliminated); `#view-modshops` keeps balanced two-column desktop alignment, wraps all 6 county tabs (`#ffb2c6` active bar) inside `390px`, uses `#ffb2c6` regional domain labels, and styles shop titles with `#fff1dc` / `#c85277` `终极版` tags + Archetype 5 Dark Tag chips.

## Do's and Don'ts

### Do:
- **Do** route every UI accent across Portal and Workbench through the **3-step 344° GTA 6 Flamingo Pink ramp (`#a63c5e` / `#c85277` / `#ffb2c6`)** and unified **Midnight Indigo + Dual-Layer Warm Paper palette**.
- **Do** use **`#18182d` translucent midnight frost (`rgba(24, 24, 45, 0.94)`)** on `#appTopbar` with slim `#fff1dc` `VI` / `[VS]` / `[=]` icons, borderless **`#ffb2c6` `VS ⁴` superscript**, and recessed dark-indigo `s1-docked` search (while `#homeNav.is-paper-nav` and `.view-paper .va-topbar` use `#f2ebe1` feathered frosted chrome with `--nav-ink: #191923`).
- **Do** separate Figure & Ground with **`#f2ebe1` Paper Ground** (vehicle grids, prototype rows, search overlay) vs **`#faf7f1` Elevated Focus Paper** (`#vaHeroSearch`, `#detailDrawer`, `#filterDrawer`, `#sortDrawer`, `#compareModalBackdrop`, `#personalDrawer`) and `#e6dcd0` recessed trays—eliminating cold `#ffffff` search inputs and `#e8ded1` over-darkened clay.
- **Do** unify Entry & Portal Links around background-less typography (`按 F 进入 →` identically on Desktop/Mobile Hero + `KeyF`, `F · 速查 →` / `速查 →` on scrolled topbar, `→` on all three `.editorial-link` section headers, unified `速查 | 原型 | 厂牌 | 改装点` tabs) and strip `-11deg` skewed cream plates from `e01-dock` / `e01-flight` carriers, transitioning via Title-Anchored Handoff (`雷奥奈达公路志` kicker isolated to Lookup `#vaIntro`, zero Chinese clutter on Portal/`<title>`).
- **Do** execute the Hero **`VICE / INDEX`** lockup from the exact topbar `VI` SVG geometry (`#ffb2c6` upper `VICE` tier + `#fff1dc` lower `I`-base + flush-right `NDEX`) over a dark radial scrim and moody nocturnal vehicle photography.
- **Do** map `.tracker-chip` tiers onto unified neutral/blush/loss tokens (`#cec3b8` / `#e6dcd0` / `#f1dce1` / `#f6e0e6`), enforce dark `#191923` text on warm marque swatches, and keep kickers `>= 11px`.
- **Do** animate via `transform`, `opacity`, and `clip-path`, keep `>= 44×44px` mobile hit targets, and honor `prefers-reduced-motion`.

### Don't:
- **Don't** put `-11deg` skewed cream bricks inside `#appTopbar`, `.home-nav-right`, `.e01-dock`, or `.e01-flight`, use cold `#ffffff` on `#vaHeroSearch`, or leave `--rose-corner-light` water-stain glows behind light headers/pages.
- **Don't** wash out `#appTopbar` into flat white `#faf7f1` with chunky black blocks or paint opaque `#111222` headers across `.band-marques` / `#view-prototypes`.
- **Don't** darken `#paper-ground` down to muddy `#e8ded1` (`0.740` luminance), which collapses `#e2dad6`/`#d9d2d1` hairlines and selection washes.
- **Don't** wrap `#resultCompareCount` in a solid box, add `雷奥奈达公路志` to `<title>` or Portal cover, or run the legacy `searchGroup` white-box morph from `#heroEntryTrigger`.
- **Don't** leak Marque Spectrum hues (`#f76685`, `#cc46a0`, `#ffa948`) onto UI chrome or keep retired violet-rose drift (`#8e4776` / `#b45b94` / `#cb7fb0`, `#f3eaf0` / `#e9dfe6`, `#eee8e3`, `#3b3943`).
- **Don't** stretch `NDEX` horizontally inside the `VICE / INDEX` SVG or allow bright red/gray photo hotspots under `#ffb2c6` typography.

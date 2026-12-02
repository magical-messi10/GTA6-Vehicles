---
name: GTA 6 Vehicle Index (GTA6 车辆速查)
description: Dual-world Vice City editorial design system uniting a crisp twilight exhibition portal with a razor-sharp warm-paper automotive archive.
colors:
  vice-rose: "#b45b94"
  vice-rose-ink: "#8e4776"
  vice-coral: "#f76685"
  vice-tangerine: "#ff885f"
  vice-amber: "#ffa948"
  vice-dusk: "#4c5fca"
  vice-orchid: "#813dbb"
  vice-flamingo: "#cc46a0"
  paper-canvas: "#faf7f1"
  paper-cream: "#fff1dc"
  paper-ivory: "#fffaf4"
  surface-wash: "#e9dfe6"
  surface-chip: "#f3eaf0"
  surface-hover: "#f4edf2"
  surface-inset: "#eee8e3"
  surface-neutral-tint: "#ebe6e4"
  surface-dark: "#3b3943"
  photo-fallback: "#e9e5e5"
  night-canvas: "#0c0d1b"
  night-elevated: "#111222"
  night-surface: "#18182d"
  ink-primary: "#191923"
  ink-muted: "#524f61"
  ink-subtle: "#5c586b"
  ink-disabled: "#706b7c"
  mist-ink: "#c4c2e6"
  line-hairline: "#e2dad6"
  line-structural: "#d9d2d1"
  line-muted: "#bdb4b7"
  line-control: "#8c858d"
  hud-accent: "#dca9c9"
  hud-track: "#706a78"
  gain-ink: "#1d6f42"
  gain-wash: "#dcefe3"
  loss-ink: "#a13654"
  loss-wash: "#f6e0e6"
  tracker-none: "#24744a"
  tracker-normal: "#365f96"
  tracker-high: "#944e10"
  tracker-mil: "#aa234a"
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
    backgroundColor: "{colors.surface-dark}"
    textColor: "{colors.paper-cream}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "10px 18px"
    height: "44px"
  portal-cta-skewed:
    backgroundColor: "{colors.paper-cream}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 26px"
    height: "48px"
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

# Design System: GTA 6 Vehicle Index (GTA6 车辆速查)

## Overview

**Creative North Star: "The Vice City Automotive Dossier"**

GTA 6 Vehicle Index unites two complementary visual worlds under one disciplined editorial grammar: a **Vice City Night Portal** for high-impact discovery (clean five-panel cover collages, marque poster walls, prototype split-comparators, mod-shop directories) and a **Warm-Paper Automotive Archive** for high-frequency utility (vehicle search, multi-axis filtering, telemetry inspection, and baseline-anchored comparison).

Rather than decorating chrome with synthetic multi-color gradient borders or inventing per-screen card styles, every element across both worlds derives from a single set of **surface tiers**, **crisp single-hue accents**, **contrast polarity rules**, and **component archetypes**. Resting surfaces stay breathable and editorial—deep midnight obsidian (`#0c0d1b` / `#111222`) in the Night Portal and warm archival paper (`#faf7f1`) in the Archive—while multi-stop sunset tones belong strictly to curated marque swatches and hero artwork, never to navigation lines, outlines, glowing shadows, or typographic wordmarks.

**Key Characteristics:**
- **Dual-World Continuity**: The Night Portal (`#0c0d1b` / `#111222`) and Warm-Paper Archive (`#faf7f1`) share condensed display typography (`Barlow Condensed`), solid cream identity marks (`#fff1dc`), deep charcoal ink (`#191923`), and crisp rose/coral single-hue accents (`#b45b94`, `#8e4776`, `#f76685`).
- **Crisp Ink Over Synth Chrome**: Zero rainbow gradient hairlines, zero multi-stop text fills, and zero blurred neon halo glows on frames, buttons, or dividers; interactive hierarchy comes from solid cream-and-coral skewed plates (`-11deg`) on dark surfaces and hard rose offset blocks on warm paper.
- **Role-Driven Surfaces**: Every surface, tint, and border maps to a semantic state—never generic gray fills on resting controls or white SaaS wireframe boxes on catalog rows.
- **Archetype Consistency**: All buttons, toggles, tags, tiles, lists, and cards across both Portal and Workbench belong to one of thirteen explicit component archetypes with uniform hover, active, focus, and disabled behavior.
- **Compositor-First Motion**: Hardware-composited transforms, opacity, and clip-paths govern all transitions, paired with native physics-baked mobile sheets and full reduced-motion visibility.

## Colors

The color system separates **Surface Layers**, **Ink Hierarchy**, **Line Hierarchy**, and **Accent / Semantic Spectrum**, ensuring every visual decision across both Portal and Workbench is predictable and WCAG AA compliant.

### Primary
- **Vice Rose** (`#b45b94`): Structural accent for active underlines (`2px`), active card outlines, focus rings on light surfaces, and floating offset shadows. Never used for small body/label text (4.04:1 on warm paper).
- **Vice Rose Ink** (`#8e4776`): Text-grade editorial magenta for highlighted labels, active toggle text, table column headings, and economic sell/reference values (5.93:1 on paper; 4.88:1 on wash; 5.38:1 on chip tint).
- **Vice Coral** (`#f76685`): High-impact portal accent for skewed CTA hard offset shadows (`3px 3px 0 #f76685` / `4px 4px 0 #f76685`), focused tab rules on dark topbars, and solid marque tile fills paired strictly with `#191923` ink (`5.97:1`).

### Secondary
- **Surface Dark** (`#3b3943`): Solid anchor for the Workbench persistent top bar, Workbench primary solid buttons, telemetry meter fills, and toast notifications—paired with **Paper Cream** (`#fff1dc`, 10.19:1) or **HUD Accent** (`#dca9c9`, 5.70:1).
- **Vice Marque Spectrum**:
  - Cool swatches (`#4c5fca` Dusk, `#813dbb` Orchid, `#cc46a0` Flamingo): Paired with **Paper Ivory** (`#fffaf4`, `5.33:1` / `6.10:1` / `4.09:1` large display).
  - Warm swatches (`#f76685` Coral, `#ff885f` Tangerine, `#ffa948` Amber): Paired strictly with **Ink Primary** (`#191923`, `5.97:1` / `7.42:1` / `9.15:1`).

### Tertiary & Semantic
- **Telemetry Gain** (`#1d6f42` ink / `#dcefe3` wash) & **Telemetry Loss** (`#a13654` ink / `#f6e0e6` wash): Directional metric deltas (`+`/`-`) and destructive/clear action states.
- **Neutral Delta** (`#524f61` ink / `#ebe6e4` `--surface-neutral-tint`): Unchanged comparison metric badge.
- **Tracker Tier Palette**: **None** (`#24744a`), **Normal** (`#365f96`), **High** (`#944e10`), and **Military** (`#aa234a`).

### Neutral
- **Canvas Layer**: **Paper Canvas** (`#faf7f1`) for Workbench, drawers, modals, and Editorial Archive surfaces (`--photo-fallback: #e9e5e5` when media is absent); **Night Canvas** (`#0c0d1b`), **Night Elevated** (`#111222`), and **Night Surface** (`#18182d`) for Portal exhibition shells.
- **Light Ink Tokens on Dark Grounds**: **Paper Cream** (`#fff1dc`) for top-level identity emblems (`VI`), hero headlines, and primary dark-ground labels; **Paper Ivory** (`#fffaf4`) for cool marque typography; **Mist Ink** (`#c4c2e6`) for secondary captions on midnight bands.
- **Interactive & Recessed Tint Layer**:
  - **Surface Hover** (`#f4edf2`): Subtle desktop pointer hover tint on paper; always paired with text or accent color shift (`#8e4776` / `#b45b94`).
  - **Surface Chip** (`#f3eaf0`): Soft rose-paper wash for stamped status tags and history chips.
  - **Surface Wash** (`#e9dfe6`): Active/selected state fill for toggles, filter tiles, and selected list rows.
  - **Surface Inset** (`#eee8e3`): Recessed warm-sand tray reserved exclusively for the detail-sheet performance telemetry panel (`#detailDrawer .spec-performance`), creating gentle figure-ground separation from surrounding metadata (`14.35:1` ink contrast; `9.33:1` bar fill contrast).
- **Ink Hierarchy**: **Ink Primary** (`#191923`, 16.30:1), **Ink Muted** (`#524f61`, 7.41:1), **Ink Subtle** (`#5c586b`), and **Ink Disabled** (`#706b7c`, 4.81:1). All legible paper-surface copy remains `#5c586b` or darker.
- **Line Hierarchy**:
  - **Line Hairline** (`#e2dad6` on light / `rgba(255, 241, 220, 0.14)` on dark): Internal card dividers, section separators, expanded panel top rules, Portal topbar bottom edges, and open list row dividers.
  - **Line Structural** (`#d9d2d1` on light / `rgba(255, 241, 220, 0.22)` on dark): Split-pane borders, modal/table frames, dashed empty slots, utility float borders, and secondary navigation tiles.
  - **Line Muted** (`#bdb4b7`): Non-text chrome grips, thin scrollbar thumbs, and inactive pagination dash tracks.
  - **Line Control** (`#8c858d`, 3.35:1): High-contrast boundary reserved exclusively for standalone form controls (`<select>`) and isolated empty-state buttons.

### Named Rules
**The Solid-Emblem & Single-Hue Chrome Rule.** Never paint UI structural lines (`border-image`), navigation underlines, drag dividers, footer accent bars, or typographic `VI` emblems (`.hero-vi-numeral`, `.morph-vi-clone`) with multi-stop `--sunset-*` rainbow gradients. Topbar dividers use subtle cream hairlines (`rgba(255, 241, 220, 0.14)`), active tabs use crisp single-color `2px` underlines (`#f76685` or `#fff1dc`), and all `VI` + `VEHICLE INDEX` identity marks stay unified in solid `#fff1dc` (`--cream`) / `#fffaf4`.

**The Ink-First Rose Rule.** Reserve `#b45b94` strictly for strokes, rules, shadows, and focus rings on warm paper; use `#8e4776` whenever magenta carries readable text.

**The Meaningful-Surface Rule.** Every background tint carries one unambiguous state: `#faf7f1` at rest, `#f4edf2` on hover, `#f3eaf0` for stamped tags, `#e9dfe6` for active selection, `#eee8e3` exclusively for the detail-sheet telemetry tray, and `#3b3943` for high-priority dark anchors. Never paint resting controls, note pads, or nested metadata boxes with neutral gray fills (`#f0e9e6`, `#f5f0eb`), and never skin directory subpages (`#view-prototypes`) as bare `#ffffff` `1px`-bordered SaaS cards when an open hairline ledger or cohesive editorial surface belongs there.

**The Portal Polarity & Artwork Separation Rule.** Coral and warm swatches (`#f76685`, `#ff885f`, `#ffa948`) strictly pair with dark `#191923` ink (never white `#fffaf4` on `#f76685`, which drops to `2.81:1`). Cool swatches (`#4c5fca`, `#813dbb`, `#cc46a0`) pair with `#fffaf4` ink and resolve dark-ink brand marks to dark-background artwork (`--art-dark`). Whenever a brand artwork's dominant hue clashes with its tile background (e.g., crimson marks on coral `#f76685` or cyan marks on indigo `#4c5fca`), shift the tile swatch polarity or place the mark on a contrasting dark/cream treatment (`>= 3:1` graphical contrast) so no emblem vanishes into its card.

## Typography

**Display Font:** `Barlow Condensed` (weights 600, 700, 800; self-hosted WOFF2) with `Noto Sans SC` fallback.
**Body Font:** `Outfit` (weights 400–700 variable WOFF2) paired with `Noto Sans SC` (`PingFang SC`, `Microsoft YaHei`, `system-ui`).

**Character:** Ultra-condensed magazine display type (`Barlow Condensed`) delivers racing-poster authority and tabular numeric clarity, balanced by geometric sans (`Outfit` + `Noto Sans SC`) across bilingual vehicle titles, real-world prototypes, and comparison tables.

### Hierarchy
- **Display** (`800`, `clamp(36px, 9vw, 57px)` workbench / `clamp(68px, 13vw, 174px)` hero numeral, `line-height: 0.90–0.96`, `letter-spacing: 0.015em`): Portal hero lockups, subpage titles, and workbench hero headings.
- **Headline** (`700–800`, `24px`, `line-height: 1.05`, `letter-spacing: 0.02em`): Section titles, brand group headers, and modal titles.
- **Title** (`700`, `16px` desktop / `13px` mobile dense grid, `line-height: 1.25`, `letter-spacing: -0.015em`): Vehicle card titles, mod-shop titles, and search result titles.
- **Body** (`400–500`, `14px` desktop / `16px` focused mobile inputs, `line-height: 1.5`): Prototype cross-references, notes, mod-shop descriptions, and glossary copy.
- **Label** (`600–750`, `11.5px–13.5px`, `letter-spacing: 0.02em–0.16em`): Uppercase kickers (`>= 11px`, `0.14em–0.16em`), filter tabs, toolbar actions, and table axis labels.

### Named Rules
**The Unified Condensed Display & Zero-Overlap Lockup Rule.** Every display headline across both Portal and Workbench uses `Barlow Condensed` with solid `#fff1dc` (`--cream`) or `#191923` ink—guaranteeing zero typeface or color snapping across morph transitions. Hero `VI` and `VEHICLE INDEX` maintain explicit vertical clearance without baseline collision, supported by a subtle dark radial vignette behind the lockup rather than multi-color text gradients.

**The Single-Mention Data Rule.** Across Portal poster cards and prototype directory rows, never duplicate identical brand strings more than once per visual tier (no stacked triple uppercase/lowercase/translation echoes on fallback marque cards, and no `Name | Name` stutter across an empty logo column and adjacent heading).

## Layout

The application runs on an isolated **Dual-Scroll Architecture** across two primary breakpoints (`720px`/`760px` mobile threshold and `1080px`/`1100px` desktop split-pane threshold):

- **Exhibition Portal**: Uses native window scrolling with fluid gutters (`clamp(16px, 3.6vw, 54px)`), balanced vertical chapter spacing, and clean horizontal containment (`overflow-x: clip`):
  - **Fixed/Sticky Topbars (`.home-nav`, `.va-topbar`)**: Opaque-dense midnight backing (`rgba(12, 13, 27, 0.94)`) when scrolled past Hero so underlying text never bleeds through; desktop/mobile navigation stays cleanly separated from right-side primary CTAs without squeezing gaps or wrapping off-edge.
  - **Hero Composition**: Five-panel cover framing must preserve legible foreground signage (never cropping decals like `WARNING` awkwardly at panel seams) and keep consistent tonal temperature across panels.
  - **Mobile Filter Containment**: Multi-item horizontal tabs (e.g., `#view-modshops` `.sub-utabs`) wrap onto cleanly spaced rows or fit comfortably within `390px` viewports—never silently clipping the trailing item (`鲁莫科斯郡`) outside screen bounds.
  - **Desktop Two-Column Balance (`#view-modshops`)**: Pair sticky left regional context with a summary block or balanced vertical alignment so the lower-left quadrant never collapses into a blank `600px` void.
- **Lookup Workbench**: Locks outer viewport and scrolls inside an inner container beneath a sticky `58px` topbar (`--nav-inset` + `env(safe-area-inset-top)`).
  - **Desktop (`>= 1100px`)**: Three-region split workbench: sticky left brand/filter rail (`1px solid #d9d2d1` right divider), fluid center catalog (4 columns when inspector is closed; 2 columns when inspector is docked) or full-width data table, and resizable right detail inspector (`1px solid #d9d2d1` left divider). Floating utility docks anchor beneath the left rail so active card columns stay unobstructed.
  - **Tablet (`721px–1099px`)**: Collapses sidebar filters into top/drawer controls; detail view opens as a side/modal drawer; data table remains accessible via horizontal-scrolling `.table-wrap`.
  - **Mobile (`<= 720px`)**: Single-column header, 4-column swipeable brand rail (`4` visible per page), and 2-column vehicle card grid (`>= 14px` column gap). Detail view opens as a spring-physics bottom sheet with native vertical scroll handoff.

### Spatial Rhythm & Structural Separation
- **4 / 8 Base Grid**: Structural padding, gaps, and margins follow `4`, `8`, `12`, `16`, `24`, `32`, `48px`.
- **Zone Boundary Rule**: When control rows (toolbar or active filter chips) sit directly above a result group header, separate the control zone from the result zone with a `1px solid #e2dad6` hairline divider or `>= 14px` top spacing; detail pagers (`#vehiclePager`) maintain `>= 8px` top padding clear of their divider rule.
- **Multi-Column Card Alignment**: Side-by-side grid cards use vertical flex distribution with expanded spec panels anchored at the bottom (`margin-top: auto`), keeping divider baselines aligned regardless of prototype line count, with enough horizontal gutter (`>= 14px`) to prevent cross-column reading bleed.

### Named Rules
**The Non-Occluding Floating Bar & Non-Clipped Drawer Rule.** Floating utility controls never overlap active card text or columns; on desktop split-pane views they dock beneath the left sidebar rail, and on mobile they use a compact icon-only footprint (`~88–92px` wide) tucked to the trailing edge. Animated topbar CTAs enter exclusively via `opacity` + `transform` (`translateX` / `scale`), never `max-width` + `overflow: hidden` that slices skewed plate corners.

## Elevation & Depth

Depth follows a strict **three-tier hierarchy**:

- **Tier 0 — Flat Paper, Midnight Ledger & Hairlines (Default)**: Catalog cards, sidebar rails, chips, open list rows, mod-shop rows, and data tables carry `box-shadow: none`; hierarchy relies on typography, `#faf7f1`/`#e9dfe6`/`#eee8e3` or `#0c0d1b`/`#18182d` tonal states, and crisp hairline dividers (`#e2dad6` / `rgba(255, 241, 220, 0.14)`).
- **Tier 1 — Editorial Floating Hard Shadow (`3px 3px` or `4px 4px` with solid border contrast)**: Reserved strictly for focal Workbench search triggers (`#b45b94` shadow + `1.5px solid #191923`), dismissible popovers, transient toasts, and **Portal Primary Skewed CTAs** (`#fff1dc` plate + `3px 3px 0 #f76685` / `4px 4px 0 #f76685`). Never duplicate this elevated brick styling onto active Portal navigation links.
- **Tier 2 — Soft Overlay Scrim, Showcase Lift & Quiet Utility Float**: Centered modals use `--compare-scrim` (`#19192355`), `2px solid #b45b94` top accent border, and `0 20px 52px rgba(25, 25, 35, .18)`; mobile bottom sheets use `0 -10px 28px rgba(32, 22, 42, .13)`; Portal showcase frames (`#peelStage`, `.official-pc-frame`) use clean neutral deep-night drop shadows (`0 24px 60px -20px rgba(4, 5, 14, 0.85)`) with zero colored ambient halo glow (`#6066c4` / blurred coral haze); persistent content-overlay utility docks (`.floating-expand`) use translucent warm paper (`rgba(250, 247, 241, 0.90)` + `backdrop-filter: blur(8px)`), `1px solid #d9d2d1`, and quiet soft lift (`0 4px 14px rgba(25, 25, 35, 0.10)`).

### Named Rules
**The Contextual Shadow & Zero-Glow Rule.** Inline catalog items, filter tiles, navigation tabs, and table cells remain shadowless; search bars, active/dismissible popovers, and primary Portal CTAs carry crisp hard offset shadows; persistent floating controls sitting over scrolling photography use quiet Tier 2 soft lift; and neither Portal buttons, prototype frames, nor drag blades emit fuzzy colored bloom glows.

## Shapes

- **Strict Dual-Zone Geometry**:
  - **Lookup Workbench**: Universal `0px` right-angle geometry (`border-radius: 0px; clip-path: none`) across every button, toggle, chip, input, card, image frame, telemetry tray, meter, scrollbar thumb, floating dock, drawer, and modal.
  - **Exhibition Portal**: `-11deg` skewed Primary CTAs and `2px` ultimate tags, alongside `5px` postcard frames and `6px` marque poster cards. Topbar text links sit flat or inline without competing `-11deg` brick wrappers.
- **Normalized Emblem Scale & Clean Frames**: Across marque walls and prototype rows, SVG/bitmap brand emblems fit inside a balanced optical bounding box (`max-width` + `max-height` capped proportionally) and use unified vector contrast—no giant overscaled badges next to hairline emblems, no redundant cropped watermark behind every card logo, and no dull muddy borders around regional postcards.
- **Media Aspect Ratio**: Vehicle thumbnails standardize on `16:9` with `object-fit: cover` over `--photo-top` tinted backdrops (`object-fit: contain` reserved for legacy non-studio screenshots).
- **Focus Geometry Parity**: Focus indicators match the silhouette of their host—standard `0px` controls use a `2px solid #b45b94` outline (`2px`–`4px` offset on light paper); `-11deg` skewed plates on the dark Portal render their crisp `#fff1dc` focus outline along the skewed plate itself.

## Components

Every UI element across both the Lookup Workbench and Exhibition Portal must implement one of the **thirteen standard archetypes** below. Do not invent ad-hoc gradient strokes, glowing ghost buttons, or one-off wireframe borders outside these archetypes.

### 1. Primary Solid Actions (Workbench)
- **Standard**: `background: #3b3943`, `color: #fff1dc`, `border: 0`, `border-radius: 0px`, `min-height: 44px`, `padding: 10px 18px`, `font-weight: 600`. Hover darkens surface; active compresses `scale(0.985)`.
- **Applies to**: All Workbench primary commit/apply actions—Compare Picker `完成 · 开始对比`, Filter/Sort drawer `应用`, Empty-state primary reset CTA.

### 2. Inline Borderless Actions & Toggles
- **Standard**: Resting `background: transparent`, `border: 0`, `min-height: 38px` (`44px` on mobile touch targets). Hover applies `#f4edf2` + `#8e4776` text (never recoloring internal structural dividers pink). Stateful toggles when active (`aria-pressed="true"` / `aria-expanded="true"` / `[open]`) apply `#e9dfe6` wash + `#8e4776` bold text + `inset 0 -2px #b45b94`.
- **Applies to**: Toolbar toggles (`价值`, `性能`, `显示` summary), floating dock buttons (`.floating-expand-btn` inside the Tier 2 container), Ghost query triggers (`筛选`, `排序`, `清除筛选`), Modal header toggle (`继续选车`), Drawer header actions (`收藏`, `对比`, `×` close, `‹ / ›` pager), Text action links.

### 3. Destructive Actions
- **Standard**: Resting `background: transparent`, `color: #a13654`, `border: 1px solid transparent`. Hover tints `#f6e0e6`. Armed/confirming state applies `background: #f6e0e6`, `border-color: #a13654`, `font-weight: 700`.
- **Applies to**: All destructive clear/reset actions requiring error prevention (Compare modal `清空` / `确认清空`).

### 4. Standalone Outlined Controls
- **Standard**: Reserved strictly for controls that stand alone outside a toolbar or list container. `background: transparent` (or `#ffffff` for native `<select>`), `1px solid #d9d2d1` for grouped navigation links or `1px solid #8c858d` for isolated empty-state/form controls. Hover shifts to `#f4edf2` + `#b45b94` border + `#8e4776` text.
- **Applies to**: Native `<select>` controls inside display popovers, isolated Empty-State secondary buttons, Personal Drawer subpage links (`厂牌` / `现实原型` / `改装点`).

### 5. Stamped Status Chips & Interactive Mod-Shop Tags
- **Standard**:
  - *Workbench Variant*: `background: #f3eaf0` (`--surface-chip`), `color: #191923`, optional ultra-soft `1px solid rgba(180, 91, 148, 0.22)` edge, `0px` corners, compact `30px–32px` visual height, `×` icon in `#8e4776`. Hover shifts to `#e9dfe6` + `#8e4776`. Multi-row containers enforce `row-gap >= 12px` with `::after` vertical expansion (`inset: -7px 0`) for non-overlapping `>= 44px` touch targets.
  - *Portal Dark Tag Variant (`.modshop-car-link`)*: `background: rgba(255, 241, 220, 0.08)`, `1px solid rgba(255, 241, 220, 0.16)`, `color: #fff1dc`, `border-radius: 2px`, `padding: 5px 10px`—replacing bare raw-HTML bottom underlines. Hover shifts to `rgba(255, 169, 72, 0.16)` + `#ffa948` border.
- **Applies to**: Active filter chips (`#activeFilterChips`), Search Overlay history chips (`.history-chip`), Mod-shop vehicle chips (`.modshop-car-link`).

### 6. Underline Tabs & Switches
- **Standard**: `background: transparent` in all states, `border: 0`, **strictly single-hue active underlines** (zero multi-stop `--sunset-x` rainbow strips).
  - *Workbench Light Variant*: Inactive uses `#5c586b`; hover shifts text to `#191923`; active applies `#191923` bold text + `2px solid #b45b94` bottom bar.
  - *Portal Dark Variant*: Inactive uses `rgba(255, 241, 220, 0.68)` (`rgba(196, 194, 230, 0.72)` on county filters); hover shifts to `#fff1dc`; active applies `#fff1dc` bold text + `2px solid #f76685` (or `#fff1dc` on dark headers) bottom bar (`transform: scaleX()`). On mobile `<= 760px`, multi-tab filters wrap cleanly (`flex-wrap: wrap`) so zero items ever clip off-edge.
- **Applies to**: Brand mode tabs (`游戏品牌` / `现实品牌`), Compare modal switches (`只看差异项` / `突出最优值`), Portal Homepage nav links (`.home-nav-link`), Portal Subpage nav tabs (`.va-tab`), and Mod-shop county filters (`.sub-utab`).

### 7. Selectable Tiles & Open List Rows
Never surround stacked options with 4-sided dark `#8c858d` borders. Choose the spatial variant matching layout orientation:
- **Grid Tile Variant**: `background: transparent`, `border: 0` at rest; Hover `#f4edf2` + `#8e4776`; Selected (`aria-pressed="true"` / `:checked`) applies `#e9dfe6` + `#8e4776` + `inset 0 -2px #b45b94`.
  - *Applies to*: Brand quick-rail tiles, Sidebar filter options, Filter drawer pills, Sort drawer radio blocks, Desktop view switchers.
- **Open List Row Variant**: `background: transparent`, `border: 0`, `border-top: 1px solid #e2dad6` (`border-bottom` on last row); Hover `#f4edf2`; Selected applies `#e9dfe6` + `inset 3px 0 #b45b94`.
  - *Applies to*: Compare Picker candidate rows (`#compareCandidates`), Search Overlay result rows (`.search-row`), Data Table rows (`.rank-table`, `.compare-table`), Prototype archive rows on light backgrounds.

### 8. Editorial Cards & Detail Panels
- **Catalog Card Standard**: `background: transparent`, `border: 0`, `box-shadow: none` at rest. Desktop hover applies `inset 0 0 0 1.5px rgba(180, 91, 148, 0.56)` on `.card-visual`, `#8e4776` title tint, and `scale(1.022)` image zoom; active press scales `0.988`; inspected card adds `0 0 0 2px #b45b94`. Expanded sub-panels sit bottom-aligned (`margin-top: auto`) with `min-height` parity (`92px` for economic blocks).
- **Transparent Metadata Panel Standard**: `background: transparent`, `border-top: 1px solid #e2dad6`, `padding-inline: 0px`; internal adjacent cells use `1px solid #e2dad6` hairlines—never nested gray boxes. (*Applies to*: `.card-performance`, `.card-value`, Detail Drawer `spec-facts`, `modshop`, `note-pad`.)
- **Recessed Telemetry Tray Sub-Variant**: `background: #eee8e3` (`--surface-inset`), `border: 0`, `box-shadow: none`, `border-radius: 0px`, `--ink-primary` / `--ink-muted` text, `#3b3943` meter bar fills on `#d9d2d1` tracks with `box-shadow: 0 0 0 1px #eee8e3` end-cap halo, and transparent `.spec-rating` sub-row bordered by `#d9d2d1`. (*Applies exclusively to*: `#detailDrawer .spec-performance`.)
- **Compare Top Slots**: `#compareSelected .picked-car` uses `1px solid #d9d2d1` (`dashed` when empty) with inline emblem + 2-line clamp.

### 9. Search Inputs, Floating Surfaces & Signature Patterns
- **Search Inputs**: `#ffffff` fill, `1.5px solid #191923` border, `3px/4px #b45b94` hard shadow, `0px` corners. (*Applies to*: Hero search bar, Compare search input.)
- **Quiet Persistent Utility Dock (`.floating-expand`)**: Translucent paper `rgba(250, 247, 241, 0.90)` + `backdrop-filter: blur(8px)`, `1px solid #d9d2d1` outer border + `#d9d2d1` center divider, `0 4px 14px rgba(25, 25, 35, 0.10)` soft lift, `0px` corners; compact icon-only dual button footprint (`44×44px` minimum per button, `~88–92px` total width with descriptive `aria-label`s) so underlying card titles remain unobstructed on mobile; internal buttons implement Archetype 2.
- **Popovers, Drawers, Modals & Scrollbars**: `#faf7f1` background (or `#3b3943` for Toast/Notice), `1.5px solid #191923` + `3px/4px` hard rose shadow for dismissible popovers, `2px solid #b45b94` top accent on drawers/modals, and `5px` `#bdb4b7` thin scrollbars on all scrollable regions. (*Applies to*: Sort/Display/Glossary popovers, Filter/Sort/Detail/Personal drawers, Compare modal, Lightbox, Toast.)
- **Signature Domain Patterns**: Portal diagonal prototype comparator (`peelStage` via `clip-path` + `translateX` with crisp solid `2px` hairline divider and zero neon bloom glow), Baseline-anchored Comparison Telemetry Matrix (column baseline toggle, `scaleX` bars, tick markers, signed delta pills), and Physics-baked Mobile Bottom Sheet (`e02`).

### 10. Portal Skewed Brick Primary CTAs (`#heroEntryTrigger`, `.home-nav-right .skew-btn`)
- **Standard**: Unified solid **Paper Cream** (`#fff1dc`) `-11deg` skewed plate with `#191923` (`800` weight) unskewed inner label and hard `3px 3px 0 #f76685` (`4px 4px 0 #f76685` on Hero CTA) solid coral shadow **at rest on both Desktop and Mobile**—never rendered as a dark hollow `rgba(12,13,27,0.72)` wireframe, never wrapped in a blurred `.hero-entry-rose` glow, and never clipped horizontally by `max-width` / `overflow: hidden` when entering. Hover shifts plate to `#ffffff` and offset shadow to `#ffa948` (`var(--amber)`).
- **Applies to**: Hero primary CTA (`进入车辆速查 ->`), Homepage scrolled topbar CTA (`进入速查`).

### 11. Portal Fixed/Sticky Header Bar (`.home-nav`, `.va-topbar`)
- **Standard**: `54px–56px` dark night bar with opaque-dense backing (`rgba(12, 13, 27, 0.94)` + subtle blur) when scrolled and a quiet single `1px solid rgba(255, 241, 220, 0.14)` bottom hairline—zero `border-image: var(--sunset-x)` rainbow stripe. Left carries the solid `#fff1dc` `VI` monogram; center/right nav links implement **Archetype 6 (Underline Tabs)** cleanly separated from any right-hand **Archetype 10 Skewed CTA** with adequate mobile breathing room (`>= 14px` gap).
- **Applies to**: `#view-home .home-nav`, subpages `#view-brands`, `#view-prototypes`, `#view-modshops` `.va-topbar`.

### 12. Portal Poster Marque Tiles (`#section-marques`, `#view-brands`)
- **Standard**: Clean diagonal tinted plates paired with **The Portal Polarity & Artwork Separation Rule** (`#f76685`, `#ff885f`, `#ffa948` → dark `#191923` text; `#4c5fca`, `#813dbb`, `#cc46a0` → light `#fffaf4` text). Display ONE centered optically balanced emblem (capped `max-width` & `max-height`, zero redundant corner watermark double-stamp). Brands lacking artwork render ONE centered bold monogram + vehicle count—never repeating the identical brand name two or three times inside one card.
- **Applies to**: Homepage `#homeMarqueSwatches` preview tiles and `#view-brands` full marque poster wall.

### 13. Portal Directory & Mod-Shop Rows (`#view-prototypes`, `#view-modshops`)
- **Standard**:
  - *Prototype Index (`#view-prototypes`)*: Editorial archive ledger integrated with the Vice City Dossier aesthetic (replacing bare `#ffffff` `1px`-bordered SaaS cards); when a brand lacks an SVG logo (`!hasArt`), omit or collapse the logo gutter and render the brand heading full-width rather than echoing identical plain text (`Name | Name`) or wrapping words inside a narrow column. Include quick search/grouping cues for mobile (`85+` brands) and keep representative vehicle samples legible without mass mid-word truncation.
  - *Mod Shops (`#view-modshops`)*: Left regional showcase stays balanced vertically on desktop; county tabs implement **Archetype 6** with `flex-wrap: wrap` on `<= 760px` so all 6 counties stay visible; shop rows use crisp `1px solid rgba(255, 241, 220, 0.12)` horizontal hairlines, compact cream `2px` `终极版` badges, and **Archetype 5 Dark Tag** vehicle chips.

## Do's and Don'ts

### Do:
- **Do** assign every interactive control across Portal and Workbench cleanly to one of the thirteen Component Archetypes above rather than styling elements case-by-case.
- **Do** keep every `VI` emblem (`.home-nav-brand`, `.hero-vi-numeral`, `.morph-vi-clone`, `.va-vi-btn`) and navigation active indicator clean, single-hue, and solid (`#fff1dc`, `#f76685`, `#b45b94`, `#8e4776`).
- **Do** enforce dark `#191923` text on ALL warm/coral swatches (`#f76685`, `#ff885f`, `#ffa948`), ensure artwork-background hue contrast `>= 3:1`, and keep every kicker/eyebrow `>= 11px`.
- **Do** route all colors, borders, telemetry trays, and legacy CSS aliases (`--bg-surface-*`, `--fill-*`, `--border-*`) through `:root` semantic tokens so `base.css`, `navigation.css`, `home.css`, and `va02.css` remain a single source of truth.
- **Do** animate state transitions, bars, and drags strictly with compositor properties (`transform`, `opacity`, `clip-path`) and ensure `@media (prefers-reduced-motion: reduce)` leaves all elements visible (`opacity: 1; transform: none; clip-path: none`).
- **Do** preserve `>= 44×44px` mobile hit areas (via sizing or non-overlapping `::after` expansion with `row-gap >= 12px`), wrap multi-tab filters cleanly inside `390px` viewports, and align focus indicator geometry with its host (`2px solid #b45b94` on paper; `#fff1dc` skewed plate focus on `-11deg` dark Portal CTAs).

### Don't:
- **Don't** apply multi-stop `--sunset-x` / `--sunset-v` rainbow gradients to thin topbar borders (`border-image`), active tab underlines, footer stripe dividers, drag blades, or hero/morph `VI` typography.
- **Don't** rest `#heroEntryTrigger` or mobile `.home-nav-right .skew-btn` as hollow dark wireframes with blurred halos or clip `-11deg` corners using `max-width` + `overflow: hidden`; both must match the solid cream-and-coral skewed plate aesthetic at rest.
- **Don't** give active Portal topbar tabs the exact same solid cream+coral brick silhouette as the right-hand primary `[进入速查]` CTA, or leave blurred/transparent headers weak enough that scrolled copy bleeds underneath.
- **Don't** duplicate brand names across cards (`Name | Name` fallback rows or triple monogram text), keep corner watermarks behind every marque emblem, or paint crimson/cyan SVGs unadjusted onto matching coral/indigo swatches.
- **Don't** apply `#8c858d` 4-sided borders to toolbar toggles, stamped filter chips, modal header actions, or stacked list rows—or turn directory subpages into generic `#ffffff` SaaS box lists.
- **Don't** paint resting controls, note pads, inline card panels, or table dividers with legacy neutral grays (`#f0e9e6`, `#f0eae8`, `#f5f0eb`); reserve `#eee8e3` (`--surface-inset`) strictly for the detail-sheet performance telemetry tray.
- **Don't** give persistent content-overlay docks (`.floating-expand`) wide text labels or `1.5px` + `3px` hard rose shadows on mobile that obscure underlying card titles, mix rounded corners inside the `0px` Lookup Workbench, use `#b45b94` (4.04:1) for readable text on `#faf7f1`, or mutate layout properties (`height`, `width`, `left`, `max-width`) inside per-frame `rAF` loops.

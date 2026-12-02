---
name: GTA 6 Vehicle Index (GTA6 车辆速查)
description: Dual-world Vice City editorial design system uniting a twilight-neon exhibition portal with a razor-sharp warm-paper automotive archive.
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
  surface-wash: "#e9dfe6"
  surface-hover: "#f4edf2"
  surface-dark: "#3b3943"
  night-canvas: "#0c0d1b"
  night-elevated: "#18182d"
  ink-primary: "#191923"
  ink-muted: "#524f61"
  ink-subtle: "#5c586b"
  line-hairline: "#e2dad6"
  line-structural: "#d9d2d1"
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
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "40px"
  button-danger:
    backgroundColor: "{colors.loss-wash}"
    textColor: "{colors.loss-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "40px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "6px 10px"
    height: "38px"
  toggle-active:
    backgroundColor: "{colors.surface-wash}"
    textColor: "{colors.vice-rose-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 11px"
    height: "38px"
  chip-filter:
    backgroundColor: "{colors.paper-canvas}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "4px 10px"
    height: "32px"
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
---

# Design System: GTA 6 Vehicle Index (GTA6 车辆速查)

## Overview

**Creative North Star: "The Vice City Automotive Dossier"**

GTA 6 Vehicle Index pairs two complementary visual worlds into a single editorial product: a twilight-neon Vice City exhibition portal (for discovery, brand walls, prototype sliders, and mod-shop guides) and a crisp warm-paper automotive archive (for rapid vehicle lookup, filtering, telemetry inspection, and side-by-side comparison). Rather than mimicking generic SaaS dashboards or glossy iOS-rounded templates, the system behaves like a collector-grade print catalog crossed with an automotive tuner's spec sheet.

Every design token serves information clarity and tactile discipline. In the lookup workbench, surfaces remain flat warm paper (`#faf7f1`) with sharp right angles (`0px`), reserving colored wash fills (`#e9dfe6`) strictly for active selection and confining hard offset shadows strictly to floating layers. In the exhibition portal, deep Vice City night (`#0c0d1b`) frames high-energy diagonal cuts (`-11deg`) and sunset gradients without letting decorative chrome bleed into daily lookup efficiency.

**Key Characteristics:**
- **Dual-World Continuity**: Night exhibition portal (`#view-home`, `#view-brands`, `#view-modshops`) transitions seamlessly into the warm-paper archive (`#workspaceStage`, `#view-prototypes`) through shared condensed typography, ink tokens, and rose/coral accents.
- **Restrained Paper Surface**: Zero gray-mud containers (`#f0e9e6`, `#eee8e3`) on resting controls or expanded card panels; structure comes from hairline rules and typography, never nested gray boxes.
- **Optical Emblem Discipline**: Over 100 fictional GTA manufacturers and real-world automotive marques are normalized inside a calibrated visual box so wide badges and tall crests share balanced weight.
- **Compositor-First Motion**: Native WAAPI physics for mobile drawers, `scaleX` telemetry bars, and hardware-composited transitions with full `prefers-reduced-motion` visibility guarantees.

## Colors

The palette anchors dark charcoal-ink (`#191923`) on sunlit warm paper (`#faf7f1`) for the workbench, and cream (`#fff1dc`) on Vice City night (`#0c0d1b`) for the exhibition portal, linked by an editorial rose/coral accent spectrum.

### Primary
- **Vice Rose** (`#b45b94`): Structural accent for active borders, `2px` underline indicators, `3px/4px` floating hard shadows, and focus outlines. Not used for normal-size body text (4.04:1 on warm paper).
- **Vice Rose Ink** (`#8e4776`): High-contrast editorial magenta reserved specifically for highlighted text, active toggle labels, and economic sell-value figures (5.93:1 on paper canvas; 4.88:1 on active wash).
- **Vice Coral** (`#f76685`): Portal primary highlight for slanted CTAs, hover glints, and active split-screen markers on dark backgrounds.

### Secondary
- **Surface Dark / Charcoal Nav** (`#3b3943`): Solid anchor for the top navigation bar, primary action buttons, active floating toggles, HUD spec blocks, and toast notifications, always paired with **Paper Cream** (`#fff1dc`, 10.19:1) or **HUD Accent** (`#dca9c9`, 5.70:1).
- **Vice Sunset Ramp** (`#4c5fca` Dusk, `#813dbb` Orchid, `#cc46a0` Flamingo, `#ff885f` Tangerine, `#ffa948` Amber): Exhibition gradients and brand poster swatches in the portal.

### Tertiary & Semantic
- **Telemetry Gain** (`#1d6f42` ink on `#dcefe3` wash) & **Telemetry Loss** (`#a13654` ink on `#f6e0e6` wash): Directional comparison deltas (`+`/`-`) and destructive/clear actions (`--loss-ink` / `--loss-wash`).
- **Tracker Tier Semantics**: **None** (`#24744a`), **Normal** (`#365f96`), **High** (`#944e10`), and **Military** (`#aa234a`) for instant security-tier scanning.

### Neutral
- **Paper Canvas** (`#faf7f1`): Sole resting background of the lookup workbench, drawers, and modals.
- **Night Canvas** (`#0c0d1b`) & **Night Elevated** (`#18182d`): Portal backdrop and secondary dark cards.
- **Ink Primary** (`#191923`, 16.30:1 on paper), **Ink Muted** (`#524f61`, 7.41:1 on paper), and **Ink Subtle** (`#5c586b`): All readable UI copy on paper must stay at `#5c586b` or darker (never `#9a95a3`/`#a09ba8`/`#85808d`).
- **Surface Wash** (`#e9dfe6`): Reserved exclusively for selected/active interactive states (active brand tiles, active toggles, selected filter pills, and search history active state).
- **Surface Hover** (`#f4edf2`): Subtle desktop pointer hover tint; always paired with a border or text color shift (`--vice-rose` or `--vice-rose-ink`) because `#f4edf2` alone is 1.08:1 against paper.
- **Line Hairline** (`#e2dad6`): Internal card dividers, expanded panel top rules, and table row hairlines.
- **Line Structural** (`#d9d2d1`): Panel split borders, structural separators, and divider ticks alongside clear text.
- **Line Control** (`#8c858d`): Minimum `~3:1` boundary stroke for transparent-background interactive buttons, chips, and outlines where border contrast carries affordance.

### Named Rules
**The Ink-First Rose Rule.** Never render normal-size body or label text in Vice Rose (`#b45b94`, 4.04:1 on `#faf7f1`); reserve `#b45b94` for lines, indicators, and shadows, and use Vice Rose Ink (`#8e4776`) for all accented text.

**The Wash-Only-When-Active Rule.** Surface Wash (`#e9dfe6`) signals an active or selected state only. Resting toggles, secondary buttons, and expanded spec panels remain transparent on `#faf7f1`—never fill resting controls with `#f0e9e6` or `#eee8e3`.

**The High-Contrast Boundary Rule.** Transparent-background interactive controls (Secondary buttons, Filter chips, Inputs) must use a `>= 3:1` stroke (`#8c858d` or `#191923`), never `#d9d2d1` (1.39:1). Reserve `#e2dad6` and `#d9d2d1` strictly for non-interactive dividers and hairlines.

**The Portal Warm-Swatches Rule.** Warm sunset swatches (`#ff885f` Tangerine and `#ffa948` Amber) must pair with dark `#191923` ink (`.is-warm`), never cream white (`#fffaf4`, ~1.9–2.3:1), and dark marque poster cards (`#4c5fca`, `#813dbb`) must resolve dark-ink brand marks to `--art-dark`.

## Typography

**Display Font:** `Barlow Condensed` (600, 700, 800 weights; self-hosted WOFF2) with `Noto Sans SC` fallback.
**Body Font:** `Outfit` (400–700 variable WOFF2) paired with `Noto Sans SC` (`PingFang SC`, `Microsoft YaHei`, `system-ui`).

**Character:** Ultra-condensed, high-impact magazine headlines (`Barlow Condensed`) deliver racing-poster authority and tabular numeric punch, balanced by geometric clarity (`Outfit` + `Noto Sans SC`) for dense Chinese/English automotive names, prototype cross-references, and telemetry tables.

### Hierarchy
- **Display** (`800`, `clamp(36px, 9vw, 57px)`, `line-height: 0.96`, `letter-spacing: 0.015em`): Portal hero titles, subpage headers, and workbench `#vaIntro h1` (`VEHICLE INDEX.`).
- **Headline** (`700`, `24px`, `line-height: 1.05`, `letter-spacing: 0.02em`): Section titles, brand gallery headers, and modal titles.
- **Title** (`700`, `16px` desktop / `13px` mobile dense grid, `line-height: 1.25`, `letter-spacing: -0.015em`): Vehicle card titles and search row headings.
- **Body** (`400–500`, `14px` desktop / `16px` focused mobile inputs to prevent iOS zoom, `line-height: 1.5`): Descriptions, prototype lines, notes, and glossary popovers.
- **Label** (`600–750`, `11.5px–13.5px`, `letter-spacing: 0.02em–0.16em`): Kicker eyebrows (`10px`, `0.16em`), filter pills, toolbar actions, and table axis headers (`>= 11.5px` at `#5c586b` or darker).

### Named Rules
**The Unified Condensed Display Rule.** Every display headline across both Portal and Lookup Workbench—including `#vaIntro h1` and `.morph-title-clone`—uses `Barlow Condensed`, never `Impact`, ensuring zero typeface or width snapping during cross-view morph transitions.

## Layout

The product uses an isolated **Dual-Scroll Architecture** across two core breakpoints (`720px` mobile boundary and `1100px` desktop workbench boundary):

- **Exhibition Portal (`#view-home`, `#view-brands`, `#view-prototypes`, `#view-modshops`)**: Uses native window scrolling with fluid gutters (`clamp(16px, 3.6vw, 54px)`) and full-bleed diagonal sections.
- **Lookup Workbench (`#workspaceStage`)**: Locks outer viewport and scrolls inside `#appScroll` beneath a sticky `58px` topbar (`--nav-inset` + `env(safe-area-inset-top)`).
  - **Desktop (`>= 1100px`)**: Three-region split workbench: sticky left brand/filter rail (2-column brand grid + `1px solid #d9d2d1` right border), fluid center vehicle grid (4 columns when inspector is closed, reflowing to 2 columns when split inspector is open) or full-width data table, and resizable right detail inspector (`border-left: 1px solid #d9d2d1`). Floating expand dock (`价值 | 性能`) anchors strictly under the left sidebar rail (`left: 18px`) so right-hand vehicle cards are never occluded.
  - **Tablet (`721px–1099px`)**: Collapses sidebar filters above results or into drawers; detail view opens as an overlay drawer/dialog; Data Table remains accessible via horizontal-scrolling `.table-wrap`.
  - **Mobile (`<= 720px`)**: Single-column header + 4-column horizontal brand carousel (`4` visible per page) + `12px` / `15px` 2-column vehicle card grid. Detail view opens as a bottom sheet with `touch-action: pan-y` scroll-to-dismiss handoff.

### Spacing Rhythm
All structural padding, grid gaps, and section margins adhere to a `4px / 8px` scale (`4`, `8`, `12`, `16`, `24`, `32`, `48px`).

### Named Rules
**The Non-Occluding Floating Bar Rule.** Floating utility controls (such as `.floating-expand`) must never float over active card columns; on desktop split-pane views, dock them beneath the left rail or inline inside the toolbar.

## Elevation & Depth

The Lookup Workbench uses a **flat-by-default tonal & hairline hierarchy**, pairing zero ambient card shadows with crisp structural offset shadows reserved exclusively for elevated floating layers and focal search anchors. The Night Portal uses layered dark surfaces (`#0c0d1b` -> `#18182d`) and `0.03` film grain.

### Shadow Vocabulary
- **Editorial Floating Hard Shadow** (`box-shadow: 3px 3px #b45b94` or `4px 4px #b45b94` paired with `1.5px solid #191923`): Used exclusively on floating/elevated controls—hero search input, skewed topbar utility plates (`VS`, Menu), docked S1 search plate, floating expand dock, sort/glossary popovers, and toasts.
- **Modal Backdrop Scrim & Depth** (`--compare-scrim: #19192355`, modal `box-shadow: 0 20px 52px rgba(25, 25, 35, .18)`): Used on centered comparison modals with a `2px solid #b45b94` top accent edge.
- **Mobile Bottom Sheet Lift** (`box-shadow: 0 -10px 28px rgba(32, 22, 42, .13)`): Used only while `#detailDrawer` is open or in spring motion.

### Named Rules
**The Floating-Only Hard Shadow Rule.** Cards, sidebar tiles, table cells, and inline chips remain completely shadowless (`box-shadow: none`); reserve `3px/4px` hard Vice Rose shadows for floating surfaces and the hero search bar so visual hierarchy stays unmistakable.

## Shapes

The two zones maintain **strict geometric separation**:

- **Lookup Workbench (`0px` Editorial Archive)**: Every container, button, input, toggle, chip, card, image frame, meter track, drawer, and modal inside `#workspaceStage` enforces `border-radius: 0px` (`clip-path: none`), eliminating all legacy `11px–20px` / `999px` / `50%` roundness.
- **Exhibition Portal (`-11deg` Skew & `5–6px` Cards)**: Portal CTAs, topbar action plates, and the docked search plate use `transform: skew(-11deg)` (with content unskewed inside); brand poster cards (`6px`) and postcard frames (`5px`) retain slight tactile print corners.
- **Vehicle Media Framing**: Card and inspector hero thumbnails lock to `16:9` aspect ratio with `object-fit: cover` on `--photo-top` tinted backdrops (`.photo-contain` applies strictly to non-studio legacy screenshots).

## Components

Every interactive component belongs to one clear visual family, preserving distinct cues between stateful switches, selectable tabs, and one-shot actions.

### Buttons
- **Primary (`开始对比` / `确认` / `应用`)**: Solid `#3b3943` fill, `#fff1dc` text, `0px` radius, `min-height: 44px`, `padding: 10px 18px`. Hover darkens slightly; active scales `0.985`.
- **Secondary (`编辑选车` / `重试` / 抽屉内次级动作)**: Transparent background, `#191923` text, `1px solid #8c858d` high-contrast outline (`>= 3:1`), `min-height: 40px–44px`. Hover tints `#f4edf2` + border shifts to `#b45b94`.
- **Danger / Destructive (`清空` / `确认清空`)**: Never disguised as a neutral Ghost link; uses `#a13654` (`--loss-ink`) text, escalating to `#f6e0e6` wash + `1px solid #a13654` when armed (`确认清空`).
- **Ghost (`筛选` / `排序` / `清除筛选`)**: Transparent background, zero border, `#191923` icon + label (`min-height: 38px–44px`), visually subordinate to Primary/Secondary buttons.

### Toggles & Segmented Switches
Keep independent switches visually distinct from modal underline tabs and mutually exclusive segmented controls:
- **Independent Toggles (`价值` / `性能`)**: Resting state is transparent with `1px solid #8c858d` (or clean hairline divider when paired), **never** `#f0e9e6` gray fill. Active (`aria-pressed="true"`) applies `#e9dfe6` wash, `#8e4776` bold text, and `inset 0 -2px #b45b94`.
- **Modal Underline Switches (`.compare-switch`: `只看差异项` / `突出最优值`)**: Transparent background in both states; inactive uses `#5c586b`, active uses `#191923` (`font-weight: 700`) with a `2px` `#b45b94` bottom underline animated via `transform: scaleX()`.
- **Tiles & Tabs (品牌瓷砖、侧栏筛选项、排序选项、顶部子页 Tab)**: Resting state is transparent with zero border; active tiles/filter options get `#e9dfe6` wash + `inset 0 -2px #b45b94`, while text-only tabs (`游戏品牌`/`现实品牌`, `.va-tab`) show `2px` `#b45b94` underline only.

### Chips
- **Filter Chips (`#activeFilterChips`)**: Visual frame is compact (`height: 30px–32px`), `background: #faf7f1`, `1px solid #8c858d`, `0px` radius, `#191923` text + `×` dismiss icon.
- **Hit-Area Spacing**: Multi-row chip containers must enforce `row-gap >= 12px` whenever using `::after` hit-target expansion (`>= 44px`) so adjacent rows never overlap tap areas.

### Cards / Containers & Expanded Panels
- **Vehicle Cards**: Transparent resting background with `16:9` photo block, `7px 0 10px` copy padding, and `0px` sharp corners. **Interactive feedback is mandatory**: desktop hover adds `inset 0 0 0 1.5px rgba(180, 91, 148, 0.56)` on `.card-visual`, `#8e4776` title tint, and subtle `scale(1.022)` image zoom; active press applies `scale(0.988)`; inspected card applies `0 0 0 2px #b45b94`.
- **Expanded Content Panels (`.card-performance`, `.card-value`, drawer sections)**: Always `background: transparent` with `border-top: 1px solid #e2dad6` and `0px` horizontal padding aligned to the image edge. Adjacent sub-cells (e.g., `柏油` / `越野` ratings) use `1px solid #e2dad6` hairlines—never nested gray `#f0e9e6` inner boxes. Economic panels maintain consistent `min-height` (`92px`) even when fields are empty so grid rows never stagger unevenly.

### Inputs / Fields
- **Hero Search Trigger (`#vaHeroSearch`)**: `#ffffff` fill, `1.5px solid #191923` border, `4px 4px #b45b94` hard shadow, `43px` height, `2px solid #b45b94` focus outline (`4px` offset).
- **Focus Ring Contract**: All interactive elements require a visible `2px solid #b45b94` `:focus-visible` outline (`2px` or `4px` offset on light paper; `#fff1dc` on `#3b3943` dark topbar).

### Navigation
- **Portal Topbar (`.va-topbar`) & Workbench Topbar (`#appTopbar`)**: `58px` height, `#3b3943` solid bar, `44×44px` minimum utility hit areas (`VI` mark, `VS` badge, Menu trigger), skewed `#fff1dc` plates in Mode D merging smoothly on scroll. Direct navigation to `厂牌` / `现实原型` / `改装点` must remain reachable from `#personalDrawer` when inside Lookup, and active links must expose `aria-current="page"`.
- **Scrollbars**: Scrollable modals, sidebars, and bottom sheets use styled thin scrollbars (`scrollbar-width: thin` with warm-paper / muted-plum thumb tokens) rather than unstyled OS gray bars.

### Signature Components
- **Diagonal Prototype Comparator (`peelStage`)**: Interactive slanted split-screen comparing GTA VI vehicles against real-world counterparts via `clip-path` + `translateX` blade tracking, pointer capture, and Left/Right keyboard stepping.
- **Baseline-Anchored Comparison Telemetry Table**: `1px`-ruled comparison matrix (`2–4` vehicles) where clicking any vehicle column sets it as **基准车** (`inset 0 -2px #b45b94`), animating `scaleX` meter bars, tick markers, and signed `+`/`-` delta pills (`--gain` / `--loss`).
- **Physics-Baked Mobile Bottom Sheet (`e02-drawer-motion`)**: Pre-baked spring keyframes + 5-layer cascade + native scroll-to-dismiss handoff.

## Do's and Don'ts

### Do:
- **Do** route every color, line, wash, and HUD value through semantic tokens in `:root` and map legacy `--bg-surface-*` / `--fill-*` aliases to them so `base.css`, `navigation.css`, and `va02.css` share one truth.
- **Do** keep `价值`/`性能` card expansions, `peelStage` drags, and comparison meters strictly on compositor properties (`transform`, `opacity`, `clip-path`)—never mutate `height`/`width`/`left`/`max-width` alongside `getBoundingClientRect()` inside per-frame `rAF` loops.
- **Do** ensure `@media (prefers-reduced-motion: reduce)` forces all scroll-revealed elements (`.unveil-title`, `.unveil-link`, `.reveal-el`, `.official-pc`) to `opacity: 1; transform: none; clip-path: none`.
- **Do** maintain `>= 44×44px` hit areas on mobile controls (`compare-remove`, `picked-car`, `brand-track`, `history-chip`) via padding or non-colliding pseudo-elements.
- **Do** keep `#resultCountWrap` (`role="status"`) in the rendered accessibility tree (never `display: none` on `.result-meta`).

### Don't:
- **Don't** paint resting toggles, card panels, note pads, or unhighlighted buttons with `#f0e9e6`, `#eee8e3`, or `#f5f0eb` gray fills.
- **Don't** mix `999px`, `50%`, or `12px` rounded corners inside the `#workspaceStage` lookup workbench or its modals/drawers (`0px` only).
- **Don't** use `#b45b94` (`4.04:1`) or `#9a95a3`/`#a09ba8`/`#85808d` (`< 3.5:1`) for small UI text on `#faf7f1`; use `#8e4776`, `#5c586b`, `#524f61`, or `#191923`.
- **Don't** use `#d9d2d1` (`1.39:1`) as the sole border on a transparent-background button or input; reserve it for hairlines and use `#8c858d` or `#191923` for interactive boundaries.
- **Don't** leave developer debug switches (e.g., `#vaToggleMode`) or unclosed overlay states on browser `popstate` in production navigation.

"use strict";

async function startVehicleIndex() {
  const GTA_APP = window.GTA_APP;
  const U = GTA_APP.utils;
  const M = GTA_APP.modules;

  const [rawDataset, media, brandsData] = await Promise.all([
    U.loadData("./data/vehicles.json?v=20261127d"),
    U.loadData("./data/vehicle-media.json?v=20261208-official-gallery"),
    U.loadData("./data/brands.json?v=20261206-brand-directory")
  ]);

  const vehicles = rawDataset.vehicles || [];
  let suppressUrlSync = false;
  let lastFilteredCount = vehicles.length;
  let syncFloatingExpandDock = () => {};

  const ctx = {
    rawDataset,
    vehicles,
    vehiclePhotoIndex: media.photos,
    vehicleGalleries: media.galleries || {},
    detailPhotoOmissions: new Set(media.detailPhotoOmissions || []),
    cardPhotoTones: media.tones,
    brandArt: brandsData.art,
    logoOpticalMeta: brandsData.optical,
    brandSortNames: brandsData.sortNames || {},
    motion: window.GTA_MOTION,
    desktopWorkbench: matchMedia("(min-width: 1100px)"),
    tableViewAllowed: matchMedia("(min-width: 720px)"),
    phoneSheet: matchMedia("(max-width: 1099px)"),
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)"),
    state: {
      search: "",
      domains: new Set(),
      types: new Set(),
      brandMode: "game",
      brandFilters: { game: "", real: "" },
      trackers: new Set(),
      cardExpandMode: "none",
      sortField: "default",
      sortDir: "desc",
      view: "cards",
      favoritesOnly: false,
      compareIds: [],
      comparePoolIds: [],
      baselineId: null,
      activeDrawerId: null,
      garage: U.loadGarage()
    },
    syncUrlState: null,
    renderMain: null
  };

  ctx.brands = M.createBrandsModule(ctx);
  ctx.runtime = U.createRuntimeHelpers(ctx);
  ctx.filters = M.createFiltersModule(ctx);
  ctx.catalog = M.createCatalogModule(ctx);
  const catalogTransition = M.createCatalogTransition(ctx);
  ctx.compare = M.createCompareModule(ctx);
  ctx.drawer = M.createDetailDrawerModule(ctx);
  ctx.overlays = M.createOverlaysModule(ctx);
  ctx.searchOverlay = null;
  ctx.atlas = M.createAtlasModule ? M.createAtlasModule(ctx) : null;
  ctx.garage = M.createGarageModule(ctx);
  ctx.home = M.createHomeModule ? M.createHomeModule(ctx) : null;

  function syncUrlState() {
    if (ctx.garage.isActive() || suppressUrlSync) return;
    try {
      const params = new URLSearchParams();
      if (ctx.state.search.trim()) params.set("search", ctx.state.search.trim());
      if (ctx.state.brandMode === "real") {
        params.set("brandMode", "real");
        if (ctx.state.brandFilters.real) params.set("realBrand", ctx.state.brandFilters.real);
      } else if (ctx.state.brandFilters.game) {
        params.set("gameBrand", ctx.state.brandFilters.game);
      }
      if (ctx.state.types.size) params.set("types", [...ctx.state.types].join(","));
      if (ctx.state.trackers.size) params.set("trackers", [...ctx.state.trackers].join(","));
      if (ctx.state.domains.size) params.set("domains", [...ctx.state.domains].join(","));
      const keepSortInUrl = ctx.state.sortField !== "default" &&
        (ctx.filters.hasActiveFilters() || ctx.state.favoritesOnly || ctx.state.view === "table");
      if (keepSortInUrl) {
        params.set("sortField", ctx.state.sortField);
        params.set("sortDir", ctx.state.sortDir);
      }
      if (ctx.state.favoritesOnly) params.set("favoritesOnly", "1");
      if (ctx.state.activeDrawerId && (!ctx.desktopWorkbench.matches || !ctx.drawer.isDesktopInspectorClosed())) {
        params.set("vehicle", ctx.state.activeDrawerId);
      }
      const query = params.toString();
      const route = location.hash || (!query && ctx.home?.isLookupActive() ? "#lookup" : "");
      const nextUrl = location.pathname + (query ? "?" + query : "") + route;
      if (nextUrl !== location.pathname + location.search + location.hash) {
        history.replaceState(history.state, "", nextUrl);
      }
    } catch {}
  }

  const catalogMotionParts = {
    chips: { selector: "#activeFilterChips button", keyOf: el => el.dataset.filterKey, enter: 160, enterOpacity: 0 },
    title: { selector: "#resultTitle", keyOf: el => el.id, enter: 0 },
    groups: { selector: "#contentRoot .brand-gallery-head", keyOf: el => el.parentElement.dataset.brandGroup, ordered: true, enter: 170, enterOpacity: .58 },
    cards: { selector: "#contentRoot .lookup-card", keyOf: el => el.dataset.cardKey, ordered: true, enter: 180, enterOpacity: .55, enterDelay: 40 }
  };
  let chipExit;
  let chipNameChange;
  let cachedEaseOut = "";
  const getEaseOut = () => (cachedEaseOut ||= getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim());
  ctx.captureBrandCatalog = () => catalogTransition.captureStory(document.getElementById("contentRoot"));
  function captureCatalogLayout(crossMode = false, story = false) {
    chipNameChange?.();
    chipNameChange = null;
    chipExit?.remove();
    chipExit = null;
    const viewportEl = document.getElementById("appScroll");
    const liveDepth = catalogTransition.captureLiveDepth();
    const viewportRect = viewportEl?.getBoundingClientRect();
    const parts = Object.fromEntries(Object.entries(catalogMotionParts).map(([name, options]) => {
      const items = document.querySelectorAll(options.selector);
      return [name, ctx.motion.captureFlip(items, { ...options, viewportEl, viewportRect })];
    }));
    parts.liveDepth = liveDepth;
    if (parts.chips.size) {
      parts.chipNodes = new Map(Array.from(document.querySelectorAll(catalogMotionParts.chips.selector), el => [el.dataset.filterKey, el]));
    }
    if (crossMode) parts.uniqueCards = uniqueCatalogCards([...parts.cards.values()].map(frame => frame.item));
    catalogTransition.capture(parts);
    parts.story = story;
    return parts;
  }

  function uniqueCatalogCards(cards) {
    const keys = new Map();
    for (const card of cards) {
      const id = card.dataset.id;
      keys.set(id, keys.has(id) ? null : card.dataset.cardKey);
    }
    return keys;
  }

  function playCatalogLayout(before, viewportEl) {
    if (!before || ctx.reducedMotion.matches || ctx.overlays.getOpenLayer() === "brandSheet") return;
    if (catalogTransition.usesBrandHandoff(before)) {
      ctx.catalog.settleVisibleCardExpansions(viewportEl);
    }
    const layoutEasing = getEaseOut();
    const chipItems = document.querySelectorAll(catalogMotionParts.chips.selector);
    const noChips = before.chips.size && !chipItems.length;
    const duration = noChips ? 300 : catalogTransition.usesBrandHandoff(before) ? 300 : 340;
    const cards = new Map();
    const cardRects = new Map();
    const headings = new Map();
    const chipSwap = swapBrandChip(before, chipItems);
    const firstBrandChip = before.story && !before.chips.size && chipItems.length === 1
      && /^(game|real)$/.test(chipItems[0].dataset.filter);
    if (firstBrandChip) {
      const chip = chipItems[0];
      const surface = chip.animate([{ opacity: 0 }, { opacity: 1 }], {
        delay: 48, duration: 170, easing: layoutEasing, fill: "backwards"
      });
      const label = chip.firstElementChild.animate([{ opacity: 0 }, { opacity: 1 }], {
        delay: 78, duration: 170, easing: layoutEasing, fill: "backwards"
      });
      chipNameChange = () => {
        surface.cancel();
        label.cancel();
      };
      label.onfinish = () => { if (chip.isConnected) chipNameChange = null; };
    }
    const viewportRect = viewportEl?.getBoundingClientRect();
    const measurements = Object.entries(catalogMotionParts).map(([name, options]) => {
      const elements = document.querySelectorAll(options.selector);
      const visible = ctx.motion.visibleFlipItems(elements, viewportEl, options.maxItems ?? 20, options.ordered, viewportRect);
      return { name, options, elements, visible };
    });
    const carryPhotos = [];
    for (const { name, options, visible } of measurements) {
      if (before.story && (name === "cards" || name === "groups")) {
        const matches = name === "cards" ? cards : headings;
        const candidates = name === "groups" ? visible.slice(0, 2) : visible;
        const unique = before.uniqueCards && name === "cards" && uniqueCatalogCards(visible.map(frame => frame.item));
        for (const { item, rect } of candidates) {
          if (name === "cards") cardRects.set(item, rect);
          let source = before[name].get(options.keyOf(item));
          if (!source && unique && name === "cards" && unique.get(item.dataset.id) === item.dataset.cardKey) {
            const old = before.cards.get(before.uniqueCards.get(item.dataset.id));
            if (old && Math.hypot(old.left - rect.left, old.top - rect.top) <= rect.height) {
              const oldPhoto = old.item.querySelector(".card-visual img");
              const newPhoto = item.querySelector(".card-visual img");
              if (oldPhoto?.naturalWidth && oldPhoto.getAttribute("src") === newPhoto?.dataset.src) {
                if (!newPhoto.hasAttribute("src")) carryPhotos.push(newPhoto);
                source = old;
              }
            }
          }
          matches.set(item, source);
        }
      }
    }
    for (const photo of carryPhotos) photo.src = photo.dataset.src;
    const filterRowOrigins = new Map();
    if (before.isFilterRemoval) {
      // New cars share the actual moved group's baseline without borrowing another car's identity.
      const byGroup = new Map(measurements.find(({ name }) => name === "groups").visible.map(({ item, rect }) =>
        [item.parentElement, { live: rect, first: headings.get(item) }]));
      for (const [item, first] of cards) {
        if (first) continue;
        const shelf = byGroup.get(item.closest(".brand-group"));
        if (!shelf?.first) continue;
        const rect = cardRects.get(item);
        const dy = shelf.first.top - shelf.live.top;
        if (Math.abs(dy) > Math.max(rect.height, 80) || (Math.abs(dy) < .5 && !shelf.first.vy)) continue;
        filterRowOrigins.set(item, { left: rect.left, top: rect.top + dy, width: rect.width,
          height: rect.height, vx: 0, vy: shelf.first.vy });
      }
    }
    for (const { name, options, elements, visible } of measurements) {
      ctx.motion.playFlip(elements, before[name], {
        ...options, viewportEl, measurements: visible, duration, layoutEasing, enterY: 4, retainVelocity: true,
        enter: before.story && (name === "cards" || name === "groups") ||
          ((chipSwap || firstBrandChip) && name === "chips") ? 0 : options.enter,
        fallback: name === "cards" ? el => cards.get(el) || filterRowOrigins.get(el) : undefined
      });
    }
    if (before.story) catalogTransition.play(before, cards, cardRects, headings, viewportRect);
    const leaving = [...before.chips].filter(([key]) => !before.chipNodes.get(key)?.isConnected);
    if (leaving.length !== 1 || chipSwap) return;
    const [key, rect] = leaving[0];
    // A surviving chip may reflow into this exact slot. Never paint two readable labels there.
    const occupied = measurements.find(({ name }) => name === "chips")?.visible.some(({ rect: live }) =>
      Math.min(live.right, rect.left + rect.width) - Math.max(live.left, rect.left) > 10 &&
      Math.min(live.bottom, rect.top + rect.height) - Math.max(live.top, rect.top) > rect.height * .55);
    if (occupied) return;
    const layer = document.createElement("div");
    layer.className = "filter-chip-exit";
    layer.inert = true;
    layer.setAttribute("aria-hidden", "true");
    Object.assign(layer.style, { left: rect.left + "px", top: rect.top + "px", width: rect.width + "px" });
    const ghost = before.chipNodes.get(key).cloneNode(true);
    for (const key of Object.keys(ghost.dataset)) delete ghost.dataset[key];
    layer.append(ghost);
    document.body.append(layer);
    chipExit = layer;
    const exit = layer.animate([
      { opacity: 1 },
      { opacity: 0 }
    ], { duration: 140, easing: layoutEasing });
    exit.onfinish = () => {
      layer.remove();
      if (chipExit === layer) chipExit = null;
    };
  }

  function swapBrandChip(before, next) {
    if (!before.story || !before.chipNodes || before.chipNodes.size !== next.length) return false;
    const chip = [...next].find(el => /^(game|real)$/.test(el.dataset.filter) && !before.chips.has(el.dataset.filterKey));
    const old = [...before.chipNodes.values()].find(el => /^(game|real)$/.test(el.dataset.filter));
    const first = old && before.chips.get(old.dataset.filterKey);
    if (!chip || !first || Math.abs(chip.getBoundingClientRect().top - first.top) > 1) return false;
    const text = chip.firstElementChild;
    const previous = old.firstElementChild.cloneNode(true);
    previous.classList.add("catalog-chip-name-old");
    previous.setAttribute("aria-hidden", "true");
    const frame = document.createElement("span");
    frame.className = "catalog-chip-name";
    text.replaceWith(frame);
    frame.append(text, previous);
    const oldFade = previous.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, fill: "both" });
    const brandHandoff = catalogTransition.usesBrandHandoff(before);
    const frames = brandHandoff ? [{ opacity: 0 }, { opacity: 1 }] : [
      { opacity: 0, clipPath: "inset(0 0 100% 0)" },
      { opacity: 1, clipPath: "inset(0)" }
    ];
    const newFade = text.animate(frames, {
      delay: brandHandoff ? 85 : 80, duration: brandHandoff ? 140 : 145, fill: "backwards", easing: "ease-out"
    });
    const restore = () => {
      oldFade.cancel();
      newFade.cancel();
      if (frame.parentElement) frame.replaceWith(text);
      if (chipNameChange === restore) chipNameChange = null;
    };
    chipNameChange = restore;
    newFade.onfinish = restore;
    return true;
  }

  let viewNameFlight;
  const viewVehicleSelector = "#contentRoot .lookup-card[data-id], #contentRoot tbody tr[data-id]";
  const viewNameSelector = ".result-card-name, .table-car-link > span:last-child";

  function viewNameRect(node) {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect();
  }

  function readViewName(scroller) {
    const bounds = scroller.getBoundingClientRect();
    const top = Math.max(bounds.top, document.getElementById("appTopbar").getBoundingClientRect().bottom);
    const visible = item => {
      const rect = item.querySelector(viewNameSelector);
      if (!rect) return false;
      const name = viewNameRect(rect);
      return name.width > 0 && name.top >= top && name.bottom <= bounds.bottom &&
        name.left >= bounds.left - 1 && name.right <= bounds.right + 1;
    };
    const items = Array.from(document.querySelectorAll(viewVehicleSelector));
    const focused = items.find(item => item.dataset.id === ctx.state.activeDrawerId && item.classList.contains("is-inspected") && visible(item));
    const inspected = !ctx.drawer.isDesktopInspectorClosed() && items.find(item => item.dataset.id === ctx.state.activeDrawerId && visible(item));
    const full = item => {
      const rect = item.getBoundingClientRect();
      return rect.top >= top && rect.bottom <= bounds.bottom && visible(item);
    };
    const continuing = viewNameFlight && items.find(item => item.dataset.id === viewNameFlight.anchor.id && visible(item));
    const item = continuing || focused || inspected || items.find(full);
    if (!item) return null;
    if (continuing) return { ...viewNameFlight.anchor, rect: viewNameFlight.visual.getBoundingClientRect() };
    const name = item.querySelector(viewNameSelector);
    return {
      id: item.dataset.id, cardKey: item.dataset.cardKey || "",
      offset: item.getBoundingClientRect().top - bounds.top, rect: viewNameRect(name)
    };
  }

  function findViewVehicle(anchor, scroller) {
    const top = scroller.getBoundingClientRect().top;
    const items = Array.from(document.querySelectorAll(viewVehicleSelector)).filter(item => item.dataset.id === anchor.id);
    return items.find(item => anchor.cardKey && item.dataset.cardKey === anchor.cardKey) ||
      items.sort((a, b) => Math.abs(a.getBoundingClientRect().top - top - anchor.offset) -
        Math.abs(b.getBoundingClientRect().top - top - anchor.offset))[0];
  }

  function playViewName(anchor, item, scroller) {
    const name = item?.querySelector(viewNameSelector);
    if (!name) return;
    const last = viewNameRect(name);
    const bounds = scroller.getBoundingClientRect();
    const top = Math.max(bounds.top, document.getElementById("appTopbar").getBoundingClientRect().bottom);
    if (!last.width || last.top < top - 1 || last.bottom > bounds.bottom + 1 ||
        last.left < bounds.left - 1 || last.right > bounds.right + 1) return;
    const dx = anchor.rect.left - last.left;
    const dy = anchor.rect.top - last.top;
    if (Math.hypot(dx, dy) > bounds.width * .85) return;

    const type = getComputedStyle(name);
    const layer = document.createElement("div");
    layer.className = "view-name-flight";
    layer.inert = true;
    layer.setAttribute("aria-hidden", "true");
    Object.assign(layer.style, { left: bounds.left + "px", top: top + "px", width: bounds.width + "px", height: bounds.bottom - top + "px" });
    const visual = document.createElement("span");
    visual.textContent = name.textContent;
    Object.assign(visual.style, {
      left: last.left - bounds.left + "px", top: last.top - top + "px",
      fontFamily: type.fontFamily, fontSize: type.fontSize, fontWeight: type.fontWeight,
      color: type.color, letterSpacing: type.letterSpacing, lineHeight: last.height + "px"
    });
    layer.append(visual);
    document.body.append(layer);
    name.classList.add("view-name-source");
    const expectedScroll = scroller.scrollTop;
    const finish = () => {
      motion.cancel();
      name.classList.remove("view-name-source");
      layer.remove();
      scroller.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", finish);
      ctx.reducedMotion.removeEventListener("change", finish);
      if (viewNameFlight?.finish === finish) viewNameFlight = null;
    };
    const onScroll = () => { if (Math.abs(scroller.scrollTop - expectedScroll) > 1) finish(); };
    const ratio = Math.max(.78, Math.min(1.24, anchor.rect.height / last.height));
    const motion = visual.animate([
      { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${ratio})` },
      { transform: "translate3d(0, 0, 0) scale(1)" }
    ], { duration: 340, easing: getEaseOut(), fill: "both" });
    motion.onfinish = finish;
    viewNameFlight = { anchor, visual, finish };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", finish, { once: true });
    ctx.reducedMotion.addEventListener("change", finish, { once: true });
  }

  let catalogRendered = false;
  function renderMain({ flip = false, reason = "", skipBrandRail = false, layoutBefore } = {}) {
    const initialRender = !catalogRendered;
    catalogRendered = true;
    viewNameFlight?.finish();
    const root = document.getElementById("contentRoot");
    const scroller = document.getElementById("appScroll");
    const before = layoutBefore || (flip || reason === "brand-mode" ?
      captureCatalogLayout(reason === "brand-mode", reason === "chip" || reason === "reset") : null);
    const brandStory = Boolean(before?.brandStory);
    if (before && (reason === "chip" || reason === "reset")) before.isFilterRemoval = true;
    if (!before) catalogTransition.clear();
    if (!before && chipExit) {
      chipExit.remove();
      chipExit = null;
    }
    function settleResults() {
      if (brandStory) {
        if (before.scroll > 0) scroller.scrollTop = before.scroll;
        catalogTransition.playStory(root, before);
      } else playCatalogLayout(before, scroller);
    }
    const catalogScrollTop = initialRender ? 0 : reason === "brand" ? scroller.scrollTop : undefined;
    const main = document.getElementById("appMain");
    const keepSearchDock = ctx.desktopWorkbench.matches && Boolean(ctx.state.search.trim()) &&
      (main.classList.contains("is-desktop-query") || scroller.scrollTop > 4);
    main.classList.toggle("is-desktop-query", keepSearchDock);
    if (reason !== "sort" && ctx.state.view === "cards" && ctx.state.sortField !== "default" &&
        !ctx.filters.hasActiveFilters() && !ctx.state.favoritesOnly) {
      resetSortToDefault();
    }
    const filtered = ctx.filters.getFilteredVehicles();
    lastFilteredCount = filtered.length;
    const filteredActive = ctx.filters.hasActiveFilters();
    const titleTextEl = document.getElementById("resultTitleText");
    const countWrapEl = document.getElementById("resultCountWrap");
    const countUnitEl = document.getElementById("resultCountUnit");
    if (ctx.state.favoritesOnly) {
      titleTextEl.textContent = "我的收藏";
      countWrapEl.hidden = false;
      countUnitEl.textContent = "辆";
    } else if (!filteredActive) {
      titleTextEl.textContent = "全部载具";
      countWrapEl.hidden = true;
    } else if (filtered.length === 0) {
      titleTextEl.textContent = "未找到载具";
      countWrapEl.hidden = true;
    } else {
      titleTextEl.textContent = "找到";
      countWrapEl.hidden = false;
      countUnitEl.textContent = "辆载具";
    }
    const instantCount = reason === "search-input";
    ctx.motion.rollText(document.getElementById("matchCount"), filtered.length, { instant: instantCount });
    const filterDrawerCountEl = document.getElementById("filterDrawerCount");
    if (filterDrawerCountEl) ctx.motion.rollText(filterDrawerCountEl, filtered.length, { instant: instantCount });
    if (!skipBrandRail) ctx.brands.renderBrandOptions();
    ctx.filters.syncFilterOptions(filtered.length);

    ctx.filters.renderActiveFilters();
    ctx.searchOverlay?.syncSearchScope();
    document.getElementById("btnResetFilters").hidden = ctx.filters.advancedFilterCount() === 0;

    const focusedCompareId = root.contains(document.activeElement) ? document.activeElement.dataset.compareId : null;
    const restoreCompareFocus = () => {
      if (!focusedCompareId) return;
      const replacement = root.querySelector(`[data-compare-id="${CSS.escape(focusedCompareId)}"]`);
      (replacement || document.getElementById("btnCompareResults")).focus({ preventScroll: true });
    };
    if (!filtered.length || ctx.state.view !== "cards") {
      ctx.catalog.clearObservers();
    }

    if (brandStory) catalogTransition.retainStory(before, root);
    if (filtered.length === 0) {
      if (ctx.state.favoritesOnly && !ctx.filters.hasActiveFilters()) {
        root.innerHTML = '<div class="empty-state"><h3>还没有收藏车辆</h3><p>打开车辆详情，点击收藏即可加入。</p><button type="button" class="btn" id="emptyExitFavBtn">查看全部车辆</button></div>';
        document.getElementById("emptyExitFavBtn").addEventListener("click", () => {
          ctx.state.favoritesOnly = false;
          renderMain({ flip: true, reason: "favorites" });
        });
        restoreCompareFocus();
        settleResults();
        if (ctx.desktopWorkbench.matches && !ctx.garage.isActive()) ctx.drawer.renderEmptyInspector();
        syncFloatingExpandDock();
        syncUrlState();
        return;
      }
      const recentKey = ctx.filters.getRecentFilterKey();
      root.innerHTML = `
        <div class="empty-state">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" style="color:var(--text-muted)"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <h3>没有找到符合条件的载具</h3>
          <p>换个关键词，或清除部分筛选条件。</p>
          ${recentKey ? '<button type="button" class="btn btn-cyan" id="emptyUndoFilterBtn">移除最近的筛选</button>' : ""}
          ${ctx.desktopWorkbench.matches && ctx.state.search.trim() && ctx.filters.searchScope().limited ? '<button type="button" class="btn btn-cyan" id="searchAllEmptyBtn">清除筛选，搜全部</button>' : ""}
          <button type="button" class="btn" id="emptyResetBtn">重置全部筛选</button>
        </div>
      `;
      document.getElementById("emptyResetBtn").addEventListener("click", ctx.filters.resetFiltersAndFocusResults);
      document.getElementById("searchAllEmptyBtn")?.addEventListener("click", ctx.searchOverlay.searchAcrossCatalog);
      document.getElementById("emptyUndoFilterBtn")?.addEventListener("click", () => {
        Array.from(document.querySelectorAll("#activeFilterChips button"))
          .find(chip => chip.dataset.filterKey === recentKey)?.click();
      });
      restoreCompareFocus();
      settleResults();
      if (ctx.desktopWorkbench.matches && !ctx.garage.isActive()) ctx.drawer.renderEmptyInspector();
      syncFloatingExpandDock();
      syncUrlState();
      return;
    }

    if (ctx.state.view === "cards") {
      ctx.catalog.renderCardsView(root, filtered, before?.scroll ?? catalogScrollTop, brandStory || reason === "brand-mode" || reason === "brand-sheet-mode");
      if (!before && reason === "view-cards") {
        ctx.motion.spatialReveal(root.querySelectorAll(".lookup-card"), { origin: "top-right", scale: 0.98, y: 6, maxDelay: 80, viewportEl: scroller });
      } else if (!before && reason === "favorites") {
        ctx.motion.spatialReveal(root.querySelectorAll(".lookup-card"), { origin: "top-left", scale: 1, y: 8, maxDelay: 80, viewportEl: scroller });
      }
    } else {
      ctx.catalog.renderTableView(root, filtered);
    }
    restoreCompareFocus();
    settleResults();
    if (ctx.desktopWorkbench.matches && !ctx.garage.isActive()) {
      const hasValidCurrent = Boolean(ctx.state.activeDrawerId && ctx.runtime.VEHICLE_MAP[ctx.state.activeDrawerId]);
      const targetId = hasValidCurrent ? ctx.state.activeDrawerId : filtered[0]?.id;
      if (targetId && (targetId !== ctx.state.activeDrawerId || !document.getElementById("drawerBody").children.length)) {
        ctx.drawer.openDrawer(targetId, null, { auto: true, force: true });
      } else {
        ctx.drawer.updateDockedPager(filtered, ctx.state.activeDrawerId);
        ctx.drawer.syncInspectedCard(ctx.state.activeDrawerId);
      }
    }
    syncFloatingExpandDock();
    syncUrlState();
    if (ctx.state.view === "cards" && !ctx.garage.isActive()) ctx.drawer.scheduleVisibleWarm?.(650);
    else ctx.drawer.cancelVisibleWarm?.();
  }

  ctx.syncUrlState = syncUrlState;
  ctx.renderMain = renderMain;
  ctx.captureCatalogLayout = captureCatalogLayout;

  function restoreStateFromUrl({ search = location.search, replaceLookupFilters = false, keepDrawer = false } = {}) {
    let urlVehicle = null;
    const prevSuppress = suppressUrlSync;
    suppressUrlSync = true;
    if (replaceLookupFilters) {
      ctx.state.search = "";
      ctx.state.brandMode = "game";
      ctx.state.brandFilters.game = ctx.state.brandFilters.real = "";
      ctx.state.types.clear(); ctx.state.trackers.clear(); ctx.state.domains.clear();
      ctx.state.favoritesOnly = false;
      ctx.state.sortField = "default"; ctx.state.sortDir = "desc";
      document.getElementById("sortFieldSelect").value = "default";
    }
    try {
      const params = new URLSearchParams(search);
      const q = params.get("search");
      if (q || replaceLookupFilters) {
        ctx.state.search = q || "";
        document.getElementById("searchInput").value = ctx.state.search;
        const restoreClearBtn = document.getElementById("searchClear");
        restoreClearBtn.classList.toggle("show", ctx.state.search.length > 0);
        restoreClearBtn.hidden = ctx.state.search.length === 0;
      }
      const bm = params.get("brandMode") || (params.has("realBrand") && !params.has("gameBrand") && !params.has("brand") ? "real" : "");
      if (bm === "game" || bm === "real") ctx.state.brandMode = bm;
      const gb = params.get("gameBrand") || params.get("brand");
      if (gb && ctx.brands.modes.game.brands.has(gb)) ctx.state.brandFilters.game = gb;
      const rb = params.get("realBrand");
      if (rb && ctx.brands.modes.real.brands.has(rb)) ctx.state.brandFilters.real = rb;

      const splitList = key => (params.get(key) || "").split(",").map(s => s.trim()).filter(Boolean);
      const typesParam = splitList("types").concat(splitList("type"));
      typesParam.forEach(t => { if (ctx.filters.VALID_FILTER_SETS.types.has(t)) ctx.state.types.add(t); });

      const trackersParam = splitList("trackers").concat(splitList("tracker"));
      trackersParam.forEach(t => { if (ctx.filters.VALID_FILTER_SETS.trackers.has(t)) ctx.state.trackers.add(t); });

      const domainsParam = splitList("domains").concat(splitList("domain"));
      domainsParam.forEach(d => {
        if (d !== "ALL" && ctx.filters.VALID_FILTER_SETS.domains.has(d)) ctx.state.domains.add(d);
      });

      const fav = params.get("favoritesOnly");
      if (fav === "1" || fav === "true") ctx.state.favoritesOnly = true;

      const sf = params.get("sortField");
      const sortSel = document.getElementById("sortFieldSelect");
      if (sf && (ctx.filters.hasActiveFilters() || ctx.state.favoritesOnly || (replaceLookupFilters && ctx.state.view === "table")) &&
          Array.from(sortSel.options).some(opt => opt.value === sf)) {
        ctx.state.sortField = sf;
        sortSel.value = sf;
        const sd = params.get("sortDir");
        if (sd === "asc" || sd === "desc") ctx.state.sortDir = sd;
      }

      const vParam = params.get("vehicle") || params.get("activeDrawerId");
      if (!keepDrawer && vParam && ctx.runtime.VEHICLE_MAP[vParam]) {
        urlVehicle = vParam;
        ctx.state.activeDrawerId = vParam;
      }
    } catch {}
    suppressUrlSync = prevSuppress;
    return urlVehicle;
  }

  ctx.withHistoricalAtlasLookup = (search, commit) => {
    const state=ctx.state;
    const signature=()=>JSON.stringify([state.brandMode,state.brandFilters.game,state.brandFilters.real,state.search,
      [...state.types],[...state.trackers],[...state.domains],state.favoritesOnly,state.sortField,state.sortDir]);
    const before=signature();
    const oldSuppress = suppressUrlSync;
    suppressUrlSync = true;
    try {
      restoreStateFromUrl({ search, replaceLookupFilters: true, keepDrawer: true });
      const changed=before!==signature();
      if(changed)ctx.overlays.updateSortButtonUI();
      commit(changed);
    } finally { suppressUrlSync = oldSuppress; }
    return true;
  };

  function resetSortToDefault() {
    ctx.state.sortField = "default";
    ctx.state.sortDir = "desc";
    const sortSel = document.getElementById("sortFieldSelect");
    if (sortSel) sortSel.value = "default";
    ctx.overlays?.updateSortButtonUI?.();
  }

  function bindEvents() {
    const searchInput = document.getElementById("searchInput");
    searchInput.addEventListener("focus", () => { ctx.drawer.clearRequest(); });
    const personalPanel = document.getElementById("personalDrawer");
    ctx.overlays.bindPersonalEvents(personalPanel);
    M.bindCatalogTuning(ctx);
    ctx.garage.bind();
    const narrowSearch = matchMedia("(max-width: 379px)");
    ctx.searchPlaceholder = () => ctx.desktopWorkbench.matches ? "搜索车辆、品牌或现实原型"
      : narrowSearch.matches ? "车名/品牌/原型" : "车名/品牌/现实原型";
    const stackedConditions = matchMedia("(width < 650px)");
    const toolbar = document.getElementById("resultToolbar");
    const conditions = document.querySelector("#appMain .active-filters");
    const tools = toolbar.querySelector(".result-tools");
    ctx.syncLookupPresentation = () => {
      if (ctx.searchOverlay) ctx.searchOverlay.syncSearchScope();
      else searchInput.placeholder = ctx.searchPlaceholder();
      const active = document.activeElement;
      const conditionFocused = conditions.contains(active);
      if (stackedConditions.matches && conditions.parentElement === tools) toolbar.after(conditions);
      else if (!stackedConditions.matches && conditions.parentElement !== tools) tools.prepend(conditions);
      if (conditionFocused && active.isConnected && active !== document.activeElement) active.focus({ preventScroll: true });
    };
    narrowSearch.addEventListener("change", ctx.syncLookupPresentation);
    ctx.desktopWorkbench.addEventListener("change", ctx.syncLookupPresentation);
    stackedConditions.addEventListener("change", ctx.syncLookupPresentation);
    ctx.syncLookupPresentation();

    const viewport = window.visualViewport;
    if (viewport) {
      const fitSearchViewport = () => {
        const active = document.activeElement;
        const tracking = Boolean(
          (active === searchInput && ctx.desktopWorkbench.matches) ||
          active?.matches?.("#drawerNoteInput, #compareSearch")
        );
        if (tracking && viewport.scale === 1 && viewport.height < document.documentElement.clientHeight) {
          document.body.style.setProperty("--app-visible-height", viewport.height + "px");
          if (active?.id === "drawerNoteInput") active.scrollIntoView({ block: "nearest" });
        } else {
          document.body.style.removeProperty("--app-visible-height");
        }
      };
      viewport.addEventListener("resize", fitSearchViewport);
      document.addEventListener("focusin", fitSearchViewport);
      document.addEventListener("focusout", () => requestAnimationFrame(fitSearchViewport));
    }

    const chips = document.getElementById("activeFilterChips");
    chips.addEventListener("click", event => {
      const chip = event.target.closest("[data-filter]");
      if (!chip) return;
      const index = Array.from(chips.children).indexOf(chip);
      switch (chip.dataset.filter) {
        case "domain":
          ctx.state.domains.delete(chip.dataset.value);
          break;
        case "type":
          ctx.state.types.delete(chip.dataset.value);
          break;
        case "tracker":
          ctx.state.trackers.delete(chip.dataset.value);
          break;
      }
      renderMain({ flip: true, reason: "chip" });
      const next = chips.children[Math.min(index, chips.children.length - 1)] || document.getElementById("resultToolbar");
      next.focus({ preventScroll: true });
    });

    const searchClear = document.getElementById("searchClear");
    const syncSearchClearUI = hasValue => {
      searchClear.classList.toggle("show", hasValue);
      searchClear.hidden = !hasValue;
    };
    syncSearchClearUI(searchInput.value.length > 0);

    ctx.searchOverlay = M.createSearchOverlay(ctx, searchInput, syncSearchClearUI);

    searchInput.addEventListener("input", function () {
      if (ctx.searchOverlay) {
        ctx.searchOverlay.handleInput(searchInput.value);
      } else {
        ctx.state.search = searchInput.value;
        syncSearchClearUI(ctx.state.search.length > 0);
        renderMain({ flip: false, reason: "search-input" });
      }
    });
    searchClear.addEventListener("click", function () {
      if (ctx.searchOverlay) {
        ctx.searchOverlay.handleClear();
      } else {
        searchInput.value = "";
        ctx.state.search = "";
        syncSearchClearUI(false);
        searchInput.focus();
        renderMain({ flip: true, reason: "clear-search" });
      }
    });

    ctx.overlays.bindGlossaryEvents();

    function isEditableTarget(target) {
      const tag = target?.tagName ? target.tagName.toLowerCase() : "";
      return Boolean(target?.isContentEditable || tag === "input" || tag === "textarea" || tag === "select");
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && (e.isComposing || e.keyCode === 229)) return;
      if (ctx.drawer.isLightboxOpen()) {
        if (e.key === "Escape") {
          e.preventDefault();
          ctx.drawer.closeLightbox();
        } else if (e.key === "Tab") ctx.drawer.cycleLightboxFocus(e);
        return;
      }
      if (personalPanel.open) return;
      if (e.key === "Escape" && ctx.overlays.isGlossaryVisible()) {
        e.preventDefault();
        ctx.overlays.hideGlossary();
        return;
      }
      const drawerPagerKey = (e.key === "ArrowLeft" || e.key === "ArrowRight") &&
        ctx.overlays.getOpenLayer() === "detailDrawer" && !e.defaultPrevented;
      if (ctx.overlays.handleLayerKey(e) && !drawerPagerKey) return;
      if (!ctx.home.isLookupActive() && !ctx.garage.isActive()) return;
      if (ctx.garage.isActive() && (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k"))) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
        return;
      }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditableTarget(e.target)) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
        return;
      }
      if (e.key === "Escape") {
        if (document.getElementById("displayOptions").open) {
          e.preventDefault();
          document.getElementById("displayOptions").open = false;
          document.querySelector("#displayOptions summary").focus();
        } else if (!ctx.desktopWorkbench.matches && ctx.searchOverlay?.isOpen()) {
          e.preventDefault();
          ctx.searchOverlay.close({ restoreFocus: true });
        } else if (document.activeElement === searchInput) {
          e.preventDefault();
          searchInput.blur();
        } else if (ctx.brands.isDirectoryOpen()) {
          e.preventDefault();
          document.getElementById("brandDirectoryToggle").click();
          document.getElementById("brandDirectoryToggle").focus({ preventScroll: true });
        } else if (ctx.desktopWorkbench.matches && !ctx.drawer.isDesktopInspectorClosed()) {
          e.preventDefault();
          ctx.drawer.setDesktopInspectorOpen(false);
          if (ctx.garage.isActive()) ctx.garage.restoreDetailFocus();
          else document.getElementById("resultToolbar").focus({ preventScroll: true });
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !document.getElementById("quickBrands").contains(e.target)) {
        if (!ctx.desktopWorkbench.matches && ctx.overlays.getOpenLayer() !== "detailDrawer") return;
        if (ctx.garage.isActive() && ctx.desktopWorkbench.matches && ctx.drawer.isDesktopInspectorClosed()) return;
        const list = ctx.garage.isActive() ? ctx.garage.list() : ctx.filters.getFilteredVehicles();
        if (!list.length) return;
        e.preventDefault();
        const step = e.key === "ArrowRight" ? 1 : -1;
        const currentId = ctx.drawer.getRequestId() ?? ctx.state.activeDrawerId;
        const index = list.findIndex(v => v.id === currentId);
        const next = index < 0 ? list[0] : list[(index + step + list.length) % list.length];
        ctx.drawer.openDrawer(next.id, ctx.overlays.getReturnFocus(), { fromPager: true, step, instant: e.repeat });
        return;
      }
      const lower = e.key.toLowerCase();
      if ((lower === "f" || lower === "c") && ctx.state.activeDrawerId && (!ctx.desktopWorkbench.matches || !ctx.drawer.isDesktopInspectorClosed())) {
        e.preventDefault();
        if (lower === "f") document.getElementById("favoriteToggle")?.click();
        else ctx.compare.toggleCompare(ctx.state.activeDrawerId);
      }
    });

    ctx.brands.bindBrandEvents();
    ctx.drawer.bindDrawerEvents();
    document.addEventListener("load", function (event) {
      if (event.target.matches?.(".emblem img")) event.target.parentElement.classList.add("is-loaded");
    }, true);
    document.addEventListener("click", function (event) {
      const display = document.getElementById("displayOptions");
      if (!display.contains(event.target)) display.open = false;
    });

    searchInput.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (!ctx.desktopWorkbench.matches && ctx.searchOverlay?.isOpen()) {
        ctx.searchOverlay.submitEnter();
        return;
      }
      const first = ctx.filters.getFilteredVehicles()[0];
      if (first && ctx.desktopWorkbench.matches) {
        ctx.drawer.setInspectedCardKey(null);
        ctx.drawer.openDrawer(first.id, null, { force: ctx.drawer.isDesktopInspectorClosed() });
      }
      const toolbar = document.getElementById("resultToolbar");
      toolbar.focus({ preventScroll: true });
      toolbar.scrollIntoView({ block: "start", behavior: ctx.reducedMotion.matches ? "auto" : "smooth" });
    });

    ctx.filters.bindFilterOptions();
    ctx.overlays.bindSortDrawer();

    document.getElementById("btnResetFilters").addEventListener("click", () => ctx.filters.resetFiltersAndFocusResults({ advancedOnly: true }));

    const expandSwitch = document.getElementById("expandSwitch");
    const floatingExpandDock = document.getElementById("floatingExpandDock");
    const expansionButtons = {
      value: document.getElementById("btnToggleCardValue"),
      stats: document.getElementById("btnToggleCardStats")
    };
    const floatingExpandButtons = floatingExpandDock
      ? {
          value: floatingExpandDock.querySelector('[data-expand-mode="value"]'),
          stats: floatingExpandDock.querySelector('[data-expand-mode="stats"]')
        }
      : null;
    function syncExpandButtonsUI() {
      for (const [key, control] of Object.entries(expansionButtons)) {
        const pressed = String(key === ctx.state.cardExpandMode);
        for (const button of [control, floatingExpandButtons?.[key]]) {
          if (button && button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
        }
      }
    }
    function toggleCardExpandMode(mode) {
      ctx.state.cardExpandMode = ctx.state.cardExpandMode === mode ? "none" : mode;
      syncExpandButtonsUI();
      ctx.catalog.applyCardExpandModeChange();
    }
    for (const [mode, button] of Object.entries(expansionButtons)) {
      button.addEventListener("click", () => toggleCardExpandMode(mode));
    }
    floatingExpandDock?.addEventListener("click", event => {
      const button = event.target.closest("[data-expand-mode]");
      if (button) toggleCardExpandMode(button.dataset.expandMode);
    });

    const dockScroller = document.getElementById("appScroll");
    const dockTopbar = document.getElementById("appTopbar");
    let dockRaf = 0;
    function syncFloatingExpandDockFrame() {
      dockRaf = 0;
      if (!floatingExpandDock) return;
      const activeCards = ctx.state.view === "cards" && lastFilteredCount > 0 && !expandSwitch.hidden;
      if (!activeCards) {
        floatingExpandDock.hidden = true;
        return;
      }
      const topEdge = dockTopbar ? dockTopbar.getBoundingClientRect().bottom : 58;
      const expandOffscreen = expandSwitch.getBoundingClientRect().bottom <= topEdge + 1;
      floatingExpandDock.hidden = !expandOffscreen;
    }
    syncFloatingExpandDock = () => {
      if (!dockRaf) dockRaf = requestAnimationFrame(syncFloatingExpandDockFrame);
    };
    if (floatingExpandDock && dockScroller) {
      dockScroller.addEventListener("scroll", syncFloatingExpandDock, { passive: true });
      window.addEventListener("resize", syncFloatingExpandDock, { passive: true });
    }

    const viewSwitch = document.querySelector(".view-switch");
    const syncView = () => {
      for (const button of viewSwitch.querySelectorAll("button")) {
        const active = button.dataset.view === ctx.state.view;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      }
      expandSwitch.hidden = ctx.state.view !== "cards";
      document.querySelector(".tool-sep").hidden = ctx.state.view !== "cards";
      syncFloatingExpandDock();
    };
    syncView();
    const syncAvailableView = () => {
      if (ctx.tableViewAllowed.matches || ctx.state.view === "cards") return;
      ctx.state.view = "cards";
      syncView();
      renderMain({ reason: "view-cards" });
    };
    ctx.tableViewAllowed.addEventListener("change", syncAvailableView);
    if ("ResizeObserver" in window) new ResizeObserver(syncAvailableView).observe(document.documentElement);

    document.getElementById("sortFieldSelect").addEventListener("change", function (e) {
      ctx.state.sortField = e.target.value;
      ctx.state.sortDir = (ctx.state.sortField === "regFee") ? "asc" : "desc";
      ctx.overlays.updateSortButtonUI();
      renderMain({ flip: true, reason: "sort" });
    });

    document.getElementById("sortDirBtn").addEventListener("click", function () {
      ctx.state.sortDir = ctx.state.sortDir === "desc" ? "asc" : "desc";
      ctx.overlays.updateSortButtonUI();
      renderMain({ flip: true, reason: "sort" });
    });

    viewSwitch.addEventListener("click", function (event) {
      const btn = event.target.closest(".view-btn[data-view]");
      if (!btn || btn.dataset.view === ctx.state.view) return;
      const scroller = document.getElementById("appScroll");
      const animate = !ctx.reducedMotion.matches && ctx.tableViewAllowed.matches;
      const name = animate ? readViewName(scroller) : null;
      const anchor = ctx.filters.captureScrollAnchor();
      ctx.state.view = btn.dataset.view;
      syncView();
      renderMain({ reason: ctx.state.view === "cards" ? "view-cards" : "view-table" });
      const target = name && findViewVehicle(name, scroller);
      if (target) {
        scroller.scrollTop += target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - name.offset;
        playViewName(name, target, scroller);
      } else if (anchor) {
        ctx.filters.restoreScrollAnchor(anchor);
      }
      syncFloatingExpandDock();
    });

    const contentRoot = document.getElementById("contentRoot");
    let hoverWarmTimer = 0;
    const warmFromTrigger = trigger => {
      const id = trigger?.closest("[data-id]")?.dataset.id;
      if (id) ctx.drawer.warmVehiclePhoto?.(id);
    };
    contentRoot.addEventListener("pointerover", event => {
      if (event.pointerType === "touch") return;
      const trigger = event.target.closest(".result-card-main, .table-car-link");
      if (!trigger || (event.relatedTarget && trigger.contains(event.relatedTarget))) return;
      clearTimeout(hoverWarmTimer);
      hoverWarmTimer = setTimeout(() => warmFromTrigger(trigger), 45);
    });
    contentRoot.addEventListener("pointerout", event => {
      const trigger = event.target.closest(".result-card-main, .table-car-link");
      if (trigger && (!event.relatedTarget || !trigger.contains(event.relatedTarget))) clearTimeout(hoverWarmTimer);
    });
    contentRoot.addEventListener("pointerdown", event => {
      clearTimeout(hoverWarmTimer);
      warmFromTrigger(event.target.closest(".result-card-main, .table-car-link"));
    }, { passive: true });
    contentRoot.addEventListener("focusin", event => {
      warmFromTrigger(event.target.closest(".result-card-main, .table-car-link"));
    });

    contentRoot.addEventListener("click", function (e) {
      const cmpBtn = e.target.closest("[data-compare-id]");
      if (cmpBtn) {
        e.stopPropagation();
        ctx.compare.toggleCompare(cmpBtn.getAttribute("data-compare-id"));
        return;
      }
      const sortTh = e.target.closest("[data-sort-col]");
      if (sortTh) {
        const col = sortTh.getAttribute("data-sort-col");
        if (ctx.state.sortField === col) {
          ctx.state.sortDir = ctx.state.sortDir === "desc" ? "asc" : "desc";
        } else {
          ctx.state.sortField = col;
          ctx.state.sortDir = col === "regFee" ? "asc" : "desc";
        }
        document.getElementById("sortFieldSelect").value = ctx.state.sortField;
        ctx.overlays.updateSortButtonUI();
        renderMain();
        document.querySelector(`[data-sort-col="${col}"]`)?.focus({ preventScroll: true });
        return;
      }
      const trigger = e.target.closest(".result-card-main, .table-car-link");
      if (trigger && window.getSelection()?.isCollapsed !== false) {
        const cardEl = trigger.closest("[data-id]");
        ctx.drawer.setInspectedCardKey(cardEl.dataset.cardKey || null);
        ctx.searchOverlay?.recordViewed(cardEl.dataset.id);
        ctx.drawer.openDrawer(cardEl.dataset.id, trigger);
      }
    });

    const kbdHint = document.getElementById("searchKbdHint");
    if (kbdHint && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgentData?.platform || "")) {
      kbdHint.textContent = "⌘ K";
    }

    ctx.compare.bindCompareEvents();

    const markPointerFocus = () => { document.documentElement.dataset.focusInput = "pointer"; };
    const restoreNativeFocus = () => { delete document.documentElement.dataset.focusInput; };
    document.addEventListener("pointerdown", markPointerFocus, { passive: true, capture: true });
    document.addEventListener("click", event => {
      // Some touch activations reach the dialog as a synthesized mouse click.
      if (event.pointerType || event.detail > 0) markPointerFocus();
      else if (event.isTrusted) restoreNativeFocus();
    }, { capture: true });
    document.addEventListener("keydown", event => {
      if (!["Shift", "Control", "Alt", "Meta"].includes(event.key)) restoreNativeFocus();
    }, { capture: true });

    const appScrollEl = document.getElementById("appScroll");
    const topbar = document.getElementById("appTopbar");
    const vaHero = document.getElementById("vaHeroSearch");
    if (appScrollEl && topbar && vaHero) {
      const searchTrackEl = document.getElementById("searchTrack");
      const searchContentEl = document.getElementById("searchContent");
      const brandEl = document.getElementById("brandHome");
      const actionsEl = document.getElementById("actionsSlot");
      const lookupTitle = document.querySelector("#vaIntro h1");
      const toolbarEl = document.getElementById("resultToolbar");
      const ENTER_EDGE = 6;   // hero bottom within 6px of the topbar line -> dock
      const EXIT_EDGE = 18;   // hero bottom 18px below the line -> release (12px hysteresis)
      const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
      const lerp = (a, b, t) => a + (b - a) * t;
      const seg = (a, b, x) => {
        const t = clamp01((x - a) / Math.max(1e-4, b - a));
        return t * t * (3 - 2 * t);
      };
      const overlayOpen = () => document.body.classList.contains("search-overlay-open");

      let phase = "s0";   // s0 | morph | s1
      let slot = null;
      let carrier = null;
      let vaRaf = 0;
      let dockProgress = 0;
      let dockBasis = null;

      const measureDockBasis = () => {
        const scrollTop = appScrollEl.scrollTop;
        const hero = vaHero.getBoundingClientRect();
        const bar = topbar.getBoundingClientRect();
        const icon = vaHero.querySelector("svg");
        const caption = vaHero.querySelector("span");
        const iconRect = icon?.getBoundingClientRect();
        const captionRect = caption?.getBoundingClientRect();
        const iconStyle = icon ? getComputedStyle(icon) : null;
        const captionStyle = caption ? getComputedStyle(caption) : null;
        dockBasis = {
          x: hero.left, y: hero.top + scrollTop, width: hero.width, height: hero.height,
          barTop: bar.top, barBottom: bar.bottom,
          titleBottom: lookupTitle ? lookupTitle.getBoundingClientRect().bottom + scrollTop : Infinity,
          icon, iconOffset: iconRect ? iconRect.left - hero.left : 12,
          iconWidth: iconStyle?.width, iconHeight: iconStyle?.height, sourceIconH: iconRect?.height || 20,
          caption: caption?.textContent, textOffset: captionRect ? captionRect.left - hero.left : 32,
          captionFont: captionStyle?.font, captionSize: captionStyle?.fontSize,
          captionWeight: captionStyle?.fontWeight, captionFamily: captionStyle?.fontFamily,
          captionColor: captionStyle?.color, captionTracking: captionStyle?.letterSpacing,
          captionWidth: captionRect?.width || 150
        };
        measureSlot();
      };

      const heroRect = () => vaHero.getBoundingClientRect();

      const syncBrandVisibility = (bar, docking = false, anchor = null) => {
        if (!lookupTitle) return;
        const visible = topbar.classList.contains("has-passed-title");
        const titlePassed = lookupTitle.getBoundingClientRect().bottom <= bar.top + (visible ? 16 : 6);
        const searchIsDocking = docking || (anchor || heroRect()).bottom <= bar.bottom + (visible ? EXIT_EDGE : ENTER_EDGE);
        topbar.classList.toggle("has-passed-title", titlePassed && searchIsDocking);
      };

      // Keep the search against the logo, with space reserved for the utility buttons.
      const measureSlot = () => {
        const track = searchTrackEl.getBoundingClientRect();
        const brand = brandEl.getBoundingClientRect();
        const actions = actionsEl.getBoundingClientRect();
        const padLeft = parseFloat(getComputedStyle(searchInput).paddingInlineStart) || 0;
        const icon = searchContentEl.querySelector(".search-icon");
        const availableLeft = Math.max(track.left, brand.right + 4);
        const availableRight = Math.min(track.right, actions.left - 4);
        const width = Math.min(184, Math.max(1, availableRight - availableLeft));
        const left = availableLeft;
        const desktop = ctx.desktopWorkbench.matches;
        slot = {
          left: desktop ? track.left : left,
          top: track.top,
          width: desktop ? track.width : width,
          height: track.height,
          contentShift: Math.max(0, left - track.left),
          contentRight: Math.max(0, track.right - left - width),
          iconLeft: parseFloat(getComputedStyle(icon).left) || 10,
          iconH: icon.getBoundingClientRect().height || 20,
          textPad: padLeft
        };
      };

      const applyRestGeometry = () => {
        if (!slot) return;
        searchTrackEl.style.setProperty("--content-shift", `${slot.contentShift.toFixed(2)}px`);
        searchTrackEl.style.setProperty("--content-right", `${slot.contentRight.toFixed(2)}px`);
      };
      const clearRestGeometry = () => {
        ["--content-shift", "--content-right"].forEach(prop => searchTrackEl.style.removeProperty(prop));
      };

      // ---- Dock carrier: one search box riding hero ⇄ topbar slot ----
      const dropCarrier = () => {
        if (!carrier) return;
        carrier.el.remove();
        carrier = null;
      };

      const buildCarrier = () => {
        if (carrier) return carrier;
        const el = document.createElement("div");
        el.className = "e01-dock";
        el.setAttribute("aria-hidden", "true");
        const box = document.createElement("div");
        box.className = "e01-dock-box";
        const paper = document.createElement("div");
        paper.className = "e01-dock-paper";
        const source = dockBasis;
        const canvasWidth = Math.max(1, source.width, slot.width);
        const canvasHeight = Math.max(1, source.height, slot.height);
        paper.style.width = canvasWidth + "px";
        paper.style.height = canvasHeight + "px";
        box.appendChild(paper);
        const icon = source.icon ? source.icon.cloneNode(true) : document.createElement("span");
        icon.classList.add("e01-dock-icon");
        if (source.icon) {
          icon.style.width = source.iconWidth;
          icon.style.height = source.iconHeight;
        }
        const big = document.createElement("span");
        big.className = "e01-dock-big";
        big.textContent = source.caption || "搜索车辆、品牌或现实原型";
        if (source.captionFont) big.style.font = source.captionFont;
        else {
          big.style.fontSize = source.captionSize;
          big.style.fontWeight = source.captionWeight;
          big.style.fontFamily = source.captionFamily;
        }
        big.style.color = source.captionColor;
        big.style.letterSpacing = source.captionTracking;
        const small = document.createElement("span");
        small.className = "e01-dock-small";
        small.textContent = searchInput.value || searchInput.placeholder || "车名/品牌/原型";
        box.append(icon, big, small);
        el.appendChild(box);
        document.body.appendChild(el);
        carrier = {
          el, box, paper, icon, big, small, canvasWidth, canvasHeight,
          sourceIconH: source.sourceIconH, iconOffset: source.iconOffset, textOffset: source.textOffset,
          bigWidth: source.captionWidth, rect: null
        };
        return carrier;
      };

      const paintDock = (rawQ, hero) => {
        if (!carrier || !slot) return;
        const q = clamp01(rawQ);
        dockProgress = q;
        const size = clamp01(q / .70);
        const x = lerp(hero.left, slot.left, size);
        const w = Math.max(1, lerp(hero.width, slot.width, size));
        const startY = slot.top + 112;
        const y = lerp(startY, slot.top, size);
        const h = Math.max(1, lerp(hero.height, slot.height, size));
        carrier.rect = { left: x, top: y, width: w, height: h, right: x + w, bottom: y + h };
        carrier.box.style.transform = "translate3d(" + x.toFixed(3) + "px," + y.toFixed(3) + "px,0)";
        carrier.paper.style.clipPath = "inset(0 " + Math.max(0, carrier.canvasWidth - w).toFixed(3) + "px " +
          Math.max(0, carrier.canvasHeight - h).toFixed(3) + "px 0 round " + (h / 2).toFixed(3) + "px)";
        carrier.paper.style.opacity = seg(0, .16, q).toFixed(3);

        const labelInset = lerp(carrier.iconOffset, slot.iconLeft, size);
        const centerY = h / 2;
        carrier.icon.style.transform = `translate3d(${labelInset.toFixed(2)}px, ${(centerY - carrier.sourceIconH / 2).toFixed(2)}px, 0)`;
        const textInset = lerp(carrier.textOffset, slot.textPad, size);
        carrier.big.style.transform = `translate3d(${textInset.toFixed(2)}px, ${centerY.toFixed(2)}px, 0) translateY(-50%)`;
        carrier.big.style.opacity = (1 - seg(0.18, 0.64, q)).toFixed(3);
        const clippedWidth = Math.max(0, carrier.bigWidth + textInset + 6 - w);
        carrier.big.style.clipPath = `inset(0 ${clippedWidth.toFixed(2)}px 0 0)`;
        const shortFade = seg(0.28, 0.74, q);
        const shortY = lerp(centerY, slot.top + slot.height / 2 - y, shortFade);
        const shortX = lerp(textInset, slot.left + slot.textPad - x, shortFade);
        carrier.small.style.transform = `translate3d(${shortX.toFixed(2)}px, ${shortY.toFixed(2)}px, 0) translateY(-50%)`;
        carrier.small.style.opacity = shortFade.toFixed(3);

        document.body.classList.toggle("s1-catch", q > 0.08);
        // Both magnifiers share the slot geometry once the size curve ends.
        const handoff = seg(.70, .98, q);
        carrier.el.style.opacity = String(1 - handoff);
        searchTrackEl.style.opacity = String(handoff);
        searchContentEl.style.pointerEvents = "none";
      };

      const hitsCarrier = event => {
        const rect = carrier?.rect;
        return rect?.width > 0 && event.clientX >= rect.left && event.clientX <= rect.right &&
          event.clientY >= rect.top && event.clientY <= rect.bottom;
      };
      let dockPress = null;
      // Remember where the gesture started. The search box can land before
      // pointerup, while a native pan cancels the press without opening search.
      document.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0) return;
        dockPress = { hits: Boolean(carrier && hitsCarrier(event)), x: event.clientX, y: event.clientY };
      }, { capture: true, passive: true });
      document.addEventListener("pointercancel", () => { dockPress = null; }, { capture: true, passive: true });
      document.addEventListener("click", event => {
        if (!event.detail) return;
        const press = dockPress;
        dockPress = null;
        if (event.defaultPrevented || overlayOpen() || ctx.overlays.getOpenLayer()) return;
        const tapOnSearch = press
          ? press.hits && Math.hypot(event.clientX - press.x, event.clientY - press.y) <= 10
          : hitsCarrier(event);
        if (!tapOnSearch) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (phase === "s0" || dockProgress < 0.35) vaHero.click();
        else searchInput.focus({ preventScroll: true });
      }, { capture: true });

      const settleDocked = () => {
        dockProgress = 1;
        phase = "s1";
        searchInput.tabIndex = 0;
        dropCarrier();
        document.body.classList.remove("s1-catch");
        document.body.classList.add("s1-docked", "va-scrolled");
        searchTrackEl.style.removeProperty("opacity");
        searchContentEl.style.removeProperty("pointer-events");
        applyRestGeometry();
        vaHero.style.visibility = "hidden";
      };

      const settleUndocked = () => {
        dockProgress = 0;
        phase = "s0";
        searchInput.tabIndex = -1;
        dropCarrier();
        document.body.classList.remove("s1-catch", "s1-docked", "va-scrolled", "va-search-docked");
        searchTrackEl.style.removeProperty("opacity");
        searchContentEl.style.removeProperty("pointer-events");
        clearRestGeometry();
        resetDesktopLayoutCache();
        vaHero.style.visibility = "";
      };

      const enterMorph = (q, anchor) => {
        if (phase !== "morph" || !carrier) {
          phase = "morph";
          searchInput.tabIndex = 0;
          applyRestGeometry();
          document.body.classList.remove("s1-docked", "va-scrolled");
          vaHero.style.visibility = "hidden";
          buildCarrier();
        }
        paintDock(q, anchor);
      };

      let dLeft = "";
      let dTop = "";
      let dWidth = "";
      let dScrolled = null;
      let dDocked = null;
      let dToolbarStuck = null;
      let dPassedTitle = null;

      function resetDesktopLayoutCache() {
        dLeft = dTop = dWidth = "";
        dScrolled = dDocked = dToolbarStuck = dPassedTitle = null;
      }

      const desktopSearchLayout = bar => {
        const frame = heroRect();
        const dockedTop = (bar.height - frame.height) / 2;
        const top = Math.max(dockedTop, frame.top - bar.top);
        const scrolled = appScrollEl.scrollTop > 4;
        const docked = top <= dockedTop + 4;
        const nextLeft = (frame.left - bar.left).toFixed(1) + "px";
        const nextTop = top.toFixed(2) + "px";
        const nextWidth = frame.width.toFixed(1) + "px";
        if (nextLeft !== dLeft) { searchTrackEl.style.setProperty("--workspace-search-left", dLeft = nextLeft); }
        if (nextTop !== dTop) { searchTrackEl.style.setProperty("--workspace-search-y", dTop = nextTop); }
        if (nextWidth !== dWidth) { searchTrackEl.style.setProperty("--workspace-search-width", dWidth = nextWidth); }
        if (searchInput.tabIndex !== 0) searchInput.tabIndex = 0;
        if (scrolled !== dScrolled) document.body.classList.toggle("va-scrolled", dScrolled = scrolled);
        if (docked !== dDocked) document.body.classList.toggle("va-search-docked", dDocked = docked);
        const stuck = scrolled && !!toolbarEl && toolbarEl.getBoundingClientRect().top <= bar.bottom + 1;
        if (stuck !== dToolbarStuck) document.body.classList.toggle("va-toolbar-stuck", dToolbarStuck = stuck);
        if (lookupTitle) {
          const passed = lookupTitle.getBoundingClientRect().bottom <= bar.bottom + 8;
          if (passed !== dPassedTitle) topbar.classList.toggle("has-passed-title", dPassedTitle = passed);
        } else {
          syncBrandVisibility(bar, docked);
        }
      };

      const syncDock = () => {
        vaRaf = 0;
        if (document.body.classList.contains("is-portal-view") || overlayOpen()) return;
        if (ctx.garage.isActive()) {
          resetDesktopLayoutCache();
          document.body.classList.toggle("va-scrolled", appScrollEl.scrollTop > 4);
          document.body.classList.remove("va-toolbar-stuck", "va-search-docked");
          return;
        }
        if (ctx.desktopWorkbench.matches) { desktopSearchLayout(topbar.getBoundingClientRect()); return; }
        if (!dockBasis) measureDockBasis();
        const {x, y, width, height, barTop, barBottom, titleBottom} = dockBasis;
        const scrollTop = appScrollEl.scrollTop;
        const hero = {left: x, top: y - scrollTop, width, height};
        const q = clamp01((slot.top + 112 - hero.top) / 150);
        const shown = topbar.classList.contains("has-passed-title");
        topbar.classList.toggle("has-passed-title",
          titleBottom - scrollTop <= barTop + (shown ? 16 : 6) &&
          (q > .20 || hero.top + height <= barBottom + (shown ? EXIT_EDGE : ENTER_EDGE)));
        if (q <= 0 || (ctx.reducedMotion.matches && q < .5)) {
          if (phase !== "s0") settleUndocked();
        } else if (q >= 1 || ctx.reducedMotion.matches) {
          if (phase !== "s1") settleDocked();
        } else enterMorph(q, hero);
      };
      const scheduleDockSync = () => {
        if (!document.body.classList.contains("is-portal-view") && !vaRaf) vaRaf = requestAnimationFrame(syncDock);
      };

      const restoreDockState = () => {
        if (document.body.classList.contains("is-portal-view") || overlayOpen()) return;
        if (ctx.garage.isActive()) {
          resetDesktopLayoutCache();
          document.body.classList.toggle("va-scrolled", appScrollEl.scrollTop > 4);
          document.body.classList.remove("va-toolbar-stuck", "va-search-docked");
          return;
        }
        const bar = topbar.getBoundingClientRect();
        if (ctx.desktopWorkbench.matches) {
          settleUndocked();
          desktopSearchLayout(bar);
          return;
        }
        document.body.classList.remove("va-toolbar-stuck", "va-search-docked");
        measureDockBasis();
        syncDock();
        // Closing the overlay clears its inline geometry even when the scroll remains docked.
        if (phase === "s1") applyRestGeometry();
      };

      let scrollWarmTimer = 0;
      appScrollEl.addEventListener("scroll", () => {
        scheduleDockSync();
        ctx.drawer.cancelVisibleWarm?.();
        clearTimeout(scrollWarmTimer);
        scrollWarmTimer = setTimeout(() => ctx.drawer.scheduleVisibleWarm?.(120), 550);
      }, { passive: true });

      ctx.desktopWorkbench.addEventListener("change", restoreDockState);
      const invalidateDock = () => {
        if (overlayOpen()) return;
        dockBasis = null;
        if (carrier) dropCarrier();
        scheduleDockSync();
      };
      if ("ResizeObserver" in window) {
        const observer = new ResizeObserver(invalidateDock);
        observer.observe(vaHero);
        observer.observe(topbar);
      }
      window.addEventListener("resize", invalidateDock, { passive: true });

      ctx.searchDock = {
        getHeroAnchor() {
          if (!dockBasis) return null;
          return { left: dockBasis.x, top: dockBasis.y - appScrollEl.scrollTop,
            width: dockBasis.width, height: dockBasis.height };
        },
        readTakeOver() {
          return carrier && {
            rect: carrier.rect,
            icon: carrier.icon.getBoundingClientRect(),
            labelFrames: [carrier.big, carrier.small].map(label => ({
              left: label.getBoundingClientRect().left,
              opacity: Number(label.style.opacity)
            }))
          };
        },
        takeOver() {
          dropCarrier();
          document.body.classList.remove("s1-catch");
          searchTrackEl.style.removeProperty("opacity");
          searchContentEl.style.removeProperty("pointer-events");
          applyRestGeometry();
        },
        restGeometry() {
          // Side slots are translated by the search overlay. Measure the compact
          // destination in layout coordinates while that visual motion stays intact.
          const brandTransform = brandEl.style.transform;
          const actionsTransform = actionsEl.style.transform;
          brandEl.style.transform = "none";
          actionsEl.style.transform = "none";
          measureSlot();
          brandEl.style.transform = brandTransform;
          actionsEl.style.transform = actionsTransform;
          return { shift: slot.contentShift, right: slot.contentRight };
        },
        resumeAfterSearch() {
          if (phase === "s1" && slot) applyRestGeometry();
          if (dockBasis) scheduleDockSync();
          else requestAnimationFrame(restoreDockState);
        },
        restore: restoreDockState
      };

      if (ctx.garage.isActive()) restoreDockState();
      ctx.syncLookupLayout = () => {
        if (document.body.classList.contains("is-portal-view")) return;
        ctx.catalog.warmOtherBrandCards();
        syncView();
        syncExpandButtonsUI();
        restoreDockState();
        ctx.drawer.scheduleVisibleWarm?.(650);
      };
    } else {
      ctx.syncLookupLayout = () => {
        if (document.body.classList.contains("is-portal-view")) return;
        ctx.catalog.warmOtherBrandCards();
        syncView();
        syncExpandButtonsUI();
        ctx.drawer.scheduleVisibleWarm?.(650);
      };
    }
  }

  ctx.drawer.applySavedInspectorWidth();
  ctx.filters.initFilterControls();
  const savedCompare = ctx.runtime.loadCompare();
  ctx.state.compareIds = savedCompare.ids;
  ctx.state.comparePoolIds = savedCompare.poolIds;
  ctx.state.baselineId = savedCompare.baselineId;
  const restoredVehicleId = restoreStateFromUrl();
  if (!ctx.tableViewAllowed.matches && ctx.state.view === "table") ctx.state.view = "cards";
  ctx.overlays.updateSortButtonUI();
  if (restoredVehicleId && location.hash !== "#garage" && ctx.desktopWorkbench.matches) ctx.drawer.setDesktopInspectorClosedFlag(false);
  const hashView = (location.hash || "").replace(/^#/, "");
  const validSub = hashView === "brands" || hashView === "prototypes" || hashView === "modshops";
  const initialView = hashView === "garage" ? "garage" : (restoredVehicleId || location.search || hashView === "lookup")
    ? "lookup"
    : (validSub ? hashView : "home");
  ctx.home?.init({ initialView });
  bindEvents();
  ctx.drawer.syncInspectorMode();
  ctx.ensureCatalogRendered = () => { if (!catalogRendered) renderMain(); };
  if (initialView === "lookup") {
    ctx.ensureCatalogRendered();
    ctx.syncLookupLayout?.();
  }
  ctx.compare.syncComparison();
  ctx.runtime.syncFavoriteCount();
  if (restoredVehicleId && initialView === "lookup" && !ctx.desktopWorkbench.matches) {
    ctx.drawer.openDrawer(restoredVehicleId, document.getElementById("resultToolbar"), { force: true });
  }
}

function bootVehicleIndex() {
  startVehicleIndex().catch(error => {
    console.error(error);
    const wrap = document.createElement("div");
    wrap.className = "empty-state";
    wrap.setAttribute("role", "alert");
    const msg = document.createElement("p");
    msg.textContent = "车辆资料加载失败，请检查网络或重新加载。";
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "btn btn-cyan";
    retryBtn.id = "btnRetryLoad";
    retryBtn.textContent = "重新加载";
    retryBtn.addEventListener("click", () => {
      document.getElementById("contentRoot").innerHTML = '<div class="catalog-loading" role="status"><span class="loading-spinner" aria-hidden="true"></span><span>正在重新加载…</span></div>';
      bootVehicleIndex();
    });
    wrap.append(msg, retryBtn);
    document.getElementById("contentRoot").replaceChildren(wrap);
  });
}

bootVehicleIndex();

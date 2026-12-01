"use strict";

async function startVehicleIndex() {
  const GTA_APP = window.GTA_APP;
  const U = GTA_APP.utils;
  const M = GTA_APP.modules;

  const [rawDataset, media, brandsData] = await Promise.all([
    U.loadData("./data/vehicles.json?v=20261127d"),
    U.loadData("./data/vehicle-media.json?v=20261127p"),
    U.loadData("./data/brands.json?v=20261127h")
  ]);

  const vehicles = rawDataset.vehicles || [];
  let suppressUrlSync = false;
  let lastFilteredCount = vehicles.length;
  let syncFloatingExpandDock = () => {};

  const ctx = {
    rawDataset,
    vehicles,
    vehiclePhotoIndex: media.photos,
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
  ctx.compare = M.createCompareModule(ctx);
  ctx.drawer = M.createDetailDrawerModule(ctx);
  ctx.overlays = M.createOverlaysModule(ctx);
  ctx.searchOverlay = null;
  ctx.atlas = M.createAtlasModule ? M.createAtlasModule(ctx) : null;
  ctx.home = M.createHomeModule ? M.createHomeModule(ctx) : null;

  function syncUrlState() {
    if (suppressUrlSync) return;
    try {
      const params = new URLSearchParams();
      if (ctx.state.search.trim()) params.set("search", ctx.state.search.trim());
      if (ctx.state.brandMode === "real" && ctx.state.brandFilters.real) params.set("brandMode", "real");
      if (ctx.state.brandFilters.game) params.set("gameBrand", ctx.state.brandFilters.game);
      if (ctx.state.brandFilters.real) params.set("realBrand", ctx.state.brandFilters.real);
      if (ctx.state.types.size) params.set("types", [...ctx.state.types].join(","));
      if (ctx.state.trackers.size) params.set("trackers", [...ctx.state.trackers].join(","));
      if (ctx.state.domains.size) params.set("domains", [...ctx.state.domains].join(","));
      if (ctx.state.sortField !== "default") {
        params.set("sortField", ctx.state.sortField);
        params.set("sortDir", ctx.state.sortDir);
      }
      if (ctx.state.favoritesOnly) params.set("favoritesOnly", "1");
      if (ctx.state.activeDrawerId && (!ctx.desktopWorkbench.matches || !ctx.drawer.isDesktopInspectorClosed())) {
        params.set("vehicle", ctx.state.activeDrawerId);
      }
      const query = params.toString();
      const nextUrl = location.pathname + (query ? "?" + query : "") + location.hash;
      history.replaceState(null, "", nextUrl);
    } catch {}
  }

  function renderMain({ flip = false, reason = "", skipBrandRail = false } = {}) {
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
    document.getElementById("btnOpenFavorites").setAttribute("aria-pressed", String(ctx.state.favoritesOnly));
    const instantCount = reason === "search-input";
    ctx.motion.rollText(document.getElementById("matchCount"), filtered.length, { instant: instantCount });
    const filterDrawerCountEl = document.getElementById("filterDrawerCount");
    if (filterDrawerCountEl) ctx.motion.rollText(filterDrawerCountEl, filtered.length, { instant: instantCount });
    if (!skipBrandRail) ctx.brands.renderBrandOptions();
    ctx.filters.syncFilterOptions(filtered.length);

    ctx.filters.renderActiveFilters();
    document.getElementById("btnResetFilters").hidden = !ctx.filters.hasActiveFilters();

    const root = document.getElementById("contentRoot");
    const scroller = document.getElementById("appScroll");
    const focusedCompareId = root.contains(document.activeElement) ? document.activeElement.dataset.compareId : null;
    const restoreCompareFocus = () => {
      if (!focusedCompareId) return;
      const replacement = root.querySelector(`[data-compare-id="${CSS.escape(focusedCompareId)}"]`);
      (replacement || document.getElementById("btnCompareResults")).focus({ preventScroll: true });
    };
    if (!filtered.length || ctx.state.view !== "cards") {
      ctx.catalog.clearObservers();
    }

    if (filtered.length === 0) {
      if (ctx.state.favoritesOnly && !ctx.filters.hasActiveFilters()) {
        root.innerHTML = '<div class="empty-state"><h3>还没有收藏车辆</h3><p>打开车辆详情，点击收藏即可加入。</p><button type="button" class="btn" id="emptyExitFavBtn">查看全部车辆</button></div>';
        document.getElementById("emptyExitFavBtn").addEventListener("click", () => {
          ctx.state.favoritesOnly = false;
          renderMain({ flip: true, reason: "favorites" });
        });
        restoreCompareFocus();
        if (ctx.desktopWorkbench.matches) ctx.drawer.renderEmptyInspector();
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
          ${recentKey ? '<button type="button" class="btn" id="emptyUndoFilterBtn">移除最近的筛选</button>' : ""}
          <button type="button" class="btn btn-cyan" id="emptyResetBtn">重置全部筛选</button>
        </div>
      `;
      document.getElementById("emptyResetBtn").addEventListener("click", ctx.filters.resetFiltersAndFocusResults);
      document.getElementById("emptyUndoFilterBtn")?.addEventListener("click", () => {
        Array.from(document.querySelectorAll("#activeFilterChips button"))
          .find(chip => chip.dataset.filterKey === recentKey)?.click();
      });
      restoreCompareFocus();
      if (ctx.desktopWorkbench.matches) ctx.drawer.renderEmptyInspector();
      syncFloatingExpandDock();
      syncUrlState();
      return;
    }

    if (ctx.state.view === "cards") {
      const shouldFlip = flip && !ctx.reducedMotion.matches;
      const prevRects = shouldFlip
        ? ctx.motion.captureFlip(root.querySelectorAll(".lookup-card"), { keyOf: el => el.dataset.cardKey, viewportEl: scroller, maxItems: 20 })
        : null;
      ctx.catalog.renderCardsView(root, filtered);
      if (shouldFlip && prevRects?.size) {
        ctx.motion.playFlip(root.querySelectorAll(".lookup-card"), prevRects, { keyOf: el => el.dataset.cardKey, viewportEl: scroller, maxItems: 20 });
      } else if (reason === "view-cards") {
        ctx.motion.spatialReveal(root.querySelectorAll(".lookup-card"), { origin: "top-right", scale: 0.98, y: 6, maxDelay: 80, viewportEl: scroller });
      } else if (reason === "favorites") {
        ctx.motion.spatialReveal(root.querySelectorAll(".lookup-card"), { origin: "top-left", scale: 1, y: 8, maxDelay: 80, viewportEl: scroller });
      }
    } else {
      ctx.catalog.renderTableView(root, filtered);
    }
    restoreCompareFocus();
    if (ctx.desktopWorkbench.matches) {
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
  }

  ctx.syncUrlState = syncUrlState;
  ctx.renderMain = renderMain;

  function restoreStateFromUrl() {
    let urlVehicle = null;
    suppressUrlSync = true;
    try {
      const params = new URLSearchParams(location.search);
      const q = params.get("search");
      if (q) {
        ctx.state.search = q;
        document.getElementById("searchInput").value = q;
        const restoreClearBtn = document.getElementById("searchClear");
        restoreClearBtn.classList.toggle("show", q.length > 0);
        restoreClearBtn.hidden = q.length === 0;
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

      const sf = params.get("sortField");
      const sortSel = document.getElementById("sortFieldSelect");
      if (sf && Array.from(sortSel.options).some(opt => opt.value === sf)) {
        ctx.state.sortField = sf;
        sortSel.value = sf;
      }
      const sd = params.get("sortDir");
      if (sd === "asc" || sd === "desc") ctx.state.sortDir = sd;
      const fav = params.get("favoritesOnly");
      if (fav === "1" || fav === "true") ctx.state.favoritesOnly = true;

      const vParam = params.get("vehicle") || params.get("activeDrawerId");
      if (vParam && ctx.runtime.VEHICLE_MAP[vParam]) {
        urlVehicle = vParam;
        ctx.state.activeDrawerId = vParam;
      }
    } catch {}
    suppressUrlSync = false;
    return urlVehicle;
  }

  function bindEvents() {
    const searchInput = document.getElementById("searchInput");
    searchInput.addEventListener("focus", () => { ctx.drawer.clearRequest(); });
    const personalPanel = document.getElementById("personalDrawer");
    ctx.overlays.bindPersonalEvents(personalPanel);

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
        case "favorites":
          ctx.state.favoritesOnly = false;
          break;
        case "search":
          searchInput.value = "";
          searchInput.dispatchEvent(new Event("input"));
          break;
        case "game":
        case "real":
          ctx.state.brandFilters[chip.dataset.filter] = "";
          break;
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
      if (chip.dataset.filter !== "search") renderMain({ flip: true, reason: "chip" });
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
      if (ctx.drawer.isLightboxOpen()) {
        if (e.key === "Escape") {
          e.preventDefault();
          ctx.drawer.closeLightbox();
        }
        return;
      }
      if (personalPanel.open || ctx.overlays.handleLayerKey(e)) return;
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
        if (ctx.overlays.isGlossaryVisible()) {
          e.preventDefault();
          ctx.overlays.hideGlossary();
        } else if (document.getElementById("displayOptions").open) {
          e.preventDefault();
          document.getElementById("displayOptions").open = false;
          document.querySelector("#displayOptions summary").focus();
        } else if (!ctx.desktopWorkbench.matches && ctx.searchOverlay?.isOpen()) {
          e.preventDefault();
          ctx.searchOverlay.close();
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
          document.getElementById("resultToolbar").focus({ preventScroll: true });
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !document.getElementById("quickBrands").contains(e.target)) {
        if (!ctx.desktopWorkbench.matches && ctx.overlays.getOpenLayer() !== "detailDrawer") return;
        const list = ctx.filters.getFilteredVehicles();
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

    document.getElementById("btnResetFilters").addEventListener("click", ctx.filters.resetFiltersAndFocusResults);

    const expandSwitch = document.getElementById("expandSwitch");
    const floatingExpandDock = document.getElementById("floatingExpandDock");
    const updateExpandMarker = ctx.motion.syncMarker(expandSwitch, () => expandSwitch.querySelector("[aria-pressed=true]"));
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
        control.setAttribute("aria-pressed", String(key === ctx.state.cardExpandMode));
      }
      if (floatingExpandButtons) {
        for (const [key, control] of Object.entries(floatingExpandButtons)) {
          control?.setAttribute("aria-pressed", String(key === ctx.state.cardExpandMode));
        }
      }
      updateExpandMarker();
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
    syncFloatingExpandDock = () => {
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
    };
    const scheduleFloatingExpandDock = () => {
      if (!dockRaf) dockRaf = requestAnimationFrame(syncFloatingExpandDock);
    };
    if (floatingExpandDock && dockScroller) {
      dockScroller.addEventListener("scroll", scheduleFloatingExpandDock, { passive: true });
      window.addEventListener("resize", scheduleFloatingExpandDock, { passive: true });
    }

    const viewSwitch = document.querySelector(".view-switch");
    const updateViewMarker = ctx.motion.syncMarker(viewSwitch, () => viewSwitch.querySelector("[aria-pressed=true]"));
    const syncView = () => {
      for (const button of viewSwitch.querySelectorAll("button")) {
        const active = button.dataset.view === ctx.state.view;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      }
      expandSwitch.hidden = ctx.state.view !== "cards";
      document.querySelector(".tool-sep").hidden = ctx.state.view !== "cards";
      updateViewMarker();
      updateExpandMarker();
      syncFloatingExpandDock();
    };
    syncView();
    ctx.tableViewAllowed.addEventListener("change", () => {
      if (ctx.tableViewAllowed.matches || ctx.state.view === "cards") return;
      ctx.state.view = "cards";
      syncView();
      renderMain({ reason: "view-cards" });
    });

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
      const anchor = ctx.filters.captureScrollAnchor();
      ctx.state.view = btn.dataset.view;
      syncView();
      renderMain({ reason: ctx.state.view === "cards" ? "view-cards" : "view-table" });
      if (anchor) ctx.filters.restoreScrollAnchor(anchor);
      syncFloatingExpandDock();
    });

    document.getElementById("contentRoot").addEventListener("click", function (e) {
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

    document.addEventListener("pointerdown", () => {
      document.documentElement.removeAttribute("data-kb");
    }, { passive: true, capture: true });
    document.addEventListener("keydown", event => {
      if (event.key === "Tab" || event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End" || event.key === "Escape") {
        document.documentElement.setAttribute("data-kb", "");
      }
    }, { capture: true });

    const appScrollEl = document.getElementById("appScroll");
    const topbar = document.getElementById("appTopbar");
    const vaHero = document.getElementById("vaHeroSearch");
    const vaToggleMode = document.getElementById("vaToggleMode");
    if (appScrollEl && topbar && vaHero) {
      const searchTrackEl = document.getElementById("searchTrack");
      const searchContentEl = document.getElementById("searchContent");
      const brandEl = document.getElementById("brandHome");
      const actionsEl = document.getElementById("actionsSlot");
      const ENTER_EDGE = 6;   // hero bottom within 6px of the topbar line -> dock
      const EXIT_EDGE = 18;   // hero bottom 18px below the line -> release (12px hysteresis)
      const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
      const lerp = (a, b, t) => a + (b - a) * t;
      const seg = (a, b, x) => {
        const t = clamp01((x - a) / Math.max(1e-4, b - a));
        return t * t * (3 - 2 * t);
      };
      const overlayOpen = () => document.body.classList.contains("search-overlay-open");
      const isModeD = () => !document.body.classList.contains("va-mode-c");

      let phase = "s0";   // s0 | in | s1 | out
      let slot = null;
      let carrier = null;
      let vaRaf = 0;
      let lastScrollTop = appScrollEl.scrollTop;
      let lastScrollTs = performance.now();
      let scrollVel = 0;

      const heroRect = () => vaHero.getBoundingClientRect();
      const topbarLine = () => topbar.getBoundingClientRect().bottom;

      // Docked geometry: plate spans logo→VS/menu seam (D) or logo→utilities (C);
      // the merged D plate continues under the VS/menu badges up to their plate edge.
      const measureSlot = () => {
        const track = searchTrackEl.getBoundingClientRect();
        const brand = brandEl.getBoundingClientRect();
        const actions = actionsEl.getBoundingClientRect();
        const last = actionsEl.lastElementChild ? actionsEl.lastElementChild.getBoundingClientRect() : actions;
        const padLeft = parseFloat(getComputedStyle(searchInput).paddingInlineStart) || 0;
        const iconEl = searchContentEl.querySelector(".search-icon");
        const iconBox = iconEl ? iconEl.getBoundingClientRect() : { width: 20, height: 20 };
        const plateLeft = Math.max(brand.right + 10, track.left - 4);
        const seamRight = actions.left - 8;
        const plateRight = isModeD() ? Math.max(seamRight, last.right - 2) : seamRight;
        const contentShift = Math.max(0, plateLeft - track.left);
        slot = {
          left: plateLeft,
          right: plateRight,
          top: track.top + 4,
          height: Math.max(1, track.height - 8),
          trackLeft: track.left,
          trackRight: track.right,
          contentShift,
          contentClip: Math.max(0, track.right + contentShift - seamRight),
          plateInsetL: plateLeft - track.left,
          seamInsetR: track.right - seamRight,
          mergedInsetR: track.right - plateRight,
          iconH: iconBox.height || 20,
          textLeft: plateLeft + padLeft,
          textCenterY: track.top + track.height / 2
        };
      };

      const applyRestGeometry = () => {
        if (!slot) return;
        searchTrackEl.style.setProperty("--plate-l", `${(slot.left - slot.trackLeft).toFixed(2)}px`);
        searchTrackEl.style.setProperty("--plate-r", `${(slot.trackRight - slot.right).toFixed(2)}px`);
        searchTrackEl.style.setProperty("--content-shift", `${slot.contentShift.toFixed(2)}px`);
        searchTrackEl.style.setProperty("--content-right", `${slot.contentClip.toFixed(2)}px`);
      };
      const clearRestGeometry = () => {
        ["--plate-l", "--plate-r", "--content-shift", "--content-right"].forEach(prop => searchTrackEl.style.removeProperty(prop));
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
        const plate = document.createElement("div");
        plate.className = "e01-dock-plate";
        if (!isModeD()) plate.classList.add("is-c");
        box.append(paper, plate);
        const heroIcon = vaHero.querySelector("svg");
        const icon = heroIcon ? heroIcon.cloneNode(true) : document.createElement("span");
        icon.classList.add("e01-dock-icon");
        if (heroIcon) {
          const ics = getComputedStyle(heroIcon);
          icon.style.width = ics.width;
          icon.style.height = ics.height;
        }
        const heroSpan = vaHero.querySelector("span");
        const big = document.createElement("span");
        big.className = "e01-dock-big";
        big.textContent = heroSpan ? heroSpan.textContent : "搜索车辆、品牌或现实原型";
        if (heroSpan) {
          const hs = getComputedStyle(heroSpan);
          if (hs.font) big.style.font = hs.font;
          else {
            big.style.fontSize = hs.fontSize;
            big.style.fontWeight = hs.fontWeight;
            big.style.fontFamily = hs.fontFamily;
          }
          big.style.color = hs.color;
          big.style.letterSpacing = hs.letterSpacing;
        }
        const small = document.createElement("span");
        small.className = "e01-dock-small";
        small.textContent = searchInput.value || searchInput.placeholder || "车名/品牌/原型";
        el.append(box, icon, big, small);
        document.body.appendChild(el);
        carrier = { el, box, paper, plate, icon, big, small };
        return carrier;
      };

      const paintDock = rawQ => {
        if (!carrier || !slot) return;
        const q = clamp01(rawQ);
        const hero = heroRect();
        const size = seg(0.12, 0.88, q);
        const pos = 1 - Math.pow(1 - q, 2.2);
        const x = lerp(hero.left, slot.left, size);
        const w = Math.max(1, lerp(hero.width, slot.right - slot.left, size));
        const y = lerp(hero.top, slot.top, pos);
        const h = Math.max(1, lerp(hero.height, slot.height, size));

        carrier.box.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
        carrier.box.style.width = w.toFixed(2) + "px";
        carrier.box.style.height = h.toFixed(2) + "px";

        carrier.paper.style.opacity = (1 - seg(0.2, 0.62, q)).toFixed(3);
        carrier.plate.style.opacity = seg(0.16, 0.56, q).toFixed(3);
        carrier.plate.style.setProperty("--dock-skew", `${((isModeD() ? -11 : 0) * seg(0.38, 0.92, q)).toFixed(2)}deg`);
        const shadow = lerp(4, 3, seg(0.3, 0.8, q));
        carrier.plate.style.boxShadow = `${shadow.toFixed(2)}px ${shadow.toFixed(2)}px var(--rose)`;

        carrier.icon.style.left = "11px";
        carrier.icon.style.top = ((h - slot.iconH) / 2).toFixed(2) + "px";
        carrier.big.style.left = "44px";
        carrier.big.style.top = (h / 2).toFixed(2) + "px";
        carrier.big.style.opacity = (1 - seg(0.08, 0.4, q)).toFixed(3);
        carrier.small.style.left = (slot.textLeft - x).toFixed(2) + "px";
        carrier.small.style.top = (slot.textCenterY - y).toFixed(2) + "px";
        carrier.small.style.opacity = seg(0.55, 0.82, q).toFixed(3);

        // The topbar bar itself lands: fades in, rises 9px into the slot, skews to -11°,
        // then its cream plate runs rightward under VS/menu as their own plates fade out.
        const barOp = seg(0.12, 0.72, q);
        searchTrackEl.style.opacity = barOp.toFixed(3);
        searchTrackEl.style.setProperty("--plate-op", barOp.toFixed(3));
        const merge = isModeD() ? seg(0.45, 0.92, q) : 0;
        searchTrackEl.style.setProperty("--plate-l", `${slot.plateInsetL.toFixed(2)}px`);
        searchTrackEl.style.setProperty("--plate-r", `${lerp(slot.seamInsetR, slot.mergedInsetR, merge).toFixed(2)}px`);
        searchTrackEl.style.setProperty("--plate-skew", `${((isModeD() ? -11 : 0) * seg(0.18, 0.9, q)).toFixed(2)}deg`);
        searchTrackEl.style.setProperty("--dock-lift", `${(9 * (1 - seg(0.08, 0.85, q))).toFixed(2)}px`);
        topbar.style.setProperty("--dock-merge", merge.toFixed(3));
        carrier.el.style.opacity = (1 - seg(0.84, 0.97, q)).toFixed(3);
      };

      const settleDocked = () => {
        dockSpring.stop();
        phase = "s1";
        dropCarrier();
        document.body.classList.remove("s1-catch");
        document.body.classList.add("s1-docked", "va-scrolled");
        searchTrackEl.style.removeProperty("opacity");
        searchTrackEl.style.removeProperty("--dock-lift");
        searchTrackEl.style.removeProperty("--plate-skew");
        searchTrackEl.style.setProperty("--plate-op", "1");
        measureSlot();
        applyRestGeometry();
        topbar.style.setProperty("--dock-merge", isModeD() ? "1" : "0");
        vaHero.style.visibility = "hidden";
      };

      const settleUndocked = () => {
        dockSpring.stop();
        phase = "s0";
        dropCarrier();
        document.body.classList.remove("s1-catch", "s1-docked", "va-scrolled");
        searchTrackEl.style.removeProperty("opacity");
        searchTrackEl.style.removeProperty("--plate-op");
        searchTrackEl.style.removeProperty("--dock-lift");
        searchTrackEl.style.removeProperty("--plate-skew");
        clearRestGeometry();
        topbar.style.setProperty("--dock-merge", "0");
        vaHero.style.visibility = "";
      };

      const dockSpring = ctx.motion.createContinuousSpring({
        stiffness: 480,
        damping: 38,
        onUpdate: value => {
          paintDock(value);
          // The bar is visually final ~1px before the spring's analytical rest; settle and
          // hand interaction over to the real bar instead of waiting out the long tail.
          if (phase === "in" && value >= 0.999) settleDocked();
          else if (phase === "out" && value <= 0.001) settleUndocked();
        },
        onRest: value => (value >= 0.5 ? settleDocked() : settleUndocked())
      });

      const enterDock = () => {
        phase = "in";
        measureSlot();
        applyRestGeometry();
        vaHero.style.visibility = "hidden";
        document.body.classList.add("s1-catch");
        buildCarrier();
        if (ctx.reducedMotion.matches) {
          settleDocked();
          return;
        }
        dockSpring.setParams(480, 38);
        dockSpring.setMotion(0, Math.min(2.5, Math.max(0, scrollVel / 420)));
        paintDock(0);
        dockSpring.setTarget(1);
      };

      const releaseDock = () => {
        phase = "out";
        if (!slot) measureSlot();
        buildCarrier();
        if (ctx.reducedMotion.matches) {
          settleUndocked();
          return;
        }
        paintDock(1);
        dockSpring.setParams(520, 42);
        dockSpring.setTarget(0);
      };

      const syncDock = () => {
        vaRaf = 0;
        if (document.body.classList.contains("is-portal-view") || overlayOpen()) return;
        const hero = heroRect();
        const line = topbarLine();
        if (phase === "s0") {
          if (hero.bottom <= line + ENTER_EDGE) enterDock();
        } else if (phase === "s1") {
          if (hero.bottom >= line + EXIT_EDGE) releaseDock();
        } else if (phase === "in") {
          if (hero.bottom >= line + EXIT_EDGE) {
            phase = "out";
            dockSpring.setTarget(0);
          }
        } else if (phase === "out") {
          if (hero.bottom <= line + ENTER_EDGE) {
            phase = "in";
            dockSpring.setTarget(1);
          }
        }
      };
      const scheduleDockSync = () => {
        if (document.body.classList.contains("is-portal-view")) return;
        if (!vaRaf) vaRaf = requestAnimationFrame(syncDock);
      };

      const restoreDockState = () => {
        if (document.body.classList.contains("is-portal-view") || overlayOpen()) return;
        measureSlot();
        if (heroRect().bottom <= topbarLine() + ENTER_EDGE) settleDocked();
        else settleUndocked();
        scheduleDockSync();
      };

      appScrollEl.addEventListener("scroll", () => {
        const now = performance.now();
        const top = appScrollEl.scrollTop;
        scrollVel = ((top - lastScrollTop) / Math.max(8, now - lastScrollTs)) * 1000;
        lastScrollTop = top;
        lastScrollTs = now;
        scheduleDockSync();
      }, { passive: true });

      window.addEventListener("resize", () => {
        if (phase === "s1") {
          measureSlot();
          applyRestGeometry();
        }
        scheduleDockSync();
      }, { passive: true });

      // The search overlay owns the topbar while open; hand the track back cleanly on close.
      let overlayWasOpen = overlayOpen();
      new MutationObserver(() => {
        const open = overlayOpen();
        if (open === overlayWasOpen) return;
        overlayWasOpen = open;
        if (open) {
          dockSpring.stop();
          dropCarrier();
          document.body.classList.remove("s1-catch");
          searchTrackEl.style.removeProperty("opacity");
          searchTrackEl.style.removeProperty("--dock-lift");
          searchTrackEl.style.removeProperty("--plate-skew");
          return;
        }
        searchTrackEl.style.removeProperty("opacity");
        restoreDockState();
      }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

      vaToggleMode?.addEventListener("click", () => {
        queueMicrotask(() => {
          if (phase === "s1") {
            measureSlot();
            applyRestGeometry();
          }
          topbar.style.setProperty("--dock-merge", phase === "s1" && isModeD() ? "1" : "0");
        });
      });

      restoreDockState();
      ctx.syncLookupLayout = () => {
        if (document.body.classList.contains("is-portal-view")) return;
        syncView();
        syncExpandButtonsUI();
        restoreDockState();
      };
    } else {
      ctx.syncLookupLayout = () => {
        if (document.body.classList.contains("is-portal-view")) return;
        syncView();
        syncExpandButtonsUI();
      };
    }
    vaToggleMode?.addEventListener("click", event => {
      const isModeC = document.body.classList.toggle("va-mode-c");
      document.body.classList.toggle("va-mode-d", !isModeC);
      event.currentTarget.textContent = isModeC
        ? "滚动顶栏：C 无框（点击切换 D）"
        : "滚动顶栏：D 融合（点击切换 C）";
    });
  }

  ctx.drawer.applySavedInspectorWidth();
  ctx.filters.initFilterControls();
  const savedCompare = ctx.runtime.loadCompare();
  ctx.state.compareIds = savedCompare.ids;
  ctx.state.baselineId = savedCompare.baselineId;
  const restoredVehicleId = restoreStateFromUrl();
  if (!ctx.tableViewAllowed.matches && ctx.state.view === "table") ctx.state.view = "cards";
  ctx.overlays.updateSortButtonUI();
  if (restoredVehicleId && ctx.desktopWorkbench.matches) ctx.drawer.setDesktopInspectorClosedFlag(false);
  const hashView = (location.hash || "").replace(/^#/, "");
  const validSub = hashView === "brands" || hashView === "prototypes" || hashView === "modshops";
  const initialView = (restoredVehicleId || location.search || hashView === "lookup")
    ? "lookup"
    : (validSub ? hashView : "home");
  ctx.home?.init({ initialView });
  bindEvents();
  ctx.drawer.syncInspectorMode();
  renderMain();
  if (initialView === "lookup") ctx.syncLookupLayout?.();
  ctx.compare.syncComparison();
  ctx.runtime.syncFavoriteCount();
  if (restoredVehicleId && !ctx.desktopWorkbench.matches) {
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

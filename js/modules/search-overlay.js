"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createSearchOverlay(ctx, searchInput, syncSearchClearUI) {
    const U = GTA_APP.utils;
    const HISTORY_KEY = "gta6_recent_searches_v1";
    const VIEWED_KEY = "gta6_recent_viewed_v1";

    const topbarEl = document.getElementById("appTopbar");
    const brandSlot = document.getElementById("brandHome");
    const searchTrack = document.getElementById("searchTrack");
    const searchContent = document.getElementById("searchContent");
    const actionsSlot = document.getElementById("actionsSlot");
    const cancelSlot = document.getElementById("cancelSlot");
    const cancelBtn = document.getElementById("searchCancelBtn");
    const searchOverlay = document.getElementById("searchOverlay");
    const searchScroll = document.getElementById("searchScroll");
    const searchIdle = document.getElementById("searchIdle");
    const regionRecentSearch = document.getElementById("regionRecentSearch");
    const recentChips = document.getElementById("recentChips");
    const clearHistoryBtn = document.getElementById("clearHistoryBtn");
    const regionRecentViewed = document.getElementById("regionRecentViewed");
    const recentViewedGrid = document.getElementById("recentViewedGrid");
    const clearViewedBtn = document.getElementById("clearViewedBtn");
    const searchResults = document.getElementById("searchResults");
    const searchResultCountTitle = document.getElementById("searchResultCountTitle");
    const searchResultGrid = document.getElementById("searchResultGrid");
    const searchEmpty = document.getElementById("searchEmpty");
    const searchScopeLabel = document.getElementById("searchScopeLabel");
    const searchAllVehicles = document.getElementById("searchAllVehicles");
    const searchScopeAction = document.getElementById("searchScopeAction");
    let searchPlaneMotions = [];
    const searchPlanes = [searchIdle, searchResults, searchEmpty];
    const activeSearchPlane = () => searchPlanes.find(plane => !plane.hidden);
    const clearPlaneMotion = () => {
      for (const motion of searchPlaneMotions) motion.cancel();
      searchPlaneMotions = [];
    };
    function preparePlaneSwap(next) {
      if (activeSearchPlane() === next) return null;
      clearPlaneMotion();
      return () => {
        if (!isSearchOpen || isReduced()) return;
        // The answer changes immediately. Never leave stale rows under a new query,
        // and never replay the motion for every keystroke within the same state.
        const timing = ctx.motion.springTiming(.30);
        const subject = next === searchResults ? searchResultGrid : next;
        searchPlaneMotions = [subject.animate([
          { opacity: 0, transform: "translate3d(0,8px,0)" },
          { opacity: 1, transform: "translate3d(0,0,0)" }
        ], timing)];
        if (next === searchResults) searchPlaneMotions.push(searchResultCountTitle.animate([
          { opacity: 0 }, { opacity: 1 }
        ], timing));
      };
    }

    function setSearchEmptyLayout(empty) {
      const slot = empty ? searchEmpty : searchScopeAction;
      if (searchAllVehicles.parentElement !== slot) slot.append(searchAllVehicles);
      searchAllVehicles.classList.toggle("is-empty-action", empty);
      document.getElementById("searchEmptyMessage").textContent = ctx.filters.searchScope().limited
        ? "当前筛选范围内没有匹配的载具。"
        : "未找到匹配载具，试试其他车名、品牌或原型";
    }

    function syncSearchScope() {
      const { limited, label } = ctx.filters.searchScope();
      const placeholder = ctx.desktopWorkbench.matches && limited ? label : ctx.searchPlaceholder();
      const accessible = limited ? label : "搜索全部车辆、品牌或现实原型";
      if (searchInput.placeholder !== placeholder) searchInput.placeholder = placeholder;
      if (searchInput.getAttribute("aria-label") !== accessible) searchInput.setAttribute("aria-label", accessible);
      if (searchScopeLabel.textContent !== label) searchScopeLabel.textContent = label;
      if (searchAllVehicles.hidden === limited) searchAllVehicles.hidden = !limited;
    }

    function searchAcrossCatalog() {
      const query = searchInput.value;
      const desktop = ctx.desktopWorkbench.matches;
      ctx.filters.resetFilters({ flip: false, search: desktop ? query : "", inputValue: query, includeFavorites: true });
      syncSearchScope();
      if (!desktop) renderSearchResults(true);
      searchInput.focus({ preventScroll: true });
    }
    searchAllVehicles.addEventListener("click", searchAcrossCatalog);
    const appScrollEl = document.getElementById("appScroll");
    const appMainEl = document.getElementById("appMain");
    const vaHero = document.getElementById("vaHeroSearch");

    if (!topbarEl || !brandSlot || !searchTrack || !searchContent || !actionsSlot || !cancelSlot || !cancelBtn || !searchOverlay || !searchScroll) {
      return null;
    }

    const idleEmptyEl = document.createElement("p");
    idleEmptyEl.className = "search-empty-box";
    idleEmptyEl.hidden = true;
    idleEmptyEl.textContent = "输入车名、品牌或现实原型开始搜索";
    searchIdle.appendChild(idleEmptyEl);

    const loadStoredList = (key, maxLen, filterFn) => {
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || "[]");
        if (!Array.isArray(parsed)) return [];
        const out = parsed.filter(item => typeof item === "string" && (!filterFn || filterFn(item)));
        return out.slice(0, maxLen);
      } catch {
        return [];
      }
    };
    const saveStoredList = (key, list) => {
      try { localStorage.setItem(key, JSON.stringify(list)); } catch {}
    };

    let recentSearches = loadStoredList(HISTORY_KEY, 8, s => s.trim().length > 0);
    let recentViewedIds = loadStoredList(VIEWED_KEY, 4, id => Boolean(ctx.runtime.VEHICLE_MAP[id]));

    const viewedPool = [];
    const resultPool = [];

    const syncThumbPaint = img => {
      const src = img.getAttribute("src");
      const expected = src && new URL(src,document.baseURI).href;
      const ready = expected && img.currentSrc === expected && img.complete && img.naturalWidth > 0;
      img.style.visibility = ready ? "" : "hidden";
    };
    const bindThumbnail = (imgEl, emptyEl, v, eager, deferPhoto, entry) => {
      const photo = ctx.catalog.getVehicleThumbnail(v);
      if (photo?.src) {
        imgEl.width = photo.width;
        imgEl.height = photo.height;
        imgEl.classList.toggle("photo-contain", photo.preserve);
        imgEl.classList.toggle("is-studio", photo.studio);
        imgEl.classList.toggle("vehicle-mini-cutout", photo.transparent);
        imgEl.loading = eager ? "eager" : "lazy";
        const source = photo.src;
        if (entry) entry.pendingPhoto = "";
        if (imgEl.getAttribute("src") !== source) {
          if (deferPhoto && entry) {
            imgEl.removeAttribute("src");
            entry.pendingPhoto = source;
          } else {
            imgEl.src = source;
          }
        }
        const failed = imgEl.hasAttribute("src") && imgEl.complete && !imgEl.naturalWidth;
        imgEl.hidden = failed;
        syncThumbPaint(imgEl);
        if (emptyEl) emptyEl.hidden = !failed;
      } else {
        if (entry) entry.pendingPhoto = "";
        imgEl.removeAttribute("src");
        imgEl.classList.remove("photo-contain", "is-studio", "vehicle-mini-cutout");
        imgEl.hidden = true;
        if (emptyEl) emptyEl.hidden = false;
      }
    };

    const createSearchRowNode = () => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "search-row";
      btn.innerHTML =
        '<span class="search-row-thumb"><img decoding="async" draggable="false" alt="" hidden><span class="search-row-empty" hidden>暂无车图</span></span>' +
        '<span class="search-row-copy">' +
          '<strong class="search-row-title"></strong>' +
          '<span class="search-row-proto"></span>' +
        '</span><span class="search-row-year"></span>';
      const img = btn.querySelector(".search-row-thumb > img");
      const empty = btn.querySelector(".search-row-empty");
      img.addEventListener("load", () => syncThumbPaint(img));
      img.addEventListener("error", () => {
        // A recycled row can already be loading a different vehicle.
        if (!img.hasAttribute("src") || !img.complete || img.naturalWidth) return;
        img.hidden = true;
        empty.hidden = false;
      });
      return {
        btn,
        img,
        empty,
        title: btn.querySelector(".search-row-title"),
        proto: btn.querySelector(".search-row-proto"),
        year: btn.querySelector(".search-row-year"),
        pendingPhoto: ""
      };
    };

    const acquireRowEntry = (pool, index) => {
      if (!pool[index]) pool[index] = createSearchRowNode();
      return pool[index];
    };

    const bindSearchRow = (entry, v, eager, deferPhoto = false) => {
      const name = U.vehicleDisplayName(v);
      entry.btn.dataset.id = v.id;
      entry.btn.setAttribute("aria-label", `查看 ${name} 详情`);
      entry.title.innerHTML = U.vehicleNameMarkup(name);
      const year = entry.title.querySelector(".vehicle-model-year");
      entry.year.textContent = year?.textContent.replace(/[()（）]/g, "").trim() || "";
      entry.proto.innerHTML = ctx.catalog.prototypeRows(v, true);
      bindThumbnail(entry.img, entry.empty, v, eager, deferPhoto, entry);
      return entry.btn;
    };

    const syncIdleEmptyState = () => {
      idleEmptyEl.hidden = recentSearches.length > 0 || recentViewedIds.length > 0;
    };

    const renderRecentSearches = () => {
      const fragChips = document.createDocumentFragment();
      recentSearches.forEach(term => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "history-chip";
        btn.dataset.query = term;
        btn.textContent = term;
        fragChips.appendChild(btn);
      });
      recentChips.replaceChildren(fragChips);
      regionRecentSearch.hidden = recentSearches.length === 0;
      syncIdleEmptyState();
    };

    const renderRecentViewed = () => {
      recentViewedIds = recentViewedIds.filter(id => Boolean(ctx.runtime.VEHICLE_MAP[id])).slice(0, 4);
      const previous = new Map(viewedPool.map(entry => [entry.btn.dataset.id, entry]));
      const entries = recentViewedIds.map(id => {
        const existing = previous.get(id);
        if (existing) return existing;
        const entry = createSearchRowNode();
        bindSearchRow(entry, ctx.runtime.VEHICLE_MAP[id], true, !isSearchOpen);
        return entry;
      });
      viewedPool.splice(0, viewedPool.length, ...entries);
      recentViewedGrid.replaceChildren(...entries.map(entry => entry.btn));
      regionRecentViewed.hidden = entries.length === 0;
      syncIdleEmptyState();
    };

    let isSearchOpen = false;
    let overlayVisible = false;
    let searchInputTurn = 0;
    let restoreSearchFocus = false;
    let returningSearchFocus = false;
    let clearQueryOnReturn = false;
    let heroPressTimer = 0;
    let savedAppScrollTop = 0;
    let lastRenderedQuery = "\x00";
    let searchScrollOffset = 0;
    searchScroll.addEventListener("scroll", () => { searchScrollOffset = searchScroll.scrollTop; }, {passive: true});
    let renderedMatches = [];
    let resultBatchFrame = 0;
    let queuedBatch = null;

    const stopResultBatches = () => {
      queuedBatch = null;
      if (resultBatchFrame) cancelAnimationFrame(resultBatchFrame);
      resultBatchFrame = 0;
    };

    const appendResultBatch = (matches, limit) => {
      const start = searchResultGrid.childElementCount;
      const end = Math.min(start + limit, matches.length);
      const additions = document.createDocumentFragment();
      for (let i = start; i < end; i++) {
        const v = matches[i];
        const entry = acquireRowEntry(resultPool, i);
        if (entry.btn.dataset.id !== v.id) bindSearchRow(entry, v, i < 8);
        additions.append(entry.btn);
      }
      searchResultGrid.append(additions);
      if (end < matches.length) queueResultBatch(matches);
    };

    const queueResultBatch = matches => {
      if (sceneTween) {
        queuedBatch = matches;
        return;
      }
      resultBatchFrame = requestAnimationFrame(() => {
        resultBatchFrame = 0;
        if (!isSearchOpen || searchResults.hidden || renderedMatches !== matches) return;
        if (sceneTween) {
          queuedBatch = matches;
          return;
        }
        appendResultBatch(matches, 20);
      });
    };
    let isComposing = false;
    let pendingCompositionRender = false;
    let recentPhotoFrame = 0;

    const scheduleRecentPhotos = () => {
      if (recentPhotoFrame || !viewedPool.some(entry => entry.pendingPhoto)) return;
      recentPhotoFrame = requestAnimationFrame(() => {
        recentPhotoFrame = requestAnimationFrame(() => {
          recentPhotoFrame = 0;
          if (!isSearchOpen || searchIdle.hidden) return;
          for (const entry of viewedPool) {
            if (!entry.pendingPhoto) continue;
            entry.img.src = entry.pendingPhoto;
            entry.pendingPhoto = "";
          }
        });
      });
    };

    const showSearchIdle = () => {
      stopResultBatches();
      syncSearchScope();
      setSearchEmptyLayout(false);
      const reveal = preparePlaneSwap(searchIdle);
      searchIdle.hidden = false;
      searchResults.hidden = true;
      searchEmpty.hidden = true;
      reveal?.();
      scheduleRecentPhotos();
    };

    const searchScrollKey = query => U.normalizeText(query).trim().replace(/\s+/g, " ");

    const renderSearchResults = (forceScrollReset = false) => {
      const raw = searchInput.value;
      const trimmed = raw.trim();
      if (!trimmed) {
        showSearchIdle();
        if (forceScrollReset || lastRenderedQuery !== "") searchScroll.scrollTop = 0;
        lastRenderedQuery = "";
        return;
      }
      const resetScroll = (forceScrollReset || searchScrollKey(raw) !== searchScrollKey(lastRenderedQuery)) &&
        searchScrollOffset > 0;
      if (resetScroll) { searchScrollOffset = 0; searchScroll.scrollTop = 0; }
      const matches = U.normalizeText(trimmed).trim() ? ctx.filters.getFilteredVehicles({ query: trimmed }) : [];
      const empty = matches.length === 0;
      const reveal = preparePlaneSwap(empty ? searchEmpty : searchResults);
      let changedRows = [];
      setSearchEmptyLayout(empty);
      searchIdle.hidden = true;
      if (matches.length === 0) {
        stopResultBatches();
        searchResults.hidden = true;
        searchEmpty.hidden = false;
        if (searchResultGrid.childElementCount) searchResultGrid.replaceChildren();
        renderedMatches = matches;
      } else {
        searchEmpty.hidden = true;
        searchResults.hidden = false;
        const label = `匹配到 ${matches.length} 辆载具`;
        if (searchResultCountTitle.textContent !== label) searchResultCountTitle.textContent = label;
        const changed = matches.length !== renderedMatches.length || matches.some((v, i) => v !== renderedMatches[i]);
        if (changed) {
          stopResultBatches();
          // Preserve a mounted prefix without leaving stale, clickable results below it.
          const mounted = searchResultGrid.childElementCount;
          let prefix = 0;
          while (prefix < mounted && prefix < matches.length && matches[prefix] === renderedMatches[prefix]) prefix++;
          while (searchResultGrid.childElementCount > prefix) searchResultGrid.lastElementChild.remove();
          renderedMatches = matches;
        }
        if (!resultBatchFrame && searchResultGrid.childElementCount < renderedMatches.length) {
          // Paint more than a full screen, then let offscreen rows yield between batches.
          const alreadyMounted = searchResultGrid.childElementCount;
          appendResultBatch(renderedMatches, 12);
          if (changed && !reveal) changedRows = Array.from(searchResultGrid.children).slice(alreadyMounted, alreadyMounted + 5);
        }
      }
      reveal?.();
      if (changedRows.length && !isReduced()) {
        const timing = ctx.motion.springTiming(.30);
        searchPlaneMotions.push(...changedRows.map(row => row.animate([
          {opacity: 0, transform: "translate3d(0,8px,0)"}, {opacity: 1, transform: "translate3d(0,0,0)"}
        ], timing)));
      }
      lastRenderedQuery = raw;
    };

    // E01 has one native motion scene. Event-boundary reads establish its two
    // coordinate spaces; no search geometry is measured or painted per frame.
    const isReduced = () => ctx.reducedMotion.matches;
    const tint = document.createElement("div");
    tint.className = "search-overlay-tint";
    tint.setAttribute("aria-hidden", "true");
    searchOverlay.prepend(tint);
    const heroHeading = document.querySelector("#vaIntro .lookup-intro-heading");
    const liveIcon = searchContent.querySelector(".search-icon");
    const move = (x, y, tail = "") => "translate3d(" + x + "px," + y + "px,0)" + tail;
    const noMove = "translate3d(0,0,0)";
    const visible = { opacity: 1 };
    const hidden = { opacity: 0 };
    const readBox = el => {
      const { left, top, width, height } = el.getBoundingClientRect();
      return { left, top, width, height };
    };

    let scene = null;
    let sceneTween = null;
    let motionVersion = 0;
    let pressedHero = null;
    let pendingHero = null;
    let returnBridge = null;

    function readHeroOrigin() {
      if (!vaHero) return null;
      const icon = vaHero.querySelector("svg");
      const label = vaHero.querySelector("span");
      if (!icon || !label) return null;
      const rect = readBox(vaHero);
      if (!rect.width || !rect.height) return null;
      const labelStyle = getComputedStyle(label);
      const iconStyle = getComputedStyle(icon);
      const border = getComputedStyle(vaHero);
      return {
        rect, icon, iconRect: readBox(icon), labelRect: readBox(label), label: label.textContent,
        font: labelStyle.font, color: labelStyle.color, tracking: labelStyle.letterSpacing,
        iconColor: iconStyle.color, line: border.borderBottomColor, lineHeight: parseFloat(border.borderBottomWidth) || 1
      };
    }

    function makeHeroCarrier(origin, target) {
      const layer = document.createElement("div");
      layer.className = "e01-flight";
      layer.setAttribute("aria-hidden", "true");
      const paper = document.createElement("div");
      paper.className = "e01-flight-paper e01-flight-line";
      Object.assign(paper.style, {
        left: origin.rect.left + "px", top: (origin.rect.top + origin.rect.height - origin.lineHeight) + "px",
        width: origin.rect.width + "px", height: origin.lineHeight + "px", backgroundColor: origin.line
      });
      const fg = document.createElement("div");
      fg.className = "e01-flight-fg";
      Object.assign(fg.style, {left: origin.iconRect.left + "px", top: origin.iconRect.top + "px",
        height: origin.iconRect.height + "px"});
      const icon = origin.icon.cloneNode(true);
      icon.classList.add("e01-flight-icon");
      Object.assign(icon.style, {width: origin.iconRect.width + "px", height: origin.iconRect.height + "px",
        color: origin.iconColor, top: "0", transform: "none", transformOrigin: "0 0"});
      const label = document.createElement("span");
      label.className = "e01-flight-big";
      label.textContent = origin.label;
      Object.assign(label.style, {left: (origin.labelRect.left - origin.iconRect.left) + "px",
        font: origin.font, color: origin.color, letterSpacing: origin.tracking});
      fg.append(icon, label);
      layer.append(paper, fg);
      document.body.append(layer);
      const dx = target.icon.left - origin.iconRect.left;
      const dy = target.icon.top - origin.iconRect.top;
      return { layer, paper, fg, label, icon, dx, dy, iconScale: target.icon.width / origin.iconRect.width, lineAim: move(
        target.rect.left - origin.rect.left,
        target.rect.top + target.rect.height - origin.rect.top - origin.rect.height,
        " scaleX(" + (target.rect.width / origin.rect.width) + ")"
      ) };
    }

    function makeStraightRule(from, to, fromHero) {
      if (from.width < 2 || to.width < 2 || !to.height) return null;
      const rule = document.createElement("span");
      rule.className = "e01-search-native-rule";
      rule.setAttribute("aria-hidden", "true");
      searchTrack.prepend(rule);
      const x = fromHero ? 0 : from.left - to.left;
      const y = fromHero ? 0 : from.top + from.height - to.top - to.height;
      const tail = " scaleX(" + (fromHero ? 1 : from.width / to.width) + ")";
      const spec = {
        el: rule,
        a: { opacity: fromHero ? 0 : 1, transform: move(x, y, tail) },
        b: { opacity: 1, transform: noMove + " scaleX(1)" },
        ruleAnchor: {x, y, tail},
        heroRule: fromHero
      };
      return {el: rule, spec};
    }
    function createScene(origin) {
      const cancelWidth = cancelSlot.getBoundingClientRect().width || 48;
      const compactIcon = readBox(liveIcon);
      const compactRect = readBox(searchContent);
      savedAppScrollTop = appScrollEl?.scrollTop || 0;
      // The viewport target below is the first and only read of the final layout.
      // Reserve cancel space once here, and leave it untouched until teardown.
      searchTrack.style.setProperty("--e01-search-end-reserve", Math.max(54, Math.ceil(cancelWidth + 8)) + "px");
      document.body.classList.add("search-overlay-open");
      if (origin) document.body.classList.add("e01-hero-origin");
      const rect = readBox(searchContent);
      const icon = readBox(liveIcon);
      const carrier = origin ? makeHeroCarrier(origin, { rect, icon }) : null;
      const fromIcon = origin ? origin.iconRect : compactIcon;
      const originDx = fromIcon.left - icon.left;
      const originDy = fromIcon.top - icon.top;
      const originMove = move(originDx, originDy);
      const centeredRest = "translate3d(0,-50%,0)";
      const specs = [
        { el: tint, a: hidden, b: visible, revealAt: .13 },
        { el: searchScroll, a: { opacity: 0, transform: move(0, 7) }, b: { opacity: 1, transform: noMove }, revealAt: .53 },
        { el: regionRecentSearch, a: { opacity: 0, transform: move(0, 12) }, b: { opacity: 1, transform: noMove }, revealAt: .24 },
        { el: regionRecentViewed, a: { opacity: 0, transform: move(0, 12) }, b: { opacity: 1, transform: noMove }, revealAt: .32 },
        { el: brandSlot, a: { opacity: 1, transform: noMove }, b: { opacity: 0, transform: move(-18, 0, " scale(.93)") }, exitBy: .56 },
        { el: actionsSlot, a: { opacity: 1, transform: noMove }, b: { opacity: 0, transform: move(16, 0, " scale(.94)") }, exitBy: .56 },
        { el: cancelSlot, a: { opacity: 0, transform: "translate3d(8px,-50%,0)" }, b: { opacity: 1, transform: centeredRest }, revealAt: .26 },
        { el: searchContent, a: { opacity: origin ? 0 : 1, transform: originMove },
          b: { opacity: 1, transform: noMove }, entersHero: Boolean(origin), liveControl: true }
      ];
      const rule = makeStraightRule(origin?.rect || compactRect, rect, Boolean(origin));
      if (rule) specs.push(rule.spec);
      if (carrier) {
        specs.push({ el: carrier.fg, a: { opacity: 1, transform: noMove },
          b: { opacity: 0, transform: move(carrier.dx, carrier.dy) }, heroCarrier: true, carrierIcon: true });
        specs.push({ el: carrier.icon, a: { transform: "scale(1)" }, b: { transform: "scale(" + carrier.iconScale + ")" }, heroCapsuleMotion: true });
        specs.push({ el: carrier.label, a: visible, b: hidden, heroCaption: true });
        specs.push({ el: carrier.paper, a: { opacity: 1, transform: noMove + " scaleX(1)" },
          b: { opacity: 0, transform: carrier.lineAim }, heroCarrier: true });
        if (heroHeading) specs.push({ el: heroHeading, a: { opacity: 1, transform: noMove },
          b: { opacity: 0, transform: move(0, -5) }, heroLogo: true });
      }
      return { origin, carrier, rule, specs, originDx, originDy, vvStartTop: vvLast?.top || 0 };
    }

    function writeVisual(el, values) {
      for (const [key, value] of Object.entries(values)) el.style[key] = value;
    }

    const visualKeys = spec => Object.keys(spec.a);
    function readVisual(spec) {
      const computed = getComputedStyle(spec.el);
      return Object.fromEntries(visualKeys(spec).map(key => [key, computed[key]]));
    }

    function cancelSceneMotion() {
      ++motionVersion;
      if (sceneTween) for (const motion of sceneTween.motions) motion.cancel();
      sceneTween = null;
    }

    function clearReturnScene() {
      if (!returnBridge) return;
      const { ghost, source, target, sourceVisibility, targetVisibility } = returnBridge;
      ghost.remove();
      source.style.visibility = sourceVisibility;
      target.style.visibility = targetVisibility;
      returnBridge = null;
    }

    function beginNativeReturn(duration, easing) {
      if (!returnBridge) return null;
      const { ghost, source, target, start, end } = returnBridge;
      if (!ghost.complete || !ghost.naturalWidth || !source.isConnected || !target.isConnected) {
        clearReturnScene();
        return null;
      }
      ghost.style.removeProperty("visibility");
      source.style.visibility = "hidden";
      target.style.visibility = "hidden";
      return ghost.animate([
        { opacity: 0, transform: noMove + " scale(1,1)" },
        { opacity: 1, transform: noMove + " scale(1,1)", offset: .25 },
        { opacity: 1, transform: move(end.left - start.left, end.top - start.top) +
          " scale(" + (end.width / start.width) + "," + (end.height / start.height) + ")" }
      ], { duration, easing, fill: "both" });
    }

    function playScene(opening) {
      if (!scene) return;
      const current = scene;
      const from = sceneTween ? current.specs.map(readVisual) : null;
      cancelSceneMotion();
      const generation = motionVersion;
      const timing = ctx.motion.springTiming(opening ? .38 : .32, 1);
      const canAnimate = !isReduced() && typeof searchContent.animate === "function";
      const motions = [];
      // If the keyboard moved the visual viewport after the opening settled,
      // rebase only the two foreground anchors before the native reverse.
      const vvShift = (vvLast?.top || 0) - current.vvStartTop;
      brandSlot.inert = true;
      actionsSlot.inert = true;
      cancelSlot.inert = !opening;
      cancelSlot.style.pointerEvents = opening ? "auto" : "none";
      if (current.carrier) {
        vaHero.style.opacity = "0";
        vaHero.style.pointerEvents = "none";
        vaHero.classList.remove("is-pressing");
      }
      for (const [i, spec] of current.specs.entries()) {
        const atOrigin = !vvShift ? spec.a : spec.liveControl ?
          { ...spec.a, transform: move(current.originDx, current.originDy - vvShift) } : spec.ruleAnchor ?
          { ...spec.a, transform: move(spec.ruleAnchor.x, spec.ruleAnchor.y - vvShift, spec.ruleAnchor.tail) } : spec.a;
        const atSearch = spec.carrierIcon && vvShift ?
          { ...spec.b, transform: move(current.carrier.dx, current.carrier.dy + vvShift) } : spec.b;
        const start = from?.[i] || (opening ? atOrigin : atSearch);
        const end = opening ? atSearch : atOrigin;
        writeVisual(spec.el, end);
        if (!canAnimate) continue;
        let frames = [start, end];
        let duration = timing.duration;
        let delay = 0;
        let easing = timing.easing;
        if (spec.heroLogo) {
          duration = 120;
          delay = opening ? 0 : Math.max(0, timing.duration - duration);
          easing = opening ? "cubic-bezier(.22,1,.36,1)" : "cubic-bezier(.22,.61,.36,1)";
        } else if (spec.entersHero || spec.heroCarrier) {
          if (opening && !from) delay = 60;
          if (!from) {
            // Hold the hero drawing until it reaches the native magnifier.
            // Both anchors are identical throughout their shared fade.
            if (opening) frames = [start,
              { ...end, opacity: start.opacity, offset: .69 },
              { ...end, opacity: end.opacity, offset: .94 }, end];
            else frames = [start, { ...start, opacity: end.opacity, offset: .28 },
              { ...start, opacity: end.opacity, offset: .42 }, end];
          }
        } else if (spec.heroCaption && !from) {
          if (opening) delay = 60;
          frames = opening ? [start, { ...end, offset: .55 }, end] : [start, { ...start, offset: .60 }, end];
        } else if (spec.heroCapsuleMotion && !from) {
          if (opening) delay = 60;
          frames = opening ? [start, { ...end, offset: .69 }, end] : [start, { ...start, offset: .42 }, end];
        } else if (spec.heroRule && !from) {
          if (opening) delay = 60;
          frames = opening ? [start, { ...start, offset: .66 }, end] : [start, { ...end, offset: .34 }, end];
        } else if (opening && !from && spec.revealAt) {
          frames = [start, { ...start, offset: spec.revealAt }, end];
        } else if (opening && !from && spec.exitBy) {
          frames = [start, { ...end, offset: spec.exitBy }, end];
        }
        motions.push(spec.el.animate(frames, { duration, delay, easing, fill: "both" }));
      }
      if (!opening && canAnimate) {
        const car = beginNativeReturn(timing.duration, timing.easing);
        if (car) motions.push(car);
      }
      if (motions.length) sceneTween = { motions, direction: opening ? "open" : "close" };
      const settled = () => {
        if (generation !== motionVersion || current !== scene) return;
        cancelSceneMotion();
        if (!opening) {
          finishCloseOverlay();
          return;
        }
        clearReturnScene();
        if (appMainEl && !ctx.overlays.getOpenLayer()) appMainEl.inert = true;
        syncVisualViewport();
        if (queuedBatch) {
          const matches = queuedBatch;
          queuedBatch = null;
          if (isSearchOpen && !searchResults.hidden && matches === renderedMatches)
            queueResultBatch(matches);
        }
      };
      if (motions.length) Promise.allSettled(motions.map(motion => motion.finished)).then(settled);
      else settled();
    }

    function discardScene() {
      cancelSceneMotion();
      clearReturnScene();
      if (scene) {
        for (const spec of scene.specs) {
          for (const key of visualKeys(spec)) spec.el.style.removeProperty(key);
        }
        scene.carrier?.layer.remove();
        scene.rule?.el.remove();
      }
      scene = null;
      searchTrack.style.removeProperty("--e01-search-end-reserve");
      vaHero?.style.removeProperty("opacity");
      vaHero?.style.removeProperty("pointer-events");
      document.body.classList.remove("e01-hero-origin");
      brandSlot.inert = false;
      actionsSlot.inert = false;
      cancelSlot.inert = true;
      cancelSlot.style.removeProperty("pointer-events");
    }

    const pictureBounds = image => {
      const box = image.getBoundingClientRect();
      const bounds = { left: box.left, top: box.top, width: box.width, height: box.height };
      if (getComputedStyle(image).objectFit === "contain" && image.naturalWidth && image.naturalHeight) {
        const size = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
        bounds.width = image.naturalWidth * size;
        bounds.height = image.naturalHeight * size;
        bounds.left += (box.width - bounds.width) / 2;
        bounds.top += (box.height - bounds.height) / 2;
      }
      return bounds;
    };
    const beginReturnScene = () => {
      clearReturnScene();
      if (isReduced() || searchResults.hidden || !appScrollEl) return;
      // Match an already painted cutout on both surfaces, by ID and source.
      // Limit this to one on-screen image; rows, badges and text never fly.
      const threshold = topbarEl.getBoundingClientRect().bottom + 8;
      const viewport = window.visualViewport;
      if (viewport && (viewport.height < innerHeight * .84 || viewport.offsetTop > 12)) return;
      const edge = (viewport?.height || innerHeight) * .92;
      const isPainted = img => img && !img.hidden && img.complete && img.naturalWidth > 0;
      const inFrame = box => box.top >= threshold && box.top + box.height <= edge &&
        box.left >= -1 && box.left + box.width <= innerWidth + 1 && box.width >= 26 && box.height >= 16;
      for (const row of Array.from(searchResultGrid.children).slice(0, 8)) {
        const source = row.querySelector(".search-row-thumb img.vehicle-mini-cutout");
        if (!row.dataset.id || !isPainted(source)) continue;
        const start = pictureBounds(source);
        if (!inFrame(start)) continue;
        const selector = "#contentRoot .lookup-card[data-id=" + CSS.escape(row.dataset.id) + "] .card-visual.has-cutout img";
        let match;
        for (const target of document.querySelectorAll(selector)) {
          if (!isPainted(target) || source.currentSrc !== target.currentSrc) continue;
          const end = pictureBounds(target);
          if (!inFrame(end) || Math.abs(start.width / start.height - end.width / end.height) > .12 ||
              Math.abs(end.left - start.left) > innerWidth * .18 || Math.abs(end.top - start.top) > 100) continue;
          match = { target, end };
          break;
        }
        if (!match) continue;
        const { target, end } = match;
        const ghost = document.createElement("img");
        ghost.className = "e01-return-car";
        ghost.alt = "";
        ghost.setAttribute("aria-hidden", "true");
        ghost.src = source.currentSrc;
        Object.assign(ghost.style, { position: "fixed", pointerEvents: "none", zIndex: "42",
          left: start.left + "px", top: start.top + "px", width: start.width + "px",
          height: start.height + "px", maxWidth: "none", transformOrigin: "0 0",
          willChange: "transform, opacity", visibility: "hidden" });
        document.body.append(ghost);
        returnBridge = { ghost, source, target, start, end,
          sourceVisibility: source.style.visibility, targetVisibility: target.style.visibility, active: false };
        break;
      }
    };

    const settleClosingQuery = () => {
      if (!clearQueryOnReturn) return;
      clearQueryOnReturn = false;
      searchInput.value = "";
      syncSearchClearUI(false);
    };

    const ownsDepartingSearchFocus = node => node === document.body || searchOverlay.contains(node) ||
      searchContent.contains(node) || cancelSlot.contains(node);
    document.addEventListener("focusin", event => {
      if (!isSearchOpen && restoreSearchFocus && !returningSearchFocus && !ownsDepartingSearchFocus(event.target)) {
        restoreSearchFocus = false;
      }
    });

    function finishCloseOverlay(forNavigation = false) {
      if (!overlayVisible) return;
      const ownedFocusBeforeTeardown = ownsDepartingSearchFocus(document.activeElement);
      overlayVisible = false;
      isSearchOpen = false;
      settleClosingQuery();
      clearPlaneMotion();
      discardScene();
      searchOverlay.classList.remove("is-visible");
      searchOverlay.setAttribute("aria-hidden", "true");
      searchOverlay.inert = true;
      document.body.classList.remove("search-overlay-open");
      if (appMainEl) appMainEl.inert = false;
      if (appScrollEl && appScrollEl.scrollTop !== savedAppScrollTop) appScrollEl.scrollTop = savedAppScrollTop;
      if (!forNavigation) ctx.searchDock?.resumeAfterSearch();
      if (!forNavigation && ctx.state.search) {
        ctx.state.search = "";
        ctx.renderMain({ flip: false, reason: "clear-search" });
      }
      if (!forNavigation && restoreSearchFocus && ownedFocusBeforeTeardown &&
          ownsDepartingSearchFocus(document.activeElement) && !ctx.overlays.getOpenLayer()) {
        returningSearchFocus = true;
        (searchInput.tabIndex === 0 ? searchInput : vaHero)?.focus({ preventScroll: true });
        returningSearchFocus = false;
      }
      restoreSearchFocus = false;
      syncVisualViewport();
    }

    const openSearch = () => {
      if (ctx.desktopWorkbench.matches || isSearchOpen) return;
      const origin = pendingHero;
      pendingHero = null;
      const reopening = overlayVisible;
      if (reopening) {
        clearReturnScene();
        settleClosingQuery();
      } else {
        scene = createScene(origin);
        overlayVisible = true;
        searchOverlay.inert = false;
        searchOverlay.setAttribute("aria-hidden", "false");
        searchOverlay.classList.add("is-visible");
      }
      isSearchOpen = true;
      restoreSearchFocus = false;
      playScene(true);
      // Keep the local focus call in the trusted click stack. Populate the
      // panels and isolate the catalogue afterwards, not before UIKit focus.
      const inputTurn = ++searchInputTurn;
      queueMicrotask(() => {
        if (inputTurn !== searchInputTurn || !isSearchOpen) return;
        if (!ctx.overlays.getOpenLayer() && appMainEl) appMainEl.inert = true;
        if (searchInput.value.trim()) {
          if (lastRenderedQuery !== searchInput.value) renderSearchResults(true);
        } else {
          showSearchIdle();
          lastRenderedQuery = "";
          if (reopening) searchScroll.scrollTop = 0;
        }
      });
    };

    const closeSearch = ({ restoreFocus = false, forNavigation = false } = {}) => {
      if (!isSearchOpen && !overlayVisible) return;
      if (!isSearchOpen && !forNavigation) return;
      ++searchInputTurn;
      if (isSearchOpen && !forNavigation && !sceneTween) beginReturnScene();
      stopResultBatches();
      restoreSearchFocus = restoreFocus && ownsDepartingSearchFocus(document.activeElement);
      isSearchOpen = false;
      isComposing = false;
      pendingCompositionRender = false;
      clearQueryOnReturn = !forNavigation;
      if (forNavigation) {
        searchInput.value = ctx.state.search;
        syncSearchClearUI(Boolean(searchInput.value));
      }
      lastRenderedQuery = "\x00";
      const immediate = forNavigation || isReduced() || typeof searchContent.animate !== "function";
      if (immediate && document.activeElement === searchInput) searchInput.blur();
      if (forNavigation) finishCloseOverlay(true);
      else playScene(false);
      if (!immediate && document.activeElement === searchInput) searchInput.blur();
    };

    ctx.reducedMotion.addEventListener("change", () => {
      if (!overlayVisible || !isReduced() || !scene) return;
      clearPlaneMotion();
      clearReturnScene();
      playScene(isSearchOpen);
    });

    searchInput.addEventListener("focusout", () => {
      if (!ctx.desktopWorkbench.matches || overlayVisible) return;
      if (document.activeElement === searchInput) return;
      vaHero?.style.removeProperty("opacity");
      vaHero?.style.removeProperty("pointer-events");
      ctx.searchDock?.restore();
    });

    const commitRecentSearch = (rawQuery) => {
      const q = String(rawQuery || "").trim();
      if (!q || recentSearches[0] === q) return;
      recentSearches = [q, ...recentSearches.filter(item => item !== q)].slice(0, 8);
      saveStoredList(HISTORY_KEY, recentSearches);
      renderRecentSearches();
    };

    const recordViewed = (id) => {
      if (!id || !ctx.runtime.VEHICLE_MAP[id] || recentViewedIds[0] === id) return;
      recentViewedIds = [id, ...recentViewedIds.filter(item => item !== id)].slice(0, 4);
      saveStoredList(VIEWED_KEY, recentViewedIds);
      renderRecentViewed();
    };

    const onDesktopEnter = () => {
      if (overlayVisible) finishCloseOverlay(true);
      else if (document.activeElement !== searchInput) {
        vaHero?.style.removeProperty("opacity");
        vaHero?.style.removeProperty("pointer-events");
      }
      brandSlot.inert = false;
      actionsSlot.inert = false;
      cancelSlot.inert = true;
      const currentQ = searchInput.value;
      if (ctx.state.search !== currentQ) {
        ctx.state.search = currentQ;
        ctx.renderMain({ flip: false, reason: "search-input" });
      }
      ctx.searchDock?.restore();
    };

    let vvRaf = 0;
    let vvLast = null;
    function syncVisualViewport() {
      vvRaf = 0;
      if (sceneTween) return;
      if (ctx.desktopWorkbench.matches || !overlayVisible) {
        if (vvLast) {
          vvLast = null;
          topbarEl.style.removeProperty("--vv-offset-top");
          searchScroll.style.removeProperty("--vv-offset-top");
          searchScroll.style.removeProperty("--vv-keyboard");
        }
        return;
      }
      const vv = window.visualViewport;
      const h = Math.round(vv ? vv.height : window.innerHeight);
      const top = Math.round(vv ? vv.offsetTop : 0);
      const kb = Math.max(0, Math.round(window.innerHeight - h - top));
      if (vvLast?.top === top && vvLast?.kb === kb) return;
      vvLast = { top, kb };
      topbarEl.style.setProperty("--vv-offset-top", top + "px");
      searchScroll.style.setProperty("--vv-offset-top", top + "px");
      searchScroll.style.setProperty("--vv-keyboard", kb + "px");
    }

    const scheduleVvSync = () => {
      if (overlayVisible && !sceneTween && !vvRaf) vvRaf = requestAnimationFrame(syncVisualViewport);
    };
    window.visualViewport?.addEventListener("resize", scheduleVvSync);
    window.visualViewport?.addEventListener("scroll", scheduleVvSync, { passive: true });
    window.addEventListener("resize", scheduleVvSync, { passive: true });
    ctx.desktopWorkbench.addEventListener("change", () => {
      if (!ctx.desktopWorkbench.matches) {
        if (document.activeElement === searchInput && ctx.home.isLookupActive() && !ctx.overlays.getOpenLayer()) openSearch();
        else cancelSlot.inert = true;
      }
      scheduleVvSync();
    });

    const pressHero = () => {
      if (!ctx.desktopWorkbench.matches && !overlayVisible && !isReduced()) pressedHero = readHeroOrigin();
      if (isReduced()) return;
      vaHero?.classList.add("is-pressing");
      clearTimeout(heroPressTimer);
      heroPressTimer = setTimeout(() => vaHero?.classList.remove("is-pressing"), 90);
    };
    vaHero?.addEventListener("pointerdown", pressHero, { passive: true });
    vaHero?.addEventListener("pointercancel", () => { pressedHero = null; }, {passive: true});
    vaHero?.addEventListener("click", () => {
      if (isSearchOpen || overlayVisible) return;
      if (ctx.desktopWorkbench.matches) {
        searchInput.focus({ preventScroll: true });
        return;
      }
      pendingHero = pressedHero || readHeroOrigin();
      pressedHero = null;
      openSearch();
      searchInput.focus({ preventScroll: true });
    });

    searchOverlay.addEventListener("click", event => {
      if (isSearchOpen || !overlayVisible || !scene?.origin || event.detail === 0 ||
          event.target.closest("button, a, input") || Number(getComputedStyle(tint).opacity) > .24) return;
      const { left, top, width, height } = scene.origin.rect;
      if (event.clientX < left || event.clientX > left + width || event.clientY < top || event.clientY > top + height) return;
      openSearch();
      searchInput.focus({ preventScroll: true });
    });

    searchInput.addEventListener("focus", () => {
      if (returningSearchFocus) return;
      if (ctx.desktopWorkbench.matches) {
        ctx.searchDock?.takeOver();
        if (vaHero) {
          vaHero.style.opacity = "0";
          vaHero.style.pointerEvents = "none";
        }
        return;
      }
      openSearch();
    });
    searchInput.addEventListener("click", () => {
      if (ctx.desktopWorkbench.matches) return;
      if (!isSearchOpen) openSearch();
      if (document.activeElement !== searchInput) searchInput.focus({ preventScroll: true });
    });

    document.addEventListener("keydown", event => {
      if (event.key !== "Tab" || event.defaultPrevented || !isSearchOpen || ctx.overlays.getOpenLayer()) return;
      const links = "button, a[href], input, [tabindex]";
      const controls = [searchInput, ...searchContent.querySelectorAll("button"),
        cancelBtn, ...searchOverlay.querySelectorAll(links)];
      const canFocus = node => (node === searchInput || node.tabIndex >= 0) &&
        !node.matches(":disabled") && !node.closest("[inert], [hidden]") && node.getClientRects().length;
      const step = event.shiftKey ? -1 : 1;
      let next = controls.indexOf(document.activeElement);
      if (next < 0 || !canFocus(controls[next])) next = step < 0 ? controls.length : -1;
      for (let checked = 0; checked < controls.length; checked++) {
        next = (next + step + controls.length) % controls.length;
        const node = controls[next];
        if (!canFocus(node)) continue;
        event.preventDefault();
        node.focus();
        return;
      }
    });

    appMainEl?.addEventListener("focusin", () => {
      if (isSearchOpen && !ctx.overlays.getOpenLayer()) searchInput.focus({ preventScroll: true });
    });
    searchInput.addEventListener("compositionstart", () => {
      isComposing = true;
    });
    const applyDesktopQuery = q => {
      if (ctx.state.search === q) return;
      ctx.state.search = q;
      ctx.renderMain({ flip: false, reason: "search-input" });
    };
    searchInput.addEventListener("compositionend", () => {
      isComposing = false;
      if (!pendingCompositionRender) return;
      pendingCompositionRender = false;
      if (ctx.desktopWorkbench.matches) applyDesktopQuery(searchInput.value);
      else if (isSearchOpen) requestAnimationFrame(() => {
        if (!isComposing && isSearchOpen) renderSearchResults(false);
      });
    });

    cancelBtn.addEventListener("click", (e) => {
      e.preventDefault();
      closeSearch({ restoreFocus: e.detail === 0 });
    });

    clearHistoryBtn.addEventListener("click", () => {
      recentSearches = [];
      saveStoredList(HISTORY_KEY, recentSearches);
      renderRecentSearches();
    });
    clearViewedBtn.addEventListener("click", () => {
      recentViewedIds = [];
      saveStoredList(VIEWED_KEY, recentViewedIds);
      renderRecentViewed();
    });

    recentChips.addEventListener("click", (e) => {
      const chip = e.target.closest(".history-chip[data-query]");
      if (!chip) return;
      searchInput.value = chip.dataset.query;
      syncSearchClearUI(true);
      renderSearchResults(true);
      searchInput.focus({ preventScroll: true });
    });

    const handleSearchCardClick = (e) => {
      const trigger = e.target.closest(".search-row[data-id]");
      if (!trigger) return;
      const id = trigger.dataset.id;
      if (!id || !ctx.runtime.VEHICLE_MAP[id]) return;
      if (searchInput.value.trim()) commitRecentSearch(searchInput.value);
      recordViewed(id);
      if (document.activeElement === searchInput) searchInput.blur();
      ctx.drawer.openDrawer(id, trigger);
    };
    const warmSearchCard = e => {
      const id = e.target.closest(".search-row[data-id]")?.dataset.id;
      if (id) ctx.drawer.warmVehiclePhoto?.(id);
    };
    recentViewedGrid.addEventListener("pointerdown", warmSearchCard, { passive: true });
    searchResultGrid.addEventListener("pointerdown", warmSearchCard, { passive: true });
    recentViewedGrid.addEventListener("focusin", warmSearchCard);
    searchResultGrid.addEventListener("focusin", warmSearchCard);
    recentViewedGrid.addEventListener("click", handleSearchCardClick);
    searchResultGrid.addEventListener("click", handleSearchCardClick);

    let touchStartX = 0, touchStartY = 0, touchIgnore = false;
    searchScroll.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1 || e.target.closest(".chips-row")) {
        touchIgnore = true;
        return;
      }
      touchIgnore = false;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    const dismissKeyboardOnTouchEnd = (e) => {
      if (touchIgnore || isComposing || document.activeElement !== searchInput) return;
      const t = e.changedTouches?.[0];
      if (!t) return;
      const dx = Math.abs(t.clientX - touchStartX);
      const dy = Math.abs(t.clientY - touchStartY);
      const scrollable = searchScroll.scrollHeight - searchScroll.clientHeight > 8;
      if (scrollable && searchScroll.scrollTop > 0 && dy > 24 && dy > dx * 1.4) {
        searchInput.blur();
      }
    };
    searchScroll.addEventListener("touchend", dismissKeyboardOnTouchEnd, { passive: true });
    searchScroll.addEventListener("touchcancel", () => { touchIgnore = true; }, { passive: true });

    syncVisualViewport();
    renderRecentSearches();
    renderRecentViewed();
    cancelSlot.inert = true;
    searchOverlay.inert = true;

    return {
      isOpen: () => isSearchOpen || overlayVisible,
      close: closeSearch,
      recordViewed,
      syncSearchScope,
      searchAcrossCatalog,
      onDesktopEnter,
      handleInput: (q) => {
        syncSearchClearUI(q.length > 0);
        if (!ctx.desktopWorkbench.matches) {
          if (!isSearchOpen) openSearch();
          if (isComposing) { pendingCompositionRender = true; return; }
          renderSearchResults(false);
          return;
        }
        if (isComposing) { pendingCompositionRender = true; return; }
        applyDesktopQuery(q);
      },
      handleClear: () => {
        searchInput.value = "";
        syncSearchClearUI(false);
        if (!ctx.desktopWorkbench.matches) {
          if (!isSearchOpen) openSearch();
          renderSearchResults(true);
          searchInput.focus({ preventScroll: true });
          return;
        }
        ctx.state.search = "";
        searchInput.focus();
        ctx.renderMain({ flip: true, reason: "clear-search" });
      },
      submitEnter: () => {
        commitRecentSearch(searchInput.value);
        searchInput.blur();
      }
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createSearchOverlay = createSearchOverlay;
})();

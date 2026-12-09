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
    let searchPlaneMotion;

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

    const clamp01 = (x) => Math.max(0, Math.min(1, x));
    const smooth01 = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
    const range01 = (p, a, b) => clamp01((p - a) / (b - a));
    const lerp = (a, b, t) => a + (b - a) * t;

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
    let searchMode = null; // "hero" | "topbar"
    let pendingHeroRect = null;
    let restoreSearchFocus = false;
    let returningSearchFocus = false;
    let flight = null;
    let heroPressTimer = 0;
    let savedAppScrollTop = 0;
    let lastRenderedQuery = "\x00";
    let lastTopbarWidth = 0;
    let renderedMatches = [];
    let resultBatchFrame = 0;

    const stopResultBatches = () => {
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
      if (end < matches.length) {
        resultBatchFrame = requestAnimationFrame(() => {
          resultBatchFrame = 0;
          if (isSearchOpen && !searchResults.hidden && renderedMatches === matches) {
            appendResultBatch(matches, 24);
          }
        });
      }
    };
    let isComposing = false;
    let pendingCompositionRender = false;
    let recentPhotoFrame = 0;
    const geom = { trackWidth: 0 };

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
      searchPlaneMotion?.cancel();
      searchIdle.hidden = false;
      searchResults.hidden = true;
      searchEmpty.hidden = true;
      scheduleRecentPhotos();
    };

    const syncFlightQuery = () => {
      if (!flight) return;
      const label = searchInput.value || searchInput.placeholder;
      if (flight.small.textContent !== label) flight.small.textContent = label;
    };

    const renderSearchResults = (forceScrollReset = false) => {
      syncFlightQuery();
      const raw = searchInput.value;
      const trimmed = raw.trim();
      if (!trimmed) {
        showSearchIdle();
        if (forceScrollReset || lastRenderedQuery !== "") searchScroll.scrollTop = 0;
        lastRenderedQuery = "";
        return;
      }
      const matches = U.normalizeText(trimmed).trim() ? ctx.filters.getFilteredVehicles({ query: trimmed }) : [];
      const empty = matches.length === 0;
      const changedPlane = !searchIdle.hidden || empty !== !searchEmpty.hidden;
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
          appendResultBatch(renderedMatches, 16);
        }
      }
      if (changedPlane) {
        searchPlaneMotion?.cancel();
        if (!ctx.reducedMotion.matches) {
          searchPlaneMotion = (empty ? searchEmpty : searchResults).animate([
            { opacity: .58, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }
          ], { duration: 150, easing: "cubic-bezier(.16,1,.3,1)" });
        }
      }
      if (forceScrollReset || raw !== lastRenderedQuery) {
        searchScroll.scrollTop = 0;
      }
      lastRenderedQuery = raw;
    };

    const measureTopbarGeometry = () => {
      if (ctx.desktopWorkbench.matches) return;
      geom.trackWidth = searchTrack.offsetWidth;
      lastTopbarWidth = topbarEl.clientWidth;
    };

    const applyTransitionFrame = (rawP) => {
      if (ctx.desktopWorkbench.matches) return;
      const p = clamp01(rawP);

      const sideOut = Math.min(1, p * 1.35);
      const sideAlpha = 1 - sideOut;
      brandSlot.style.opacity = sideAlpha.toFixed(3);
      brandSlot.style.transform = `translate3d(${(-10 * sideOut).toFixed(2)}px,0,0) scale(${(1 - 0.08 * sideOut).toFixed(4)})`;
      actionsSlot.style.opacity = sideAlpha.toFixed(3);
      actionsSlot.style.transform = `translate3d(${(12 * sideOut).toFixed(2)}px,0,0) scale(${(1 - 0.08 * sideOut).toFixed(4)})`;
      const sideInteractive = p <= 0.2;
      brandSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
      actionsSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
      brandSlot.inert = !sideInteractive;
      actionsSlot.inert = !sideInteractive;

      const cancelIn = Math.max(0, (p - 0.15) / 0.85);
      cancelSlot.style.opacity = cancelIn.toFixed(3);
      cancelSlot.style.transform = `translate3d(${(18 * (1 - cancelIn)).toFixed(2)}px,-50%,0)`;
      const cancelReady = p > 0.45 && isSearchOpen;
      cancelSlot.style.pointerEvents = cancelReady ? "auto" : "none";
      cancelSlot.inert = !cancelReady;
    };

    const paintOverlay = (rawP) => {
      const p = clamp01(rawP);
      const fog = smooth01(range01(p, 0.03, 0.73));
      const fade = smooth01(range01(p, 0, 0.45)) * (1 - fog);
      searchOverlay.style.setProperty("--blur-alpha", fade.toFixed(3));
      searchOverlay.style.setProperty("--tint-alpha", fog.toFixed(3));
      searchScroll.style.opacity = smooth01(range01(p, 0.32, 0.86)).toFixed(3);
      const r1 = smooth01(range01(p, 0.18, 0.91));
      const r2 = smooth01(range01(p, 0.26, 0.96));
      regionRecentSearch.style.opacity = r1.toFixed(3);
      regionRecentSearch.style.transform = `translate3d(0,${(10 * (1 - r1)).toFixed(2)}px,0)`;
      regionRecentViewed.style.opacity = r2.toFixed(3);
      regionRecentViewed.style.transform = `translate3d(0,${(12 * (1 - r2)).toFixed(2)}px,0)`;
    };

    // ===== E01 hero → full-screen search flight (visual carrier + crossfade) =====
    const isReduced = () => ctx.reducedMotion.matches;

    const buildFlight = (fromRect, departure = null) => {
      const el = document.createElement("div");
      el.className = "e01-flight";
      el.setAttribute("aria-hidden", "true");
      const paper = document.createElement("div");
      paper.className = "e01-flight-paper";
      const fg = document.createElement("div");
      fg.className = "e01-flight-fg";

      const heroIcon = vaHero?.querySelector("svg");
      const icon = heroIcon ? heroIcon.cloneNode(true) : document.createElement("span");
      icon.classList.add("e01-flight-icon");
      if (heroIcon) {
        const ics = getComputedStyle(heroIcon);
        icon.style.width = ics.width;
        icon.style.height = ics.height;
        icon.style.color = ics.color;
      }
      const heroSpan = vaHero?.querySelector("span");
      const big = document.createElement("span");
      big.className = "e01-flight-big";
      big.textContent = heroSpan?.textContent || "搜索车辆、品牌或现实原型";
      if (heroSpan) {
        const hs = getComputedStyle(heroSpan);
        big.style.font = hs.font;
        big.style.color = hs.color;
        big.style.letterSpacing = hs.letterSpacing;
      }
      const small = document.createElement("span");
      small.className = "e01-flight-small";
      small.textContent = searchInput.value || searchInput.placeholder || "车名/品牌/原型";
      fg.append(icon, big, small);
      el.append(paper, fg);

      paper.style.left = fromRect.left + "px";
      paper.style.top = fromRect.top + "px";
      paper.style.width = fromRect.width + "px";
      paper.style.height = fromRect.height + "px";

      const iconRect = departure?.icon || (heroIcon
        ? heroIcon.getBoundingClientRect()
        : { left: fromRect.left + 12, top: fromRect.top + 11, width: 20, height: 20 });
      fg.style.left = iconRect.left + "px";
      fg.style.top = iconRect.top + "px";
      fg.style.height = iconRect.height + "px";
      const gap = vaHero ? parseFloat(getComputedStyle(vaHero).columnGap) || 12 : 12;
      big.style.left = (iconRect.width + gap) + "px";

      flight = {
        el, paper, fg, icon, big, small,
        from: fromRect,
        iconFrom: { left: iconRect.left, top: iconRect.top },
        labelFrames: departure?.labelFrames,
        to: null,
        iconTo: null
      };
    };

    const aimFlight = () => {
      if (!flight) return;
      const trackRect = searchContent.getBoundingClientRect();
      const iconEl = searchContent.querySelector(".search-icon");
      const iconRect = iconEl ? iconEl.getBoundingClientRect() : trackRect;
      const inputRect = searchInput.getBoundingClientRect();
      flight.to = { left: trackRect.left, top: trackRect.top, width: Math.max(1, trackRect.width), height: Math.max(1, trackRect.height) };
      flight.iconTo = { left: iconRect.left, top: iconRect.top };
      // Land the placeholder text where the real placeholder sits (icon inset + input padding),
      // so the small text never rides over the magnifier mid-flight.
      const padLeft = parseFloat(getComputedStyle(searchInput).paddingInlineStart) || 0;
      flight.textTarget = Math.max(0, inputRect.left - iconRect.left + padLeft);
      flight.small.style.left = flight.textTarget + "px";
      flight.small.style.maxWidth = Math.max(0, inputRect.width - padLeft - 8) + "px";
      flight.small.style.overflow = "hidden";
      flight.small.style.textOverflow = "ellipsis";
    };

    const resizeHeroFlight = () => {
      if (!flight || flight.labelFrames || !vaHero || !appScrollEl) return;
      // The cached departure predates the resize. Read the button in its
      // resting geometry, not under the search sheet's background retreat.
      const activeTransform = appScrollEl.style.transform;
      appScrollEl.style.transform = "none";
      const from = vaHero.getBoundingClientRect();
      const icon = vaHero.querySelector("svg")?.getBoundingClientRect();
      appScrollEl.style.transform = activeTransform;
      if (!from.width || !from.height) return;
      flight.from = from;
      flight.iconFrom = icon || { left: from.left + 12, top: from.top + 11 };
      Object.assign(flight.paper.style, {
        left: from.left + "px", top: from.top + "px",
        width: from.width + "px", height: from.height + "px"
      });
      flight.fg.style.left = flight.iconFrom.left + "px";
      flight.fg.style.top = flight.iconFrom.top + "px";
      if (icon) flight.fg.style.height = icon.height + "px";
      aimFlight();
      paintFlight(searchSpring.value);
    };

    const removeFlight = () => {
      clearTimeout(heroPressTimer);
      vaHero?.classList.remove("is-pressing");
      if (flight) {
        flight.el.remove();
        flight = null;
      }
      vaHero?.style.removeProperty("opacity");
      vaHero?.style.removeProperty("pointer-events");
      searchContent.style.removeProperty("opacity");
      searchTrack.style.removeProperty("opacity");
    };

    const resetHeroArtifacts = () => {
      removeFlight();
      if (appScrollEl) {
        appScrollEl.style.removeProperty("transform");
        appScrollEl.style.removeProperty("transform-origin");
        appScrollEl.style.removeProperty("will-change");
        appScrollEl.style.removeProperty("opacity");
      }
    };

    const paintFlight = (rawP, desktop = false) => {
      if (!flight || !flight.to) return;
      const k = clamp01(rawP);
      const { from, to, iconFrom, iconTo } = flight;
      const sx = to.width / from.width;
      const sy = to.height / from.height;
      flight.paper.style.transform = `translate3d(${((to.left - from.left) * k).toFixed(2)}px,${((to.top - from.top) * k).toFixed(2)}px,0) scale(${(1 + (sx - 1) * k).toFixed(4)},${(1 + (sy - 1) * k).toFixed(4)})`;
      flight.paper.style.opacity = (1 - smooth01(range01(k, 0.05, 0.65))).toFixed(3);
      // Align the foreground before its crossfade into the live input.
      // The paper still follows the original spring through the whole flight.
      const foreground = 1 - (1 - k) * (1 - smooth01(range01(k, 0.62, 0.93)));
      flight.fg.style.transform = `translate3d(${((iconTo.left - iconFrom.left) * foreground).toFixed(2)}px,${((iconTo.top - iconFrom.top) * foreground).toFixed(2)}px,0)`;
      const bigFade = smooth01(range01(k, 0.20, 0.56));
      const smallFade = smooth01(range01(k, 0.40, 0.76));
      const [bigFrom, smallFrom] = flight.labelFrames || [];
      flight.big.style.opacity = ((bigFrom?.opacity ?? 1) * (1 - bigFade)).toFixed(3);
      flight.small.style.opacity = ((smallFrom?.opacity ?? 0) * (1 - smallFade) + smallFade).toFixed(3);
      if (bigFrom) {
        flight.big.style.left = (bigFrom.left - iconFrom.left) + "px";
        const start = smallFrom.left - iconFrom.left;
        flight.small.style.left = (start + (flight.textTarget - start) * foreground) + "px";
      }
      const handoff = smooth01(range01(k, 0.80, 1));
      flight.el.style.opacity = (1 - handoff).toFixed(3);
      flight.el.style.display = k >= 0.999 ? "none" : "block";
      if (desktop) {
        searchTrack.style.opacity = handoff.toFixed(3);
      } else {
        searchContent.style.opacity = handoff.toFixed(3);
      }
      vaHero.style.opacity = "0";
    };

    // The dock expands to the full search width, reserving room for cancel.
    const getCancelReserve = () => {
      const w = cancelSlot.getBoundingClientRect().width || cancelSlot.offsetWidth;
      return Math.max(54, Math.ceil(w > 0 ? w + 8 : 60));
    };
    let restContent = null;
    const measureContentGeometry = (cancelReserve) => {
      restContent = {
        shift: parseFloat(searchTrack.style.getPropertyValue("--content-shift")) || 0,
        right: parseFloat(searchTrack.style.getPropertyValue("--content-right")) || 0,
        cancelReserve: cancelReserve ?? getCancelReserve()
      };
    };
    const setContentProgress = (rawP) => {
      if (!restContent) measureContentGeometry();
      const k = clamp01(rawP);
      searchTrack.style.setProperty("--content-shift", lerp(restContent.shift, 0, k).toFixed(2) + "px");
      searchTrack.style.setProperty("--content-right", lerp(restContent.right, restContent.cancelReserve, k).toFixed(2) + "px");
    };
    const setContentOpen = () => {
      searchTrack.style.setProperty("--content-shift", "0px");
      searchTrack.style.setProperty("--content-right", `${restContent.cancelReserve}px`);
    };
    const setContentRest = () => {
      restContent = null;
      searchTrack.style.removeProperty("--content-shift");
      searchTrack.style.removeProperty("--content-right");
    };

    const paintHeroSides = (p) => {
      const reduced = isReduced();
      const t = reduced ? (p > 0.5 ? 1 : 0) : smooth01(range01(p, 0, 0.40));
      brandSlot.style.opacity = (1 - t).toFixed(3);
      brandSlot.style.transform = reduced ? "none" : `translate3d(${(-18 * t).toFixed(2)}px,0,0) scale(${(1 - 0.07 * t).toFixed(4)})`;
      actionsSlot.style.opacity = (1 - t).toFixed(3);
      actionsSlot.style.transform = reduced ? "none" : `translate3d(${(16 * t).toFixed(2)}px,0,0) scale(${(1 - 0.06 * t).toFixed(4)})`;
      const sideInteractive = !reduced && p <= 0.2;
      brandSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
      actionsSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
      brandSlot.inert = !sideInteractive;
      actionsSlot.inert = !sideInteractive;

      const ct = reduced ? (p > 0.5 ? 1 : 0) : smooth01(range01(p, 0.72, 0.96));
      cancelSlot.style.opacity = ct.toFixed(3);
      cancelSlot.style.transform = reduced ? "translate3d(0,-50%,0)" : `translate3d(${(8 * (1 - ct)).toFixed(2)}px,-50%,0)`;
      const cancelReady = (reduced ? p > 0.5 : p > 0.75) && isSearchOpen;
      cancelSlot.style.pointerEvents = cancelReady ? "auto" : "none";
      cancelSlot.inert = !cancelReady;
    };

    const paintHeroCanvas = (p) => {
      const reduced = isReduced();
      // A03.2: the page recedes and fades while the warm canvas fades in behind it,
      // so the 0.968 + 10px retreat reads through the haze instead of being covered flat.
      if (appScrollEl) {
        appScrollEl.style.opacity = reduced
          ? (p > 0.5 ? "0" : "")
          : (1 - smooth01(range01(p, 0.02, 0.62))).toFixed(3);
      }
      searchOverlay.style.setProperty("--tint-alpha", (reduced ? (p > 0.5 ? 1 : 0) : smooth01(range01(p, 0.02, 0.70))).toFixed(3));
      searchScroll.style.opacity = (reduced ? (p > 0.5 ? 1 : 0) : smooth01(range01(p, 0.08, 0.34))).toFixed(3);
      const r1 = reduced ? (p > 0.5 ? 1 : 0) : smooth01(range01(p, 0.25, 0.90));
      const r2 = reduced ? (p > 0.5 ? 1 : 0) : smooth01(range01(p, 0.33, 0.98));
      regionRecentSearch.style.opacity = r1.toFixed(3);
      regionRecentSearch.style.transform = reduced ? "" : `translate3d(0,${(10 * (1 - r1)).toFixed(2)}px,0)`;
      regionRecentViewed.style.opacity = r2.toFixed(3);
      regionRecentViewed.style.transform = reduced ? "" : `translate3d(0,${(12 * (1 - r2)).toFixed(2)}px,0)`;
    };

    // Read viewport geometry before a spring frame changes overlay styles.
    let searchRetreatOrigin = "";
    const measureRetreatOrigin = () => {
      searchRetreatOrigin = '50% ' + (Math.max(1, window.innerHeight) * .08).toFixed(2) + 'px';
      if (appScrollEl && overlayVisible && !isReduced()) appScrollEl.style.transformOrigin = searchRetreatOrigin;
    };
    window.addEventListener("resize", () => {
      if (overlayVisible && !isReduced()) measureRetreatOrigin();
    }, { passive: true });

    const paintHeroFlow = (rawP) => {
      const p = clamp01(rawP);
      const reduced = isReduced();
      paintHeroSides(p);
      paintHeroCanvas(p);
      if (!reduced && appScrollEl) {
        appScrollEl.style.transform = `translate3d(0,${(10 * p).toFixed(2)}px,0) scale(${(1 - 0.032 * p).toFixed(4)})`;
        appScrollEl.style.willChange = p > 0.001 && p < 0.999 ? "transform" : "";
      }
      if (flight && !reduced) paintFlight(p);
      else if (reduced) searchContent.style.opacity = p > 0.5 ? "1" : "";
      else searchContent.style.opacity = smooth01(range01(p, 0.86, 1)).toFixed(3);
    };

    const paintTopbarFlow = (rawP) => {
      const p = clamp01(rawP);
      const reduced = isReduced();
      const t = reduced ? (p > 0.5 ? 1 : 0) : smooth01(range01(p, 0, 0.40));
      brandSlot.style.opacity = (1 - t).toFixed(3);
      brandSlot.style.transform = reduced ? "none" : `translate3d(${(-18 * t).toFixed(2)}px,0,0) scale(${(1 - 0.07 * t).toFixed(4)})`;
      actionsSlot.style.opacity = (1 - t).toFixed(3);
      actionsSlot.style.transform = reduced ? "none" : `translate3d(${(16 * t).toFixed(2)}px,0,0) scale(${(1 - 0.06 * t).toFixed(4)})`;
      const sideInteractive = !reduced && p <= 0.2;
      brandSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
      actionsSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
      brandSlot.inert = !sideInteractive;
      actionsSlot.inert = !sideInteractive;

      const ct = reduced ? (p > 0.5 ? 1 : 0) : smooth01(range01(p, 0.72, 0.96));
      cancelSlot.style.opacity = ct.toFixed(3);
      cancelSlot.style.transform = reduced ? "translate3d(0,-50%,0)" : `translate3d(${(8 * (1 - ct)).toFixed(2)}px,-50%,0)`;
      const cancelReady = (reduced ? p > 0.5 : p > 0.75) && isSearchOpen;
      cancelSlot.style.pointerEvents = cancelReady ? "auto" : "none";
      cancelSlot.inert = !cancelReady;

      const expand = smooth01(range01(p, 0.16, 1));
      setContentProgress(reduced ? (isSearchOpen ? 1 : 0) : expand);
      paintHeroCanvas(p);
      if (!reduced && appScrollEl) {
        appScrollEl.style.transform = `translate3d(0,${(10 * p).toFixed(2)}px,0) scale(${(1 - 0.032 * p).toFixed(4)})`;
        appScrollEl.style.willChange = p > 0.001 && p < 0.999 ? "transform" : "";
      }
    };

    const startTopbarExpand = (cancelReserve) => {
      searchMode = "topbar";
      applyTransitionFrame(0);
      measureContentGeometry(cancelReserve);
      paintTopbarFlow(0);
    };

    const startHeroFlight = (rect, departure, cancelReserve) => {
      searchMode = "hero";
      applyTransitionFrame(0);
      measureContentGeometry(cancelReserve);
      setContentOpen();
      if (isReduced()) {
        searchContent.style.opacity = "1";
        paintHeroFlow(1);
        return;
      }
      buildFlight(rect, departure);
      aimFlight();
      // Measure both ends before mounting the flight to avoid a second layout.
      document.body.appendChild(flight.el);
      vaHero.style.opacity = "0";
      vaHero.style.pointerEvents = "none";
      paintHeroFlow(0);
    };

    searchInput.addEventListener("focusout", () => {
      if (!ctx.desktopWorkbench.matches || overlayVisible) return;
      if (document.activeElement === searchInput) return;
      vaHero?.style.removeProperty("opacity");
      vaHero?.style.removeProperty("pointer-events");
      ctx.searchDock?.restore();
    });

    const finishCloseOverlay = (forNavigation = false) => {
      if (!overlayVisible) return;
      overlayVisible = false;
      resetHeroArtifacts();
      setContentRest();
      searchMode = null;
      paintOverlay(0);
      searchOverlay.classList.remove("is-visible");
      searchOverlay.setAttribute("aria-hidden", "true");
      searchOverlay.inert = true;
      document.body.classList.remove("search-overlay-open");
      if (appMainEl) appMainEl.inert = false;
      searchScroll.scrollTop = 0;
      if (appScrollEl) appScrollEl.scrollTop = savedAppScrollTop;
      if (!forNavigation) measureTopbarGeometry();
      applyTransitionFrame(0);
      if (!forNavigation) ctx.searchDock?.restore();
      if (!forNavigation && ctx.state.search) {
        ctx.state.search = "";
        ctx.renderMain({ flip: false, reason: "clear-search" });
      }
      if (!forNavigation && restoreSearchFocus && document.activeElement === document.body && !ctx.overlays.getOpenLayer()) {
        returningSearchFocus = true;
        (searchInput.tabIndex === 0 ? searchInput : vaHero)?.focus({ preventScroll: true });
        returningSearchFocus = false;
      }
      restoreSearchFocus = false;
    };

    const searchSpring = ctx.motion.createContinuousSpring({
      stiffness: 420,
      damping: 41,
      mass: 1,
      onUpdate(val) {
        if (searchMode === "hero") {
          paintHeroFlow(val);
        } else if (searchMode === "topbar") {
          paintTopbarFlow(val);
        } else {
          applyTransitionFrame(val);
          if (overlayVisible) paintOverlay(val);
        }
        if (!isSearchOpen && overlayVisible && val <= (searchMode === "hero" ? 0.012 : 0.04)) {
          finishCloseOverlay();
        }
      },
      onRest() {
        if (isSearchOpen) {
          if (appMainEl && !appMainEl.inert && !ctx.overlays.getOpenLayer()) appMainEl.inert = true;
        } else if (overlayVisible) {
          finishCloseOverlay();
        }
      }
    });

    ctx.reducedMotion.addEventListener("change", () => {
      if (!overlayVisible || !isReduced()) return;
      resetHeroArtifacts();
      searchSpring.snap(isSearchOpen ? 1 : 0);
    });

    const openSearch = () => {
      if (ctx.desktopWorkbench.matches || isSearchOpen) return;
      const heroRect = pendingHeroRect;
      pendingHeroRect = null;
      const reopening = overlayVisible;
      if (!overlayVisible) {
        if (!isReduced()) measureRetreatOrigin();
        // Read cancel width before showing the overlay and making the catalogue inert.
        const cancelReserve = getCancelReserve();
        const departure = ctx.searchDock?.takeOver();
        savedAppScrollTop = appScrollEl ? appScrollEl.scrollTop : 0;
        if (!geom.trackWidth || topbarEl.clientWidth !== lastTopbarWidth) measureTopbarGeometry();
        document.body.classList.add("search-overlay-open");
        overlayVisible = true;
        searchOverlay.inert = false;
        searchOverlay.setAttribute("aria-hidden", "false");
        searchOverlay.classList.add("is-visible");
        if (appScrollEl && !isReduced()) appScrollEl.style.transformOrigin = searchRetreatOrigin;
        // Apply inert at the end of this input turn, after the native focus call
        // returns, so it cannot synchronously lay out the catalogue during focus.
        queueMicrotask(() => {
          if (overlayVisible && isSearchOpen && !ctx.overlays.getOpenLayer() && appMainEl) appMainEl.inert = true;
        });
        if (heroRect || departure) {
          startHeroFlight(heroRect || departure.rect, heroRect ? null : departure, cancelReserve);
        } else {
          startTopbarExpand(cancelReserve);
        }
      }
      isSearchOpen = true;
      restoreSearchFocus = false;
      searchSpring.setParams(403, 38.4);
      searchSpring.setTarget(1);
      if (searchInput.value.trim()) {
        lastRenderedQuery = "\x00";
        requestAnimationFrame(() => {
          if (isSearchOpen && lastRenderedQuery !== searchInput.value) renderSearchResults(true);
        });
      } else {
        showSearchIdle();
        lastRenderedQuery = "";
        if (reopening) requestAnimationFrame(() => {
          if (isSearchOpen && lastRenderedQuery === "") searchScroll.scrollTop = 0;
        });
      }
    };

    const closeSearch = ({ restoreFocus = false, forNavigation = false } = {}) => {
      if (!isSearchOpen && !overlayVisible) return;
      stopResultBatches();
      restoreSearchFocus = restoreFocus;
      isSearchOpen = false;
      if (document.activeElement === searchInput) searchInput.blur();
      searchInput.value = forNavigation ? ctx.state.search : "";
      syncFlightQuery();
      syncSearchClearUI(Boolean(searchInput.value));
      lastRenderedQuery = "\x00";
      if (forNavigation) {
        finishCloseOverlay(true);
        searchSpring.snap(0);
        return;
      }
      searchSpring.setParams(570, 47.8);
      searchSpring.setTarget(0);
    };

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
      if (!isSearchOpen && !overlayVisible) {
        brandSlot.inert = false;
        actionsSlot.inert = false;
        cancelSlot.inert = true;
        return;
      }
      searchSpring.stop();
      resetHeroArtifacts();
      setContentRest();
      searchMode = null;
      isSearchOpen = false;
      overlayVisible = false;
      paintOverlay(0);
      searchOverlay.classList.remove("is-visible");
      searchOverlay.setAttribute("aria-hidden", "true");
      searchOverlay.inert = true;
      document.body.classList.remove("search-overlay-open");
      if (appMainEl) appMainEl.inert = false;
      brandSlot.style.removeProperty("opacity");
      brandSlot.style.removeProperty("transform");
      brandSlot.style.removeProperty("pointer-events");
      actionsSlot.style.removeProperty("opacity");
      actionsSlot.style.removeProperty("transform");
      actionsSlot.style.removeProperty("pointer-events");
      cancelSlot.style.removeProperty("opacity");
      cancelSlot.style.removeProperty("transform");
      cancelSlot.style.removeProperty("pointer-events");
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
    const syncVisualViewport = () => {
      vvRaf = 0;
      if (ctx.desktopWorkbench.matches) {
        topbarEl.style.removeProperty("--vv-offset-top");
        searchScroll.style.removeProperty("--vv-offset-top");
        searchScroll.style.removeProperty("--vv-keyboard");
        return;
      }
      const vv = window.visualViewport;
      const h = Math.round(vv ? vv.height : window.innerHeight);
      const top = Math.round(vv ? vv.offsetTop : 0);
      const kb = Math.max(0, Math.round(window.innerHeight - h - top));
      topbarEl.style.setProperty("--vv-offset-top", top + "px");
      searchScroll.style.setProperty("--vv-offset-top", top + "px");
      searchScroll.style.setProperty("--vv-keyboard", kb + "px");
    };
    const scheduleVvSync = () => {
      if (!vvRaf) vvRaf = requestAnimationFrame(syncVisualViewport);
    };
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", scheduleVvSync);
      window.visualViewport.addEventListener("scroll", scheduleVvSync);
    }
    let lastViewportWidth = window.innerWidth;
    window.addEventListener("resize", () => {
      scheduleVvSync();
      const width = window.innerWidth;
      const widthChanged = width !== lastViewportWidth;
      lastViewportWidth = width;
      if (!ctx.desktopWorkbench.matches && widthChanged) {
        measureTopbarGeometry();
        if (!isSearchOpen && !overlayVisible) applyTransitionFrame(0);
        else if (searchMode === "hero") resizeHeroFlight();
        else if (searchMode === "topbar" && restContent && ctx.searchDock) {
          restContent = { ...ctx.searchDock.restGeometry(), cancelReserve: getCancelReserve() };
          paintTopbarFlow(searchSpring.value);
        }
      }
    });
    ctx.desktopWorkbench.addEventListener("change", () => {
      scheduleVvSync();
      if (!ctx.desktopWorkbench.matches) {
        if (document.activeElement === searchInput && ctx.home.isLookupActive() && !ctx.overlays.getOpenLayer()) {
          openSearch();
          return;
        }
        measureTopbarGeometry();
        if (!isSearchOpen && !overlayVisible) {
          applyTransitionFrame(0);
          paintOverlay(0);
        }
      }
    });

    const pressHero = () => {
      if (isReduced()) return;
      vaHero?.classList.add("is-pressing");
      clearTimeout(heroPressTimer);
      heroPressTimer = setTimeout(() => vaHero?.classList.remove("is-pressing"), 90);
    };
    vaHero?.addEventListener("pointerdown", pressHero, { passive: true });
    vaHero?.addEventListener("click", () => {
      if (isSearchOpen || overlayVisible) return;
      if (ctx.desktopWorkbench.matches) {
        searchInput.focus({ preventScroll: true });
        return;
      }
      pendingHeroRect = vaHero.getBoundingClientRect();
      searchInput.focus({ preventScroll: true });
      if (!isSearchOpen) openSearch();
    });

    searchOverlay.addEventListener("click", (event) => {
      if (!vaHero || searchMode !== "hero" || isSearchOpen || !overlayVisible || searchSpring.value > .2 ||
          event.detail === 0 || event.target.closest("button, a, input")) return;
      const rect = vaHero.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) return;
      // The returning button is visible, but the overlay still owns pointer input.
      searchInput.focus({ preventScroll: true });
      if (!isSearchOpen) openSearch();
    });

    searchInput.addEventListener("focus", () => {
      if (returningSearchFocus) return;
      if (ctx.desktopWorkbench.matches) {
        ctx.searchDock?.takeOver();
        vaHero.style.opacity = "0";
        vaHero.style.pointerEvents = "none";
        return;
      }
      openSearch();
    });
    searchInput.addEventListener("click", () => {
      if (!ctx.desktopWorkbench.matches && !isSearchOpen) openSearch();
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
    if (!ctx.desktopWorkbench.matches) {
      measureTopbarGeometry();
      applyTransitionFrame(0);
      paintOverlay(0);
    }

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
          if (isComposing) { syncFlightQuery(); pendingCompositionRender = true; return; }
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

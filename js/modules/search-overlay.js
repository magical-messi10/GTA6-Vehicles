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
        const easing = "cubic-bezier(.24,.66,.28,1)";
        const subject = next === searchResults ? searchResultGrid : next;
        const distance = next === searchResults ? 4 : 2;
        searchPlaneMotions = [subject.animate([
          { opacity: next === searchResults ? .76 : .84, translate: "0 " + distance + "px" },
          { opacity: 1, translate: "0 0" }
        ], { duration: next === searchResults ? 162 : 134, easing })];
        if (next === searchResults) searchPlaneMotions.push(searchResultCountTitle.animate([
          { opacity: .84 }, { opacity: 1 }
        ], { duration: 128, easing }));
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
    let searchMode = null; // "hero" | "topbar"
    let pendingHeroRect = null;
    let restoreSearchFocus = false;
    let returningSearchFocus = false;
    let clearQueryOnReturn = false;
    let flight = null;
    let heroPressTimer = 0;
    let savedAppScrollTop = 0;
    let lastRenderedQuery = "\x00";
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
        const nextBatch = () => {
          resultBatchFrame = 0;
          if (!isSearchOpen || searchResults.hidden || renderedMatches !== matches) return;
          if (overlayVisible && searchSpring.value < .97 && !isReduced()) {
            resultBatchFrame = requestAnimationFrame(nextBatch);
            return;
          }
          appendResultBatch(matches, 20);
        };
        resultBatchFrame = requestAnimationFrame(nextBatch);
      }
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

    const syncFlightQuery = () => {
      if (!flight) return;
      const label = searchInput.value || searchInput.placeholder;
      if (flight.small.textContent !== label) flight.small.textContent = label;
    };

    const searchScrollKey = query => U.normalizeText(query).trim().replace(/\s+/g, " ");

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
      const reveal = preparePlaneSwap(empty ? searchEmpty : searchResults);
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
          appendResultBatch(renderedMatches, 12);
        }
      }
      reveal?.();
      if (forceScrollReset || searchScrollKey(raw) !== searchScrollKey(lastRenderedQuery)) {
        searchScroll.scrollTop = 0;
      }
      lastRenderedQuery = raw;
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
      if (brandSlot.inert === sideInteractive || !brandSlot.style.pointerEvents) {
        brandSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
        actionsSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
        brandSlot.inert = !sideInteractive;
        actionsSlot.inert = !sideInteractive;
      }

      const cancelIn = Math.max(0, (p - 0.15) / 0.85);
      cancelSlot.style.opacity = cancelIn.toFixed(3);
      cancelSlot.style.transform = `translate3d(${(18 * (1 - cancelIn)).toFixed(2)}px,-50%,0)`;
      const cancelReady = p > 0.45 && isSearchOpen;
      if (cancelSlot.inert === cancelReady || !cancelSlot.style.pointerEvents) {
        cancelSlot.style.pointerEvents = cancelReady ? "auto" : "none";
        cancelSlot.inert = !cancelReady;
      }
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

      const heroIcon = departure?.resting ? searchContent.querySelector(".search-icon") : vaHero?.querySelector("svg");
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
        directTopbar: Boolean(departure?.directTopbar),
        restingDock: Boolean(departure?.resting),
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
      if (flight.labelFrames) flight.big.style.left = (flight.labelFrames[0].left - flight.iconFrom.left) + "px";
      flight.small.style.maxWidth = Math.max(0, inputRect.width - padLeft - 8) + "px";
      flight.small.style.overflow = "hidden";
      flight.small.style.textOverflow = "ellipsis";
    };

    const resizeHeroFlight = () => {
      if (!flight || !vaHero || !appScrollEl) return;
      if (flight.labelFrames) {
        if (flight.restingDock && ctx.searchDock) {
          // The returning field must land on the resized dock, not its old portrait box.
          const compact = flight.directTopbar ? { shift: restContent?.shift || 0, right: restContent?.right || 0 } : ctx.searchDock.restGeometry();
          const track = searchTrack.getBoundingClientRect();
          const live = searchContent.getBoundingClientRect();
          const icon = searchContent.querySelector(".search-icon")?.getBoundingClientRect();
          const label = searchInput.getBoundingClientRect();
          const pad = parseFloat(getComputedStyle(searchInput).paddingInlineStart) || 0;
          const left = track.left + compact.shift;
          const width = Math.max(1, track.width - compact.shift - compact.right);
          const textLeft = left + label.left - live.left + pad;
          flight.from = { left, top: live.top, width, height: live.height };
          flight.iconFrom = { left: left + (icon ? icon.left - live.left : 12), top: icon?.top ?? live.top + 11 };
          flight.labelFrames = [{ left: textLeft, opacity: 0 }, { left: textLeft, opacity: 1 }];
          Object.assign(flight.paper.style, { left: left + "px", top: live.top + "px", width: width + "px", height: live.height + "px" });
          flight.fg.style.left = flight.iconFrom.left + "px";
          flight.fg.style.top = flight.iconFrom.top + "px";
        }
        aimFlight();
        paintFlight(searchSpring.value);
        return;
      }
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
      // A single painted magnifier and label. The native input remains focused
      // and operable behind the travelling visual until the foreground lands.
      const takeover = .81;
      const foreground = 1 - (1 - k) * (1 - smooth01(range01(k, .52, takeover)));
      flight.fg.style.transform = `translate3d(${((iconTo.left - iconFrom.left) * foreground).toFixed(2)}px,${((iconTo.top - iconFrom.top) * foreground).toFixed(2)}px,0)`;
      const bigFade = smooth01(range01(k, 0.20, 0.56));
      const smallFade = smooth01(range01(k, 0.40, 0.76));
      const [bigFrom, smallFrom] = flight.labelFrames || [];
      flight.big.style.opacity = ((bigFrom?.opacity ?? 1) * (1 - bigFade)).toFixed(3);
      flight.small.style.opacity = ((smallFrom?.opacity ?? 0) * (1 - smallFade) + smallFade).toFixed(3);
      if (bigFrom) {
        flight.small.style.translate = ((smallFrom.left - iconFrom.left - flight.textTarget) * (1 - foreground)).toFixed(2) + "px";
      }
      const liveOwnsForeground = k >= takeover;
      flight.fg.style.visibility = liveOwnsForeground ? "hidden" : "visible";
      flight.el.hidden = k >= .98;
      (desktop ? searchTrack : searchContent).style.opacity = liveOwnsForeground ? "1" : "0";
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
      if (brandSlot.inert === sideInteractive || !brandSlot.style.pointerEvents) {
        brandSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
        actionsSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
        brandSlot.inert = !sideInteractive;
        actionsSlot.inert = !sideInteractive;
      }

      const ct = reduced ? (p > 0.5 ? 1 : 0) : smooth01(range01(p, 0.51, 0.89));
      cancelSlot.style.opacity = ct.toFixed(3);
      cancelSlot.style.transform = reduced ? "translate3d(0,-50%,0)" : `translate3d(${(8 * (1 - ct)).toFixed(2)}px,-50%,0)`;
      const cancelReady = (reduced ? p > 0.5 : p > 0.61) && isSearchOpen;
      if (cancelSlot.inert === cancelReady || !cancelSlot.style.pointerEvents) {
        cancelSlot.style.pointerEvents = cancelReady ? "auto" : "none";
        cancelSlot.inert = !cancelReady;
      }
    };

    let returnBridge = null;
    let returningScene = false;
    const clearReturnScene = () => {
      if (returnBridge) {
        const { ghost, source, target, sourceVisibility, targetVisibility } = returnBridge;
        ghost.remove();
        source.style.visibility = sourceVisibility;
        target.style.visibility = targetVisibility;
        returnBridge = null;
      }
      returningScene = false;
      searchScroll.style.removeProperty("transform");
    };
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
      returningScene = true;
      // Match an already painted cutout on both surfaces, by ID and source.
      // Limit this to one on-screen image; rows, badges and text never fly.
      const threshold = topbarEl.getBoundingClientRect().bottom + 8;
      const viewport = window.visualViewport;
      if (viewport && (viewport.height < innerHeight * .84 || viewport.offsetTop > 12)) return;
      const edge = (viewport?.height || innerHeight) * .92;
      const scrollBox = appScrollEl.getBoundingClientRect();
      const phase = clamp01(searchSpring.value);
      const scale = 1 - .032 * phase;
      const baseX = scrollBox.left - appScrollEl.offsetWidth * .5 * (1 - scale);
      const baseY = scrollBox.top - 10 * phase - innerHeight * .08 * (1 - scale);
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
          const box = pictureBounds(target);
          const end = { left: baseX + (box.left - scrollBox.left) / scale,
            top: baseY + (box.top - scrollBox.top) / scale,
            width: box.width / scale, height: box.height / scale };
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
          willChange: "transform", visibility: "hidden" });
        document.body.append(ghost);
        returnBridge = { ghost, source, target, start, end,
          sourceVisibility: source.style.visibility, targetVisibility: target.style.visibility, active: false };
        break;
      }
    };
    const paintReturnScene = p => {
      if (!returningScene) return;
      if (!returnBridge) {
        // No real matching art: move the results one restrained beat away
        // as the catalogue takes over, never invent a vehicle transition.
        const lift = 7 * (1 - smooth01(range01(p, .43, .90)));
        searchScroll.style.transform = p >= .43 ? "translate3d(0," + (-lift).toFixed(2) + "px,0)" : "";
        return;
      }
      const { ghost, source, target, start, end } = returnBridge;
      if (!(source.isConnected && target.isConnected)) { clearReturnScene(); return; }
      if (!returnBridge.active && p <= .73 && p >= .43 && ghost.complete && ghost.naturalWidth) {
        returnBridge.active = true;
        ghost.style.visibility = "visible";
        source.style.visibility = "hidden";
        target.style.visibility = "hidden";
      }
      if (!returnBridge.active) return;
      // Keep the photo inside its thumbnail lane while result labels are still on screen.
      // Most of the swelling happens only after the catalogue has the stage.
      const t = p >= .43 ? .16 * (1 - smooth01(range01(p, .43, .73))) :
        .16 + .84 * (1 - smooth01(range01(p, .012, .43)));
      const x = lerp(start.left, end.left, t) - start.left;
      const y = lerp(start.top, end.top, t) - start.top - 4 * Math.sin(t * Math.PI);
      const sx = lerp(start.width, end.width, t) / start.width;
      const sy = lerp(start.height, end.height, t) / start.height;
      ghost.style.transform = "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px,0) scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
    };

    const paintHeroCanvas = (p) => {
      const reduced = isReduced();
      // Blend the planes over their physical crossing; do not replace
      // both canvases at a single normalized time.
      const cut = .38;
      const blend = reduced ? Number(p >= .5) : smooth01(range01(p, .28, .59));
      if (appScrollEl) appScrollEl.style.opacity = (1-blend).toFixed(3);
      searchOverlay.style.setProperty("--tint-alpha", blend.toFixed(3));
      searchScroll.style.opacity = blend.toFixed(3);
      const r1 = reduced ? (p > 0.5 ? 1 : 0) : .90 + .10 * smooth01(range01(p, cut, .84));
      const r2 = reduced ? (p > 0.5 ? 1 : 0) : .90 + .10 * smooth01(range01(p, cut, .93));
      regionRecentSearch.style.opacity = r1.toFixed(3);
      regionRecentSearch.style.transform = reduced ? "" : `translate3d(0,${(10 * (1 - r1)).toFixed(2)}px,0)`;
      regionRecentViewed.style.opacity = r2.toFixed(3);
      regionRecentViewed.style.transform = reduced ? "" : `translate3d(0,${(12 * (1 - r2)).toFixed(2)}px,0)`;
      if (!reduced) paintReturnScene(p);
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
      if (!reduced && appScrollEl && !appScrollEl.classList.contains("e02-bg-active")) {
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
      if (brandSlot.inert === sideInteractive || !brandSlot.style.pointerEvents) {
        brandSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
        actionsSlot.style.pointerEvents = sideInteractive ? "auto" : "none";
        brandSlot.inert = !sideInteractive;
        actionsSlot.inert = !sideInteractive;
      }

      const ct = reduced ? (p > 0.5 ? 1 : 0) : smooth01(range01(p, 0.51, 0.89));
      cancelSlot.style.opacity = ct.toFixed(3);
      cancelSlot.style.transform = reduced ? "translate3d(0,-50%,0)" : `translate3d(${(8 * (1 - ct)).toFixed(2)}px,-50%,0)`;
      const cancelReady = (reduced ? p > 0.5 : p > 0.61) && isSearchOpen;
      if (cancelSlot.inert === cancelReady || !cancelSlot.style.pointerEvents) {
        cancelSlot.style.pointerEvents = cancelReady ? "auto" : "none";
        cancelSlot.inert = !cancelReady;
      }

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

    const settleClosingQuery = () => {
      if (!clearQueryOnReturn) return;
      clearQueryOnReturn = false;
      searchInput.value = "";
      syncFlightQuery();
      syncSearchClearUI(false);
    };

    const ownsDepartingSearchFocus = node => node === document.body || searchOverlay.contains(node) ||
      searchContent.contains(node) || cancelSlot.contains(node);
    document.addEventListener("focusin", event => {
      if (!isSearchOpen && restoreSearchFocus && !returningSearchFocus && !ownsDepartingSearchFocus(event.target)) {
        restoreSearchFocus = false;
      }
    });

    const finishCloseOverlay = (forNavigation = false) => {
      if (!overlayVisible) return;
      const ownedFocusBeforeTeardown = ownsDepartingSearchFocus(document.activeElement);
      overlayVisible = false;
      settleClosingQuery();
      clearReturnScene();
      clearPlaneMotion();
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
      applyTransitionFrame(0);
      if (!forNavigation) ctx.searchDock?.restore();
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
    };

    const searchSpring = ctx.motion.createContinuousSpring({
      stiffness: 420,
      damping: 41,
      mass: 1,
      onUpdate(val) {
        if (!isSearchOpen && val < .45) settleClosingQuery();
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
      clearReturnScene();
      clearPlaneMotion();
      resetHeroArtifacts();
      searchSpring.snap(isSearchOpen ? 1 : 0);
    });

    const openSearch = () => {
      if (ctx.desktopWorkbench.matches || isSearchOpen) return;
      const heroRect = pendingHeroRect;
      pendingHeroRect = null;
      const reopening = overlayVisible;
      if (reopening) {
        clearReturnScene();
        settleClosingQuery();
      }
      if (!overlayVisible) {
        if (!isReduced()) measureRetreatOrigin();
        // Read cancel width before showing the overlay and making the catalogue inert.
        const cancelReserve = getCancelReserve();
        let departure = ctx.searchDock?.takeOver();
        if (!heroRect && !departure && !isReduced()) {
          const rect = searchContent.getBoundingClientRect();
          const icon = searchContent.querySelector(".search-icon")?.getBoundingClientRect();
          const label = searchInput.getBoundingClientRect();
          if (rect.width && icon) {
            const left = label.left + (parseFloat(getComputedStyle(searchInput).paddingInlineStart) || 0);
            departure = { rect, icon, resting: true, directTopbar: !document.body.classList.contains("s1-docked"), labelFrames: [{ left, opacity: 0 }, { left, opacity: 1 }] };
          }
        }
        savedAppScrollTop = appScrollEl ? appScrollEl.scrollTop : 0;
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
      if (isSearchOpen && !forNavigation) beginReturnScene();
      stopResultBatches();
      restoreSearchFocus = restoreFocus && ownsDepartingSearchFocus(document.activeElement);
      isSearchOpen = false;
      if (document.activeElement === searchInput) searchInput.blur();
      isComposing = false;
      pendingCompositionRender = false;
      clearQueryOnReturn = !forNavigation;
      if (forNavigation) {
        searchInput.value = ctx.state.search;
        syncFlightQuery();
        syncSearchClearUI(Boolean(searchInput.value));
      } else if (isReduced()) settleClosingQuery();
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
      if (!isSearchOpen) settleClosingQuery();
      searchSpring.stop();
      searchSpring.setMotion(0);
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

    // Keep readable catalogue mastheads out of the compact search field.
    // Only the overlapping portion is clipped; acrylic color/material and
    // all other scrolled content (including photos) are unchanged.
    const dockHeadingSelector = "#contentRoot .brand-gallery-head";
    const nearDockHeadings = new Set();
    const maskedDockHeadings = new Map();
    let dockHeadingFrame = 0;
    let dockObserver;
    const restoreDockHeading = el => {
      const previous = maskedDockHeadings.get(el);
      if (previous?.clip) el.style.clipPath = previous.clip;
      else el.style.removeProperty("clip-path");
      if (previous?.mask) el.style.maskImage = previous.mask;
      else el.style.removeProperty("mask-image");
      maskedDockHeadings.delete(el);
    };
    const paintDockHeadingIsolation = () => {
      dockHeadingFrame = 0;
      const body = document.body.classList;
      if (ctx.desktopWorkbench.matches || (!overlayVisible && !body.contains("s1-docked") && !body.contains("s1-catch"))) {
        for (const el of maskedDockHeadings.keys()) restoreDockHeading(el);
        return;
      }
      const bar = topbarEl.getBoundingClientRect();
      const changes = [];
      for (const el of nearDockHeadings) {
        if (!el.isConnected) { nearDockHeadings.delete(el); continue; }
        const box = el.getBoundingClientRect();
        if (box.height > 0 && box.top < bar.bottom && box.bottom > bar.top) {
          const inset = Math.max(0, Math.min(box.height, bar.bottom - box.top + 1));
          const visible = 1 - inset / box.height;
          const alpha = smooth01(range01(visible, .28, .70)).toFixed(3);
          const mask = "linear-gradient(to bottom, transparent " + inset.toFixed(1) + "px, rgba(0, 0, 0, " + alpha + ") " + (inset + 7).toFixed(1) + "px)";
          changes.push([el, "inset(" + inset.toFixed(1) + "px 0 0)", mask]);
        }
      }
      const retained = new Set(changes.map(([el]) => el));
      for (const el of maskedDockHeadings.keys()) if (!retained.has(el)) restoreDockHeading(el);
      for (const [el, clip, mask] of changes) {
        if (!maskedDockHeadings.has(el)) maskedDockHeadings.set(el, { clip: el.style.clipPath, mask: el.style.maskImage });
        if (el.style.clipPath !== clip) el.style.clipPath = clip;
        if (el.style.maskImage !== mask) el.style.maskImage = mask;
      }
    };
    function scheduleDockHeadingIsolation() {
      if (!dockHeadingFrame) dockHeadingFrame = requestAnimationFrame(paintDockHeadingIsolation);
    }
    if (appScrollEl && typeof IntersectionObserver === "function") {
      const observed = new Set();
      dockObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) nearDockHeadings.add(entry.target);
          else nearDockHeadings.delete(entry.target);
        }
        scheduleDockHeadingIsolation();
      }, { rootMargin: "72px 0px 0px 0px" });
      const observeHeadings = () => {
        const heads = new Set(document.querySelectorAll(dockHeadingSelector));
        for (const el of observed) if (!heads.has(el)) {
          dockObserver.unobserve(el);
          nearDockHeadings.delete(el);
          observed.delete(el);
        }
        for (const el of heads) if (!observed.has(el)) {
          dockObserver.observe(el);
          observed.add(el);
        }
        scheduleDockHeadingIsolation();
      };
      const catalog = document.getElementById("contentRoot");
      if (catalog) {
        new MutationObserver(records => {
          const hasHeading = nodes => Array.from(nodes).some(node => node.nodeType === 1 &&
            (node.matches(".brand-gallery-head") || node.querySelector(".brand-gallery-head")));
          if (records.some(record => hasHeading(record.addedNodes) || hasHeading(record.removedNodes))) observeHeadings();
        }).observe(catalog, { childList: true, subtree: true });
        observeHeadings();
      }
      appScrollEl.addEventListener("scroll", scheduleDockHeadingIsolation, { passive: true });
      new MutationObserver(scheduleDockHeadingIsolation).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }

    let vvRaf = 0;
    let lastVvTop = 0;
    const syncVisualViewport = () => {
      vvRaf = 0;
      if (ctx.desktopWorkbench.matches) {
        lastVvTop = 0;
        topbarEl.style.removeProperty("--vv-offset-top");
        searchScroll.style.removeProperty("--vv-offset-top");
        searchScroll.style.removeProperty("--vv-keyboard");
        return;
      }
      const vv = window.visualViewport;
      const h = Math.round(vv ? vv.height : window.innerHeight);
      const top = Math.round(vv ? vv.offsetTop : 0);
      const kb = Math.max(0, Math.round(window.innerHeight - h - top));
      // The keyboard can move the chrome between geometry capture and landing.
      // Move its known endpoint without forcing layout in the spring.
      if (flight?.to && top !== lastVvTop) {
        flight.to.top += top - lastVvTop;
        flight.iconTo.top += top - lastVvTop;
      }
      lastVvTop = top;
      topbarEl.style.setProperty("--vv-offset-top", top + "px");
      searchScroll.style.setProperty("--vv-offset-top", top + "px");
      searchScroll.style.setProperty("--vv-keyboard", kb + "px");
      scheduleDockHeadingIsolation();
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
      if (widthChanged && returningScene) clearReturnScene();
      if (!ctx.desktopWorkbench.matches && widthChanged) {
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

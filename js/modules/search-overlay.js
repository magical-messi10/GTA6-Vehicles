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
      const photo = ctx.catalog.getVehiclePhoto(v);
      if (photo?.src) {
        const preservePhoto = ["Vapid Rumpo", "Cartright Biff", "Vapid Dominator GTX"].includes(v.nameEn);
        const isStudio = !preservePhoto && !photo.reference;
        imgEl.width = photo.width;
        imgEl.height = photo.height;
        imgEl.classList.toggle("photo-contain", preservePhoto);
        imgEl.classList.toggle("is-studio", isStudio);
        imgEl.loading = eager ? "eager" : "lazy";
        const source = photo.thumb || photo.src;
        if (entry) entry.pendingPhoto = "";
        if (imgEl.getAttribute("src") !== source) {
          if (deferPhoto && entry) {
            imgEl.removeAttribute("src");
            entry.pendingPhoto = source;
          } else {
            imgEl.src = source;
          }
        }
        imgEl.hidden = false;
        if (emptyEl) emptyEl.hidden = true;
      } else {
        if (entry) entry.pendingPhoto = "";
        imgEl.removeAttribute("src");
        imgEl.classList.remove("photo-contain", "is-studio");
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
        '</span>';
      return {
        btn,
        img: btn.querySelector(".search-row-thumb > img"),
        empty: btn.querySelector(".search-row-empty"),
        title: btn.querySelector(".search-row-title"),
        proto: btn.querySelector(".search-row-proto"),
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
    let flight = null;
    let desktopFlightSpring = null;
    let heroPressTimer = 0;
    let savedAppScrollTop = 0;
    let lastRenderedQuery = "\x00";
    let lastTopbarWidth = 0;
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
      searchIdle.hidden = false;
      searchResults.hidden = true;
      searchEmpty.hidden = true;
      scheduleRecentPhotos();
    };

    const renderSearchResults = (forceScrollReset = false) => {
      const raw = searchInput.value;
      const trimmed = raw.trim();
      if (!trimmed) {
        showSearchIdle();
        if (forceScrollReset || lastRenderedQuery !== "") searchScroll.scrollTop = 0;
        lastRenderedQuery = "";
        return;
      }
      const tokens = U.normalizeText(trimmed).split(" ").filter(Boolean);
      const matches = tokens.length
        ? ctx.vehicles.filter(v => U.matchesText(tokens, v._searchNorm, v._searchCompact))
        : [];
      searchIdle.hidden = true;
      if (matches.length === 0) {
        searchResults.hidden = true;
        searchEmpty.hidden = false;
        searchResultGrid.replaceChildren();
      } else {
        searchEmpty.hidden = true;
        searchResults.hidden = false;
        searchResultCountTitle.textContent = `匹配到 ${matches.length} 辆载具`;
        const nodes = matches.map((v, idx) =>
          bindSearchRow(acquireRowEntry(resultPool, idx), v, idx < 8)
        );
        searchResultGrid.replaceChildren(...nodes);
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

    const buildFlight = (fromRect) => {
      const el = document.createElement("div");
      el.className = "e01-flight";
      el.setAttribute("aria-hidden", "true");
      const bg = document.createElement("div");
      bg.className = "e01-flight-bg";
      const paper = document.createElement("div");
      paper.className = "e01-flight-paper";
      const cream = document.createElement("div");
      cream.className = "e01-flight-cream";
      if (document.body.classList.contains("va-mode-c")) cream.classList.add("is-c");
      bg.append(paper, cream);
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
      el.append(bg, fg);
      document.body.appendChild(el);

      bg.style.left = fromRect.left + "px";
      bg.style.top = fromRect.top + "px";
      bg.style.width = fromRect.width + "px";
      bg.style.height = fromRect.height + "px";

      const iconRect = heroIcon
        ? heroIcon.getBoundingClientRect()
        : { left: fromRect.left + 12, top: fromRect.top + 11, width: 20, height: 20 };
      fg.style.left = iconRect.left + "px";
      fg.style.top = iconRect.top + "px";
      fg.style.height = iconRect.height + "px";
      const gap = vaHero ? parseFloat(getComputedStyle(vaHero).columnGap) || 12 : 12;
      big.style.left = (iconRect.width + gap) + "px";

      flight = {
        el, bg, paper, cream, fg, big, small,
        from: fromRect,
        iconFrom: { left: iconRect.left, top: iconRect.top },
        to: null,
        iconTo: null
      };
    };

    const aimFlight = () => {
      if (!flight) return;
      const trackRect = searchTrack.getBoundingClientRect();
      const iconEl = searchContent.querySelector(".search-icon");
      const iconRect = iconEl ? iconEl.getBoundingClientRect() : trackRect;
      const inputRect = searchInput.getBoundingClientRect();
      flight.to = { left: trackRect.left, top: trackRect.top, width: Math.max(1, trackRect.width), height: Math.max(1, trackRect.height) };
      flight.iconTo = { left: iconRect.left, top: iconRect.top };
      // Land the placeholder text where the real placeholder sits (icon inset + input padding),
      // so the small text never rides over the magnifier mid-flight.
      const padLeft = parseFloat(getComputedStyle(searchInput).paddingInlineStart) || 0;
      flight.small.style.left = Math.max(0, inputRect.left - iconRect.left + padLeft) + "px";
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
      flight.bg.style.transform = `translate3d(${((to.left - from.left) * k).toFixed(2)}px,${((to.top - from.top) * k).toFixed(2)}px,0) scale(${(1 + (sx - 1) * k).toFixed(4)},${(1 + (sy - 1) * k).toFixed(4)})`;
      // A03.2 direct-search fill blend: paper → cream over the first stretch of the flight.
      const creamA = smooth01(range01(k, 0.04, 0.45));
      flight.paper.style.opacity = (1 - creamA).toFixed(3);
      flight.cream.style.opacity = creamA.toFixed(3);
      flight.fg.style.transform = `translate3d(${((iconTo.left - iconFrom.left) * k).toFixed(2)}px,${((iconTo.top - iconFrom.top) * k).toFixed(2)}px,0)`;
      flight.big.style.opacity = (1 - smooth01(range01(k, 0.05, 0.32))).toFixed(3);
      flight.small.style.opacity = smooth01(range01(k, 0.30, 0.62)).toFixed(3);
      const handoff = smooth01(range01(k, 0.86, 1));
      flight.el.style.opacity = (1 - handoff).toFixed(3);
      flight.el.style.display = k >= 0.999 ? "none" : "block";
      if (desktop) {
        searchTrack.style.opacity = handoff.toFixed(3);
      } else {
        searchContent.style.opacity = handoff.toFixed(3);
        searchTrack.style.setProperty("--plate-op", handoff.toFixed(3));
      }
      vaHero.style.opacity = "0";
    };

    // S1 rest geometry is owned by app.js (--plate-l/--plate-r/--content-shift/--content-right).
    // The S2 state is the full track box with no content inset, so the plate only
    // travels from the docked box to the track edges (skew is kept in D).
    const getCancelReserve = () => {
      const w = cancelSlot.getBoundingClientRect().width || cancelSlot.offsetWidth;
      return Math.max(54, Math.ceil(w > 0 ? w + 8 : 60));
    };
    let restPlate = null;
    const measurePlateGeom = () => {
      restPlate = {
        l: parseFloat(searchTrack.style.getPropertyValue("--plate-l")) || 0,
        r: parseFloat(searchTrack.style.getPropertyValue("--plate-r")) || 0,
        shift: parseFloat(searchTrack.style.getPropertyValue("--content-shift")) || 0,
        clip: parseFloat(searchTrack.style.getPropertyValue("--content-right")) || 0,
        cancelReserve: getCancelReserve()
      };
    };
    const setPlateProgress = (rawP) => {
      if (!restPlate) measurePlateGeom();
      const k = clamp01(rawP);
      searchTrack.style.setProperty("--plate-l", lerp(restPlate.l, 0, k).toFixed(2) + "px");
      searchTrack.style.setProperty("--plate-r", lerp(restPlate.r, 0, k).toFixed(2) + "px");
      searchTrack.style.setProperty("--content-shift", lerp(restPlate.shift, 0, k).toFixed(2) + "px");
      searchTrack.style.setProperty("--content-right", lerp(restPlate.clip, restPlate.cancelReserve, k).toFixed(2) + "px");
      searchTrack.style.setProperty("--plate-op", "1");
    };
    const setPlateFull = () => {
      searchTrack.style.setProperty("--plate-l", "0px");
      searchTrack.style.setProperty("--plate-r", "0px");
      searchTrack.style.setProperty("--plate-op", "1");
    };
    const clearPlate = () => {
      ["--plate-op", "--plate-l", "--plate-r", "--content-shift", "--content-right"].forEach(prop => searchTrack.style.removeProperty(prop));
      restPlate = null;
    };
    const setContentOpen = () => {
      searchTrack.style.setProperty("--content-shift", "0px");
      searchTrack.style.setProperty("--content-right", `${getCancelReserve()}px`);
    };
    const setContentRest = () => {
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

    const paintHeroFlow = (rawP) => {
      const p = clamp01(rawP);
      const reduced = isReduced();
      paintHeroSides(p);
      paintHeroCanvas(p);
      if (!reduced && appScrollEl) {
        const vh = Math.max(1, window.innerHeight);
        appScrollEl.style.transformOrigin = `50% ${(vh * 0.08).toFixed(2)}px`;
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

      setPlateProgress(reduced ? 1 : p);
      paintHeroCanvas(p);
      if (!reduced && appScrollEl) {
        const vh = Math.max(1, window.innerHeight);
        appScrollEl.style.transformOrigin = `50% ${(vh * 0.08).toFixed(2)}px`;
        appScrollEl.style.transform = `translate3d(0,${(10 * p).toFixed(2)}px,0) scale(${(1 - 0.032 * p).toFixed(4)})`;
        appScrollEl.style.willChange = p > 0.001 && p < 0.999 ? "transform" : "";
      }
    };

    const startTopbarExpand = () => {
      searchMode = "topbar";
      applyTransitionFrame(0);
      measurePlateGeom();
      paintTopbarFlow(0);
    };

    const startHeroFlight = (rect) => {
      searchMode = "hero";
      applyTransitionFrame(0);
      measurePlateGeom();
      setContentOpen();
      setPlateFull();
      if (isReduced()) {
        searchTrack.style.setProperty("--plate-op", "1");
        searchContent.style.opacity = "1";
        paintHeroFlow(1);
        return;
      }
      buildFlight(rect);
      aimFlight();
      vaHero.style.opacity = "0";
      vaHero.style.pointerEvents = "none";
      searchTrack.style.setProperty("--plate-op", "0");
      paintHeroFlow(0);
    };

    const runDesktopHeroFlight = (rect) => {
      if (desktopFlightSpring || isSearchOpen || overlayVisible) return;
      searchInput.focus({ preventScroll: true });
      if (isReduced()) {
        vaHero.style.opacity = "0";
        vaHero.style.pointerEvents = "none";
        return;
      }
      searchTrack.style.opacity = "0";
      buildFlight(rect);
      aimFlight();
      vaHero.style.opacity = "0";
      vaHero.style.pointerEvents = "none";
      const spring = ctx.motion.createContinuousSpring({
        stiffness: 600,
        damping: 42,
        onUpdate: p => paintFlight(p, true),
        onRest: () => {
          desktopFlightSpring = null;
          removeFlight();
          // Desktop focus state owns the search: keep the page hero out until the input blurs.
          vaHero.style.opacity = "0";
          vaHero.style.pointerEvents = "none";
        }
      });
      desktopFlightSpring = spring;
      spring.setTarget(1);
    };

    // Desktop: the page hero yields to the topbar bar while the input is focused.
    searchInput.addEventListener("focusout", () => {
      if (!ctx.desktopWorkbench.matches || overlayVisible) return;
      if (document.activeElement === searchInput) return;
      vaHero?.style.removeProperty("opacity");
      vaHero?.style.removeProperty("pointer-events");
    });

    const finishCloseOverlay = () => {
      if (!overlayVisible) return;
      overlayVisible = false;
      resetHeroArtifacts();
      clearPlate();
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
      measureTopbarGeometry();
      applyTransitionFrame(0);
      if (ctx.state.search) {
        ctx.state.search = "";
        ctx.renderMain({ flip: false, reason: "clear-search" });
      }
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
          if (appMainEl && !ctx.overlays.getOpenLayer()) appMainEl.inert = true;
        } else if (overlayVisible) {
          finishCloseOverlay();
        }
      }
    });

    const openSearch = () => {
      if (ctx.desktopWorkbench.matches || isSearchOpen) return;
      const heroRect = pendingHeroRect;
      pendingHeroRect = null;
      const reopening = overlayVisible;
      if (!overlayVisible) {
        savedAppScrollTop = appScrollEl ? appScrollEl.scrollTop : 0;
        if (!geom.trackWidth || topbarEl.clientWidth !== lastTopbarWidth) measureTopbarGeometry();
        document.body.classList.add("search-overlay-open");
        overlayVisible = true;
        searchOverlay.inert = false;
        searchOverlay.setAttribute("aria-hidden", "false");
        searchOverlay.classList.add("is-visible");
        if (appMainEl) appMainEl.inert = true;
        if (heroRect) {
          startHeroFlight(heroRect);
        } else {
          startTopbarExpand();
        }
      }
      isSearchOpen = true;
      searchSpring.setParams(506, 43);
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

    const closeSearch = () => {
      if (!isSearchOpen && !overlayVisible) return;
      isSearchOpen = false;
      if (document.activeElement === searchInput) searchInput.blur();
      searchInput.value = "";
      syncSearchClearUI(false);
      lastRenderedQuery = "\x00";
      searchSpring.setParams(702, 53);
      searchSpring.setTarget(0);
    };

    const commitRecentSearch = (rawQuery) => {
      const q = String(rawQuery || "").trim();
      if (!q) return;
      recentSearches = [q, ...recentSearches.filter(item => item !== q)].slice(0, 8);
      saveStoredList(HISTORY_KEY, recentSearches);
      renderRecentSearches();
    };

    const recordViewed = (id) => {
      if (!id || !ctx.runtime.VEHICLE_MAP[id]) return;
      recentViewedIds = [id, ...recentViewedIds.filter(item => item !== id)].slice(0, 4);
      saveStoredList(VIEWED_KEY, recentViewedIds);
      renderRecentViewed();
    };

    const syncBookmark = () => {};

    const onDesktopEnter = () => {
      if (!isSearchOpen && !overlayVisible) {
        brandSlot.inert = false;
        actionsSlot.inert = false;
        cancelSlot.inert = true;
        return;
      }
      searchSpring.stop();
      resetHeroArtifacts();
      clearPlate();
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
    window.addEventListener("resize", () => {
      scheduleVvSync();
      if (!ctx.desktopWorkbench.matches && topbarEl.clientWidth !== lastTopbarWidth) {
        measureTopbarGeometry();
        if (!isSearchOpen && !overlayVisible) applyTransitionFrame(0);
      }
    });
    ctx.desktopWorkbench.addEventListener("change", () => {
      scheduleVvSync();
      if (!ctx.desktopWorkbench.matches) {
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
        runDesktopHeroFlight(vaHero.getBoundingClientRect());
        return;
      }
      pendingHeroRect = vaHero.getBoundingClientRect();
      searchInput.focus({ preventScroll: true });
      if (!isSearchOpen) openSearch();
    });

    searchInput.addEventListener("focus", () => {
      if (ctx.desktopWorkbench.matches) {
        vaHero.style.opacity = "0";
        vaHero.style.pointerEvents = "none";
        return;
      }
      openSearch();
    });
    searchInput.addEventListener("click", () => {
      if (!ctx.desktopWorkbench.matches && !isSearchOpen) openSearch();
    });
    appMainEl?.addEventListener("focusin", () => {
      if (isSearchOpen && !ctx.overlays.getOpenLayer()) searchInput.focus({ preventScroll: true });
    });
    searchInput.addEventListener("compositionstart", () => {
      isComposing = true;
    });
    searchInput.addEventListener("compositionend", () => {
      isComposing = false;
      if (!ctx.desktopWorkbench.matches && isSearchOpen && pendingCompositionRender) {
        pendingCompositionRender = false;
        requestAnimationFrame(() => renderSearchResults(false));
      }
    });

    cancelBtn.addEventListener("click", (e) => {
      e.preventDefault();
      closeSearch();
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
      syncBookmark,
      onDesktopEnter,
      handleInput: (q) => {
        syncSearchClearUI(q.length > 0);
        if (!ctx.desktopWorkbench.matches) {
          if (!isSearchOpen) openSearch();
          if (isComposing) { pendingCompositionRender = true; return; }
          renderSearchResults(false);
          return;
        }
        ctx.state.search = q;
        ctx.renderMain({ flip: false, reason: "search-input" });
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

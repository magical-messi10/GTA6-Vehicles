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
    let recentViewedIds = loadStoredList(VIEWED_KEY, 6, id => Boolean(ctx.runtime.VEHICLE_MAP[id]));

    const viewedPool = [];
    const resultPool = [];
    let searchCardSeq = 0;

    const createSearchCardNode = () => {
      const suffix = "search-" + (++searchCardSeq);
      const card = document.createElement("article");
      card.className = "lookup-card";
      card.innerHTML = ctx.catalog.cardFaceMarkup({
        suffix,
        visual: '<span class="card-visual"><img decoding="async" draggable="false" alt="" hidden><span class="card-photo-empty" hidden>暂无车图</span></span>',
        facts: '<span class="card-facts" id="prices-' + suffix + '"></span>'
      });
      return {
        suffix,
        card,
        button: card.querySelector(".result-card-main"),
        img: card.querySelector(".card-visual > img"),
        empty: card.querySelector(".card-photo-empty"),
        name: card.querySelector(".result-card-name"),
        en: card.querySelector(".card-en"),
        refBadge: card.querySelector(".card-photo-reference"),
        proto: card.querySelector(".card-facts"),
        bookmark: card.querySelector(".card-bookmark")
      };
    };

    const acquireCardEntry = (pool, index) => {
      if (!pool[index]) pool[index] = createSearchCardNode();
      return pool[index];
    };

    const bindSearchCard = (entry, v, eager, deferPhoto = false) => {
      const favorite = U.isFavorite(ctx.state.garage[v.id]);
      const name = U.vehicleDisplayName(v);
      entry.card.dataset.id = v.id;
      const tone = ctx.cardPhotoTones[v.nameEn];
      if (tone) {
        entry.card.style.setProperty("--photo-top", tone[0]);
        entry.card.style.setProperty("--photo-bottom", tone[1]);
      } else {
        entry.card.style.removeProperty("--photo-top");
        entry.card.style.removeProperty("--photo-bottom");
      }
      entry.name.innerHTML = U.vehicleNameMarkup(name);
      if (v.nameZh) {
        entry.en.innerHTML = U.vehicleNameMarkup(v.nameEn);
        entry.en.hidden = false;
      } else {
        entry.en.textContent = "";
        entry.en.hidden = true;
      }
      entry.proto.innerHTML = ctx.catalog.prototypeRows(v, true);
      entry.button.setAttribute("aria-label", `查看 ${name} 详情`);
      const descriptions = [v.nameZh && `english-${entry.suffix}`, `prices-${entry.suffix}`, favorite && `favorite-${entry.suffix}`].filter(Boolean).join(" ");
      entry.button.setAttribute("aria-describedby", descriptions);
      entry.bookmark.toggleAttribute("hidden", !favorite);
      const photo = ctx.catalog.getVehiclePhoto(v);
      entry.refBadge.toggleAttribute("hidden", !photo?.reference);
      if (photo?.src) {
        const preservePhoto = ["Vapid Rumpo", "Cartright Biff", "Vapid Dominator GTX"].includes(v.nameEn);
        const isStudio = !preservePhoto && !photo.reference;
        entry.img.width = photo.width;
        entry.img.height = photo.height;
        entry.img.classList.toggle("photo-contain", preservePhoto);
        entry.img.classList.toggle("is-studio", isStudio);
        entry.img.loading = eager ? "eager" : "lazy";
        const source = photo.thumb || photo.src;
        entry.pendingPhoto = "";
        if (entry.img.getAttribute("src") !== source) {
          if (deferPhoto) {
            entry.img.removeAttribute("src");
            entry.pendingPhoto = source;
          } else {
            entry.img.src = source;
          }
        }
        entry.img.hidden = false;
        entry.empty.hidden = true;
      } else {
        entry.pendingPhoto = "";
        entry.img.removeAttribute("src");
        entry.img.classList.remove("photo-contain", "is-studio");
        entry.img.hidden = true;
        entry.empty.hidden = false;
      }
      return entry.card;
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
      recentViewedIds = recentViewedIds.filter(id => Boolean(ctx.runtime.VEHICLE_MAP[id]));
      const previous = new Map(viewedPool.map(entry => [entry.card.dataset.id, entry]));
      const entries = recentViewedIds.map(id => {
        const existing = previous.get(id);
        if (existing) return existing;
        const entry = createSearchCardNode();
        bindSearchCard(entry, ctx.runtime.VEHICLE_MAP[id], true, !isSearchOpen);
        return entry;
      });
      viewedPool.splice(0, viewedPool.length, ...entries);
      recentViewedGrid.replaceChildren(...entries.map(entry => entry.card));
      regionRecentViewed.hidden = entries.length === 0;
      syncIdleEmptyState();
    };

    let isSearchOpen = false;
    let overlayVisible = false;
    let savedAppScrollTop = 0;
    let lastRenderedQuery = "\x00";
    let lastTopbarWidth = 0;
    let isComposing = false;
    let pendingCompositionRender = false;
    let recentPhotoFrame = 0;
    const geom = { trackWidth: 0, restLeftInset: 0, restRightInset: 0 };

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
          bindSearchCard(acquireCardEntry(resultPool, idx), v, idx < 6)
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
      const left = searchTrack.offsetLeft;
      geom.trackWidth = searchTrack.offsetWidth;
      geom.restLeftInset = Math.max(0, brandSlot.offsetLeft + brandSlot.offsetWidth + 10 - left);
      geom.restRightInset = Math.max(0, left + geom.trackWidth - actionsSlot.offsetLeft + 8);
      lastTopbarWidth = topbarEl.clientWidth;
    };

    const applyTransitionFrame = (rawP) => {
      if (ctx.desktopWorkbench.matches) return;
      const p = clamp01(rawP);
      const safeLeft = Math.max(0, geom.restLeftInset * (1 - p));
      const safeRight = Math.max(0, geom.restRightInset * (1 - p));
      searchTrack.style.setProperty("--search-left", safeLeft.toFixed(2) + "px");
      searchTrack.style.setProperty("--search-right", (safeLeft + safeRight).toFixed(2) + "px");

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
      const r2 = smooth01(range01(p, 0.27, 0.96));
      regionRecentSearch.style.opacity = r1.toFixed(3);
      regionRecentSearch.style.transform = `translate3d(0,${(10 * (1 - r1)).toFixed(2)}px,0)`;
      regionRecentViewed.style.opacity = r2.toFixed(3);
      regionRecentViewed.style.transform = `translate3d(0,${(14 * (1 - r2)).toFixed(2)}px,0)`;
    };

    const finishCloseOverlay = () => {
      if (!overlayVisible) return;
      overlayVisible = false;
      paintOverlay(0);
      searchOverlay.classList.remove("is-visible");
      searchOverlay.setAttribute("aria-hidden", "true");
      searchOverlay.inert = true;
      document.body.classList.remove("search-overlay-open");
      if (appMainEl) appMainEl.inert = false;
      searchScroll.scrollTop = 0;
      if (appScrollEl) appScrollEl.scrollTop = savedAppScrollTop;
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
        applyTransitionFrame(val);
        if (overlayVisible) paintOverlay(val);
        if (!isSearchOpen && val <= 0.04 && overlayVisible) {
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
      const reopening = overlayVisible;
      if (!overlayVisible) {
        savedAppScrollTop = appScrollEl ? appScrollEl.scrollTop : 0;
        if (!geom.trackWidth || topbarEl.clientWidth !== lastTopbarWidth) measureTopbarGeometry();
        document.body.classList.add("search-overlay-open");
        overlayVisible = true;
        searchOverlay.inert = false;
        searchOverlay.setAttribute("aria-hidden", "false");
        searchOverlay.classList.add("is-visible");
      }
      isSearchOpen = true;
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
      recentViewedIds = [id, ...recentViewedIds.filter(item => item !== id)].slice(0, 6);
      saveStoredList(VIEWED_KEY, recentViewedIds);
      renderRecentViewed();
    };

    const syncBookmark = (id) => {
      if (!id) return;
      const fav = U.isFavorite(ctx.state.garage[id]);
      [viewedPool, resultPool].forEach(pool => {
        pool.forEach(entry => {
          if (entry.card.dataset.id !== id) return;
          entry.bookmark.toggleAttribute("hidden", !fav);
          const favId = `favorite-${entry.suffix}`;
          const refs = (entry.button.getAttribute("aria-describedby") || "").split(" ").filter(token => token && token !== favId);
          if (fav) refs.push(favId);
          entry.button.setAttribute("aria-describedby", refs.join(" "));
        });
      });
    };

    const onDesktopEnter = () => {
      if (!isSearchOpen && !overlayVisible) {
        brandSlot.inert = false;
        actionsSlot.inert = false;
        cancelSlot.inert = true;
        return;
      }
      searchSpring.stop();
      isSearchOpen = false;
      overlayVisible = false;
      paintOverlay(0);
      searchOverlay.classList.remove("is-visible");
      searchOverlay.setAttribute("aria-hidden", "true");
      searchOverlay.inert = true;
      document.body.classList.remove("search-overlay-open");
      if (appMainEl) appMainEl.inert = false;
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

    searchInput.addEventListener("focus", () => {
      if (!ctx.desktopWorkbench.matches) openSearch();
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
      const trigger = e.target.closest(".result-card-main");
      const card = trigger?.closest(".lookup-card[data-id]");
      if (!card) return;
      const id = card.dataset.id;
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

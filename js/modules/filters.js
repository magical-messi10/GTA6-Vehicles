"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createFiltersModule(ctx) {
    const U = GTA_APP.utils;
    const TRACKER_OPTIONS = [["无", "无"], ["普通", "普通"], ["高级", "高级"], ["军用", "军用"]];
    const VALID_FILTER_SETS = {
      types: new Set(),
      domains: new Set(),
      trackers: new Set(TRACKER_OPTIONS.map(([v]) => v))
    };

    const filterDrawerEl = document.getElementById("filterDrawer");
    const filterBackdropEl = document.getElementById("filterBackdrop");
    let filterSpring = null;
    let recentFilters = [];

    function brandScope(ignoreBrandMode = "") {
      const mode = ctx.state.brandMode;
      const brand = ctx.state.brandFilters[mode];
      return !brand || ignoreBrandMode === mode ? ctx.vehicles : ctx.brands.brandMembers[mode].get(brand) || [];
    }

    function getFilteredVehicles(options = {}) {
      const ignoreBrandMode = typeof options === "string" ? options : (options.ignoreBrandMode || "");
      const excludeDim = typeof options === "object" && options ? (options.excludeDim || "") : "";
      const query = typeof options === "object" ? (options.query ?? ctx.state.search) : ctx.state.search;
      const tokens = U.normalizeText(query).trim().split(/\s+/).filter(Boolean);

      const matchesSearch = U.searchMatcher(tokens);
      const pool = options.globalSearch ? ctx.vehicles : brandScope(ignoreBrandMode);
      const list = pool.filter(function (v) {
        if (!matchesSearch(v._searchNorm, v._searchCompact)) return false;
        if (options.globalSearch) return true;
        if (ctx.state.favoritesOnly && !U.isFavorite(ctx.state.garage[v.id])) return false;
        if (excludeDim !== "domains" && ctx.state.domains.size > 0 && !ctx.state.domains.has(U.vehicleDomain(v))) return false;
        if (excludeDim !== "types" && ctx.state.types.size > 0 && !ctx.state.types.has(v.type || "未分类")) return false;
        if (excludeDim !== "trackers" && ctx.state.trackers.size > 0) {
          if (!v.tracker || !ctx.state.trackers.has(v.tracker)) return false;
        }
        return true;
      });

      if (ignoreBrandMode || excludeDim) return list;

      const field = ctx.state.sortField;
      const dir = ctx.state.sortDir === "asc" ? 1 : -1;

      list.sort(function (a, b) {
        if (field === "default") {
          return a._defaultRank - b._defaultRank;
        }
        const va = U.getSortValue(a, field);
        const vb = U.getSortValue(b, field);
        const aNull = va === null || va === undefined;
        const bNull = vb === null || vb === undefined;
        if (aNull && bNull) return a.rowNum - b.rowNum;
        if (aNull) return 1;
        if (bNull) return -1;
        if (va === vb) return a.rowNum - b.rowNum;
        return (va - vb) * dir;
      });

      return list;
    }

    function renderFilterOptions(id, options) {
      const row = document.getElementById(id);
      row.innerHTML = options.map(([value, label]) =>
        `<button type="button" class="filter-option" data-value="${U.escHtml(value)}" data-label="${U.escHtml(label)}" aria-pressed="false"><span class="filter-option-label">${U.escHtml(label)}</span><span class="filter-option-count" aria-hidden="true"></span></button>`
      ).join("");
    }

    function initFilterControls() {
      const domains = new Map();
      const types = new Map();
      ctx.vehicles.forEach(v => {
        const domain = U.vehicleDomain(v);
        const type = v.type || "未分类";
        domains.set(domain, (domains.get(domain) || 0) + 1);
        types.set(type, (types.get(type) || 0) + 1);
        VALID_FILTER_SETS.domains.add(domain);
        VALID_FILTER_SETS.types.add(type);
      });
      const sortedTypes = [...types].sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, "zh-CN"));
      const sortedDomains = [...domains].sort(([a, countA], [b, countB]) => a === "无" ? 1 : b === "无" ? -1 : countB - countA);
      renderFilterOptions("typeOptions", sortedTypes.map(([t]) => [t, t]));
      renderFilterOptions("trackerOptions", TRACKER_OPTIONS);
      renderFilterOptions("domainTabs", sortedDomains.map(([d]) => [d, d === "无" ? "无领域" : d]));
    }

    const unfilteredFacets = new Map();
    function countAllDimensionMatches() {
      const domainCounts = new Map();
      const typeCounts = new Map();
      const trackerCounts = new Map();
      const tokens = U.normalizeText(ctx.state.search).trim().split(/\s+/).filter(Boolean);
      const matchesSearch = tokens.length ? U.searchMatcher(tokens) : null;
      const domainSize = ctx.state.domains.size;
      const typeSize = ctx.state.types.size;
      const trackerSize = ctx.state.trackers.size;
      const mode = ctx.state.brandMode;
      const activeBrand = ctx.state.brandFilters[mode];
      const key = !matchesSearch && !domainSize && !typeSize && !trackerSize && !ctx.state.favoritesOnly
        ? mode + ":" + (activeBrand || "") : "";
      if (key && unfilteredFacets.has(key)) return unfilteredFacets.get(key);

      for (const v of brandScope()) {
        if (ctx.state.favoritesOnly && !U.isFavorite(ctx.state.garage[v.id])) continue;
        if (matchesSearch && !matchesSearch(v._searchNorm, v._searchCompact)) continue;
        const dom = U.vehicleDomain(v);
        const typ = v.type || "未分类";
        const trk = v.tracker || "";
        const domOk = domainSize === 0 || ctx.state.domains.has(dom);
        const typOk = typeSize === 0 || ctx.state.types.has(typ);
        const trkOk = trackerSize === 0 || (Boolean(trk) && ctx.state.trackers.has(trk));

        if (domOk && trkOk) typeCounts.set(typ, (typeCounts.get(typ) || 0) + 1);
        if (domOk && typOk && trk) trackerCounts.set(trk, (trackerCounts.get(trk) || 0) + 1);
        if (typOk && trkOk) domainCounts.set(dom, (domainCounts.get(dom) || 0) + 1);
      }
      const counts = { domainCounts, typeCounts, trackerCounts };
      if (key) unfilteredFacets.set(key, counts);
      return counts;
    }

    function advancedFilterCount() {
      return ctx.state.domains.size + ctx.state.types.size + ctx.state.trackers.size;
    }

    function hasActiveFilters() {
      return Boolean(ctx.state.search.trim() || ctx.state.brandFilters[ctx.state.brandMode] || advancedFilterCount());
    }

    function syncFilterOptions(resultCount) {
      const { domainCounts, typeCounts, trackerCounts } = countAllDimensionMatches();
      const dims = [
        ["typeOptions", ctx.state.types, typeCounts, "type"],
        ["trackerOptions", ctx.state.trackers, trackerCounts, "tracker"],
        ["domainTabs", ctx.state.domains, domainCounts, "domain"]
      ];
      for (const [id, selectedSet, counts, groupKey] of dims) {
        document.getElementById(id).querySelectorAll("button").forEach(button => {
          const value = button.dataset.value;
          const label = button.dataset.label || button.textContent.trim();
          const count = counts.get(value) || 0;
          const pressed = selectedSet.has(value);
          const nextPressed = String(pressed);
          const nextDisabled = count === 0 && !pressed;
          const nextLabel = `${label}（${count} 辆）`;
          if (button.getAttribute("aria-pressed") !== nextPressed) button.setAttribute("aria-pressed", nextPressed);
          if (button.disabled !== nextDisabled) button.disabled = nextDisabled;
          if (button.getAttribute("aria-label") !== nextLabel) button.setAttribute("aria-label", nextLabel);
          const countEl = button.querySelector(".filter-option-count");
          if (countEl && countEl.textContent !== String(count)) countEl.textContent = String(count);
        });
        const statusBtn = document.querySelector(`[data-filter-status="${groupKey}"]`);
        if (statusBtn) {
          const n = selectedSet.size;
          const description = n ? `已选 ${n} 项 · 清除` : "全部";
          const label = n ? `清除已选的 ${n} 项` : "全部";
          if (statusBtn.textContent !== description) statusBtn.textContent = description;
          if (statusBtn.disabled !== (n === 0)) statusBtn.disabled = n === 0;
          if (statusBtn.getAttribute("aria-label") !== label) statusBtn.setAttribute("aria-label", label);
        }
      }

      const badge = document.getElementById("mobileFilterCount");
      const activeCount = advancedFilterCount();
      const matched = resultCount ?? getFilteredVehicles().length;
      badge.hidden = activeCount === 0;
      badge.textContent = String(activeCount);
      document.getElementById("mobileFilterTrigger").setAttribute("aria-label", activeCount ? `筛选，已启用 ${activeCount} 项条件，共 ${matched} 辆` : "筛选");
    }

    function syncFilterDrawerMode() {
      const shell = document.getElementById("filterShell");
      const body = document.getElementById("filterBody");
      const drawerBody = document.getElementById("filterDrawerBody");
      if (ctx.desktopWorkbench.matches) {
        if (ctx.overlays.getOpenLayer() === "filterDrawer") ctx.overlays.closeOverlay();
        if (body.parentElement !== shell) shell.appendChild(body);
        body.hidden = false;
        body.inert = false;
      } else {
        if (body.parentElement !== drawerBody) drawerBody.appendChild(body);
        body.hidden = false;
        body.inert = false;
      }
    }

    function resetFilters({ flip = true, search = "", inputValue = search, includeFavorites = false } = {}) {
      ctx.state.search = search;
      if (includeFavorites) ctx.state.favoritesOnly = false;
      ctx.state.domains.clear();
      ctx.state.types.clear();
      ctx.state.brandFilters = { game: "", real: "" };
      ctx.state.trackers.clear();

      document.getElementById("searchInput").value = inputValue;
      const resetClearBtn = document.getElementById("searchClear");
      resetClearBtn.classList.toggle("show", Boolean(inputValue));
      resetClearBtn.hidden = !inputValue;
      document.querySelectorAll(".filter-options").forEach(row => { row.scrollLeft = 0; });
      ctx.renderMain({ flip, reason: "reset" });
    }

    function clearAdvancedFilters({ flip = true } = {}) {
      if (!advancedFilterCount()) return;
      ctx.state.domains.clear();
      ctx.state.types.clear();
      ctx.state.trackers.clear();
      document.querySelectorAll(".filter-options").forEach(row => { row.scrollLeft = 0; });
      ctx.renderMain({ flip, reason: "filter" });
    }

    function resetFiltersAndFocusResults({ advancedOnly = false } = {}) {
      if (advancedOnly) clearAdvancedFilters();
      else resetFilters();
      const toolbar = document.getElementById("resultToolbar");
      toolbar.focus({ preventScroll: true });
      toolbar.scrollIntoView({ block: "start" });
    }

    function bindFilterOptions() {
      const body = document.getElementById("filterBody");
      const mobileTrigger = document.getElementById("mobileFilterTrigger");
      filterSpring = ctx.motion.createSpringDrawer({
        getBgTargets: () => ctx.overlays.backgroundTargets(),
        backgroundMotion: ctx.overlays.fullPageMotion(.31),
        panel: filterDrawerEl,
        handleSelector: ".sheet-grabber, .filter-drawer-head",
        scrollEl: document.getElementById("filterDrawerBody"),
        backdrop: filterBackdropEl,
        isEnabled: () => ctx.phoneSheet.matches,
        isOpen: () => ctx.overlays.getOpenLayer() === "filterDrawer",
        onDismissRequest: velocity => ctx.overlays.closeOverlay(velocity),
        onReopen: () => ctx.overlays.reopenSheet("filterDrawer", "btnCloseFilterDrawer"),
        onSettled: ({ closed }) => {
          if (closed) ctx.overlays.finishSheetClose("filterDrawer");
        }
      });
      mobileTrigger.addEventListener("click", () => {
        if (ctx.overlays.getOpenLayer() === "filterDrawer") return;
        filterBackdropEl.classList.add("open");
        mobileTrigger.setAttribute("aria-expanded", "true");
        ctx.overlays.openOverlay("filterDrawer", mobileTrigger, "btnCloseFilterDrawer");
        // The sheet reveals each group once, including its options.
      });
      document.getElementById("btnCloseFilterDrawer").addEventListener("click", () => ctx.overlays.closeOverlay());
      ctx.overlays.bindSheetBackdrop("filterDrawer");
      document.getElementById("btnFilterDrawerApply").addEventListener("click", () => ctx.overlays.closeOverlay());
      document.getElementById("btnFilterDrawerReset").addEventListener("click", () => clearAdvancedFilters({ flip: ctx.overlays.getOpenLayer() !== "filterDrawer" }));
      syncFilterDrawerMode();
      ctx.desktopWorkbench.addEventListener("change", syncFilterDrawerMode);

      body.addEventListener("click", event => {
        const flipAllowed = ctx.overlays.getOpenLayer() !== "filterDrawer";
        const clearBtn = event.target.closest("[data-clear-group]");
        if (clearBtn && !clearBtn.disabled) {
          const group = clearBtn.dataset.clearGroup;
          if (group === "type") ctx.state.types.clear();
          else if (group === "tracker") ctx.state.trackers.clear();
          else if (group === "domain") ctx.state.domains.clear();
          ctx.renderMain({ flip: flipAllowed, reason: "filter" });
          return;
        }
        const button = event.target.closest(".filter-option");
        if (!button || button.disabled) return;
        const value = button.dataset.value;
        const setMap = {
          domainTabs: ctx.state.domains,
          typeOptions: ctx.state.types,
          trackerOptions: ctx.state.trackers
        };
        const targetSet = setMap[button.parentElement.id];
        if (!targetSet) return;
        if (targetSet.has(value)) targetSet.delete(value);
        else targetSet.add(value);
        ctx.renderMain({ flip: flipAllowed, reason: "filter" });
      });
    }

    function renderActiveFilters() {
      const chips = [];
      for (const value of ctx.state.types) chips.push(["type", value, value]);
      for (const value of ctx.state.trackers) chips.push(["tracker", value, "追踪器：" + value]);
      for (const value of ctx.state.domains) chips.push(["domain", value, value === "无" ? "无领域" : value]);
      const keyFor = ([field, value, label]) => [field, value, label].join(":");
      const activeKeys = chips.map(keyFor);
      recentFilters = recentFilters.filter(k => activeKeys.includes(k));
      recentFilters.push(...activeKeys.filter(k => !recentFilters.includes(k)));
      const container = document.getElementById("activeFilterChips");
      const existing = new Map(Array.from(container.children, chip => [chip.dataset.filterKey, chip]));
      for (const [key, chip] of existing) {
        if (!activeKeys.includes(key)) chip.remove();
      }
      chips.forEach(([field, value, label], index) => {
        const key = activeKeys[index];
        let chip = existing.get(key);
        if (!chip) {
          chip = document.createElement("button");
          chip.type = "button";
          Object.assign(chip.dataset, { filter: field, value, filterKey: key });
          chip.setAttribute("aria-label", "移除 " + label);
          const text = document.createElement("span");
          text.textContent = label;
          const close = document.createElement("span");
          close.setAttribute("aria-hidden", "true");
          close.textContent = "×";
          chip.append(text, close);
        }
        if (container.children[index] !== chip) container.insertBefore(chip, container.children[index] || null);
      });
    }

    function getRecentFilterKey() {
      return recentFilters.at(-1);
    }

    let pendingAlignment;
    function captureScrollAnchor(card) {
      const scroller = document.getElementById("appScroll");
      if (!scroller) return null;
      const scrollerRect = scroller.getBoundingClientRect();
      if (card?.isConnected) {
        const cardKey = card.dataset.cardKey;
        // An immediate reversal can arrive before lazy rows have their final heights.
        if (pendingAlignment?.target === card && Math.abs(scroller.scrollTop - pendingAlignment.expected) <= 1) {
          return { cardKey, offset: pendingAlignment.y - scrollerRect.top };
        }
        const rect = card.getBoundingClientRect();
        const toolbar = document.getElementById("resultToolbar").getBoundingClientRect();
        if (rect.bottom > Math.max(scrollerRect.top, toolbar.bottom) && rect.top < scrollerRect.bottom) {
          const y = Math.max(toolbar.bottom + 8, Math.min(rect.top, scrollerRect.bottom - rect.height));
          return { cardKey, offset: y - scrollerRect.top };
        }
      }
      const candidates = scroller.querySelectorAll("#contentRoot .lookup-card[data-card-key], #contentRoot tbody tr[data-id]");
      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.height > 0 && rect.bottom > scrollerRect.top + 8) {
          return {
            cardKey: el.dataset.cardKey || "",
            id: el.dataset.id || "",
            offset: rect.top - scrollerRect.top
          };
        }
      }
      return null;
    }

    function alignCard(scroller, target, y, isCurrent = () => true) {
      // content-visibility substitutes estimated heights during reflow.
      // Only correct while layout settles and the user hasn't started scrolling.
      if (pendingAlignment) cancelAnimationFrame(pendingAlignment.frame);
      const alignment = { target, y, expected: scroller.scrollTop };
      let stableFrames = 0;
      let previousHeight;
      let settleUntil = 0;
      const deadline = performance.now() + 600;
      const align = () => {
        pendingAlignment = null;
        if (!isCurrent() || !target.isConnected || Math.abs(scroller.scrollTop - alignment.expected) > 1) return;
        const rect = target.getBoundingClientRect();
        const now = performance.now();
        // WebKit can resolve neighboring rows well after the card itself.
        if (previousHeight !== undefined && Math.abs(previousHeight - rect.height) > 1) settleUntil = now + 350;
        previousHeight = rect.height;
        const delta = rect.top - y;
        if (Math.abs(delta) > 1) {
          scroller.scrollTop += delta;
          stableFrames = 0;
        } else {
          stableFrames++;
        }
        if (now < deadline && (stableFrames < 4 || now < settleUntil)) {
          alignment.expected = scroller.scrollTop;
          alignment.frame = requestAnimationFrame(align);
          pendingAlignment = alignment;
        }
      };
      align();
    }

    function restoreScrollAnchor(anchor) {
      if (!anchor) return;
      const scroller = document.getElementById("appScroll");
      if (!scroller) return;
      let target = anchor.cardKey
        ? scroller.querySelector(`#contentRoot [data-card-key="${CSS.escape(anchor.cardKey)}"]`)
        : null;
      if (!target && anchor.id) {
        target = scroller.querySelector(`#contentRoot [data-id="${CSS.escape(anchor.id)}"]`);
      }
      if (!target) return;
      const scrollerRect = scroller.getBoundingClientRect();
      const y = scrollerRect.top + anchor.offset;
      if (anchor.cardKey) {
        alignCard(scroller, target, y, () => ctx.desktopWorkbench.matches && ctx.state.view === "cards");
      } else {
        scroller.scrollTop += target.getBoundingClientRect().top - y;
      }
    }

    return {
      VALID_FILTER_SETS,
      getFilteredVehicles,
      initFilterControls,
      syncFilterOptions,
      bindFilterOptions,
      hasActiveFilters,
      advancedFilterCount,
      renderActiveFilters,
      getRecentFilterKey,
      resetFilters,
      resetFiltersAndFocusResults,
      captureScrollAnchor,
      restoreScrollAnchor,
      alignCard,
      getBackdrop: () => filterBackdropEl,
      getSpring: () => filterSpring
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createFiltersModule = createFiltersModule;
})();

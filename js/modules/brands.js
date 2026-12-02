"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createBrandsModule(ctx) {
    const U = GTA_APP.utils;
    const brandModes = {
      game: { label: "游戏品牌", brands: new Map(), pinned: ["vapid", "declasse", "bravado", "karin", "albany", "ubermacht", "dinka", "willard"], suggested: ["maibatsu", "pegassi", "benefactor", "grotti", "pfister", "western", "canis", "overflod"] },
      real: { label: "现实品牌", brands: new Map(), pinned: ["福特", "雪佛兰", "道奇", "丰田", "本田", "宝马", "别克", "奔驰"], suggested: ["保时捷", "奥迪", "法拉利", "兰博基尼", "凯迪拉克", "吉普", "雅马哈", "大众"] }
    };

    function putBrand(mode, key, primary, secondary, aliases = []) {
      const brands = brandModes[mode].brands;
      const existing = brands.get(key);
      if (!existing || (!existing.secondary && secondary)) {
        brands.set(key, { key, primary, secondary, aliases });
      } else if (aliases.length && !existing.aliases.length) {
        existing.aliases = aliases;
      }
    }

    ctx.vehicles.forEach(function (v) {
      v.gameBrandKey = U.compactText(v.brandEn) || U.unlabeledBrand;
      putBrand("game", v.gameBrandKey, v.brandZh || v.brandEn || "未知游戏品牌", v.brandZh ? v.brandEn : "", v.brandAliases);
      v.realBrandKeys.forEach(function (key) {
        putBrand("real", key, key, ctx.rawDataset.realBrands[key]);
      });
      if (!v.realBrandKeys.length) {
        v.realBrandKeys = [U.unlabeledBrand];
        putBrand("real", U.unlabeledBrand, "未知现实品牌", "");
      }
    });

    const railFocusKeys = { game: "", real: "" };
    const brandLists = new Map();
    const staticBrandCounts = { game: new Map(), real: new Map() };
    ctx.vehicles.forEach(function (v) {
      U.brandKeys(v, "game").forEach(k => staticBrandCounts.game.set(k, (staticBrandCounts.game.get(k) || 0) + 1));
      U.brandKeys(v, "real").forEach(k => staticBrandCounts.real.set(k, (staticBrandCounts.real.get(k) || 0) + 1));
    });

    const brandPages = new Map();
    let allBrandsSignature = "";
    const mobileBrands = matchMedia("(max-width: 720px)");
    let brandDirectoryOpen = false;
    let sheetSpring;

    function sortedBrandList(mode) {
      if (brandLists.has(mode)) return brandLists.get(mode);
      const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
      const sorted = [...brandModes[mode].brands.values()].sort((a, b) => {
        if (a.key === U.unlabeledBrand || b.key === U.unlabeledBrand) return Number(a.key === U.unlabeledBrand) - Number(b.key === U.unlabeledBrand);
        return collator.compare(ctx.brandSortNames[a.primary] || a.primary, ctx.brandSortNames[b.primary] || b.primary);
      });
      brandLists.set(mode, sorted);
      return sorted;
    }

    function brandTile(mode, brand) {
      const label = [brand.primary, brand.secondary].filter(Boolean).join(" · ");
      const mark = ctx.runtime.emblem(mode, brand.key) || '<span class="emblem shape-mono" aria-hidden="true"><i>—</i></span>';
      return '<button type="button" class="brand-choice' + (brand.secondary ? "" : " single-name") + '" data-brand-key="' + U.escHtml(brand.key) + '" title="' + U.escHtml(label) + '">' +
        mark + '<span class="brand-copy"><span class="brand-primary">' + U.escHtml(brand.primary) + "</span>" +
        '<span class="brand-secondary" lang="en">' + U.escHtml(brand.secondary || "") + "</span></span></button>";
    }

    function updateBrandRail(rail, mode, keys) {
      if (!brandPages.has(mode)) {
        const page = document.createElement("div");
        page.className = "brand-page";
        brandPages.set(mode, page);
      }
      const page = brandPages.get(mode);
      const existing = new Map(Array.from(page.children, tile => [tile.dataset.brandKey, tile]));
      keys.forEach((key, position) => {
        let tile = existing.get(key);
        if (!tile) {
          const template = document.createElement("template");
          template.innerHTML = brandTile(mode, brandModes[mode].brands.get(key));
          tile = template.content.firstElementChild;
        }
        if (page.children[position] !== tile) page.insertBefore(tile, page.children[position] || null);
        existing.delete(key);
      });
      for (const tile of existing.values()) tile.remove();
      if (rail.firstElementChild !== page) rail.replaceChildren(page);
    }

    function syncDirectoryToggle() {
      const toggle = document.getElementById("brandDirectoryToggle");
      toggle.textContent = brandDirectoryOpen ? "收起" : "展开";
      toggle.setAttribute("aria-label", brandDirectoryOpen ? "收起品牌目录" : "展开全部" + brandModes[ctx.state.brandMode].label);
      toggle.setAttribute("aria-expanded", String(brandDirectoryOpen));
      toggle.setAttribute("aria-controls", mobileBrands.matches ? "brandSheet" : "brandDirectory");
      if (mobileBrands.matches) toggle.setAttribute("aria-haspopup", "dialog");
      else toggle.removeAttribute("aria-haspopup");
    }

    function renderBrandOptions() {
      const mode = ctx.state.brandMode;
      const group = brandModes[mode];
      const selection = ctx.state.brandFilters[mode];
      const rail = document.getElementById("quickBrands");
      const all = document.getElementById("allBrands");
      const toggle = document.getElementById("brandDirectoryToggle");
      const focused = document.activeElement;
      const focusKey = focused?.dataset.brandKey;
      const fromDirectory = all.contains(focused);
      const focusIndex = Array.from(rail.querySelectorAll("[data-brand-key]")).indexOf(focused);
      const counts = new Map();
      ctx.filters.getFilteredVehicles(mode).forEach(vehicle => {
        U.brandKeys(vehicle, mode).forEach(key => counts.set(key, (counts.get(key) || 0) + 1));
      });
      const sorted = sortedBrandList(mode);
      const pinned = group.pinned.filter(key => group.brands.has(key));
      const keys = pinned.slice();
      if (mobileBrands.matches && selection && group.brands.has(selection) && !keys.includes(selection)) {
        if (keys.length === 8) keys[7] = selection;
        else keys.push(selection);
      }
      updateBrandRail(rail, mode, keys);

      function updateTile(button, isRail) {
        const key = button.dataset.brandKey;
        const brand = group.brands.get(key);
        const count = counts.get(key) || 0;
        const pressed = key === selection;
        button.setAttribute("aria-pressed", String(pressed));
        button.disabled = count === 0 && !pressed;
        button.classList.toggle("is-unavailable", button.disabled);
        button.setAttribute("aria-label", [brand.primary, brand.secondary].filter(Boolean).join(" ") + "，" + count + " 辆");
        if (isRail) button.tabIndex = key === (railFocusKeys[mode] || selection || keys[0]) ? 0 : -1;
      }
      const tiles = Array.from(rail.querySelectorAll("[data-brand-key]"));
      for (const tile of tiles) updateTile(tile, true);
      if (!tiles.some(tile => tile.tabIndex === 0 && !tile.disabled)) {
        const firstEnabled = tiles.find(tile => !tile.disabled);
        if (firstEnabled) firstEnabled.tabIndex = 0;
      }

      document.querySelectorAll("[data-brand-mode]").forEach(button => button.setAttribute("aria-pressed", String(mode === button.dataset.brandMode)));
      rail.setAttribute("aria-label", group.label + "索引");
      all.setAttribute("aria-label", mobileBrands.matches ? "全部品牌" : "其余品牌");
      syncDirectoryToggle();

      const railKeySet = new Set(keys);
      const nextAllSig = mode + "|" + mobileBrands.matches;
      if (brandDirectoryOpen && nextAllSig !== allBrandsSignature) {
        if (mobileBrands.matches) {
          const frequent = new Set(pinned);
          all.innerHTML = '<h3 class="brand-sheet-group">常用品牌</h3>' +
            pinned.map(key => brandTile(mode, group.brands.get(key))).join("") +
            '<h3 class="brand-sheet-group">更多品牌</h3>' +
            sorted.filter(brand => !frequent.has(brand.key)).map(brand => brandTile(mode, brand)).join("");
        } else {
          all.innerHTML = sorted.map(brand => brandTile(mode, brand)).join("");
        }
        allBrandsSignature = nextAllSig;
      }
      if (nextAllSig === allBrandsSignature) {
        for (const tile of all.querySelectorAll("[data-brand-key]")) {
          tile.hidden = !mobileBrands.matches && railKeySet.has(tile.dataset.brandKey);
          if (!tile.hidden) updateTile(tile, false);
        }
      }
      if (focusKey && (fromDirectory || !focused.isConnected)) {
        const target = fromDirectory && brandDirectoryOpen ? all : rail;
        const tile = Array.from(target.querySelectorAll("[data-brand-key]")).find(item => !item.hidden && item.dataset.brandKey === focusKey);
        (tile || tiles[focusIndex] || toggle).focus({ preventScroll: true });
      }
    }

    function bindBrandEvents() {
      const directory = document.getElementById("brandDirectory");
      const brandScrollEl = document.getElementById("brandScroll");
      const rail = document.getElementById("quickBrands");
      const toggle = document.getElementById("brandDirectoryToggle");
      const all = document.getElementById("allBrands");
      const sheet = document.getElementById("brandSheet");
      const sheetBody = document.getElementById("brandSheetBody");
      const backdrop = document.getElementById("brandSheetBackdrop");
      sheetSpring = ctx.motion.createSpringDrawer({
        panel: sheet,
        handleSelector: ".sheet-grabber, .filter-drawer-head",
        scrollEl: sheetBody,
        backdrop,
        isEnabled: () => mobileBrands.matches,
        isOpen: () => ctx.overlays.getOpenLayer() === "brandSheet",
        onDismissRequest: velocity => ctx.overlays.closeOverlay(velocity)
      });

      function setDirectoryOpen(open) {
        brandDirectoryOpen = open;
        renderBrandOptions();
        directory.inert = !open;
        directory.setAttribute("aria-hidden", String(!open));
        directory.classList.toggle("is-open", open);
        if (open && !ctx.reducedMotion.matches) {
          const cols = ctx.desktopWorkbench.matches ? 3 : 4;
          const visibleTiles = Array.from(all.children).filter(tile => {
            if (tile.hidden) return false;
            const r = tile.getBoundingClientRect();
            const sr = brandScrollEl.getBoundingClientRect();
            return sr.height === 0 || (r.top <= sr.bottom + 8 && r.bottom >= sr.top);
          });
          const emblems = visibleTiles.map(t => t.querySelector(".emblem")).filter(Boolean);
          const copies = visibleTiles.map(t => t.querySelector(".brand-copy")).filter(Boolean);
          ctx.motion.spatialReveal(emblems, { origin: "top-center", columns: cols, limit: visibleTiles.length, step: 35, maxDelay: 100, duration: 240, scale: 0.84, y: -5 });
          ctx.motion.spatialReveal(copies, { origin: "top-center", columns: cols, limit: visibleTiles.length, step: 35, maxDelay: 100, duration: 220, scale: 1, y: -4, extraDelay: 18 });
        }
      }

      toggle.addEventListener("click", () => {
        if (!mobileBrands.matches) {
          setDirectoryOpen(!brandDirectoryOpen);
          return;
        }
        if (brandDirectoryOpen) {
          ctx.overlays.closeOverlay();
          return;
        }
        sheetBody.append(all);
        sheetBody.scrollTop = 0;
        document.getElementById("brandSheetTitle").textContent = "全部" + brandModes[ctx.state.brandMode].label;
        brandDirectoryOpen = true;
        renderBrandOptions();
        backdrop.classList.add("open");
        ctx.overlays.openOverlay("brandSheet", toggle, "btnCloseBrandSheet");
      });
      document.getElementById("btnCloseBrandSheet").addEventListener("click", () => ctx.overlays.closeOverlay());
      backdrop.addEventListener("click", () => ctx.overlays.closeOverlay());
      mobileBrands.addEventListener("change", () => {
        if (ctx.overlays.getOpenLayer() === "brandSheet") ctx.overlays.closeOverlay();
        else if (brandDirectoryOpen) setDirectoryOpen(false);
        sheetSpring.reset();
        if (!mobileBrands.matches) brandScrollEl.append(all);
        renderBrandOptions();
      });
      directory.addEventListener("keydown", event => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          toggle.click();
          toggle.focus({ preventScroll: true });
        }
      });
      rail.addEventListener("focusin", event => {
        const active = event.target.closest("[data-brand-key]");
        if (!active) return;
        railFocusKeys[ctx.state.brandMode] = active.dataset.brandKey;
        for (const tile of rail.querySelectorAll("[data-brand-key]")) tile.tabIndex = tile === active ? 0 : -1;
      });
      rail.addEventListener("keydown", event => {
        const tiles = Array.from(rail.querySelectorAll("[data-brand-key]"));
        const i = tiles.indexOf(event.target);
        if (i < 0) return;
        let next;
        const cols = ctx.desktopWorkbench.matches ? 2 : 4;
        if (event.key === "ArrowRight") next = Math.min(i + 1, tiles.length - 1);
        else if (event.key === "ArrowLeft") next = Math.max(0, i - 1);
        else if (event.key === "ArrowDown") next = i + cols < tiles.length ? i + cols : i;
        else if (event.key === "ArrowUp") next = i - cols >= 0 ? i - cols : i;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tiles.length - 1;
        else return;
        event.preventDefault();
        const destination = tiles[next].disabled
          ? (next < i || event.key === "End" ? tiles.slice(0, next + 1).reverse() : tiles.slice(next)).find(tile => !tile.disabled)
          : tiles[next];
        destination?.focus({ preventScroll: true });
      });

      const results = document.getElementById("contentRoot");
      let brandModeFrame = 0;
      let pendingBrandMode;
      let railAnimation;
      let resultAnimations = [];
      let previousRail;

      function applyBrandMode(mode) {
        pendingBrandMode = undefined;
        if (mode === ctx.state.brandMode) return;

        const animate = !ctx.reducedMotion.matches && typeof rail.animate === "function";
        const direction = mode === "real" ? 1 : -1;
        const outgoingOpacity = animate ? getComputedStyle(rail).opacity : 1;
        previousRail?.remove();
        railAnimation?.cancel();
        for (const animation of resultAnimations) animation.cancel();
        resultAnimations = [];

        if (animate) {
          const snapshot = rail.cloneNode(true);
          snapshot.removeAttribute("id");
          snapshot.classList.add("brand-rail-outgoing");
          snapshot.setAttribute("aria-hidden", "true");
          snapshot.inert = true;
          rail.after(snapshot);
          previousRail = snapshot;
          const exit = snapshot.animate([
            { opacity: outgoingOpacity, transform: "translateX(0)" },
            { opacity: 0, transform: `translateX(${-direction * 12}px)` }
          ], { duration: 150, easing: "ease-out" });
          exit.finished.then(() => snapshot.remove(), () => snapshot.remove());
          railAnimation = rail.animate([
            { opacity: 0.28, transform: `translateX(${direction * 12}px)` },
            { opacity: 1, transform: "translateX(0)" }
          ], { duration: 220, easing: "ease-out" });
        }

        ctx.state.brandMode = mode;
        brandScrollEl.scrollTop = 0;
        renderBrandOptions();
        ctx.renderMain({ reason: "brand-mode", skipBrandRail: true });

        if (animate) {
          const scrollerEl = document.getElementById("appScroll");
          const vp = scrollerEl?.getBoundingClientRect();
          const candidates = Array.from(results.querySelectorAll(".brand-gallery-head, .lookup-card"));
          const inView = vp && vp.height > 0
            ? candidates.filter(el => {
              const r = el.getBoundingClientRect();
              return r.bottom >= vp.top && r.top <= vp.bottom;
            })
            : [];
          const visible = (inView.length ? inView : candidates).slice(0, 12);
          resultAnimations = visible.map(item => item.animate([
            { opacity: 0.55, transform: "translateY(6px)" },
            { opacity: 1, transform: "translateY(0)" }
          ], { duration: 200, easing: "ease-out" }));
        }
      }

      function handleBrandClick(event) {
        const modeButton = event.target.closest("[data-brand-mode]");
        if (modeButton) {
          const nextMode = modeButton.dataset.brandMode;
          if ((pendingBrandMode || ctx.state.brandMode) === nextMode) return;
          pendingBrandMode = nextMode;
          document.querySelectorAll("[data-brand-mode]").forEach(btn => {
            btn.setAttribute("aria-pressed", String(btn.dataset.brandMode === nextMode));
          });
          cancelAnimationFrame(brandModeFrame);
          if (ctx.reducedMotion.matches) applyBrandMode(nextMode);
          else {
            brandModeFrame = requestAnimationFrame(() => {
              brandModeFrame = requestAnimationFrame(() => applyBrandMode(nextMode));
            });
          }
          return;
        }
        const chosen = event.target.closest("[data-brand-key]");
        if (!chosen || chosen.disabled || pendingBrandMode) return;
        const key = chosen.dataset.brandKey;
        const mode = ctx.state.brandMode;
        const fromDirectory = all.contains(chosen);
        ctx.state.brandFilters[mode] = ctx.state.brandFilters[mode] === key ? "" : key;
        if (ctx.overlays.getOpenLayer() === "brandSheet") {
          ctx.overlays.closeOverlay();
        } else if (brandDirectoryOpen) {
          if (fromDirectory) toggle.focus({ preventScroll: true });
          setDirectoryOpen(false);
        }
        ctx.renderMain({ flip: true, reason: "brand" });
      }
      document.getElementById("brandBrowser").addEventListener("click", handleBrandClick);
      sheetBody.addEventListener("click", handleBrandClick);

      const scroller = document.getElementById("appScroll");
      function jumpToBrands(event) {
        document.querySelector('[data-brand-mode="' + ctx.state.brandMode + '"]').focus({ preventScroll: true });
        scroller.scrollTo({ top: 0, behavior: ctx.reducedMotion.matches || !event.detail ? "auto" : "smooth" });
      }
      document.getElementById("brandHome").addEventListener("click", event => {
        if (ctx.home?.isLookupActive?.()) {
          ctx.home.morphLookupToHome();
          return;
        }
        ctx.drawer.clearRequest();
        if (ctx.state.favoritesOnly) {
          ctx.state.favoritesOnly = false;
          ctx.renderMain();
        }
        jumpToBrands(event);
      });
    }

    return {
      modes: brandModes,
      staticBrandCounts,
      sortedBrandList,
      renderBrandOptions,
      bindBrandEvents,
      isDirectoryOpen: () => brandDirectoryOpen,
      getSheetSpring: () => sheetSpring,
      onSheetClosed() {
        brandDirectoryOpen = false;
        document.getElementById("brandSheetBackdrop").classList.remove("open");
        syncDirectoryToggle();
      }
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createBrandsModule = createBrandsModule;
})();

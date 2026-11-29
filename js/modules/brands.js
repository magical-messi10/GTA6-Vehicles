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

    const railPositions = { game: 0, real: 0 };
    const railFocusKeys = { game: "", real: "" };
    const brandLists = new Map();
    const staticBrandCounts = { game: new Map(), real: new Map() };
    ctx.vehicles.forEach(function (v) {
      U.brandKeys(v, "game").forEach(k => staticBrandCounts.game.set(k, (staticBrandCounts.game.get(k) || 0) + 1));
      U.brandKeys(v, "real").forEach(k => staticBrandCounts.real.set(k, (staticBrandCounts.real.get(k) || 0) + 1));
    });

    const brandPages = new Map();
    let allBrandsSignature = "";
    const brandPaging = matchMedia("(max-width: 720px)");
    let brandDirectoryOpen = false;

    const dynamicBrandStorageKey = "vehicleDynamicBrands";
    const dynamicBrands = { game: [], real: [] };
    try {
      const stored = JSON.parse(localStorage.getItem(dynamicBrandStorageKey));
      for (const mode of Object.keys(dynamicBrands)) {
        if (Array.isArray(stored?.[mode])) dynamicBrands[mode] = stored[mode];
      }
    } catch {}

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

    function syncBrandThumb() {
      const rail = document.getElementById("quickBrands");
      const track = document.getElementById("brandTrack");
      track.hidden = !brandPaging.matches || rail.children.length < 2;
      const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
      const progress = maxScroll > 0 ? Math.max(0, Math.min(1, rail.scrollLeft / maxScroll)) : 0;
      track.style.setProperty("--brand-thumb-progress", progress.toFixed(4));
      const index = rail.clientWidth ? Math.round(rail.scrollLeft / rail.clientWidth) : 0;
      Array.from(track.children).forEach((button, page) => {
        if (page === index) button.setAttribute("aria-current", "true");
        else button.removeAttribute("aria-current");
      });
    }

    function revealRailTile(tile, smooth) {
      if (!tile) return;
      const rail = document.getElementById("quickBrands");
      if (brandPaging.matches) {
        rail.scrollTo({
          left: tile.closest(".brand-page").offsetLeft,
          behavior: smooth && !ctx.reducedMotion.matches ? "smooth" : "instant"
        });
      }
    }

    function updateBrandPages(rail, mode, pages) {
      if (!brandPages.has(mode)) {
        brandPages.set(mode, pages.map(() => document.createElement("div")));
      }
      const nodes = brandPages.get(mode);
      for (const [index, keys] of pages.entries()) {
        if (!nodes[index]) nodes[index] = document.createElement("div");
        const page = nodes[index];
        page.className = "brand-page";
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
      }
      const visible = nodes.slice(0, pages.length);
      if (rail.firstElementChild !== visible[0] || rail.children.length !== visible.length) {
        rail.replaceChildren(...visible);
        rail.scrollLeft = railPositions[mode] * rail.clientWidth;
      }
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
      const counts = new Map();
      ctx.filters.getFilteredVehicles(mode).forEach(vehicle => {
        U.brandKeys(vehicle, mode).forEach(key => counts.set(key, (counts.get(key) || 0) + 1));
      });
      const sorted = sortedBrandList(mode);
      const pinned = group.pinned.filter(key => group.brands.has(key));
      const pages = brandPaging.matches ? [pinned.slice(0, 4), pinned.slice(4, 8)] : [pinned];
      updateBrandPages(rail, mode, pages);
      const keys = pages.flat();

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
      rail.setAttribute("aria-label", group.label + (brandPaging.matches ? "索引，可左右滑动" : "索引"));
      toggle.textContent = !brandDirectoryOpen ? "展开" : "收起";
      toggle.setAttribute("aria-label", !brandDirectoryOpen ? "展开全部" + group.label : "收起品牌目录");
      toggle.setAttribute("aria-expanded", String(brandDirectoryOpen));

      const railKeySet = new Set(keys);
      const nextAllSig = mode + "|" + sorted.map(b => b.key).join("|");
      if (brandDirectoryOpen && nextAllSig !== allBrandsSignature) {
        const previousTop = all.scrollTop;
        all.innerHTML = sorted.map(brand => brandTile(mode, brand)).join("");
        allBrandsSignature = nextAllSig;
        all.scrollTop = previousTop;
      }
      if (nextAllSig === allBrandsSignature) {
        for (const tile of all.querySelectorAll("[data-brand-key]")) {
          tile.hidden = railKeySet.has(tile.dataset.brandKey);
          if (!tile.hidden) updateTile(tile, false);
        }
      }
      syncBrandThumb();
      if (focusKey && (fromDirectory || !focused.isConnected)) {
        const target = fromDirectory && brandDirectoryOpen ? all : rail;
        const tile = Array.from(target.querySelectorAll("[data-brand-key]")).find(item => !item.hidden && item.dataset.brandKey === focusKey);
        (tile || toggle).focus({ preventScroll: true });
      }
    }

    function bindBrandEvents() {
      const directory = document.getElementById("brandDirectory");
      const brandScrollEl = document.getElementById("brandScroll");
      const rail = document.getElementById("quickBrands");
      const toggle = document.getElementById("brandDirectoryToggle");
      const all = document.getElementById("allBrands");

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

      toggle.addEventListener("click", () => setDirectoryOpen(!brandDirectoryOpen));
      document.getElementById("brandTrack").addEventListener("click", event => {
        const button = event.target.closest("button");
        if (!button) return;
        const page = Array.from(button.parentElement.children).indexOf(button);
        rail.scrollTo({ left: page * rail.clientWidth, behavior: ctx.reducedMotion.matches ? "instant" : "smooth" });
      });
      brandPaging.addEventListener("change", renderBrandOptions);
      directory.addEventListener("keydown", event => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          toggle.click();
          toggle.focus({ preventScroll: true });
        }
      });
      rail.addEventListener("scroll", () => {
        if (brandPaging.matches && rail.clientWidth) railPositions[ctx.state.brandMode] = Math.round(rail.scrollLeft / rail.clientWidth);
        syncBrandThumb();
      }, { passive: true });
      if ("ResizeObserver" in window) new ResizeObserver(syncBrandThumb).observe(rail);
      else window.addEventListener("resize", syncBrandThumb);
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
        const cols = ctx.desktopWorkbench.matches ? 3 : 4;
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
        revealRailTile(destination, false);
      });

      let reorderAnimations = [];
      function captureBrandPositions(page) {
        for (const animation of reorderAnimations) animation.cancel();
        reorderAnimations = [];
        page.querySelectorAll(".brand-tile-outgoing").forEach(tile => tile.remove());
        return new Map(Array.from(page.children, tile => [tile.dataset.brandKey, {
          left: tile.offsetLeft, top: tile.offsetTop, width: tile.offsetWidth,
          height: tile.offsetHeight, copy: tile.cloneNode(true)
        }]));
      }

      function animateBrandPositions(page, positions) {
        const animate = (tile, frames, duration, delay = 0) => {
          const animation = tile.animate(frames, { duration, delay, easing: "ease-out", fill: "backwards" });
          reorderAnimations.push(animation);
          return animation;
        };
        for (const tile of page.querySelectorAll(".brand-choice:not(.brand-tile-outgoing)")) {
          const before = positions.get(tile.dataset.brandKey);
          if (!before) {
            animate(tile, [{ opacity: 0, transform: "translateX(-8px)" }, { opacity: 1, transform: "translateX(0)" }], 200);
          } else if (before.top === tile.offsetTop) {
            animate(tile, [{ transform: `translateX(${before.left - tile.offsetLeft}px)` }, { transform: "translateX(0)" }], 260);
            positions.delete(tile.dataset.brandKey);
          } else {
            animate(tile, [{ opacity: 0 }, { opacity: 1 }], 150, 85);
          }
        }
        for (const { copy, left, top, width, height } of positions.values()) {
          copy.classList.add("brand-tile-outgoing");
          delete copy.dataset.brandKey;
          copy.inert = true;
          copy.setAttribute("aria-hidden", "true");
          Object.assign(copy.style, { left: left + "px", top: top + "px", width: width + "px", height: height + "px" });
          page.append(copy);
          const animation = animate(copy, [{ opacity: 1 }, { opacity: 0 }], 90);
          animation.finished.then(() => copy.remove(), () => copy.remove());
        }
      }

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
        for (const animation of reorderAnimations) animation.cancel();
        reorderAnimations = [];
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
          snapshot.scrollLeft = rail.scrollLeft;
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
        all.scrollTop = 0;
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

      document.getElementById("brandBrowser").addEventListener("click", event => {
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
        const promote = false;
        const page = rail.children[1];
        const onSecondPage = Boolean(page && rail.scrollLeft >= rail.clientWidth * 0.85);
        const oldPositions = promote && onSecondPage && !ctx.reducedMotion.matches && typeof rail.animate === "function"
          ? captureBrandPositions(page) : null;

        ctx.state.brandFilters[mode] = ctx.state.brandFilters[mode] === key ? "" : key;
        if (promote) {
          dynamicBrands[mode] = [key, ...Array.from(page.children, tile => tile.dataset.brandKey).filter(id => id !== key)].slice(0, 8);
          try { localStorage.setItem(dynamicBrandStorageKey, JSON.stringify(dynamicBrands)); } catch {}
        }
        if (fromDirectory) toggle.focus({ preventScroll: true });
        if (brandDirectoryOpen) setDirectoryOpen(false);
        ctx.renderMain({ flip: true, reason: "brand" });
        if (promote) {
          if (oldPositions) animateBrandPositions(page, oldPositions);
          else if (!onSecondPage) {
            const tile = page.firstElementChild;
            revealRailTile(tile, true);
          }
        }
      });

      const scroller = document.getElementById("appScroll");
      const panel = document.querySelector(".lookup");
      const back = document.getElementById("returnToBrands");
      function jumpToBrands(event) {
        document.querySelector('[data-brand-mode="' + ctx.state.brandMode + '"]').focus({ preventScroll: true });
        scroller.scrollTo({ top: 0, behavior: ctx.reducedMotion.matches || !event.detail ? "auto" : "smooth" });
      }
      back.addEventListener("click", jumpToBrands);
      document.getElementById("brandHome").addEventListener("click", event => {
        ctx.drawer.clearRequest();
        if (ctx.state.favoritesOnly) {
          ctx.state.favoritesOnly = false;
          ctx.renderMain();
        }
        jumpToBrands(event);
      });
      if (typeof IntersectionObserver === "function") {
        const topbar = document.getElementById("appTopbar");
        let observer;
        function observeBelowTopbar() {
          observer?.disconnect();
          observer = new IntersectionObserver(([entry]) => {
            if (!entry.rootBounds) return;
            back.hidden = entry.boundingClientRect.bottom > entry.rootBounds.top;
          }, { root: scroller, rootMargin: `-${topbar.offsetHeight}px 0px 0px` });
          observer.observe(panel);
        }
        observeBelowTopbar();
        new ResizeObserver(observeBelowTopbar).observe(topbar);
      }
    }

    return {
      modes: brandModes,
      staticBrandCounts,
      sortedBrandList,
      renderBrandOptions,
      bindBrandEvents,
      isDirectoryOpen: () => brandDirectoryOpen
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createBrandsModule = createBrandsModule;
})();

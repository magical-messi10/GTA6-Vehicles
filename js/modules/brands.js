"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createBrandsModule(ctx) {
    const U = GTA_APP.utils;
    const brandModes = {
      game: { label: "游戏品牌", brands: new Map(), pinned: ["vapid", "declasse", "bravado", "karin", "pegassi", "ubermacht", "pfister", "grotti"], suggested: ["maibatsu", "pegassi", "benefactor", "grotti", "pfister", "western", "canis", "overflod"] },
      real: { label: "现实品牌", brands: new Map(), pinned: ["福特", "雪佛兰", "道奇", "丰田", "兰博基尼", "宝马", "保时捷", "法拉利"], suggested: ["保时捷", "奥迪", "法拉利", "兰博基尼", "凯迪拉克", "吉普", "雅马哈", "大众"] }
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
    const brandMembers = { game: new Map(), real: new Map() };
    for (const vehicle of ctx.vehicles) {
      for (const mode of ["game", "real"]) {
        for (const key of new Set(U.brandKeys(vehicle, mode))) {
          if (!brandMembers[mode].has(key)) brandMembers[mode].set(key, []);
          brandMembers[mode].get(key).push(vehicle);
        }
      }
    }
    const staticBrandCounts = Object.fromEntries(Object.entries(brandMembers).map(([mode, members]) =>
      [mode, new Map([...members].map(([key, vehicles]) => [key, vehicles.length]))]
    ));

    const brandPages = new Map();
    let allBrandsSignature = "";
    const brandDirectories = new Map();
    const mobileBrands = matchMedia("(max-width: 720px)");
    let brandDirectoryOpen = false;
    let sheetSpring;
    const directoryPositions = { game: 0, real: 0 };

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
        '<span class="brand-badge-group">' + mark + '<span class="brand-copy"><span class="brand-primary">' + U.escHtml(brand.primary) + "</span>" +
        '<span class="brand-secondary" lang="en">' + U.escHtml(brand.secondary || "") + "</span></span></span></button>";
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
      toggle.textContent = brandDirectoryOpen ? "收起" : mobileBrands.matches ? "展开" : "全部品牌";
      toggle.setAttribute("aria-label", brandDirectoryOpen ? "收起品牌目录" : "展开全部" + brandModes[ctx.state.brandMode].label);
      toggle.setAttribute("aria-expanded", String(brandDirectoryOpen));
      toggle.setAttribute("aria-controls", mobileBrands.matches ? "brandSheet" : "brandDirectory");
      if (mobileBrands.matches) toggle.setAttribute("aria-haspopup", "dialog");
      else toggle.removeAttribute("aria-haspopup");
    }

    const warmedBrandArt = new Set();
    let queuedBrandWarm = false;

    function warmBrandArt(mode) {
      const sheet = [...document.styleSheets].find(s => s.href?.includes("/styles/brand-logos.css"));
      if (!sheet) return;
      let rules;
      try { rules = sheet.cssRules; } catch { return; }
      const pinned = brandModes[mode].pinned.slice(0, 8);
      const ids = new Set(pinned.map(key => ctx.brandArt[mode][key]?.id).filter(Boolean));
      for (const rule of rules) {
        const id = /^\.emblem\.([\w-]+)$/.exec(rule.selectorText || "")?.[1];
        if (!ids.has(id)) continue;
        const source = rule.style.getPropertyValue("--art").match(/url\((?:"([^"]+)"|\x27([^\x27]+)\x27|([^\s)]+))\)/);
        if (!source) continue;
        const url = new URL(source[1] || source[2] || source[3], sheet.href);
        if (url.origin !== location.origin || !url.pathname.includes("/assets/logos/") || warmedBrandArt.has(url.href)) continue;
        warmedBrandArt.add(url.href);
        const img = new Image();
        img.fetchPriority = "low";
        img.src = url.href;
      }
    }

    function warmAlternateBrandArt(currentMode) {
      if (queuedBrandWarm || navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || "")) return;
      queuedBrandWarm = true;
      const run = () => {
        if (document.hidden || ctx.state.brandMode !== currentMode) {
          queuedBrandWarm = false;
          return;
        }
        warmBrandArt(currentMode === "game" ? "real" : "game");
      };
      const schedule = () => {
        if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 850 });
        else setTimeout(run, 250);
      };
      if (document.readyState === "complete") schedule();
      else window.addEventListener("load", schedule, { once: true });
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
      const restricted = ctx.state.favoritesOnly || ctx.state.search.trim() || ctx.filters.advancedFilterCount();
      const counts = restricted ? new Map() : staticBrandCounts[mode];
      if (restricted) {
        for (const vehicle of ctx.filters.getFilteredVehicles(mode)) {
          for (const key of U.brandKeys(vehicle, mode)) counts.set(key, (counts.get(key) || 0) + 1);
        }
      }
      const sorted = sortedBrandList(mode);
      const pinned = group.pinned.filter(key => group.brands.has(key));
      const keys = pinned.slice();
      if (mobileBrands.matches && selection && group.brands.has(selection) && !keys.includes(selection)) {
        if (keys.length === 8) keys[7] = selection;
        else keys.push(selection);
      }
      updateBrandRail(rail, mode, keys);
      warmAlternateBrandArt(mode);

      function updateTile(button, isRail) {
        const key = button.dataset.brandKey;
        const brand = group.brands.get(key);
        const count = counts.get(key) || 0;
        const pressed = key === selection;
        const ariaPressed = String(pressed);
        const disabled = count === 0 && !pressed;
        const label = [brand.primary, brand.secondary].filter(Boolean).join(" ") + "，" + count + " 辆";
        if (button.getAttribute("aria-pressed") !== ariaPressed) button.setAttribute("aria-pressed", ariaPressed);
        if (button.disabled !== disabled) button.disabled = disabled;
        button.classList.toggle("is-unavailable", disabled);
        if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
        if (isRail) {
          const tabIndex = key === (railFocusKeys[mode] || selection || keys[0]) ? 0 : -1;
          if (button.tabIndex !== tabIndex) button.tabIndex = tabIndex;
        }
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
        if (allBrandsSignature) brandDirectories.set(allBrandsSignature, [...all.children]);
        const cached = brandDirectories.get(nextAllSig);
        if (cached) all.replaceChildren(...cached);
        else if (mobileBrands.matches) {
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
      const surface = document.documentElement.style;
      const timing = ctx.motion.springTiming(.235, .31);
      surface.setProperty("--brand-badge-duration", timing.duration + "ms");
      if (timing.easing.startsWith("linear(")) surface.setProperty("--brand-badge-ease", timing.easing);
      const segmentTiming = ctx.motion.springTiming(.30, .94);
      surface.setProperty("--brand-segment-duration", segmentTiming.duration + "ms");
      surface.setProperty("--brand-segment-ease", segmentTiming.easing);
      for (const mode of document.querySelectorAll(".brand-mode:has(> [data-brand-mode])")) {
        const ink = document.createElement("span");
        ink.className = "brand-mode-ink";
        ink.setAttribute("aria-hidden", "true");
        for (const button of mode.querySelectorAll(":scope > [data-brand-mode]")) {
          const cell = document.createElement("span");
          cell.dataset.inkMode = button.dataset.brandMode;
          const label = document.createElement("span");
          label.className = "brand-mode-label";
          label.textContent = button.querySelector(".brand-mode-label").textContent;
          cell.append(label);
          ink.append(cell);
        }
        mode.prepend(ink);
      }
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
        backgroundMotion: { dim: 0.31 },
        handleSelector: ".sheet-grabber, .filter-drawer-head",
        scrollEl: sheetBody,
        backdrop,
        isEnabled: () => mobileBrands.matches,
        isOpen: () => ctx.overlays.getOpenLayer() === "brandSheet",
        onDismissRequest: velocity => ctx.overlays.closeOverlay(velocity),
        onReopen: () => {
          if (ctx.overlays.reopenSheet("brandSheet", "btnCloseBrandSheet")) {
            brandDirectoryOpen = true;
            syncDirectoryToggle();
          }
        },
        onSettled: ({ closed }) => { if (closed) ctx.overlays.finishSheetClose("brandSheet"); }
      });

      function setDirectoryOpen(open) {
        const mode = ctx.state.brandMode;
        if (!open) directoryPositions[mode] = brandScrollEl.scrollTop;
        brandDirectoryOpen = open;
        renderBrandOptions();
        directory.inert = !open;
        directory.setAttribute("aria-hidden", String(!open));
        directory.classList.toggle("is-open", open);
        if (open) {
          brandScrollEl.scrollTop = directoryPositions[mode];
          revealDirectory(brandScrollEl);
        }
      }

      function revealBadges(nodes, viewportEl) {
        if (ctx.reducedMotion.matches) return [];
        const vp = viewportEl?.getBoundingClientRect();
        const visible = vp ? Array.from(nodes).filter(node => {
          const r = node.getBoundingClientRect();
          return r.height && r.bottom >= vp.top && r.top <= vp.bottom;
        }) : Array.from(nodes);
        const columns = ctx.desktopWorkbench.matches ? 2 : 4;
        return visible.flatMap((node,i) => {
          const delay = Math.min(103,Math.floor(i/columns)*24 + i%columns*11);
          const settings = {duration:320,delay,easing:"cubic-bezier(.15,.74,.18,1)",fill:"backwards"};
          const group = node.animate([
            {opacity:.18,translate:"0 8px"},{opacity:1,translate:"0 0"}
          ],settings);
          const logo = node.querySelector(".emblem");
          if (!logo) return [group];
          return [group,logo.animate([
            {scale:.86},{scale:1.025,offset:.6},{scale:1}
          ],{...settings,duration:370,easing:"cubic-bezier(.25,.63,.27,1)"})];
        });
      }
      let directoryFlights = [];
      function revealDirectory(viewportEl) {
        directoryFlights.forEach(animation => animation.cancel());
        directoryFlights = revealBadges(all.querySelectorAll("button:not([hidden]) .brand-badge-group"), viewportEl);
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
        document.getElementById("brandSheetTitle").textContent = "全部" + brandModes[ctx.state.brandMode].label;
        brandDirectoryOpen = true;
        renderBrandOptions();
        backdrop.classList.add("open");
        ctx.overlays.openOverlay("brandSheet", toggle, "btnCloseBrandSheet");
        sheetBody.scrollTop = directoryPositions[ctx.state.brandMode];
        revealDirectory(sheetBody);
      });
      document.getElementById("btnCloseBrandSheet").addEventListener("click", () => ctx.overlays.closeOverlay());
      ctx.overlays.bindSheetBackdrop("brandSheet");
      let directoryIsMobile = mobileBrands.matches;
      function syncDirectoryBreakpoint() {
        if (directoryIsMobile === mobileBrands.matches) return;
        directoryIsMobile = mobileBrands.matches;
        if (ctx.overlays.getOpenLayer() === "brandSheet") ctx.overlays.closeOverlay();
        else if (brandDirectoryOpen) setDirectoryOpen(false);
        sheetSpring.reset();
        if (!mobileBrands.matches) brandScrollEl.append(all);
        renderBrandOptions();
      }
      mobileBrands.addEventListener("change", syncDirectoryBreakpoint);
      if ("ResizeObserver" in window) new ResizeObserver(syncDirectoryBreakpoint).observe(document.documentElement);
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
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          // CSS can change the number of columns independently of the workspace breakpoint.
          const tracks = getComputedStyle(tiles[i].parentElement).gridTemplateColumns;
          const cols = tracks === "none" ? tiles.length : tracks.trim().split(/\s+/).length;
          const step = event.key === "ArrowDown" ? cols : -cols;
          for (let j = i + step; j >= 0 && j < tiles.length; j += step) {
            if (!tiles[j].disabled) {
              tiles[j].focus({ preventScroll: true });
              break;
            }
          }
          return;
        }
        if (event.key === "ArrowRight") next = Math.min(i + 1, tiles.length - 1);
        else if (event.key === "ArrowLeft") next = Math.max(0, i - 1);
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tiles.length - 1;
        else return;
        event.preventDefault();
        const destination = tiles[next].disabled
          ? (next < i || event.key === "End" ? tiles.slice(0, next + 1).reverse() : tiles.slice(next)).find(tile => !tile.disabled)
          : tiles[next];
        destination?.focus({ preventScroll: true });
      });

      let railFlights = [];

      function clearBrandFlights() {
        for (const flight of railFlights) flight.cancel();
        railFlights = [];
        directoryFlights.forEach(flight => flight.cancel());
        directoryFlights = [];
      }
      ctx.reducedMotion.addEventListener("change", () => {
        if (ctx.reducedMotion.matches) clearBrandFlights();
      });

      function commitBrandMode(mode) {
        const previous = ctx.state.brandMode;
        if (mode === previous) return;
        const fromSheet = ctx.overlays.getOpenLayer() === "brandSheet";
        const layoutBefore = ctx.captureBrandCatalog();
        const directoryScroller = mobileBrands.matches ? sheetBody : brandScrollEl;
        if (brandDirectoryOpen) directoryPositions[previous] = directoryScroller.scrollTop;
        const animateRail = !ctx.reducedMotion.matches && rail.getClientRects().length && typeof rail.animate === "function";
        clearBrandFlights();

        ctx.state.brandMode = mode;
        renderBrandOptions();
        if (brandDirectoryOpen) {
          directoryScroller.scrollTop = directoryPositions[mode];
          document.getElementById("brandSheetTitle").textContent = "全部" + brandModes[mode].label;
        }
        ctx.renderMain({ reason: fromSheet ? "brand-sheet-mode" : "brand-mode", skipBrandRail: true, layoutBefore });

        if (!animateRail) return;
        railFlights = revealBadges(rail.querySelectorAll(".brand-page:not([hidden]) .brand-badge-group"));
        if (brandDirectoryOpen) revealDirectory(directoryScroller);
      }

      function paintBrandSelection(key) {
        for (const container of [rail, all]) {
          for (const tile of container.querySelectorAll("[data-brand-key]")) {
            const pressed = String(tile.dataset.brandKey === key);
            if (tile.getAttribute("aria-pressed") !== pressed) tile.setAttribute("aria-pressed", pressed);
          }
        }
      }

      function applyBrandMode(mode) {
        if (mode !== ctx.state.brandMode) commitBrandMode(mode);
      }

      // A tap can finish before :active paints. Give these taps the same
      // compression and release as a held press, on the whole badge.
      const tapCurve = "linear(0, -.33 5%, -.5 9%, -.39 12%, .46 20%, 1.15 26%, 1.45 31%, 1.49 34%, 1.43 38%, 1.08 48%, .92 56%, .91 60%, .98 70%, 1.025 78%, 1)";
      function handleBrandClick(event) {
        const modeButton = event.target.closest("[data-brand-mode]");
        if (modeButton) {
          applyBrandMode(modeButton.dataset.brandMode);
          return;
        }
        const chosen = event.target.closest("[data-brand-key]");
        if (!chosen || chosen.disabled) return;
        const key = chosen.dataset.brandKey;
        const mode = ctx.state.brandMode;
        const nextKey = chosen.getAttribute("aria-pressed") === "true" ? "" : key;
        const fromDirectory = all.contains(chosen);
        const fromSheet = ctx.overlays.getOpenLayer() === "brandSheet";
        const layoutBefore = ctx.captureBrandCatalog();
        if (nextKey && !ctx.reducedMotion.matches) {
          const group = chosen.querySelector(".brand-badge-group");
          const transform = getComputedStyle(group).transform;
          const scale = transform === "none" ? 1 : new DOMMatrixReadOnly(transform).a;
          const tap = scale > .96 && scale <= 1 && CSS.supports("transition-timing-function", tapCurve);
          group.style.setProperty("--brand-badge-ease", tap ? tapCurve : "");
          group.style.setProperty("--brand-badge-duration", tap ? "420ms" : "");
        }
        paintBrandSelection(nextKey);
        {
          ctx.state.brandFilters[mode] = nextKey;
          if (fromSheet) {
            ctx.renderMain({ reason: "brand", layoutBefore });
            const replacement = rail.querySelector(`[data-brand-key="${CSS.escape(key)}"][aria-pressed="true"]`);
            if (replacement) ctx.overlays.setReturnFocus(replacement);
            ctx.overlays.closeOverlay();
            return;
          }
          if (brandDirectoryOpen) {
            if (fromDirectory) toggle.focus({ preventScroll: true });
            directory.classList.add("is-layout-committing");
            setDirectoryOpen(false);
          }
          ctx.renderMain({ flip: true, reason: "brand", layoutBefore });
          directory.classList.remove("is-layout-committing");
        }
      }
      // Touch devices can defer CSS :active until the tap is recognized.
      // Set the visual press immediately without blocking native scrolling.
      let touchPress = null;
      function clearTouchPress(event) {
        if (!touchPress || (event && event.pointerId !== touchPress.id)) return;
        touchPress.tile.removeAttribute("data-brand-touch");
        touchPress = null;
      }
      function pressTouch(event) {
        if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
        const tile = event.target.closest(".brand-choice:not(:disabled)");
        if (!tile) return;
        clearTouchPress();
        touchPress = {tile, id: event.pointerId};
        tile.setAttribute("data-brand-touch", "");
      }
      const browser = document.getElementById("brandBrowser");
      for (const root of [browser, sheet]) root.addEventListener("pointerdown", pressTouch, {passive: true});
      window.addEventListener("pointerup", clearTouchPress, {passive: true, capture: true});
      window.addEventListener("pointercancel", clearTouchPress, {passive: true, capture: true});
      window.addEventListener("blur", () => clearTouchPress());
      browser.addEventListener("click", handleBrandClick);
      sheet.addEventListener("click", handleBrandClick);

      const scroller = document.getElementById("appScroll");
      function jumpToBrands(event) {
        document.querySelector('[data-brand-mode="' + ctx.state.brandMode + '"]').focus({ preventScroll: true });
        scroller.scrollTo({ top: 0, behavior: ctx.reducedMotion.matches || !event.detail ? "auto" : "smooth" });
      }
      document.getElementById("brandHome").addEventListener("click", event => {
        if (ctx.garage.isActive()) {
          ctx.home.transitionToView("home");
          return;
        }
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
      brandMembers,
      sortedBrandList,
      warmBrandArt,
      renderBrandOptions,
      bindBrandEvents,
      isDirectoryOpen: () => brandDirectoryOpen,
      getSheetSpring: () => sheetSpring,
      onSheetClosed() {
        directoryPositions[ctx.state.brandMode] = document.getElementById("brandSheetBody").scrollTop;
        brandDirectoryOpen = false;
        document.getElementById("brandSheetBackdrop").classList.remove("open");
        syncDirectoryToggle();
      }
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createBrandsModule = createBrandsModule;
})();

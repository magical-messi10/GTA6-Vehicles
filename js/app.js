"use strict";

async function loadData(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`无法加载 ${path}（${response.status}）`);
  return response.json();
}

async function startVehicleIndex() {
  const [rawDataset, media, brands] = await Promise.all([
    loadData("./data/vehicles.json?v=20261127d"),
    loadData("./data/vehicle-media.json?v=20261127p"),
    loadData("./data/brands.json?v=20261127h"),
  ]);
  const { photos: vehiclePhotoIndex, tones: cardPhotoTones } = media;
  const { art: brandArt, optical: LOGO_OPTICAL_META, sortNames: brandSortNames = {} } = brands;
  let modShopByDomain = new Map();
  let modShopRequest;

  const {rollText, syncMarker, transitionHeight, transitionHeights, closeDialogAnimated, readCompareBars, animateComparison, spatialReveal, revealGroup, captureFlip, playFlip, createSpringDrawer, createContinuousSpring} = window.GTA_MOTION;
  let searchOverlayApi = null;

  const STAT_DEFS = [
    { key: "speed", label: "速度" },
    { key: "accel", label: "加速" },
    { key: "onRoad", label: "柏油路操控性" },
    { key: "offRoad", label: "越野操控性" },
    { key: "rigidity", label: "刚度" }
  ];


  const GARAGE_STORAGE_KEY = "gta6_vehicle_garage_v1";

  const VEHICLES = rawDataset.vehicles || [];

  function normalizeText(str) {
    if (!str) return "";
    return String(str)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’‘`′"]/g, "")
      .toLowerCase();
  }

  const brandModes = {
    game: { label: "游戏品牌", brands: new Map(), pinned: ["vapid", "declasse", "bravado", "karin", "albany", "ubermacht", "dinka", "willard"], suggested: ["maibatsu", "pegassi", "benefactor", "grotti", "pfister", "western", "canis", "overflod"] },
    real: { label: "现实品牌", brands: new Map(), pinned: ["福特", "雪佛兰", "道奇", "丰田", "本田", "宝马", "别克", "奔驰"], suggested: ["保时捷", "奥迪", "法拉利", "兰博基尼", "凯迪拉克", "吉普", "雅马哈", "大众"] }
  };
  const unlabeledBrand = "—";

  function putBrand(mode, key, primary, secondary, aliases = []) {
    const brands = brandModes[mode].brands;
    const existing = brands.get(key);
    if (!existing || (!existing.secondary && secondary)) {
      brands.set(key, { key, primary, secondary, aliases });
    } else if (aliases.length && !existing.aliases.length) {
      existing.aliases = aliases;
    }
  }

  VEHICLES.forEach(function (v) {
    v.gameBrandKey = compactText(v.brandEn) || unlabeledBrand;
    putBrand("game", v.gameBrandKey, v.brandZh || v.brandEn || "未知游戏品牌", v.brandZh ? v.brandEn : "", v.brandAliases);
    v.realBrandKeys.forEach(function (key) {
      putBrand("real", key, key, rawDataset.realBrands[key]);
    });
    if (!v.realBrandKeys.length) {
      v.realBrandKeys = [unlabeledBrand];
      putBrand("real", unlabeledBrand, "未知现实品牌", "");
    }
  });

  function brandKeys(v, mode) {
    return mode === "game" ? [v.gameBrandKey] : v.realBrandKeys;
  }

  function vehicleDomain(v) {
    return v.domain || "无";
  }

  function vehicleClassification(v) {
    return [v.type, v.domain && v.domain !== "无" ? v.domain : ""].filter(Boolean).join(" · ");
  }

  function compactText(value) {
    return normalizeText(value).replace(/[^\p{L}\p{N}]/gu, "");
  }

  function matchesText(terms, text, compact) {
    const joinedTerms = terms.map(compactText).join("");
    return terms.every(function (term) {
      const key = compactText(term);
      return text.includes(term) || Boolean(key && compact.includes(key));
    }) || Boolean(joinedTerms && compact.includes(joinedTerms));
  }

  const desktopWorkbench = matchMedia("(min-width: 1100px)");
  const tableViewAllowed = matchMedia("(min-width: 720px)");
  const phoneSheet = matchMedia("(max-width: 1099px)");
  const railPositions = { game: 0, real: 0 };
  const railFocusKeys = { game: "", real: "" };
  const brandLists = new Map();
  const staticBrandCounts = { game: new Map(), real: new Map() };
  VEHICLES.forEach(function (v) {
    brandKeys(v, "game").forEach(k => staticBrandCounts.game.set(k, (staticBrandCounts.game.get(k) || 0) + 1));
    brandKeys(v, "real").forEach(k => staticBrandCounts.real.set(k, (staticBrandCounts.real.get(k) || 0) + 1));
  });
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const brandPages = new Map();
  let allBrandsSignature = "";

  const brandPaging = matchMedia("(max-width: 720px)");
  let brandDirectoryOpen = false;

  function sortedBrandList(mode) {
    if (brandLists.has(mode)) return brandLists.get(mode);
    const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
    const sorted = [...brandModes[mode].brands.values()].sort((a, b) => {
      if (a.key === unlabeledBrand || b.key === unlabeledBrand) return Number(a.key === unlabeledBrand) - Number(b.key === unlabeledBrand);
      return collator.compare(brandSortNames[a.primary] || a.primary, brandSortNames[b.primary] || b.primary);
    });
    brandLists.set(mode, sorted);
    return sorted;
  }

  function brandTile(mode, brand) {
    const label = [brand.primary, brand.secondary].filter(Boolean).join(" · ");
    const mark = emblem(mode, brand.key) || '<span class="emblem shape-mono" aria-hidden="true"><i>—</i></span>';
    return '<button type="button" class="brand-choice' + (brand.secondary ? '' : ' single-name') + '" data-brand-key="' + escHtml(brand.key) + '" title="' + escHtml(label) + '">' +
      mark + '<span class="brand-copy"><span class="brand-primary">' + escHtml(brand.primary) + '</span>' +
      '<span class="brand-secondary" lang="en">' + escHtml(brand.secondary || "") + '</span></span></button>';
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
    if (brandPaging.matches) rail.scrollTo({left: tile.closest(".brand-page").offsetLeft,
      behavior: smooth && !reducedMotion.matches ? "smooth" : "instant"});
  }

  const dynamicBrandStorageKey = "vehicleDynamicBrands";
  const dynamicBrands = { game: [], real: [] };
  try {
    const stored = JSON.parse(localStorage.getItem(dynamicBrandStorageKey));
    for (const mode of Object.keys(dynamicBrands)) {
      if (Array.isArray(stored?.[mode])) dynamicBrands[mode] = stored[mode];
    }
  } catch {}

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
    const mode = state.brandMode;
    const group = brandModes[mode];
    const selection = state.brandFilters[mode];
    const rail = document.getElementById("quickBrands");
    const all = document.getElementById("allBrands");
    const toggle = document.getElementById("brandDirectoryToggle");
    const focused = document.activeElement;
    const focusKey = focused?.dataset.brandKey;
    const fromDirectory = all.contains(focused);
    const counts = new Map();
    getFilteredVehicles(mode).forEach(vehicle => {
      brandKeys(vehicle,mode).forEach(key => counts.set(key, (counts.get(key) || 0) + 1));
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
    for (const tile of tiles) updateTile(tile,true);
    if (!tiles.some(tile => tile.tabIndex === 0 && !tile.disabled)) {
      const firstEnabled = tiles.find(tile => !tile.disabled);
      if (firstEnabled) firstEnabled.tabIndex = 0;
    }

    document.querySelectorAll("[data-brand-mode]").forEach(button => button.setAttribute("aria-pressed",String(mode === button.dataset.brandMode)));
    rail.setAttribute("aria-label",group.label + (brandPaging.matches ? "索引，可左右滑动" : "索引"));
    toggle.textContent = !brandDirectoryOpen ? "展开" : "收起";
    toggle.setAttribute("aria-label",!brandDirectoryOpen ? "展开全部" + group.label : "收起品牌目录");
    toggle.setAttribute("aria-expanded",String(brandDirectoryOpen));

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
      (tile || toggle).focus({preventScroll:true});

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
      if (open && !reducedMotion.matches) {
        const cols = desktopWorkbench.matches ? 3 : 4;
        const visibleTiles = Array.from(all.children).filter(tile => {
          if (tile.hidden) return false;
          const r = tile.getBoundingClientRect();
          const sr = brandScrollEl.getBoundingClientRect();
          return sr.height === 0 || (r.top <= sr.bottom + 8 && r.bottom >= sr.top);
        });
        const emblems = visibleTiles.map(t => t.querySelector(".emblem")).filter(Boolean);
        const copies = visibleTiles.map(t => t.querySelector(".brand-copy")).filter(Boolean);
        spatialReveal(emblems, { origin: "top-center", columns: cols, limit: visibleTiles.length, step: 35, maxDelay: 100, duration: 240, scale: 0.84, y: -5 });
        spatialReveal(copies, { origin: "top-center", columns: cols, limit: visibleTiles.length, step: 35, maxDelay: 100, duration: 220, scale: 1, y: -4, extraDelay: 18 });
      }
    }
    toggle.addEventListener("click", () => setDirectoryOpen(!brandDirectoryOpen));
    document.getElementById("brandTrack").addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;
      const page = Array.from(button.parentElement.children).indexOf(button);
      rail.scrollTo({left: page * rail.clientWidth, behavior: reducedMotion.matches ? "instant" : "smooth"});
    });
    brandPaging.addEventListener("change", renderBrandOptions);
    directory.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        toggle.click();
        toggle.focus({preventScroll:true});
      }
    });
    rail.addEventListener("scroll", () => {
      if (brandPaging.matches && rail.clientWidth) railPositions[state.brandMode] = Math.round(rail.scrollLeft / rail.clientWidth);
      syncBrandThumb();
    }, {passive:true});
    if ("ResizeObserver" in window) new ResizeObserver(syncBrandThumb).observe(rail);
    else window.addEventListener("resize",syncBrandThumb);
    rail.addEventListener("focusin", event => {
      const active = event.target.closest("[data-brand-key]");
      if (!active) return;
      railFocusKeys[state.brandMode] = active.dataset.brandKey;
      for (const tile of rail.querySelectorAll("[data-brand-key]")) tile.tabIndex = tile === active ? 0 : -1;
    });
    rail.addEventListener("keydown", event => {
      const tiles = Array.from(rail.querySelectorAll("[data-brand-key]"));
      const i = tiles.indexOf(event.target);
      if (i < 0) return;
      let next;
      const cols = desktopWorkbench.matches ? 3 : 4;
      if (event.key === "ArrowRight") next = Math.min(i + 1, tiles.length - 1);
      else if (event.key === "ArrowLeft") next = Math.max(0, i - 1);
      else if (event.key === "ArrowDown") next = i + cols < tiles.length ? i + cols : i;
      else if (event.key === "ArrowUp") next = i - cols >= 0 ? i - cols : i;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tiles.length - 1;
      else return;
      event.preventDefault();
      const destination = tiles[next].disabled
        ? (next < i || event.key === "End" ? tiles.slice(0,next + 1).reverse() : tiles.slice(next)).find(tile => !tile.disabled)
        : tiles[next];
      destination?.focus({preventScroll:true});
      revealRailTile(destination,false);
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
      for (const {copy, left, top, width, height} of positions.values()) {
        copy.classList.add("brand-tile-outgoing");
        delete copy.dataset.brandKey;
        copy.inert = true;
        copy.setAttribute("aria-hidden", "true");
        Object.assign(copy.style, {left: left+"px", top: top+"px", width: width+"px", height: height+"px"});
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
      if (mode === state.brandMode) return;

      const animate = !reducedMotion.matches && typeof rail.animate === "function";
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
          { opacity: .28, transform: `translateX(${direction * 12}px)` },
          { opacity: 1, transform: "translateX(0)" }
        ], { duration: 220, easing: "ease-out" });
      }

      state.brandMode = mode;
      all.scrollTop = 0;
      renderBrandOptions();
      renderMain({ reason: "brand-mode", skipBrandRail: true });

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
          { opacity: .55, transform: "translateY(6px)" },
          { opacity: 1, transform: "translateY(0)" }
        ], { duration: 200, easing: "ease-out" }));
      }
    }

    document.getElementById("brandBrowser").addEventListener("click", event => {
      const modeButton = event.target.closest("[data-brand-mode]");
      if (modeButton) {
        const nextMode = modeButton.dataset.brandMode;
        if ((pendingBrandMode || state.brandMode) === nextMode) return;
        pendingBrandMode = nextMode;
        document.querySelectorAll("[data-brand-mode]").forEach(btn => {
          btn.setAttribute("aria-pressed", String(btn.dataset.brandMode === nextMode));
        });
        cancelAnimationFrame(brandModeFrame);
        if (reducedMotion.matches) applyBrandMode(nextMode);
        else brandModeFrame = requestAnimationFrame(() => {
          brandModeFrame = requestAnimationFrame(() => applyBrandMode(nextMode));
        });
        return;
      }
      const chosen = event.target.closest("[data-brand-key]");
      if (!chosen || chosen.disabled || pendingBrandMode) return;
      const key = chosen.dataset.brandKey;
      const mode = state.brandMode;
      const fromDirectory = all.contains(chosen);
      // Mobile brand rail renders the 8 pinned popular brands across two 4-logo pages, so keep page 2 fixed.
      const promote = false;
      const page = rail.children[1];
      const onSecondPage = Boolean(page && rail.scrollLeft >= rail.clientWidth * .85);
      const oldPositions = promote && onSecondPage && !reducedMotion.matches && typeof rail.animate === "function"
        ? captureBrandPositions(page) : null;

      state.brandFilters[mode] = state.brandFilters[mode] === key ? "" : key;
      if (promote) {
        dynamicBrands[mode] = [key, ...Array.from(page.children, tile => tile.dataset.brandKey).filter(id => id !== key)].slice(0, 8);
        try { localStorage.setItem(dynamicBrandStorageKey, JSON.stringify(dynamicBrands)); } catch {}
      }
      if (fromDirectory) toggle.focus({preventScroll:true});
      if (brandDirectoryOpen) setDirectoryOpen(false);
      renderMain({ flip: true, reason: "brand" });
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
      document.querySelector('[data-brand-mode="' + state.brandMode + '"]').focus({preventScroll:true});
      scroller.scrollTo({top:0,behavior:reducedMotion.matches || !event.detail ? "auto" : "smooth"});
    }
    back.addEventListener("click",jumpToBrands);
    document.getElementById("brandHome").addEventListener("click", event => {
      drawerRequest = null;
      if (state.favoritesOnly) {
        state.favoritesOnly = false;
        renderMain();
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
        }, {root:scroller, rootMargin:`-${topbar.offsetHeight}px 0px 0px`});
        observer.observe(panel);
      }
      observeBelowTopbar();
      new ResizeObserver(observeBelowTopbar).observe(topbar);
    }
  }

  function isFiniteNum(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function hasRawText(value) {
    return typeof value === "string" && value.trim() !== "";
  }

  function computeVehicleCompleteness(v) {
    let score = 0;
    const stats = v.stats;
    if (stats) {
      if (isFiniteNum(stats.speed)) score += 1;
      if (isFiniteNum(stats.accel)) score += 1;
      if (isFiniteNum(stats.onRoad)) score += 1;
      if (isFiniteNum(stats.offRoad)) score += 1;
      if (isFiniteNum(stats.rigidity)) score += 1;
    }
    if (isFiniteNum(v.regFee)) score += 1;
    if (isFiniteNum(v.sellValue)) score += 1;
    if (isFiniteNum(v.realPriceMin) || isFiniteNum(v.realPriceMax)) score += 1;
    if (hasRawText(v.tracker)) score += 1;
    if (hasRawText(v.domain)) score += 1;
    return score;
  }

  function compareDescNullable(aVal, bVal) {
    const aOk = isFiniteNum(aVal);
    const bOk = isFiniteNum(bVal);
    if (!aOk && !bOk) return 0;
    if (!aOk) return 1;
    if (!bOk) return -1;
    return bVal - aVal;
  }

  function realPriceSortVal(v) {
    return isFiniteNum(v.realPriceMin) ? v.realPriceMin : (isFiniteNum(v.realPriceMax) ? v.realPriceMax : null);
  }

  function compareDefaultVehicles(a, b) {
    return (b._completeness - a._completeness) ||
      compareDescNullable(a.sellValue, b.sellValue) ||
      compareDescNullable(realPriceSortVal(a), realPriceSortVal(b)) ||
      compareDescNullable(a.ratingOnRoad, b.ratingOnRoad) ||
      compareDescNullable(a.ratingOffRoad, b.ratingOffRoad) ||
      (a.rowNum - b.rowNum);
  }

  const subTypePools = {};
  VEHICLES.forEach(function (v) {
    v._completeness = computeVehicleCompleteness(v);
    const searchBlob = [
      v.nameZh,
      v.nameEn,
      ...(v.searchAliases || []),
      v.brand,
      v.brandZh,
      v.brandEn,
      displayPrototype(v),
      v.type,
      v.domain,
      ...brandKeys(v, "game").map(function (key) {
        const brand = brandModes.game.brands.get(key);
        return [brand.primary, brand.secondary, ...brand.aliases].join(" ");
      }),
      ...v.realBrandKeys.flatMap(function (key) { return [key, rawDataset.realBrands[key]]; })
    ].filter(Boolean).join(" ");
    v._searchNorm = normalizeText(searchBlob);
    v._searchCompact = compactText(searchBlob);

    const st = v.type || "未分类";
    if (!subTypePools[st]) subTypePools[st] = { onRoad: [], offRoad: [] };
    if (v.ratingOnRoad !== null && v.ratingOnRoad !== undefined) subTypePools[st].onRoad.push(v.ratingOnRoad);
    if (v.ratingOffRoad !== null && v.ratingOffRoad !== undefined) subTypePools[st].offRoad.push(v.ratingOffRoad);
  });

  Object.keys(subTypePools).forEach(function (st) {
    subTypePools[st].onRoad.sort(function (a, b) { return b - a; });
    subTypePools[st].offRoad.sort(function (a, b) { return b - a; });
  });

  function getSubTypeRank(v, kind) {
    const st = v.type || "未分类";
    const pool = subTypePools[st] && subTypePools[st][kind];
    const val = kind === "onRoad" ? v.ratingOnRoad : v.ratingOffRoad;
    if (!pool || !pool.length || val === null || val === undefined) return null;
    return { rank: pool.indexOf(val) + 1, total: pool.length };
  }

  const VEHICLE_MAP = Object.create(null);
  VEHICLES.forEach(function (v) { VEHICLE_MAP[v.id] = v; });

  [...VEHICLES].sort(compareDefaultVehicles).forEach(function (v, idx) {
    v._defaultRank = idx;
  });

  function loadGarage(fallback = {}) {
    try {
      const raw = localStorage.getItem(GARAGE_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === "object") ? parsed : {};
    } catch (e) {
      return fallback;
    }
  }

  function saveGarage(data) {
    try {
      localStorage.setItem(GARAGE_STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (e) { return false; }
  }

  const COMPARE_STORAGE_KEY = "gta6_compare_v1";

  function loadCompare() {
    try {
      const raw = localStorage.getItem(COMPARE_STORAGE_KEY);
      if (!raw) return { ids: [], baselineId: null };
      const parsed = JSON.parse(raw);
      const validIds = Array.isArray(parsed?.ids)
        ? parsed.ids.filter(id => typeof id === "string" && VEHICLE_MAP[id]).slice(0, 4)
        : [];
      const baselineId = typeof parsed?.baselineId === "string" && validIds.includes(parsed.baselineId)
        ? parsed.baselineId
        : (validIds[0] || null);
      return { ids: validIds, baselineId };
    } catch {
      return { ids: [], baselineId: null };
    }
  }

  function saveCompare() {
    try {
      localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify({
        ids: state.compareIds,
        baselineId: state.baselineId
      }));
    } catch {}
  }

  const state = {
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
    garage: loadGarage()
  };

  function escHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatVehicleName(name) {
    return String(name ?? "").replace(/\s*[（(]\s*['’]\s*(\d{2})\s*[）)]|['’]\s*(\d{2})(?!\d)/g,
      (_, enclosed, year) => enclosed ? ` ('${enclosed})` : `'${year}`).trim();
  }

  function vehicleDisplayName(vehicle) {
    return formatVehicleName(vehicle.nameZh || vehicle.nameEn);
  }

  function vehicleNameMarkup(name) {
    return escHtml(formatVehicleName(name)).replace(/\(&#39;\d{2}\)|&#39;\d{2}(?!\d)/g,
      year => `<span class="vehicle-model-year" lang="en">${year}</span>`);
  }

  function fmtStat(val) {
    if (val === null || val === undefined || isNaN(val)) return "--";
    return Number(val).toFixed(1);
  }

  function fmtNum(val) {
    if (val === null || val === undefined || isNaN(val)) return "--";
    return Number(val).toLocaleString("en-US");
  }

  function fmtMoney(val) {
    if (val === null || val === undefined || isNaN(val)) return null;
    return "$" + Number(val).toLocaleString("en-US");
  }

  function trimPriceNum(n) {
    const fixed = Number(n).toFixed(2);
    return fixed.replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
  }

  function fmtRealPrice(v) {
    const min = v.realPriceMin;
    const max = v.realPriceMax;
    if (min == null) return v.realPriceSource || (v.realPriceStatus === "not-public" ? "无公开市价" : null);
    if (max !== null && max !== undefined && max > min) {
      return trimPriceNum(min) + "–" + trimPriceNum(max) + " 万";
    }
    return trimPriceNum(min) + " 万";
  }

  function saleLabel(v) {
    return fmtMoney(v.sellValue) || (v.sellValueSource ? "样本 " + v.sellValueSource : null);
  }

  function registrationLabel(v) {
    return v.regFeeStatus === "not-applicable" ? "不可登记" : fmtMoney(v.regFee);
  }

  function trackerClass(tracker) {
    if (tracker === "无") return "tracker-none";
    if (tracker === "普通") return "tracker-normal";
    if (tracker === "高级") return "tracker-high";
    if (tracker === "军用") return "tracker-mil";
    return "";
  }

  function garageLabel(status) {
    if (status === "owned") return "已入库";
    if (status === "wishlist") return "心愿单";
    if (status === "avoid") return "避坑";
    return "";
  }

  function isFavorite(entry) {
    return entry?.favorite ?? (entry?.status === "owned" || entry?.status === "wishlist");
  }

  function syncFavoriteCount() {
    const count = VEHICLES.filter(vehicle => isFavorite(state.garage[vehicle.id])).length;
    rollText(document.getElementById("personalFavoriteCount"), count);
  }

  function personalLabel(entry) {
    if (isFavorite(entry)) return "已收藏";
    if (entry?.note?.trim()) return "有笔记";
    return entry?.status === "avoid" ? "避坑" : "";
  }

  let garageSavePending = false;
  function updatePersonalRecord(id, change) {
    const records = garageSavePending ? state.garage : loadGarage(state.garage);
    const entry = { ...records[id], ...change };
    if (entry.status || entry.favorite || entry.note?.trim()) records[id] = entry;
    else delete records[id];
    state.garage = records;
    garageSavePending = !saveGarage(records);
    const noteSaveState = document.getElementById("noteSaveState");
    if (noteSaveState) {
      noteSaveState.textContent = garageSavePending
        ? "此浏览器当前无法保存"
        : (entry.note?.trim() ? "✓ 已存本机" : "");
    }
    return entry;
  }

  function hasAnyStats(v) {
    if (!v.stats) return false;
    return STAT_DEFS.some(function (s) {
      return v.stats[s.key] !== null && v.stats[s.key] !== undefined;
    });
  }

  function getSortValue(v, field) {
    if (field === "default") return v._defaultRank ?? v.rowNum;
    if (field === "ratingOnRoad") return v.ratingOnRoad;
    if (field === "ratingOffRoad") return v.ratingOffRoad;
    if (field === "sellValue") return v.sellValue;
    if (field === "regFee") return v.regFee;
    if (field === "realPriceMin") return v.realPriceMin;
    if (v.stats && Object.prototype.hasOwnProperty.call(v.stats, field)) {
      return v.stats[field];
    }
    return null;
  }

  let toastTimer = null;
  function showToast(msg, { actionLabel = "", onAction = null, duration = 2400 } = {}) {
    hideCompareNotice();
    const el = document.getElementById("toast");
    clearTimeout(toastTimer);
    el.innerHTML = "";
    const text = document.createElement("span");
    text.textContent = msg;
    el.appendChild(text);
    const hasAction = Boolean(actionLabel && typeof onAction === "function");
    el.classList.toggle("has-action", hasAction);
    if (hasAction) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast-action";
      btn.textContent = actionLabel;
      btn.addEventListener("click", () => {
        clearTimeout(toastTimer);
        el.classList.remove("show", "has-action");
        onAction();
      }, { once: true });
      el.appendChild(btn);
    }
    el.classList.add("show");
    toastTimer = setTimeout(function () {
      el.classList.remove("show", "has-action");
    }, duration);
  }


  function monogram(name) {
    const words = String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]+/gi) || [];
    if (!words.length) return "–";
    const letters = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
    return letters.toUpperCase();
  }


  function emblem(mode, key) {
    const brand = brandModes[mode].brands.get(key);
    if (!brand || key === unlabeledBrand) return '';
    const asset = brandArt[mode][key];
    const initials = monogram(brand.secondary || brand.primary);
    const opt = asset?.local ? LOGO_OPTICAL_META[asset.id] : null;
    const shapeCls = opt ? ' shape-' + opt.s : ' shape-mono';
    const toneCls = opt ? ' tone-' + opt.t + (opt.pale ? ' pale-color' : '') : '';
    const mark = asset?.local ? ' has-art ' + asset.id + shapeCls + toneCls : shapeCls;
    const remote = asset?.remote && !asset.local
      ? `<img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="${escHtml(asset.remote)}">` : '';
    return `<span class="emblem${mark}" aria-hidden="true">${asset?.local ? '' : `<i>${escHtml(initials)}</i>${remote}`}</span>`;
  }

  function displayPrototype(v) {
    return (v.prototype || "")
      .replace(/（(?:另有识别|社区识别)）|，社区识别(?=）)|，资料有分歧$/g, "")
      .replace(/（亦有([^（）]+)的说法）/g, "／$1")
      .split("；另有资料仅归为")[0];
  }

  function prototypeText(v) {
    if (!v.prototype) return '<span class="unknown-prototype">原型未知</span>';
    const keys = v.realBrandKeys.filter(k => k !== unlabeledBrand);
    const text = displayPrototype(v);
    const positions = keys.map(k => ({ key:k, start: text.indexOf(k) })).filter(m => m.start >= 0)
      .sort((a,b) => a.start - b.start || b.key.length - a.key.length);
    let end = 0;
    let html = '';
    const shown = new Set();
    positions.forEach(({key, start}) => {
      if (start < end) return;
      html += escHtml(text.slice(end, start)) + '<span class="marked-word">' + emblem('real', key) + escHtml(key) + '</span>';
      end = start + key.length;
      shown.add(key);
    });
    html += escHtml(text.slice(end));
    const other = keys.filter(key => !shown.has(key));
    if (other.length) html += '<span class="also-brands">' + other.map(key =>
      '<span class="marked-word">' + emblem('real', key) + escHtml(key) + '</span>').join(' ') + '</span>';
    return html;
  }

  const compareGlyph = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6.5 7 17.5 10.5 6.5"/><path d="M20.2 8.2A2.9 2.3 0 0 0 17 6.5c-1.8 0-3.2.95-3.2 2.4 0 3.1 6.7 2.1 6.7 5.6 0 1.65-1.5 3-3.5 3-1.65 0-2.9-.75-3.35-1.8"/></svg>';
  const compareSelectedGlyph = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6.5 7 17.5 10.5 6.5"/><path d="M20.2 8.2A2.9 2.3 0 0 0 17 6.5c-1.8 0-3.2.95-3.2 2.4 0 3.1 6.7 2.1 6.7 5.6 0 1.65-1.5 3-3.5 3-1.65 0-2.9-.75-3.35-1.8"/></svg>';

  function compareButtonLabel(selected) {
    return selected ? "移除对比" : "加入对比";
  }

  function compareButtonContent(selected) {
    return (selected ? compareSelectedGlyph : compareGlyph) + '<span>' + compareButtonLabel(selected) + '</span>';
  }

  function compareButton(v) {
    const selected = state.compareIds.includes(v.id);
    return `<button type="button" class="compare-car" aria-pressed="${selected}" data-compare-id="${escHtml(v.id)}" aria-label="${compareButtonLabel(selected)} ${escHtml(vehicleDisplayName(v))}">${compareButtonContent(selected)}</button>`;
  }

  const terrainGlyph = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="1.4" y="1.4" width="15.2" height="15.2"/><path d="m2 13 4.6-6 3.1 4 2.6-5.3 3.7 6.2"/></svg>';
  const roadGlyph = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="1.4" y="1.4" width="15.2" height="15.2"/><path d="M5 16 7 2m6 14L11 2M9 4v3m0 2v3m0 2v2"/></svg>';

  function ratingValueMarkup(value, icon) {
    return `<span class="rating-value">${icon}<span class="rating-number">${value ?? '—'}</span></span>`;
  }

  function performance(v) {
    if (!hasAnyStats(v) && v.ratingOnRoad == null && v.ratingOffRoad == null) return '<p class="stat-unavailable">暂无性能记录</p>';
    const bars = STAT_DEFS.map(({key,label}) => {
      const val = v.stats?.[key];
      const width = val == null ? 0 : Math.min(100, Math.max(0, val * 10));
      return `<div class="meter-row"><span>${label}</span><span class="meter-track" aria-hidden="true"><i style="width:${width}%"></i></span><strong>${val == null ? '—' : fmtStat(val)}</strong></div>`;
    }).join('');
    const rating = (name,val,icon) => `<span aria-label="${name}评级 ${val ?? '暂无'}"><small>${name}</small>${ratingValueMarkup(val, icon)}</span>`;
    return `<div class="meters">${bars}</div><div class="ratings">${rating('柏油',v.ratingOnRoad,roadGlyph)}${rating('越野',v.ratingOffRoad,terrainGlyph)}</div>`;
  }

  const cardNodes = new Map();
  const cardNodesByVehicle = new Map();
  const cardsGrid = document.createElement("div");
  const brandGroupsRoot = document.createElement("div");
  brandGroupsRoot.className = "brand-groups";
  const singleCardColumn = matchMedia("(max-width: 351px)");
  const threeCardColumns = matchMedia("(min-width: 1580px)");
  let cardPhotoObserver;
  let galleryLogoObserver;
  let cardBackdropObserver;

  function getVehiclePhoto(vehicle) {
    return vehiclePhotoIndex[vehicle.nameEn];
  }

  function galleryLogoObserverForViewport() {
    if (!("IntersectionObserver" in window)) return null;
    galleryLogoObserver ||= new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) {
        if (!isIntersecting || !target.isConnected) continue;
        target.classList.remove("is-logo-pending");
        galleryLogoObserver.unobserve(target);
      }
    }, { root: document.getElementById("appScroll"), rootMargin: "280px 0px" });
    return galleryLogoObserver;
  }

  function queueCardPhoto(img, priority = false) {
    if (!img || img.hasAttribute("src")) return;
    if (priority || !("IntersectionObserver" in window)) {
      cardPhotoObserver?.unobserve(img);
      if (priority) img.fetchPriority = "high";
      img.src = img.dataset.src;
      return;
    }
    cardPhotoObserver ||= new IntersectionObserver(entries => {
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting || !target.isConnected) continue;
        cardPhotoObserver.unobserve(target);
        target.src = target.dataset.src;
      }
    }, {root:document.getElementById("appScroll"),rootMargin:"360px 0px"});
    cardPhotoObserver.observe(img);
  }

  const cardFavGlyph = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1V21l-6-4-6 4z"/></svg>';
  function updateCardStatusIcon(element, favorite) {
    element.toggleAttribute("hidden", !favorite);
    const button = element.closest(".result-card-main");
    const refs = button.getAttribute("aria-describedby").split(" ").filter(id => id !== element.id);
    if (favorite) refs.push(element.id);
    button.setAttribute("aria-describedby", refs.join(" "));
  }

  function cardPhoto(v) {
    const photo = getVehiclePhoto(v);
    const preservePhoto = ["Vapid Rumpo", "Cartright Biff", "Vapid Dominator GTX"].includes(v.nameEn);
    const isStudio = Boolean(photo) && !preservePhoto && !photo.reference;
    const imgClasses = [preservePhoto ? "photo-contain" : "", isStudio ? "is-studio" : ""].filter(Boolean).join(" ");
    const visual = photo ? `<img width="${photo.width}" height="${photo.height}"${imgClasses ? ` class="${imgClasses}"` : ""} data-src="${escHtml(photo.thumb || photo.src)}" decoding="async" draggable="false" alt="">`
      : '<span class="card-photo-empty">暂无车图</span>';
    return `<span class="card-visual">
      ${visual}
    </span>`;
  }

  function prototypeRows(v, compact = false) {
    const text = displayPrototype(v);
    if (!text) return '<span class="prototype-line is-missing">原型未知</span>';
    const keys = v.realBrandKeys.filter(key => key !== unlabeledBrand);
    const groups = new Map();
    let current = keys[0];
    const parts = text.split(/／|\s+\/\s+/);
    for (const part of parts) {
      current = keys.find(key => part.trimStart().startsWith(key)) || current;
      const model = compact ? part.replace(/（[^（）]*）/g, "").trim() || part : part;
      if (!groups.has(current)) groups.set(current, []);
      groups.get(current).push(model);
    }
    if (parts.length === 1 && keys.length > 1) {
      for (const key of keys.filter(key => key !== current)) {
        const related = text.match(/（([^（）]+)）/)?.[1];
        const start = text.indexOf(key);
        groups.set(key, [related?.startsWith(key) ? related : start >= 0 ? text.slice(start) : key]);
      }
    }
    return Array.from(groups, ([key, models]) => '<span class="prototype-line">' +
      (key ? emblem("real", key) : "") + '<span>' + escHtml(models.join("／")) + '</span></span>').join("");
  }

  function cardFacts(v, titleId) {
    return '<span class="card-facts" id="' + titleId + '">' + prototypeRows(v,true) + '</span>';
  }

  const expandedCardNodes = new Set();
  const pendingCardExpansions = new Set();
  let cardExpansionObserver;
  let cardExpansionFrame = 0;

  function flushCardExpansions() {
    cardExpansionFrame = 0;
    let count = 0;
    for (const node of pendingCardExpansions) {
      pendingCardExpansions.delete(node);
      if (!node.isConnected || state.cardExpandMode === "none") continue;
      cardExpansion(cardNodes.get(node.dataset.cardKey), VEHICLE_MAP[node.dataset.id]);
      if (++count >= 8) break;
    }
    if (pendingCardExpansions.size) cardExpansionFrame = requestAnimationFrame(flushCardExpansions);
  }

  function queueCardExpansion(card) {
    if (card.expandMode === state.cardExpandMode) return;
    if (!("IntersectionObserver" in window)) {
      cardExpansion(card, VEHICLE_MAP[card.id]);
      return;
    }
    cardExpansionObserver ||= new IntersectionObserver(entries => {
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting || !target.isConnected) continue;
        cardExpansionObserver.unobserve(target);
        pendingCardExpansions.add(target);
      }
      if (!cardExpansionFrame && pendingCardExpansions.size) {
        cardExpansionFrame = requestAnimationFrame(flushCardExpansions);
      }
    }, {root: document.getElementById("appScroll"), rootMargin: "85% 0px"});
    cardExpansionObserver.observe(card.node);
  }

  function cardExpansion(card, vehicle, transitions) {
    const mode = state.cardExpandMode;
    if (card.expandMode === mode) return;
    card.expandMode = mode;
    if (mode === "none") expandedCardNodes.delete(card);
    else expandedCardNodes.add(card);
    const update = () => {
      if (mode === "stats" && !card.performance) {
        card.panels.insertAdjacentHTML("beforeend", '<section class="card-performance" aria-label="车辆性能">' + performance(vehicle) + '</section>');
        card.performance = card.panels.lastElementChild;
        cardBackdropObserver?.observe(card.performance);
      }
      if (mode === "value" && !card.value) {
        const values = [["登记成本", registrationLabel(vehicle)], ["出售价值", saleLabel(vehicle)], ["现实参考价", fmtRealPrice(vehicle)]];
        card.panels.insertAdjacentHTML("beforeend", '<dl class="card-value">' + values.map(([label, price]) =>
          '<div><dt>' + label + '</dt><dd>' + escHtml(price || "暂无") + '</dd></div>').join("") + '</dl>');
        card.value = card.panels.lastElementChild;
      }
      if (mode !== "none" || !transitions) {
        if (card.performance) card.performance.hidden = mode !== "stats";
        if (card.value) card.value.hidden = mode !== "value";
      }
    };
    if (transitions) transitions.push({container: card.panels, update, open: mode !== "none"});
    else {
      for (const motion of card.panels.getAnimations()) motion.cancel();
      card.panels.classList.remove("is-resizing");
      update();
      card.panels.hidden = mode === "none";
      card.panels.inert = mode === "none";
    }
  }

  function cardMarkup(v, groupKey = "flat", showCornerBrand = true) {
    const name = escHtml(vehicleDisplayName(v));
    const suffix = encodeURIComponent(groupKey) + "-" + v.rowNum;
    const englishId = "english-" + suffix;
    const pricesId = "prices-" + suffix;
    const favorite = isFavorite(state.garage[v.id]);
    const facts = cardFacts(v,pricesId);
    const tone = cardPhotoTones[v.nameEn];
    const paint = tone ? ` style="--photo-top:${tone[0]};--photo-bottom:${tone[1]}"` : "";
    const cardKey = groupKey + "|" + v.id;

    const isReference = getVehiclePhoto(v)?.reference;
    const descriptions = [v.nameZh && englishId, pricesId, favorite && "favorite-" + suffix].filter(Boolean).join(" ");
    return `<article class="lookup-card" data-id="${escHtml(v.id)}" data-card-key="${escHtml(cardKey)}"${paint}>
      ${cardFaceMarkup({ suffix, name, descriptions, visual: cardPhoto(v, showCornerBrand), title: vehicleNameMarkup(v.nameZh || v.nameEn),
        english: v.nameZh ? vehicleNameMarkup(v.nameEn) : "", isReference, facts, favorite })}
      <div class="card-panels" hidden></div>
    </article>`;
  }

  function cardFaceMarkup({ suffix, name = "", descriptions = "", visual, title = "", english = "", isReference, facts, favorite }) {
    return `<div class="car-line">
      <button type="button" class="result-card-main" aria-label="查看 ${name} 详情"${descriptions ? ' aria-describedby="' + descriptions + '"' : ''}>
        ${visual}
        <span class="card-copy">
          <span class="car-words">
            <strong class="result-card-name">${title}</strong>
            <span class="card-en" id="english-${suffix}" lang="en"${english ? "" : " hidden"}>${english}</span>
            <small class="card-photo-reference"${isReference ? "" : " hidden"}>参考图</small>
          </span>
          <span class="card-foot">
            ${facts}
            <span class="card-bookmark" id="favorite-${suffix}"${favorite ? "" : " hidden"}>${cardFavGlyph}<span class="visually-hidden">已收藏</span></span>
          </span>
        </span>
      </button>
    </div>`;
  }

  function registerCardNode(cardKey, vehicle, node) {
    const entry = {
      key: cardKey,
      id: vehicle.id,
      node,
      image: node.querySelector(".card-visual > img"),
      status: node.querySelector(".card-bookmark"),
      panels: node.querySelector(".card-panels"),
      performance: null,
      value: null,
      favorite: isFavorite(state.garage[vehicle.id])
    };
    cardNodes.set(cardKey, entry);
    let set = cardNodesByVehicle.get(vehicle.id);
    if (!set) {
      set = new Set();
      cardNodesByVehicle.set(vehicle.id, set);
    }
    set.add(entry);
    if (typeof IntersectionObserver === "function") {
      cardBackdropObserver ||= new IntersectionObserver(entries => {
        for (const {target, isIntersecting} of entries) {
          target.classList.toggle("has-card-backdrop", isIntersecting);
        }
      }, {root: document.getElementById("appScroll")});
      cardBackdropObserver.observe(node.querySelector(".card-copy"));
    }
    return entry;
  }

  function groupVehiclesByBrand(list) {
    const mode = state.brandMode;
    const activeBrand = state.brandFilters[mode];
    const buckets = new Map();
    const otherVehicles = [];
    const otherSeen = new Set();

    for (const v of list) {
      if (activeBrand) {
        if (!buckets.has(activeBrand)) buckets.set(activeBrand, []);
        buckets.get(activeBrand).push(v);
        continue;
      }
      let placed = false;
      for (const key of brandKeys(v, mode)) {
        if (key !== unlabeledBrand && (staticBrandCounts[mode].get(key) || 0) >= 3) {
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(v);
          placed = true;
        }
      }
      if (!placed && !otherSeen.has(v.id)) {
        otherSeen.add(v.id);
        otherVehicles.push(v);
      }
    }

    const pinned = brandModes[mode].pinned;
    const sortedKeys = sortedBrandList(mode).map(b => b.key);
    const orderedKeys = [
      ...pinned.filter(k => buckets.has(k)),
      ...sortedKeys.filter(k => buckets.has(k) && !pinned.includes(k)),
      ...Array.from(buckets.keys()).filter(k => !pinned.includes(k) && !sortedKeys.includes(k))
    ];
    const groups = orderedKeys.map(key => ({
      key,
      brand: brandModes[mode].brands.get(key),
      vehicles: buckets.get(key),
      showCornerBrand: false
    }));
    if (otherVehicles.length) {
      groups.push({
        key: "__other__",
        brand: { key: "__other__", primary: "其他品牌", secondary: "INDEPENDENT" },
        vehicles: otherVehicles,
        showCornerBrand: false
      });
    }
    return groups;
  }

  function hydrateCardsGrid(grid, list, groupKey, showCornerBrand, eagerRemaining) {
    const missing = list.filter(v => !cardNodes.has(groupKey + "|" + v.id));
    if (missing.length) {
      const template = document.createElement("template");
      template.innerHTML = missing.map(v => cardMarkup(v, groupKey, showCornerBrand)).join("");
      missing.forEach((v, index) => registerCardNode(groupKey + "|" + v.id, v, template.content.children[index]));
    }
    const activeKeys = new Set(list.map(v => groupKey + "|" + v.id));
    for (const node of Array.from(grid.children)) {
      if (activeKeys.has(node.dataset.cardKey)) continue;
      const entry = cardNodes.get(node.dataset.cardKey);
      if (entry?.image && !entry.image.hasAttribute("src")) cardPhotoObserver?.unobserve(entry.image);
      node.remove();
    }
    grid.dataset.expand = state.cardExpandMode;
    let next = grid.firstElementChild;
    let remaining = eagerRemaining;
    for (const vehicle of list) {
      const card = cardNodes.get(groupKey + "|" + vehicle.id);
      const {node, image, status} = card;
      const needsObservation = !grid.isConnected || node.parentElement !== grid;
      const favorite = isFavorite(state.garage[vehicle.id]);
      if (card.favorite !== favorite) {
        updateCardStatusIcon(status, favorite);
        card.favorite = favorite;
      }
      if (state.cardExpandMode !== "none") queueCardExpansion(card);
      else if (expandedCardNodes.has(card)) cardExpansion(card, vehicle);
      if (node === next) next = next.nextElementSibling;
      else grid.insertBefore(node, next);
      const priority = remaining > 0;
      if (priority) remaining--;
      if (priority || needsObservation) queueCardPhoto(image, priority);
    }
    return remaining;
  }

  function renderCardsView(root, list) {
    cardExpansionObserver?.disconnect();
    galleryLogoObserver?.disconnect();
    pendingCardExpansions.clear();
    const eagerCount = singleCardColumn.matches ? 2 : threeCardColumns.matches ? 4 : 3;
    if (state.sortField === "default") {
      const groups = groupVehiclesByBrand(list);
      const mode = state.brandMode;
      const sections = new Map(Array.from(brandGroupsRoot.children).map(el => [el.dataset.brandGroup, el]));
      const fragment = document.createDocumentFragment();
      let remaining = eagerCount;
      const logos = galleryLogoObserverForViewport();

      for (const group of groups) {
        const sectionKey = mode + ":" + group.key;
        let section = sections.get(sectionKey);
        if (!section) {
          section = document.createElement("section");
          section.className = "brand-group";
          section.dataset.brandGroup = sectionKey;
          const head = document.createElement("header");
          head.className = "brand-gallery-head";
          if (logos && remaining === 0) head.classList.add("is-logo-pending");
          const mark = group.key === "__other__" ? "" : emblem(mode, group.key);
          const primary = escHtml(group.brand?.primary || group.key);
          const secondary = group.brand?.secondary ? `<small lang="en">${escHtml(group.brand.secondary)}</small>` : "";
          head.innerHTML = `${mark}<div class="brand-gallery-title"><strong>${primary}</strong>${secondary}</div><span class="brand-gallery-rule" aria-hidden="true"></span><span class="brand-gallery-count"></span>`;
          const grid = document.createElement("div");
          grid.className = "cards-grid";
          section.append(head, grid);
        } else {
          sections.delete(sectionKey);
        }
        section.querySelector(".brand-gallery-count").textContent = group.vehicles.length + " 辆";
        const grid = section.querySelector(".cards-grid");
        remaining = hydrateCardsGrid(grid, group.vehicles, sectionKey, group.showCornerBrand, remaining);
        fragment.appendChild(section);
      }
      for (const stale of sections.values()) {
        stale.querySelectorAll(".card-visual > img").forEach(img => {
          if (!img.hasAttribute("src")) cardPhotoObserver?.unobserve(img);
        });
      }
      brandGroupsRoot.replaceChildren(fragment);
      if (brandGroupsRoot.parentElement !== root) root.replaceChildren(brandGroupsRoot);
      if (logos) brandGroupsRoot.querySelectorAll(".is-logo-pending").forEach(head => logos.observe(head));
      return;
    }

    cardsGrid.className = "cards-grid is-flat";
    hydrateCardsGrid(cardsGrid, list, "flat", false, eagerCount);
    if (cardsGrid.parentElement !== root) root.replaceChildren(cardsGrid);
  }

  /* ==================== 筛选与排序 ==================== */
  function getFilteredVehicles(options = {}) {
    const ignoreBrandMode = typeof options === "string" ? options : (options.ignoreBrandMode || "");
    const excludeDim = typeof options === "object" && options ? (options.excludeDim || "") : "";
    const tokens = normalizeText(state.search).trim().split(/\s+/).filter(Boolean);

    const list = VEHICLES.filter(function (v) {
      if (state.favoritesOnly && !isFavorite(state.garage[v.id])) return false;
      if (!matchesText(tokens, v._searchNorm, v._searchCompact)) return false;
      if (excludeDim !== "domains" && state.domains.size > 0 && !state.domains.has(vehicleDomain(v))) return false;
      if (excludeDim !== "types" && state.types.size > 0 && !state.types.has(v.type || "未分类")) return false;
      if (state.brandMode === "game" && ignoreBrandMode !== "game" && state.brandFilters.game && v.gameBrandKey !== state.brandFilters.game) return false;
      if (state.brandMode === "real" && ignoreBrandMode !== "real" && state.brandFilters.real && !v.realBrandKeys.includes(state.brandFilters.real)) return false;
      if (excludeDim !== "trackers" && state.trackers.size > 0) {
        if (!v.tracker || !state.trackers.has(v.tracker)) return false;
      }
      return true;
    });

    if (ignoreBrandMode || excludeDim) return list;

    const field = state.sortField;
    const dir = state.sortDir === "asc" ? 1 : -1;

    list.sort(function (a, b) {
      if (field === "default") {
        return a._defaultRank - b._defaultRank;
      }
      const va = getSortValue(a, field);
      const vb = getSortValue(b, field);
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

  /* ==================== 初始化筛选控件 ==================== */
  const TRACKER_OPTIONS = [["无", "无"], ["普通", "普通"], ["高级", "高级"], ["军用", "军用"]];
  const VALID_FILTER_SETS = {
    types: new Set(),
    domains: new Set(),
    trackers: new Set(TRACKER_OPTIONS.map(([v]) => v))
  };

  function renderFilterOptions(id, options) {
    const row = document.getElementById(id);
    row.innerHTML = options.map(([value, label]) =>
      `<button type="button" class="filter-option" data-value="${escHtml(value)}" data-label="${escHtml(label)}" aria-pressed="false"><span class="filter-option-label">${escHtml(label)}</span><span class="filter-option-count" aria-hidden="true"></span></button>`
    ).join("");
  }

  function initFilterControls() {
    const domains = new Map();
    const types = new Map();
    VEHICLES.forEach(v => {
      const domain = vehicleDomain(v);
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

  function countDimensionMatches(dim, valueFn) {
    const counts = new Map();
    getFilteredVehicles({ excludeDim: dim }).forEach(v => {
      const key = valueFn(v);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }

  function syncFilterOptions(resultCount) {
    const dims = [
      ["typeOptions", state.types, countDimensionMatches("types", v => v.type || "未分类"), "type"],
      ["trackerOptions", state.trackers, countDimensionMatches("trackers", v => v.tracker || ""), "tracker"],
      ["domainTabs", state.domains, countDimensionMatches("domains", v => vehicleDomain(v)), "domain"]
    ];
    for (const [id, selectedSet, counts, groupKey] of dims) {
      document.getElementById(id).querySelectorAll("button").forEach(button => {
        const value = button.dataset.value;
        const label = button.dataset.label || button.textContent.trim();
        const count = counts.get(value) || 0;
        const pressed = selectedSet.has(value);
        button.setAttribute("aria-pressed", String(pressed));
        button.disabled = count === 0 && !pressed;
        button.setAttribute("aria-label", `${label}（${count} 辆）`);
        const countEl = button.querySelector(".filter-option-count");
        if (countEl) countEl.textContent = String(count);
      });
      const statusBtn = document.querySelector(`[data-filter-status="${groupKey}"]`);
      if (statusBtn) {
        const n = selectedSet.size;
        statusBtn.textContent = n ? `已选 ${n} 项 · 清除` : "全部";
        statusBtn.disabled = n === 0;
        statusBtn.setAttribute("aria-label", n ? `清除已选的 ${n} 项` : "全部");
      }
    }

    const badge = document.getElementById("mobileFilterCount");
    const count = resultCount ?? getFilteredVehicles().length;
    const active = hasActiveFilters() || state.favoritesOnly;
    badge.hidden = !active;
    badge.textContent = String(count);
    document.getElementById("mobileFilterTrigger").setAttribute("aria-label", active ? `筛选，${count} 辆` : "筛选");
  }

  const filterDrawerEl = document.getElementById("filterDrawer");
  const filterBackdropEl = document.getElementById("filterBackdrop");
  let filterSpring = null;
  let sortSpring = null;

  function syncFilterDrawerMode() {
    const shell = document.getElementById("filterShell");
    const body = document.getElementById("filterBody");
    const drawerBody = document.getElementById("filterDrawerBody");
    if (desktopWorkbench.matches) {
      if (openLayer === "filterDrawer") closeOverlay();
      if (body.parentElement !== shell) shell.appendChild(body);
      body.hidden = false;
      body.inert = false;
    } else {
      if (body.parentElement !== drawerBody) drawerBody.appendChild(body);
      body.hidden = false;
      body.inert = false;
    }
  }

  function bindFilterOptions() {
    const body = document.getElementById("filterBody");
    const mobileTrigger = document.getElementById("mobileFilterTrigger");
    filterSpring = createSpringDrawer({
      panel: filterDrawerEl,
      handleSelector: ".sheet-grabber, .filter-drawer-head",
      scrollEl: document.getElementById("filterDrawerBody"),
      backdrop: filterBackdropEl,
      isEnabled: () => phoneSheet.matches,
      isOpen: () => openLayer === "filterDrawer",
      onDismissRequest: velocity => closeOverlay(velocity),
      onSettled: ({ closed }) => {
        if (closed && openLayer !== "filterDrawer") filterDrawerEl.inert = true;
      }
    });
    mobileTrigger.addEventListener("click", () => {
      if (openLayer === "filterDrawer") return;
      filterBackdropEl.classList.add("open");
      mobileTrigger.setAttribute("aria-expanded", "true");
      openOverlay("filterDrawer", mobileTrigger, "btnCloseFilterDrawer");
      spatialReveal(filterDrawerEl.querySelectorAll(".filter-option"), {
        origin: "top-center",
        scale: 0.96,
        y: -3,
        maxDelay: 80
      });
    });
    document.getElementById("btnCloseFilterDrawer").addEventListener("click", () => closeOverlay());
    filterBackdropEl.addEventListener("click", () => closeOverlay());
    document.getElementById("btnFilterDrawerApply").addEventListener("click", () => closeOverlay());
    document.getElementById("btnFilterDrawerReset").addEventListener("click", () => resetFilters({ flip: openLayer !== "filterDrawer" }));
    syncFilterDrawerMode();
    desktopWorkbench.addEventListener("change", syncFilterDrawerMode);

    body.addEventListener("click", event => {
      const flipAllowed = openLayer !== "filterDrawer";
      const clearBtn = event.target.closest("[data-clear-group]");
      if (clearBtn && !clearBtn.disabled) {
        const group = clearBtn.dataset.clearGroup;
        if (group === "type") state.types.clear();
        else if (group === "tracker") state.trackers.clear();
        else if (group === "domain") state.domains.clear();
        renderMain({ flip: flipAllowed, reason: "filter" });
        return;
      }
      const button = event.target.closest(".filter-option");
      if (!button || button.disabled) return;
      const value = button.dataset.value;
      const setMap = {
        domainTabs: state.domains,
        typeOptions: state.types,
        trackerOptions: state.trackers
      };
      const targetSet = setMap[button.parentElement.id];
      if (!targetSet) return;
      if (targetSet.has(value)) targetSet.delete(value);
      else targetSet.add(value);
      renderMain({ flip: flipAllowed, reason: "filter" });
    });
  }

  function advancedFilterCount() {
    return state.domains.size + state.types.size + state.trackers.size;
  }

  function hasActiveFilters() {
    return Boolean(
      state.search.trim() || state.brandFilters[state.brandMode] || advancedFilterCount()
    );
  }

  let recentFilters = [];

  function renderActiveFilters() {
    const chips = [];
    if (state.favoritesOnly) chips.push(["favorites", "", "我的收藏"]);
    if (state.search.trim()) chips.push(["search", "", state.search.trim()]);
    const mode = state.brandMode;
    const key = state.brandFilters[mode];
    if (key) chips.push([mode, key, brandModes[mode].brands.get(key)?.primary || key]);
    for (const value of state.types) chips.push(["type", value, value]);
    for (const value of state.trackers) chips.push(["tracker", value, "追踪器：" + value]);
    for (const value of state.domains) chips.push(["domain", value, value === "无" ? "无领域" : value]);
    const keyFor = ([field, value, label]) => [field, value, label].join(":");
    const activeKeys = chips.map(keyFor);
    recentFilters = recentFilters.filter(key => activeKeys.includes(key));
    recentFilters.push(...activeKeys.filter(key => !recentFilters.includes(key)));
    document.getElementById("activeFilterChips").innerHTML = chips.map(([field, value, label], index) =>
      `<button type="button" data-filter="${field}" data-value="${escHtml(value)}" data-filter-key="${escHtml(activeKeys[index])}" aria-label="移除 ${escHtml(label)}"><span>${escHtml(label)}</span><span aria-hidden="true">×</span></button>`
    ).join("");
  }

  function captureScrollAnchor() {
    const scroller = document.getElementById("appScroll");
    if (!scroller) return null;
    const scrollerRect = scroller.getBoundingClientRect();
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
    const targetRect = target.getBoundingClientRect();
    scroller.scrollTop += (targetRect.top - scrollerRect.top) - anchor.offset;
  }

  let suppressUrlSync = false;
  function syncUrlState() {
    if (suppressUrlSync) return;
    try {
      const params = new URLSearchParams();
      if (state.search.trim()) params.set("search", state.search.trim());
      if (state.brandMode === "real" && state.brandFilters.real) params.set("brandMode", "real");
      if (state.brandFilters.game) params.set("gameBrand", state.brandFilters.game);
      if (state.brandFilters.real) params.set("realBrand", state.brandFilters.real);
      if (state.types.size) params.set("types", [...state.types].join(","));
      if (state.trackers.size) params.set("trackers", [...state.trackers].join(","));
      if (state.domains.size) params.set("domains", [...state.domains].join(","));
      if (state.sortField !== "default") {
        params.set("sortField", state.sortField);
        params.set("sortDir", state.sortDir);
      }
      if (state.favoritesOnly) params.set("favoritesOnly", "1");
      if (state.activeDrawerId && (!desktopWorkbench.matches || !desktopInspectorClosed)) {
        params.set("vehicle", state.activeDrawerId);
      }
      const query = params.toString();
      const nextUrl = location.pathname + (query ? "?" + query : "") + location.hash;
      history.replaceState(null, "", nextUrl);
    } catch {}
  }

  /* ==================== 主列表渲染 ==================== */
  function renderMain({ flip = false, reason = "", skipBrandRail = false } = {}) {
    const filtered = getFilteredVehicles();
    const filteredActive = hasActiveFilters();
    const titleTextEl = document.getElementById("resultTitleText");
    const countWrapEl = document.getElementById("resultCountWrap");
    const countUnitEl = document.getElementById("resultCountUnit");
    if (state.favoritesOnly) {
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
    document.getElementById("btnOpenFavorites").setAttribute("aria-pressed", String(state.favoritesOnly));
    const instantCount = reason === "search-input";
    rollText(document.getElementById("matchCount"), filtered.length, { instant: instantCount });
    const filterDrawerCountEl = document.getElementById("filterDrawerCount");
    if (filterDrawerCountEl) rollText(filterDrawerCountEl, filtered.length, { instant: instantCount });
    if (!skipBrandRail) renderBrandOptions();
    syncFilterOptions(filtered.length);

    renderActiveFilters();
    document.getElementById("btnResetFilters").hidden = !hasActiveFilters();

    const root = document.getElementById("contentRoot");
    const scroller = document.getElementById("appScroll");
    const focusedCompareId = root.contains(document.activeElement) ? document.activeElement.dataset.compareId : null;
    const restoreCompareFocus = () => {
      if (!focusedCompareId) return;
      const replacement = root.querySelector(`[data-compare-id="${CSS.escape(focusedCompareId)}"]`);
      (replacement || document.getElementById("btnCompareResults")).focus({preventScroll:true});
    };
    if (!filtered.length || state.view !== "cards") {
      cardPhotoObserver?.disconnect();
      cardExpansionObserver?.disconnect();
      pendingCardExpansions.clear();
    }

    if (filtered.length === 0) {
      if (state.favoritesOnly && !hasActiveFilters()) {
        root.innerHTML = '<div class="empty-state"><h3>还没有收藏车辆</h3><p>打开车辆详情，点击收藏即可加入。</p><button type="button" class="btn" id="emptyExitFavBtn">查看全部车辆</button></div>';
        document.getElementById("emptyExitFavBtn").addEventListener("click", () => {
          state.favoritesOnly = false;
          renderMain({ flip: true, reason: "favorites" });
        });
        restoreCompareFocus();
        if (desktopWorkbench.matches) renderEmptyInspector();
        syncUrlState();
        return;
      }
      const keys = recentFilters.filter(key => !key.startsWith("favorites:"));
      const recentKey = keys.findLast(key => !key.startsWith("search:")) || keys.at(-1);
      root.innerHTML = `
        <div class="empty-state">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" style="color:var(--text-muted)"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <h3>没有找到符合条件的载具</h3>
          <p>换个关键词，或清除部分筛选条件。</p>
          ${recentKey ? '<button type="button" class="btn" id="emptyUndoFilterBtn">移除最近的筛选</button>' : ''}
          <button type="button" class="btn btn-cyan" id="emptyResetBtn">重置全部筛选</button>
        </div>
      `;
      document.getElementById("emptyResetBtn").addEventListener("click", resetFiltersAndFocusResults);
      document.getElementById("emptyUndoFilterBtn")?.addEventListener("click", () => {
        Array.from(document.querySelectorAll("#activeFilterChips button"))
          .find(chip => chip.dataset.filterKey === recentKey)?.click();
      });
      restoreCompareFocus();
      if (desktopWorkbench.matches) renderEmptyInspector();
      syncUrlState();
      return;
    }

    if (state.view === "cards") {
      const shouldFlip = flip && !reducedMotion.matches;
      const prevRects = shouldFlip
        ? captureFlip(root.querySelectorAll(".lookup-card"), { keyOf: el => el.dataset.cardKey, viewportEl: scroller, maxItems: 20 })
        : null;
      renderCardsView(root, filtered);
      if (shouldFlip && prevRects?.size) {
        playFlip(root.querySelectorAll(".lookup-card"), prevRects, { keyOf: el => el.dataset.cardKey, viewportEl: scroller, maxItems: 20 });
      } else if (reason === "view-cards") {
        spatialReveal(root.querySelectorAll(".lookup-card"), { origin: "top-right", scale: 0.98, y: 6, maxDelay: 80, viewportEl: scroller });
      } else if (reason === "favorites") {
        spatialReveal(root.querySelectorAll(".lookup-card"), { origin: "top-left", scale: 1, y: 8, maxDelay: 80, viewportEl: scroller });
      }
    } else {
      renderTableView(root, filtered);
    }
    restoreCompareFocus();
    if (desktopWorkbench.matches) {
      const hasValidCurrent = Boolean(state.activeDrawerId && VEHICLE_MAP[state.activeDrawerId]);
      const targetId = hasValidCurrent ? state.activeDrawerId : filtered[0]?.id;
      if (targetId && (targetId !== state.activeDrawerId || !document.getElementById("drawerBody").children.length)) {
        openDrawer(targetId, null, { auto: true, force: true });
      } else {
        updateDockedPager(filtered, state.activeDrawerId);
        syncInspectedCard(state.activeDrawerId);
      }
    }
    syncUrlState();
  }

  function syncGarageBadge(id) {
    if (!id) return;
    const personal = personalLabel(state.garage[id]);
    const cards = cardNodesByVehicle.get(id);
    if (cards) {
      for (const card of cards) {
        card.favorite = isFavorite(state.garage[id]);
        updateCardStatusIcon(card.status, card.favorite);
      }
    }
    const row = Array.from(document.querySelectorAll('#contentRoot tr[data-id]')).find(item => item.dataset.id === id);
    const tableTarget = row?.querySelector('.table-car-main');
    if (tableTarget) updateGarageBadge(tableTarget, personal);
    searchOverlayApi?.syncBookmark(id);
  }

  function updateGarageBadge(target, text) {
    const old = target.querySelector('.garage-badge');
    if (old && !text) old.remove();
    if (old && text) old.textContent = text;
    if (!old && text) {
      const badge = document.createElement('small');
      badge.className = 'garage-badge';
      badge.textContent = text;
      target.appendChild(badge);
    }
  }

  function renderTableView(root, list) {
    const sortArrow = function (col) {
      if (state.sortField !== col) return "";
      return state.sortDir === "asc" ? " ↑" : " ↓";
    };
    const rowsHtml = list.map(function (v) {
      const g = state.garage[v.id];
      const mainName = v.nameZh || v.nameEn;
      const subName = v.nameZh ? v.nameEn : v.brand;
      const priceStr = fmtRealPrice(v);
      const trackerHtml = v.tracker
        ? `<span class="tracker-chip ${trackerClass(v.tracker)}">${escHtml(v.tracker)}</span>`
        : `<span class="cell-null">--</span>`;

      return `
        <tr data-id="${escHtml(v.id)}">
          <td class="col-name">
            <div class="table-car-main">
              <button type="button" class="table-car-link">${emblem("game",v.gameBrandKey)}<span>${vehicleNameMarkup(mainName)}</span></button>
              ${personalLabel(g) ? `<small class="garage-badge">${personalLabel(g)}</small>` : ""}
            </div>
            <div class="table-car-sub">${vehicleNameMarkup(subName)}</div>
          </td>
          <td class="col-proto">${prototypeText(v)}</td>
          <td class="col-price">${priceStr ? escHtml(priceStr) : '<span class="cell-null">--</span>'}</td>
          <td class="col-left">${escHtml(v.brand)}</td>
          <td class="col-left">${escHtml(vehicleClassification(v) || "--")}</td>
          <td class="col-left">${trackerHtml}</td>
          <td>${saleLabel(v) ? escHtml(saleLabel(v)) : '<span class="cell-null">--</span>'}</td>
          <td>${registrationLabel(v) ? escHtml(registrationLabel(v)) : '<span class="cell-null">--</span>'}</td>
          <td>${v.ratingOnRoad !== null ? v.ratingOnRoad : '<span class="cell-null">--</span>'}</td>
          <td>${v.ratingOffRoad !== null ? v.ratingOffRoad : '<span class="cell-null">--</span>'}</td>
          <td>${compareButton(v)}</td>
        </tr>
      `;
    }).join("");

    root.innerHTML = `
      <div class="table-wrap" tabindex="0" aria-label="车辆数据表，可以横向滚动">
        <table class="rank-table">
          <thead>
            <tr>
              <th class="col-name">载具</th>
              <th class="col-left">现实原型</th>
              <th aria-sort="${state.sortField === "realPriceMin" ? (state.sortDir === "asc" ? "ascending" : "descending") : "none"}"><button type="button" class="rank-sort" data-sort-col="realPriceMin">现实价${sortArrow("realPriceMin")}</button></th>
              <th class="col-left">品牌</th>
              <th class="col-left">类型 / 领域</th>
              <th class="col-left">追踪器</th>
              <th aria-sort="${state.sortField === "sellValue" ? (state.sortDir === "asc" ? "ascending" : "descending") : "none"}"><button type="button" class="rank-sort" data-sort-col="sellValue">出售价值${sortArrow("sellValue")}</button></th>
              <th aria-sort="${state.sortField === "regFee" ? (state.sortDir === "asc" ? "ascending" : "descending") : "none"}"><button type="button" class="rank-sort" data-sort-col="regFee">登记成本${sortArrow("regFee")}</button></th>
              <th aria-sort="${state.sortField === "ratingOnRoad" ? (state.sortDir === "asc" ? "ascending" : "descending") : "none"}"><button type="button" class="rank-sort" data-sort-col="ratingOnRoad">柏油路${sortArrow("ratingOnRoad")}</button></th>
              <th aria-sort="${state.sortField === "ratingOffRoad" ? (state.sortDir === "asc" ? "ascending" : "descending") : "none"}"><button type="button" class="rank-sort" data-sort-col="ratingOffRoad">越野${sortArrow("ratingOffRoad")}</button></th>
              <th>对比</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  const comparisonGroups = [
    {title:'驾驶性能', note:'0–10 分', rows:STAT_DEFS.map(({key,label}) => ({field:key, label, kind:'score'}))},
    {title:'综合评级', rows:[
      {label:'柏油路评级',field:'ratingOnRoad'}, {label:'越野评级',field:'ratingOffRoad'}
    ]},
    {title:'游戏内经济', rows:[
      {label:'出售价值',field:'sellValue',kind:'money'}, {label:'登记成本',field:'regFee',kind:'money',lower:true},
      {label:'追踪器',html:v => escHtml(v.tracker || '—')}
    ]},
    {title:'车型与原型', rows:[
      {label:'类型与领域',html:v => escHtml(vehicleClassification(v) || '—')},
      {label:'现实原型',html:v => prototypeText(v)},
      {label:'现实参考价',html:v => escHtml(fmtRealPrice(v) || '—')}
    ]}
  ];

  function formatCompareValue(value, kind) {
    if (kind === 'score') return fmtStat(value);
    if (kind === 'money') return fmtMoney(value);
    return fmtNum(value);
  }

  function scorePercent(value) {
    return Math.max(0, Math.min(100, Math.round(value * 10)));
  }

  function comparisonTextFallback(vehicle, field) {
    if (field === "regFee") return registrationLabel(vehicle);
    if (field === "sellValue") return saleLabel(vehicle);
    return null;
  }

  function comparisonMetric(vehicle, base, row) {
    const value = getSortValue(vehicle, row.field);
    if (value == null) {
      const label = comparisonTextFallback(vehicle, row.field);
      return label ? escHtml(label) : '<span class="metric-missing" aria-label="暂无数据">—</span>';
    }
    const benchmark = getSortValue(base, row.field);
    const showDelta = vehicle.id !== base.id && benchmark != null;
    let delta = '';
    if (showDelta) {
      const difference = Number((value - benchmark).toFixed(1));
      const sign = difference > 0 ? '+' : '−';
      const label = difference === 0 ? '持平' : sign + formatCompareValue(Math.abs(difference),row.kind);
      const better = row.lower ? difference < 0 : difference > 0;
      const tone = difference === 0 ? 'neutral' : better ? 'positive' : 'negative';
      delta = `<small class="metric-delta delta-${tone}"><span class="visually-hidden">相对基准车 </span>${label}</small>`;
    }
    const number = `<div class="metric-values"><strong class="metric-number">${formatCompareValue(value,row.kind)}</strong>${delta}</div>`;
    if (row.kind !== 'score') return number;
    const marker = showDelta ? `<i class="baseline-marker" style="left:${scorePercent(benchmark)}%"></i>` : '';
    return number + `<div class="compare-meter" aria-hidden="true"><span style="width:${scorePercent(value)}%"></span>${marker}</div>`;
  }

  let compareNoticeTimer;
  let choosingCompare = true;
  let compareHighlightBest = true;
  let compareDiffOnly = false;
  let lastClearedCompare = null;

  function hideCompareNotice() {
    clearTimeout(compareNoticeTimer);
    document.getElementById("compareNotice").hidden = true;
  }

  function toggleCompare(id) {
    if (!VEHICLE_MAP[id]) return;
    const index = state.compareIds.indexOf(id);
    if (index < 0 && state.compareIds.length >= 4) {
      showToast('最多可同时选择 4 辆。先移除一辆即可换车。');
      return;
    }
    if (index < 0) state.compareIds.push(id);
    else state.compareIds.splice(index, 1);
    syncComparison();
    if (!openLayer) {
      const count = state.compareIds.length;
      const notice = document.getElementById("compareNotice");
      notice.hidden = false;
      document.getElementById("toast").classList.remove("show", "has-action");
      document.getElementById("compareNoticeText").textContent = "已选 " + count + " / 4 辆 · 还可添加 " + (4 - count) + " 辆";
      clearTimeout(compareNoticeTimer);
      compareNoticeTimer = setTimeout(() => {
        if (notice.contains(document.activeElement)) document.getElementById("btnCompareResults").focus({preventScroll:true});
        hideCompareNotice();
      }, 3500);
    }
  }

  function syncComparison() {
    if (!state.compareIds.includes(state.baselineId)) state.baselineId = state.compareIds[0] || null;
    saveCompare();
    const count = state.compareIds.length;
    const badge = document.getElementById("resultCompareCount");
    const entrance = document.getElementById("btnCompareResults");
    badge.hidden = !count;
    rollText(badge, count);
    rollText(document.getElementById("personalCompareCount"), count);
    entrance.classList.toggle("has-selection", count > 0);
    entrance.setAttribute("aria-label", count ? "车辆对比，已选 " + count + " 辆" : "车辆对比");
    document.querySelectorAll('#contentRoot [data-compare-id]').forEach(btn => syncCompareButton(btn, VEHICLE_MAP[btn.dataset.compareId]));
    if (state.activeDrawerId) updateDrawerCompareBtn();
    if (openLayer === 'compareModalBackdrop') renderComparison();
  }

  function syncCompareButton(button, vehicle) {
    const on = state.compareIds.includes(vehicle.id);
    if (button.getAttribute("aria-pressed") === String(on)) return;
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", compareButtonLabel(on) + " " + vehicleDisplayName(vehicle));
    button.innerHTML = compareButtonContent(on);
  }

  function compareThumbnail(vehicle) {
    const photo = getVehiclePhoto(vehicle);
    return photo ? '<img src="' + escHtml(photo.src) + '" alt="" loading="lazy" decoding="async" draggable="false">' : '<span class="compare-no-photo" aria-hidden="true"></span>';
  }

  function renderPicker() {
    const input = document.getElementById('compareSearch');
    const terms = normalizeText(input.value).trim().split(/\s+/).filter(Boolean);
    const matches = VEHICLES.filter(v => matchesText(terms,v._searchNorm,v._searchCompact));
    const limited = matches.slice(0, 24);
    const list = document.getElementById('compareCandidates');
    list.innerHTML = limited.map(v => {
      const on = state.compareIds.includes(v.id);
      const prototype = displayPrototype(v);
      return `<button type="button" data-pick="${escHtml(v.id)}" aria-pressed="${on}" ${!on && state.compareIds.length === 4 ? 'disabled' : ''}>${compareThumbnail(v)}<span><b>${vehicleNameMarkup(v.nameZh || v.nameEn)}</b><small>${prototype ? escHtml(prototype) : vehicleNameMarkup(v.nameEn)}</small></span><i aria-hidden="true">${on ? '✓' : '+'}</i></button>`;
    }).join('');
    document.getElementById('pickerMessage').textContent = !limited.length ? '没有找到车辆，试试品牌或英文车名。' : matches.length > limited.length ? '显示前 ' + limited.length + ' 辆，可搜索车名或品牌' : '';
  }

  function setComparePickerOpen(open) {
    choosingCompare = open;
    renderComparison();
  }

  function renderComparison() {
    const count = state.compareIds.length;
    if (count < 2) choosingCompare = true;
    rollText(document.getElementById("compareCount"), count + " / 4");
    document.getElementById("btnClearCompare").hidden = count === 0;
    const edit = document.getElementById("btnToggleComparePicker");
    edit.hidden = choosingCompare;
    edit.setAttribute("aria-expanded", String(choosingCompare));
    document.getElementById("comparePicker").hidden = !choosingCompare;
    const controls = document.getElementById("compareControls");
    const bestBtn = document.getElementById("btnCompareBest");
    const diffBtn = document.getElementById("btnCompareDiff");
    if (controls) controls.hidden = choosingCompare || count < 2;
    if (bestBtn) bestBtn.setAttribute("aria-pressed", String(compareHighlightBest));
    if (diffBtn) {
      const diffDisabled = count < 2;
      diffBtn.disabled = diffDisabled;
      diffBtn.setAttribute("aria-pressed", String(!diffDisabled && compareDiffOnly));
    }
    const table = document.getElementById("comparisonTable");
    const header = document.getElementById("comparisonHeader");
    const scroller = document.getElementById("compareModalBody");
    const {scrollLeft, scrollTop} = scroller;
    const previousBars = readCompareBars(table);
    table.hidden = scroller.hidden = header.hidden = choosingCompare;
    if (choosingCompare) {
      document.getElementById("compareSelected").innerHTML = Array.from({length:4}, (_, index) => {
        const id = state.compareIds[index];
        if (!id) return '<button type="button" class="compare-empty-slot" data-add>+ 添加第 ' + (index + 1) + ' 辆</button>';
        const v = VEHICLE_MAP[id];
        const name = escHtml(vehicleDisplayName(v));
        return '<div class="picked-car">' + compareThumbnail(v) + '<div class="picked-name">' + emblem("game",v.gameBrandKey) +
          '<b>' + vehicleNameMarkup(v.nameZh || v.nameEn) + '</b></div>' + (id === state.baselineId ? '<small>基准车</small>' : "") +
          '<button type="button" data-drop="' + escHtml(id) + '" aria-label="移除 ' + name + '">×</button></div>';
      }).join("");
      const finish = document.getElementById("btnFinishCompare");
      finish.disabled = count < 2;
      finish.textContent = "完成 · 开始对比 (" + count + " / 4)";
      renderPicker();
      syncCompareViewport();
      return;
    }
    const base = VEHICLE_MAP[state.baselineId];
    const ids = state.compareIds;
    const heads = ids.map(id => {
      const v = VEHICLE_MAP[id];
      const name = escHtml(vehicleDisplayName(v));
      const isBase = id === base.id;
      return `<th scope="col" class="vehicle-heading"><button type="button" class="baseline-button" data-base-id="${escHtml(id)}" aria-pressed="${isBase}" aria-label="${name}，${isBase ? '当前基准车' : '设为基准车'}">
        <span class="baseline-label">${isBase ? '基准车' : '设为基准'}</span>
        <strong>${vehicleNameMarkup(v.nameZh || v.nameEn)}</strong></button><button type="button" class="compare-remove" data-drop="${escHtml(id)}" aria-label="移除 ${name}">×</button></th>`;
    }).join('');
    const groups = comparisonGroups.map(group => {
      let visibleRows = 0;
      const rows = group.rows.map(row => {
        const rawVals = ids.map(id => {
          const v = VEHICLE_MAP[id];
          if (row.field) {
            const num = getSortValue(v, row.field);
            return { key: num == null ? comparisonTextFallback(v, row.field) || "__null__" : formatCompareValue(num, row.kind), num: typeof num === "number" && Number.isFinite(num) ? num : null };
          }
          const html = row.html ? row.html(v) : "";
          return { key: String(html).replace(/<[^>]+>/g, "").trim() || "—", num: null };
        });
        const uniqueKeys = new Set(rawVals.map(item => item.key));
        const allSame = ids.length >= 2 && uniqueKeys.size <= 1;
        const hideRow = compareDiffOnly && ids.length >= 2 && allSame;
        if (!hideRow) visibleRows++;

        let bestVal = null;
        if (compareHighlightBest && ids.length >= 2 && row.field) {
          const validNums = rawVals.map(item => item.num).filter(n => n !== null);
          if (validNums.length >= 2 && new Set(validNums).size > 1) {
            bestVal = row.lower ? Math.min(...validNums) : Math.max(...validNums);
          }
        }

        const cells = ids.map((id, idx) => {
          const v = VEHICLE_MAP[id];
          const classes = [];
          if (id === base.id) classes.push("is-baseline");
          if (bestVal !== null && rawVals[idx].num === bestVal) classes.push("is-best");
          const clsAttr = classes.length ? ' class="' + classes.join(" ") + '"' : "";
          return `<td data-vehicle-id="${escHtml(id)}"${clsAttr}>${row.html ? row.html(v) : comparisonMetric(v,base,row)}</td>`;
        }).join('');
        const label = row.label.replace(/^(柏油路|越野|追踪器|现实)(操控性|评级|等级|参考价)$/, (_, first, last) => `<span class="axis-token">${first}</span><span class="axis-token">${last}</span>`);
        return `<tr${row.field ? ' data-field="' + row.field + '"' : ''}${hideRow ? ' class="is-same-row" hidden' : ''}><th scope="row">${label}</th>${cells}</tr>`;
      }).join('');
      const hideGroup = visibleRows === 0;
      return `<tbody${hideGroup ? ' class="is-empty-group" hidden' : ''}><tr class="compare-group"><th scope="rowgroup" colspan="${ids.length + 1}"><span>${group.title}${group.note ? '<small>' + group.note + '</small>' : ''}</span></th></tr>${rows}</tbody>`;
    }).join('');
    const columnLayout = `<colgroup><col class="compare-axis-col">${ids.map(() => '<col>').join('')}</colgroup>`;
    const addSlot = count < 4 ? '<button type="button" class="compare-add-column" data-add-column aria-label="添加第 ' + (count + 1) + ' 辆">+ 选车</button>' : "";
    header.innerHTML = `<table class="compare-table" role="presentation" style="--vehicle-columns:${ids.length}">${columnLayout}<thead><tr><th class="axis-heading">项目${addSlot}</th>${heads}</tr></thead></table>`;
    const names = ids.map(id => {
      const v = VEHICLE_MAP[id];
      return `<th scope="col">${vehicleNameMarkup(v.nameZh || v.nameEn)}</th>`;
    }).join('');
    table.innerHTML = `<table class="compare-table" style="--vehicle-columns:${ids.length}"><caption class="visually-hidden">车辆指标与相对基准车的差值，性能条刻度线表示基准分</caption>${columnLayout}<thead class="visually-hidden"><tr><th scope="col">项目</th>${names}</tr></thead>${groups}</table>`;
    scroller.scrollLeft = scrollLeft;
    scroller.scrollTop = scrollTop;
    syncCompareViewport();
    animateComparison(table,previousBars);
  }

  function syncCompareViewport() {
    const body = document.getElementById("compareModalBody");
    const header = document.getElementById("comparisonHeader");
    if (!body.hidden) {
      header.style.width = body.clientWidth + "px";
      header.scrollLeft = body.scrollLeft;
    }
    const hint = document.getElementById("compareScrollHint");
    const extent = body.scrollWidth - body.clientWidth;
    hint.hidden = body.hidden || extent < 2;
    if (!hint.hidden) {
      hint.querySelector("progress").value = body.scrollLeft / extent;
      hint.firstElementChild.setAttribute("aria-disabled", String(body.scrollLeft < 1));
      hint.lastElementChild.setAttribute("aria-disabled", String(body.scrollLeft + 1 >= extent));
    }
  }

  const detailSheet = document.getElementById("detailDrawer");
  const detailScrim = document.getElementById("drawerBackdrop");
  let detailSpring = null;

  function bindSheetGesture() {
    detailSpring = createSpringDrawer({
      panel: detailSheet,
      handleSelector: ".sheet-grabber, .drawer-header",
      scrollEl: document.getElementById("drawerBody"),
      backdrop: detailScrim,
      isEnabled: () => phoneSheet.matches,
      isOpen: () => openLayer === "detailDrawer",
      onReopen: () => {
        if (openLayer === "detailDrawer") return;
        const lastId = closingDrawerId;
        if (lastId && !state.activeDrawerId) state.activeDrawerId = lastId;
        returnFocus = document.activeElement === document.body ? null : document.activeElement;
        openLayer = "detailDrawer";
        detailSheet.inert = false;
        detailSheet.classList.add("open");
        detailSheet.setAttribute("aria-hidden", "false");
        document.getElementById("btnCloseDrawer").focus({ preventScroll: true });
        detailScrim.classList.add("open");
        const keepSearchBackdrop = Boolean(searchOverlayApi?.isOpen() && !desktopWorkbench.matches);
        ["appTopbar", "appMain", ...(keepSearchBackdrop ? ["searchOverlay"] : [])].forEach(key => { document.getElementById(key).inert = true; });
        document.body.classList.add("layer-open");
        syncUrlState();
      },
      onDismissRequest: velocity => closeOverlay(velocity),
      onSettled: ({ closed }) => {
        if (closed && openLayer !== "detailDrawer") {
          detailSheet.inert = true;
          closingDrawerId = null;
        }
      }
    });
    phoneSheet.addEventListener("change", () => detailSpring.reset());
  }

  let openLayer = null;
  let closingDrawerId = null;
  let desktopInspectorClosed = true;
  const INSPECTOR_WIDTH_KEY = "gta6_inspector_width_v1";
  let returnFocus = null;
  let drawerReturn = null;
  let drawerRequest = null;
  let nearbyDrawerPhotos = new Map();
  let inspectedCardNodes = new Set();
  let inspectedCardKey = null;

  function clampInspectorWidth(px) {
    return Math.max(360, Math.min(Math.min(560, Math.floor(window.innerWidth * 0.46)), Math.round(px)));
  }

  function applySavedInspectorWidth() {
    try {
      const saved = parseInt(localStorage.getItem(INSPECTOR_WIDTH_KEY), 10);
      if (Number.isFinite(saved) && saved >= 300) {
        document.getElementById("workspaceStage").style.setProperty("--inspector-width", clampInspectorWidth(saved) + "px");
      }
    } catch {}
  }

  function setDesktopInspectorOpen(open) {
    const docked = desktopWorkbench.matches;
    const anchor = docked ? captureScrollAnchor() : null;
    const scroller = document.getElementById("appScroll");
    const shouldFlip = docked && state.view === "cards" && !reducedMotion.matches && desktopInspectorClosed === open;
    const prevRects = shouldFlip
      ? captureFlip(document.querySelectorAll("#contentRoot .lookup-card"), { keyOf: el => el.dataset.cardKey, viewportEl: scroller, maxItems: 20 })
      : null;
    desktopInspectorClosed = !open;
    const stage = document.getElementById("workspaceStage");
    stage.classList.toggle("is-inspector-closed", desktopInspectorClosed);
    if (docked) {
      detailSheet.inert = desktopInspectorClosed;
      detailSheet.setAttribute("aria-hidden", String(desktopInspectorClosed));
      if (desktopInspectorClosed) syncInspectedCard(null);
      if (anchor) restoreScrollAnchor(anchor);
      if (shouldFlip && prevRects?.size) {
        playFlip(document.querySelectorAll("#contentRoot .lookup-card"), prevRects, { keyOf: el => el.dataset.cardKey, viewportEl: scroller, maxItems: 20 });
      }
      syncUrlState();
    }
  }

  function syncInspectedCard(id) {
    for (const node of inspectedCardNodes) {
      if (node.dataset.id !== id || !desktopWorkbench.matches || desktopInspectorClosed) {
        node.classList.remove("is-inspected");
        inspectedCardNodes.delete(node);
      }
    }
    if (!desktopWorkbench.matches || desktopInspectorClosed || !id) return;
    const preferred = inspectedCardKey ? cardNodes.get(inspectedCardKey)?.node : null;
    const candidates = preferred && preferred.dataset.id === id && preferred.isConnected
      ? [preferred]
      : Array.from(cardNodesByVehicle.get(id) || [], entry => entry.node).filter(n => n.isConnected);
    const next = candidates[0] || null;
    if (next && !inspectedCardNodes.has(next)) {
      next.classList.add("is-inspected");
      inspectedCardNodes.add(next);
    }
  }

  function updateDockedPager(list, id, step = 0) {
    vehiclePager.hidden = false;
    const index = list.findIndex(item => item.id === id);
    const countText = index < 0 ? (list.length ? "— / " + list.length : "0 / 0") : (index + 1) + " / " + list.length;
    rollText(vehiclePager.querySelector(".pager-count"), countText, { dir: step });
    const progress = index >= 0 && list.length > 0 ? (index + 1) / list.length : 0;
    vehiclePager.style.setProperty("--pager-progress", String(progress));
    vehiclePager.querySelectorAll("button[data-step]").forEach(button => {
      button.disabled = list.length < 1 || (index >= 0 && list.length < 2);
    });
    warmDrawerNeighbors(list, index);
  }

  function renderEmptyInspector() {
    state.activeDrawerId = null;
    syncInspectedCard(null);
    document.getElementById("drawerHeaderTitle").innerHTML = '<span><strong>未选中车辆</strong></span>';
    detailSheet.querySelector(".drawer-actions").hidden = true;
    rollText(vehiclePager.querySelector(".pager-count"), "0 / 0");
    vehiclePager.style.setProperty("--pager-progress", "0");
    vehiclePager.querySelectorAll("button[data-step]").forEach(btn => { btn.disabled = true; });
    document.getElementById("drawerBody").innerHTML = '<p class="empty-state">当前筛选下没有可显示的载具详情。</p>';
  }

  function syncInspectorMode() {
    const docked = desktopWorkbench.matches;
    if (docked) {
      searchOverlayApi?.onDesktopEnter();
      drawerRequest = null;
      if (openLayer === "detailDrawer") openLayer = null;
      drawerReturn = null;
      detailSpring?.reset();
      detailScrim.classList.remove("open");
      if (openLayer !== "compareModalBackdrop") {
        ['appTopbar', 'appMain', 'detailDrawer'].forEach(key => { document.getElementById(key).inert = false; });
        document.body.classList.remove("layer-open");
      } else {
        detailSheet.inert = true;
      }
      detailSheet.classList.remove("open");
      detailSheet.removeAttribute("aria-modal");
      detailSheet.setAttribute("role", "region");
      detailSheet.setAttribute("aria-label", "车辆详情");
      document.getElementById("btnCloseDrawer").hidden = false;
      vehiclePager.hidden = false;
      setDesktopInspectorOpen(!desktopInspectorClosed);
      if (!desktopInspectorClosed) {
        const list = getFilteredVehicles();
        const targetId = list.some(v => v.id === state.activeDrawerId) ? state.activeDrawerId : list[0]?.id;
        if (targetId) openDrawer(targetId, null, { auto: true, force: true });
        else renderEmptyInspector();
      }
    } else {
      document.getElementById("workspaceStage").classList.remove("is-inspector-closed");
      syncInspectedCard(null);
      detailSheet.setAttribute("role", "dialog");
      detailSheet.setAttribute("aria-modal", "true");
      detailSheet.removeAttribute("aria-label");
      document.getElementById("btnCloseDrawer").hidden = false;
      if (openLayer !== "detailDrawer") {
        state.activeDrawerId = null;
        detailSheet.classList.remove("open");
        detailSheet.setAttribute("aria-hidden", "true");
        detailSheet.inert = true;
      }
    }
  }

  let savedSearchOverlayScroll = 0;

  function openOverlay(id, trigger, closeId) {
    hideCompareNotice();
    const layer = document.getElementById(id);
    const startY = id === "detailDrawer" && phoneSheet.matches ? detailSpring?.readY() ?? 0 : 0;
    const keepSearchBackdrop = Boolean(searchOverlayApi?.isOpen() && !desktopWorkbench.matches);
    if (keepSearchBackdrop) savedSearchOverlayScroll = document.getElementById('searchScroll')?.scrollTop || 0;
    returnFocus = trigger;
    openLayer = id;
    layer.inert = false;
    layer.classList.add('open');
    layer.setAttribute('aria-hidden','false');
    document.getElementById(closeId).focus({preventScroll:true});
    const bgKeys = id === 'compareModalBackdrop' && desktopWorkbench.matches
      ? ['appTopbar', 'appMain', 'detailDrawer']
      : keepSearchBackdrop
        ? ['appTopbar', 'appMain', 'searchOverlay']
        : ['appTopbar', 'appMain'];
    bgKeys.forEach(key => {document.getElementById(key).inert = true;});
    document.body.classList.add('layer-open');
    if (id === 'detailDrawer') detailSpring?.open(startY);
    if (id === 'filterDrawer') filterSpring?.open();
    if (id === 'sortDrawer') sortSpring?.open();
  }

  function closeOverlay(flingVelocity = null) {
    drawerRequest = null;
    if (!openLayer) return;
    const layer = document.getElementById(openLayer);
    const wasDrawer = openLayer === 'detailDrawer';
    const wasFilterDrawer = openLayer === 'filterDrawer';
    const wasSortDrawer = openLayer === 'sortDrawer';
    if (!wasDrawer && !wasFilterDrawer && !wasSortDrawer && drawerReturn) {
      const {trigger, scrollTop} = drawerReturn;
      drawerReturn = null;
      layer.classList.remove('open');
      document.getElementById('drawerBackdrop').classList.add('open');
      const compareButton = document.getElementById('btnShowDrawerCompare');
      const focusId = compareButton.hidden ? 'drawerCompareBtn' : compareButton.id;
      openOverlay('detailDrawer', trigger, focusId);
      layer.inert = true;
      layer.setAttribute('aria-hidden','true');
      document.getElementById('drawerBody').scrollTop = scrollTop;
      return;
    }
    const activeSpring = wasDrawer ? detailSpring : wasFilterDrawer ? filterSpring : wasSortDrawer ? sortSpring : null;
    const startY = activeSpring && phoneSheet.matches ? activeSpring.readY() ?? 0 : 0;
    const velocity = typeof flingVelocity === "number" ? flingVelocity : (activeSpring?.velocity ?? 0);
    const drawerId = state.activeDrawerId || closingDrawerId;
    const keepClosingInteractive = wasDrawer && phoneSheet.matches && !reducedMotion.matches;
    closingDrawerId = keepClosingInteractive ? drawerId : null;
    openLayer = null;
    if (wasDrawer && !desktopWorkbench.matches) state.activeDrawerId = null;
    const keepSearchBackdrop = Boolean(searchOverlayApi?.isOpen() && !desktopWorkbench.matches);
    const bgKeys = desktopWorkbench.matches
      ? ['appTopbar', 'appMain', 'detailDrawer']
      : keepSearchBackdrop
        ? ['appTopbar', 'searchOverlay']
        : ['appTopbar', 'appMain'];
    bgKeys.forEach(key => {document.getElementById(key).inert = false;});
    if (keepSearchBackdrop) {
      const searchScrollEl = document.getElementById('searchScroll');
      if (searchScrollEl) searchScrollEl.scrollTop = savedSearchOverlayScroll;
    }
    document.body.classList.remove('layer-open');
    document.getElementById('drawerBackdrop').classList.remove('open');
    if (wasFilterDrawer) {
      filterBackdropEl.classList.remove('open');
      document.getElementById('mobileFilterTrigger')?.setAttribute('aria-expanded', 'false');
    }
    if (wasSortDrawer) {
      document.getElementById('sortBackdrop').classList.remove('open');
      document.getElementById('mobileSortTrigger').setAttribute('aria-expanded', 'false');
    }
    if (wasDrawer && state.favoritesOnly && !isFavorite(state.garage[drawerId])) renderMain();
    let trigger = returnFocus;
    if (wasDrawer && !trigger?.isConnected) {
      trigger = Array.from(document.querySelectorAll('#contentRoot [data-id]')).find(row => row.dataset.id === drawerId)
        ?.querySelector('.result-card-main, .table-car-link');
    }
    const fallbackFocusEl = document.getElementById(keepSearchBackdrop ? 'searchInput' : 'resultToolbar');
    (trigger?.isConnected ? trigger : fallbackFocusEl).focus({preventScroll:true});
    layer.classList.remove('open');
    layer.setAttribute('aria-hidden','true');
    layer.inert = !keepClosingInteractive;
    if (activeSpring) activeSpring.close(startY, velocity);
    returnFocus = null;
    if (wasDrawer) {
      nearbyDrawerPhotos.clear();
      syncGarageBadge(drawerId);
      syncUrlState();
    }
  }

  function openCompareModal(trigger) {
    drawerRequest = null;
    if (openLayer === 'compareModalBackdrop') return;
    const fromDrawer = openLayer === 'detailDrawer';
    if (fromDrawer) {
      drawerReturn = {trigger: returnFocus, scrollTop: document.getElementById('drawerBody').scrollTop};
      detailSheet.classList.remove('open');
      detailSpring?.reset();
      detailScrim.classList.remove('open');
    }
    document.getElementById("compareSearch").value = "";
    setComparePickerOpen(state.compareIds.length < 2);
    document.getElementById('compareModalBody').scrollTop = 0;
    document.getElementById('compareModalBody').scrollLeft = 0;
    openOverlay('compareModalBackdrop',trigger,'btnCloseCompareModal');
    if (fromDrawer) {
      detailSheet.inert = true;
      detailSheet.setAttribute('aria-hidden', 'true');
    }
    syncCompareViewport();
  }

  function bindCompareEvents() {
    const scroller = document.getElementById('compareModalBody');
    const header = document.getElementById('comparisonHeader');
    scroller.addEventListener("scroll", syncCompareViewport, {passive:true});
    document.getElementById("compareScrollHint").addEventListener("click", event => {
      const button = event.target.closest("[data-compare-step]");
      if (!button || button.getAttribute("aria-disabled") === "true") return;
      const column = header.querySelector(".vehicle-heading");
      scroller.scrollBy({left: Number(button.dataset.compareStep) * column.offsetWidth,
        behavior: reducedMotion.matches ? "instant" : "smooth"});
    });
    header.addEventListener('focusin', event => {
      const button = event.target.closest('.vehicle-heading');
      if (!button) return;
      scroller.scrollLeft = header.scrollLeft;
      const visible = header.getBoundingClientRect();
      const axis = header.querySelector('.axis-heading').getBoundingClientRect();
      const cell = button.getBoundingClientRect();
      if (cell.left < axis.right) scroller.scrollLeft += cell.left - axis.right;
      else if (cell.right > visible.right) scroller.scrollLeft += cell.right - visible.right;
      header.scrollLeft = scroller.scrollLeft;
    });
    if ("ResizeObserver" in window) {
      new ResizeObserver(syncCompareViewport).observe(scroller);
    }
    const pickerToggle = document.getElementById("btnToggleComparePicker");
    const search = document.getElementById("compareSearch");
    const finish = document.getElementById("btnFinishCompare");
    function openPicker(focusSearch = false) {
      setComparePickerOpen(true);
      (focusSearch ? search : document.querySelector("#compareSelected button")).focus({preventScroll:true});
      spatialReveal(document.querySelectorAll("#compareCandidates button"), {
        origin: "top-center",
        scale: 0.96,
        y: 6,
        maxDelay: 85
      });
    }
    pickerToggle.addEventListener("click", () => openPicker());
    finish.addEventListener("click", () => {
      setComparePickerOpen(false);
      pickerToggle.focus({preventScroll:true});
    });
    document.getElementById("btnCompareNotice").addEventListener("click", () => openCompareModal(document.getElementById("btnCompareResults")));
    document.getElementById('btnShowDrawerCompare').addEventListener('click', event => openCompareModal(event.currentTarget));
    document.getElementById('btnCompareResults').addEventListener('click', event => openCompareModal(event.currentTarget));
    document.getElementById('btnClearCompare').addEventListener('click', function () {
      if (!state.compareIds.length) return;
      lastClearedCompare = { ids: [...state.compareIds], baselineId: state.baselineId };
      state.compareIds = [];
      syncComparison();
      document.getElementById('compareSearch').focus({preventScroll:true});
      showToast('已清空对比车辆', {
        actionLabel: '撤销',
        duration: 5000,
        onAction: () => {
          if (!lastClearedCompare) return;
          state.compareIds = lastClearedCompare.ids.filter(id => VEHICLE_MAP[id]);
          state.baselineId = state.compareIds.includes(lastClearedCompare.baselineId)
            ? lastClearedCompare.baselineId
            : (state.compareIds[0] || null);
          lastClearedCompare = null;
          if (openLayer === "compareModalBackdrop") choosingCompare = state.compareIds.length < 2;
          syncComparison();
        }
      });
    });
    document.getElementById("btnCompareBest")?.addEventListener("click", () => {
      compareHighlightBest = !compareHighlightBest;
      renderComparison();
    });
    document.getElementById("btnCompareDiff")?.addEventListener("click", () => {
      if (state.compareIds.length < 2) return;
      compareDiffOnly = !compareDiffOnly;
      renderComparison();
    });
    document.getElementById("compareSelected").addEventListener("click", event => {
      if (event.target.closest("[data-add]")) search.focus({preventScroll:true});
      const item = event.target.closest("[data-drop]");
      if (!item) return;
      const index = state.compareIds.indexOf(item.dataset.drop);
      toggleCompare(item.dataset.drop);
      (event.currentTarget.children[index]?.querySelector("button") || event.currentTarget.children[index] || search).focus({preventScroll:true});
    });
    header.addEventListener("click", event => {
      if (event.target.closest("[data-add-column]")) {
        openPicker(true);
        return;
      }
      const drop = event.target.closest("[data-drop]");
      if (drop) {
        const index = state.compareIds.indexOf(drop.dataset.drop);
        toggleCompare(drop.dataset.drop);
        const buttons = header.querySelectorAll("[data-drop]");
        (choosingCompare ? search : buttons[Math.min(index, buttons.length - 1)]).focus({preventScroll:true});
        return;
      }
      const button = event.target.closest("[data-base-id]");
      if (!button || button.dataset.baseId === state.baselineId) return;
      state.baselineId = button.dataset.baseId;
      syncComparison();
      header.querySelector('[data-base-id][aria-pressed="true"]').focus({preventScroll:true});
    });
    search.addEventListener("input", renderPicker);
    document.getElementById("compareCandidates").addEventListener("click", event => {
      const item = event.target.closest("[data-pick]");
      if (!item || item.disabled) return;
      const list = event.currentTarget.parentElement;
      const scroll = list.scrollTop;
      toggleCompare(item.dataset.pick);
      event.currentTarget.querySelector('[data-pick="' + CSS.escape(item.dataset.pick) + '"]')?.focus({preventScroll:true});
      list.scrollTop = scroll;
    });
    ['btnCloseCompareModal','drawerBackdrop'].forEach(id => {
      document.getElementById(id).addEventListener('click',closeOverlay);
    });
    document.getElementById('btnCloseDrawer').addEventListener('click', () => {
      if (desktopWorkbench.matches) {
        setDesktopInspectorOpen(false);
        document.getElementById('resultToolbar').focus({ preventScroll: true });
        return;
      }
      closeOverlay();
    });
    document.getElementById("compareModalBackdrop").addEventListener("click", event => {
      if (event.target === event.currentTarget) closeOverlay();
    });
  }

  function handleLayerKey(e) {
    if (!openLayer && !(drawerRequest && e.key === 'Escape')) return false;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeOverlay();
    }
    if (e.key === 'Tab' && openLayer) {
      const items = Array.from(document.getElementById(openLayer).querySelectorAll('a[href],button,input,textarea,select,summary,[tabindex="0"]'))
        .filter(node => node.tabIndex >= 0 && !node.matches(':disabled') && !node.closest('[inert]') &&
          node.getClientRects().length && getComputedStyle(node).visibility === 'visible');
      const first = items[0], last = items.at(-1);
      if (!first) return true;
      if (e.shiftKey && document.activeElement === first) {e.preventDefault();last.focus();}
      if (!e.shiftKey && document.activeElement === last) {e.preventDefault();first.focus();}
    }
    return true;
  }

  function createDrawerImage(vehicle) {
    const photo = getVehiclePhoto(vehicle);
    if (!photo) return null;
    const image = new Image(photo.width, photo.height);
    image.alt = vehicleDisplayName(vehicle) + "外观";
    image.draggable = false;
    image.src = photo.src;
    return image;
  }

  function warmDrawerNeighbors(list, index) {
    if (index < 0 || list.length < 2) return;
    const neighbors = new Set([
      list[(index - 1 + list.length) % list.length],
      list[(index + 1) % list.length]
    ]);
    nearbyDrawerPhotos = new Map(Array.from(neighbors, vehicle =>
      [vehicle.id, nearbyDrawerPhotos.get(vehicle.id) || createDrawerImage(vehicle)]
    ));
  }

  function drawerDomainLabel(domain) {
    if (!domain) return '<span>暂无</span>';
    if (domain === "无") return '<span>无专属领域</span>';
    const shop = modShopByDomain.get(domain);
    const location = shop && [shop.name, shop.county].filter(Boolean).join(" · ");
    return '<span>' + escHtml(domain) + '</span>' +
      (location ? '<small>' + escHtml(location) + '</small>' : "");
  }

  function detailSpecifications(v, ranks) {
    const metric = ({key, label}) => {
      const value = v.stats?.[key];
      const width = value == null ? 0 : Math.max(0, Math.min(100, value * 10));
      return '<div class="spec-meter"><div><span>' + label + '</span><b>' + (value == null ? "—" : Number(value).toFixed(1)) +
        '</b></div><span aria-hidden="true"><i style="width:' + width + '%"' + (width === 0 ? ' data-empty' : "") + '></i></span></div>';
    };
    const price = fmtRealPrice(v);
    const fact = (label, value, tone = "value", className = "") =>
      '<div class="spec-fact spec-fact--' + tone + (className ? " " + className : "") + '"><dt>' + label + '</dt><dd>' + escHtml(value) + '</dd></div>';
    const regFee = registrationLabel(v);
    const sellValue = saleLabel(v);
    const trackerText = !v.tracker ? "暂无" : (v.tracker === "无" ? "无追踪器" : v.tracker);
    const trackerTone = !v.tracker ? "missing" : (v.tracker === "无" ? "none" : "value");
    const domain = vehicleDomain(v);
    const domainTone = !domain ? "missing" : (domain === "无" ? "none" : "value");
    return '<section class="prototype-showcase" aria-label="现实原型"><div class="prototype-head"><span class="prototype-label">现实原型</span>' +
      '<span class="prototype-price' + (price ? "" : " is-missing") + '">' + (price ? "参考价 " + escHtml(price) : "暂无报价") +
      '</span></div><div class="prototype-models">' + prototypeRows(v) + '</div></section>' +
      '<section class="spec-performance" aria-label="车辆性能">' + STAT_DEFS.map(metric).join("") + ranks +
      '<div class="spec-rating"><strong>评级</strong><span class="spec-rating-values"><span class="spec-rating-item" aria-label="柏油评级 ' + (v.ratingOnRoad ?? "暂无") + '">' + ratingValueMarkup(v.ratingOnRoad, roadGlyph) + '</span><span class="spec-rating-item" aria-label="越野评级 ' + (v.ratingOffRoad ?? "暂无") + '">' + ratingValueMarkup(v.ratingOffRoad, terrainGlyph) + '</span></span></div></section>' +
      '<dl class="spec-facts">' +
      fact("登记成本", regFee || "暂无", v.regFeeStatus ? "none" : regFee ? "value" : "missing") +
      fact("出售价值", sellValue || "暂无", sellValue ? "value" : "missing") +
      fact("追踪器", trackerText, trackerTone, "spec-tracker") +
      '<div class="spec-fact spec-fact--' + domainTone + ' spec-domain"><dt><button type="button" class="term-help" data-term="domain" aria-label="改装领域说明" aria-expanded="false">改装领域</button></dt><dd id="drawerDomain">' +
      drawerDomainLabel(domain) + '</dd></div></dl>';
  }

  const vehiclePager = document.getElementById("vehiclePager");
  let lastDrawerSwitchAt = 0;
  vehiclePager.addEventListener("click", event => {
    const favAction = event.target.closest("#pagerFavBtn");
    if (favAction) {
      document.getElementById("favoriteToggle").click();
      return;
    }
    const cmpAction = event.target.closest("#pagerCompareBtn");
    if (cmpAction) {
      document.getElementById("drawerCompareBtn").click();
      return;
    }
    const button = event.target.closest("button[data-step]");
    if (!button || button.disabled) return;
    const list = getFilteredVehicles();
    if (!list.length) return;
    const step = Number(button.dataset.step);
    const index = list.findIndex(v => v.id === (drawerRequest?.id ?? state.activeDrawerId));
    const next = index < 0 ? list[0] : list[(index + step + list.length) % list.length];
    syncGarageBadge(state.activeDrawerId);
    openDrawer(next.id, returnFocus, { fromPager: true, step });
  });

  async function openDrawer(id, trigger = document.activeElement, { auto = false, force = false, fromPager = false, step = 0, instant = false } = {}) {
    const v = VEHICLE_MAP[id];
    if (!v) return;
    const docked = desktopWorkbench.matches;
    if (docked && desktopInspectorClosed && !auto) {
      setDesktopInspectorOpen(true);
      force = true;
    }
    const switching = docked || openLayer === "detailDrawer";
    if (!force && switching && id === state.activeDrawerId) {
      drawerRequest = null;
      return;
    }
    const now = Date.now();
    const isFastSwitch = switching && !auto && step !== 0 && (now - lastDrawerSwitchAt < 200);
    if (switching && !auto) lastDrawerSwitchAt = now;
    const request = {id};
    drawerRequest = request;
    let image = nearbyDrawerPhotos.get(id) || createDrawerImage(v);
    const photoReady = image?.decode().then(() => true, () => false);
    // On pager prev/next, keep the current photo and vehicle data together until the next photo decodes.
    if (fromPager && switching && photoReady && !await photoReady) image = null;
    if (drawerRequest !== request) return;
    drawerRequest = null;
    if (!docked && !switching && !trigger?.isConnected) return;
    const body = document.getElementById("drawerBody");
    const previousScroll = (!docked && switching) || fromPager ? body.scrollTop : 0;
    const title = document.getElementById("drawerHeaderTitle");
    const actions = detailSheet.querySelector(".drawer-actions");
    actions.hidden = false;
    updateDockedPager(getFilteredVehicles(), id, step);
    state.activeDrawerId = id;
    syncInspectedCard(id);
    syncUrlState();

    const typeSub = escHtml(v.type || "");
    const subParts = [v.nameZh ? `<span lang="en">${vehicleNameMarkup(v.nameEn)}</span>` : "", typeSub].filter(Boolean).join(" · ");
    title.getAnimations?.().forEach(a => a.cancel());
    title.innerHTML = `
      ${emblem('game',v.gameBrandKey)}<span><strong>${vehicleNameMarkup(v.nameZh || v.nameEn)}</strong>
      ${subParts ? `<small>${subParts}</small>` : ""}</span>`;
    updateDrawerCompareBtn();
    updateFavoriteButton();

    const onRank = getSubTypeRank(v, "onRoad");
    const offRank = getSubTypeRank(v, "offRoad");
    const rankHtml = (onRank || offRank) ? `
      <div class="rank-lines">
        ${onRank ? `<span>${escHtml(v.type)}柏油 第${onRank.rank}/${onRank.total}</span>` : ""}
        ${offRank ? `<span>${escHtml(v.type)}越野 第${offRank.rank}/${offRank.total}</span>` : ""}
      </div>
    ` : "";

    const g = state.garage[v.id] || { status: "", note: "" };
    const contents = detailSpecifications(v, rankHtml);
    const oldPerformance = switching ? body.querySelector(".spec-performance") : null;
    const oldBars = oldPerformance ? Array.from(oldPerformance.querySelectorAll(".spec-meter i")) : [];
    const oldWidths = oldBars.map(bar => getComputedStyle(bar).width);
    const rawNote = g.note || "";
    const hasNote = Boolean(rawNote.trim());
    const saveText = garageSavePending ? "此浏览器当前无法保存" : "✓ 已存本机";
    const noteSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h9l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19.5Z"/><path d="M14 3v5h5M8 13h8M8 17h5"/></svg>';
    const editNoteSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
    body.innerHTML = contents + `<section class="drawer-section personal-record" id="personalRecord" data-note-mode="${hasNote ? "view" : "empty"}" aria-labelledby="personalTitle">
        <div class="personal-head">
          <h3 id="personalTitle" class="personal-heading"><span class="personal-heading-title">${noteSvg}我的笔记</span>${g.status ? '<small class="kv-label">' + escHtml(garageLabel(g.status)) + '</small>' : ''}</h3>
          <button type="button" class="personal-action-btn" id="noteActionBtn" aria-expanded="${hasNote ? "true" : "false"}"${hasNote ? ' aria-label="编辑笔记"' : ""}>${hasNote ? editNoteSvg : "添加笔记 +"}</button>
        </div>
        <div class="personal-panel" id="notePanel"${hasNote ? "" : " hidden"}>
          <div class="note-pad">
            <div class="note-view" id="noteView" role="button" tabindex="0" aria-label="编辑笔记"${hasNote ? "" : " hidden"}>${escHtml(rawNote)}</div>
            <div class="note-editor" id="noteEditor" hidden>
              <label class="visually-hidden" for="drawerNoteInput">我的笔记</label>
              <textarea id="drawerNoteInput" class="note-textarea" rows="3" placeholder="记录改装、手感或常见位置">${escHtml(rawNote)}</textarea>
            </div>
            <div class="note-pad-foot">
              <span id="noteSaveState" class="note-save-state" role="status">${hasNote ? saveText : ""}</span>
            </div>
          </div>
        </div>
      </section>
    `;
    if (oldPerformance) {
      const nextPerformance = body.querySelector(".spec-performance");
      const nextMeters = nextPerformance.querySelectorAll(".spec-meter");
      const widths = [];
      oldPerformance.classList.toggle("is-fast-switch", isFastSwitch || instant || reducedMotion.matches);
      oldPerformance.querySelectorAll(".spec-meter").forEach((meter, index) => {
        meter.querySelector("b").textContent = nextMeters[index].querySelector("b").textContent;
        const nextBar = nextMeters[index].querySelector("i");
        widths.push(nextBar.style.width);
        oldBars[index].toggleAttribute("data-empty", nextBar.hasAttribute("data-empty"));
        oldBars[index].style.width = oldWidths[index];
      });
      oldPerformance.querySelectorAll(".rank-lines, .spec-rating").forEach(element => element.remove());
      oldPerformance.append(...nextPerformance.querySelectorAll(".rank-lines, .spec-rating"));
      nextPerformance.replaceWith(oldPerformance);
      oldPerformance.getBoundingClientRect();
      oldBars.forEach((bar, index) => { bar.style.width = widths[index]; });
    }
    const domain = vehicleDomain(v);
    if (domain && domain !== "无" && !modShopByDomain.size) {
      modShopRequest ||= loadData("./data/references.json").then(({modShops = []}) => {
        modShopByDomain = new Map(modShops.filter(shop => shop.domain && shop.name).map(shop => [shop.domain, shop]));
      }).catch(() => { modShopRequest = undefined; });
      const domainField = body.querySelector("#drawerDomain");
      modShopRequest.then(() => {
        if (domainField.isConnected) domainField.innerHTML = drawerDomainLabel(domain);
      });
    }
    let photoFigure = null;
    if (image) {
      const figure = document.createElement("figure");
      figure.className = "vehicle-photo";
      figure.style.aspectRatio = `${image.width} / ${image.height}`;
      const caption = [vehicleDisplayName(v), displayPrototype(v)].filter(Boolean).join(" · ");
      image.dataset.caption = caption;
      image.dataset.noDrag = "";
      image.tabIndex = 0;
      image.setAttribute("role", "button");
      image.setAttribute("aria-label", `放大查看 ${vehicleDisplayName(v)} 大图`);
      const tone = cardPhotoTones[v.nameEn]?.[0];
      if (tone) figure.style.setProperty("--photo-placeholder", tone);
      figure.append(image);
      if (switching || (image.complete && image.naturalWidth > 0)) {
        figure.classList.add("is-ready");
      } else {
        photoReady.then(ready => {
          if (!ready) { figure.remove(); return; }
          figure.classList.add("is-ready");
        });
      }
      body.prepend(figure);
      photoFigure = figure;
    }

    if (switching && !auto && !instant && !reducedMotion.matches) {
      const slideX = step !== 0 ? (step > 0 ? 1 : -1) * (isFastSwitch ? 4 : 10) : 0;
      const slideY = step === 0 ? 6 : 0;
      const slideDur = isFastSwitch ? 140 : 240;
      const slideOpts = { duration: slideDur, easing: "cubic-bezier(.16, 1, .3, 1)" };
      title.animate?.(
        [{ opacity: step ? 0.45 : 0.68, transform: `translate3d(${slideX}px, ${slideY}px, 0)` }, { opacity: 1, transform: "none" }],
        slideOpts
      );
      photoFigure?.animate?.(
        [{ opacity: step ? 0.55 : 0.72, transform: `translate3d(${slideX}px, ${slideY}px, 0)` }, { opacity: 1, transform: "none" }],
        slideOpts
      );
    }

    setupNoteSection(document.getElementById("personalRecord"), v.id, editNoteSvg);

    body.scrollTop = previousScroll;
    if (!docked) {
      document.getElementById("drawerBackdrop").classList.add("open");
      if (!switching) {
        openOverlay("detailDrawer", trigger, "btnCloseDrawer");
      }
    }
    if (!switching && !auto) revealGroup(Array.from(body.children).filter(panel => !panel.matches(".vehicle-photo")), 3);
  }

  function setupNoteSection(record, vehicleId, editIconMarkup) {
    if (!record) return;
    const head = record.querySelector(".personal-head");
    const actionBtn = record.querySelector("#noteActionBtn");
    const panel = record.querySelector("#notePanel");
    const view = record.querySelector("#noteView");
    const editor = record.querySelector("#noteEditor");
    const input = record.querySelector("#drawerNoteInput");
    const saveState = record.querySelector("#noteSaveState");

    function syncHeight() {
      input.style.height = "auto";
      input.style.height = Math.min(220, Math.max(76, input.scrollHeight)) + "px";
    }

    function enterEdit() {
      if (record.dataset.noteMode === "editing") {
        input.focus({ preventScroll: true });
        return;
      }
      const wasEmpty = record.dataset.noteMode === "empty";
      record.dataset.noteMode = "editing";
      actionBtn.textContent = "完成";
      actionBtn.setAttribute("aria-label", "完成笔记编辑");
      actionBtn.setAttribute("aria-expanded", "true");
      const showEditor = () => {
        view.hidden = true;
        editor.hidden = false;
      };
      if (wasEmpty) transitionHeight(panel, showEditor, true);
      else showEditor();
      syncHeight();
      saveState.textContent = garageSavePending
        ? "此浏览器当前无法保存"
        : (input.value.trim() ? "✓ 已存本机" : "");
      if (wasEmpty) return;
      input.focus({ preventScroll: true });
      const end = input.value.length;
      try { input.setSelectionRange(end, end); } catch {}
      requestAnimationFrame(() => {
        input.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
      });
    }

    function exitEdit() {
      if (record.dataset.noteMode !== "editing") return;
      const trimmed = input.value.trim();
      updatePersonalRecord(vehicleId, { note: trimmed ? input.value : "" });
      syncGarageBadge(vehicleId);
      if (trimmed) {
        record.dataset.noteMode = "view";
        view.textContent = input.value;
        view.hidden = false;
        editor.hidden = true;
        actionBtn.innerHTML = editIconMarkup;
        actionBtn.setAttribute("aria-label", "编辑笔记");
        actionBtn.setAttribute("aria-expanded", "true");
        saveState.textContent = garageSavePending ? "此浏览器当前无法保存" : "✓ 已存本机";
      } else {
        record.dataset.noteMode = "empty";
        input.value = "";
        view.textContent = "";
        saveState.textContent = "";
        actionBtn.textContent = "添加笔记 +";
        actionBtn.removeAttribute("aria-label");
        actionBtn.setAttribute("aria-expanded", "false");
        transitionHeight(panel, () => {
          view.hidden = true;
          editor.hidden = true;
        }, false);
      }
    }

    actionBtn.addEventListener("pointerdown", event => {
      if (record.dataset.noteMode === "editing") event.preventDefault();
    });
    actionBtn.addEventListener("click", () => {
      if (record.dataset.noteMode === "editing") exitEdit();
      else enterEdit();
    });
    head.addEventListener("click", event => {
      if (record.dataset.noteMode === "empty" && !event.target.closest("#noteActionBtn")) enterEdit();
    });
    view.addEventListener("click", enterEdit);
    view.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        enterEdit();
      }
    });
    input.addEventListener("input", () => {
      updatePersonalRecord(vehicleId, { note: input.value });
      syncHeight();
    });
    input.addEventListener("blur", () => {
      requestAnimationFrame(() => {
        if (!record.isConnected || record.dataset.noteMode !== "editing") return;
        if (record.contains(document.activeElement)) return;
        exitEdit();
      });
    });
  }

  function updateFavoriteButton() {
    const button = document.getElementById("favoriteToggle");
    const pagerBtn = document.getElementById("pagerFavBtn");
    const selected = isFavorite(state.garage[state.activeDrawerId]);
    button.setAttribute("aria-pressed", String(selected));
    button.querySelector("span").textContent = selected ? "已收藏" : "收藏";
    button.setAttribute("aria-label", selected ? "取消收藏" : "收藏");
    if (pagerBtn) {
      pagerBtn.setAttribute("aria-pressed", String(selected));
      pagerBtn.setAttribute("aria-label", selected ? "取消收藏" : "收藏");
    }
  }

  function updateDrawerCompareBtn() {
    const btn = document.getElementById("drawerCompareBtn");
    const pagerBtn = document.getElementById("pagerCompareBtn");
    const selected = state.compareIds.includes(state.activeDrawerId);
    const svg = selected ? compareSelectedGlyph : compareGlyph;
    btn.innerHTML = svg + '<span>' + (selected ? "已加入对比" : "加入对比") + '</span>';
    btn.setAttribute("aria-pressed",String(selected));
    btn.setAttribute("aria-label",selected ? "从对比移除此车" : "加入对比");
    if (pagerBtn) {
      pagerBtn.innerHTML = svg;
      pagerBtn.setAttribute("aria-pressed", String(selected));
      pagerBtn.setAttribute("aria-label", selected ? "从对比移除此车" : "加入对比");
    }
    const openBtn = document.getElementById("btnShowDrawerCompare");
    openBtn.hidden = state.compareIds.length < 2;
  }

  /* ==================== 重置与事件绑定 ==================== */
  function resetFilters({ flip = true } = {}) {
    state.search = "";
    state.domains.clear();
    state.types.clear();
    state.brandFilters = { game: "", real: "" };
    state.trackers.clear();

    document.getElementById("searchInput").value = "";
    const resetClearBtn = document.getElementById("searchClear");
    resetClearBtn.classList.remove("show");
    resetClearBtn.hidden = true;
    document.querySelectorAll(".filter-options").forEach(row => { row.scrollLeft = 0; });
    renderMain({ flip, reason: "reset" });
  }

  function resetFiltersAndFocusResults() {
    resetFilters();
    const toolbar = document.getElementById("resultToolbar");
    toolbar.focus({preventScroll:true});
    toolbar.scrollIntoView({block:"start"});
  }

  const MOBILE_SORT_LABELS = {
    realPriceMin: "参考价",
    ratingOnRoad: "柏油评级",
    ratingOffRoad: "越野评级",
    onRoad: "柏油操控",
    offRoad: "越野操控"
  };

  function updateSortButtonUI() {
    const label = document.getElementById("sortDirLabel");
    const icon = document.getElementById("sortDirIcon");
    const isDefault = state.sortField === "default";
    document.getElementById("sortDirBtn").hidden = isDefault;
    const field = document.getElementById("sortFieldSelect").selectedOptions[0];
    const arrow = state.sortDir === "asc" ? " ↑" : " ↓";
    const sortSummary = document.getElementById("sortSummary");
    sortSummary.textContent = isDefault ? "排序" : field.textContent + arrow;
    sortSummary.parentElement.setAttribute("aria-label", isDefault ? "排序" : `排序，${sortSummary.textContent}`);
    const mobileSort = document.getElementById("mobileSortTrigger");
    const mobileFieldLabel = MOBILE_SORT_LABELS[state.sortField] || field.textContent;
    mobileSort.dataset.sorted = String(!isDefault);
    mobileSort.querySelector("span").textContent = isDefault ? "排序" : mobileFieldLabel + arrow;
    mobileSort.setAttribute("aria-label", sortSummary.parentElement.getAttribute("aria-label"));
    if (state.sortDir === "asc") {
      label.textContent = "从低到高";
      icon.style.transform = "rotate(180deg)";
    } else {
      label.textContent = "从高到低";
      icon.style.transform = "rotate(0deg)";
    }
  }

  function bindSortDrawer() {
    const trigger = document.getElementById("mobileSortTrigger");
    const panel = document.getElementById("sortDrawer");
    const backdrop = document.getElementById("sortBackdrop");
    const form = document.getElementById("sortDrawerForm");
    const fields = document.getElementById("sortDrawerFields");
    const direction = document.getElementById("sortDrawerDirection");
    const select = document.getElementById("sortFieldSelect");
    const optionMarkup = option => `<label><input type="radio" name="field" value="${escHtml(option.value)}"><span>${escHtml(option.textContent)}</span></label>`;
    fields.innerHTML = Array.from(select.children, group => {
      if (group.tagName === "OPTION") return '<div class="sort-choices">' + optionMarkup(group) + '</div>';
      return `<fieldset><legend>${escHtml(group.label)}</legend><div class="sort-choices">${Array.from(group.children, optionMarkup).join("")}</div></fieldset>`;
    }).join("");
    sortSpring = createSpringDrawer({
      panel,
      handleSelector: ".sheet-grabber, .filter-drawer-head",
      scrollEl: form,
      backdrop,
      isEnabled: () => phoneSheet.matches,
      isOpen: () => openLayer === "sortDrawer",
      onDismissRequest: velocity => closeOverlay(velocity)
    });
    trigger.addEventListener("click", () => {
      form.elements.field.value = state.sortField;
      form.elements.direction.value = state.sortDir;
      direction.hidden = state.sortField === "default";
      form.scrollTop = 0;
      trigger.setAttribute("aria-expanded", "true");
      backdrop.classList.add("open");
      openOverlay("sortDrawer", trigger, "btnCloseSortDrawer");
    });
    form.addEventListener("change", event => {
      if (event.target.name !== "field") return;
      const field = event.target.value;
      direction.hidden = field === "default";
      form.elements.direction.value = field === state.sortField ? state.sortDir : field === "regFee" ? "asc" : "desc";
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      const field = form.elements.field.value;
      const dir = form.elements.direction.value;
      closeOverlay();
      if (field === state.sortField && dir === state.sortDir) return;
      state.sortField = select.value = field;
      state.sortDir = dir;
      updateSortButtonUI();
      renderMain({ flip: true, reason: "sort" });
    });
    document.getElementById("btnCloseSortDrawer").addEventListener("click", () => closeOverlay());
    backdrop.addEventListener("click", () => closeOverlay());
    desktopWorkbench.addEventListener("change", () => {
      if (desktopWorkbench.matches && openLayer === "sortDrawer") closeOverlay();
      sortSpring.reset();
    });
  }

  function bindPersonalEvents(panel) {
    const trigger = document.getElementById("personalTrigger");
    trigger.addEventListener("click", () => {
      drawerRequest = null;
      hideCompareNotice();
      trigger.focus({preventScroll:true});
      panel.showModal();
      trigger.setAttribute("aria-expanded", "true");
    });
    panel.addEventListener("close", () => {
      trigger.setAttribute("aria-expanded", String(panel.open));
    });
    let closing = false;
    async function leavePersonal(afterClose) {
      if (!panel.open || closing) return;
      closing = true;
      await closeDialogAnimated(panel);
      closing = false;
      trigger.setAttribute("aria-expanded", "false");
      afterClose?.();
    }
    document.getElementById("btnClosePersonal").addEventListener("click", () => leavePersonal());
    panel.addEventListener("cancel", event => {
      event.preventDefault();
      leavePersonal();
    });
    let pressedBackdrop = false;
    panel.addEventListener("pointerdown", event => { pressedBackdrop = event.target === panel; });
    panel.addEventListener("click", event => {
      if (pressedBackdrop && event.target === panel) leavePersonal();
      pressedBackdrop = false;
    });
    document.getElementById("btnOpenCompare").addEventListener("click", () => {
      panel.close();
      closing = false;
      trigger.setAttribute("aria-expanded", "false");
      openCompareModal(trigger);
    });
    document.getElementById("btnOpenFavorites").addEventListener("click", () => {
      panel.close();
      closing = false;
      trigger.setAttribute("aria-expanded", "false");
      state.favoritesOnly = !state.favoritesOnly;
      if (state.favoritesOnly) resetFilters({ flip: false });
      renderMain({ flip: !state.favoritesOnly, reason: "favorites" });
      const toolbar = document.getElementById("resultToolbar");
      toolbar.scrollIntoView({block:"start"});
      toolbar.focus({preventScroll:true});
    });
    window.addEventListener("storage", event => {
      if (event.storageArea !== localStorage || (event.key !== GARAGE_STORAGE_KEY && event.key !== null) || garageSavePending) return;
      state.garage = loadGarage(state.garage);
      syncFavoriteCount();
      if (state.activeDrawerId) updateFavoriteButton();
      else renderMain();
    });
  }

  function bindEvents() {
    const searchInput = document.getElementById("searchInput");
    searchInput.addEventListener("focus", () => { drawerRequest = null; });
    const personalPanel = document.getElementById("personalDrawer");
    bindPersonalEvents(personalPanel);
    const viewport = window.visualViewport;
    if (viewport) {
      // Safari can resize the visible area while keeping the layout viewport unchanged.
      const fitSearchViewport = () => {
        const active = document.activeElement;
        const tracking = Boolean(
          (active === searchInput && desktopWorkbench.matches) ||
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
          state.favoritesOnly = false;
          break;
        case "search":
          searchInput.value = "";
          searchInput.dispatchEvent(new Event("input"));
          break;
        case "game":
        case "real":
          state.brandFilters[chip.dataset.filter] = "";
          break;
        case "domain":
          state.domains.delete(chip.dataset.value);
          break;
        case "type":
          state.types.delete(chip.dataset.value);
          break;
        case "tracker":
          state.trackers.delete(chip.dataset.value);
          break;
      }
      if (chip.dataset.filter !== "search") renderMain({ flip: true, reason: "chip" });
      const next = chips.children[Math.min(index, chips.children.length - 1)] || document.getElementById("resultToolbar");
      next.focus({preventScroll:true});
    });
    const searchClear = document.getElementById("searchClear");
    const syncSearchClearUI = (hasValue) => {
      searchClear.classList.toggle("show", hasValue);
      searchClear.hidden = !hasValue;
    };
    syncSearchClearUI(searchInput.value.length > 0);

    searchOverlayApi = (() => {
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
      let recentViewedIds = loadStoredList(VIEWED_KEY, 6, id => Boolean(VEHICLE_MAP[id]));

      const viewedPool = [];
      const resultPool = [];
      let searchCardSeq = 0;
      const createSearchCardNode = () => {
        const suffix = "search-" + (++searchCardSeq);
        const card = document.createElement("article");
        card.className = "lookup-card";
        card.innerHTML = cardFaceMarkup({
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
        const favorite = isFavorite(state.garage[v.id]);
        const name = vehicleDisplayName(v);
        entry.card.dataset.id = v.id;
        const tone = cardPhotoTones[v.nameEn];
        if (tone) {
          entry.card.style.setProperty("--photo-top", tone[0]);
          entry.card.style.setProperty("--photo-bottom", tone[1]);
        } else {
          entry.card.style.removeProperty("--photo-top");
          entry.card.style.removeProperty("--photo-bottom");
        }
        entry.name.innerHTML = vehicleNameMarkup(name);
        if (v.nameZh) {
          entry.en.innerHTML = vehicleNameMarkup(v.nameEn);
          entry.en.hidden = false;
        } else {
          entry.en.textContent = "";
          entry.en.hidden = true;
        }
        entry.proto.innerHTML = prototypeRows(v, true);
        entry.button.setAttribute("aria-label", `查看 ${name} 详情`);
        const descriptions = [v.nameZh && `english-${entry.suffix}`, `prices-${entry.suffix}`, favorite && `favorite-${entry.suffix}`].filter(Boolean).join(" ");
        entry.button.setAttribute("aria-describedby", descriptions);
        entry.bookmark.toggleAttribute("hidden", !favorite);
        const photo = getVehiclePhoto(v);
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
        recentViewedIds = recentViewedIds.filter(id => Boolean(VEHICLE_MAP[id]));
        const previous = new Map(viewedPool.map(entry => [entry.card.dataset.id, entry]));
        const entries = recentViewedIds.map(id => {
          const existing = previous.get(id);
          if (existing) return existing;
          const entry = createSearchCardNode();
          bindSearchCard(entry, VEHICLE_MAP[id], true, !isSearchOpen);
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
        const tokens = normalizeText(trimmed).split(" ").filter(Boolean);
        const matches = tokens.length
          ? VEHICLES.filter(v => matchesText(tokens, v._searchNorm, v._searchCompact))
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
        if (desktopWorkbench.matches) return;
        const left = searchTrack.offsetLeft;
        geom.trackWidth = searchTrack.offsetWidth;
        geom.restLeftInset = Math.max(0, brandSlot.offsetLeft + brandSlot.offsetWidth + 10 - left);
        geom.restRightInset = Math.max(0, left + geom.trackWidth - actionsSlot.offsetLeft + 8);
        lastTopbarWidth = topbarEl.clientWidth;
      };

      const applyTransitionFrame = (rawP) => {
        if (desktopWorkbench.matches) return;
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
        if (state.search) {
          state.search = "";
          renderMain({ flip: false, reason: "clear-search" });
        }
      };

      const searchSpring = createContinuousSpring({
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
            if (appMainEl && !openLayer) appMainEl.inert = true;
          } else if (overlayVisible) {
            finishCloseOverlay();
          }
        }
      });

      const openSearch = () => {
        if (desktopWorkbench.matches || isSearchOpen) return;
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
        if (!id || !VEHICLE_MAP[id]) return;
        recentViewedIds = [id, ...recentViewedIds.filter(item => item !== id)].slice(0, 6);
        saveStoredList(VIEWED_KEY, recentViewedIds);
        renderRecentViewed();
      };

      const syncBookmark = (id) => {
        if (!id) return;
        const fav = isFavorite(state.garage[id]);
        [viewedPool, resultPool].forEach(pool => {
          pool.forEach(entry => {
            if (entry.card.dataset.id !== id) return;
            entry.bookmark.toggleAttribute("hidden", !fav);
            const vehicle = VEHICLE_MAP[id];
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
        if (state.search !== currentQ) {
          state.search = currentQ;
          renderMain({ flip: false, reason: "search-input" });
        }
      };

      let vvRaf = 0;
      const syncVisualViewport = () => {
        vvRaf = 0;
        if (desktopWorkbench.matches) {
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
        if (!desktopWorkbench.matches && topbarEl.clientWidth !== lastTopbarWidth) {
          measureTopbarGeometry();
          if (!isSearchOpen && !overlayVisible) applyTransitionFrame(0);
        }
      });
      desktopWorkbench.addEventListener("change", () => {
        scheduleVvSync();
        if (!desktopWorkbench.matches) {
          measureTopbarGeometry();
          if (!isSearchOpen && !overlayVisible) {
            applyTransitionFrame(0);
            paintOverlay(0);
          }
        }
      });

      searchInput.addEventListener("focus", () => {
        if (!desktopWorkbench.matches) openSearch();
      });
      searchInput.addEventListener("click", () => {
        if (!desktopWorkbench.matches && !isSearchOpen) openSearch();
      });
      // The overlay already blocks pointer input while the spring is opening.
      // Keep keyboard focus in search until the full background can be made inert.
      appMainEl?.addEventListener("focusin", () => {
        if (isSearchOpen && !openLayer) searchInput.focus({ preventScroll: true });
      });
      searchInput.addEventListener("compositionstart", () => {
        isComposing = true;
      });
      searchInput.addEventListener("compositionend", () => {
        isComposing = false;
        if (!desktopWorkbench.matches && isSearchOpen && pendingCompositionRender) {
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
        if (!id || !VEHICLE_MAP[id]) return;
        if (searchInput.value.trim()) commitRecentSearch(searchInput.value);
        recordViewed(id);
        if (document.activeElement === searchInput) searchInput.blur();
        openDrawer(id, trigger);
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
      if (!desktopWorkbench.matches) {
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
          if (!desktopWorkbench.matches) {
            if (!isSearchOpen) openSearch();
            if (isComposing) { pendingCompositionRender = true; return; }
            renderSearchResults(false);
            return;
          }
          state.search = q;
          renderMain({ flip: false, reason: "search-input" });
        },
        handleClear: () => {
          searchInput.value = "";
          syncSearchClearUI(false);
          if (!desktopWorkbench.matches) {
            if (!isSearchOpen) openSearch();
            renderSearchResults(true);
            searchInput.focus({ preventScroll: true });
            return;
          }
          state.search = "";
          searchInput.focus();
          renderMain({ flip: true, reason: "clear-search" });
        },
        submitEnter: () => {
          commitRecentSearch(searchInput.value);
          searchInput.blur();
        }
      };
    })();

    searchInput.addEventListener("input", function () {
      if (searchOverlayApi) {
        searchOverlayApi.handleInput(searchInput.value);
      } else {
        state.search = searchInput.value;
        syncSearchClearUI(state.search.length > 0);
        renderMain({ flip: false, reason: "search-input" });
      }
    });
    searchClear.addEventListener("click", function () {
      if (searchOverlayApi) {
        searchOverlayApi.handleClear();
      } else {
        searchInput.value = "";
        state.search = "";
        syncSearchClearUI(false);
        searchInput.focus();
        renderMain({ flip: true, reason: "clear-search" });
      }
    });

    const GLOSSARY_TERMS = {
      tracker: { title: "追踪器等级", text: "无 / 普通 / 高级 / 军用：街头盗窃或转移载具时对应的安保与破解难度。" },
      rigidity: { title: "刚度", text: "0–10 分抗变形与耐撞性能，分数越高在碰撞中越耐冲击。" },
      regFee: { title: "登记成本", text: "将该载具合法登记入个人车库/名下所需的游戏内费用（越低越省）。" },
      domain: { title: "改装领域", text: "部分载具拥有专属改装工坊（如改装车、低底盘等），无则使用通用工坊。" }
    };
    const glossaryPopover = document.getElementById("glossaryPopover");
    let glossaryAnchor = null;
    function hideGlossary() {
      if (!glossaryPopover || glossaryPopover.hidden) return;
      glossaryPopover.hidden = true;
      if (glossaryAnchor?.isConnected) glossaryAnchor.setAttribute("aria-expanded", "false");
      glossaryAnchor = null;
    }
    function showGlossary(button) {
      const info = GLOSSARY_TERMS[button.dataset.term];
      if (!info || !glossaryPopover) return;
      if (glossaryAnchor === button && !glossaryPopover.hidden) {
        hideGlossary();
        return;
      }
      if (glossaryAnchor?.isConnected) glossaryAnchor.setAttribute("aria-expanded", "false");
      glossaryAnchor = button;
      button.setAttribute("aria-expanded", "true");
      glossaryPopover.innerHTML = `<strong>${escHtml(info.title)}</strong><span>${escHtml(info.text)}</span>`;
      glossaryPopover.hidden = false;
      const rect = button.getBoundingClientRect();
      const popRect = glossaryPopover.getBoundingClientRect();
      const left = Math.max(12, Math.min(window.innerWidth - popRect.width - 12, rect.left - 8));
      const top = rect.bottom + 8 + popRect.height <= window.innerHeight - 12
        ? rect.bottom + 8
        : Math.max(12, rect.top - popRect.height - 8);
      glossaryPopover.style.left = left + "px";
      glossaryPopover.style.top = top + "px";
    }
    document.addEventListener("click", event => {
      const helpBtn = event.target.closest(".term-help");
      if (helpBtn) {
        event.preventDefault();
        event.stopPropagation();
        showGlossary(helpBtn);
        return;
      }
      if (!glossaryPopover.hidden && !glossaryPopover.contains(event.target)) {
        hideGlossary();
      }
    });
    document.getElementById("appScroll")?.addEventListener("scroll", hideGlossary, { passive: true });
    document.getElementById("drawerBody")?.addEventListener("scroll", hideGlossary, { passive: true });

    const lightboxEl = document.getElementById("photoLightbox");
    const lightboxImg = document.getElementById("lightboxImage");
    const lightboxCaption = document.getElementById("lightboxCaption");
    let lightboxReturnFocus = null;
    let lightboxPrevInert = [];
    function isLightboxOpen() {
      return Boolean(lightboxEl && lightboxEl.classList.contains("open"));
    }
    function openLightbox(sourceImg) {
      if (!lightboxEl || !sourceImg?.src) return;
      hideGlossary();
      lightboxReturnFocus = sourceImg;
      lightboxImg.src = sourceImg.currentSrc || sourceImg.src;
      lightboxImg.alt = sourceImg.alt || "";
      const caption = sourceImg.dataset.caption || sourceImg.alt || "";
      lightboxCaption.textContent = caption;
      lightboxCaption.hidden = !caption;
      lightboxPrevInert = ["appTopbar", "workspaceStage"].map(id => {
        const node = document.getElementById(id);
        const prev = node ? node.inert : false;
        if (node) node.inert = true;
        return [node, prev];
      });
      lightboxEl.inert = false;
      lightboxEl.classList.add("open");
      lightboxEl.setAttribute("aria-hidden", "false");
      document.getElementById("btnCloseLightbox").focus({ preventScroll: true });
    }
    function closeLightbox() {
      if (!isLightboxOpen()) return;
      lightboxEl.classList.remove("open");
      lightboxEl.setAttribute("aria-hidden", "true");
      lightboxEl.inert = true;
      for (const [node, prev] of lightboxPrevInert) {
        if (node) node.inert = prev;
      }
      lightboxPrevInert = [];
      if (desktopWorkbench.matches && desktopInspectorClosed) {
        detailSheet.inert = true;
      }
      const target = lightboxReturnFocus?.isConnected ? lightboxReturnFocus : document.getElementById("drawerBody");
      lightboxReturnFocus = null;
      target?.focus({ preventScroll: true });
    }
    document.getElementById("drawerBody")?.addEventListener("click", event => {
      const img = event.target.closest(".vehicle-photo.is-ready img");
      if (img) openLightbox(img);
    });
    document.getElementById("drawerBody")?.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const img = event.target.closest(".vehicle-photo.is-ready img");
      if (!img) return;
      event.preventDefault();
      openLightbox(img);
    });
    document.getElementById("btnCloseLightbox")?.addEventListener("click", closeLightbox);
    lightboxEl?.addEventListener("click", event => {
      if (event.target === lightboxEl) closeLightbox();
    });

    function isEditableTarget(target) {
      const tag = target?.tagName ? target.tagName.toLowerCase() : "";
      return Boolean(target?.isContentEditable || tag === "input" || tag === "textarea" || tag === "select");
    }

    document.addEventListener("keydown", function (e) {
      if (isLightboxOpen()) {
        if (e.key === "Escape") {
          e.preventDefault();
          closeLightbox();
        }
        return;
      }
      if (personalPanel.open || handleLayerKey(e)) return;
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
        if (glossaryPopover && !glossaryPopover.hidden) {
          e.preventDefault();
          hideGlossary();
        } else if (document.getElementById("displayOptions").open) {
          e.preventDefault();
          document.getElementById("displayOptions").open = false;
          document.querySelector("#displayOptions summary").focus();
        } else if (!desktopWorkbench.matches && searchOverlayApi?.isOpen()) {
          e.preventDefault();
          searchOverlayApi.close();
        } else if (document.activeElement === searchInput) {
          e.preventDefault();
          searchInput.blur();
        } else if (brandDirectoryOpen) {
          e.preventDefault();
          document.getElementById("brandDirectoryToggle").click();
          document.getElementById("brandDirectoryToggle").focus({preventScroll:true});
        } else if (desktopWorkbench.matches && !desktopInspectorClosed) {
          e.preventDefault();
          setDesktopInspectorOpen(false);
          document.getElementById("resultToolbar").focus({ preventScroll: true });
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !document.getElementById("quickBrands").contains(e.target)) {
        if (!desktopWorkbench.matches && openLayer !== "detailDrawer") return;
        const list = getFilteredVehicles();
        if (!list.length) return;
        e.preventDefault();
        const step = e.key === "ArrowRight" ? 1 : -1;
        const currentId = drawerRequest?.id ?? state.activeDrawerId;
        const index = list.findIndex(v => v.id === currentId);
        const next = index < 0 ? list[0] : list[(index + step + list.length) % list.length];
        openDrawer(next.id, returnFocus, { fromPager: true, step, instant: e.repeat });
        return;
      }
      const lower = e.key.toLowerCase();
      if ((lower === "f" || lower === "c") && state.activeDrawerId && (!desktopWorkbench.matches || !desktopInspectorClosed)) {
        e.preventDefault();
        if (lower === "f") document.getElementById("favoriteToggle")?.click();
        else toggleCompare(state.activeDrawerId);
      }
    });

    bindBrandEvents();
    bindSheetGesture();
    document.addEventListener('load',function (event) {
      if (event.target.matches?.('.emblem img')) event.target.parentElement.classList.add('is-loaded');
    },true);
    document.addEventListener('click',function (event) {
      const display = document.getElementById('displayOptions');
      if (!display.contains(event.target)) display.open = false;
    });

    searchInput.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (!desktopWorkbench.matches && searchOverlayApi?.isOpen()) {
        searchOverlayApi.submitEnter();
        return;
      }
      const first = getFilteredVehicles()[0];
      if (first && desktopWorkbench.matches) {
        inspectedCardKey = null;
        openDrawer(first.id, null, { force: desktopInspectorClosed });
      }
      const toolbar = document.getElementById("resultToolbar");
      toolbar.focus({ preventScroll: true });
      toolbar.scrollIntoView({block:"start",behavior:reducedMotion.matches ? "auto" : "smooth"});
    });

    bindFilterOptions();
    bindSortDrawer();

    document.getElementById("btnResetFilters").addEventListener("click", resetFiltersAndFocusResults);

    const expandSwitch = document.getElementById("expandSwitch");
    const updateExpandMarker = syncMarker(expandSwitch, () => expandSwitch.querySelector("[aria-pressed=true]"));
    const expansionButtons = {value: document.getElementById("btnToggleCardValue"), stats: document.getElementById("btnToggleCardStats")};
    for (const [mode, button] of Object.entries(expansionButtons)) {
      button.addEventListener("click", () => {
        state.cardExpandMode = state.cardExpandMode === mode ? "none" : mode;
        for (const [key, control] of Object.entries(expansionButtons)) {
          control.setAttribute("aria-pressed", String(key === state.cardExpandMode));
        }
        updateExpandMarker();
        const viewport = document.getElementById("appScroll").getBoundingClientRect();
        const top = document.getElementById("appTopbar").getBoundingClientRect().bottom;
        const grids = document.querySelectorAll("#contentRoot .cards-grid");
        const visible = new Set();
        for (const grid of grids) {
          const bounds = grid.getBoundingClientRect();
          if (bounds.bottom < top || bounds.top > viewport.bottom) continue;
          for (const node of grid.children) {
            if (visible.size === 12) break;
            const bounds = node.getBoundingClientRect();
            if (bounds.top >= viewport.bottom) break;
            if (bounds.bottom > top) visible.add(node);
          }
        }
        cardExpansionObserver?.disconnect();
        pendingCardExpansions.clear();
        for (const card of expandedCardNodes) {
          if (visible.has(card.node)) continue;
          for (const motion of card.panels.getAnimations()) motion.cancel();
          card.panels.classList.remove("is-resizing");
          card.panels.hidden = true;
          card.panels.inert = true;
          card.expandMode = "none";
          expandedCardNodes.delete(card);
        }
        for (const grid of grids) grid.dataset.expand = state.cardExpandMode;
        const transitions = reducedMotion.matches ? undefined : [];
        for (const node of visible) {
          cardExpansion(cardNodes.get(node.dataset.cardKey), VEHICLE_MAP[node.dataset.id], transitions);
        }
        if (transitions?.length) transitionHeights(transitions);
        if (state.cardExpandMode !== "none") {
          for (const grid of grids) {
            for (const node of grid.children) queueCardExpansion(cardNodes.get(node.dataset.cardKey));
          }
        }
      });
    }
    const viewSwitch = document.querySelector(".view-switch");
    const updateViewMarker = syncMarker(viewSwitch, () => viewSwitch.querySelector("[aria-pressed=true]"));
    const syncView = () => {
      for (const button of viewSwitch.querySelectorAll("button")) {
        const active = button.dataset.view === state.view;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      }
      expandSwitch.hidden = state.view !== "cards";
      document.querySelector(".tool-sep").hidden = state.view !== "cards";
      updateViewMarker();
      updateExpandMarker();
    };
    syncView();
    tableViewAllowed.addEventListener("change", () => {
      if (tableViewAllowed.matches || state.view === "cards") return;
      state.view = "cards";
      syncView();
      renderMain({ reason: "view-cards" });
    });

    document.getElementById("sortFieldSelect").addEventListener("change", function (e) {
      state.sortField = e.target.value;
      state.sortDir = (state.sortField === "regFee") ? "asc" : "desc";
      updateSortButtonUI();
      renderMain({ flip: true, reason: "sort" });
    });

    document.getElementById("sortDirBtn").addEventListener("click", function () {
      state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
      updateSortButtonUI();
      renderMain({ flip: true, reason: "sort" });
    });

    viewSwitch.addEventListener("click", function (event) {
      const btn = event.target.closest(".view-btn[data-view]");
      if (!btn || btn.dataset.view === state.view) return;
      const anchor = captureScrollAnchor();
      state.view = btn.dataset.view;
      syncView();
      renderMain({ reason: state.view === "cards" ? "view-cards" : "view-table" });
      if (anchor) restoreScrollAnchor(anchor);
    });

    document.getElementById("contentRoot").addEventListener("click", function (e) {
      const cmpBtn = e.target.closest("[data-compare-id]");
      if (cmpBtn) {
        e.stopPropagation();
        toggleCompare(cmpBtn.getAttribute("data-compare-id"));
        return;
      }
      const sortTh = e.target.closest("[data-sort-col]");
      if (sortTh) {
        const col = sortTh.getAttribute("data-sort-col");
        if (state.sortField === col) {
          state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
        } else {
          state.sortField = col;
          state.sortDir = col === "regFee" ? "asc" : "desc";
        }
        document.getElementById("sortFieldSelect").value = state.sortField;
        updateSortButtonUI();
        renderMain();
        document.querySelector(`[data-sort-col="${col}"]`)?.focus({preventScroll:true});
        return;
      }
      const trigger = e.target.closest(".result-card-main, .table-car-link");
      if (trigger && window.getSelection()?.isCollapsed !== false) {
        const cardEl = trigger.closest("[data-id]");
        inspectedCardKey = cardEl.dataset.cardKey || null;
        searchOverlayApi?.recordViewed(cardEl.dataset.id);
        openDrawer(cardEl.dataset.id, trigger);
      }
    });

    const resizeHandle = document.getElementById("drawerResizeHandle");
    if (resizeHandle) {
      let resizing = null;
      const stage = document.getElementById("workspaceStage");
      resizeHandle.addEventListener("pointerdown", event => {
        if (!desktopWorkbench.matches || event.button !== 0) return;
        event.preventDefault();
        const currentWidth = detailSheet.getBoundingClientRect().width;
        resizing = { id: event.pointerId, startX: event.clientX, startWidth: currentWidth };
        resizeHandle.classList.add("is-dragging");
        resizeHandle.setPointerCapture?.(event.pointerId);
      });
      resizeHandle.addEventListener("pointermove", event => {
        if (!resizing || resizing.id !== event.pointerId) return;
        const width = clampInspectorWidth(resizing.startWidth + (resizing.startX - event.clientX));
        stage.style.setProperty("--inspector-width", width + "px");
      });
      const stopResize = event => {
        if (!resizing || resizing.id !== event.pointerId) return;
        resizeHandle.classList.remove("is-dragging");
        if (resizeHandle.hasPointerCapture?.(event.pointerId)) {
          try { resizeHandle.releasePointerCapture(event.pointerId); } catch {}
        }
        resizing = null;
        const finalWidth = Math.round(detailSheet.getBoundingClientRect().width);
        try { localStorage.setItem(INSPECTOR_WIDTH_KEY, String(finalWidth)); } catch {}
      };
      ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => resizeHandle.addEventListener(type, stopResize));
    }

    const kbdHint = document.getElementById("searchKbdHint");
    if (kbdHint && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgentData?.platform || "")) {
      kbdHint.textContent = "⌘ K";
    }

    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      const contentRootEl = document.getElementById("contentRoot");
      let litCard = null;
      let pointerRaf = 0;
      let lastEvent = null;
      const clearLitCard = () => {
        if (!litCard) return;
        litCard.style.removeProperty("--mx");
        litCard.style.removeProperty("--my");
        litCard = null;
      };
      const applyRim = () => {
        pointerRaf = 0;
        if (!lastEvent || reducedMotion.matches || document.documentElement.dataset.skin !== "sunset") {
          clearLitCard();
          return;
        }
        const card = lastEvent.target.closest?.(".lookup-card");
        if (litCard && litCard !== card) clearLitCard();
        if (!card) return;
        litCard = card;
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${(lastEvent.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty("--my", `${(lastEvent.clientY - rect.top).toFixed(1)}px`);
      };
      contentRootEl.addEventListener("pointermove", event => {
        lastEvent = event;
        if (!pointerRaf) pointerRaf = requestAnimationFrame(applyRim);
      }, { passive: true });
      contentRootEl.addEventListener("pointerleave", () => {
        if (pointerRaf) { cancelAnimationFrame(pointerRaf); pointerRaf = 0; }
        lastEvent = null;
        clearLitCard();
      });
    }

    bindCompareEvents();

    document.getElementById("favoriteToggle").addEventListener("click", function () {
      const id = state.activeDrawerId;
      if (!id) return;
      updatePersonalRecord(id, {favorite:this.getAttribute("aria-pressed") !== "true"});
      updateFavoriteButton();
      syncFavoriteCount();
      syncGarageBadge(id);
      if (garageSavePending) showToast("此浏览器当前无法保存收藏");
    });

    document.getElementById("drawerCompareBtn").addEventListener("click", function () {
      if (state.activeDrawerId) toggleCompare(state.activeDrawerId);
    });

    document.addEventListener("pointerdown", () => {
      document.documentElement.removeAttribute("data-kb");
    }, { passive: true, capture: true });
    document.addEventListener("keydown", event => {
      if (event.key === "Tab" || event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End" || event.key === "Escape") {
        document.documentElement.setAttribute("data-kb", "");
      }
    }, { capture: true });
    desktopWorkbench.addEventListener("change", syncInspectorMode);
    if (typeof MutationObserver === "function") {
      new MutationObserver(() => {
        if (desktopWorkbench.matches) syncInspectorMode();
      }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-skin"] });
    }
    const appScrollEl = document.getElementById("appScroll");
    const stageBackdrop = document.querySelector(".vc-stage-bg");
    const topbar = document.getElementById("appTopbar");
    const vaHero = document.getElementById("vaHeroSearch");
    const vaToggleMode = document.getElementById("vaToggleMode");
    if (appScrollEl && topbar && vaHero) {
      let vaRaf = 0;
      const syncVaScrolled = () => {
        vaRaf = 0;
        const scrolled = vaHero.getBoundingClientRect().bottom <= topbar.getBoundingClientRect().bottom + 5;
        document.body.classList.toggle("va-scrolled", scrolled);
      };
      const scheduleVaScrolled = () => {
        if (!vaRaf) vaRaf = requestAnimationFrame(syncVaScrolled);
      };
      appScrollEl.addEventListener("scroll", scheduleVaScrolled, { passive: true });
      window.addEventListener("resize", scheduleVaScrolled, { passive: true });
      syncVaScrolled();
      vaHero.addEventListener("click", () => {
        const searchInput = document.getElementById("searchInput");
        if (!searchInput) return;
        searchInput.focus({ preventScroll: true });
        searchInput.click();
      });
    }
    vaToggleMode?.addEventListener("click", event => {
      const isModeC = document.body.classList.toggle("va-mode-c");
      event.currentTarget.textContent = isModeC
        ? "滚动顶栏：C 无框（点击切换 D）"
        : "滚动顶栏：D 融合（点击切换 C）";
    });
    if (appScrollEl && stageBackdrop) {
      let stageRaf = 0;
      let stageHeight = stageBackdrop.offsetHeight;
      let previousCover;
      const syncStageBackdrop = () => {
        stageRaf = 0;
        const cover = Math.min(1, Math.max(0, (appScrollEl.scrollTop - 20) / 84));
        const topbarCover = (cover * cover * (3 - 2 * cover)).toFixed(3);
        if (topbarCover !== previousCover) {
          topbar?.style.setProperty("--nav-scroll-progress", topbarCover);
          previousCover = topbarCover;
        }
        if (reducedMotion.matches || !stageHeight) {
          stageBackdrop.style.removeProperty("--stage-progress");
          return;
        }
        const progress = Math.min(1, Math.max(0, appScrollEl.scrollTop / stageHeight));
        const easedProgress = progress * progress * (3 - 2 * progress);
        stageBackdrop.style.setProperty("--stage-progress", easedProgress.toFixed(5));
      };
      const scheduleStageBackdrop = () => {
        if (!stageRaf) stageRaf = requestAnimationFrame(syncStageBackdrop);
      };
      appScrollEl.addEventListener("scroll", scheduleStageBackdrop, { passive: true });
      reducedMotion.addEventListener("change", scheduleStageBackdrop);
      if (typeof ResizeObserver === "function") {
        new ResizeObserver(() => {
          stageHeight = stageBackdrop.offsetHeight;
          scheduleStageBackdrop();
        }).observe(stageBackdrop);
      }
      scheduleStageBackdrop();
    }
  }

  function restoreStateFromUrl() {
    let urlVehicle = null;
    suppressUrlSync = true;
    try {
      const params = new URLSearchParams(location.search);
      const q = params.get("search");
      if (q) {
        state.search = q;
        document.getElementById("searchInput").value = q;
        const restoreClearBtn = document.getElementById("searchClear");
        restoreClearBtn.classList.toggle("show", q.length > 0);
        restoreClearBtn.hidden = q.length === 0;
      }
      const bm = params.get("brandMode") || (params.has("realBrand") && !params.has("gameBrand") && !params.has("brand") ? "real" : "");
      if (bm === "game" || bm === "real") state.brandMode = bm;
      const gb = params.get("gameBrand") || params.get("brand");
      if (gb && brandModes.game.brands.has(gb)) state.brandFilters.game = gb;
      const rb = params.get("realBrand");
      if (rb && brandModes.real.brands.has(rb)) state.brandFilters.real = rb;

      const splitList = key => (params.get(key) || "").split(",").map(s => s.trim()).filter(Boolean);
      const typesParam = splitList("types").concat(splitList("type"));
      typesParam.forEach(t => { if (VALID_FILTER_SETS.types.has(t)) state.types.add(t); });

      const trackersParam = splitList("trackers").concat(splitList("tracker"));
      trackersParam.forEach(t => { if (VALID_FILTER_SETS.trackers.has(t)) state.trackers.add(t); });

      const domainsParam = splitList("domains").concat(splitList("domain"));
      domainsParam.forEach(d => {
        if (d !== "ALL" && VALID_FILTER_SETS.domains.has(d)) state.domains.add(d);
      });

      const sf = params.get("sortField");
      const sortSel = document.getElementById("sortFieldSelect");
      if (sf && Array.from(sortSel.options).some(opt => opt.value === sf)) {
        state.sortField = sf;
        sortSel.value = sf;
      }
      const sd = params.get("sortDir");
      if (sd === "asc" || sd === "desc") state.sortDir = sd;
      const fav = params.get("favoritesOnly");
      if (fav === "1" || fav === "true") state.favoritesOnly = true;

      const vParam = params.get("vehicle") || params.get("activeDrawerId");
      if (vParam && VEHICLE_MAP[vParam]) {
        urlVehicle = vParam;
        state.activeDrawerId = vParam;
      }
    } catch {}
    suppressUrlSync = false;
    return urlVehicle;
  }

  applySavedInspectorWidth();
  initFilterControls();
  const savedCompare = loadCompare();
  state.compareIds = savedCompare.ids;
  state.baselineId = savedCompare.baselineId;
  const restoredVehicleId = restoreStateFromUrl();
  if (!tableViewAllowed.matches && state.view === "table") state.view = "cards";
  updateSortButtonUI();
  if (restoredVehicleId && desktopWorkbench.matches) desktopInspectorClosed = false;
  bindEvents();
  syncInspectorMode();
  renderMain();
  syncComparison();
  syncFavoriteCount();
  if (restoredVehicleId && !desktopWorkbench.matches) {
    openDrawer(restoredVehicleId, document.getElementById("resultToolbar"), { force: true });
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

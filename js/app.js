"use strict";

async function loadData(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`无法加载 ${path}（${response.status}）`);
  return response.json();
}

async function startVehicleIndex() {
  const [rawDataset, media, brands] = await Promise.all([
    loadData("./data/vehicles.json"),
    loadData("./data/vehicle-media.json"),
    loadData("./data/brands.json"),
  ]);
  const { photos: vehiclePhotoIndex, tones: cardPhotoTones } = media;
  const { art: brandArt, optical: LOGO_OPTICAL_META } = brands;
  let modShopByDomain = new Map();
  let modShopRequest;

  const {rollText, syncMarker, transitionHeight, closeDialogAnimated, readCompareBars, animateComparison, revealGroup} = window.GTA_MOTION;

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
    game: { label: "游戏品牌", brands: new Map(), pinned: ["ubermacht", "obey", "coil", "vapid", "karin", "progen", "declasse", "maibatsu"] },
    real: { label: "现实品牌", brands: new Map(), pinned: ["宝马", "奥迪", "特斯拉", "福特", "丰田", "保时捷", "奔驰", "法拉利"] }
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

  const railPositions = { game: 0, real: 0 };
  const railFocusKeys = { game: "", real: "" };
  const brandLists = new Map();
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let railSignature = "";

  const brandPaging = matchMedia("(max-width: 720px)");
  let brandDirectoryOpen = false;
  let updateBrandMarker;

  function sortedBrandList(mode) {
    if (brandLists.has(mode)) return brandLists.get(mode);
    const collator = new Intl.Collator(mode === "game" ? "en" : "zh-CN", { sensitivity: "base", numeric: true });
    const sorted = [...brandModes[mode].brands.values()].sort((a, b) => {
      if (a.key === unlabeledBrand || b.key === unlabeledBrand) return Number(a.key === unlabeledBrand) - Number(b.key === unlabeledBrand);
      const label = b => mode === "game" ? (b.secondary || b.primary) : b.primary;
      return collator.compare(label(a), label(b));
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

  const brandUsageStorageKey = "vehicleBrandUsage";
  function readBrandUsage() {
    try {
      const usage = JSON.parse(localStorage.getItem(brandUsageStorageKey));
      return {game: {...usage?.game}, real: {...usage?.real}};
    } catch {
      return {game: {}, real: {}};
    }
  }
  const brandUsage = readBrandUsage();
  const brandOrder = {game: {...brandUsage.game}, real: {...brandUsage.real}};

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
    const contextual = state.search.trim() || advancedFilterCount() || Object.entries(state.brandFilters).some(([kind, key]) => kind !== mode && key);
    const suggested = contextual
      ? [...counts.keys()].filter(key => key !== unlabeledBrand).sort((a,b) => counts.get(b)-counts.get(a))
      : [];
    const favorites = Object.keys(brandOrder[mode])
      .filter(key => key !== unlabeledBrand && group.brands.has(key))
      .sort((a,b) => brandOrder[mode][b] - brandOrder[mode][a]);
    const baseKeys = [...new Set([...suggested, ...favorites, ...group.pinned, ...sorted.map(b => b.key)])]
      .filter(key => group.brands.has(key)).slice(0, brandPaging.matches ? 16 : 8);
    const keys = (selection && group.brands.has(selection) && !baseKeys.includes(selection))
      ? [...baseKeys.slice(0, -1), selection]
      : baseKeys;
    const signature = mode + "|" + keys.join("|");
    if (signature !== railSignature) {
      rail.innerHTML = [keys.slice(0,8), keys.slice(8)].filter(page => page.length).map(page =>
        '<div class="brand-page">' + page.map(key => brandTile(mode,group.brands.get(key))).join("") + '</div>'
      ).join("");
      railSignature = signature;
      rail.scrollLeft = contextual ? 0 : railPositions[mode];
    }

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
    updateBrandMarker?.();
    rail.setAttribute("aria-label",group.label + (brandPaging.matches ? "索引，可左右滑动" : "索引"));
    toggle.textContent = !brandDirectoryOpen ? "展开" : "收起";
    toggle.setAttribute("aria-label",!brandDirectoryOpen ? "展开全部" + group.label : "收起品牌目录");
    toggle.setAttribute("aria-expanded",String(brandDirectoryOpen));

    if (brandDirectoryOpen) {
      const previousTop = all.scrollTop;
      all.innerHTML = sorted.filter(brand => !keys.includes(brand.key)).map(brand => brandTile(mode,brand)).join("");
      for (const tile of all.querySelectorAll("[data-brand-key]")) updateTile(tile,false);
      all.scrollTop = previousTop;
    }
    syncBrandThumb();
    if (focusKey && (fromDirectory || !focused.isConnected)) {
      const target = fromDirectory && brandDirectoryOpen ? all : rail;
      const tile = Array.from(target.querySelectorAll("[data-brand-key]")).find(item => item.dataset.brandKey === focusKey);
      (tile || toggle).focus({preventScroll:true});
      if (target === rail) revealRailTile(tile,false);
    }
  }

  function bindBrandEvents() {
    const directory = document.getElementById("brandDirectory");
    const rail = document.getElementById("quickBrands");
    const toggle = document.getElementById("brandDirectoryToggle");
    const all = document.getElementById("allBrands");

    const selector = document.querySelector(".brand-mode");
    updateBrandMarker = syncMarker(selector, () => selector.querySelector("[aria-pressed=true]"));
    function setDirectoryOpen(open) {
      brandDirectoryOpen = open;
      transitionHeight(directory, renderBrandOptions, open);
      if (open) revealGroup(all.children);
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
        toggle.click();
        toggle.focus({preventScroll:true});
      }
    });
    rail.addEventListener("scroll", () => {
      railPositions[state.brandMode] = rail.scrollLeft;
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
      const cols = 4;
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

    document.getElementById("brandBrowser").addEventListener("click", event => {
      const modeButton = event.target.closest("[data-brand-mode]");
      if (modeButton) {
        if (state.brandMode === modeButton.dataset.brandMode) return;
        state.brandMode = modeButton.dataset.brandMode;
        brandOrder[state.brandMode] = {...brandUsage[state.brandMode]};
        all.scrollTop = 0;
        renderBrandOptions();
        const selected = Array.from(rail.querySelectorAll("[data-brand-key]")).find(tile => tile.getAttribute("aria-pressed") === "true");
        revealRailTile(selected,false);
        return;
      }
      const chosen = event.target.closest("[data-brand-key]");
      if (!chosen) return;
      const key = chosen.dataset.brandKey;
      const mode = state.brandMode;
      const fromDirectory = all.contains(chosen);
      state.brandFilters[mode] = state.brandFilters[mode] === key ? "" : key;
      if (state.brandFilters[mode] && key !== unlabeledBrand) {
        brandUsage[mode][key] = (Number(brandUsage[mode][key]) || 0) + 1;
        try { localStorage.setItem(brandUsageStorageKey, JSON.stringify(brandUsage)); } catch {}
      }
      railFocusKeys[mode] = key;
      if (brandDirectoryOpen) setDirectoryOpen(false);
      renderMain();
      const tile = Array.from(rail.querySelectorAll("[data-brand-key]")).find(item => item.dataset.brandKey === key);
      revealRailTile(tile,false);
      if (fromDirectory) (tile || toggle).focus({preventScroll:true});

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

  const subTypePools = {};
  VEHICLES.forEach(function (v) {
    const searchBlob = [
      v.nameZh,
      v.nameEn,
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

  const state = {
    search: "",
    domain: "ALL",
    type: "",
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
    if (min === null || min === undefined) return null;
    if (max !== null && max !== undefined && max > min) {
      return trimPriceNum(min) + "–" + trimPriceNum(max) + " 万";
    }
    return trimPriceNum(min) + " 万";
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
    if (noteSaveState) noteSaveState.textContent = garageSavePending ? "此浏览器当前无法保存" : "已存本机";
    return entry;
  }

  function hasAnyStats(v) {
    if (!v.stats) return false;
    return STAT_DEFS.some(function (s) {
      return v.stats[s.key] !== null && v.stats[s.key] !== undefined;
    });
  }

  function getSortValue(v, field) {
    if (field === "default") return v.rowNum;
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
  function showToast(msg) {
    hideCompareNotice();
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("show");
    }, 2400);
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

  const compareGlyph = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v16M3 7h6m-6 5h4m-4 5h5m7-10h5m-5 5h6m-6 5h4"/></svg>';
  const checkGlyph = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>';

  function compareButtonLabel(selected) {
    return selected ? "移除对比" : "加入对比";
  }

  function compareButtonContent(selected) {
    return (selected ? checkGlyph : compareGlyph) + '<span>' + compareButtonLabel(selected) + '</span>';
  }

  function compareButton(v) {
    const selected = state.compareIds.includes(v.id);
    return `<button type="button" class="compare-car" aria-pressed="${selected}" data-compare-id="${escHtml(v.id)}" aria-label="${compareButtonLabel(selected)} ${escHtml(v.nameZh || v.nameEn)}">${compareButtonContent(selected)}</button>`;
  }

  function performance(v) {
    if (!hasAnyStats(v) && v.ratingOnRoad == null && v.ratingOffRoad == null) return '<p class="stat-unavailable">暂无性能记录</p>';
    const bars = hasAnyStats(v) ? STAT_DEFS.map(({key,label}) => {
      const val = v.stats[key];
      const width = val == null ? 0 : Math.min(100, Math.max(0, val * 10));
      return `<div class="meter-row"><span>${label}</span><span class="meter-track" aria-hidden="true"><i style="width:${width}%"></i></span><strong>${val == null ? '—' : fmtStat(val)}</strong></div>`;
    }).join('') : '';
    const rating = (name,val) => `<span><small>${name}</small><b>${val == null ? '—' : escHtml(val)}</b></span>`;
    return `<div class="meters">${bars}</div><div class="ratings">${rating('柏油路评级',v.ratingOnRoad)}${rating('越野评级',v.ratingOffRoad)}</div>`;
  }

  const cardNodes = new Map();
  const cardsGrid = document.createElement("div");
  const singleCardColumn = matchMedia("(max-width: 351px)");
  const threeCardColumns = matchMedia("(min-width: 1580px)");
  const desktopWorkbench = matchMedia("(min-width: 1100px)");
  let cardPhotoObserver;

  function getVehiclePhoto(vehicle) {
    return vehiclePhotoIndex[vehicle.nameEn];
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
  const cardNoteGlyph = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h9l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19.5Z"/><path d="M14 3v5h5M8 13h8M8 17h5"/></svg>';
  const cardAvoidGlyph = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5h.01"/></svg>';

  function cardStatusState(personal) {
    if (personal === "已收藏") return { cls: "is-favorite", svg: cardFavGlyph };
    if (personal === "有笔记") return { cls: "has-note", svg: cardNoteGlyph };
    if (personal === "避坑") return { cls: "is-avoid", svg: cardAvoidGlyph };
    return null;
  }

  function updateCardStatusIcon(el, personal) {
    if (!el) return;
    const info = cardStatusState(personal);
    el.className = info ? "card-status-icon " + info.cls : "card-status-icon";
    if (info) {
      el.hidden = false;
      el.title = personal;
      el.innerHTML = info.svg;
    } else {
      el.hidden = true;
      el.removeAttribute("title");
      el.innerHTML = "";
    }
  }

  function cardPhoto(v, personal = "") {
    const photo = getVehiclePhoto(v);
    const mark = emblem("game",v.gameBrandKey);
    const preservePhoto = ["Vapid Rumpo", "Cartright Biff", "Vapid Dominator GTX"].includes(v.nameEn);
    const visual = photo ? `<img width="${photo.width}" height="${photo.height}"${preservePhoto ? ' class="photo-contain"' : ""} data-src="${escHtml(photo.src)}" decoding="async" alt="">`
      : '<span class="card-photo-empty">暂无车图</span>';
    const info = cardStatusState(personal);
    const statusMarkup = info
      ? `<span class="card-status-icon ${info.cls}" title="${escHtml(personal)}" aria-hidden="true">${info.svg}</span>`
      : '<span class="card-status-icon" hidden aria-hidden="true"></span>';
    return `<span class="card-visual">
      <span class="card-game-strip">${mark}${statusMarkup}</span>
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

  function cardExpansion(card, vehicle, animate = false) {
    const mode = state.cardExpandMode;
    if (card.expandMode === mode) return;
    card.expandMode = mode;
    const update = () => {
      if (mode === "stats" && !card.performance) {
        card.panels.insertAdjacentHTML("beforeend", '<section class="card-performance" aria-label="车辆性能">' + performance(vehicle) + '</section>');
        card.performance = card.panels.lastElementChild;
      }
      if (mode === "value" && !card.value) {
        const values = [["登记成本", fmtMoney(vehicle.regFee)], ["出售价值", fmtMoney(vehicle.sellValue)], ["现实参考价", fmtRealPrice(vehicle)]];
        card.panels.insertAdjacentHTML("beforeend", '<dl class="card-value">' + values.map(([label, price]) =>
          '<div><dt>' + label + '</dt><dd>' + escHtml(price || "暂无") + '</dd></div>').join("") + '</dl>');
        card.value = card.panels.lastElementChild;
      }
      if (mode !== "none" || !animate) {
        if (card.performance) card.performance.hidden = mode !== "stats";
        if (card.value) card.value.hidden = mode !== "value";
      }
    };
    if (animate) transitionHeight(card.panels, update, mode !== "none");
    else {
      update();
      card.panels.hidden = mode === "none";
      card.panels.inert = mode === "none";
    }
  }

  function cardMarkup(v) {
    const name = escHtml(v.nameZh || v.nameEn);
    const englishId = 'english-' + v.rowNum;
    const pricesId = 'prices-' + v.rowNum;
    const personal = personalLabel(state.garage[v.id]);
    const facts = cardFacts(v,pricesId);
    const tone = cardPhotoTones[v.nameEn];
    const paint = tone ? ` style="--photo-top:${tone[0]};--photo-bottom:${tone[1]}"` : "";

    const isReference = getVehiclePhoto(v)?.reference;
    const descriptions = [v.nameZh && englishId, pricesId].filter(Boolean).join(" ");
    return `<article class="lookup-card" data-id="${escHtml(v.id)}"${paint}>
      <div class="car-line">
        <button type="button" class="result-card-main" aria-label="查看 ${name} 详情"${descriptions ? ' aria-describedby="' + descriptions + '"' : ''}>
          ${cardPhoto(v, personal)}
          <span class="card-copy">
            <span class="car-words">
              <strong class="result-card-name">${name}</strong>
              ${v.nameZh ? `<span class="card-en" id="${englishId}" lang="en">${escHtml(v.nameEn)}</span>` : ''}
              ${isReference ? '<small class="card-photo-reference">参考图</small>' : ''}
            </span>
            ${facts}
          </span>
        </button>
        ${compareButton(v)}
      </div>
      <div class="card-panels" hidden></div>
    </article>`;
  }

  function renderCardsView(root, list) {
    const missing = list.filter(v => !cardNodes.has(v.id));
    if (missing.length) {
      const template = document.createElement("template");
      template.innerHTML = missing.map(cardMarkup).join("");
      missing.forEach((v, index) => {
        const node = template.content.children[index];
        cardNodes.set(v.id, {
          node,
          image: node.querySelector(".card-visual > img"),
          status: node.querySelector(".card-status-icon"),
          compare: node.querySelector(".compare-car"),
          panels: node.querySelector(".card-panels"),
          performance: null,
          value: null,
          personal: personalLabel(state.garage[v.id])
        });
      });
    }

    const eagerCount = singleCardColumn.matches ? 1 : threeCardColumns.matches ? 3 : 2;
    const activeIds = new Set(list.map(v => v.id));
    for (const node of Array.from(cardsGrid.children)) {
      if (activeIds.has(node.dataset.id)) continue;
      const {image} = cardNodes.get(node.dataset.id);
      if (image && !image.hasAttribute("src")) cardPhotoObserver?.unobserve(image);
      node.remove();
    }

    const attachGrid = cardsGrid.parentElement !== root;
    cardsGrid.className = "cards-grid";
    cardsGrid.dataset.expand = state.cardExpandMode;
    let next = cardsGrid.firstElementChild;
    for (const [index, vehicle] of list.entries()) {
      const card = cardNodes.get(vehicle.id);
      const {node, image, compare, status} = card;
      const needsObservation = attachGrid || node.parentElement !== cardsGrid;
      const personal = personalLabel(state.garage[vehicle.id]);
      if (card.personal !== personal) {
        updateCardStatusIcon(status, personal);
        card.personal = personal;
      }
      syncCompareButton(compare, vehicle);
      cardExpansion(card, vehicle);

      if (node === next) next = next.nextElementSibling;
      else cardsGrid.insertBefore(node, next);
      if (index < eagerCount || needsObservation) queueCardPhoto(image, index < eagerCount);
    }
    if (attachGrid) root.replaceChildren(cardsGrid);
  }

  /* ==================== 筛选与排序 ==================== */
  function getFilteredVehicles(ignoreBrandMode) {
    const tokens = normalizeText(state.search).trim().split(/\s+/).filter(Boolean);

    const list = VEHICLES.filter(function (v) {
      if (state.favoritesOnly && !isFavorite(state.garage[v.id])) return false;
      if (!matchesText(tokens, v._searchNorm, v._searchCompact)) return false;
      if (state.domain !== "ALL" && vehicleDomain(v) !== state.domain) return false;
      if (state.type && (v.type || "未分类") !== state.type) return false;
      if (ignoreBrandMode !== "game" && state.brandFilters.game && v.gameBrandKey !== state.brandFilters.game) return false;
      if (ignoreBrandMode !== "real" && state.brandFilters.real && !v.realBrandKeys.includes(state.brandFilters.real)) return false;
      if (state.trackers.size > 0) {
        if (!v.tracker || !state.trackers.has(v.tracker)) return false;
      }
      return true;
    });

    if (ignoreBrandMode) return list;

    const field = state.sortField;
    const dir = state.sortDir === "asc" ? 1 : -1;

    list.sort(function (a, b) {
      if (field === "default") {
        return a.rowNum - b.rowNum;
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
  const TRACKER_OPTIONS = [["","全部"],["无","无"],["普通","普通"],["高级","高级"],["军用","军用"]];

  function renderFilterOptions(id, options, select) {
    const row = document.getElementById(id);
    row.innerHTML = options.map(([value,label]) =>
      `<button type="button" class="filter-option" data-value="${escHtml(value)}" aria-pressed="false">${escHtml(label)}</button>`
    ).join("");
    if (select) {
      select.innerHTML = options.map(([value,label]) =>
        `<option value="${escHtml(value)}">${escHtml(label)}</option>`
      ).join("");
    }
  }

  function initFilterControls() {
    const domains = new Map();
    VEHICLES.forEach(v => {
      const domain = vehicleDomain(v);
      domains.set(domain,(domains.get(domain) || 0)+1);
    });
    const sorted = [...domains].sort(([a,countA],[b,countB]) => a === "无" ? 1 : b === "无" ? -1 : countB-countA);
    renderFilterOptions("domainTabs",[["ALL","全部"],...sorted.map(([d]) => [d,d === "无" ? "无领域" : d])],document.getElementById("domainSelect"));
    renderFilterOptions("trackerOptions",TRACKER_OPTIONS);
    refreshTypeOptions();
  }

  function refreshTypeOptions() {
    const counts = new Map();
    VEHICLES.forEach(v => {
      if (state.domain !== "ALL" && vehicleDomain(v) !== state.domain) return;
      const type = v.type || "未分类";
      counts.set(type,(counts.get(type) || 0)+1);
    });
    if (state.type && !counts.has(state.type)) state.type = "";
    const sorted = [...counts].sort(([a,countA],[b,countB]) => countB-countA || a.localeCompare(b,"zh-CN"));
    const row = document.getElementById("typeOptions");
    const position = row.scrollLeft;
    renderFilterOptions("typeOptions",[["","全部"],...sorted.map(([type]) => [type,type])],document.getElementById("typeSelect"));
    row.scrollLeft = state.type ? position : 0;
  }

  function syncFilterOptions() {
    document.getElementById("domainSelect").value = state.domain;
    document.getElementById("typeSelect").value = state.type;
    const single = [["domainTabs",state.domain],["typeOptions",state.type]];
    for (const [id,value] of single) {
      document.getElementById(id).querySelectorAll("button").forEach(button => {
        button.setAttribute("aria-pressed",String(button.dataset.value === value));
      });
    }
    document.getElementById("trackerOptions").querySelectorAll("button").forEach(button => {
      const value = button.dataset.value;
      button.setAttribute("aria-pressed",String(value ? state.trackers.has(value) : !state.trackers.size));
    });
  }

  function bindFilterOptions() {
    const toggle = document.getElementById("filterToggle");
    const body = document.getElementById("filterBody");
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      transitionHeight(body, () => {}, open);
    });
    body.addEventListener("keydown", event => {
      if (event.key !== "Escape" || openLayer) return;
      event.stopPropagation();
      toggle.focus({preventScroll:true});
      toggle.click();
    });
    document.getElementById("domainSelect").addEventListener("change", event => {
      state.domain = event.target.value;
      refreshTypeOptions();
      renderMain();
    });
    document.getElementById("typeSelect").addEventListener("change", event => {
      state.type = event.target.value;
      renderMain();
    });
    document.querySelector(".filter-strip").addEventListener("click", event => {
      const button = event.target.closest(".filter-option");
      if (!button) return;
      const value = button.dataset.value;
      switch (button.parentElement.id) {
        case "domainTabs":
          state.domain = value;
          refreshTypeOptions();
          break;
        case "typeOptions":
          state.type = value;
          break;
        case "trackerOptions":
          if (!value) state.trackers.clear();
          else if (state.trackers.has(value)) state.trackers.delete(value);
          else state.trackers.add(value);
          break;
      }
      renderMain();
    });
  }

  function advancedFilterCount() {
    return Number(state.domain !== "ALL") + Number(Boolean(state.type))
      + state.trackers.size;
  }

  function hasActiveFilters() {
    return Boolean(
      state.search.trim() || state.brandFilters.game || state.brandFilters.real || advancedFilterCount()
    );
  }

  let recentFilters = [];

  function renderActiveFilters() {
    const chips = [];
    if (state.favoritesOnly) chips.push(["favorites", "", "我的收藏"]);
    if (state.search.trim()) chips.push(["search", "", state.search.trim()]);
    for (const [mode, key] of Object.entries(state.brandFilters)) {
      if (key) chips.push([mode, key, brandModes[mode].brands.get(key)?.primary || key]);
    }
    if (state.domain !== "ALL") chips.push(["domain", "", state.domain === "无" ? "无领域" : state.domain]);
    if (state.type) chips.push(["type", "", state.type]);
    for (const value of state.trackers) chips.push(["tracker", value, "追踪器：" + value]);
    const keyFor = ([field, value, label]) => [field, value, label].join(":");
    const activeKeys = chips.map(keyFor);
    recentFilters = recentFilters.filter(key => activeKeys.includes(key));
    recentFilters.push(...activeKeys.filter(key => !recentFilters.includes(key)));
    document.getElementById("activeFilterChips").innerHTML = chips.map(([field, value, label], index) =>
      `<button type="button" data-filter="${field}" data-value="${escHtml(value)}" data-filter-key="${escHtml(activeKeys[index])}" aria-label="移除 ${escHtml(label)}"><span>${escHtml(label)}</span><span aria-hidden="true">×</span></button>`
    ).join("");
  }

  /* ==================== 主列表渲染 ==================== */
  function renderMain() {
    const filtered = getFilteredVehicles();
    document.getElementById("resultTitle").textContent = state.favoritesOnly ? "我的收藏" : "全部载具";
    document.getElementById("btnOpenFavorites").setAttribute("aria-pressed", String(state.favoritesOnly));
    rollText(document.getElementById("matchCount"), filtered.length);
    renderBrandOptions();
    syncFilterOptions();

    renderActiveFilters();
    document.getElementById("btnResetFilters").hidden = !hasActiveFilters();

    const root = document.getElementById("contentRoot");
    const focusedCompareId = root.contains(document.activeElement) ? document.activeElement.dataset.compareId : null;
    const restoreCompareFocus = () => {
      if (!focusedCompareId) return;
      const replacement = root.querySelector(`[data-compare-id="${CSS.escape(focusedCompareId)}"]`);
      (replacement || document.getElementById("btnCompareResults")).focus({preventScroll:true});
    };
    if (!filtered.length || state.view !== "cards") cardPhotoObserver?.disconnect();

    if (filtered.length === 0) {
      if (state.favoritesOnly && !hasActiveFilters()) {
        root.innerHTML = '<div class="empty-state"><h3>还没有收藏车辆</h3><p>打开车辆详情，点击收藏即可加入。</p><button type="button" class="btn" id="emptyExitFavBtn">查看全部车辆</button></div>';
        document.getElementById("emptyExitFavBtn").addEventListener("click", () => {
          state.favoritesOnly = false;
          renderMain();
        });
        restoreCompareFocus();
        if (desktopWorkbench.matches) renderEmptyInspector();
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
      return;
    }

    if (state.view === "cards") {
      renderCardsView(root, filtered);
    } else {
      renderTableView(root, filtered);
    }
    restoreCompareFocus();
    if (desktopWorkbench.matches) {
      const targetId = filtered.some(item => item.id === state.activeDrawerId) ? state.activeDrawerId : filtered[0]?.id;
      if (targetId && (targetId !== state.activeDrawerId || !document.getElementById("drawerBody").children.length)) {
        openDrawer(targetId, null, { auto: true, force: true });
      } else {
        updateDockedPager(filtered, state.activeDrawerId);
        syncInspectedCard(state.activeDrawerId);
      }
    }
  }

  function syncGarageBadge(id) {
    if (!id) return;
    const personal = personalLabel(state.garage[id]);
    const card = cardNodes.get(id);
    if (card) {
      updateCardStatusIcon(card.status, personal);
      card.personal = personal;
    }
    const row = Array.from(document.querySelectorAll('#contentRoot [data-id]')).find(item => item.dataset.id === id);
    const tableTarget = row?.querySelector('.table-car-main');
    if (tableTarget) updateGarageBadge(tableTarget, personal);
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
              <button type="button" class="table-car-link">${emblem("game",v.gameBrandKey)}${escHtml(mainName)}</button>
              ${personalLabel(g) ? `<small class="garage-badge">${personalLabel(g)}</small>` : ""}
            </div>
            <div class="table-car-sub">${escHtml(subName)}</div>
          </td>
          <td class="col-proto">${prototypeText(v)}</td>
          <td class="col-price">${priceStr ? escHtml(priceStr) : '<span class="cell-null">--</span>'}</td>
          <td class="col-left">${escHtml(v.brand)}</td>
          <td class="col-left">${escHtml(vehicleClassification(v) || "--")}</td>
          <td class="col-left">${trackerHtml}</td>
          <td>${v.sellValue !== null ? fmtMoney(v.sellValue) : '<span class="cell-null">--</span>'}</td>
          <td>${v.regFee !== null ? fmtMoney(v.regFee) : '<span class="cell-null">--</span>'}</td>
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

  function comparisonMetric(vehicle, base, row) {
    const value = getSortValue(vehicle, row.field);
    if (value == null) return '<span class="metric-missing" aria-label="暂无数据">—</span>';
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
      document.getElementById("toast").classList.remove("show");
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
    button.setAttribute("aria-label", compareButtonLabel(on) + " " + (vehicle.nameZh || vehicle.nameEn));
    button.innerHTML = compareButtonContent(on);
  }

  function compareThumbnail(vehicle) {
    const photo = getVehiclePhoto(vehicle);
    return photo ? '<img src="' + escHtml(photo.src) + '" alt="" loading="lazy" decoding="async">' : '<span class="compare-no-photo" aria-hidden="true"></span>';
  }

  function renderPicker() {
    const input = document.getElementById('compareSearch');
    const terms = normalizeText(input.value).trim().split(/\s+/).filter(Boolean);
    const matches = VEHICLES.filter(v => matchesText(terms,v._searchNorm,v._searchCompact));
    const limited = matches.slice(0, 24);
    const list = document.getElementById('compareCandidates');
    list.innerHTML = limited.map(v => {
      const on = state.compareIds.includes(v.id);
      return `<button type="button" data-pick="${escHtml(v.id)}" aria-pressed="${on}" ${!on && state.compareIds.length === 4 ? 'disabled' : ''}>${compareThumbnail(v)}<span><b>${escHtml(v.nameZh || v.nameEn)}</b><small>${escHtml(displayPrototype(v) || v.nameEn)}</small></span><i aria-hidden="true">${on ? '✓' : '+'}</i></button>`;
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
        const name = escHtml(v.nameZh || v.nameEn);
        return '<div class="picked-car">' + compareThumbnail(v) + '<div class="picked-name">' + emblem("game",v.gameBrandKey) +
          '<b>' + name + '</b></div>' + (id === state.baselineId ? '<small>基准车</small>' : "") +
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
      const name = escHtml(v.nameZh || v.nameEn);
      const isBase = id === base.id;
      return `<th scope="col" class="vehicle-heading"><button type="button" class="baseline-button" data-base-id="${escHtml(id)}" aria-pressed="${isBase}" aria-label="${name}，${isBase ? '当前基准车' : '设为基准车'}">
        <span class="baseline-label">${isBase ? '基准车' : '设为基准'}</span>
        <strong>${name}</strong></button><button type="button" class="compare-remove" data-drop="${escHtml(id)}" aria-label="移除 ${name}">×</button></th>`;
    }).join('');
    const groups = comparisonGroups.map(group => {
      const rows = group.rows.map(row => {
        const cells = ids.map(id => {
          const v = VEHICLE_MAP[id];
          return `<td data-vehicle-id="${escHtml(id)}"${id === base.id ? ' class="is-baseline"' : ''}>${row.html ? row.html(v) : comparisonMetric(v,base,row)}</td>`;
        }).join('');
        const label = row.label.replace(/^(柏油路|越野|追踪器|现实)(操控性|评级|等级|参考价)$/, (_, first, last) => `<span class="axis-token">${first}</span><span class="axis-token">${last}</span>`);
        return `<tr${row.field ? ' data-field="' + row.field + '"' : ''}><th scope="row">${label}</th>${cells}</tr>`;
      }).join('');
      return `<tbody><tr class="compare-group"><th scope="rowgroup" colspan="${ids.length + 1}"><span>${group.title}${group.note ? '<small>' + group.note + '</small>' : ''}</span></th></tr>${rows}</tbody>`;
    }).join('');
    const columnLayout = `<colgroup><col class="compare-axis-col">${ids.map(() => '<col>').join('')}</colgroup>`;
    const addSlot = count < 4 ? '<button type="button" class="compare-add-column" data-add-column aria-label="添加第 ' + (count + 1) + ' 辆">+ 选车</button>' : "";
    header.innerHTML = `<table class="compare-table" role="presentation" style="--vehicle-columns:${ids.length}">${columnLayout}<thead><tr><th class="axis-heading">项目${addSlot}</th>${heads}</tr></thead></table>`;
    const names = ids.map(id => {
      const v = VEHICLE_MAP[id];
      return `<th scope="col">${escHtml(v.nameZh || v.nameEn)}</th>`;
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

  const phoneSheet = matchMedia("(max-width:720px)");
  const detailSheet = document.getElementById("detailDrawer");
  const detailScrim = document.getElementById("drawerBackdrop");
  // Scale stiffness and damping together so speed changes preserve the spring's damping ratio.
  const sheetSpringSpeed = 1.9;
  const sheetStiffness = 139.65 * sheetSpringSpeed ** 2;
  const sheetDamping = 24.8 * sheetSpringSpeed;
  let sheetFrame = 0;
  let sheetVelocity = 0;
  let sheetDrag = null;

  function sheetY() {
    const transform = getComputedStyle(detailSheet).transform;
    return transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42;
  }

  function releaseSheetStyles() {
    cancelAnimationFrame(sheetFrame);
    sheetFrame = 0;
    sheetVelocity = 0;
    detailSheet.style.removeProperty("transform");
    detailSheet.style.removeProperty("transition");
    detailScrim.style.removeProperty("opacity");
    detailScrim.style.removeProperty("transition");
  }

  function setSheetY(y, height) {
    detailSheet.style.transform = "translate3d(0," + y + "px,0)";
    const progress = Math.max(0,1-Math.max(0,y)/height);
    detailScrim.style.opacity = String(1 - (1-progress)**1.8);
  }

  function settleSheet(open, from, velocity) {
    cancelAnimationFrame(sheetFrame);
    if (!phoneSheet.matches || reducedMotion.matches) { releaseSheetStyles(); return; }
    const height = detailSheet.offsetHeight + 4;
    const target = open ? 0 : height;
    let y = Math.min(height,from);
    sheetVelocity = velocity;
    detailSheet.style.transition = "none";
    detailScrim.style.transition = "none";
    setSheetY(y,height);
    let last = window.performance.now();
    function step(now) {
      let dt = Math.min(.04,Math.max(0,(now-last)/1000));
      last = now;
      while (dt > 0) {
        const tick = Math.min(dt,1/120);
        sheetVelocity += ((target-y)*sheetStiffness-sheetVelocity*sheetDamping)*tick;
        y += sheetVelocity*tick;
        dt -= tick;
      }
      setSheetY(y,height);
      if (Math.abs(target-y)<.75 && Math.abs(sheetVelocity)<18) { releaseSheetStyles(); return; }
      sheetFrame = requestAnimationFrame(step);
    }
    sheetFrame = requestAnimationFrame(step);
  }

  function bindSheetGesture() {
    detailSheet.addEventListener("pointerdown", event => {
      if (!phoneSheet.matches || openLayer !== "detailDrawer" || !event.isPrimary || event.button !== 0) return;
      if (!event.target.closest(".sheet-grabber,.drawer-header") || event.target.closest("button,a,input")) return;
      const y = sheetY();
      cancelAnimationFrame(sheetFrame);
      detailSheet.style.transition = "none";
      detailScrim.style.transition = "none";
      setSheetY(y,detailSheet.offsetHeight+4);
      sheetDrag = {id:event.pointerId,startY:event.clientY,offset:y,lastY:event.clientY,lastTime:event.timeStamp,velocity:0};
      detailSheet.setPointerCapture(event.pointerId);
    });
    detailSheet.addEventListener("pointermove", event => {
      if (sheetDrag?.id !== event.pointerId) return;
      const elapsed = event.timeStamp-sheetDrag.lastTime;
      if (elapsed>0) {
        const velocity = (event.clientY-sheetDrag.lastY)*1000/elapsed;
        sheetDrag.velocity = .35*sheetDrag.velocity + .65*Math.max(-2500,Math.min(2500,velocity));
      }
      sheetDrag.lastY = event.clientY;
      sheetDrag.lastTime = event.timeStamp;
      const travel = sheetDrag.offset + event.clientY - sheetDrag.startY;
      if (travel >= 0) setSheetY(travel,detailSheet.offsetHeight+4);
      else setSheetY(travel * .23 / (1 + Math.abs(travel)/75),detailSheet.offsetHeight+4);
    });
    function finish(event) {
      const drag = sheetDrag;
      if (!drag || drag.id !== event.pointerId) return;
      sheetDrag = null;
      const y = sheetY();
      const velocity = event.timeStamp-drag.lastTime<100 ? drag.velocity : 0;
      if (event.type === "pointerup" && y>12 && y+velocity*.13>Math.min(155,detailSheet.offsetHeight*.29)) {
        sheetVelocity = velocity;
        closeOverlay();
      } else {
        settleSheet(true,y,velocity);
      }
    }
    ["pointerup","pointercancel","lostpointercapture"].forEach(type => detailSheet.addEventListener(type,finish));
    function resetSheet() {
      sheetDrag = null;
      releaseSheetStyles();
    }
    phoneSheet.addEventListener("change",resetSheet);
    reducedMotion.addEventListener("change",resetSheet);
  }

  let openLayer = null;
  let returnFocus = null;
  let drawerReturn = null;
  let drawerRequest = null;
  let nearbyDrawerPhotos = new Map();
  let inspectedCardNode = null;

  function syncInspectedCard(id) {
    if (inspectedCardNode && inspectedCardNode.dataset.id !== id) {
      inspectedCardNode.classList.remove("is-inspected");
      inspectedCardNode = null;
    }
    if (!desktopWorkbench.matches || !id) return;
    const next = cardNodes.get(id)?.node || null;
    if (next && next !== inspectedCardNode) {
      next.classList.add("is-inspected");
      inspectedCardNode = next;
    }
  }

  function updateDockedPager(list, id) {
    vehiclePager.hidden = false;
    const index = list.findIndex(item => item.id === id);
    rollText(vehiclePager.querySelector("span"), index < 0 ? "" : (index + 1) + " / " + list.length);
    vehiclePager.querySelectorAll("button").forEach(button => { button.disabled = index < 0 || list.length < 2; });
    warmDrawerNeighbors(list, index);
  }

  function renderEmptyInspector() {
    state.activeDrawerId = null;
    syncInspectedCard(null);
    document.getElementById("drawerHeaderTitle").innerHTML = '<span><strong>未选中车辆</strong></span>';
    detailSheet.querySelector(".drawer-actions").hidden = true;
    rollText(vehiclePager.querySelector("span"), "0 / 0");
    vehiclePager.querySelectorAll("button").forEach(btn => { btn.disabled = true; });
    document.getElementById("drawerBody").innerHTML = '<p class="empty-state">当前筛选下没有可显示的载具详情。</p>';
  }

  function syncInspectorMode() {
    const docked = desktopWorkbench.matches;
    if (docked) {
      drawerRequest = null;
      if (openLayer === "detailDrawer") openLayer = null;
      drawerReturn = null;
      sheetDrag = null;
      releaseSheetStyles();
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
      detailSheet.setAttribute("aria-hidden", "false");
      document.getElementById("btnCloseDrawer").hidden = true;
      vehiclePager.hidden = false;
      const list = getFilteredVehicles();
      const targetId = list.some(v => v.id === state.activeDrawerId) ? state.activeDrawerId : list[0]?.id;
      if (targetId) openDrawer(targetId, null, { auto: true, force: true });
      else renderEmptyInspector();
    } else {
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

  function openOverlay(id, trigger, closeId) {
    hideCompareNotice();
    const layer = document.getElementById(id);
    const startY = id === "detailDrawer" && phoneSheet.matches ? sheetY() : 0;
    returnFocus = trigger;
    openLayer = id;
    layer.inert = false;
    layer.classList.add('open');
    layer.setAttribute('aria-hidden','false');
    document.getElementById(closeId).focus({preventScroll:true});
    const bgKeys = id === 'compareModalBackdrop' && desktopWorkbench.matches
      ? ['appTopbar', 'appMain', 'detailDrawer']
      : ['appTopbar', 'appMain'];
    bgKeys.forEach(key => {document.getElementById(key).inert = true;});
    document.body.classList.add('layer-open');
    if (id === 'detailDrawer') settleSheet(true,startY,sheetVelocity);
  }

  function closeOverlay() {
    drawerRequest = null;
    if (!openLayer) return;
    const layer = document.getElementById(openLayer);
    const wasDrawer = openLayer === 'detailDrawer';
    if (!wasDrawer && drawerReturn) {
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
    const startY = wasDrawer && phoneSheet.matches ? sheetY() : 0;
    const velocity = sheetVelocity;
    sheetDrag = null;
    const drawerId = state.activeDrawerId;
    openLayer = null;
    if (!desktopWorkbench.matches) state.activeDrawerId = null;
    const bgKeys = desktopWorkbench.matches
      ? ['appTopbar', 'appMain', 'detailDrawer']
      : ['appTopbar', 'appMain'];
    bgKeys.forEach(key => {document.getElementById(key).inert = false;});
    document.body.classList.remove('layer-open');
    document.getElementById('drawerBackdrop').classList.remove('open');
    if (wasDrawer && state.favoritesOnly && !isFavorite(state.garage[drawerId])) renderMain();
    let trigger = returnFocus;
    if (wasDrawer && !trigger?.isConnected) {
      trigger = Array.from(document.querySelectorAll('#contentRoot [data-id]')).find(row => row.dataset.id === drawerId)
        ?.querySelector('.result-card-main, .table-car-link');
    }
    (trigger?.isConnected ? trigger : document.getElementById('resultToolbar')).focus({preventScroll:true});
    layer.classList.remove('open');
    layer.setAttribute('aria-hidden','true');
    layer.inert = true;
    if (wasDrawer) settleSheet(false,startY,velocity);
    returnFocus = null;
    if (wasDrawer) {
      nearbyDrawerPhotos.clear();
      syncGarageBadge(drawerId);
    }
  }

  function openCompareModal(trigger) {
    drawerRequest = null;
    if (openLayer === 'compareModalBackdrop') return;
    const fromDrawer = openLayer === 'detailDrawer';
    if (fromDrawer) {
      drawerReturn = {trigger: returnFocus, scrollTop: document.getElementById('drawerBody').scrollTop};
      detailSheet.classList.remove('open');
      sheetDrag = null;
      releaseSheetStyles();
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
      revealGroup(document.querySelector("#compareCandidates").children);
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
      state.compareIds = [];
      syncComparison();
      document.getElementById('compareSearch').focus({preventScroll:true});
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
    ['btnCloseCompareModal','btnCloseDrawer','drawerBackdrop'].forEach(id => {
      document.getElementById(id).addEventListener('click',closeOverlay);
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
        .filter(node => !node.disabled && node.getClientRects().length);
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
    image.alt = (vehicle.nameZh || vehicle.nameEn) + "外观";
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

  function animateCardOpening(trigger) {
    if (reducedMotion.matches || !trigger?.matches(".result-card-main")) return;
    if (trigger.classList.contains("is-opening")) return;
    trigger.classList.add("is-opening");
    function finish(event) {
      if (event.animationName !== "card-light-sweep") return;
      trigger.classList.remove("is-opening");
      trigger.removeEventListener("animationend",finish);
      trigger.removeEventListener("animationcancel",finish);
    }
    trigger.addEventListener("animationend",finish);
    trigger.addEventListener("animationcancel",finish);
  }

  function drawerDomainLabel(domain) {
    const shop = modShopByDomain.get(domain);
    const location = shop && [shop.name, shop.county].filter(Boolean).join(" · ");
    return '<span>' + escHtml(domain === "无" ? "无专属领域" : domain) + '</span>' +
      (location ? '<small>' + escHtml(location) + '</small>' : "");
  }

  function detailSpecifications(v, ranks) {
    const metric = ({key, label}) => {
      const value = v.stats?.[key];
      const width = value == null ? 0 : Math.max(0, Math.min(100, value * 10));
      return '<div class="spec-meter"><div>' + label + '<b>' + (value == null ? "—" : Number(value).toFixed(1)) +
        '</b></div><span aria-hidden="true"><i style="width:' + width + '%"' + (width === 0 ? ' data-empty' : "") + '></i></span></div>';
    };
    const terrain = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="1.4" y="1.4" width="15.2" height="15.2"/><path d="m2 13 4.6-6 3.1 4 2.6-5.3 3.7 6.2"/></svg>';
    const road = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="1.4" y="1.4" width="15.2" height="15.2"/><path d="M5 16 7 2m6 14L11 2M9 4v3m0 2v3m0 2v2"/></svg>';
    const price = fmtRealPrice(v);
    const fact = (label, value, className = "") => '<div class="' + className + '"><dt>' + label + '</dt><dd>' + escHtml(value || "暂无") + '</dd></div>';
    return '<section class="spec-performance" aria-label="车辆性能">' + STAT_DEFS.map(metric).join("") + ranks +
      '<div class="spec-rating"><strong>评级</strong><span>越野 ' + (v.ratingOffRoad ?? "—") + terrain + '</span><span>柏油路 ' + (v.ratingOnRoad ?? "—") + road + '</span></div></section>' +
      '<section class="prototype-showcase" aria-label="现实原型"><div class="prototype-head"><span class="prototype-label">现实原型</span>' +
      '<span class="prototype-price' + (price ? "" : " is-missing") + '">' + (price ? "参考价 " + escHtml(price) : "暂无报价") +
      '</span></div><div class="prototype-models">' + prototypeRows(v) + '</div></section>' +
      '<dl class="spec-facts">' + fact("登记成本", fmtMoney(v.regFee)) + fact("出售价值", fmtMoney(v.sellValue)) +
      fact("追踪器", v.tracker, "spec-tracker") + '<div class="spec-domain"><dt>改装领域</dt><dd id="drawerDomain">' +
      drawerDomainLabel(vehicleDomain(v)) + '</dd></div></dl>';
  }

  const vehiclePager = document.getElementById("vehiclePager");
  vehiclePager.addEventListener("click", event => {
    const button = event.target.closest("button[data-step]");
    if (!button || button.disabled) return;
    const list = getFilteredVehicles();
    const index = list.findIndex(v => v.id === (drawerRequest?.id ?? state.activeDrawerId));
    if (index < 0 || list.length < 2) return;
    const next = list[(index + Number(button.dataset.step) + list.length) % list.length];
    syncGarageBadge(state.activeDrawerId);
    openDrawer(next.id, returnFocus, { fromPager: true });
  });

  async function openDrawer(id, trigger = document.activeElement, { auto = false, force = false, fromPager = false } = {}) {
    const v = VEHICLE_MAP[id];
    if (!v) return;
    const docked = desktopWorkbench.matches;
    const switching = docked || openLayer === "detailDrawer";
    if (!force && switching && id === state.activeDrawerId) {
      drawerRequest = null;
      return;
    }
    const request = {id};
    drawerRequest = request;
    if (!switching && !docked) animateCardOpening(trigger);
    let image = nearbyDrawerPhotos.get(id) || createDrawerImage(v);
    const photoReady = image?.decode().then(() => true, () => false);
    // On paging, keep the current photo and vehicle data together until the next photo can paint.
    if (switching && photoReady && !await photoReady) image = null;
    if (drawerRequest !== request) return;
    drawerRequest = null;
    if (!docked && !switching && !trigger?.isConnected) return;
    const body = document.getElementById("drawerBody");
    const previousScroll = (!docked && switching) || fromPager ? body.scrollTop : 0;
    const title = document.getElementById("drawerHeaderTitle");
    const actions = detailSheet.querySelector(".drawer-actions");
    actions.hidden = false;
    updateDockedPager(getFilteredVehicles(), id);
    state.activeDrawerId = id;
    syncInspectedCard(id);

    const typeSub = escHtml(v.type || "");
    const subParts = [v.nameZh ? `<span lang="en">${escHtml(v.nameEn)}</span>` : "", typeSub].filter(Boolean).join(" · ");
    title.innerHTML = `
      ${emblem('game',v.gameBrandKey)}<span><strong>${escHtml(v.nameZh || v.nameEn)}</strong>
      ${subParts ? `<small>${subParts}</small>` : ""}</span>`;
    updateDrawerCompareBtn();
    updateFavoriteButton();

    const onRank = getSubTypeRank(v, "onRoad");
    const offRank = getSubTypeRank(v, "offRoad");
    const rankHtml = (onRank || offRank) ? `
      <div class="rank-badges">
        ${onRank ? `<span class="rank-pill">${escHtml(v.type)} 柏油路 #${onRank.rank} / ${onRank.total}</span>` : ""}
        ${offRank ? `<span class="rank-pill">${escHtml(v.type)} 越野 #${offRank.rank} / ${offRank.total}</span>` : ""}
      </div>
    ` : "";

    const g = state.garage[v.id] || { status: "", note: "" };
    const contents = detailSpecifications(v, rankHtml);
    const oldPerformance = switching ? body.querySelector(".spec-performance") : null;
    const oldBars = oldPerformance ? Array.from(oldPerformance.querySelectorAll(".spec-meter i")) : [];
    const oldWidths = oldBars.map(bar => getComputedStyle(bar).width);
    body.innerHTML = contents + `<section class="drawer-section personal-record" id="personalRecord" aria-labelledby="personalTitle">
        <h3 id="personalTitle" class="personal-heading">我的笔记<small>仅存本机</small></h3>
        <div class="personal-body">
          ${g.status ? ' <small class="kv-label">' + escHtml(garageLabel(g.status)) + '</small>' : ''}
          <label class="visually-hidden" for="drawerNoteInput">我的笔记</label>
          <textarea id="drawerNoteInput" class="note-textarea" placeholder="记录改装、手感或常见位置">${escHtml(g.note || "")}</textarea>
          <p class="note-save-line"><span id="noteSaveState" role="status"></span></p>
        </div>
      </section>
    `;
    if (oldPerformance) {
      const nextPerformance = body.querySelector(".spec-performance");
      const nextMeters = nextPerformance.querySelectorAll(".spec-meter");
      const widths = [];
      oldPerformance.querySelectorAll(".spec-meter").forEach((meter, index) => {
        meter.querySelector("b").textContent = nextMeters[index].querySelector("b").textContent;
        const nextBar = nextMeters[index].querySelector("i");
        widths.push(nextBar.style.width);
        oldBars[index].toggleAttribute("data-empty", nextBar.hasAttribute("data-empty"));
        oldBars[index].style.width = oldWidths[index];
      });
      oldPerformance.querySelectorAll(".rank-badges, .spec-rating").forEach(element => element.remove());
      oldPerformance.append(...nextPerformance.querySelectorAll(".rank-badges, .spec-rating"));
      nextPerformance.replaceWith(oldPerformance);
      oldPerformance.getBoundingClientRect();
      oldBars.forEach((bar, index) => { bar.style.width = widths[index]; });
    }
    const domain = vehicleDomain(v);
    if (domain !== "无" && !modShopByDomain.size) {
      modShopRequest ||= loadData("./data/references.json").then(({modShops = []}) => {
        modShopByDomain = new Map(modShops.filter(shop => shop.domain && shop.name).map(shop => [shop.domain, shop]));
      }).catch(() => { modShopRequest = undefined; });
      const domainField = body.querySelector("#drawerDomain");
      modShopRequest.then(() => {
        if (domainField.isConnected) domainField.innerHTML = drawerDomainLabel(domain);
      });
    }
    if (image) {
      const figure = document.createElement("figure");
      figure.className = "vehicle-photo";
      figure.style.aspectRatio = `${image.width} / ${image.height}`;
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
    }

    const noteInput = document.getElementById("drawerNoteInput");
    noteInput.addEventListener("input", () => {
      updatePersonalRecord(v.id, {note:noteInput.value});
    });

    body.scrollTop = previousScroll;
    if (!docked) {
      document.getElementById("drawerBackdrop").classList.add("open");
      if (!switching) {
        openOverlay("detailDrawer", trigger, "btnCloseDrawer");
      }
    }
    if (!switching && !auto) revealGroup(Array.from(body.children).filter(panel => !panel.matches(".vehicle-photo")), 3);
  }

  function updateFavoriteButton() {
    const button = document.getElementById("favoriteToggle");
    const selected = isFavorite(state.garage[state.activeDrawerId]);
    button.setAttribute("aria-pressed", String(selected));
    button.querySelector("span").textContent = selected ? "已收藏" : "收藏";
  }

  function updateDrawerCompareBtn() {
    const btn = document.getElementById("drawerCompareBtn");
    const selected = state.compareIds.includes(state.activeDrawerId);
    btn.querySelector("span").textContent = selected ? "已加入对比" : "加入对比";
    btn.setAttribute("aria-pressed",String(selected));
    btn.setAttribute("aria-label",selected ? "从对比移除此车" : "加入对比");
    const openBtn = document.getElementById("btnShowDrawerCompare");
    openBtn.hidden = state.compareIds.length < 2;
  }

  /* ==================== 重置与事件绑定 ==================== */
  function resetFilters() {
    state.search = "";
    state.domain = "ALL";
    state.type = "";
    state.brandFilters = { game: "", real: "" };
    state.trackers.clear();

    document.getElementById("searchInput").value = "";
    document.getElementById("searchClear").classList.remove("show");
    document.querySelectorAll(".filter-options").forEach(row => { row.scrollLeft = 0; });
    refreshTypeOptions();
    renderMain();
  }

  function resetFiltersAndFocusResults() {
    resetFilters();
    const toolbar = document.getElementById("resultToolbar");
    toolbar.focus({preventScroll:true});
    toolbar.scrollIntoView({block:"start"});
  }

  function updateSortButtonUI() {
    const label = document.getElementById("sortDirLabel");
    const icon = document.getElementById("sortDirIcon");
    const isDefault = state.sortField === "default";
    document.getElementById("sortDirBtn").hidden = isDefault;
    const field = document.getElementById("sortFieldSelect").selectedOptions[0];
    const sortSummary = document.getElementById("sortSummary");
    sortSummary.textContent = isDefault ? "排序" : field.textContent + (state.sortDir === "asc" ? " ↑" : " ↓");
    sortSummary.parentElement.setAttribute("aria-label", isDefault ? "排序" : `排序，${sortSummary.textContent}`);
    if (state.sortDir === "asc") {
      label.textContent = "从低到高";
      icon.style.transform = "rotate(180deg)";
    } else {
      label.textContent = "从高到低";
      icon.style.transform = "rotate(0deg)";
    }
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
    document.getElementById("btnOpenCompare").addEventListener("click", () => leavePersonal(() => openCompareModal(trigger)));
    document.getElementById("btnOpenFavorites").addEventListener("click", () => leavePersonal(() => {
      state.favoritesOnly = !state.favoritesOnly;
      if (state.favoritesOnly) resetFilters();
      else renderMain();
      const toolbar = document.getElementById("resultToolbar");
      toolbar.scrollIntoView({block:"start"});
      toolbar.focus({preventScroll:true});
    }));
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
        if (document.activeElement === searchInput && viewport.scale === 1 && viewport.height < document.documentElement.clientHeight) {
          document.body.style.setProperty("--app-visible-height", viewport.height + "px");
        } else {
          document.body.style.removeProperty("--app-visible-height");
        }
      };
      viewport.addEventListener("resize", fitSearchViewport);
      searchInput.addEventListener("focus", fitSearchViewport);
      searchInput.addEventListener("blur", fitSearchViewport);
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
          state.domain = "ALL";
          refreshTypeOptions();
          break;
        case "type":
          state.type = "";
          break;
        case "tracker":
          state.trackers.delete(chip.dataset.value);
          break;
      }
      if (chip.dataset.filter !== "search") renderMain();
      const next = chips.children[Math.min(index, chips.children.length - 1)] || document.getElementById("resultToolbar");
      next.focus({preventScroll:true});
    });
    const searchClear = document.getElementById("searchClear");
    searchInput.addEventListener("input", function () {
      state.search = searchInput.value;
      searchClear.classList.toggle("show", state.search.length > 0);
      renderMain();
    });
    searchClear.addEventListener("click", function () {
      searchInput.value = "";
      state.search = "";
      searchClear.classList.remove("show");
      searchInput.focus();
      renderMain();
    });

    document.addEventListener("keydown", function (e) {
      if (personalPanel.open || handleLayerKey(e)) return;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target?.isContentEditable && tag !== "input" && tag !== "textarea" && tag !== "select") {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      } else if (e.key === "Escape") {
        if (document.getElementById("displayOptions").open) {
          document.getElementById("displayOptions").open = false;
          document.querySelector("#displayOptions summary").focus();
        } else if (document.activeElement === searchInput) {
          searchInput.blur();
        }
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
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      const toolbar = document.getElementById("resultToolbar");
      toolbar.focus({ preventScroll: true });
      toolbar.scrollIntoView({block:"start",behavior:reducedMotion.matches ? "auto" : "smooth"});
    });

    bindFilterOptions();

    document.getElementById("btnResetFilters").addEventListener("click", resetFiltersAndFocusResults);

    const expansionButtons = {value: document.getElementById("btnToggleCardValue"), stats: document.getElementById("btnToggleCardStats")};
    for (const [mode, button] of Object.entries(expansionButtons)) {
      button.addEventListener("click", () => {
        state.cardExpandMode = state.cardExpandMode === mode ? "none" : mode;
        for (const [key, control] of Object.entries(expansionButtons)) {
          control.setAttribute("aria-pressed", String(key === state.cardExpandMode));
        }
        const viewport = document.getElementById("appScroll").getBoundingClientRect();
        const top = document.getElementById("appTopbar").getBoundingClientRect().bottom;
        const visible = new Set();
        if (!reducedMotion.matches) {
          for (const card of cardsGrid.children) {
            const rect = card.getBoundingClientRect();
            if (rect.top >= viewport.bottom) break;
            if (rect.bottom > top) visible.add(card);
          }
        }
        cardsGrid.dataset.expand = state.cardExpandMode;
        for (const card of cardsGrid.children) cardExpansion(cardNodes.get(card.dataset.id), VEHICLE_MAP[card.dataset.id], visible.has(card));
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
      for (const button of Object.values(expansionButtons)) button.hidden = state.view !== "cards";
      updateViewMarker();
    };
    syncView();
    desktopWorkbench.addEventListener("change", () => {
      if (desktopWorkbench.matches || state.view === "cards") return;
      state.view = "cards";
      syncView();
      renderMain();
    });

    document.getElementById("sortFieldSelect").addEventListener("change", function (e) {
      state.sortField = e.target.value;
      state.sortDir = (state.sortField === "regFee") ? "asc" : "desc";
      updateSortButtonUI();
      renderMain();
    });

    document.getElementById("sortDirBtn").addEventListener("click", function () {
      state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
      updateSortButtonUI();
      renderMain();
    });

    viewSwitch.addEventListener("click", function (event) {
      const btn = event.target.closest(".view-btn[data-view]");
      if (!btn || btn.dataset.view === state.view) return;
      state.view = btn.dataset.view;
      syncView();
      renderMain();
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
        openDrawer(trigger.closest("[data-id]").dataset.id, trigger);
      }
    });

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
  }

  initFilterControls();
  if (phoneSheet.matches && state.view === "table") state.view = "cards";
  updateSortButtonUI();
  bindEvents();
  syncInspectorMode();
  renderMain();
  syncComparison();
  syncFavoriteCount();
}

startVehicleIndex().catch(error => {
  console.error(error);
  const message = document.createElement("p");
  message.className = "empty-state";
  message.setAttribute("role", "alert");
  message.textContent = "车辆资料加载失败，请刷新后重试。";
  document.getElementById("contentRoot").replaceChildren(message);
});

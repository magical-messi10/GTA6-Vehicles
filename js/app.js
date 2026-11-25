"use strict";

async function loadData(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`无法加载 ${path}（${response.status}）`);
  return response.json();
}

async function startVehicleIndex() {
  const [rawDataset, media, brands, references] = await Promise.all([
    loadData("./data/vehicles.json"),
    loadData("./data/vehicle-media.json"),
    loadData("./data/brands.json"),
    loadData("./data/references.json").catch(() => ({ modShops: [] })),
  ]);
  const { photos: vehiclePhotoIndex, tones: cardPhotoTones } = media;
  const { art: brandArt, optical: LOGO_OPTICAL_META } = brands;
  const modShopByDomain = new Map(
    (references.modShops || []).filter(shop => shop.domain && shop.name).map(shop => [shop.domain, shop])
  );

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

  let brandViewMotion;

  // Measure the current height so a second tap can reverse the disclosure mid-transition.
  // Interaction reference: Effect Atlas — Dock Menu Dropdown.
  function transitionBrandView(update) {
    const view = document.getElementById("brandView");
    const from = view.getBoundingClientRect().height;
    brandViewMotion?.cancel();
    view.classList.remove("is-resizing");
    update();
    if (reducedMotion.matches || !view.animate) return;
    const to = view.getBoundingClientRect().height;
    if (Math.abs(to-from) < 1) return;
    view.classList.add("is-resizing");
    const motion = view.animate([{height:from+"px"},{height:to+"px"}],
      {duration:230,easing:"cubic-bezier(.2,.64,.26,1)"});
    brandViewMotion = motion;
    motion.onfinish = () => {
      if (brandViewMotion !== motion) return;
      brandViewMotion = null;
      view.classList.remove("is-resizing");
    };
  }

  function settleIcon(icon) {
    if (reducedMotion.matches || !icon?.animate) return;
    icon.getAnimations().forEach(animation => animation.cancel());
    icon.animate([
      {transform:"scale(.92)"},
      {transform:"scale(1.055)",offset:.53},
      {transform:"scale(1)",offset:1}
    ], {duration:729,easing:"cubic-bezier(.2,.69,.28,1)"});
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

  // Finish feedback on the next paint while the newly selected state is already interactive.
  function revealContent(element, {offset=7, opacity=.78, duration=586, delay=0} = {}) {
    if (reducedMotion.matches || !element?.animate) return;
    element.animate(
      [{opacity, transform:`translateY(${offset}px)`}, {opacity:1, transform:"translateY(0)"}],
      {duration, delay, fill:"backwards", easing:"cubic-bezier(.18,.78,.25,1)"}
    );
  }

  function revealResults(root) {
    if (reducedMotion.matches) return;
    const end = document.getElementById("appScroll").getBoundingClientRect().bottom;
    const rows = root.querySelector(".cards-grid")?.children || root.children;
    for (let index = 0; index < Math.min(4,rows.length); index++) {
      if (rows[index].getBoundingClientRect().top >= end) break;
      revealContent(rows[index], {delay:index*37});
    }
  }

  function readCompareBars(table) {
    if (reducedMotion.matches || table.hidden) return new Map();
    return new Map(Array.from(table.querySelectorAll("tr[data-field]"), row => [
      row.dataset.field, Array.from(row.cells).slice(1).map(cell => {
        const meter = cell.querySelector(".compare-meter");
        return [cell.dataset.vehicleId, meter?.clientWidth ? meter.firstElementChild.getBoundingClientRect().width / meter.getBoundingClientRect().width : 0];
      })
    ]).map(([field, bars]) => [field, new Map(bars)]));
  }

  function animateComparison(table, previous) {
    if (reducedMotion.matches) return;
    const visibleBottom = table.closest(".modal-body").getBoundingClientRect().bottom;
    for (const row of table.querySelectorAll("tr[data-field]")) {
      if (openLayer === "compareModalBackdrop" && row.getBoundingClientRect().top > visibleBottom + 60) break;
      row.classList.add("is-updating");
      const from = previous.get(row.dataset.field);
      Array.from(row.cells).slice(1).forEach(cell => {
        const bar = cell.querySelector(".compare-meter > span");
        const to = Number.parseFloat(bar?.style.width) / 100;
        if (!(to > 0) || !bar.animate) return;
        bar.animate(
          [{transform:`scaleX(${(from?.get(cell.dataset.vehicleId) ?? Math.max(0,to-.16))/to})`}, {transform:"scaleX(1)"}],
          {duration:814, easing:"cubic-bezier(.19,.86,.28,1)"}
        );
      });
    }
  }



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
    const limit = rail.scrollWidth - rail.clientWidth;
    track.hidden = rail.hidden || limit < 2;
    if (track.hidden || !track.clientWidth) return;
    const width = Math.max(28,track.clientWidth * rail.clientWidth / rail.scrollWidth);
    const progress = Math.max(0,Math.min(1,rail.scrollLeft / limit));
    const thumb = track.firstElementChild;
    thumb.style.width = width + "px";
    thumb.style.transform = "translateX(" + ((track.clientWidth-width)*progress) + "px)";
  }

  function revealRailTile(tile, smooth) {
    if (!tile) return;
    const rail = document.getElementById("quickBrands");
    const box = rail.getBoundingClientRect();
    const item = tile.getBoundingClientRect();
    const offset = item.left < box.left ? item.left - box.left - 2 : item.right > box.right ? item.right - box.right + 2 : 0;
    if (offset) rail.scrollBy({ left: offset, behavior: smooth && !reducedMotion.matches ? "smooth" : "auto" });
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
    const directory = document.getElementById("brandDirectory");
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
      .filter(key => group.brands.has(key)).slice(0, group.pinned.length);
    const keys = (selection && group.brands.has(selection) && !baseKeys.includes(selection))
      ? [...baseKeys.slice(0, -1), selection]
      : baseKeys;
    const signature = mode + "|" + keys.join("|");
    if (signature !== railSignature) {
      rail.innerHTML = keys.map(key => brandTile(mode,group.brands.get(key))).join("");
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
    for (const tile of rail.children) updateTile(tile,true);
    document.querySelector(".brand-mode").classList.toggle("real-mode",mode === "real");
    document.querySelectorAll("[data-brand-mode]").forEach(button => button.setAttribute("aria-pressed",String(mode === button.dataset.brandMode)));
    rail.setAttribute("aria-label",group.label + "索引，可左右滑动");
    toggle.textContent = directory.hidden ? "展开" : "收起";
    toggle.setAttribute("aria-label",directory.hidden ? "展开全部" + group.label : "收起品牌目录");
    toggle.setAttribute("aria-expanded",String(!directory.hidden));

    if (!directory.hidden) {
      const previousTop = all.scrollTop;
      all.innerHTML = sorted.filter(brand => !keys.includes(brand.key)).map(brand => brandTile(mode,brand)).join("");
      for (const tile of all.querySelectorAll("[data-brand-key]")) updateTile(tile,false);
      all.scrollTop = previousTop;
    }
    syncBrandThumb();
    if (focusKey && (fromDirectory || !focused.isConnected)) {
      const target = fromDirectory && !directory.hidden ? all : rail;
      const tile = Array.from(target.children).find(item => item.dataset.brandKey === focusKey);
      (tile || toggle).focus({preventScroll:true});
      if (target === rail) revealRailTile(tile,false);
    }
  }

  function bindBrandEvents() {
    const directory = document.getElementById("brandDirectory");
    const rail = document.getElementById("quickBrands");
    const toggle = document.getElementById("brandDirectoryToggle");
    const all = document.getElementById("allBrands");

    toggle.addEventListener("click", () => {
      transitionBrandView(() => {
        directory.hidden = !directory.hidden;
        renderBrandOptions();
      });
    });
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
      for (const tile of rail.children) tile.tabIndex = tile === active ? 0 : -1;
    });
    rail.addEventListener("keydown", event => {
      const tiles = Array.from(rail.children);
      const i = tiles.indexOf(event.target);
      if (i < 0) return;
      let next;
      const cols = Math.max(1, getComputedStyle(rail).gridTemplateColumns.split(" ").filter(Boolean).length);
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
        revealContent(directory.hidden ? rail : all, {offset:4,opacity:.74,duration:607});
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
      const select = () => {
        directory.hidden = true;
        renderMain();
      };
      if (fromDirectory) transitionBrandView(select);
      else select();
      const tile = Array.from(rail.children).find(item => item.dataset.brandKey === key);
      revealRailTile(tile,false);
      settleIcon(tile?.querySelector(".emblem"));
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
    showCardStats: false,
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
    document.getElementById("personalFavoriteCount").textContent = count;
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

  function performance(v, ranks = '') {
    if (!hasAnyStats(v) && v.ratingOnRoad == null && v.ratingOffRoad == null) return '<p class="stat-unavailable">暂无性能记录</p>';
    const bars = hasAnyStats(v) ? STAT_DEFS.map(({key,label}) => {
      const val = v.stats[key];
      const width = val == null ? 0 : Math.min(100, Math.max(0, val * 10));
      return `<div class="meter-row"><span>${label}</span><span class="meter-track" aria-hidden="true"><i style="width:${width}%"></i></span><strong>${val == null ? '—' : fmtStat(val)}</strong></div>`;
    }).join('') : '';
    const rating = (name,val) => `<span><small>${name}</small><b>${val == null ? '—' : escHtml(val)}</b></span>`;
    return `<div class="meters">${bars}</div><div class="ratings">${rating('柏油路评级',v.ratingOnRoad)}${rating('越野评级',v.ratingOffRoad)}</div>${ranks}`;
  }

  let cardPhotoObserver;

  function getVehiclePhoto(vehicle) {
    return vehiclePhotoIndex[vehicle.nameEn];
  }

  function loadCardPhoto(img) {
    const vehicle = VEHICLE_MAP[img.closest(".lookup-card").dataset.id];
    img.src = getVehiclePhoto(vehicle).src;
  }

  function observeCardPhotos(root) {
    const photos = root.querySelectorAll(".card-visual>img");
    if (!("IntersectionObserver" in window)) {
      photos.forEach(loadCardPhoto);
      return;
    }
    cardPhotoObserver ||= new IntersectionObserver(entries => {
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting || !target.isConnected) continue;
        cardPhotoObserver.unobserve(target);
        loadCardPhoto(target);
      }
    }, {root:document.getElementById("appScroll"),rootMargin:"360px 0px"});
    photos.forEach(img => cardPhotoObserver.observe(img));
  }

  function cardPhoto(v) {
    const photo = getVehiclePhoto(v);
    const mark = emblem("game",v.gameBrandKey);
    const visual = photo ? `<img width="${photo.width}" height="${photo.height}" decoding="async" alt="">`
      : '<span class="card-photo-empty">暂无车图</span>';
    return `<span class="card-visual">
      <span class="card-game-strip">${mark}</span>
      ${visual}
    </span>`;
  }

  function cardFacts(v, titleId) {
    const name = displayPrototype(v);
    const price = fmtRealPrice(v);
    const summary = name.replace(/（[^（）]*）/g, "").trim() || name;
    const first = summary.split(/[／/]|（/)[0];
    const brandKey = v.realBrandKeys.find(key => first.includes(key));
    const brand = brandKey && brandArt.real[brandKey]?.local ? emblem("real",brandKey) : '';
    const model = name ? `<span class="card-real-name" title="${escHtml(name)}">${escHtml(summary)}</span>`
      : '<span class="card-real-name is-missing">暂无原型数据</span>';
    const reference = price ? `<span class="card-amount reference-amount">
      <span class="visually-hidden">参考价 </span><strong>¥${escHtml(price.slice(0,-2))}<span class="money-unit">万</span></strong>
    </span>` : '';
    return `<span class="card-facts" id="${titleId}"><span class="card-origin-info">${brand}
      <span class="card-origin-text">${model}${reference}</span>
    </span></span>`;
  }

  function renderCardsView(root, list) {
    root.innerHTML = `<div class="cards-grid${state.showCardStats ? ' expanded' : ''}">${list.map(v => {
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
            ${cardPhoto(v)}
            <span class="card-copy">
              <span class="car-words">
                <strong class="result-card-name">${name}</strong>
                ${v.nameZh ? `<span class="card-en" id="${englishId}" lang="en">${escHtml(v.nameEn)}</span>` : ''}
                ${isReference ? '<small class="card-photo-reference">GTA Online 参考图</small>' : ''}
                ${personal ? '<small class="garage-badge">' + escHtml(personal) + '</small>' : ''}
              </span>
              ${facts}
            </span>
          </button>
          ${compareButton(v)}
        </div>
        ${state.showCardStats ? '<section class="card-performance" aria-label="车辆性能">' + performance(v) + '</section>' : ''}
      </article>`;
    }).join('')}</div>`;
    observeCardPhotos(root);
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
    document.getElementById("resultTitle").textContent = state.favoritesOnly ? "我的收藏" : "车辆列表";
    document.getElementById("btnOpenFavorites").setAttribute("aria-pressed", String(state.favoritesOnly));
    document.getElementById("matchCount").textContent = filtered.length;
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
    const firstRender = !root.firstElementChild;
    cardPhotoObserver?.disconnect();

    if (filtered.length === 0) {
      if (state.favoritesOnly && !hasActiveFilters()) {
        root.innerHTML = '<div class="empty-state"><h3>还没有收藏车辆</h3><p>打开车辆详情，点击收藏即可加入。</p><button type="button" class="btn" id="emptyExitFavBtn">查看全部车辆</button></div>';
        document.getElementById("emptyExitFavBtn").addEventListener("click", () => {
          state.favoritesOnly = false;
          renderMain();
        });
        restoreCompareFocus();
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
      return;
    }

    if (state.view === "cards") {
      renderCardsView(root, filtered);
    } else {
      renderTableView(root, filtered);
    }
    restoreCompareFocus();
    if (firstRender) revealResults(root);
  }

  function syncGarageBadge(id) {
    const row = Array.from(document.querySelectorAll('#contentRoot [data-id]')).find(item => item.dataset.id === id);
    const target = row?.querySelector('.car-words, .table-car-main');
    if (!target) return;
    const old = target.querySelector('.garage-badge');
    const item = state.garage[id];
    const text = personalLabel(item);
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
              <th class="col-name">游戏载具名</th>
              <th class="col-left">对应现实原型</th>
              <th aria-sort="${state.sortField === "realPriceMin" ? (state.sortDir === "asc" ? "ascending" : "descending") : "none"}"><button type="button" class="rank-sort" data-sort-col="realPriceMin">现实价(万)${sortArrow("realPriceMin")}</button></th>
              <th class="col-left">游戏品牌</th>
              <th class="col-left">类型与领域</th>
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
      {label:'追踪器等级',html:v => escHtml(v.tracker || '—')}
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
  }

  function syncComparison() {
    if (!state.compareIds.includes(state.baselineId)) state.baselineId = state.compareIds[0] || null;
    document.getElementById("personalCompareCount").textContent = state.compareIds.length;
    document.getElementById("resultCompareCount").textContent = state.compareIds.length;
    document.getElementById("btnCompareResults").classList.toggle("has-selection", state.compareIds.length > 0);
    document.querySelectorAll('#contentRoot [data-compare-id]').forEach(btn => {
      const id = btn.dataset.compareId;
      const on = state.compareIds.includes(id);
      if (btn.getAttribute('aria-pressed') === String(on)) return;
      btn.setAttribute('aria-pressed', String(on));
      const vehicle = VEHICLE_MAP[id];
      btn.setAttribute('aria-label', compareButtonLabel(on) + ' ' + (vehicle.nameZh || vehicle.nameEn));
      btn.innerHTML = compareButtonContent(on);
    });
    if (state.activeDrawerId) updateDrawerCompareBtn();
    if (openLayer === 'compareModalBackdrop') renderComparison();
  }

  function renderPicker() {
    const input = document.getElementById('compareSearch');
    const terms = normalizeText(input.value).trim().split(/\s+/).filter(Boolean);
    const matches = VEHICLES.filter(v => matchesText(terms,v._searchNorm,v._searchCompact));
    const limited = matches.slice(0, 24);
    const list = document.getElementById('compareCandidates');
    list.innerHTML = limited.map(v => {
      const on = state.compareIds.includes(v.id);
      return `<button type="button" data-pick="${escHtml(v.id)}" aria-pressed="${on}" ${!on && state.compareIds.length === 4 ? 'disabled' : ''}>${emblem('game',v.gameBrandKey)}<span><b>${escHtml(v.nameZh || v.nameEn)}</b><small>${escHtml(displayPrototype(v) || v.nameEn)}</small></span><i aria-hidden="true">${on ? '✓' : '+'}</i></button>`;
    }).join('');
    document.getElementById('pickerMessage').textContent = !limited.length ? '没有找到车辆，试试品牌或英文车名。' : matches.length > limited.length ? '显示前 ' + limited.length + ' 辆，可搜索车名或品牌' : '';
  }

  function setComparePickerOpen(open) {
    document.getElementById('comparePicker').hidden = !open;
    const button = document.getElementById('btnToggleComparePicker');
    button.setAttribute('aria-expanded', String(open));
    if (open) renderPicker();
  }

  function renderComparison() {
    const count = state.compareIds.length;
    document.getElementById('compareCount').textContent = count + ' / 4';
    document.getElementById('btnClearCompare').hidden = count === 0;
    document.getElementById('compareSelected').innerHTML = state.compareIds.map(id => {
      const v=VEHICLE_MAP[id], name=v.nameZh || v.nameEn;
      return `<button type="button" class="picked-car" data-drop="${escHtml(id)}" aria-label="从对比移除 ${escHtml(name)}">${emblem('game',v.gameBrandKey)}<span>${escHtml(name)}</span><i aria-hidden="true">×</i></button>`;
    }).join('');
    const picker = document.getElementById('comparePicker');
    if (count < 2) setComparePickerOpen(true);
    else if (!picker.hidden) renderPicker();
    const hint = document.getElementById('comparisonHint');
    hint.hidden = count >= 2;
    hint.textContent = count === 0 ? '选择两辆车，查看它们的性能和价格差异。' : count === 1 ? '再选一辆即可对比。' : '';
    const table = document.getElementById('comparisonTable');
    const header = document.getElementById('comparisonHeader');
    const scroller = document.getElementById('compareModalBody');
    const {scrollLeft, scrollTop} = scroller;
    const previousBars = readCompareBars(table);
    table.hidden = count < 2;
    scroller.hidden = table.hidden;
    header.hidden = table.hidden;
    if (count < 2) {
      header.replaceChildren();
      table.replaceChildren();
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
        <strong>${name}</strong></button></th>`;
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
    header.innerHTML = `<table class="compare-table" role="presentation" style="--vehicle-columns:${ids.length}">${columnLayout}<thead><tr><th class="axis-heading" aria-hidden="true">对比指标</th>${heads}</tr></thead></table>`;
    const names = ids.map(id => {
      const v = VEHICLE_MAP[id];
      return `<th scope="col">${escHtml(v.nameZh || v.nameEn)}</th>`;
    }).join('');
    table.innerHTML = `<table class="compare-table" style="--vehicle-columns:${ids.length}"><caption class="visually-hidden">车辆指标与相对基准车的差值，性能条刻度线表示基准分</caption>${columnLayout}<thead class="visually-hidden"><tr><th scope="col">对比指标</th>${names}</tr></thead>${groups}</table>`;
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
    document.getElementById("compareScrollHint").hidden = body.hidden || body.scrollWidth <= body.clientWidth + 1;
  }

  const phoneSheet = matchMedia("(max-width:720px)");
  const detailSheet = document.getElementById("detailDrawer");
  const detailScrim = document.getElementById("drawerBackdrop");
  // Scale stiffness and damping together so speed changes preserve the spring's damping ratio.
  const sheetSpringSpeed = 1.9;
  const sheetStiffness = 139.65 * sheetSpringSpeed ** 2;
  const sheetDamping = 21.7 * sheetSpringSpeed;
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
      if (phoneSheet.matches && state.view === "table") {
        state.view = "cards";
        document.querySelectorAll(".view-btn").forEach(b => {
          const active = b.dataset.view === "cards";
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        document.getElementById("btnToggleCardStats").hidden = false;
        renderMain();
      }
    }
    phoneSheet.addEventListener("change",resetSheet);
    reducedMotion.addEventListener("change",resetSheet);
  }

  let openLayer = null;
  let returnFocus = null;
  let drawerReturn = null;
  let drawerRequest = null;
  let nearbyDrawerPhotos = new Map();
  let activePhotoFlight = null;

  function cancelPhotoFlight() {
    if (!activePhotoFlight) return;
    activePhotoFlight.cancel();
    activePhotoFlight = null;
  }

  function launchPhotoFlight(figure, sourceRect, fallbackImg) {
    cancelPhotoFlight();
    if (!figure || !sourceRect || reducedMotion.matches) return;
    if (sourceRect.width < 12 || sourceRect.height < 12) return;
    const sheetBox = detailSheet.getBoundingClientRect();
    const figBox = figure.getBoundingClientRect();
    if (figBox.width < 12 || figBox.height < 12) return;
    const destSheetLeft = phoneSheet.matches ? 0 : window.innerWidth - 12 - detailSheet.offsetWidth;
    const destSheetTop = phoneSheet.matches ? window.innerHeight - detailSheet.offsetHeight : 12;
    const destLeft = destSheetLeft + (figBox.left - sheetBox.left);
    const destTop = destSheetTop + (figBox.top - sheetBox.top);
    const sx = figBox.width / sourceRect.width;
    const sy = figBox.height / sourceRect.height;

    const imgSource = figure.querySelector("img");
    const clone = (imgSource?.complete && imgSource.naturalWidth > 0 ? imgSource : fallbackImg)?.cloneNode();
    if (!clone) return;

    const ghost = document.createElement("div");
    ghost.className = "photo-flight-ghost";
    ghost.style.cssText = `position:fixed;left:0;top:0;width:${sourceRect.width}px;height:${sourceRect.height}px;margin:0;pointer-events:none;z-index:95;transform-origin:top left;will-change:transform;overflow:hidden;border-radius:10px;background:var(--photo-placeholder, transparent);`;
    clone.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;";
    ghost.append(clone);
    document.body.append(ghost);
    figure.style.opacity = "0";

    const anim = ghost.animate(
      [
        { transform: `translate3d(${sourceRect.left}px, ${sourceRect.top}px, 0) scale(1, 1)` },
        { transform: `translate3d(${destLeft}px, ${destTop}px, 0) scale(${sx}, ${sy})` },
      ],
      { duration: 280, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "both" }
    );
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      figure.style.opacity = "";
      ghost.remove();
      if (activePhotoFlight?.done === cleanup) activePhotoFlight = null;
    };
    activePhotoFlight = { done: cleanup, cancel: () => { anim.cancel(); cleanup(); } };
    anim.finished.then(cleanup, cleanup);
  }

  function openOverlay(id, trigger, closeId) {
    const layer = document.getElementById(id);
    const startY = id === "detailDrawer" && phoneSheet.matches ? sheetY() : 0;
    returnFocus = trigger;
    openLayer = id;
    layer.inert = false;
    layer.classList.add('open');
    layer.setAttribute('aria-hidden','false');
    document.getElementById(closeId).focus({preventScroll:true});
    ['appTopbar','appMain'].forEach(key => {document.getElementById(key).inert = true;});
    document.body.classList.add('layer-open');
    if (id === 'detailDrawer') settleSheet(true,startY,sheetVelocity);
  }

  function closeOverlay() {
    drawerRequest = null;
    cancelPhotoFlight();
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
    state.activeDrawerId = null;
    ['appTopbar','appMain'].forEach(key => {document.getElementById(key).inert = false;});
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
    document.getElementById('compareSearch').value = '';
    setComparePickerOpen(state.compareIds.length < 2);
    renderComparison();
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
    scroller.addEventListener('scroll', () => { header.scrollLeft = scroller.scrollLeft; }, {passive:true});
    header.addEventListener('focusin', event => {
      const button = event.target.closest('[data-base-id]');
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
    const picker = document.getElementById('comparePicker');
    const pickerToggle = document.getElementById('btnToggleComparePicker');
    pickerToggle.addEventListener('click', () => setComparePickerOpen(picker.hidden));
    document.getElementById('btnShowDrawerCompare').addEventListener('click', event => openCompareModal(event.currentTarget));
    document.getElementById('btnCompareResults').addEventListener('click', event => openCompareModal(event.currentTarget));
    document.getElementById('btnClearCompare').addEventListener('click', function () {
      state.compareIds = [];
      syncComparison();
      document.getElementById('compareSearch').focus({preventScroll:true});
    });
    document.getElementById('compareSelected').addEventListener('click', function (e) {
      const item = e.target.closest('[data-drop]');
      if (!item) return;
      toggleCompare(item.dataset.drop);
      (e.currentTarget.querySelector('button') || document.getElementById('compareSearch')).focus({preventScroll:true});
    });
    header.addEventListener('click', function (e) {
      const button = e.target.closest('[data-base-id]');
      if (!button || button.dataset.baseId === state.baselineId) return;
      state.baselineId = button.dataset.baseId;
      syncComparison();
      this.querySelector('[data-base-id][aria-pressed="true"]').focus({preventScroll:true});
    });
    document.getElementById('compareSearch').addEventListener('input', renderPicker);
    document.getElementById('compareCandidates').addEventListener('click', function (e) {
      const item = e.target.closest('[data-pick]');
      if (!item || item.disabled) return;
      const list = e.currentTarget;
      const scroll = list.scrollTop;
      const id = item.dataset.pick;
      const wasBelowMin = state.compareIds.length < 2;
      toggleCompare(id);
      if (wasBelowMin && state.compareIds.length >= 2 && item.getAttribute('aria-pressed') === 'false') {
        pickerToggle.focus({preventScroll:true});
        setComparePickerOpen(false);
      } else {
        Array.from(list.querySelectorAll('[data-pick]')).find(btn => btn.dataset.pick === id)?.focus({preventScroll:true});
        list.scrollTop = scroll;
      }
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

  function animateDrawerContent() {
    const panels = document.getElementById("drawerBody").children;
    Array.from(panels).slice(0,3).forEach((panel,index) => {
      if (!panel.matches(".vehicle-photo")) revealContent(panel,{offset:4,opacity:.9,duration:170,delay:index*22});
    });
  }


  function sunsetDetail(v, rankHtml = '') {
 const logos = v.realBrandKeys.map(key => emblem("real", key)).join("");
 const terrainIcon = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="1.4" y="1.4" width="15.2" height="15.2"/><path d="m2 13 4.6-6 3.1 4 2.6-5.3 3.7 6.2"/></svg>';
 const roadIcon = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="1.4" y="1.4" width="15.2" height="15.2"/><path d="M5 16 7 2m6 14L11 2M9 4v3m0 2v3m0 2v2"/></svg>';
 const metrics=STAT_DEFS.map(({key,label})=>{
   const value=v.stats?.[key];
   const fill=value==null?'':`<i style="width:${Math.max(0,Math.min(100,value*10))}%"></i>`;
   return `<div class="spec-meter"><div>${label}<b>${value==null?'—':Number(value).toFixed(1)}</b></div><span>${fill}</span></div>`;
 }).join('');
 const cell=(label,value)=>`<div><dt>${label}</dt><dd>${escHtml(String(value || '暂无'))}</dd></div>`;
 const domain = vehicleDomain(v);
 const shop = modShopByDomain.get(domain);
 const domainLabel = domain === '无'
   ? '无专属领域'
   : shop
     ? `${domain}（${shop.name}${shop.county ? ` · ${shop.county}` : ''}）`
     : domain;
 const identityMeta = [v.brand, v.type].filter(Boolean).join(' · ');
 const priceStr = fmtRealPrice(v);
 return `<section class="vehicle-identity"><span class="vehicle-type">${escHtml(identityMeta)}</span></section>
 <section class="prototype-showcase" aria-label="现实原型">
   <div class="prototype-head">
     <span class="prototype-label">现实原型</span>
     <span class="prototype-price${priceStr ? '' : ' is-missing'}">${priceStr ? '参考价 ' + escHtml(priceStr) : '参考价暂无'}</span>
   </div>
   ${logos ? '<div class="prototype-logos">' + logos + '</div>' : ''}
   <p class="prototype-name${v.prototype ? '' : ' is-missing'}">${escHtml(displayPrototype(v) || '原型未知')}</p>
 </section>
 <section class="spec-performance" aria-label="车辆性能">${metrics}
 ${rankHtml}<div class="spec-rating"><strong>评级</strong><span>越野 ${v.ratingOffRoad??'—'} ${terrainIcon}</span><span>柏油路 ${v.ratingOnRoad??'—'} ${roadIcon}</span></div></section>
 <dl class="spec-facts">${cell('登记成本',fmtMoney(v.regFee))}${cell('出售价值',fmtMoney(v.sellValue))}${cell('追踪器等级',v.tracker)}${cell('所属改装领域',domainLabel)}</dl>`;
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
    openDrawer(next.id, returnFocus);
  });

  async function openDrawer(id, trigger = document.activeElement) {
    const v = VEHICLE_MAP[id];
    if (!v) return;
    const switching = openLayer === "detailDrawer";
    if (switching && id === state.activeDrawerId) {
      drawerRequest = null;
      return;
    }
    cancelPhotoFlight();
    const request = {id};
    drawerRequest = request;
    const sourceImg = !switching && !reducedMotion.matches
      ? trigger?.closest?.(".lookup-card")?.querySelector(".card-visual > img")
      : null;
    const sourceRect = sourceImg && sourceImg.complete && sourceImg.naturalWidth > 0
      ? sourceImg.getBoundingClientRect()
      : null;
    const sourceInView = sourceRect && sourceRect.bottom > 0 && sourceRect.top < window.innerHeight
      ? sourceRect
      : null;
    if (!switching && !sourceInView) animateCardOpening(trigger);
    let image = nearbyDrawerPhotos.get(id) || createDrawerImage(v);
    const photoReady = image?.decode().then(() => true, () => false);
    // On paging, keep the current photo and vehicle data together until the next photo can paint.
    if (switching && photoReady && !await photoReady) image = null;
    if (drawerRequest !== request) return;
    drawerRequest = null;
    if (!switching && !trigger?.isConnected) return;
    const body = document.getElementById("drawerBody");
    const previousScroll = switching ? body.scrollTop : 0;
    const title = document.getElementById("drawerHeaderTitle");
    const actions = detailSheet.querySelector(".drawer-actions");
    const header = detailSheet.querySelector(".drawer-header");
    header.prepend(title);
    header.append(actions);
    const sunset = document.documentElement.dataset.skin === "sunset";
    vehiclePager.hidden = !sunset;
    if (sunset) {
      const list = getFilteredVehicles();
      const index = list.findIndex(item => item.id === id);
      vehiclePager.querySelector("span").textContent = index < 0 ? "" : (index + 1) + " / " + list.length;
      vehiclePager.querySelectorAll("button").forEach(button => { button.disabled = index < 0 || list.length < 2; });
      warmDrawerNeighbors(list, index);
    }
    state.activeDrawerId = id;

    document.getElementById("drawerHeaderTitle").innerHTML = `
      ${emblem('game',v.gameBrandKey)}<span><strong>${escHtml(v.nameZh || v.nameEn)}</strong>
      ${v.nameZh ? `<small lang="en">${escHtml(v.nameEn)}</small>` : ""}</span>`;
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

    const priceStr = fmtRealPrice(v);
    const sellStr = fmtMoney(v.sellValue);
    const regStr = fmtMoney(v.regFee);
    const g = state.garage[v.id] || { status: "", note: "" };

    const contents = sunset ? sunsetDetail(v, rankHtml) : `
      <div class="drawer-proto-spotlight">
        <div class="proto-hero-eyebrow">
          <span class="proto-tag">现实原型</span>
          <span class="proto-price-big ${priceStr ? "" : "muted"}" style="font-size:16px;">${priceStr ? escHtml(priceStr) : "参考价暂无"}</span>
        </div>
        <div class="proto-name-big ${v.prototype ? "" : "is-empty"}" style="font-size:18px;">${prototypeText(v)}</div>
        <div class="detail-sub">
          ${v.brand ? '<span>' + escHtml(v.brand) + '</span>' : ''}
          <span class="detail-classification">${escHtml(vehicleClassification(v))}</span>
        </div>
      </div>

      <section class="drawer-section performance-panel">
        <h3 class="drawer-section-title">车辆性能</h3>
        ${performance(v, rankHtml)}
      </section>

      <section class="drawer-section">
        <h3 class="drawer-section-title">游戏内信息</h3>
        <div class="kv-grid">
          <div class="kv-item">
            <span class="kv-label">出售价值</span>
            <span class="kv-value">${sellStr || "暂无"}</span>
          </div>
          <div class="kv-item">
            <span class="kv-label">登记成本</span>
            <span class="kv-value">${regStr || "暂无"}</span>
          </div>
          <div class="kv-item">
            <span class="kv-label">追踪器等级</span>
            <span class="kv-value">${v.tracker ? `<span class="tracker-chip ${trackerClass(v.tracker)}">${escHtml(v.tracker)}</span>` : "暂无"}</span>
          </div>
        </div>
      </section>

    `;
    body.innerHTML = contents + `<section class="drawer-section personal-record" id="personalRecord" aria-labelledby="personalTitle">
        <h3 id="personalTitle" class="personal-heading">我的笔记<small>仅存本机</small></h3>
        <div class="personal-body">
          ${g.status ? ' <small class="kv-label">' + escHtml(garageLabel(g.status)) + '</small>' : ''}
          <label class="visually-hidden" for="drawerNoteInput">我的笔记</label>
          <textarea id="drawerNoteInput" class="note-textarea" placeholder="记录改装、手感或常见位置">${escHtml(g.note || "")}</textarea>
          <p>收藏和笔记保存在当前浏览器。 <span id="noteSaveState" role="status"></span></p>
        </div>
      </section>
    `;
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

    if (sunset) {
      const identity = body.querySelector(".vehicle-identity");
      identity.prepend(title);
      identity.append(actions);
      header.prepend(vehiclePager);
    }
    const noteInput = document.getElementById("drawerNoteInput");
    noteInput.addEventListener("input", () => {
      updatePersonalRecord(v.id, {note:noteInput.value});
    });

    body.scrollTop = previousScroll;
    document.getElementById("drawerBackdrop").classList.add("open");
    if (!switching) {
      openOverlay("detailDrawer", trigger, "btnCloseDrawer");
      if (sunset && sourceInView) {
        const figureEl = body.querySelector(".vehicle-photo");
        if (figureEl) launchPhotoFlight(figureEl, sourceInView, sourceImg);
      }
    }
    if (sunset && !reducedMotion.matches) {
      body.querySelectorAll(".spec-meter i").forEach(bar => {
        bar.animate(
          [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
          { duration: 240, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "backwards" }
        );
      });
      if (switching) {
        revealContent(vehiclePager.querySelector("span"), { offset: 4, opacity: .65, duration: 170 });
        revealContent(document.getElementById("drawerHeaderTitle").querySelector("span"), { offset: 5, opacity: .72, duration: 170 });
        body.querySelectorAll(".spec-header, .spec-facts").forEach((el, idx) =>
          revealContent(el, { offset: 4, opacity: .88, duration: 165, delay: idx * 18 })
        );
      }
    }
    if (!sunset) animateDrawerContent();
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
    btn.textContent = selected ? "已加入对比" : "加入对比";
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
      document.getElementById("skinPicker").open = false;
      trigger.focus({preventScroll:true});
      panel.showModal();
      trigger.setAttribute("aria-expanded", "true");
    });
    panel.addEventListener("close", () => {
      trigger.setAttribute("aria-expanded", String(panel.open));
    });
    document.getElementById("btnClosePersonal").addEventListener("click", () => panel.close());
    let pressedBackdrop = false;
    panel.addEventListener("pointerdown", event => { pressedBackdrop = event.target === panel; });
    panel.addEventListener("click", event => {
      if (pressedBackdrop && event.target === panel) panel.close();
      pressedBackdrop = false;
    });
    document.getElementById("btnOpenCompare").addEventListener("click", () => {
      panel.close();
      trigger.setAttribute("aria-expanded", "false");
      openCompareModal(trigger);
    });
    document.getElementById("btnOpenFavorites").addEventListener("click", () => {
      panel.close();
      state.favoritesOnly = !state.favoritesOnly;
      if (state.favoritesOnly) resetFilters();
      else renderMain();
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

    document.getElementById("btnToggleCardStats").addEventListener("click", function () {
      state.showCardStats = !state.showCardStats;
      this.setAttribute("aria-pressed", String(state.showCardStats));
      document.getElementById('statToggleLabel').textContent = state.showCardStats ? "收起性能" : "性能";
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

    document.querySelectorAll(".view-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.view = btn.getAttribute("data-view");
        document.querySelectorAll(".view-btn").forEach(function (b) {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        document.getElementById("btnToggleCardStats").hidden = state.view !== "cards";
        renderMain();
      });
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
  }

  initFilterControls();
  if (phoneSheet.matches && state.view === "table") state.view = "cards";
  updateSortButtonUI();
  bindEvents();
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

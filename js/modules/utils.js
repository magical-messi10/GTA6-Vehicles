"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  const STAT_DEFS = [
    { key: "speed", label: "速度" },
    { key: "accel", label: "加速" },
    { key: "onRoad", label: "柏油路操控性" },
    { key: "offRoad", label: "越野操控性" },
    { key: "rigidity", label: "刚度" }
  ];

  const GARAGE_STORAGE_KEY = "gta6_vehicle_garage_v1";
  const COMPARE_STORAGE_KEY = "gta6_compare_v1";
  const unlabeledBrand = "—";

  const compareGlyph = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#icon-compare"/></svg>';
  const compareSelectedGlyph = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#icon-compare"/></svg>';
  const terrainGlyph = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="1.4" y="1.4" width="15.2" height="15.2"/><path d="m2 13 4.6-6 3.1 4 2.6-5.3 3.7 6.2"/></svg>';
  const roadGlyph = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="1.4" y="1.4" width="15.2" height="15.2"/><path d="M5 16 7 2m6 14L11 2M9 4v3m0 2v3m0 2v2"/></svg>';

  async function loadData(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`无法加载 ${path}（${response.status}）`);
    return response.json();
  }

  let referencesRequest;
  function loadReferences() {
    return referencesRequest ||= loadData("./data/references.json?v=20261127d").catch(error => {
      referencesRequest = undefined;
      throw error;
    });
  }

  const pendingImageDecode = new WeakMap();
  function decodeImage(image) {
    const src = image.getAttribute("src");
    const pending = pendingImageDecode.get(image);
    if (pending?.src === src) return pending.promise;
    const promise = image.decode();
    const entry = { src, promise };
    pendingImageDecode.set(image, entry);
    const clear = () => { if (pendingImageDecode.get(image) === entry) pendingImageDecode.delete(image); };
    promise.then(clear, clear);
    return promise;
  }

  function normalizeText(str) {
    if (!str) return "";
    return String(str)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’‘`′"]/g, "")
      .toLowerCase();
  }

  function compactText(value) {
    return normalizeText(value).replace(/[^\p{L}\p{N}]/gu, "");
  }

  function searchMatcher(terms) {
    const keys = terms.map(compactText);
    const joined = keys.join("");
    return (text, compact) => terms.every((term, i) => text.includes(term) || (keys[i] && compact.includes(keys[i]))) ||
      Boolean(joined && compact.includes(joined));
  }

  function brandKeys(v, mode) {
    return mode === "game" ? [v.gameBrandKey] : v.realBrandKeys;
  }

  function vehicleDomain(v) {
    return v.domain || "无";
  }

  function vehicleClassification(v) {
    return [v.type, v.domain && v.domain !== "无" && v.domain !== v.type ? v.domain : ""].filter(Boolean).join(" · ");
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
      return "¥" + trimPriceNum(min) + "–" + trimPriceNum(max) + " 万";
    }
    return "¥" + trimPriceNum(min) + " 万";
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

  function personalLabel(entry) {
    if (isFavorite(entry)) return "已收藏";
    if (entry?.note?.trim()) return "有笔记";
    return entry?.status === "avoid" ? "避坑" : "";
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

  function monogram(name) {
    const words = String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]+/gi) || [];
    if (!words.length) return "–";
    const letters = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
    return letters.toUpperCase();
  }

  function displayPrototype(v) {
    return (v.prototype || "")
      .replace(/（(?:另有识别|社区识别)）|，社区识别(?=）)|，资料有分歧$/g, "")
      .replace(/（亦有([^（）]+)的说法）/g, "／$1")
      .split("；另有资料仅归为")[0];
  }

  function compareButtonLabel(selected) {
    return selected ? "移除对比" : "加入对比";
  }

  function compareButtonContent(selected) {
    return (selected ? compareSelectedGlyph : compareGlyph) + '<span>' + compareButtonLabel(selected) + '</span>';
  }

  function ratingValueMarkup(value, icon) {
    return `<span class="rating-value">${icon}<span class="rating-number">${value ?? "—"}</span></span>`;
  }

  function performance(v, getRank) {
    const detail = Boolean(getRank);
    if (!hasAnyStats(v) && v.ratingOnRoad == null && v.ratingOffRoad == null) {
      return `<p class="${detail ? "spec-unavailable" : "stat-unavailable"}">暂无性能记录</p>`;
    }
    const bars = STAT_DEFS.map(({ key, label }) => {
      const val = v.stats?.[key];
      const width = val == null ? 0 : Math.min(100, Math.max(0, val * 10));
      const marker = val == null ? "" : `<span class="hud-marker" style="left:var(--benchmark-${key},-100%);display:var(--marker-${key},none)"></span>`;
      return `<div class="hud-row ${detail ? "spec-meter" : "meter-row"}" data-metric="${key}">
        <span class="hud-label">${label}</span><strong class="hud-score">${val == null ? "—" : fmtStat(val)}</strong>
        <span class="hud-track ${detail ? "spec-track" : "meter-track"}" aria-hidden="true"><i${val == null ? " data-empty" : ""} style="width:${width}%"></i>${marker}</span>
      </div>`;
    }).join("");
    const rating = (name, val, icon) => `<span class="hud-rating" aria-label="${name}评级 ${val ?? "暂无"}">${val ?? "—"}${icon}</span>`;
    const ranks = detail ? [["offRoad", "越野"], ["onRoad", "柏油"]].map(([key, label]) => {
      const rank = getRank(v, key);
      return rank ? `<span>${label} 第 ${rank.rank} / ${rank.total}</span>` : "";
    }).join("") : "";
    return `<div class="hud-bars">${bars}</div>
      <div class="hud-footer ${detail ? "spec-rating" : "ratings"}">
        <div class="hud-summary"><span>评级</span>${rating("越野", v.ratingOffRoad, terrainGlyph)}${rating("柏油", v.ratingOnRoad, roadGlyph)}</div>
        ${ranks ? `<div class="hud-ranks"><span>${escHtml(v.type || "同类")}排名</span>${ranks}</div>` : ""}
      </div>`;
  }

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

  function createRuntimeHelpers(ctx) {
    const subTypePools = {};
    const VEHICLE_MAP = Object.create(null);

    ctx.vehicles.forEach(function (v) {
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
          const brand = ctx.brands.modes.game.brands.get(key);
          return [brand.primary, brand.secondary, ...brand.aliases].join(" ");
        }),
        ...v.realBrandKeys.flatMap(function (key) { return [key, ctx.rawDataset.realBrands[key]]; })
      ].filter(Boolean).join(" ");
      v._searchNorm = normalizeText(searchBlob);
      v._searchCompact = compactText(searchBlob);

      const st = v.type || "未分类";
      if (!subTypePools[st]) subTypePools[st] = { onRoad: [], offRoad: [] };
      if (v.ratingOnRoad !== null && v.ratingOnRoad !== undefined) subTypePools[st].onRoad.push(v.ratingOnRoad);
      if (v.ratingOffRoad !== null && v.ratingOffRoad !== undefined) subTypePools[st].offRoad.push(v.ratingOffRoad);
      VEHICLE_MAP[v.id] = v;
    });

    Object.keys(subTypePools).forEach(function (st) {
      subTypePools[st].onRoad.sort(function (a, b) { return b - a; });
      subTypePools[st].offRoad.sort(function (a, b) { return b - a; });
    });

    [...ctx.vehicles].sort(compareDefaultVehicles).forEach(function (v, idx) {
      v._defaultRank = idx;
    });

    function getSubTypeRank(v, kind) {
      const st = v.type || "未分类";
      const pool = subTypePools[st] && subTypePools[st][kind];
      const val = kind === "onRoad" ? v.ratingOnRoad : v.ratingOffRoad;
      if (!pool || !pool.length || val === null || val === undefined) return null;
      return { rank: pool.indexOf(val) + 1, total: pool.length };
    }

    function loadCompare() {
      try {
        const raw = localStorage.getItem(COMPARE_STORAGE_KEY);
        if (!raw) return { ids: [], poolIds: [], baselineId: null };
        const parsed = JSON.parse(raw);
        const validIdsOf = ids => Array.isArray(ids)
          ? [...new Set(ids.filter(id => typeof id === "string" && VEHICLE_MAP[id]))] : [];
        const validIds = validIdsOf(parsed?.ids).slice(0, 4);
        const poolIds = [...new Set([...validIdsOf(parsed?.poolIds), ...validIds])];
        const baselineId = typeof parsed?.baselineId === "string" && validIds.includes(parsed.baselineId)
          ? parsed.baselineId
          : (validIds[0] || null);
        return { ids: validIds, poolIds, baselineId };
      } catch {
        return { ids: [], poolIds: [], baselineId: null };
      }
    }

    function saveCompare() {
      try {
        localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify({
          ids: ctx.state.compareIds,
          poolIds: ctx.state.comparePoolIds,
          baselineId: ctx.state.baselineId
        }));
      } catch {}
    }

    function syncFavoriteCount() {
      const countEl = document.getElementById("personalGarageCount");
      if (countEl) {
        const favCount = ctx.vehicles.filter(v => isFavorite(ctx.state.garage[v.id])).length;
        countEl.textContent = favCount > 0 ? String(favCount) : "";
      }
      ctx.garage?.render();
    }

    let garageSavePending = false;
    function updatePersonalRecord(id, change) {
      const records = garageSavePending ? ctx.state.garage : loadGarage(ctx.state.garage);
      const previous = records[id];
      const entry = { ...previous, ...change };
      const keep = Boolean(entry.status || entry.favorite || entry.note?.trim());
      const changed = keep ? !previous || Object.keys(change).some(key => entry[key] !== previous[key]) : Boolean(previous);
      if (changed) {
        if (keep) records[id] = entry;
        else delete records[id];
      }
      ctx.state.garage = records;
      if (changed || garageSavePending) garageSavePending = !saveGarage(records);
      const noteSaveState = document.getElementById("noteSaveState");
      if (noteSaveState) {
        noteSaveState.textContent = garageSavePending
          ? "此浏览器当前无法保存"
          : (entry.note?.trim() ? "✓ 已存本机" : "");
      }
      return entry;
    }

    let toastTimer = null;
    function showToast(msg, { actionLabel = "", onAction = null, duration = 2400 } = {}) {
      ctx.compare?.hideCompareNotice?.();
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

    function emblem(mode, key) {
      const brand = ctx.brands.modes[mode].brands.get(key);
      if (!brand || key === unlabeledBrand) return "";
      const asset = ctx.brandArt[mode][key];
      const initials = monogram(brand.secondary || brand.primary);
      const opt = asset?.local ? ctx.logoOpticalMeta[asset.id] : null;
      const shapeCls = opt ? " shape-" + opt.s : " shape-mono";
      const toneCls = opt ? " tone-" + opt.t + (opt.pale ? " pale-color" : "") : "";
      const mark = asset?.local ? " has-art " + asset.id + shapeCls + toneCls : shapeCls;
      const remote = asset?.remote && !asset.local
        ? `<img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="${escHtml(asset.remote)}">` : "";
      return `<span class="emblem${mark}" aria-hidden="true">${asset?.local ? "" : `<i>${escHtml(initials)}</i>${remote}`}</span>`;
    }

    function prototypeText(v) {
      if (!v.prototype) return '<span class="unknown-prototype">原型未知</span>';
      const keys = v.realBrandKeys.filter(k => k !== unlabeledBrand);
      const text = displayPrototype(v);
      const positions = keys.map(k => ({ key: k, start: text.indexOf(k) })).filter(m => m.start >= 0)
        .sort((a, b) => a.start - b.start || b.key.length - a.key.length);
      let end = 0;
      let html = "";
      const shown = new Set();
      positions.forEach(({ key, start }) => {
        if (start < end) return;
        html += escHtml(text.slice(end, start)) + '<span class="marked-word">' + emblem("real", key) + escHtml(key) + "</span>";
        end = start + key.length;
        shown.add(key);
      });
      html += escHtml(text.slice(end));
      const other = keys.filter(key => !shown.has(key));
      if (other.length) html += '<span class="also-brands">' + other.map(key =>
        '<span class="marked-word">' + emblem("real", key) + escHtml(key) + "</span>").join(" ") + "</span>";
      return html;
    }

    function compareButton(v) {
      const selected = ctx.state.compareIds.includes(v.id);
      return `<button type="button" class="compare-car" aria-pressed="${selected}" data-compare-id="${escHtml(v.id)}" aria-label="${compareButtonLabel(selected)} ${escHtml(vehicleDisplayName(v))}">${compareButtonContent(selected)}</button>`;
    }

    return {
      VEHICLE_MAP,
      getSubTypeRank,
      loadCompare,
      saveCompare,
      syncFavoriteCount,
      updatePersonalRecord,
      isGarageSavePending: () => garageSavePending,
      showToast,
      emblem,
      prototypeText,
      compareButton
    };
  }

  GTA_APP.utils = {
    STAT_DEFS,
    GARAGE_STORAGE_KEY,
    COMPARE_STORAGE_KEY,
    unlabeledBrand,
    compareGlyph,
    compareSelectedGlyph,
    terrainGlyph,
    roadGlyph,
    loadData,
    loadReferences,
    decodeImage,
    normalizeText,
    compactText,
    searchMatcher,
    brandKeys,
    vehicleDomain,
    vehicleClassification,
    escHtml,
    formatVehicleName,
    vehicleDisplayName,
    vehicleNameMarkup,
    fmtStat,
    fmtNum,
    fmtMoney,
    fmtRealPrice,
    saleLabel,
    registrationLabel,
    trackerClass,
    garageLabel,
    isFavorite,
    personalLabel,
    hasAnyStats,
    getSortValue,
    monogram,
    displayPrototype,
    compareButtonLabel,
    compareButtonContent,
    ratingValueMarkup,
    performance,
    loadGarage,
    saveGarage,
    createRuntimeHelpers
  };
})();

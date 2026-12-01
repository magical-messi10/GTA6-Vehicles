"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  const PALETTE = ["#4c5fca", "#813dbb", "#cc46a0", "#f76685", "#ff885f", "#ffa948"];

  const COUNTY_POSTCARDS = {
    "全部": { img: "assets/site/home/pc_mount_kalaga.webp", title: "MOUNT KALAGA · 全州索引", sub: "莱昂尼达全境 14 家专精改装工坊" },
    "罪恶戴尔郡": { img: "assets/site/home/pc_vice_city.webp", title: "VICE CITY · 罪恶戴尔郡", sub: "罪恶城改车王 / 欧式汽车坊 / 百轮炸街等 7 家工坊" },
    "马里亚纳郡": { img: "assets/site/home/pc_leonida_keys.webp", title: "LEONIDA KEYS · 马里亚纳郡", sub: "海岸汽车护理 / 卡普里经典" },
    "凯莉郡": { img: "assets/site/home/pc_grassrivers.webp", title: "GRASSRIVERS · 凯莉郡", sub: "荒原越野 / 泥改铺 / 惠斯勒车业" },
    "伦纳德郡": { img: "assets/site/home/pc_port_gellhorn.webp", title: "PORT GELLHORN · 伦纳德郡", sub: "独眼威利汽车店（终极版专属）" },
    "鲁莫科斯郡": { img: "assets/site/home/pc_ambrosia.webp", title: "AMBROSIA · 鲁莫科斯郡", sub: "莱德福德摩托车改装店" }
  };

  function createAtlasModule(ctx) {
    const U = GTA_APP.utils;
    let modShopsCache = null;
    let activeCounty = "全部";
    let brandsRendered = false;
    let prototypesRendered = false;

    function fmtRmbNum(n) {
      if (n == null || !Number.isFinite(n)) return "";
      return n >= 100 ? Math.round(n).toLocaleString("en-US") : Number(n.toFixed(1)).toString();
    }

    function renderBrandsPage() {
      const grid = document.getElementById("brandsAtlasGrid");
      const meta = document.getElementById("brandsMetaCount");
      if (!grid || brandsRendered) return;

      const counts = ctx.brands.staticBrandCounts.game;
      const list = [...ctx.brands.modes.game.brands.values()]
        .filter(b => b.key !== U.unlabeledBrand)
        .map(b => ({
          key: b.key,
          zh: b.primary,
          en: b.secondary || b.primary,
          count: counts.get(b.key) || 0
        }))
        .sort((a, b) => b.count - a.count);

      if (meta) meta.textContent = `共 ${list.length} 家游戏厂牌 · 按收录载具数排序`;

      grid.innerHTML = list.map((b, i) => {
        const color = PALETTE[i % PALETTE.length];
        const warmCls = (i % PALETTE.length) >= 4 ? " is-warm" : "";
        const mark = ctx.runtime.emblem("game", b.key);
        const hasArt = mark.includes("has-art");
        const enLabel = U.escHtml(b.en.toUpperCase());
        return `<div class="marque-swatch" style="--si:${i}">
          <button type="button" class="marque-chip${warmCls}" style="--chip-color:${color}" data-bval="${U.escHtml(b.key)}">
            ${hasArt ? `<span class="marque-watermark" aria-hidden="true">${mark}</span>` : ""}
            <div class="marque-chip-center">${hasArt ? mark : `<strong class="marque-chip-mono">${enLabel}</strong>`}</div>
            <div class="marque-chip-foot"><span>${enLabel}</span><small>${b.count} 辆</small></div>
          </button>
          <div class="marque-meta-below"><span class="marque-meta-zh">${U.escHtml(b.zh)}</span><span class="marque-meta-real">${U.escHtml(b.en)}</span></div>
        </div>`;
      }).join("");

      grid.querySelectorAll(".marque-chip").forEach(chip => {
        chip.addEventListener("pointermove", e => {
          if (window.innerWidth <= 760 || ctx.reducedMotion.matches) return;
          const r = chip.getBoundingClientRect();
          chip.style.setProperty("--mx", `${(e.clientX - r.left).toFixed(1)}px`);
          chip.style.setProperty("--my", `${(e.clientY - r.top).toFixed(1)}px`);
          chip.style.setProperty("--px", (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
          chip.style.setProperty("--py", (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
        });
        chip.addEventListener("pointerleave", () => {
          chip.style.setProperty("--px", "0");
          chip.style.setProperty("--py", "0");
        });
        chip.addEventListener("click", () => {
          ctx.home?.transitionToView("lookup", { brandMode: "game", brandKey: chip.dataset.bval, resetFilters: true });
        });
      });

      brandsRendered = true;
    }

    function renderPrototypesPage() {
      const grid = document.getElementById("protoFullGrid");
      const meta = document.getElementById("protoMetaCount");
      if (!grid || prototypesRendered) return;

      const byBrand = new Map();
      ctx.vehicles.forEach(v => {
        (v.realBrandKeys || []).forEach(key => {
          if (!key || key === U.unlabeledBrand) return;
          if (!byBrand.has(key)) {
            byBrand.set(key, { key, count: 0, samples: [], minRmb: Infinity, maxRmb: -Infinity });
          }
          const entry = byBrand.get(key);
          entry.count++;
          const label = v.nameZh || v.nameEn;
          if (entry.samples.length < 3 && label && !entry.samples.includes(label)) entry.samples.push(label);
          if (v.realPriceMin != null && Number.isFinite(v.realPriceMin)) {
            if (v.realPriceMin < entry.minRmb) entry.minRmb = v.realPriceMin;
            const hi = v.realPriceMax != null && Number.isFinite(v.realPriceMax) ? v.realPriceMax : v.realPriceMin;
            if (hi > entry.maxRmb) entry.maxRmb = hi;
          }
        });
      });

      const list = [...byBrand.values()].sort((a, b) => b.count - a.count);
      if (meta) meta.textContent = `共 ${list.length} 家现实原型品牌 · 按收录原型数排序`;

      grid.innerHTML = list.map((b, i) => {
        const mark = ctx.runtime.emblem("real", b.key);
        const hasArt = mark.includes("has-art");
        const hasPrice = Number.isFinite(b.minRmb) && Number.isFinite(b.maxRmb);
        const minStr = fmtRmbNum(b.minRmb);
        const maxStr = fmtRmbNum(b.maxRmb);
        const rangeText = hasPrice ? (minStr === maxStr ? `现实参考 ¥${minStr}万` : `现实参考 ¥${minStr}万 – ¥${maxStr}万`) : "";
        return `<button type="button" class="real-archive-card" style="--si:${i}" data-rval="${U.escHtml(b.key)}">
          <div class="real-archive-logo">${hasArt ? mark : `<span class="real-archive-logo-text">${U.escHtml(b.key)}</span>`}</div>
          <div class="real-archive-body">
            <div class="real-archive-name">${U.escHtml(b.key)}</div>
            ${b.samples.length ? `<div class="real-archive-samples">代表载具：${U.escHtml(b.samples.join(" · "))}</div>` : ""}
            ${rangeText ? `<div class="real-archive-range">${U.escHtml(rangeText)}</div>` : ""}
          </div>
          <div class="real-archive-count"><strong>${b.count}</strong><span>辆原型</span></div>
        </button>`;
      }).join("");

      grid.querySelectorAll(".real-archive-card").forEach(btn => {
        btn.addEventListener("click", () => {
          ctx.home?.transitionToView("lookup", { brandMode: "real", brandKey: btn.dataset.rval, resetFilters: true });
        });
      });

      prototypesRendered = true;
    }

    async function loadModShops() {
      if (modShopsCache) return modShopsCache;
      const data = await U.loadData("./data/references.json?v=20261127d");
      modShopsCache = Array.isArray(data?.modShops) ? data.modShops : [];
      return modShopsCache;
    }

    function bindPostcardTilt(card) {
      if (!card || ctx.reducedMotion.matches) return;
      card.addEventListener("pointermove", e => {
        if (window.innerWidth <= 760) return;
        const r = card.getBoundingClientRect();
        card.classList.add("is-tilting");
        card.style.setProperty("--px", (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
        card.style.setProperty("--py", (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
      });
      card.addEventListener("pointerleave", () => {
        card.classList.remove("is-tilting");
        card.style.setProperty("--px", "0");
        card.style.setProperty("--py", "0");
      });
    }

    async function renderModshopsPage(county) {
      if (county) activeCounty = county;
      const pillsEl = document.getElementById("modshopCountyPills");
      const pcWrap = document.getElementById("modshopPagePostcard");
      const grid = document.getElementById("modshopDirectoryGrid");
      if (!pillsEl || !pcWrap || !grid) return;

      let allShops = [];
      try {
        allShops = await loadModShops();
      } catch {
        grid.innerHTML = `<p class="modshop-row-desc">改装工坊数据加载失败，请稍后重试。</p>`;
        return;
      }

      const counties = ["全部", ...new Set(allShops.map(s => s.county).filter(Boolean))];
      if (!counties.includes(activeCounty)) activeCounty = "全部";

      pillsEl.innerHTML = counties.map(c =>
        `<button type="button" class="sub-utab" data-county="${U.escHtml(c)}" aria-pressed="${activeCounty === c}">${U.escHtml(c)}</button>`
      ).join("");
      pillsEl.querySelectorAll("button").forEach(btn => {
        btn.addEventListener("click", () => renderModshopsPage(btn.dataset.county));
      });

      const pcMatch = COUNTY_POSTCARDS[activeCounty] || COUNTY_POSTCARDS["全部"];
      pcWrap.innerHTML = `<div class="modshop-pc-card" id="modshopPcCard">
        <div class="official-pc-frame"><img src="${pcMatch.img}" alt="${U.escHtml(pcMatch.title)}"></div>
        <div><div class="official-pc-title" style="margin-top:4px;">${U.escHtml(pcMatch.title)}</div><div class="official-pc-sub">${U.escHtml(pcMatch.sub)}</div></div>
      </div>`;
      bindPostcardTilt(document.getElementById("modshopPcCard"));

      const shops = activeCounty === "全部" ? allShops : allShops.filter(s => s.county === activeCounty);
      grid.innerHTML = shops.map((s, i) => {
        const cars = ctx.vehicles.filter(v => v.domain === s.domain).slice(0, 5);
        const isUlt = String(s.edition || "").includes("终极版");
        return `<article class="modshop-ledger-row" style="--si:${i}">
          <div class="modshop-row-head">
            <span class="modshop-row-title">${U.escHtml(s.name)}${isUlt ? `<span class="modshop-ult-tag">终极版</span>` : ""}</span>
            <span class="modshop-row-domain">${U.escHtml(s.county)} · ${U.escHtml(s.domain)}</span>
          </div>
          <p class="modshop-row-desc">${U.escHtml(s.desc)}</p>
          ${cars.length ? `<div class="modshop-row-cars">${cars.map(c => `<button type="button" class="modshop-car-link" data-shop-car="${U.escHtml(c.id)}">${U.escHtml(c.nameZh || c.nameEn)}</button>`).join("")}</div>` : ""}
        </article>`;
      }).join("");

      grid.querySelectorAll(".modshop-car-link").forEach(btn => {
        btn.addEventListener("click", () => {
          ctx.home?.transitionToView("lookup", { openCarId: btn.dataset.shopCar, resetFilters: true });
        });
      });
    }

    return {
      renderBrandsPage,
      renderPrototypesPage,
      renderModshopsPage
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createAtlasModule = createAtlasModule;
})();

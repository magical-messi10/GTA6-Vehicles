"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  const PALETTE = ["#4c5fca", "#813dbb", "#cc46a0", "#f76685", "#ff885f", "#ffa948"];

  const COUNTY_POSTCARDS = {
    "全部": { img: "assets/site/home/pc_mount_kalaga.webp", title: "MOUNT KALAGA · 全州索引", sub: "莱昂尼达全境 · 按郡查找改装工坊" },
    "罪恶戴尔郡": { img: "assets/site/home/pc_vice_city.webp", title: "VICE CITY · 罪恶戴尔郡", sub: "罪恶城改车王 / 欧式汽车坊 / 百轮炸街等 7 家工坊" },
    "马里亚纳郡": { img: "assets/site/home/pc_leonida_keys.webp", title: "LEONIDA KEYS · 马里亚纳郡", sub: "海岸汽车护理 / 卡普里经典" },
    "凯莉郡": { img: "assets/site/home/pc_grassrivers.webp", title: "GRASSRIVERS · 凯莉郡", sub: "荒原越野 / 泥改铺 / 惠斯勒车业" },
    "伦纳德郡": { img: "assets/site/home/pc_port_gellhorn.webp", title: "PORT GELLHORN · 伦纳德郡", sub: "独眼威利汽车店（终极版专属）" },
    "鲁莫科斯郡": { img: "assets/site/home/pc_ambrosia.webp", title: "AMBROSIA · 鲁莫科斯郡", sub: "莱德福德摩托车改装店" }
  };

  function createAtlasModule(ctx) {
    const U = GTA_APP.utils;
    let shopCarsByDomain;
    let activeCounty = "全部";
    let brandsRendered = false;
    let prototypesRendered = false;
    let renderedCounty, renderedReduced;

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
        const swatch = i % PALETTE.length;
        const color = PALETTE[swatch];
        const toneClass = swatch >= 3 ? " is-warm" : swatch === 2 ? " is-flamingo" : "";
        const mark = ctx.runtime.emblem("game", b.key);
        const hasArt = mark.includes("has-art");
        const enLabel = U.escHtml(b.en.toUpperCase());
        const hasTranslation = b.zh.trim().toUpperCase() !== b.en.trim().toUpperCase();
        const name = hasTranslation ? b.zh + " · " + b.en : b.en;
        return `<div class="marque-swatch" style="--si:${i}">
          <button type="button" class="marque-chip${toneClass}" style="--chip-color:${color}" data-bval="${U.escHtml(b.key)}" aria-label="在速查中筛选 ${U.escHtml(name)}，${b.count} 辆">
            <div class="marque-chip-center">${hasArt ? mark : `<strong class="marque-chip-mono">${enLabel}</strong>`}</div>
            <div class="marque-chip-foot">${hasArt ? `<span>${enLabel}</span>` : ""}</div>
          </button>
          <div class="marque-meta-below"><span class="marque-meta-zh">${U.escHtml(b.zh)}</span><small>${b.count} 辆</small></div>
        </div>`;
      }).join("");

      grid.querySelectorAll(".marque-chip").forEach(chip => {
        chip.addEventListener("click", () => {
          ctx.home?.transitionToView("lookup", { brandMode: "game", brandKey: chip.dataset.bval, resetFilters: true });
        });
      });

      brandsRendered = true;
    }

    function renderPrototypesPage() {
      const grid = document.getElementById("protoFullGrid");
      const meta = document.getElementById("protoMetaCount");
      const search = document.getElementById("protoBrandSearch");
      const empty = document.getElementById("protoSearchEmpty");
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
          if (entry.samples.length < 2 && label && !entry.samples.includes(label)) entry.samples.push(label);
          if (v.realPriceMin != null && Number.isFinite(v.realPriceMin)) {
            if (v.realPriceMin < entry.minRmb) entry.minRmb = v.realPriceMin;
            const hi = v.realPriceMax != null && Number.isFinite(v.realPriceMax) ? v.realPriceMax : v.realPriceMin;
            if (hi > entry.maxRmb) entry.maxRmb = hi;
          }
        });
      });

      const list = [...byBrand.values()].sort((a, b) => b.count - a.count);
      grid.innerHTML = list.map((b, i) => {
        const mark = ctx.runtime.emblem("real", b.key);
        const alias = ctx.brands.modes.real.brands.get(b.key)?.secondary;
        const hasArt = mark.includes("has-art");
        const hasPrice = Number.isFinite(b.minRmb) && Number.isFinite(b.maxRmb);
        const minStr = fmtRmbNum(b.minRmb);
        const maxStr = fmtRmbNum(b.maxRmb);
        const rangeText = hasPrice ? (minStr === maxStr ? `现实参考 ¥${minStr}万` : `现实参考 ¥${minStr}万 – ¥${maxStr}万`) : "";
        return `<button type="button" class="real-archive-card${hasArt ? "" : " is-no-logo"}" style="--si:${i}" data-rval="${U.escHtml(b.key)}">
          ${hasArt ? `<div class="real-archive-logo">${mark}</div>` : ""}
          <div class="real-archive-body">
            <div class="real-archive-name">${U.escHtml(b.key)}${alias && alias.toLowerCase() !== b.key.toLowerCase() ? ` <span>${U.escHtml(alias)}</span>` : ""}</div>
            ${b.samples.length ? `<div class="real-archive-samples">
              <span>代表载具</span>
              <span class="real-archive-models">${b.samples.map(name => `<span>${U.escHtml(name)}</span>`).join(" ")}</span>
            </div>` : ""}
            ${rangeText ? `<div class="real-archive-range">${U.escHtml(rangeText)}</div>` : ""}
          </div>
          <div class="real-archive-count"><strong>${b.count}</strong><span>辆原型</span></div>
        </button>`;
      }).join("");

      const cards = [...grid.querySelectorAll(".real-archive-card")];
      const searchable = list.map(b => {
        const brand = ctx.brands.modes.real.brands.get(b.key);
        return [b.key, brand?.primary, brand?.secondary, ...b.samples].filter(Boolean).join(" ").normalize("NFKC").toLowerCase();
      });
      let lastCommittedQuery, composingBrand = false;
      const filterBrands = () => {
        const query = search.value.normalize("NFKC").trim().toLowerCase();
        if (query === lastCommittedQuery) return;
        lastCommittedQuery = query;
        const terms = query.split(/\s+/).filter(Boolean);
        grid.classList.toggle("is-filtered", terms.length > 0);
        let visible = 0;
        cards.forEach((btn, i) => {
          const hidden = !terms.every(term => searchable[i].includes(term));
          if (btn.hidden !== hidden) btn.hidden = hidden;
          if (!hidden) visible++;
        });
        const label = terms.length
          ? `${visible} / ${list.length} 家现实原型品牌`
          : `共 ${list.length} 家现实原型品牌 · 按收录原型数排序`;
        if (meta.textContent !== label) meta.textContent = label;
        if (empty.hidden !== (visible > 0)) empty.hidden = visible > 0;
      };
      search.addEventListener("compositionstart", () => { composingBrand = true; });
      search.addEventListener("compositionend", () => {
        composingBrand = false;
        filterBrands();
      });
      search.addEventListener("input", event => {
        if (!composingBrand && !event.isComposing) filterBrands();
      });
      search.addEventListener("blur", () => { composingBrand = false; });
      filterBrands();
      cards.forEach(btn => {
        btn.addEventListener("click", () => {
          ctx.home?.transitionToView("lookup", { brandMode: "real", brandKey: btn.dataset.rval, resetFilters: true });
        });
      });

      prototypesRendered = true;
    }

    function bindPostcardTilt(card) {
      if (!card || ctx.reducedMotion.matches) return;
      let raf = 0;
      let x = 0, y = 0;
      card.addEventListener("pointermove", e => {
        if (window.innerWidth <= 760 || ctx.reducedMotion.matches) return;
        x = e.clientX;
        y = e.clientY;
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          if (!card.isConnected || ctx.reducedMotion.matches) return;
          const r = card.getBoundingClientRect();
          card.classList.add("is-tilting");
          card.style.setProperty("--px", (((x - r.left) / r.width - 0.5) * 2).toFixed(3));
          card.style.setProperty("--py", (((y - r.top) / r.height - 0.5) * 2).toFixed(3));
        });
      });
      card.addEventListener("pointerleave", () => {
        cancelAnimationFrame(raf);
        raf = 0;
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
        const data = await U.loadReferences();
        allShops = Array.isArray(data?.modShops) ? data.modShops : [];
      } catch {
        grid.innerHTML = `<p class="modshop-row-desc">改装工坊数据加载失败，请稍后重试。</p>`;
        return;
      }

      const counties = ["全部", ...new Set(allShops.map(s => s.county).filter(Boolean))];
      if (renderedCounty === activeCounty && renderedReduced === ctx.reducedMotion.matches) return;
      if (!counties.includes(activeCounty)) activeCounty = "全部";

      if (!pillsEl.hasChildNodes()) {
        pillsEl.innerHTML = counties.map(c =>
          `<button type="button" class="sub-utab" data-county="${U.escHtml(c)}">${U.escHtml(c)}</button>`
        ).join("");
        pillsEl.addEventListener("click", event => {
          const button = event.target.closest("button[data-county]");
          if (button && button.dataset.county !== activeCounty) renderModshopsPage(button.dataset.county);
        });
      }
      pillsEl.querySelectorAll("button").forEach(btn => {
        btn.setAttribute("aria-pressed", String(btn.dataset.county === activeCounty));
      });

      const pcMatch = COUNTY_POSTCARDS[activeCounty] || COUNTY_POSTCARDS["全部"];
      const shops = activeCounty === "全部" ? allShops : allShops.filter(s => s.county === activeCounty);
      if (!shopCarsByDomain) {
        shopCarsByDomain = new Map();
        for (const car of ctx.vehicles) {
          if (!shopCarsByDomain.has(car.domain)) shopCarsByDomain.set(car.domain, []);
          const cars = shopCarsByDomain.get(car.domain);
          if (cars.length < 5) cars.push(car);
        }
      }
      const featured = shops.map(shop => ({ shop, cars: shopCarsByDomain.get(shop.domain) || [] }));
      const hint = featured.some(({ cars }) => cars.length)
        ? "选择车型标签可打开车辆详情。"
        : "当前地区暂无已关联的代表车型。";
      pcWrap.innerHTML = `<div class="modshop-pc-card" id="modshopPcCard">
        <div class="official-pc-frame"><img src="${pcMatch.img}" alt=""></div>
        <div><div class="official-pc-title">${U.escHtml(pcMatch.title)}</div><div class="official-pc-sub">${U.escHtml(pcMatch.sub)}</div></div>
      </div>
      <div class="modshop-county-summary">
        <p role="status"><strong>${shops.length}</strong> 家改装工坊</p>
        <p>${hint}</p>
      </div>`;
      bindPostcardTilt(document.getElementById("modshopPcCard"));

      grid.innerHTML = featured.map(({ shop: s, cars }, i) => {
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

      if (renderedCounty === undefined) grid.addEventListener("click", event => {
        const button = event.target.closest("[data-shop-car]");
        if (button) ctx.home?.transitionToView("lookup", { openCarId: button.dataset.shopCar, resetFilters: true });
      });
      renderedCounty = activeCounty;
      renderedReduced = ctx.reducedMotion.matches;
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

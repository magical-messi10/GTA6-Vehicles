"use strict";

(function () {
  const GTA_APP = window.GTA_APP;

  function createGarageModule(ctx) {
    const U = GTA_APP.utils;
    const root = document.getElementById("garageView");
    const contents = document.getElementById("garageContents");
    const title = document.getElementById("garageTitle");
    const summary = document.getElementById("garageSummary");
    const scroller = document.getElementById("appScroll");
    const snapshotKey = "vice.lookup-return";
    let lookup;
    let detailId;
    let rendered = "";

    const favorites = () => ctx.vehicles.filter(vehicle => U.isFavorite(ctx.state.garage[vehicle.id]));
    const comparison = () => ctx.state.compareIds.map(id => ctx.runtime.VEHICLE_MAP[id]).filter(Boolean);
    const list = () => [...new Set([...favorites(), ...comparison()])];

    function formatTotalEstimate(saved) {
      let sum = 0;
      let priced = 0;
      for (const v of saved) {
        if (typeof v.realPriceMin === "number" && Number.isFinite(v.realPriceMin)) {
          sum += v.realPriceMin;
          priced++;
        }
      }
      if (!priced) return "—";
      const rounded = Number(sum.toFixed(2)).toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
      return rounded + " 万";
    }

    function favoriteCardMarkup(vehicle, inCompare) {
      const id = U.escHtml(vehicle.id);
      const name = U.vehicleNameMarkup(vehicle.nameZh || vehicle.nameEn);
      const plainName = U.escHtml(U.vehicleDisplayName(vehicle));
      const photo = ctx.catalog.getVehicleThumbnail(vehicle);
      const emblem = ctx.runtime.emblem("game", vehicle.gameBrandKey);
      const imgCls = [photo?.transparent ? "vehicle-mini-cutout" : "", photo?.preserve ? "photo-contain" : "", photo?.studio ? "is-studio" : ""].filter(Boolean).join(" ");
      const asset = photo ? '<img src="' + U.escHtml(photo.src) + '" alt="" width="' + photo.width +
        '" height="' + photo.height + '"' + (imgCls ? ' class="' + imgCls + '"' : "") + ' loading="lazy" decoding="async">' : "";
      const prototype = U.displayPrototype(vehicle) || "原型未知";
      const clsText = U.vehicleClassification(vehicle) || "未分类";
      const priceText = U.fmtRealPrice(vehicle) || "暂无报价";
      const compareLabel = inCompare ? "已在对比" : "加入对比";
      const compareGlyph = inCompare ? U.compareSelectedGlyph : U.compareGlyph;
      return '<article class="garage-card" data-garage-card-id="' + id + '">' +
        '<button type="button" class="garage-card-main" data-garage-open="' + id + '">' +
          '<span class="garage-art">' + asset + '<span class="garage-art-fallback" aria-hidden="true">' + emblem + '</span></span>' +
          '<span class="garage-card-body">' +
            '<span class="garage-card-title">' + emblem + '<strong>' + name + '</strong></span>' +
            '<span class="garage-card-proto">' + U.escHtml(prototype) + '</span>' +
            '<span class="garage-card-meta"><span>' + U.escHtml(clsText) + '</span><strong>' + U.escHtml(priceText) + '</strong></span>' +
          '</span>' +
        '</button>' +
        '<div class="garage-card-actions">' +
          '<button type="button" class="garage-card-compare" data-garage-toggle-compare="' + id + '" aria-pressed="' + inCompare + '">' +
            compareGlyph + '<span>' + compareLabel + '</span>' +
          '</button>' +
          '<button type="button" class="garage-remove" data-garage-remove="favorite" data-vehicle="' + id +
          '" aria-label="取消收藏 ' + plainName + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>' +
        '</div>' +
      '</article>';
    }

    function compareSlotMarkup(vehicle, index) {
      const num = "0" + (index + 1);
      if (!vehicle) {
        return '<button type="button" class="garage-slot garage-slot-empty" data-garage-compare>' +
          '<span class="garage-slot-index">' + num + '</span>' +
          '<span class="garage-slot-hint">空槽位 · 点击选车</span>' +
        '</button>';
      }
      const id = U.escHtml(vehicle.id);
      const name = U.vehicleNameMarkup(vehicle.nameZh || vehicle.nameEn);
      const plainName = U.escHtml(U.vehicleDisplayName(vehicle));
      const photo = ctx.catalog.getVehicleThumbnail(vehicle);
      const emblem = ctx.runtime.emblem("game", vehicle.gameBrandKey);
      const asset = photo ? '<img src="' + U.escHtml(photo.src) + '" alt="" width="' + photo.width +
        '" height="' + photo.height + '"' + (photo.transparent ? ' class="vehicle-mini-cutout"' : '') + ' loading="lazy" decoding="async">' : "";
      const sub = U.fmtRealPrice(vehicle) || U.displayPrototype(vehicle) || U.vehicleClassification(vehicle) || "";
      return '<div class="garage-slot garage-slot-filled">' +
        '<span class="garage-slot-index">' + num + '</span>' +
        '<button type="button" class="garage-slot-car" data-garage-open="' + id + '">' +
          '<span class="garage-slot-thumb">' + asset + '<span class="garage-art-fallback" aria-hidden="true">' + emblem + '</span></span>' +
          '<span class="garage-slot-copy"><strong>' + name + '</strong>' + (sub ? '<small>' + U.escHtml(sub) + '</small>' : "") + '</span>' +
        '</button>' +
        '<button type="button" class="garage-remove" data-garage-remove="compare" data-vehicle="' + id +
        '" aria-label="移出对比 ' + plainName + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>' +
      '</div>';
    }

    function render() {
      if (root.hidden) return;
      const saved = favorites();
      const selected = comparison();
      const signature = [JSON.stringify(saved.map(v => v.id)), JSON.stringify(selected.map(v => v.id))];
      const sameFavorites = rendered?.[0] === signature[0];
      const sameCompare = rendered?.[1] === signature[1];
      if (sameFavorites && sameCompare) return;
      rendered = signature;
      if (summary) {
        const values = [String(saved.length), selected.length + " / 4", formatTotalEstimate(saved)];
        const existingStats = summary.querySelectorAll(".garage-stat strong");
        if (existingStats.length === 3 && ctx.motion?.rollText) {
          values.forEach((val, idx) => ctx.motion.rollText(existingStats[idx], val));
        } else {
          summary.innerHTML =
            '<div class="garage-stat"><span>收藏车辆</span><strong>' + values[0] + '</strong></div>' +
            '<button type="button" class="garage-stat garage-stat-action" data-garage-compare><span>对比槽位</span><strong>' + values[1] + '</strong></button>' +
            '<div class="garage-stat"><span>参考总估值</span><strong>' + U.escHtml(values[2]) + '</strong></div>';
        }
      }
      const prevCards = rendered && !ctx.reducedMotion?.matches && ctx.motion?.captureFlip
        ? ctx.motion.captureFlip(contents.querySelectorAll(".garage-card"), {
            keyOf: el => el.dataset.garageCardId,
            viewportEl: scroller,
            maxItems: 24
          })
        : null;
      const focused = contents.contains(document.activeElement) && document.activeElement;
      const compareSet = new Set(selected.map(v => v.id));
      const oldGrid = saved.length ? contents.querySelector(".garage-favorite-grid") : null;
      const leftBody = oldGrid ? "" : saved.length
        ? '<div class="garage-favorite-grid">' + saved.map(v => favoriteCardMarkup(v, compareSet.has(v.id))).join("") + '</div>'
        : '<div class="garage-empty">' +
            '<svg class="garage-empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1V21l-6-4-6 4z"/></svg>' +
            '<div><h3>还没有收藏车辆</h3><p>在速查页打开任意车辆详情并点击书签图标，车辆就会收录到你的个人车库。</p>' +
            '<a class="garage-primary" href="#lookup" data-garage-return>去速查选车</a></div>' +
          '</div>';
      const left = '<section class="garage-favorites" aria-labelledby="garageFavoritesTitle">' +
        '<div class="garage-section-head"><h2 id="garageFavoritesTitle">收藏车辆 <span class="garage-section-count">' + saved.length + '</span></h2></div>' +
        leftBody +
      '</section>';
      const slots = Array.from({ length: 4 }, (_, i) => compareSlotMarkup(selected[i] || null, i)).join("");
      const ctaLabel = selected.length >= 2
        ? "开始同屏对比 (" + selected.length + " 辆)"
        : selected.length === 1
          ? "再选 1 辆即可对比"
          : "选择对比车辆";
      const right = '<aside class="garage-comparison" aria-labelledby="garageCompareTitle">' +
        '<div class="garage-section-head">' +
          '<h2 id="garageCompareTitle">对比工作台 <span class="garage-section-count">' + selected.length + ' / 4</span></h2>' +
          (selected.length ? '<button type="button" class="garage-clear-btn" data-garage-clear-compare>清空</button>' : "") +
        '</div>' +
        '<div class="garage-slots">' + slots + '</div>' +
        '<button type="button" class="garage-compare-cta' + (selected.length >= 2 ? " is-ready" : "") + '" data-garage-compare>' + ctaLabel + '</button>' +
        (selected.length < 2 ? '<p class="garage-compare-note">支持同时对比最多 4 辆载具的性能、评级与参考价</p>' : "") +
      '</aside>';
      if (oldGrid) {
        const tiles = new Map(Array.from(oldGrid.children, node => [node.dataset.garageCardId, node]));
        const wanted = new Set(saved.map(vehicle => vehicle.id));
        for (const [id, node] of tiles) if (!wanted.has(id)) node.remove();
        let cursor = oldGrid.firstElementChild;
        for (const vehicle of saved) {
          let tile = tiles.get(vehicle.id);
          const selected = compareSet.has(vehicle.id);
          if (!tile) {
            const template = document.createElement("template");
            template.innerHTML = favoriteCardMarkup(vehicle, selected);
            tile = template.content.firstElementChild;
          } else {
            const button = tile.querySelector(".garage-card-compare");
            if (button.getAttribute("aria-pressed") !== String(selected)) {
              button.setAttribute("aria-pressed", String(selected));
              button.innerHTML = (selected ? U.compareSelectedGlyph : U.compareGlyph) +
                (selected ? "<span>已在对比</span>" : "<span>加入对比</span>");
            }
          }
          if (tile === cursor) cursor = cursor.nextElementSibling;
          else oldGrid.insertBefore(tile, cursor);
        }
        const count = String(saved.length);
        const savedCount = contents.querySelector("#garageFavoritesTitle .garage-section-count");
        if (savedCount.textContent !== count) savedCount.textContent = count;
        if (!sameCompare) contents.querySelector(".garage-comparison").outerHTML = right;
      } else {
        contents.innerHTML = '<div class="garage-columns">' + left + right + "</div>";
      }
      if (prevCards?.size && ctx.motion?.playFlip) {
        ctx.motion.playFlip(contents.querySelectorAll(".garage-card"), prevCards, {
          keyOf: el => el.dataset.garageCardId,
          duration: 280
        });
      }
      if (focused && focused !== document.activeElement) {
        const target = focused.dataset.garageOpen
          ? contents.querySelector('[data-garage-open="' + CSS.escape(focused.dataset.garageOpen) + '"]')
          : focused.dataset.garageToggleCompare
            ? contents.querySelector('[data-garage-toggle-compare="' + CSS.escape(focused.dataset.garageToggleCompare) + '"]')
            : focused.hasAttribute("data-garage-compare")
              ? contents.querySelector("[data-garage-compare]")
              : null;
        (target || title).focus({ preventScroll: true });
      }
    }

    function enter(previous) {
      if (previous === "lookup" && location.hash !== "#garage") {
        lookup = {
          url: location.search, top: scroller.scrollTop,
          vehicle: ctx.drawer.isDesktopInspectorClosed() ? null : ctx.state.activeDrawerId,
          drawerTop: document.getElementById("drawerBody").scrollTop
        };
        try { sessionStorage.setItem(snapshotKey, JSON.stringify(lookup)); } catch {}
      } else if (!lookup) {
        try { lookup = JSON.parse(sessionStorage.getItem(snapshotKey)); } catch {}
        if (lookup?.url !== location.search) lookup = null;
      }
      root.hidden = false;
      ctx.drawer.setDesktopInspectorOpen(false);
      ctx.state.activeDrawerId = null;
      root.inert = false;
      rendered = "";
      render();
      scroller.scrollTop = 0;
    }

    function leave() {
      if (ctx.overlays.getOpenLayer()) ctx.overlays.closeOverlay();
      ctx.drawer.setDesktopInspectorOpen(false);
      ctx.state.activeDrawerId = null;
      root.hidden = true;
    }

    let returnMotion;
    function restoreLookup() {
      ctx.renderMain({ reason: "garage-return" });
      if (lookup?.vehicle && ctx.desktopWorkbench.matches && ctx.runtime.VEHICLE_MAP[lookup.vehicle]) {
        ctx.drawer.openDrawer(lookup.vehicle, null, { force: true });
        document.getElementById("drawerBody").scrollTop = lookup.drawerTop || 0;
      }
      scroller.scrollTop = lookup?.top || 0;
      ctx.syncLookupLayout?.();
      returnMotion?.cancel();
      if (!ctx.reducedMotion.matches) {
        const catalog = document.getElementById("appMain");
        const first = catalog.getBoundingClientRect();
        const viewport = scroller.getBoundingClientRect();
        const top = Math.max(0, viewport.top - first.top);
        const bottom = Math.max(0, first.bottom - viewport.bottom);
        const inset = (x) => `inset(${top + x}px 0 ${bottom}px)`;
        returnMotion = catalog.animate([
          { clipPath: inset(12), opacity: .58 },
          { clipPath: inset(0), opacity: 1 }
        ], { duration: 210, easing: "cubic-bezier(.16,1,.3,1)" });
      }
      const trigger = document.getElementById("personalTrigger");
      (trigger.getClientRects().length ? trigger : document.getElementById("siteMenuTrigger")).focus({ preventScroll: true });
    }

    function restoreDetailFocus() {
      const button = detailId && contents.querySelector('[data-garage-open="' + CSS.escape(detailId) + '"]');
      (button || title).focus({ preventScroll: true });
    }

    function bind() {
      const menu = document.getElementById("personalDrawer");
      for (const link of document.querySelectorAll("[data-open-garage]")) link.addEventListener("click", event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (menu.open) menu.close();
        ctx.home.transitionToView("garage");
      });
      root.addEventListener("click", event => {
        const target = event.target.closest("button, a");
        if (!target) return;
        if (target.hasAttribute("data-garage-return")) {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          if (history.state?.fromLookup) history.back();
          else ctx.home.transitionToView("lookup");
        } else if (target.dataset.garageOpen) {
          detailId = target.dataset.garageOpen;
          ctx.drawer.openDrawer(detailId, target);
        } else if (target.dataset.garageRemove === "favorite") {
          ctx.runtime.updatePersonalRecord(target.dataset.vehicle, { favorite: false });
          ctx.catalog.syncGarageBadge(target.dataset.vehicle);
          if (ctx.state.activeDrawerId) ctx.drawer.updateFavoriteButton();
          ctx.runtime.syncFavoriteCount();
        } else if (target.dataset.garageToggleCompare) {
          ctx.compare.toggleCompare(target.dataset.garageToggleCompare);
        } else if (target.hasAttribute("data-garage-clear-compare")) {
          ctx.compare.clearAll();
        } else if (target.dataset.garageRemove === "compare") {
          ctx.compare.toggleCompare(target.dataset.vehicle);
        } else if (target.hasAttribute("data-garage-compare")) {
          ctx.compare.openCompareModal(target);
        }
      });
      let garageWarmTimer = 0;
      contents.addEventListener("pointerover", event => {
        if (event.pointerType === "touch") return;
        const trigger = event.target.closest("[data-garage-open]");
        if (!trigger || (event.relatedTarget && trigger.contains(event.relatedTarget))) return;
        clearTimeout(garageWarmTimer);
        garageWarmTimer = setTimeout(() => ctx.drawer.warmVehiclePhoto?.(trigger.dataset.garageOpen), 45);
      });
      contents.addEventListener("pointerout", event => {
        const trigger = event.target.closest("[data-garage-open]");
        if (trigger && (!event.relatedTarget || !trigger.contains(event.relatedTarget))) clearTimeout(garageWarmTimer);
      });
      contents.addEventListener("pointerdown", event => {
        clearTimeout(garageWarmTimer);
        const id = event.target.closest("[data-garage-open]")?.dataset.garageOpen;
        if (id) ctx.drawer.warmVehiclePhoto?.(id);
      }, { passive: true });
      contents.addEventListener("focusin", event => {
        const id = event.target.closest("[data-garage-open]")?.dataset.garageOpen;
        if (id) ctx.drawer.warmVehiclePhoto?.(id);
      });
      contents.addEventListener("error", event => {
        if (event.target.matches(".garage-art img, .garage-slot-thumb img")) event.target.hidden = true;
      }, true);
      window.addEventListener("storage", event => {
        if (event.storageArea !== localStorage) return;
        if ((!event.key || event.key === U.GARAGE_STORAGE_KEY) && !ctx.runtime.isGarageSavePending()) {
          ctx.state.garage = U.loadGarage(ctx.state.garage);
          if (ctx.state.activeDrawerId) ctx.drawer.updateFavoriteButton();
          if (root.hidden) ctx.renderMain();
          else render();
        }
        if (!event.key || event.key === U.COMPARE_STORAGE_KEY) {
          const { ids, baselineId } = ctx.runtime.loadCompare();
          ctx.state.compareIds = ids;
          ctx.state.baselineId = baselineId;
          ctx.compare.syncComparison({ save: false });
        }
      });
    }

    return { bind, enter, leave, restoreLookup, restoreDetailFocus, list, render, isActive: () => !root.hidden };
  }

  GTA_APP.modules.createGarageModule = createGarageModule;
})();

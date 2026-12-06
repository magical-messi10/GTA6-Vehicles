"use strict";

(function () {
  const GTA_APP = window.GTA_APP;

  function createGarageModule(ctx) {
    const U = GTA_APP.utils;
    const root = document.getElementById("garageView");
    const contents = document.getElementById("garageContents");
    const title = document.getElementById("garageTitle");
    const scroller = document.getElementById("appScroll");
    const snapshotKey = "vice.lookup-return";
    let lookup;
    let detailId;
    let rendered = "";

    const favorites = () => ctx.vehicles.filter(vehicle => U.isFavorite(ctx.state.garage[vehicle.id]));
    const comparison = () => ctx.state.compareIds.map(id => ctx.runtime.VEHICLE_MAP[id]).filter(Boolean);
    const list = () => [...new Set([...favorites(), ...comparison()])];

    function vehicleMarkup(vehicle, section, lead = false) {
      const id = U.escHtml(vehicle.id);
      const name = U.vehicleNameMarkup(vehicle.nameZh || vehicle.nameEn);
      const plainName = U.escHtml(U.vehicleDisplayName(vehicle));
      const photo = ctx.catalog.getVehiclePhoto(vehicle);
      const emblem = ctx.runtime.emblem("game", vehicle.gameBrandKey);
      const asset = photo ? '<img src="' + U.escHtml(photo.thumb || photo.src) + '" alt="" width="' + photo.width +
        '" height="' + photo.height + '" loading="lazy" decoding="async">' : "";
      const prototype = U.displayPrototype(vehicle);
      const meta = section === "favorite" && prototype ? '<small>' + U.escHtml(prototype) + '</small>' : "";
      const action = section === "favorite" ? "取消收藏" : "移出对比";
      return '<article class="garage-vehicle' + (lead ? ' garage-vehicle-lead' : '') + '">' +
        '<button type="button" class="garage-car" data-garage-open="' + id + '"><span class="garage-art">' + asset +
        '<span class="garage-art-fallback" aria-hidden="true">' + emblem + '</span></span>' +
        '<span class="garage-car-copy"><strong>' + name + '</strong>' + meta + '</span></button>' +
        '<button type="button" class="garage-remove" data-garage-remove="' + section + '" data-vehicle="' + id +
        '" aria-label="' + action + ' ' + plainName + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></article>';
    }

    function render() {
      if (root.hidden) return;
      const saved = favorites();
      const selected = comparison();
      const signature = JSON.stringify([saved.map(v => v.id), selected.map(v => v.id)]);
      if (signature === rendered) return;
      rendered = signature;
      const focused = contents.contains(document.activeElement) && document.activeElement;
      const left = saved.length ? '<section class="garage-favorites" aria-labelledby="garageFavoritesTitle"><h2 id="garageFavoritesTitle">收藏车辆</h2>' +
        '<div class="garage-favorite-list">' + saved.map((v, i) => vehicleMarkup(v, "favorite", i === 0)).join("") + '</div></section>' : "";
      const right = selected.length ? '<section class="garage-comparison" aria-labelledby="garageCompareTitle"><div class="garage-section-head">' +
        '<h2 id="garageCompareTitle">当前对比</h2><button type="button" data-garage-compare>' + (selected.length > 1 ? "继续对比" : "添加对比车辆") +
        '</button></div><div class="garage-compare-grid">' + selected.map(v => vehicleMarkup(v, "compare")).join("") + '</div></section>' : "";
      const empty = !saved.length && !selected.length ? '<div class="garage-empty"><span aria-hidden="true">☆</span><div><h2>还没有收藏车辆</h2>' +
        '<p>收藏的车辆会出现在这里。</p><a class="garage-primary" href="#lookup" data-garage-return>去查车</a></div></div>' : "";
      contents.innerHTML = '<div class="garage-columns' + (saved.length && selected.length ? ' garage-columns-split' : '') + '">' +
        left + right + empty + '</div>' + (!selected.length ? '<button class="garage-choose" type="button" data-garage-compare>选择对比车辆</button>' : "");
      if (focused) {
        const target = focused.dataset.garageOpen
          ? contents.querySelector('[data-garage-open="' + CSS.escape(focused.dataset.garageOpen) + '"]')
          : focused.hasAttribute("data-garage-compare") ? contents.querySelector("[data-garage-compare]") : null;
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

    function restoreLookup() {
      ctx.renderMain({ reason: "garage-return" });
      if (lookup?.vehicle && ctx.desktopWorkbench.matches && ctx.runtime.VEHICLE_MAP[lookup.vehicle]) {
        ctx.drawer.openDrawer(lookup.vehicle, null, { force: true });
        document.getElementById("drawerBody").scrollTop = lookup.drawerTop || 0;
      }
      scroller.scrollTop = lookup?.top || 0;
      ctx.syncLookupLayout?.();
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
        } else if (target.dataset.garageRemove === "compare") {
          ctx.compare.toggleCompare(target.dataset.vehicle);
        } else if (target.hasAttribute("data-garage-compare")) {
          ctx.compare.openCompareModal(target);
        }
      });
      contents.addEventListener("error", event => {
        if (event.target.matches(".garage-art img")) event.target.hidden = true;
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

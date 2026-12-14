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
    const count = document.getElementById("garageCount");
    const brandCount = document.getElementById("garageBrandCount");
    const estimate = document.getElementById("garageEstimate");

    const list = () => ctx.vehicles.filter(vehicle => U.isFavorite(ctx.state.garage[vehicle.id]));

    // Keep the original card, button and caption so focus, detail paging and
    // the existing card transitions survive a one-to-many collection change.
    const failedGalleries = new Set();
    const typeMeasure = document.createElement("canvas").getContext("2d");
    function fitDisplayType(label, text, maxSize, width) {
      if (!text || !typeMeasure) return;
      typeMeasure.font = '800 100px "Barlow Condensed"';
      const length = typeMeasure.measureText(text.toUpperCase()).width;
      label.style.setProperty("--display-size", Math.min(maxSize, 100 * width / length).toFixed(2) + "cqw");
    }

    // Sample the painted body, skipping transparent pixels, tyres and glare.
    // Only local poster cutouts are sampled. Reuse the result across grid rebuilds.
    const tones = new Map();
    let sampler;
    function tonePoster(img, art) {
      if (img.parentNode !== art) return;
      const key = img.src;
      if (!tones.has(key)) {
        if (!sampler) {
          const canvas = document.createElement("canvas");
          canvas.width = 24;
          canvas.height = 16;
          sampler = canvas.getContext("2d", { willReadFrequently: true });
        }
        if (!sampler) return;
        let data;
        try {
          sampler.clearRect(0, 0, 24, 16);
          sampler.drawImage(img, 0, 0, 24, 16);
          data = sampler.getImageData(4, 5, 16, 6).data;
        } catch {
          // File previews or cross-origin images may disallow pixel reads.
          sampler = null;
          return;
        }
        let r = 0, g = 0, b = 0, weight = 0;
        for (let i = 0; i < data.length; i += 4) {
          const high = Math.max(data[i], data[i+1], data[i+2]);
          if (data[i+3] < 190 || high < 64 || high > 249) continue;
          const chroma = high - Math.min(data[i], data[i+1], data[i+2]);
          const w = 1 + chroma * chroma / 1600;
          weight += w;
          r += data[i] * w;
          g += data[i+1] * w;
          b += data[i+2] * w;
        }
        const warm = (r - b) / (weight || 1);
        const light = (r + g + b) / (3 * (weight || 1));
        const tone = warm > 32 ? (r - g > weight * 60 ? "rose" : "dusk")
          : warm < -17 ? "lagoon" : light > 130 ? "coast" : light < 112 ? "sand" : "lilac";
        tones.set(key, tone);
      }
      art.dataset.tone = tones.get(key);
    }

    function garagePhotos(vehicle, solo) {
      const photos = solo && !failedGalleries.has(vehicle.id)
        ? (ctx.vehicleGalleries[vehicle.id] || []).filter(photo =>
            photo.src && Math.abs(photo.width / photo.height - 16 / 9) < .01).slice(0, 3)
        : [];
      return photos.length === 3 ? photos : [];
    }

    function composeCard(node, vehicle, solo) {
      const art = node.querySelector(".card-visual");
      const photos = garagePhotos(vehicle, solo);
      const thumbnail = ctx.catalog.getVehicleThumbnail(vehicle);
      const layout = photos.length === 3 ? "triptych" : thumbnail?.transparent ? "poster" : "photo";
      const edition = (solo ? "single-" : "set-") + layout;
      if (node.dataset.edition === edition) return;
      node.dataset.edition = edition;
      delete art.dataset.tone;
      const copy = node.querySelector(".card-copy");
      copy.querySelector(".garage-crest")?.remove();
      const original = copy.querySelector(".card-en");
      if (solo) {
        const crest = ctx.runtime.emblem("game", vehicle.gameBrandKey);
        if (crest) copy.insertAdjacentHTML("afterbegin", '<span class="garage-crest">' + crest + '</span>');
        fitDisplayType(original, original.textContent, 10.4, 80);
      } else original.style.removeProperty("--display-size");

      art.className = "card-visual garage-art " + layout;
      art.removeAttribute("style");
      art.replaceChildren();
      if (layout === "poster") {
        const make = vehicle.brandEn || "";
        const english = (vehicle.nameEn || "").replace(/^'\d{2}\s+/, "");
        const model = english.startsWith(make + " ") ? english.slice(make.length + 1) : english;
        const heading = document.createElement("b");
        heading.setAttribute("aria-hidden", "true");
        heading.textContent = solo && make && make !== U.unlabeledBrand ? make : model;
        fitDisplayType(heading, heading.textContent, solo ? 32 : 29, 93);
        art.append(heading);
      }
      const sources = layout === "triptych" ? photos : thumbnail?.src ? [thumbnail] : [];
      if (!sources.length) art.textContent = "暂无车图";
      for (const source of sources) {
        const img = new Image();
        img.alt = "";
        img.draggable = false;
        img.decoding = "async";
        if (solo && source === sources[0]) img.fetchPriority = "high";
        img.loading = solo ? "eager" : "lazy";
        if (layout === "poster") img.addEventListener("load", () => tonePoster(img, art), { once: true });
        img.src = source.src;
        art.append(img);
      }
    }

    function totalEstimate(vehicles) {
      let sum = 0, priced = 0;
      for (const vehicle of vehicles) {
        if (!Number.isFinite(vehicle.realPriceMin)) continue;
        sum += vehicle.realPriceMin;
        priced++;
      }
      return priced ? "¥" + sum.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1") + " 万" : "—";
    }

    function render() {
      if (root.hidden) return;
      const saved = list();
      const signature = JSON.stringify(saved.map(v => v.id));
      if (signature === rendered) return;
      const grid = document.getElementById("garageFavoriteGrid");
      const focused = contents.contains(document.activeElement) ? document.activeElement : null;
      const prevCards = rendered && !ctx.reducedMotion.matches
        ? ctx.motion.captureFlip(grid.children, { keyOf: el => el.dataset.garageCardId, viewportEl: scroller }) : null;
      rendered = signature;
      root.classList.toggle("vi-solo", saved.length === 1);
      const existing = new Map(Array.from(grid.children, el => [el.dataset.garageCardId, el]));
      const wanted = new Set(saved.map(v => v.id));
      for (const [id, node] of existing) if (!wanted.has(id)) node.remove();
      let cursor = grid.firstElementChild;
      for (const vehicle of saved) {
        let node = existing.get(vehicle.id);
        if (!node) {
          const template = document.createElement("template");
          template.innerHTML = ctx.catalog.garageCardMarkup(vehicle);
          node = template.content.firstElementChild;
        }
        composeCard(node, vehicle, saved.length === 1);
        if (node === cursor) cursor = cursor.nextElementSibling;
        else grid.insertBefore(node, cursor);
      }
      ctx.motion.rollText(count, saved.length);
      const brands = new Set();
      for (const { gameBrandKey } of saved) {
        if (gameBrandKey && gameBrandKey !== U.unlabeledBrand) brands.add(gameBrandKey);
      }
      ctx.motion.rollText(brandCount, brands.size);
      ctx.motion.rollText(estimate, totalEstimate(saved));
      document.getElementById("garageEmpty").hidden = saved.length > 0;
      grid.hidden = saved.length === 0;
      if (prevCards?.size) ctx.motion.playFlip(grid.children, prevCards, { keyOf: el => el.dataset.garageCardId, duration: 280 });
      if (focused && !focused.isConnected) (grid.querySelector("button") || title).focus({ preventScroll: true });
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
      // The route transition already animates the restored rows.
      const trigger = document.getElementById("personalTrigger");
      (trigger.getClientRects().length ? trigger : document.getElementById("siteMenuTrigger")).focus({ preventScroll: true });
    }

    function restoreDetailFocus() {
      const button = detailId && contents.querySelector('[data-garage-open="' + CSS.escape(detailId) + '"]');
      (button || title).focus({ preventScroll: true });
    }

    function bind() {
      // A direct visit to #garage may precede the local display font.
      document.fonts.load('800 100px "Barlow Condensed"').then(() => {
        for (const label of contents.querySelectorAll(".poster b")) {
          fitDisplayType(label, label.textContent, root.classList.contains("vi-solo") ? 32 : 29, 93);
        }
        const original = root.querySelector(".vi-solo .card-en");
        if (original) fitDisplayType(original, original.textContent, 10.4, 80);
      }).catch(() => {});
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
        if (event.target.matches(".garage-art.triptych img")) {
          const node = event.target.closest(".garage-card");
          const id = node.dataset.garageCardId;
          failedGalleries.add(id);
          composeCard(node, ctx.runtime.VEHICLE_MAP[id], true);
          return;
        }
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
          const { ids, poolIds, baselineId } = ctx.runtime.loadCompare();
          ctx.state.compareIds = ids;
          ctx.state.comparePoolIds = poolIds;
          ctx.state.baselineId = baselineId;
          ctx.compare.syncComparison({ save: false });
        }
      });
    }

    return { bind, enter, leave, restoreLookup, restoreDetailFocus, list, garagePhotos, render, isActive: () => !root.hidden };
  }

  GTA_APP.modules.createGarageModule = createGarageModule;
})();

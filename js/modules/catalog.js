"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createCatalogModule(ctx) {
    const U = GTA_APP.utils;
    const cardNodes = new Map();
    const cardNodesByVehicle = new Map();
    let cardsGrid = document.createElement("div");
    let brandGroupsRoot = document.createElement("div");
    brandGroupsRoot.className = "brand-groups";
    const singleCardColumn = matchMedia("(max-width: 351px)");
    const threeCardColumns = matchMedia("(min-width: 1580px)");
    let cardPhotoObserver;
    let galleryLogoObserver;

    const sectionRefs = new WeakMap();
    const sectionCache = new Map();
    let cardsBuildRaf = 0;
    let cardsBuildTimer = 0;
    let cardsRenderId = 0;
    const expandedCardNodes = new Set();
    const pendingCardExpansions = new Set();
    let cardExpansionObserver;
    let cardExpansionFrame = 0;

    let tableWrap = null;
    let tableTbody = null;
    let tableSortHeaders = null;
    let lastTableIdsKey = "";
    let tableBuildRaf = 0;
    let tableRenderId = 0;
    const tableRowNodes = new Map();

    const cardFavGlyph = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><use href="#icon-bookmark"/></svg>';

    function getVehiclePhoto(vehicle) {
      return ctx.vehiclePhotoIndex[vehicle.nameEn];
    }

    const thumbnails = new WeakMap();
    const containFallbacks = new Set(["Vapid Rumpo", "Cartright Biff", "Vapid Dominator GTX"]);
    function getVehicleThumbnail(vehicle) {
      if (thumbnails.has(vehicle)) return thumbnails.get(vehicle);
      const photo = getVehiclePhoto(vehicle);
      if (!photo) return null;
      const { cutout, thumb, src, width, height, reference, cutoutBounds } = photo;
      const preserve = containFallbacks.has(vehicle.nameEn);
      const transparent = Boolean(cutout);
      const thumbnail = { src: cutout || thumb || src, width, height, reference, cutoutBounds, transparent,
        preserve, studio: !transparent && !preserve && !reference };
      thumbnails.set(vehicle, thumbnail);
      return thumbnail;
    }

    function galleryLogoObserverForViewport() {
      if (!("IntersectionObserver" in window)) return null;
      galleryLogoObserver ||= new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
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
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting || !target.isConnected) continue;
          cardPhotoObserver.unobserve(target);
          target.src = target.dataset.src;
        }
      }, { root: document.getElementById("appScroll"), rootMargin: "360px 0px" });
      cardPhotoObserver.observe(img);
    }

    const handoffPhotos = new WeakMap();
    function revealHandoffPhoto(status) {
      if (!status) return;
      if (!status.isConnected || ctx.reducedMotion.matches) {
        status.remove();
        return;
      }
      status.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 135, fill: "both" })
        .onfinish = () => status.remove();
    }

    function prepareHandoffPhoto(card) {
      const img = card.querySelector(".card-visual img");
      if (!img) return Promise.resolve();
      queueCardPhoto(img, true);
      if (handoffPhotos.has(img)) return handoffPhotos.get(img);
      let label;
      function photoStatus(text) {
        const node = document.createElement("span");
        node.className = "catalog-photo-status";
        node.textContent = text;
        return node;
      }
      const pending = !img.complete || !img.naturalWidth;
      if (pending) img.dataset.photoPending = "";
      if (pending) img.after(label = photoStatus("车图载入中"));
      const src = img.getAttribute("src");
      const task = img.decode().then(() => {
        if (img.getAttribute("src") !== src || card.dataset.id !== img.closest(".lookup-card")?.dataset.id) return;
        // The fallback must never sit over the actual vehicle once decoded.
        label?.remove();
        delete img.dataset.photoPending;
        if (pending && img.isConnected && !ctx.reducedMotion.matches) {
          img.animate([{ opacity: .26 }, { opacity: 1 }], { duration: 144, easing: "cubic-bezier(.2,.72,.25,1)" });
        }
      }, () => {
        if (img.getAttribute("src") !== src) return;
        delete img.dataset.photoPending;
        if (img.naturalWidth) { label?.remove(); return; }
        if (label) label.textContent = "车图暂不可用";
        else label = photoStatus("车图暂不可用");
        if (!label.parentElement) img.after(label);
      });
      handoffPhotos.set(img, task);
      return task;
    }

    function updateCardStatusIcon(element, favorite) {
      element.toggleAttribute("hidden", !favorite);
      const button = element.closest(".result-card-main");
      const refs = button.getAttribute("aria-describedby").split(" ").filter(id => id !== element.id);
      if (favorite) refs.push(element.id);
      button.setAttribute("aria-describedby", refs.join(" "));
    }

    // Position the visible vehicle, not the full transparent canvas.
    function cutoutLayout(bounds) {
      if (!bounds || bounds.length !== 6 || !bounds.every(Number.isFinite)) return null;
      const [w, h, x1, y1, x2, y2] = bounds;
      if (!(w > 0 && h > 0 && x1 >= 0 && y1 >= 0 && x2 > x1 && y2 > y1 && x2 < w && y2 < h)) return null;
      const aspect = 2.1;
      const baseline = .88;
      const bodyWidth = (x2 - x1 + 1) / w;
      const bodyHeight = (y2 - y1 + 1) / w;
      const scale = Math.min(bodyWidth < .43 ? 1.17 : 1.13, .72 / bodyWidth, .73 / (aspect * bodyHeight));
      const pct = n => (n * 100).toFixed(3) + "%";
      const left = .5 - scale * (x1 + x2 + 1) / (2 * w);
      const top = baseline - scale * (y2 + 1) * aspect / w;
      return "--cutout-width:" + pct(scale) + ";--cutout-height:" + pct(scale * h * aspect / w) + ";--cutout-left:" + pct(left) +
        ";--cutout-top:" + pct(top) +
        ";--cutout-tune-base:" + pct(Math.min(bodyWidth < .43 ? 1.17 : 1.13, .72 / bodyWidth)) +
        ";--cutout-tune-limit:" + pct(.79 / bodyHeight) +
        ";--cutout-tune-center:" + pct(-(x1 + x2 + 1) / (2 * w)) +
        ";--cutout-tune-tail:" + pct(1 - (y2 + 1) / h);
    }



    function cardPhoto(v, garage = false) {
      const photo = getVehiclePhoto(v);
      const cutout = photo?.cutout;
      const framing = cutout && cutoutLayout(photo.cutoutBounds);
      const embeddedShadow = cutout?.startsWith("assets/vehicles/cutouts-shadow-preview/");
      const thumbnail = getVehicleThumbnail(v);
      const imgClasses = [thumbnail?.transparent || thumbnail?.preserve ? "photo-contain" : "", thumbnail?.studio ? "is-studio" : ""].filter(Boolean).join(" ");
      const visual = photo ? `<img width="${photo.width}" height="${photo.height}"${imgClasses ? ` class="${imgClasses}"` : ""} ${garage ? 'loading="lazy" src' : "data-src"}="${U.escHtml(cutout || photo.thumb || photo.src)}" decoding="async" draggable="false" alt="">`
        : '<span class="card-photo-empty">暂无车图</span>';
      return `<span class="card-visual${cutout ? " has-cutout" : ""}${framing ? " has-catalog-framing" : ""}${embeddedShadow ? " has-embedded-shadow" : ""}"${framing ? ' style="' + framing + '"' : ''}>\n      ${visual}\n    </span>`;
    }

    const renderedPrototypeRows = [new WeakMap(), new WeakMap()];
    function prototypeRows(v, compact = false) {
      const cache = renderedPrototypeRows[Number(compact)];
      if (cache.has(v)) return cache.get(v);
      const markup = buildPrototypeRows(v, compact);
      cache.set(v, markup);
      return markup;
    }

    function buildPrototypeRows(v, compact) {
      const text = U.displayPrototype(v);
      if (!text) return '<span class="prototype-line is-missing">原型未知</span>';
      const keys = v.realBrandKeys.filter(key => key !== U.unlabeledBrand);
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
        (key ? ctx.runtime.emblem("real", key) : "") + "<span>" + U.escHtml(models.join("／")) + "</span></span>").join("");
    }

    function cardFacts(v, titleId) {
      return '<span class="card-facts" id="' + titleId + '">' + prototypeRows(v, true) + "</span>";
    }

    function flushCardExpansions() {
      cardExpansionFrame = 0;
      const scroller = document.getElementById("appScroll");
      const e04 = window.GTA_E04_CARD_MOTION;
      // Visible cards already have their animated panels. Do not expand the
      // prefetch margin during that flight, unless the reader starts scrolling.
      if (pendingCardExpansions.size && e04?.hasActiveMotion() && e04.canCompensateMainScroll()) {
        cardExpansionFrame = requestAnimationFrame(flushCardExpansions);
        return;
      }
      const wantsAnchor = Boolean(e04 && scroller && scroller.scrollTop > 4 && e04.canCompensateMainScroll());
      const anchorEl = wantsAnchor ? e04.pickAnchorElement() : null;
      const beforeTop = anchorEl ? anchorEl.getBoundingClientRect().top : 0;
      let count = 0;
      for (const node of pendingCardExpansions) {
        pendingCardExpansions.delete(node);
        if (!node.isConnected || ctx.state.cardExpandMode === "none") continue;
        cardExpansion(cardNodes.get(node.dataset.cardKey), ctx.runtime.VEHICLE_MAP[node.dataset.id]);
        if (++count >= 4) break;
      }
      if (anchorEl && anchorEl.isConnected && scroller && e04.canCompensateMainScroll()) {
        const drift = anchorEl.getBoundingClientRect().top - beforeTop;
        if (Math.abs(drift) > 0.5) e04.applyMainScrollCompensation(drift);
      }
      if (pendingCardExpansions.size) cardExpansionFrame = requestAnimationFrame(flushCardExpansions);
    }

    function queueCardExpansion(card) {
      if (card.expandMode === ctx.state.cardExpandMode) return;
      if (!("IntersectionObserver" in window)) {
        cardExpansion(card, ctx.runtime.VEHICLE_MAP[card.id]);
        return;
      }
      cardExpansionObserver ||= new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting || !target.isConnected) continue;
          cardExpansionObserver.unobserve(target);
          pendingCardExpansions.add(target);
        }
        if (!cardExpansionFrame && pendingCardExpansions.size) {
          cardExpansionFrame = requestAnimationFrame(flushCardExpansions);
        }
      }, { root: document.getElementById("appScroll"), rootMargin: "420px 0px" });
      cardExpansionObserver.observe(card.node);
    }

    function settleVisibleCardExpansions(viewportEl) {
      if (ctx.state.cardExpandMode === "none") return;
      const cards = document.querySelectorAll("#contentRoot .lookup-card");
      const visible = ctx.motion.visibleFlipItems(cards, viewportEl, 20, true);
      for (const { item } of visible) {
        const card = cardNodes.get(item.dataset.cardKey);
        cardExpansionObserver?.unobserve(item);
        pendingCardExpansions.delete(item);
        cardExpansion(card, ctx.runtime.VEHICLE_MAP[card.id]);
      }
    }

    const valueMarkup = new WeakMap();
    function cardExpansion(card, vehicle, transitions) {
      const mode = ctx.state.cardExpandMode;
      if (card.expandMode === mode) return;
      card.expandMode = mode;
      if (mode === "none") expandedCardNodes.delete(card);
      else expandedCardNodes.add(card);
      const update = () => {
        if (mode === "stats" && !card.performance) {
          card.panels.insertAdjacentHTML("beforeend", '<section class="card-performance" aria-label="车辆性能">' + U.performance(vehicle) + "</section>");
          card.performance = card.panels.lastElementChild;
        }
        if (mode === "value" && !card.value) {
          if (!valueMarkup.has(vehicle)) {
            const values = [["登记成本", U.registrationLabel(vehicle)], ["出售价值", U.saleLabel(vehicle)], ["现实参考价", U.fmtRealPrice(vehicle)]];
            valueMarkup.set(vehicle, '<dl class="card-value">' + values.map(([label, price]) =>
              "<div><dt>" + label + "</dt><dd>" + U.escHtml(price || "暂无") + "</dd></div>").join("") + "</dl>");
          }
          card.panels.insertAdjacentHTML("beforeend", valueMarkup.get(vehicle));
          card.value = card.panels.lastElementChild;
        }
        if (mode !== "none" || !transitions) {
          if (card.performance) card.performance.hidden = mode !== "stats";
          if (card.value) card.value.hidden = mode !== "value";
        }
      };
      if (transitions) transitions.push({ container: card.panels, update, open: mode !== "none" });
      else {
        ctx.motion.cancelElementMotion(card.panels);
        card.panels.classList.remove("is-resizing");
        update();
        card.panels.hidden = mode === "none";
        card.panels.inert = mode === "none";
      }
    }

    function cardFaceMarkup({ suffix, name = "", descriptions = "", visual, title = "", english = "", isReference, facts, favorite, garageId }) {
      return `<div class="car-line">
      <button type="button" class="result-card-main"${garageId ? ` data-garage-open="${U.escHtml(garageId)}"` : ""} aria-label="查看 ${name} 详情"${descriptions ? ' aria-describedby="' + descriptions + '"' : ""}>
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

    function cardTitleMarkup(name, vehicle) {
      const normalized = U.formatVehicleName(name);
      const year = normalized.match(/^'\d{2}\s+/)?.[0] || "";
      const brand = [vehicle.brandZh, vehicle.brandEn].find(b => b && normalized.startsWith(year + b + " "));
      if (brand) {
        const make = year + brand;
        const model = normalized.slice(make.length + 1);
        const note = model.match(/\s*[(（][^()（）]+[)）]$/)?.[0] || "";
        const part = text => '<span class="vi-name-unit">' + U.vehicleNameMarkup(text) + '</span>';
        return part(make) + " " + '<span class="vi-name-unit">' +
          part(model.slice(0, model.length - note.length)) +
          (note ? (note.startsWith(" ") ? " " : "") + part(note.trim()) : "") + "</span>";
      }
      // A short year/edition note should move to the next line as a unit.
      return U.vehicleNameMarkup(name).replace(
        /[（(]<span class="vehicle-model-year" lang="en">&#39;[0-9]{2}<\/span>[，,][^（）()<>]{1,8}[）)]$/u,
        note => '<span class="catalog-edition-note">' + note + '</span>');
    }

    function cardMarkup(v, groupKey = "flat", garage = false) {
      const name = U.escHtml(U.vehicleDisplayName(v));
      const suffix = encodeURIComponent(groupKey) + "-" + v.rowNum;
      const englishId = "english-" + suffix;
      const pricesId = "prices-" + suffix;
      const favorite = !garage && U.isFavorite(ctx.state.garage[v.id]);
      const facts = cardFacts(v, pricesId);
      const tone = ctx.cardPhotoTones[v.nameEn];
      const paint = tone ? ` style="--photo-top:${tone[0]};--photo-bottom:${tone[1]}"` : "";
      const cardKey = groupKey + "|" + v.id;

      const isReference = getVehiclePhoto(v)?.reference;
      const descriptions = [v.nameZh && englishId, pricesId, favorite && "favorite-" + suffix].filter(Boolean).join(" ");
      return `<article class="lookup-card${garage ? ' garage-card" data-garage-card-id="' + U.escHtml(v.id) : ""}" data-id="${U.escHtml(v.id)}" data-card-key="${U.escHtml(cardKey)}"${paint}>
      ${cardFaceMarkup({ suffix, name, descriptions, visual: cardPhoto(v, garage), title: cardTitleMarkup(v.nameZh || v.nameEn, v),
        english: v.nameZh ? U.vehicleNameMarkup(v.nameEn) : "", isReference, facts, favorite, garageId: garage ? v.id : null })}
      ${garage ? "" : '<div class="card-panels" hidden></div>'}
    </article>`;
    }

    // Reading offscreen offsetHeight here can force skipped cards to lay out
    // during ResizeObserver delivery. Use the reported boxes instead.
    const titleHeights = new WeakMap();
    const alignNames = new ResizeObserver(entries => {
      const grids = new Set();
      for (const entry of entries) {
        const title = entry.target;
        const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
        titleHeights.set(title, Math.round(height));
        const grid = title.closest(".cards-grid");
        if (grid?.isConnected && height > 0) grids.add(grid);
      }
      const updates = [];
      for (const grid of grids) {
        const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
        const titles = [...grid.querySelectorAll(".result-card-name")];
        // A full-width five-car spread reserves the first cell for its heading.
        const offset = getComputedStyle(grid).getPropertyValue("--chapter-cell").trim() === "1" ? 1 : 0;
        for (let start = -offset; start < titles.length; start += columns) {
          const row = titles.slice(Math.max(0, start), start + columns);
          const tallest = Math.max(...row.map(el => titleHeights.get(el) || 0));
          for (const el of row) {
            const height = titleHeights.get(el);
            if (height) updates.push([el, tallest - height]);
          }
        }
      }
      for (const [el, gap] of updates) {
        if (el.style.getPropertyValue("--vi-align") !== gap + "px") el.style.setProperty("--vi-align", gap + "px");
      }
    });

    function registerCardNode(cardKey, vehicle, node) {
      alignNames.observe(node.querySelector(".result-card-name"));
      const entry = {
        key: cardKey,
        id: vehicle.id,
        node,
        image: node.querySelector(".card-visual > img"),
        status: node.querySelector(".card-bookmark"),
        panels: node.querySelector(".card-panels"),
        performance: null,
        value: null,
        favorite: U.isFavorite(ctx.state.garage[vehicle.id])
      };
      cardNodes.set(cardKey, entry);
      let set = cardNodesByVehicle.get(vehicle.id);
      if (!set) {
        set = new Set();
        cardNodesByVehicle.set(vehicle.id, set);
      }
      set.add(entry);
      return entry;
    }

    function groupVehiclesByBrand(list, mode = ctx.state.brandMode, activeBrand = ctx.state.brandFilters[mode]) {
      if (activeBrand) return list.length ? [{ key: activeBrand, brand: ctx.brands.modes[mode].brands.get(activeBrand), vehicles: list }] : [];
      const buckets = new Map();
      const otherVehicles = [];
      const otherSeen = new Set();

      for (const v of list) {
        let placed = false;
        for (const key of U.brandKeys(v, mode)) {
          if (key !== U.unlabeledBrand && (ctx.brands.staticBrandCounts[mode].get(key) || 0) >= 3) {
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

      const pinned = ctx.brands.modes[mode].pinned;
      const sortedKeys = ctx.brands.sortedBrandList(mode).map(b => b.key);
      const orderedKeys = [
        ...pinned.filter(k => buckets.has(k)),
        ...sortedKeys.filter(k => buckets.has(k) && !pinned.includes(k)),
        ...Array.from(buckets.keys()).filter(k => !pinned.includes(k) && !sortedKeys.includes(k))
      ];
      const groups = orderedKeys.map(key => ({
        key,
        brand: ctx.brands.modes[mode].brands.get(key),
        vehicles: buckets.get(key)
      }));
      if (otherVehicles.length) {
        groups.push({
          key: "__other__",
          brand: { key: "__other__", primary: "其他品牌", secondary: "INDEPENDENT" },
          vehicles: otherVehicles
        });
      }
      return groups;
    }

    function createMissingCardNodes(list, groupKey) {
      const missing = list.filter(v => !cardNodes.has(groupKey + "|" + v.id));
      if (!missing.length) return;
      const template = document.createElement("template");
      template.innerHTML = missing.map(v => cardMarkup(v, groupKey)).join("");
      missing.forEach((v, index) => registerCardNode(groupKey + "|" + v.id, v, template.content.children[index]));
    }

    let preparedAlternate = false;
    function warmOtherBrandCards() {
      if (preparedAlternate) return;
      preparedAlternate = true;
      const mode = ctx.state.brandMode === "game" ? "real" : "game";
      const sorted = [...ctx.vehicles].sort((a, b) => a._defaultRank - b._defaultRank);
      const groups = groupVehiclesByBrand(sorted, mode, "");
      let groupIndex = 0;
      let offset = 0;
      const schedule = callback => {
        if (typeof requestIdleCallback === "function") requestIdleCallback(callback);
        else setTimeout(callback, 32);
      };
      function warmChunk(deadline) {
        const start = performance.now();
        do {
          const group = groups[groupIndex];
          if (!group) return;
          createMissingCardNodes(group.vehicles.slice(offset, offset + 6), mode + ":" + group.key);
          offset += 6;
          if (offset >= group.vehicles.length) {
            groupIndex++;
            offset = 0;
          }
        } while (performance.now() - start < 5 && (deadline?.timeRemaining() ?? 5) > 2);
        schedule(warmChunk);
      }
      schedule(warmChunk);
    }

    function hydrateCardsGrid(grid, list, groupKey, eagerRemaining) {
      createMissingCardNodes(list, groupKey);
      const activeKeys = new Set(list.map(v => groupKey + "|" + v.id));
      const gridMounted = grid.isConnected;
      for (const node of Array.from(grid.children)) {
        if (activeKeys.has(node.dataset.cardKey)) continue;
        const entry = cardNodes.get(node.dataset.cardKey);
        if (entry?.image && !entry.image.hasAttribute("src")) cardPhotoObserver?.unobserve(entry.image);
        node.remove();
      }
      let next = grid.firstElementChild;
      let remaining = eagerRemaining;
      for (const vehicle of list) {
        const card = cardNodes.get(groupKey + "|" + vehicle.id);
        const { node, image, status } = card;
        const needsObservation = !gridMounted || node.parentElement !== grid;
        const favorite = U.isFavorite(ctx.state.garage[vehicle.id]);
        if (card.favorite !== favorite) {
          updateCardStatusIcon(status, favorite);
          card.favorite = favorite;
        }
        if (ctx.state.cardExpandMode !== "none") queueCardExpansion(card);
        else if (expandedCardNodes.has(card)) cardExpansion(card, vehicle);
        if (node === next) next = next.nextElementSibling;
        else grid.insertBefore(node, next);
        const priority = remaining > 0;
        if (priority) remaining--;
        if (priority || needsObservation) queueCardPhoto(image, priority);
      }
      return remaining;
    }

    function cancelCardsBuild() {
      clearTimeout(cardsBuildTimer);
      cardsBuildTimer = 0;
      if (cardsBuildRaf) {
        cancelAnimationFrame(cardsBuildRaf);
        cardsBuildRaf = 0;
      }
      cardsRenderId++;
    }

    function rotateCatalogContainer(oldRoot) {
      // Preserve the original live DOM for the crossfade. The incoming view can
      // still reuse matching groups/cards, moving them to the new container.
      if (oldRoot === cardsGrid) cardsGrid = document.createElement("div");
      if (oldRoot === brandGroupsRoot) {
        brandGroupsRoot = document.createElement("div");
        brandGroupsRoot.className = "brand-groups";
      }
    }

    function renderCardsView(root, list, scrollerTop, brandSwitch = false) {
      cancelTableBuild();
      cancelCardsBuild();
      const renderId = cardsRenderId;
      cardExpansionObserver?.disconnect();
      galleryLogoObserver?.disconnect();
      pendingCardExpansions.clear();
      const connection = navigator.connection;
      const eagerMobile = brandSwitch && !ctx.tableViewAllowed.matches && !connection?.saveData &&
        !/^(slow-2g|2g)$/i.test(connection?.effectiveType || "");
      const eagerCount = singleCardColumn.matches ? 2 : threeCardColumns.matches || eagerMobile ? 4 : 3;
      if (ctx.state.sortField === "default") {
        const groups = groupVehiclesByBrand(list);
        const mode = ctx.state.brandMode;
        const logos = galleryLogoObserverForViewport();
        let remaining = eagerCount;

        const mountGroup = group => {
          const sectionKey = mode + ":" + group.key;
          let section = sectionCache.get(sectionKey);
          let refs = section && sectionRefs.get(section);
          if (!section) {
            section = document.createElement("section");
            section.className = "brand-group";
            section.dataset.brandGroup = sectionKey;
            const head = document.createElement("header");
            head.className = "brand-gallery-head vi-chapter";
            if (logos && remaining === 0) head.classList.add("is-logo-pending");
            const mark = group.key === "__other__" ? "" : ctx.runtime.emblem(mode, group.key);
            // Brands without a Chinese alias already store the English name as primary.
            const name = group.brand?.secondary || (mode === "game" && group.brand?.primary) || "Unknown";
            head.innerHTML = `${mark}<div class="brand-gallery-title"><small lang="en">${U.escHtml(name)}</small></div><span class="brand-gallery-rule" aria-hidden="true"></span><span class="brand-gallery-count"></span>`;
            const grid = document.createElement("div");
            grid.className = "cards-grid";
            section.append(head, grid);
            refs = { head, countEl: head.querySelector(".brand-gallery-count"), grid };
            sectionRefs.set(section, refs);
            sectionCache.set(sectionKey, section);
          } else if (logos && remaining > 0) {
            refs.head.classList.remove("is-logo-pending");
          }
          const active = ctx.state.brandFilters[mode] === group.key;
          refs.head.classList.toggle("is-current-brand", active);
          const searching = Boolean(ctx.state.search.trim());
          const shortName = group.brand?.secondary && group.brand.secondary.length <= 12;
          section.classList.toggle("brand-spread", active && !searching && !!shortName && group.vehicles.length === 5);
          section.classList.toggle("query-pair", searching && list.length === 2 && group.vehicles.length === 2);
          if (active) refs.head.style.setProperty("--marque-color", mode === "game" ? GTA_APP.marqueColors.get(group.key) || "#5a5589" : "#5a5589");
          const count = group.vehicles.length + " 辆";
          if (refs.countEl.textContent !== count) {
            const number = document.createElement("b");
            number.textContent = group.vehicles.length;
            refs.countEl.replaceChildren(number, " 辆");
          }
          remaining = hydrateCardsGrid(refs.grid, group.vehicles, sectionKey, remaining);
          if (logos && refs.head.classList.contains("is-logo-pending")) logos.observe(refs.head);
          return section;
        };


        scrollerTop ??= document.getElementById("appScroll")?.scrollTop || 0;
        let firstCount = groups.length;
        if (groups.length > 3 && scrollerTop <= 140) {
          let batchCards = 0;
          firstCount = 0;
          const firstBudget = brandSwitch ? (singleCardColumn.matches ? 10 : 15) : 24;
          while (firstCount < groups.length && (firstCount < 2 || batchCards < firstBudget)) {
            batchCards += groups[firstCount].vehicles.length;
            firstCount++;
          }
        }

        const firstSections = groups.slice(0, firstCount).map(mountGroup);
        const samePrefix = brandGroupsRoot.children.length === firstSections.length &&
          firstSections.every((sec, i) => brandGroupsRoot.children[i] === sec);
        if (!samePrefix) {
          const nextSections = new Set(firstSections);
          for (const child of Array.from(brandGroupsRoot.children)) {
            if (!nextSections.has(child)) {
              child.querySelectorAll(".card-visual > img").forEach(img => {
                if (!img.hasAttribute("src")) cardPhotoObserver?.unobserve(img);
              });
              child.remove();
            }
          }
          let next = brandGroupsRoot.firstElementChild;
          for (const section of firstSections) {
            if (section === next) next = next.nextElementSibling;
            else brandGroupsRoot.insertBefore(section, next);
          }
        }
        if (brandGroupsRoot.parentElement !== root) root.replaceChildren(brandGroupsRoot);

        if (firstCount < groups.length) {
          let offset = firstCount;
          const CHUNK_GROUPS = 4;
          const appendGroups = () => {
            cardsBuildRaf = 0;
            if (renderId !== cardsRenderId || !brandGroupsRoot.isConnected) return;
            const end = Math.min(groups.length, offset + (brandSwitch ? 2 : CHUNK_GROUPS));
            const frag = document.createDocumentFragment();
            for (let i = offset; i < end; i++) {
              frag.appendChild(mountGroup(groups[i]));
            }
            brandGroupsRoot.appendChild(frag);
            offset = end;
            if (offset < groups.length) cardsBuildRaf = requestAnimationFrame(appendGroups);
          };
          if (brandSwitch && !ctx.reducedMotion.matches) {
            // Fill the offscreen catalogue after the entry batch has settled.
            cardsBuildTimer = setTimeout(() => {
              cardsBuildTimer = 0;
              cardsBuildRaf = requestAnimationFrame(appendGroups);
            }, ctx.motion.springTiming(.40).duration + 48);
          } else cardsBuildRaf = requestAnimationFrame(appendGroups);
        }
        return;
      }

      cardsGrid.className = "cards-grid is-flat";
      hydrateCardsGrid(cardsGrid, list, "flat", eagerCount);
      if (cardsGrid.parentElement !== root) root.replaceChildren(cardsGrid);
    }

    function updateGarageBadge(target, text) {
      const old = target.querySelector(".garage-badge");
      if (old && !text) old.remove();
      if (old && text) old.textContent = text;
      if (!old && text) {
        const badge = document.createElement("small");
        badge.className = "garage-badge";
        badge.textContent = text;
        target.appendChild(badge);
      }
    }

    function syncGarageBadge(id) {
      if (!id) return;
      const personal = U.personalLabel(ctx.state.garage[id]);
      const cards = cardNodesByVehicle.get(id);
      if (cards) {
        const favorite = U.isFavorite(ctx.state.garage[id]);
        for (const card of cards) {
          if (card.favorite !== favorite) {
            card.favorite = favorite;
            updateCardStatusIcon(card.status, favorite);
          }
        }
      }
      const tableEntry = tableRowNodes.get(id);
      if (tableEntry && tableEntry.badgeText !== personal) {
        updateGarageBadge(tableEntry.mainWrap, personal);
        tableEntry.badgeText = personal;
      }
    }

    const TABLE_SORT_COLS = [
      ["realPriceMin", "现实价"],
      ["sellValue", "出售价值"],
      ["regFee", "登记成本"],
      ["ratingOnRoad", "柏油路"],
      ["ratingOffRoad", "越野"]
    ];

    function ensureTableShell() {
      if (tableWrap) return;
      const sortHead = (field, label) =>
        `<th aria-sort="none"><button type="button" class="rank-sort" data-sort-col="${field}" data-base-label="${label}">${label}</button></th>`;
      const tpl = document.createElement("template");
      tpl.innerHTML = `<div class="table-wrap" tabindex="0" aria-label="车辆数据表，可以横向滚动">
        <table class="rank-table">
          <thead>
            <tr>
              <th class="col-name">载具</th>
              <th class="col-left">现实原型</th>
              ${sortHead("realPriceMin", "现实价")}
              <th class="col-left">品牌</th>
              <th class="col-left">类型 / 领域</th>
              <th class="col-left">追踪器</th>
              ${sortHead("sellValue", "出售价值")}
              ${sortHead("regFee", "登记成本")}
              ${sortHead("ratingOnRoad", "柏油路")}
              ${sortHead("ratingOffRoad", "越野")}
              <th>对比</th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>`;
      tableWrap = tpl.content.firstElementChild;
      tableTbody = tableWrap.querySelector("tbody");
      tableSortHeaders = TABLE_SORT_COLS.map(([field, label]) => {
        const btn = tableWrap.querySelector(`.rank-sort[data-sort-col="${field}"]`);
        return { field, label, th: btn.parentElement, btn };
      });
    }

    function tableRowMarkup(v) {
      const g = ctx.state.garage[v.id];
      const mainName = v.nameZh || v.nameEn;
      const subName = v.nameZh ? v.nameEn : v.brand;
      const priceStr = U.fmtRealPrice(v);
      const trackerHtml = v.tracker
        ? `<span class="tracker-chip ${U.trackerClass(v.tracker)}">${U.escHtml(v.tracker)}</span>`
        : `<span class="cell-null">--</span>`;
      return `<tr data-id="${U.escHtml(v.id)}">
        <td class="col-name">
          <div class="table-car-main">
            <button type="button" class="table-car-link">${ctx.runtime.emblem("game", v.gameBrandKey)}<span>${U.vehicleNameMarkup(mainName)}</span></button>
            ${U.personalLabel(g) ? `<small class="garage-badge">${U.personalLabel(g)}</small>` : ""}
          </div>
          <div class="table-car-sub">${U.vehicleNameMarkup(subName)}</div>
        </td>
        <td class="col-proto">${ctx.runtime.prototypeText(v)}</td>
        <td class="col-price">${priceStr ? U.escHtml(priceStr) : '<span class="cell-null">--</span>'}</td>
        <td class="col-left">${U.escHtml(v.brand)}</td>
        <td class="col-left">${U.escHtml(U.vehicleClassification(v) || "--")}</td>
        <td class="col-left">${trackerHtml}</td>
        <td>${U.saleLabel(v) ? U.escHtml(U.saleLabel(v)) : '<span class="cell-null">--</span>'}</td>
        <td>${U.registrationLabel(v) ? U.escHtml(U.registrationLabel(v)) : '<span class="cell-null">--</span>'}</td>
        <td>${v.ratingOnRoad !== null ? v.ratingOnRoad : '<span class="cell-null">--</span>'}</td>
        <td>${v.ratingOffRoad !== null ? v.ratingOffRoad : '<span class="cell-null">--</span>'}</td>
        <td>${ctx.runtime.compareButton(v)}</td>
      </tr>`;
    }

    function createMissingTableRows(list) {
      const missing = list.filter(v => !tableRowNodes.has(v.id));
      if (!missing.length) return;
      const tpl = document.createElement("template");
      tpl.innerHTML = `<table><tbody>${missing.map(tableRowMarkup).join("")}</tbody></table>`;
      const rows = tpl.content.querySelector("tbody").children;
      missing.forEach((v, idx) => {
        const tr = rows[idx];
        tableRowNodes.set(v.id, {
          tr,
          mainWrap: tr.querySelector(".table-car-main"),
          badgeText: U.personalLabel(ctx.state.garage[v.id]),
          compareBtn: tr.querySelector("[data-compare-id]")
        });
      });
    }

    function syncTableRowState(v, compareSet, compareSync) {
      const entry = tableRowNodes.get(v.id);
      if (!entry) return null;
      const badgeText = U.personalLabel(ctx.state.garage[v.id]);
      if (entry.badgeText !== badgeText) {
        updateGarageBadge(entry.mainWrap, badgeText);
        entry.badgeText = badgeText;
      }
      if (compareSync && entry.compareBtn) {
        const inCompare = compareSet.has(v.id);
        if (entry.compareBtn.getAttribute("aria-pressed") !== String(inCompare)) {
          compareSync(entry.compareBtn, v);
        }
      }
      return entry;
    }

    function syncTableCompareIds(ids) {
      for (const id of ids) {
        const button = tableRowNodes.get(id)?.compareBtn;
        if (button) ctx.compare.syncCompareButton(button, ctx.runtime.VEHICLE_MAP[id]);
      }
    }

    function cancelTableBuild() {
      if (tableBuildRaf) {
        cancelAnimationFrame(tableBuildRaf);
        tableBuildRaf = 0;
      }
      tableRenderId++;
    }

    function renderTableView(root, list) {
      ensureTableShell();
      cancelTableBuild();
      const renderId = tableRenderId;
      for (const { field, label, th, btn } of tableSortHeaders) {
        const active = ctx.state.sortField === field;
        const ascending = ctx.state.sortDir === "asc";
        const ariaSort = active ? (ascending ? "ascending" : "descending") : "none";
        const nextLabel = active ? label + (ascending ? " ↑" : " ↓") : label;
        if (th.getAttribute("aria-sort") !== ariaSort) th.setAttribute("aria-sort", ariaSort);
        if (btn.textContent !== nextLabel) btn.textContent = nextLabel;
      }
      const compareSync = ctx.compare?.syncCompareButton;
      const compareSet = new Set(ctx.state.compareIds);
      const idsKey = list.map(v => v.id).join("\0");
      const orderChanged = idsKey !== lastTableIdsKey;
      const isComplete = tableTbody.children.length === list.length && !orderChanged;

      if (isComplete) {
        for (const v of list) syncTableRowState(v, compareSet, compareSync);
        if (tableWrap.parentElement !== root) root.replaceChildren(tableWrap);
        return;
      }

      const FIRST_BATCH = 42;
      const CHUNK_SIZE = 125;
      const firstSlice = list.slice(0, FIRST_BATCH);
      createMissingTableRows(firstSlice);
      const firstFrag = document.createDocumentFragment();
      for (const v of firstSlice) {
        const entry = syncTableRowState(v, compareSet, compareSync);
        if (entry) firstFrag.appendChild(entry.tr);
      }
      tableTbody.replaceChildren(firstFrag);
      lastTableIdsKey = idsKey;
      if (tableWrap.parentElement !== root) root.replaceChildren(tableWrap);

      if (list.length <= FIRST_BATCH) return;
      let offset = FIRST_BATCH;
      const appendChunk = () => {
        tableBuildRaf = 0;
        if (renderId !== tableRenderId || !tableTbody.isConnected) return;
        const slice = list.slice(offset, offset + CHUNK_SIZE);
        if (!slice.length) return;
        createMissingTableRows(slice);
        const latestCompareSync = ctx.compare?.syncCompareButton;
        const latestCompareSet = new Set(ctx.state.compareIds);
        const frag = document.createDocumentFragment();
        for (const v of slice) {
          const entry = syncTableRowState(v, latestCompareSet, latestCompareSync);
          if (entry) frag.appendChild(entry.tr);
        }
        tableTbody.appendChild(frag);
        offset += CHUNK_SIZE;
        if (offset < list.length) tableBuildRaf = requestAnimationFrame(appendChunk);
      };
      tableBuildRaf = requestAnimationFrame(appendChunk);
    }

    function clearObservers() {
      cancelTableBuild();
      cancelCardsBuild();
      cardPhotoObserver?.disconnect();
      cardExpansionObserver?.disconnect();
      pendingCardExpansions.clear();
    }

    function applyCardExpandModeChange() {
      const viewport = document.getElementById("appScroll").getBoundingClientRect();
      const top = document.getElementById("appTopbar").getBoundingClientRect().bottom;
      const grids = document.querySelectorAll("#contentRoot .cards-grid");
      const visible = new Set();
      for (const grid of ctx.motion.gridsInViewport(grids, top, viewport.bottom)) {
        if (visible.size >= 12) break;
        for (const node of grid.children) {
          if (visible.size === 12) break;
          const cardBounds = node.getBoundingClientRect();
          if (cardBounds.top >= viewport.bottom) break;
          if (cardBounds.bottom > top) visible.add(node);
        }
      }
      cardExpansionObserver?.disconnect();
      pendingCardExpansions.clear();
      const scrollerEl = document.getElementById("appScroll");
      const e04 = window.GTA_E04_CARD_MOTION;
      const offscreenAnchor = e04 && scrollerEl && scrollerEl.scrollTop > 4
        ? (e04.resetForNewIntent(), e04.canCompensateMainScroll() ? e04.pickAnchorElement() : null)
        : null;
      const offscreenBeforeTop = offscreenAnchor ? offscreenAnchor.getBoundingClientRect().top : 0;
      for (const card of expandedCardNodes) {
        if (visible.has(card.node)) continue;
        ctx.motion.cancelElementMotion(card.panels);
        card.panels.classList.remove("is-resizing", "e04-clip");
        card.panels.style.height = "";
        card.panels.hidden = true;
        card.panels.inert = true;
        card.expandMode = "none";
        expandedCardNodes.delete(card);
      }
      if (offscreenAnchor && offscreenAnchor.isConnected && e04.canCompensateMainScroll()) {
        const drift = offscreenAnchor.getBoundingClientRect().top - offscreenBeforeTop;
        if (Math.abs(drift) > 0.5) e04.applyMainScrollCompensation(drift);
      }
      const transitions = ctx.reducedMotion.matches ? undefined : [];
      for (const node of visible) {
        cardExpansion(cardNodes.get(node.dataset.cardKey), ctx.runtime.VEHICLE_MAP[node.dataset.id], transitions);
      }
      if (transitions?.length) ctx.motion.transitionHeights(transitions);
      if (ctx.state.cardExpandMode !== "none") {
        for (const grid of grids) {
          for (const node of grid.children) queueCardExpansion(cardNodes.get(node.dataset.cardKey));
        }
      }
    }

    return {
      pagerList() {
        const results = ctx.searchOverlay?.pagerResults();
        if (results) return results;
        const list = ctx.filters.getFilteredVehicles();
        if (ctx.state.view !== "cards" || ctx.state.sortField !== "default") return list;
        const ordered = groupVehiclesByBrand(list).flatMap(group => group.vehicles);
        // Keep the existing unique sequence when multiple real marques share a car.
        return ordered.length === list.length ? ordered : list;
      },
      prepareHandoffPhoto,
      revealHandoffPhoto,
      settleVisibleCardExpansions,
      warmOtherBrandCards,
      getVehiclePhoto,
      getVehicleThumbnail,
      prototypeRows,
      cardFaceMarkup,
      garageCardMarkup: v => cardMarkup(v, "garage", true),
      rotateCatalogContainer,
      renderCardsView,
      renderTableView,
      syncGarageBadge,
      syncTableCompareIds,
      clearObservers,
      applyCardExpandModeChange,
      getCardNode: key => cardNodes.get(key),
      getCardNodesForVehicle: id => cardNodesByVehicle.get(id)
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createCatalogModule = createCatalogModule;
})();

"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createDetailDrawerModule(ctx) {
    const U = GTA_APP.utils;
    const INSPECTOR_WIDTH_KEY = "gta6_inspector_width_v1";
    const SHEET_SPEED = .92;

    const detailSheet = document.getElementById("detailDrawer");
    const detailScrim = document.getElementById("drawerBackdrop");
    const vehiclePager = document.getElementById("vehiclePager");
    let detailSpring = null;
    let closingDrawerId = null;
    let desktopInspectorClosed = true;
    let drawerReturn = null;
    let drawerRequest = null;
    let nearbyDrawerPhotos = new Map();
    let inspectedCardNodes = new Set();
    let inspectedCardKey = null;
    let lastDrawerSwitchAt = 0;
    let hasOpenedDetail = false;

    let modShopByDomain = new Map();
    let modShopRequest;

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

    function syncInspectedCard(id) {
      for (const node of inspectedCardNodes) {
        if (node.dataset.id !== id || !ctx.desktopWorkbench.matches || desktopInspectorClosed) {
          node.classList.remove("is-inspected");
          inspectedCardNodes.delete(node);
        }
      }
      if (!ctx.desktopWorkbench.matches || desktopInspectorClosed || !id) return;
      const preferred = inspectedCardKey ? ctx.catalog.getCardNode(inspectedCardKey)?.node : null;
      const candidates = preferred && preferred.dataset.id === id && preferred.isConnected
        ? [preferred]
        : Array.from(ctx.catalog.getCardNodesForVehicle(id) || [], entry => entry.node).filter(n => n.isConnected);
      const next = candidates[0] || null;
      if (next && !inspectedCardNodes.has(next)) {
        next.classList.add("is-inspected");
        inspectedCardNodes.add(next);
      }
    }

    let desktopFlight = null;

    function settleDesktopFlight() {
      desktopFlight?.cancel();
      desktopFlight = null;
      detailSheet.classList.remove("is-desktop-inspector-leaving");
      detailSheet.style.removeProperty("--inspector-exit-width");
    }

    function animateInspector(open, from) {
      const hidden = { transform: "translateX(18px)", opacity: 0 };
      const shown = { transform: "none", opacity: 1 };
      const target = open ? shown : hidden;
      const duration = (open && !hasOpenedDetail ? 255 : 205) * (from ? Math.abs(target.opacity - from.opacity) : 1);
      if (duration < 16) return settleDesktopFlight();
      const flight = detailSheet.animate([from || (open ? hidden : shown), target], {
        duration, easing: "cubic-bezier(.22,.78,.2,1)", fill: "both"
      });
      desktopFlight = flight;
      flight.onfinish = () => {
        if (desktopFlight === flight) settleDesktopFlight();
      };
    }

    function setDesktopInspectorOpen(open, trigger) {
      if (!open) stopPagerHandoff();
      const docked = ctx.desktopWorkbench.matches;
      const changing = docked && desktopInspectorClosed === open;
      const animate = changing && !ctx.reducedMotion.matches && !document.body.classList.contains("is-garage-view");
      const scroller = document.getElementById("appScroll");
      const card = open ? trigger?.closest("#contentRoot .lookup-card") : document.querySelector("#contentRoot .lookup-card.is-inspected");
      const anchor = changing ? ctx.filters.captureScrollAnchor(card) : null;
      const cards = animate && ctx.state.view === "cards" ? document.querySelectorAll("#contentRoot .lookup-card") : null;
      const keyOf = el => el.dataset.cardKey;
      const prevRects = cards && ctx.motion.captureFlip(cards, { keyOf, viewportEl: scroller });
      let from;
      if (changing && desktopFlight) {
        const paint = getComputedStyle(detailSheet);
        from = { opacity: Number(paint.opacity), transform: paint.transform };
        settleDesktopFlight();
      }
      if (animate && !open) {
        detailSheet.style.setProperty("--inspector-exit-width", detailSheet.getBoundingClientRect().width + "px");
        detailSheet.classList.add("is-desktop-inspector-leaving");
      }
      desktopInspectorClosed = !open;
      document.getElementById("workspaceStage").classList.toggle("is-inspector-closed", desktopInspectorClosed);
      if (!docked) return;
      detailSheet.inert = desktopInspectorClosed;
      detailSheet.setAttribute("aria-hidden", String(desktopInspectorClosed));
      if (desktopInspectorClosed) syncInspectedCard(null);
      if (anchor) ctx.filters.restoreScrollAnchor(anchor);
      if (prevRects?.size) {
        // Cards that change rows settle locally instead of crossing other cars.
        // Keep the anchor free of transforms while the grid settles.
        const measurements = ctx.motion.visibleFlipItems(cards, scroller, 20)
          .filter(({ item }) => keyOf(item) !== anchor?.cardKey);
        for (const { item, rect } of measurements) {
          const prev = prevRects.get(keyOf(item));
          if (prev && Math.hypot(prev.left - rect.left, prev.top - rect.top) > rect.width * .55) {
            prevRects.delete(keyOf(item));
          }
        }
        ctx.motion.playFlip(cards, prevRects, {
          keyOf, measurements, duration: 205, enter: 160, enterOpacity: .8, enterY: 4
        });
      }
      if (animate) animateInspector(open, from);
      ctx.syncUrlState();
    }

    const warmedPhotos = new Map();
    const MAX_WARMED_PHOTOS = 24;

    function getPrimaryDrawerPhoto(vehicle) {
      if (!vehicle) return null;
      return ctx.vehicleGalleries[vehicle.id]?.[0] || (ctx.detailPhotoOmissions?.has(vehicle.id) ? null : ctx.catalog.getVehiclePhoto(vehicle));
    }

    function createDrawerImage(vehicle, photo = ctx.catalog.getVehiclePhoto(vehicle), { fetchPriority = "" } = {}) {
      if (!photo) return null;
      const image = new Image(photo.width, photo.height);
      image.alt = U.vehicleDisplayName(vehicle) + "外观";
      image.draggable = false;
      image.decoding = "async";
      if (fetchPriority) image.fetchPriority = fetchPriority;
      image.src = photo.src;
      return image;
    }

    let idleWarmTimer = 0;
    let idleWarmRunId = 0;
    let idleLoadPending = false;
    const ric = window.requestIdleCallback || (cb => setTimeout(() => cb({ didTimeout: true, timeRemaining: () => 16 }), 32));
    const cic = window.cancelIdleCallback || clearTimeout;
    let idleWarmRic = 0;

    // A failed image also reports complete. Never keep that failed request
    // around for a later tap, but reuse an in-flight download as-is.
    function cachedDrawerPhoto(id, src) {
      if (!src) return null;
      for (const cache of [nearbyDrawerPhotos, warmedPhotos]) {
        const image = cache.get(id);
        if (!image) continue;
        if (image.getAttribute("src") === src && (!image.complete || image.naturalWidth)) return image;
        cache.delete(id);
      }
      return null;
    }

    function warmVehiclePhoto(id, { userIntent = true } = {}) {
      if (userIntent) cancelVisibleWarm();
      const vehicle = ctx.runtime.VEHICLE_MAP[id];
      const photo = getPrimaryDrawerPhoto(vehicle);
      if (!vehicle || !photo?.src) return null;
      const existing = cachedDrawerPhoto(id, photo.src);
      if (existing) {
        if (warmedPhotos.delete(id)) warmedPhotos.set(id, existing);
        return existing;
      }
      const image = createDrawerImage(vehicle, photo, { fetchPriority: "low" });
      if (!image) return null;
      if (image.decode) U.decodeImage(image).catch(() => {});
      warmedPhotos.set(id, image);
      if (warmedPhotos.size > MAX_WARMED_PHOTOS) {
        const oldestKey = warmedPhotos.keys().next().value;
        if (oldestKey !== undefined) warmedPhotos.delete(oldestKey);
      }
      return image;
    }

    function canRunIdleWarm() {
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (conn?.saveData || /^(slow-2g|2g)$/i.test(conn?.effectiveType || "")) return false;
      if (document.hidden || ctx.state.view !== "cards") return false;
      const cls = document.body.classList;
      if (cls.contains("is-portal-view") || cls.contains("is-garage-view") || cls.contains("search-overlay-open")) return false;
      if (ctx.overlays.getOpenLayer() === "detailDrawer") return false;
      if (ctx.desktopWorkbench.matches && !desktopInspectorClosed) return false;
      return true;
    }

    function cancelVisibleWarm() {
      clearTimeout(idleWarmTimer);
      idleWarmTimer = 0;
      if (idleWarmRic) {
        cic(idleWarmRic);
        idleWarmRic = 0;
      }
      idleWarmRunId++;
    }

    function runVisibleWarmSweep(runId, retry = 0) {
      if (runId !== idleWarmRunId || !canRunIdleWarm()) return;
      const scroller = document.getElementById("appScroll");
      const root = document.getElementById("contentRoot");
      if (!scroller || !root) return;
      const cards = root.querySelectorAll(".lookup-card[data-id]");
      const visible = ctx.motion.visibleFlipItems(cards, scroller, Infinity, true).map(frame => frame.item);
      if (!visible.length) return;
      const pendingVisibleThumb = visible.some(card => {
        const img = card.querySelector(".card-visual img");
        return img && img.hasAttribute("src") && !img.complete;
      });
      if (pendingVisibleThumb && retry < 3) {
        idleWarmTimer = setTimeout(() => {
          idleWarmRic = ric(() => runVisibleWarmSweep(runId, retry + 1), { timeout: 1200 });
        }, 420);
        return;
      }
      const limit = ctx.desktopWorkbench.matches ? 4 : 2;
      const queue = [];
      const seen = new Set();
      for (const card of visible) {
        const id = card.dataset.id;
        if (!id || seen.has(id) || !ctx.vehicleGalleries[id]?.length) continue;
        seen.add(id);
        if (cachedDrawerPhoto(id, ctx.vehicleGalleries[id][0]?.src)) continue;
        queue.push(id);
        if (queue.length >= limit) break;
      }
      let index = 0;
      function next() {
        if (runId !== idleWarmRunId || !canRunIdleWarm() || index >= queue.length) return;
        const image = warmVehiclePhoto(queue[index++], { userIntent: false });
        if (!image) { next(); return; }
        const ready = image.complete ? Promise.resolve() : Promise.race([
          image.decode ? U.decodeImage(image).catch(() => {}) : Promise.resolve(),
          new Promise(resolve => setTimeout(resolve, 1600))
        ]);
        ready.then(() => {
          if (runId !== idleWarmRunId || index >= queue.length) return;
          idleWarmTimer = setTimeout(() => {
            idleWarmRic = ric(next, { timeout: 1200 });
          }, 120);
        });
      }
      next();
    }

    function scheduleVisibleWarm(delayMs = 650) {
      cancelVisibleWarm();
      if (!canRunIdleWarm()) return;
      const runId = ++idleWarmRunId;
      if (document.readyState !== "complete") {
        if (!idleLoadPending) {
          idleLoadPending = true;
          window.addEventListener("load", () => {
            idleLoadPending = false;
            scheduleVisibleWarm(delayMs);
          }, { once: true });
        }
        return;
      }
      idleWarmTimer = setTimeout(() => {
        if (runId !== idleWarmRunId) return;
        idleWarmRic = ric(() => runVisibleWarmSweep(runId), { timeout: 1500 });
      }, delayMs);
    }

    function warmDrawerNeighbors(list, index) {
      if (index < 0 || list.length < 2) return;
      const neighbors = new Set([
        list[(index - 1 + list.length) % list.length],
        list[(index + 1) % list.length]
      ]);
      nearbyDrawerPhotos = new Map(Array.from(neighbors, vehicle => {
        const photo = getPrimaryDrawerPhoto(vehicle);
        const reusable = cachedDrawerPhoto(vehicle.id, photo?.src);
        return [vehicle.id, reusable || createDrawerImage(vehicle, photo, { fetchPriority: "low" })];
      }));
    }

    function stepVehicle(step, instant = false) {
      const list = ctx.catalog.pagerList();
      if (!list.length) return;
      const index = list.findIndex(v => v.id === (drawerRequest?.id ?? ctx.state.activeDrawerId));
      const next = index < 0 ? list[0] : list[(index + step + list.length) % list.length];
      ctx.catalog.syncGarageBadge(ctx.state.activeDrawerId);
      openDrawer(next.id, ctx.overlays.getReturnFocus(), { fromPager: true, step, instant });
    }

    function updateDockedPager(list, id, step = 0, photoReady, instant = false) {
      vehiclePager.hidden = false;
      const index = list.findIndex(item => item.id === id);
      const countText = index < 0 ? (list.length ? "— / " + list.length : "0 / 0") : (index + 1) + " / " + list.length;
      ctx.motion.rollText(vehiclePager.querySelector(".pager-count"), countText, { dir: step, instant });
      vehiclePager.classList.toggle("is-instant", instant);
      const progress = index >= 0 && list.length > 0 ? (index + 1) / list.length : 0;
      vehiclePager.style.setProperty("--pager-progress", String(progress));
      vehiclePager.querySelectorAll("button[data-step]").forEach(button => {
        button.disabled = list.length < 1 || (index >= 0 && list.length < 2);
      });
      const network = navigator.connection;
      if (network?.saveData || /(^|-)2g$/.test(network?.effectiveType || "")) return;
      Promise.resolve(photoReady).then(() => {
        if (ctx.state.activeDrawerId === id && !document.hidden) warmDrawerNeighbors(list, index);
      });
    }

    function renderEmptyInspector() {
      stopPagerHandoff();
      ctx.state.activeDrawerId = null;
      syncInspectedCard(null);
      document.getElementById("drawerHeaderTitle").innerHTML = "<span><strong>未选中车辆</strong></span>";
      detailSheet.querySelector(".drawer-actions").hidden = true;
      ctx.motion.rollText(vehiclePager.querySelector(".pager-count"), "0 / 0");
      vehiclePager.style.setProperty("--pager-progress", "0");
      vehiclePager.querySelectorAll("button[data-step]").forEach(btn => { btn.disabled = true; });
      disposeGallery();
      document.getElementById("drawerBody").innerHTML = '<p class="empty-state">当前筛选下没有可显示的载具详情。</p>';
    }

    function drawerDomainLabel(domain) {
      if (!domain) return "<span>暂无</span>";
      if (domain === "无") return "<span>无专属领域</span>";
      const shop = modShopByDomain.get(domain);
      const location = shop && [shop.name, shop.county].filter(Boolean).join(" · ");
      return "<span>" + U.escHtml(domain) + "</span>" +
        (location ? "<small>" + U.escHtml(location) + "</small>" : "");
    }

    function performanceMarkup(v) {
      if (!U.hasAnyStats(v) && v.ratingOnRoad == null && v.ratingOffRoad == null) {
        return '<p class="spec-unavailable">暂无性能记录</p>';
      }
      const metric = ({ key, label }) => {
        const value = v.stats?.[key];
        const width = value == null ? 0 : Math.max(0, Math.min(100, value * 10));
        return `<div class="spec-meter" data-metric="${key}">
          <div class="meter-label">${label}</div>
          <span class="spec-track" aria-hidden="true"><i style="width:${width}%"></i></span>
          <b>${value == null ? "—" : value.toFixed(1)}</b>
        </div>`;
      };
      const rating = (kind, glyph, label, value) => {
        const rank = ctx.runtime.getSubTypeRank(v, kind);
        return `<div class="surface-score">
          <span>${glyph}${label}评级</span><strong>${value ?? "—"}</strong>
          ${rank ? `<small>${U.escHtml(v.type || "未分类")} 第 ${rank.rank} / ${rank.total}</small>` : ""}
        </div>`;
      };
      return `<div class="meter-scale" aria-hidden="true"><span>性能指标</span><span>0</span><span>5</span><span>10</span></div>
        ${U.STAT_DEFS.map(metric).join("")}
        <div class="spec-rating">
          ${rating("onRoad", U.roadGlyph, "柏油", v.ratingOnRoad)}
          ${rating("offRoad", U.terrainGlyph, "越野", v.ratingOffRoad)}
        </div>`;
    }

    function detailSpecifications(v) {
      const price = U.fmtRealPrice(v);
      const fact = (label, value, tone = "value", className = "") =>
        '<div class="spec-fact spec-fact--' + tone + (className ? " " + className : "") + '"><dt>' + label + "</dt><dd>" + U.escHtml(value) + "</dd></div>";
      const regFee = U.registrationLabel(v);
      const sellValue = U.saleLabel(v);
      const trackerText = !v.tracker ? "暂无" : (v.tracker === "无" ? "无追踪器" : v.tracker);
      const trackerTone = !v.tracker ? "missing" : (v.tracker === "无" ? "none" : "value");
      const domain = U.vehicleDomain(v);
      const domainTone = !domain ? "missing" : (domain === "无" ? "none" : "value");
      return '<section class="prototype-showcase" aria-label="现实原型"><div class="prototype-head"><span class="prototype-label">现实原型</span>' +
        '<span class="prototype-price' + (price ? "" : " is-missing") + '">' + (price ? '<span class="vi-price-caption">现实参考价</span>' + U.escHtml(price) : "暂无报价") +
        '</span></div><div class="prototype-models">' + ctx.catalog.prototypeRows(v) + "</div></section>" +
        '<section class="spec-performance" aria-label="车辆性能">' + performanceMarkup(v) + "</section>" +
        '<dl class="spec-facts">' +
        fact("登记成本", regFee || "暂无", v.regFeeStatus ? "none" : regFee ? "value" : "missing") +
        fact("出售价值", sellValue || "暂无", sellValue ? "value" : "missing") +
        fact("追踪器", trackerText, trackerTone, "spec-tracker") +
        '<div class="spec-fact spec-fact--' + domainTone + ' spec-domain"><dt><button type="button" class="term-help" data-term="domain" aria-label="改装领域说明" aria-expanded="false">改装领域</button></dt><dd id="drawerDomain">' +
        drawerDomainLabel(domain) + "</dd></div></dl>";
    }

    let presentedFavorite;
    let presentedCompare;
    function updateFavoriteButton() {
      const button = document.getElementById("favoriteToggle");
      const pagerBtn = document.getElementById("pagerFavBtn");
      const selected = Boolean(U.isFavorite(ctx.state.garage[ctx.state.activeDrawerId]));
      if (presentedFavorite === selected) return;
      presentedFavorite = selected;
      button.setAttribute("aria-pressed", String(selected));
      button.querySelector("span").textContent = selected ? "已收藏" : "收藏";
      button.title = selected ? "已收藏" : "收藏";
      button.setAttribute("aria-label", selected ? "取消收藏" : "收藏");
      if (pagerBtn) {
        pagerBtn.setAttribute("aria-pressed", String(selected));
        pagerBtn.setAttribute("aria-label", selected ? "取消收藏" : "收藏");
        pagerBtn.title = button.title;
      }
    }

    function updateDrawerCompareBtn() {
      const btn = document.getElementById("drawerCompareBtn");
      const pagerBtn = document.getElementById("pagerCompareBtn");
      const selected = ctx.state.compareIds.includes(ctx.state.activeDrawerId);
      const stored = ctx.state.comparePoolIds.includes(ctx.state.activeDrawerId);
      const label = selected ? "已加入对比" : stored ? "已存候选" : "加入对比";
      const openBtn = document.getElementById("btnShowDrawerCompare");
      openBtn.hidden = ctx.state.comparePoolIds.length < 2;
      if (presentedCompare === label) return;
      presentedCompare = label;
      const svg = selected ? U.compareSelectedGlyph : U.compareGlyph;
      btn.innerHTML = svg + "<span>" + (label) + "</span>";
      btn.setAttribute("aria-pressed", String(selected));
      btn.setAttribute("aria-label", selected ? "移出本次对比，保留候选" : "加入对比");
      btn.title = label;
      if (pagerBtn) {
        pagerBtn.textContent = label;
        pagerBtn.setAttribute("aria-pressed", String(selected));
        pagerBtn.setAttribute("aria-label", selected ? "移出本次对比，保留候选" : "加入对比");
        pagerBtn.title = btn.title;
      }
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
        if (wasEmpty) ctx.motion.transitionHeight(panel, showEditor, true);
        else showEditor();
        syncHeight();
        saveState.textContent = ctx.runtime.isGarageSavePending()
          ? "此浏览器当前无法保存"
          : (input.value.trim() ? "✓ 已存本机" : "");
        if (wasEmpty) return;
        input.focus({ preventScroll: true });
        const end = input.value.length;
        try { input.setSelectionRange(end, end); } catch {}
        requestAnimationFrame(() => {
          input.scrollIntoView({ block: "nearest", behavior: ctx.reducedMotion.matches ? "auto" : "smooth" });
        });
      }

      function exitEdit() {
        if (record.dataset.noteMode !== "editing") return;
        const trimmed = input.value.trim();
        ctx.runtime.updatePersonalRecord(vehicleId, { note: trimmed ? input.value : "" });
        ctx.catalog.syncGarageBadge(vehicleId);
        if (trimmed) {
          record.dataset.noteMode = "view";
          view.textContent = input.value;
          view.hidden = false;
          editor.hidden = true;
          actionBtn.innerHTML = editIconMarkup;
          actionBtn.setAttribute("aria-label", "编辑笔记");
          actionBtn.setAttribute("aria-expanded", "true");
          saveState.textContent = ctx.runtime.isGarageSavePending() ? "此浏览器当前无法保存" : "✓ 已存本机";
        } else {
          record.dataset.noteMode = "empty";
          input.value = "";
          view.textContent = "";
          saveState.textContent = "";
          actionBtn.textContent = "添加笔记 +";
          actionBtn.removeAttribute("aria-label");
          actionBtn.setAttribute("aria-expanded", "false");
          ctx.motion.transitionHeight(panel, () => {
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
        ctx.runtime.updatePersonalRecord(vehicleId, { note: input.value });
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

    function disposeGallery() {
      detailSheet.querySelector(".vehicle-gallery")?.dispatchEvent(new Event("vi-dispose-gallery"));
    }

    let pagerHandoff = null;

    function drawerReadingRows(body) {
      return Array.from(body.querySelectorAll(".spec-meter, .spec-rating, .spec-fact, .prototype-showcase, .personal-record"), node => ({
        node, key: node.dataset.metric || (node.matches(".spec-rating") ? "ratings" : node.querySelector("dt, .prototype-label, .personal-heading-title")?.textContent.trim())
      })).filter(row => row.key);
    }

    function drawerReadingAnchor(body) {
      const region = body.getBoundingClientRect();
      const rows = drawerReadingRows(body).map(({ node, key }) => ({ node, key, rect: node.getBoundingClientRect() }));
      // The prototype name can wrap to a different number of lines on narrow screens.
      const first = rows.findIndex(({ node, rect }) => !node.matches(".prototype-showcase") && rect.top >= region.top - 2 && rect.bottom <= region.bottom);
      const index = first >= 0 ? first : rows.findIndex(({ rect }) => rect.bottom > region.top + 8 && rect.top < region.bottom);
      if (index < 0) return null;
      return {
        offset: rows[index].rect.top - region.top,
        keys: rows.slice().sort((a, b) => Math.abs(a.rect.top - rows[index].rect.top) - Math.abs(b.rect.top - rows[index].rect.top)).map(row => row.key)
      };
    }

    function restoreDrawerReadingAnchor(body, anchor) {
      if (!anchor) return;
      const rows = new Map(drawerReadingRows(body).map(({ node, key }) => [key, node]));
      const target = anchor.keys.map(key => rows.get(key)).find(Boolean);
      if (target) body.scrollTop += target.getBoundingClientRect().top - body.getBoundingClientRect().top - anchor.offset;
    }

    function isDrawerPhotoVisible(figure, region) {
      const rect = figure?.getBoundingClientRect();
      return Boolean(rect && rect.bottom > region.top + 2 && rect.top < region.bottom - 2);
    }

    function stopPagerHandoff() {
      pagerHandoff?.();
    }

    function playPagerHandoff(body, title, photo, step, fast, widths) {
      const motions = [];
      const direction = Math.sign(step);
      const initialScroll = body.scrollTop;
      const animate = (el, from, to, duration) => {
        motions.push(el.animate([from, to], {
          id: "vi-detail", duration, easing: "cubic-bezier(.2,.72,.2,1)"
        }));
      };

      // Only the current car is painted. Keep the frame and controls stationary.
      const x = direction * (fast ? 3 : 10);
      animate(title, { translate: x + "px 0", opacity: fast ? .86 : .6 },
        { translate: "0 0", opacity: 1 }, fast ? 105 : 190);
      if (isDrawerPhotoVisible(photo, body.getBoundingClientRect())) {
        const image = photo.querySelector(".gallery-slide.is-ready:first-child img, :scope.is-ready > img");
        if (image) {
          animate(image, { translate: x + "px 0", scale: fast ? 1.015 : 1.055, opacity: fast ? .9 : .74 },
            { translate: "0 0", scale: 1, opacity: 1 }, fast ? 120 : 245);
        }
      }
      if (widths.length) body.querySelectorAll(".spec-meter i").forEach((bar, index) => {
        const width = parseFloat(bar.style.width);
        if (!width || !widths[index] || widths[index] === width) return;
        animate(bar, { scale: widths[index] / width + " 1" }, { scale: "1 1" }, 215);
      });

      const cancelOnScroll = () => {
        if (Math.abs(body.scrollTop - initialScroll) > 1) finish();
      };
      const finish = () => {
        if (pagerHandoff !== finish) return;
        pagerHandoff = null;
        body.removeEventListener("scroll", cancelOnScroll);
        window.removeEventListener("resize", finish);
        for (const motion of motions) motion.cancel();
      };
      pagerHandoff = finish;
      body.addEventListener("scroll", cancelOnScroll, { passive: true });
      window.addEventListener("resize", finish, { once: true });
      Promise.allSettled(motions.map(motion => motion.finished)).then(finish);
    }

    function openDrawer(id, trigger = document.activeElement, { auto = false, force = false, fromPager = false, step = 0, instant = false } = {}) {
      const v = ctx.runtime.VEHICLE_MAP[id];
      if (!v) return;
      const docked = ctx.desktopWorkbench.matches;
      const opening = docked && desktopInspectorClosed && !auto;
      if (opening) {
        setDesktopInspectorOpen(true, trigger);
        force = true;
      }
      const switching = docked || ctx.overlays.getOpenLayer() === "detailDrawer";
      if (!force && switching && id === ctx.state.activeDrawerId) {
        drawerRequest = null;
        return;
      }
      const changingCar = switching && !opening && !auto && Boolean(ctx.state.activeDrawerId) && id !== ctx.state.activeDrawerId;
      const now = performance.now();
      const isFastSwitch = changingCar && lastDrawerSwitchAt > 0 && now - lastDrawerSwitchAt < 200;
      lastDrawerSwitchAt = changingCar ? now : 0;
      const animateChange = changingCar && !instant && !ctx.reducedMotion.matches &&
        !desktopFlight && !detailSheet.classList.contains("e02-sheet-active");
      if (!docked && !switching && !trigger?.isConnected) return;
      const galleryPhotos = ctx.vehicleGalleries[id];
      const primaryPhoto = getPrimaryDrawerPhoto(v);
      const image = cachedDrawerPhoto(id, primaryPhoto?.src) || createDrawerImage(v, primaryPhoto, { fetchPriority: "high" });
      if (image) image.fetchPriority = "high";
      const request = fromPager && switching && image && !image.complete ? { id } : null;
      drawerRequest = request;
      const photoReady = image ? U.decodeImage(image).then(() => true, () => false) : undefined;
      if (request) photoReady.then(() => {
        if (drawerRequest === request) drawerRequest = null;
      });
      const body = document.getElementById("drawerBody");
      const previousScroll = (!docked && switching) || fromPager ? body.scrollTop : 0;
      const title = document.getElementById("drawerHeaderTitle");
      const paging = fromPager && switching && step !== 0;
      const anchor = paging && previousScroll > 24 ? drawerReadingAnchor(body) : null;
      const widths = animateChange && !isFastSwitch && !anchor
        ? Array.from(body.querySelectorAll(".spec-meter i"), bar => parseFloat(bar.style.width)) : [];
      stopPagerHandoff();
      const actions = detailSheet.querySelector(".drawer-actions");
      actions.hidden = false;
      updateDockedPager(ctx.catalog.pagerList(), id, step, photoReady, !animateChange || isFastSwitch);
      ctx.state.activeDrawerId = id;
      syncInspectedCard(id);
      ctx.syncUrlState();

      const typeSub = U.escHtml(v.type || "");
      const subParts = v.nameZh ? `<span lang="en">${U.vehicleNameMarkup(v.nameEn)}</span>` : "";
      title.innerHTML = `
      ${ctx.runtime.emblem("game", v.gameBrandKey)}<span><strong>${U.vehicleNameMarkup(v.nameZh || v.nameEn)}${typeSub ? ` <span class="vehicle-class">${typeSub}</span>` : ""}</strong>
      ${subParts ? `<small>${subParts}</small>` : ""}</span>`;
      updateDrawerCompareBtn();
      updateFavoriteButton();

      const g = ctx.state.garage[v.id] || { status: "", note: "" };
      const contents = detailSpecifications(v);
      const rawNote = g.note || "";
      const hasNote = Boolean(rawNote.trim());
      const saveText = ctx.runtime.isGarageSavePending() ? "此浏览器当前无法保存" : "✓ 已存本机";
      const noteSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h9l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19.5Z"/><path d="M14 3v5h5M8 13h8M8 17h5"/></svg>';
      const editNoteSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
      disposeGallery();
      body.innerHTML = contents + `<section class="drawer-section personal-record" id="personalRecord" data-note-mode="${hasNote ? "view" : "empty"}" aria-labelledby="personalTitle">
        <div class="personal-head">
          <h3 id="personalTitle" class="personal-heading"><span class="personal-heading-title">${noteSvg}我的笔记</span>${g.status ? '<small class="kv-label">' + U.escHtml(U.garageLabel(g.status)) + "</small>" : ""}</h3>
          <button type="button" class="personal-action-btn" id="noteActionBtn" aria-expanded="${hasNote ? "true" : "false"}"${hasNote ? ' aria-label="编辑笔记"' : ""}>${hasNote ? editNoteSvg : "添加笔记 +"}</button>
        </div>
        <div class="personal-panel" id="notePanel"${hasNote ? "" : " hidden"}>
          <div class="note-pad">
            <div class="note-view" id="noteView" role="button" tabindex="0" aria-label="编辑笔记"${hasNote ? "" : " hidden"}>${U.escHtml(rawNote)}</div>
            <div class="note-editor" id="noteEditor" hidden>
              <label class="visually-hidden" for="drawerNoteInput">我的笔记</label>
              <textarea id="drawerNoteInput" class="note-textarea" rows="3" placeholder="记录改装、手感或常见位置">${U.escHtml(rawNote)}</textarea>
            </div>
            <div class="note-pad-foot">
              <span id="noteSaveState" class="note-save-state" role="status">${hasNote ? saveText : ""}</span>
            </div>
          </div>
        </div>
      </section>
    `;
      const domain = U.vehicleDomain(v);
      if (domain && domain !== "无" && !modShopByDomain.size && (!docked || !desktopInspectorClosed)) {
        modShopRequest ||= U.loadReferences().then(({ modShops = [] }) => {
          modShopByDomain = new Map(modShops.filter(shop => shop.domain && shop.name).map(shop => [shop.domain, shop]));
        }).catch(() => { modShopRequest = undefined; });
        const domainField = body.querySelector("#drawerDomain");
        modShopRequest.then(() => {
          if (domainField.isConnected) domainField.innerHTML = drawerDomainLabel(domain);
        });
      }
      let photoFigure = null;
      if (galleryPhotos?.length) {
        const name = U.vehicleDisplayName(v);
        const gallery = GTA_APP.modules.createVehicleGallery(galleryPhotos, image, {
          name,
          caption: [name, U.displayPrototype(v)].filter(Boolean).join(" · "),
          tone: ctx.cardPhotoTones[v.nameEn]?.[0],
          reducedMotion: ctx.reducedMotion
        });
        body.prepend(gallery);
        photoFigure = gallery.querySelector(".vehicle-photo");
      } else if (image) {
        const figure = document.createElement("figure");
        figure.className = "vehicle-photo";
        figure.style.aspectRatio = `${image.width} / ${image.height}`;
        const caption = [U.vehicleDisplayName(v), U.displayPrototype(v)].filter(Boolean).join(" · ");
        image.dataset.caption = caption;
        image.tabIndex = 0;
        image.setAttribute("role", "button");
        image.setAttribute("aria-label", `放大查看 ${U.vehicleDisplayName(v)} 大图`);
        const tone = ctx.cardPhotoTones[v.nameEn]?.[0];
        if (tone) figure.style.setProperty("--photo-placeholder", tone);
        figure.append(image);
        if (image.complete && image.naturalWidth > 0) {
          figure.classList.add("is-ready");
        } else {
          const status = document.createElement("span");
          status.className = "drawer-photo-status";
          status.textContent = "车图载入中";
          figure.append(status);
          photoReady.then(ready => {
            if (!figure.isConnected || ctx.state.activeDrawerId !== id) return;
            if (ready) {
              status.remove();
              figure.classList.add("is-ready");
            } else if (paging) {
              status.textContent = "车图暂不可用";
            } else {
              figure.remove();
              if (!docked) detailSpring?.refreshMeasure?.();
            }
          });
        }
        body.prepend(figure);
        photoFigure = figure;
      }

      setupNoteSection(document.getElementById("personalRecord"), v.id, editNoteSvg);

      body.scrollTop = previousScroll;
      restoreDrawerReadingAnchor(body, anchor);
      if (!docked) {
        document.getElementById("drawerBackdrop").classList.add("open");
        if (!switching) {
          // Opening samples the speed once. Preserve the existing drag and release physics.
          detailSpring?.setSpeed?.(hasOpenedDetail ? 1.06 : SHEET_SPEED);
          ctx.overlays.openOverlay("detailDrawer", trigger, "btnCloseDrawer");
          detailSpring?.setSpeed?.(SHEET_SPEED);
        } else {
          detailSpring?.refreshMeasure?.();
        }
      }
      if (animateChange) {
        playPagerHandoff(body, title, photoFigure, step, isFastSwitch, widths);
      } else if (!hasOpenedDetail && !docked && !switching && !auto && !instant && !ctx.reducedMotion.matches) {
        const lens = photoFigure?.querySelector(".gallery-track") || photoFigure?.querySelector("img");
        if (lens) lens.animate([{ scale: 1.025 }, { scale: 1 }],
          { id: "vi-detail", duration: 360, easing: "cubic-bezier(.16,.68,.21,1)" });
      }
      if (!auto && (opening || !switching)) hasOpenedDetail = true;
    }

    function syncInspectorMode() {
      settleDesktopFlight();
      stopPagerHandoff();
      const docked = ctx.desktopWorkbench.matches;
      if (docked) {
        ctx.searchOverlay?.onDesktopEnter();
        drawerRequest = null;
        if (ctx.overlays.getOpenLayer() === "detailDrawer") ctx.overlays.clearOpenLayer();
        drawerReturn = null;
        detailSpring?.reset();
        detailScrim.classList.remove("open");
        if (ctx.overlays.getOpenLayer() !== "compareModalBackdrop") {
          ["appTopbar", "appMain", "detailDrawer"].forEach(key => { document.getElementById(key).inert = false; });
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
          const list = ctx.catalog.pagerList();
          const targetId = list.some(v => v.id === ctx.state.activeDrawerId) ? ctx.state.activeDrawerId : list[0]?.id;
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
        if (ctx.overlays.getOpenLayer() !== "detailDrawer") {
          ctx.state.activeDrawerId = null;
          detailSheet.classList.remove("open");
          detailSheet.setAttribute("aria-hidden", "true");
          detailSheet.inert = true;
        }
      }
    }

    function bindSheetGesture() {
      detailSpring = ctx.motion.createSpringDrawer({
        panel: detailSheet,
        handleSelector: ".sheet-grabber, .drawer-header",
        scrollEl: document.getElementById("drawerBody"),
        backdrop: detailScrim,
        e02: true,
        getBgTargets: () => ctx.overlays.backgroundTargets(),
        backgroundMotion: ctx.overlays.fullPageMotion(.08),
        getLayerMap: () => {
          const body = document.getElementById("drawerBody");
          return {
            heading: document.getElementById("drawerHeaderTitle"),
            photo: body?.querySelector(".vehicle-photo") || null,
            proto: body?.querySelector(".prototype-showcase") || null,
            perf: body?.querySelector(".spec-performance") || null,
            facts: [
              body?.querySelector(".spec-facts") || null,
              body?.querySelector("#personalRecord") || null
            ]
          };
        },
        getBarFills: () => document.querySelectorAll("#drawerBody .spec-meter i"),
        getBarTracks: () => document.querySelectorAll("#drawerBody .spec-track"),
        isEnabled: () => ctx.phoneSheet.matches,
        isOpen: () => ctx.overlays.getOpenLayer() === "detailDrawer",
        onReopen: () => {
          if (!ctx.overlays.reopenSheet("detailDrawer", "btnCloseDrawer")) return;
          const lastId = closingDrawerId;
          if (lastId && !ctx.state.activeDrawerId) ctx.state.activeDrawerId = lastId;
          ctx.syncUrlState();
        },
        onDismissRequest: velocity => ctx.overlays.closeOverlay(velocity),
        onSettled: ({ closed }) => {
          if (closed && ctx.overlays.getOpenLayer() !== "detailDrawer") {
            ctx.overlays.finishSheetClose("detailDrawer");
            closingDrawerId = null;
          }
        }
      });
      detailSpring.setSpeed?.(SHEET_SPEED);
      ctx.phoneSheet.addEventListener("change", () => detailSpring.reset());
    }

    const lightboxEl = document.getElementById("photoLightbox");
    const lightboxImg = document.getElementById("lightboxImage");
    const lightboxCaption = document.getElementById("lightboxCaption");
    const lightboxClose = document.getElementById("btnCloseLightbox");
    const lightboxOriginal = document.getElementById("lightboxOriginal");
    let lightboxReturnFocus = null;
    let lightboxPrevInert = [];
    let lightboxFlight;
    let lightboxClosing = false;
    let lightboxDismissTimer;

    function isLightboxOpen() {
      return lightboxEl.classList.contains("open") || lightboxClosing;
    }

    function photoSourceFrame(image) {
      if (!image?.isConnected || !image.naturalWidth || !image.naturalHeight) return null;
      const figure = image.closest(".vehicle-photo");
      const bounds = document.getElementById("drawerBody").getBoundingClientRect();
      const box = image.getBoundingClientRect();
      const frame = figure.getBoundingClientRect();
      const fit = getComputedStyle(image).objectFit;
      const scale = (fit === "contain" ? Math.min : Math.max)(box.width / image.naturalWidth, box.height / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      const x = box.left + (box.width - width) / 2;
      const y = box.top + (box.height - height) / 2;
      // The painted photo may be letterboxed inside its image element.
      // Anchor both directions to the pixels that are actually visible.
      const left = Math.max(x, box.left, frame.left, bounds.left, 0);
      const top = Math.max(y, box.top, frame.top, bounds.top, 0);
      const right = Math.min(x + width, box.right, frame.right, bounds.right, innerWidth);
      const bottom = Math.min(y + height, box.bottom, frame.bottom, bounds.bottom, innerHeight);
      if (right - left < 2 || bottom - top < 2) return null;
      const radius = parseFloat(getComputedStyle(figure).borderTopLeftRadius) || 0;
      return { x, y, width, height, crop: [top - y, x + width - right, y + height - bottom, left - x].map(value => Math.max(0, value)), radius,
        visible: { left, top, right, bottom } };
    }

    function stopLightboxFlight() {
      lightboxFlight?.motion.cancel();
      lightboxFlight?.plane.remove();
      lightboxFlight = null;
      lightboxEl.classList.remove("is-flying");
    }

    function settleLightbox() {
      clearTimeout(lightboxDismissTimer);
      stopLightboxFlight();
      if (!lightboxClosing) return;
      lightboxClosing = false;
      lightboxEl.classList.remove("is-closing");
      lightboxReturnFocus?.classList.remove("lightbox-source");
      for (const [node, prev] of lightboxPrevInert) node.inert = prev;
      lightboxPrevInert = [];
      if (ctx.desktopWorkbench.matches && desktopInspectorClosed) detailSheet.inert = true;
      const source = lightboxReturnFocus;
      lightboxReturnFocus = null;
      const target = photoSourceFrame(source) ? source :
        document.getElementById(ctx.desktopWorkbench.matches && desktopInspectorClosed ? "resultToolbar" : "btnCloseDrawer");
      target?.focus({ preventScroll: true });
    }

    function flyLightbox(target, duration, startingFrame) {
      const old = lightboxFlight;
      const current = old?.sample(Number(old.motion.currentTime) || 0);
      stopLightboxFlight();
      const from = current?.frame || startingFrame;
      const plane = document.createElement("div");
      plane.className = "lightbox-flight";
      plane.setAttribute("aria-hidden", "true");
      const image = lightboxImg.cloneNode();
      image.removeAttribute("id");
      plane.append(image);
      lightboxEl.append(plane);
      lightboxEl.classList.add("is-flying");
      plane.style.width = target.width + "px";
      plane.style.height = target.height + "px";
      const vector = frame => [frame.x, frame.y, frame.width, ...frame.crop.map(n => n / frame.width), frame.radius / frame.width];
      const first = vector(from);
      const last = vector(target);
      const velocity = current?.velocity || first.map(() => 0);
      const sample = ms => {
        const t = Math.min(1, ms / duration);
        const r = 1 - t;
        const distance = r ** 3 * (1 + 3 * t);
        const tangent = t * r ** 3;
        const values = last.map((v, i) => v + (first[i] - v) * distance + velocity[i] * duration * tangent);
        const [x, y, w, ...fractions] = values;
        const width = Math.max(1, w);
        return {
          frame: { x, y, width, height: width * target.height / target.width,
            crop: fractions.slice(0, 4).map(n => Math.max(0, n) * width), radius: Math.max(0, fractions[4]) * width },
          velocity: last.map((v, i) => (first[i] - v) * (-12 * t * r ** 2 / duration) + velocity[i] * r ** 2 * (1 - 4 * t))
        };
      };
      const steps = Math.ceil(duration / 8);
      const frames = Array.from({ length: steps + 1 }, (_, i) => {
        const { frame } = sample(i * duration / steps);
        return {
          transform: `translate3d(${frame.x}px, ${frame.y}px, 0) scale(${frame.width / target.width})`,
          clipPath: `inset(${frame.crop.map(n => n * target.width / frame.width + "px").join(" ")} round ${frame.radius * target.width / frame.width}px)`
        };
      });
      const motion = plane.animate(frames, { duration, fill: "both" });
      lightboxFlight = { motion, plane, sample };
      motion.onfinish = () => { if (lightboxFlight?.motion === motion) settleLightbox(); };
    }

    function lightboxTargetFrame() {
      const { left: x, top: y, width, height } = lightboxImg.getBoundingClientRect();
      if (!width || !height) return null;
      return { x, y, width, height, crop: [0, 0, 0, 0], radius: 0 };
    }

    function openLightbox(sourceImg) {
      if (!sourceImg?.src || sourceImg.closest(".gallery-slide[aria-hidden]") ||
          (isLightboxOpen() && !lightboxClosing)) return;
      const source = photoSourceFrame(sourceImg);
      const reopening = lightboxClosing;
      if (reopening && lightboxReturnFocus !== sourceImg) lightboxReturnFocus?.classList.remove("lightbox-source");
      clearTimeout(lightboxDismissTimer);
      ctx.overlays.hideGlossary();
      stopPagerHandoff();
      lightboxReturnFocus = sourceImg;
      const width = sourceImg.naturalWidth || sourceImg.width;
      const height = sourceImg.naturalHeight || sourceImg.height;
      lightboxImg.style.aspectRatio = width + " / " + height;
      lightboxImg.width = width;
      lightboxImg.height = height;
      lightboxImg.src = sourceImg.currentSrc || sourceImg.src;
      lightboxImg.alt = sourceImg.alt || "";
      const caption = sourceImg.dataset.caption || sourceImg.alt || "";
      lightboxCaption.textContent = caption;
      lightboxCaption.hidden = !caption;
      const original = sourceImg.dataset.original;
      lightboxOriginal.hidden = !original;
      if (original) lightboxOriginal.href = original;
      else lightboxOriginal.removeAttribute("href");
      if (!reopening) {
        lightboxPrevInert = ["appTopbar", "workspaceStage"].map(id => {
          const node = document.getElementById(id);
          const prev = node.inert;
          node.inert = true;
          return [node, prev];
        });
      }
      lightboxClosing = false;
      lightboxEl.inert = false;
      lightboxEl.classList.remove("is-closing");
      lightboxEl.classList.add("open");
      lightboxEl.setAttribute("aria-hidden", "false");
      const target = lightboxTargetFrame();
      lightboxClose.focus({ preventScroll: true });
      if (!ctx.reducedMotion.matches && target && (source || lightboxFlight)) {
        sourceImg.classList.add("lightbox-source");
        flyLightbox(target, reopening ? 280 : 380, source);
      } else {
        stopLightboxFlight();
      }
    }

    function closeLightbox() {
      if (!isLightboxOpen() || lightboxClosing) return;
      const source = photoSourceFrame(lightboxReturnFocus);
      const start = lightboxTargetFrame();
      lightboxClosing = true;
      lightboxEl.classList.add("is-closing");
      lightboxEl.classList.remove("open");
      lightboxEl.setAttribute("aria-hidden", "true");
      lightboxEl.inert = true;
      if (ctx.reducedMotion.matches) {
        settleLightbox();
      } else if (source && start &&
          (lightboxReturnFocus.currentSrc || lightboxReturnFocus.src) === lightboxImg.src) {
        flyLightbox(source, lightboxFlight ? 260 : 310, start);
      } else {
        stopLightboxFlight();
        lightboxDismissTimer = setTimeout(settleLightbox, 200);
      }
    }

    function cycleLightboxFocus(event) {
      event.preventDefault();
      if (lightboxClosing || lightboxOriginal.hidden) return;
      const target = document.activeElement === lightboxOriginal ? lightboxClose : lightboxOriginal;
      target.focus({ preventScroll: true });
    }

    function bindDrawerEvents() {
      detailSheet.addEventListener("pointerdown", stopPagerHandoff, { capture: true, passive: true });
      bindSheetGesture();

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
        stepVehicle(Number(button.dataset.step));
      });

      ctx.overlays.bindSheetBackdrop("detailDrawer");
      document.getElementById("btnCloseDrawer").addEventListener("click", () => {
        stopPagerHandoff();
        if (ctx.desktopWorkbench.matches) {
          setDesktopInspectorOpen(false);
          if (ctx.garage.isActive()) ctx.garage.restoreDetailFocus();
          else document.getElementById("resultToolbar").focus({ preventScroll: true });
          return;
        }
        ctx.overlays.closeOverlay();
      });

      document.getElementById("favoriteToggle").addEventListener("click", function () {
        const id = ctx.state.activeDrawerId;
        if (!id) return;
        ctx.runtime.updatePersonalRecord(id, { favorite: this.getAttribute("aria-pressed") !== "true" });
        updateFavoriteButton();
        ctx.runtime.syncFavoriteCount();
        ctx.catalog.syncGarageBadge(id);
        if (ctx.runtime.isGarageSavePending()) ctx.runtime.showToast("此浏览器当前无法保存收藏");
      });

      document.getElementById("drawerCompareBtn").addEventListener("click", function () {
        if (ctx.state.activeDrawerId) ctx.compare.toggleCompare(ctx.state.activeDrawerId);
      });

      const resizeHandle = document.getElementById("drawerResizeHandle");
      if (resizeHandle) {
        let resizing = null;
        const stage = document.getElementById("workspaceStage");
        resizeHandle.addEventListener("pointerdown", event => {
          if (!ctx.desktopWorkbench.matches || event.button !== 0) return;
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

      document.getElementById("drawerBody")?.addEventListener("click", event => {
        const img = event.target.closest(".vehicle-photo.is-ready img, .gallery-slide.is-ready img");
        if (img) openLightbox(img);
      });
      document.getElementById("drawerBody")?.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const img = event.target.closest(".vehicle-photo.is-ready img, .gallery-slide.is-ready img");
        if (!img) return;
        event.preventDefault();
        openLightbox(img);
      });
      document.getElementById("btnCloseLightbox")?.addEventListener("click", closeLightbox);
      lightboxEl.addEventListener("click", event => {
        if (event.target === lightboxEl) closeLightbox();
      });
      document.addEventListener("click", event => {
        if (!lightboxClosing || !lightboxFlight) return;
        const rect = photoSourceFrame(lightboxReturnFocus)?.visible;
        if (rect && event.clientX >= rect.left && event.clientX <= rect.right &&
            event.clientY >= rect.top && event.clientY <= rect.bottom) openLightbox(lightboxReturnFocus);
      });
      window.addEventListener("resize", () => {
        if (desktopFlight) settleDesktopFlight();
        if (lightboxFlight || lightboxClosing) settleLightbox();
      });
      ctx.reducedMotion.addEventListener("change", () => {
        if (lightboxFlight || lightboxClosing) settleLightbox();
        if (!ctx.reducedMotion.matches) return;
        settleDesktopFlight();
        stopPagerHandoff();
        const drawer = document.getElementById("detailDrawer");
        drawer.querySelector(".vehicle-gallery")?.dispatchEvent(new Event("vi-settle-gallery"));
        for (const animation of drawer.getAnimations({ subtree:true })) {
          if (animation.id === "vi-detail") animation.cancel();
        }
      });

      ctx.desktopWorkbench.addEventListener("change", syncInspectorMode);
    }

    return {
      applySavedInspectorWidth,
      setDesktopInspectorOpen,
      isDesktopInspectorClosed: () => desktopInspectorClosed,
      setDesktopInspectorClosedFlag: val => { desktopInspectorClosed = val; },
      syncInspectedCard,
      setInspectedCardKey: key => { inspectedCardKey = key; },
      stepVehicle,
      updateDockedPager,
      renderEmptyInspector,
      syncInspectorMode,
      openDrawer,
      warmVehiclePhoto,
      scheduleVisibleWarm,
      cancelVisibleWarm,
      updateFavoriteButton,
      updateDrawerCompareBtn,
      bindDrawerEvents,
      isLightboxOpen,
      closeLightbox,
      cycleLightboxFocus,
      getSheet: () => detailSheet,
      getBackdrop: () => detailScrim,
      getSpring: () => detailSpring,
      getClosingId: () => closingDrawerId,
      setClosingId: id => { closingDrawerId = id; },
      getDrawerReturn: () => drawerReturn,
      setDrawerReturn: val => { drawerReturn = val; },
      hasPendingRequest: () => Boolean(drawerRequest),
      getRequestId: () => drawerRequest?.id,
      clearRequest: () => {
        drawerRequest = null;
        stopPagerHandoff();
      },
      clearNearbyPhotos: () => {
        cancelVisibleWarm();
        nearbyDrawerPhotos.clear();
        warmedPhotos.clear();
      }
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createDetailDrawerModule = createDetailDrawerModule;
})();

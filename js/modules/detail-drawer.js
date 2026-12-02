"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createDetailDrawerModule(ctx) {
    const U = GTA_APP.utils;
    const INSPECTOR_WIDTH_KEY = "gta6_inspector_width_v1";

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

    function setDesktopInspectorOpen(open) {
      const docked = ctx.desktopWorkbench.matches;
      const anchor = docked ? ctx.filters.captureScrollAnchor() : null;
      const scroller = document.getElementById("appScroll");
      const shouldFlip = docked && ctx.state.view === "cards" && !ctx.reducedMotion.matches && desktopInspectorClosed === open;
      const prevRects = shouldFlip
        ? ctx.motion.captureFlip(document.querySelectorAll("#contentRoot .lookup-card"), { keyOf: el => el.dataset.cardKey, viewportEl: scroller, maxItems: 20 })
        : null;
      desktopInspectorClosed = !open;
      const stage = document.getElementById("workspaceStage");
      stage.classList.toggle("is-inspector-closed", desktopInspectorClosed);
      if (docked) {
        detailSheet.inert = desktopInspectorClosed;
        detailSheet.setAttribute("aria-hidden", String(desktopInspectorClosed));
        if (desktopInspectorClosed) syncInspectedCard(null);
        if (anchor) ctx.filters.restoreScrollAnchor(anchor);
        if (shouldFlip && prevRects?.size) {
          ctx.motion.playFlip(document.querySelectorAll("#contentRoot .lookup-card"), prevRects, { keyOf: el => el.dataset.cardKey, viewportEl: scroller, maxItems: 20 });
        }
        ctx.syncUrlState();
      }
    }

    function createDrawerImage(vehicle) {
      const photo = ctx.catalog.getVehiclePhoto(vehicle);
      if (!photo) return null;
      const image = new Image(photo.width, photo.height);
      image.alt = U.vehicleDisplayName(vehicle) + "外观";
      image.draggable = false;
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

    function updateDockedPager(list, id, step = 0) {
      vehiclePager.hidden = false;
      const index = list.findIndex(item => item.id === id);
      const countText = index < 0 ? (list.length ? "— / " + list.length : "0 / 0") : (index + 1) + " / " + list.length;
      ctx.motion.rollText(vehiclePager.querySelector(".pager-count"), countText, { dir: step });
      const progress = index >= 0 && list.length > 0 ? (index + 1) / list.length : 0;
      vehiclePager.style.setProperty("--pager-progress", String(progress));
      vehiclePager.querySelectorAll("button[data-step]").forEach(button => {
        button.disabled = list.length < 1 || (index >= 0 && list.length < 2);
      });
      warmDrawerNeighbors(list, index);
    }

    function renderEmptyInspector() {
      ctx.state.activeDrawerId = null;
      syncInspectedCard(null);
      document.getElementById("drawerHeaderTitle").innerHTML = "<span><strong>未选中车辆</strong></span>";
      detailSheet.querySelector(".drawer-actions").hidden = true;
      ctx.motion.rollText(vehiclePager.querySelector(".pager-count"), "0 / 0");
      vehiclePager.style.setProperty("--pager-progress", "0");
      vehiclePager.querySelectorAll("button[data-step]").forEach(btn => { btn.disabled = true; });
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

    function detailSpecifications(v, ranks) {
      const metric = ({ key, label }) => {
        const value = v.stats?.[key];
        const width = value == null ? 0 : Math.max(0, Math.min(100, value * 10));
        return '<div class="spec-meter"><div><span>' + label + "</span><b>" + (value == null ? "—" : Number(value).toFixed(1)) +
          '</b></div><span aria-hidden="true"><i style="width:' + width + '%"' + (width === 0 ? " data-empty" : "") + "></i></span></div>";
      };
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
        '<span class="prototype-price' + (price ? "" : " is-missing") + '">' + (price ? "参考价 " + U.escHtml(price) : "暂无报价") +
        '</span></div><div class="prototype-models">' + ctx.catalog.prototypeRows(v) + "</div></section>" +
        '<section class="spec-performance" aria-label="车辆性能">' + U.STAT_DEFS.map(metric).join("") + ranks +
        '<div class="spec-rating"><strong>评级</strong><span class="spec-rating-values"><span class="spec-rating-item" aria-label="柏油评级 ' + (v.ratingOnRoad ?? "暂无") + '">' + U.ratingValueMarkup(v.ratingOnRoad, U.roadGlyph) + '</span><span class="spec-rating-item" aria-label="越野评级 ' + (v.ratingOffRoad ?? "暂无") + '">' + U.ratingValueMarkup(v.ratingOffRoad, U.terrainGlyph) + "</span></span></div></section>" +
        '<dl class="spec-facts">' +
        fact("登记成本", regFee || "暂无", v.regFeeStatus ? "none" : regFee ? "value" : "missing") +
        fact("出售价值", sellValue || "暂无", sellValue ? "value" : "missing") +
        fact("追踪器", trackerText, trackerTone, "spec-tracker") +
        '<div class="spec-fact spec-fact--' + domainTone + ' spec-domain"><dt><button type="button" class="term-help" data-term="domain" aria-label="改装领域说明" aria-expanded="false">改装领域</button></dt><dd id="drawerDomain">' +
        drawerDomainLabel(domain) + "</dd></div></dl>";
    }

    function updateFavoriteButton() {
      const button = document.getElementById("favoriteToggle");
      const pagerBtn = document.getElementById("pagerFavBtn");
      const selected = U.isFavorite(ctx.state.garage[ctx.state.activeDrawerId]);
      button.setAttribute("aria-pressed", String(selected));
      button.querySelector("span").textContent = selected ? "已收藏" : "收藏";
      button.setAttribute("aria-label", selected ? "取消收藏" : "收藏");
      if (pagerBtn) {
        pagerBtn.setAttribute("aria-pressed", String(selected));
        pagerBtn.setAttribute("aria-label", selected ? "取消收藏" : "收藏");
      }
    }

    function updateDrawerCompareBtn() {
      const btn = document.getElementById("drawerCompareBtn");
      const pagerBtn = document.getElementById("pagerCompareBtn");
      const selected = ctx.state.compareIds.includes(ctx.state.activeDrawerId);
      const svg = selected ? U.compareSelectedGlyph : U.compareGlyph;
      btn.innerHTML = svg + "<span>" + (selected ? "已加入对比" : "加入对比") + "</span>";
      btn.setAttribute("aria-pressed", String(selected));
      btn.setAttribute("aria-label", selected ? "从对比移除此车" : "加入对比");
      if (pagerBtn) {
        pagerBtn.innerHTML = svg;
        pagerBtn.setAttribute("aria-pressed", String(selected));
        pagerBtn.setAttribute("aria-label", selected ? "从对比移除此车" : "加入对比");
      }
      const openBtn = document.getElementById("btnShowDrawerCompare");
      openBtn.hidden = ctx.state.compareIds.length < 2;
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

    async function openDrawer(id, trigger = document.activeElement, { auto = false, force = false, fromPager = false, step = 0, instant = false } = {}) {
      const v = ctx.runtime.VEHICLE_MAP[id];
      if (!v) return;
      const docked = ctx.desktopWorkbench.matches;
      if (docked && desktopInspectorClosed && !auto) {
        setDesktopInspectorOpen(true);
        force = true;
      }
      const switching = docked || ctx.overlays.getOpenLayer() === "detailDrawer";
      if (!force && switching && id === ctx.state.activeDrawerId) {
        drawerRequest = null;
        return;
      }
      const now = Date.now();
      const isFastSwitch = switching && !auto && step !== 0 && (now - lastDrawerSwitchAt < 200);
      if (switching && !auto) lastDrawerSwitchAt = now;
      const request = { id };
      drawerRequest = request;
      let image = nearbyDrawerPhotos.get(id) || createDrawerImage(v);
      const photoReady = image?.decode().then(() => true, () => false);
      if (fromPager && switching && photoReady && !await photoReady) image = null;
      if (drawerRequest !== request) return;
      drawerRequest = null;
      if (!docked && !switching && !trigger?.isConnected) return;
      const body = document.getElementById("drawerBody");
      const previousScroll = (!docked && switching) || fromPager ? body.scrollTop : 0;
      const title = document.getElementById("drawerHeaderTitle");
      const actions = detailSheet.querySelector(".drawer-actions");
      actions.hidden = false;
      updateDockedPager(ctx.filters.getFilteredVehicles(), id, step);
      ctx.state.activeDrawerId = id;
      syncInspectedCard(id);
      ctx.syncUrlState();

      const typeSub = U.escHtml(v.type || "");
      const subParts = [v.nameZh ? `<span lang="en">${U.vehicleNameMarkup(v.nameEn)}</span>` : "", typeSub].filter(Boolean).join(" · ");
      title.getAnimations?.().forEach(a => a.cancel());
      title.innerHTML = `
      ${ctx.runtime.emblem("game", v.gameBrandKey)}<span><strong>${U.vehicleNameMarkup(v.nameZh || v.nameEn)}</strong>
      ${subParts ? `<small>${subParts}</small>` : ""}</span>`;
      updateDrawerCompareBtn();
      updateFavoriteButton();

      const onRank = ctx.runtime.getSubTypeRank(v, "onRoad");
      const offRank = ctx.runtime.getSubTypeRank(v, "offRoad");
      const rankHtml = (onRank || offRank) ? `
      <div class="rank-lines">
        ${onRank ? `<span>${U.escHtml(v.type)}柏油 第${onRank.rank}/${onRank.total}</span>` : ""}
        ${offRank ? `<span>${U.escHtml(v.type)}越野 第${offRank.rank}/${offRank.total}</span>` : ""}
      </div>
    ` : "";

      const g = ctx.state.garage[v.id] || { status: "", note: "" };
      const contents = detailSpecifications(v, rankHtml);
      const oldPerformance = switching ? body.querySelector(".spec-performance") : null;
      const oldBars = oldPerformance ? Array.from(oldPerformance.querySelectorAll(".spec-meter i")) : [];
      const oldWidths = oldBars.map(bar => getComputedStyle(bar).width);
      const rawNote = g.note || "";
      const hasNote = Boolean(rawNote.trim());
      const saveText = ctx.runtime.isGarageSavePending() ? "此浏览器当前无法保存" : "✓ 已存本机";
      const noteSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h9l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19.5Z"/><path d="M14 3v5h5M8 13h8M8 17h5"/></svg>';
      const editNoteSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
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
      if (oldPerformance) {
        const nextPerformance = body.querySelector(".spec-performance");
        const nextMeters = nextPerformance.querySelectorAll(".spec-meter");
        const widths = [];
        oldPerformance.classList.toggle("is-fast-switch", isFastSwitch || instant || ctx.reducedMotion.matches);
        oldPerformance.querySelectorAll(".spec-meter").forEach((meter, index) => {
          meter.querySelector("b").textContent = nextMeters[index].querySelector("b").textContent;
          const nextBar = nextMeters[index].querySelector("i");
          widths.push(nextBar.style.width);
          oldBars[index].toggleAttribute("data-empty", nextBar.hasAttribute("data-empty"));
          oldBars[index].style.width = oldWidths[index];
        });
        oldPerformance.querySelectorAll(".rank-lines, .spec-rating").forEach(element => element.remove());
        oldPerformance.append(...nextPerformance.querySelectorAll(".rank-lines, .spec-rating"));
        nextPerformance.replaceWith(oldPerformance);
        oldPerformance.getBoundingClientRect();
        oldBars.forEach((bar, index) => { bar.style.width = widths[index]; });
      }
      const domain = U.vehicleDomain(v);
      if (domain && domain !== "无" && !modShopByDomain.size) {
        modShopRequest ||= U.loadData("./data/references.json?v=20261127d").then(({ modShops = [] }) => {
          modShopByDomain = new Map(modShops.filter(shop => shop.domain && shop.name).map(shop => [shop.domain, shop]));
        }).catch(() => { modShopRequest = undefined; });
        const domainField = body.querySelector("#drawerDomain");
        modShopRequest.then(() => {
          if (domainField.isConnected) domainField.innerHTML = drawerDomainLabel(domain);
        });
      }
      let photoFigure = null;
      if (image) {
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
        if (switching || (image.complete && image.naturalWidth > 0)) {
          figure.classList.add("is-ready");
        } else {
          photoReady.then(ready => {
            if (!ready) { figure.remove(); if (!docked) detailSpring?.refreshMeasure?.(); return; }
            figure.classList.add("is-ready");
          });
        }
        body.prepend(figure);
        photoFigure = figure;
      }

      if (switching && !auto && !instant && !ctx.reducedMotion.matches) {
        const slideX = step !== 0 ? (step > 0 ? 1 : -1) * (isFastSwitch ? 4 : 10) : 0;
        const slideY = step === 0 ? 6 : 0;
        const slideDur = isFastSwitch ? 140 : 240;
        const slideOpts = { duration: slideDur, easing: "cubic-bezier(.16, 1, .3, 1)" };
        title.animate?.(
          [{ opacity: step ? 0.45 : 0.68, transform: `translate3d(${slideX}px, ${slideY}px, 0)` }, { opacity: 1, transform: "none" }],
          slideOpts
        );
        photoFigure?.animate?.(
          [{ opacity: step ? 0.55 : 0.72, transform: `translate3d(${slideX}px, ${slideY}px, 0)` }, { opacity: 1, transform: "none" }],
          slideOpts
        );
      }

      setupNoteSection(document.getElementById("personalRecord"), v.id, editNoteSvg);

      body.scrollTop = previousScroll;
      if (!docked) {
        document.getElementById("drawerBackdrop").classList.add("open");
        if (!switching) {
          ctx.overlays.openOverlay("detailDrawer", trigger, "btnCloseDrawer");
        } else {
          detailSpring?.refreshMeasure?.();
        }
      }
      if (!switching && !auto && docked) ctx.motion.revealGroup(Array.from(body.children).filter(panel => !panel.matches(".vehicle-photo")), 3);
    }

    function syncInspectorMode() {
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
          const list = ctx.filters.getFilteredVehicles();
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
        getBgTargets: () => {
          const searchOverlay = document.getElementById("searchOverlay");
          return [
            document.getElementById("appTopbar"),
            document.getElementById("appScroll"),
            searchOverlay?.classList.contains("is-visible") ? searchOverlay : null
          ];
        },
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
        getBarTracks: () => document.querySelectorAll("#drawerBody .spec-meter > span"),
        isEnabled: () => ctx.phoneSheet.matches,
        isOpen: () => ctx.overlays.getOpenLayer() === "detailDrawer",
        onReopen: () => {
          if (ctx.overlays.getOpenLayer() === "detailDrawer") return;
          const lastId = closingDrawerId;
          if (lastId && !ctx.state.activeDrawerId) ctx.state.activeDrawerId = lastId;
          ctx.overlays.setReturnFocus(document.activeElement === document.body ? null : document.activeElement);
          ctx.overlays.setOpenLayer("detailDrawer");
          detailSheet.inert = false;
          detailSheet.classList.add("open");
          detailSheet.setAttribute("aria-hidden", "false");
          document.getElementById("btnCloseDrawer").focus({ preventScroll: true });
          detailScrim.classList.add("open");
          const keepSearchBackdrop = Boolean(ctx.searchOverlay?.isOpen() && !ctx.desktopWorkbench.matches);
          ["appTopbar", "appMain", ...(keepSearchBackdrop ? ["searchOverlay"] : [])].forEach(key => { document.getElementById(key).inert = true; });
          document.body.classList.add("layer-open");
          ctx.syncUrlState();
        },
        onDismissRequest: velocity => ctx.overlays.closeOverlay(velocity),
        onSettled: ({ closed }) => {
          if (closed && ctx.overlays.getOpenLayer() !== "detailDrawer") {
            detailSheet.inert = true;
            closingDrawerId = null;
          }
        }
      });
      ctx.phoneSheet.addEventListener("change", () => detailSpring.reset());
    }

    const lightboxEl = document.getElementById("photoLightbox");
    const lightboxImg = document.getElementById("lightboxImage");
    const lightboxCaption = document.getElementById("lightboxCaption");
    let lightboxReturnFocus = null;
    let lightboxPrevInert = [];

    function isLightboxOpen() {
      return Boolean(lightboxEl && lightboxEl.classList.contains("open"));
    }

    function openLightbox(sourceImg) {
      if (!lightboxEl || !sourceImg?.src) return;
      ctx.overlays.hideGlossary();
      lightboxReturnFocus = sourceImg;
      lightboxImg.src = sourceImg.currentSrc || sourceImg.src;
      lightboxImg.alt = sourceImg.alt || "";
      const caption = sourceImg.dataset.caption || sourceImg.alt || "";
      lightboxCaption.textContent = caption;
      lightboxCaption.hidden = !caption;
      lightboxPrevInert = ["appTopbar", "workspaceStage"].map(id => {
        const node = document.getElementById(id);
        const prev = node ? node.inert : false;
        if (node) node.inert = true;
        return [node, prev];
      });
      lightboxEl.inert = false;
      lightboxEl.classList.add("open");
      lightboxEl.setAttribute("aria-hidden", "false");
      document.getElementById("btnCloseLightbox").focus({ preventScroll: true });
    }

    function closeLightbox() {
      if (!isLightboxOpen()) return;
      lightboxEl.classList.remove("open");
      lightboxEl.setAttribute("aria-hidden", "true");
      lightboxEl.inert = true;
      for (const [node, prev] of lightboxPrevInert) {
        if (node) node.inert = prev;
      }
      lightboxPrevInert = [];
      if (ctx.desktopWorkbench.matches && desktopInspectorClosed) {
        detailSheet.inert = true;
      }
      const target = lightboxReturnFocus?.isConnected ? lightboxReturnFocus : document.getElementById("drawerBody");
      lightboxReturnFocus = null;
      target?.focus({ preventScroll: true });
    }

    function bindDrawerEvents() {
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
        const list = ctx.filters.getFilteredVehicles();
        if (!list.length) return;
        const step = Number(button.dataset.step);
        const index = list.findIndex(v => v.id === (drawerRequest?.id ?? ctx.state.activeDrawerId));
        const next = index < 0 ? list[0] : list[(index + step + list.length) % list.length];
        ctx.catalog.syncGarageBadge(ctx.state.activeDrawerId);
        openDrawer(next.id, ctx.overlays.getReturnFocus(), { fromPager: true, step });
      });

      document.getElementById("drawerBackdrop").addEventListener("click", () => ctx.overlays.closeOverlay());
      document.getElementById("btnCloseDrawer").addEventListener("click", () => {
        if (ctx.desktopWorkbench.matches) {
          setDesktopInspectorOpen(false);
          document.getElementById("resultToolbar").focus({ preventScroll: true });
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
        const img = event.target.closest(".vehicle-photo.is-ready img");
        if (img) openLightbox(img);
      });
      document.getElementById("drawerBody")?.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const img = event.target.closest(".vehicle-photo.is-ready img");
        if (!img) return;
        event.preventDefault();
        openLightbox(img);
      });
      document.getElementById("btnCloseLightbox")?.addEventListener("click", closeLightbox);
      lightboxEl?.addEventListener("click", event => {
        if (event.target === lightboxEl) closeLightbox();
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
      updateDockedPager,
      renderEmptyInspector,
      syncInspectorMode,
      openDrawer,
      updateFavoriteButton,
      updateDrawerCompareBtn,
      bindDrawerEvents,
      isLightboxOpen,
      closeLightbox,
      getSheet: () => detailSheet,
      getBackdrop: () => detailScrim,
      getSpring: () => detailSpring,
      getClosingId: () => closingDrawerId,
      setClosingId: id => { closingDrawerId = id; },
      getDrawerReturn: () => drawerReturn,
      setDrawerReturn: val => { drawerReturn = val; },
      hasPendingRequest: () => Boolean(drawerRequest),
      getRequestId: () => drawerRequest?.id,
      clearRequest: () => { drawerRequest = null; },
      clearNearbyPhotos: () => nearbyDrawerPhotos.clear()
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createDetailDrawerModule = createDetailDrawerModule;
})();

"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createOverlaysModule(ctx) {
    const U = GTA_APP.utils;

    const MOBILE_SORT_LABELS = {
      realPriceMin: "参考价",
      ratingOnRoad: "柏油评级",
      ratingOffRoad: "越野评级",
      onRoad: "柏油操控",
      offRoad: "越野操控"
    };

    const GLOSSARY_TERMS = {
      tracker: { title: "追踪器等级", text: "无 / 普通 / 高级 / 军用：街头盗窃或转移载具时对应的安保与破解难度。" },
      rigidity: { title: "刚度", text: "0–10 分抗变形与耐撞性能，分数越高在碰撞中越耐冲击。" },
      regFee: { title: "登记成本", text: "将该载具合法登记入个人车库/名下所需的游戏内费用（越低越省）。" },
      domain: { title: "改装领域", text: "部分载具拥有专属改装工坊（如改装车、低底盘等），无则使用通用工坊。" }
    };

    let openLayer = null;
    let closingSheet = null;
    let returnFocus = null;
    let savedSearchOverlayScroll = 0;
    let sortSpring = null;

    const glossaryPopover = document.getElementById("glossaryPopover");
    let glossaryAnchor = null;

    const sheetBackdrops = {
      detailDrawer: "drawerBackdrop",
      filterDrawer: "filterBackdrop",
      sortDrawer: "sortBackdrop",
      brandSheet: "brandSheetBackdrop"
    };
    const sheetTriggers = {
      filterDrawer: "mobileFilterTrigger",
      sortDrawer: "mobileSortTrigger",
      brandSheet: "brandDirectoryToggle"
    };

    function finishSheetClose(id, interrupted = false) {
      if (closingSheet?.id !== id) return;
      const { release, restoreChildren, spring } = closingSheet;
      closingSheet = null;
      document.getElementById(sheetBackdrops[id]).classList.remove("is-closing");
      const layer = document.getElementById(id);
      layer.inert = true;
      restoreChildren?.();
      if (interrupted) spring?.reset();
      release(!interrupted);
    }

    function reopenSheet(id, closeId) {
      if (closingSheet?.id !== id) return false;
      closingSheet.restoreChildren?.();
      closingSheet = null;
      openLayer = id;
      const layer = document.getElementById(id);
      const backdrop = document.getElementById(sheetBackdrops[id]);
      backdrop.classList.remove("is-closing");
      backdrop.classList.add("open");
      layer.classList.add("open");
      layer.setAttribute("aria-hidden", "false");
      layer.inert = false;
      if (id !== "detailDrawer") {
        document.getElementById("appTopbar").inert = true;
        document.getElementById("appMain").inert = true;
        document.body.classList.add("layer-open");
      }
      document.getElementById(sheetTriggers[id])?.setAttribute("aria-expanded", "true");
      document.getElementById(closeId).focus({ preventScroll: true });
      return true;
    }

    function bindSheetBackdrop(id) {
      const backdrop = document.getElementById(sheetBackdrops[id]);
      let startedHere = false;
      document.addEventListener("pointerdown", event => {
        startedHere = event.target === backdrop && event.isPrimary && event.button === 0 && openLayer === id &&
          !document.getElementById(id).classList.contains("spring-moving");
      }, { capture: true });
      backdrop.addEventListener("pointercancel", () => { startedHere = false; });
      backdrop.addEventListener("click", event => {
        const close = startedHere && event.target === backdrop && openLayer === id;
        startedHere = false;
        if (close) closeOverlay();
      });
    }

    // Offset the actual content inside a moving sheet. No second spring
    // competes with its gesture-controlled outer surface.
    const railMotions = new Set();
    ctx.reducedMotion.addEventListener("change", event => {
      if (event.matches) for (const motion of railMotions) motion.cancel();
    });
    function revealControls(panel,selector,side=false) {
      if (ctx.reducedMotion.matches) return;
      const nodes = [...panel.querySelectorAll(selector)].filter(el=>!el.hidden).slice(0,10);
      for (const [i,el] of nodes.entries()) {
        el.getAnimations().filter(a=>a.id==="vi-rail").forEach(a=>a.cancel());
        const motion = el.animate([
          {opacity:.28,translate:side ? "12px 0" : "0 8px"},{opacity:1,translate:"0 0"}
        ],{duration:side ? 335 : 295,delay:34+Math.min(i,6)*(side ? 18 : 16),easing:"cubic-bezier(.18,.74,.19,1)",fill:"backwards",id:"vi-rail"});
        railMotions.add(motion);
        motion.onfinish = motion.oncancel = () => railMotions.delete(motion);
      }
    }

    function openOverlay(id, trigger, closeId) {
      if (closingSheet) finishSheetClose(closingSheet.id, true);
      ctx.compare.hideCompareNotice();
      const layer = document.getElementById(id);
      const detailSpring = ctx.drawer.getSpring();
      const startY = id === "detailDrawer" && ctx.phoneSheet.matches ? detailSpring?.readY() ?? 0 : 0;
      const keepSearchBackdrop = Boolean(ctx.searchOverlay?.isOpen() && !ctx.desktopWorkbench.matches);
      if (keepSearchBackdrop) savedSearchOverlayScroll = document.getElementById("searchScroll")?.scrollTop || 0;
      returnFocus = trigger;
      openLayer = id;
      layer.inert = false;
      layer.classList.add("open");
      layer.setAttribute("aria-hidden", "false");
      document.getElementById(closeId).focus({ preventScroll: true });
      const bgKeys = id === "compareModalBackdrop" && ctx.desktopWorkbench.matches
        ? ["appTopbar", "appMain", "detailDrawer"]
        : keepSearchBackdrop
          ? ["appTopbar", "appMain", "searchOverlay"]
          : ["appTopbar", "appMain"];
      bgKeys.forEach(key => { document.getElementById(key).inert = true; });
      document.getElementById("garageView").inert = true;
      document.body.classList.add("layer-open");
      if (id === "detailDrawer") detailSpring?.open(startY);
      if (id === "filterDrawer") ctx.filters.getSpring()?.open();
      if (id === "sortDrawer") sortSpring?.open();
      if (id === "sortDrawer") revealControls(layer,"#sortDrawerFields > *,#sortDrawerDirection");
      if (id === "filterDrawer") revealControls(layer,"#filterDrawerBody .filter-choice-row");
      if (id === "brandSheet") ctx.brands.getSheetSpring()?.open();
    }

    function closeOverlay(flingVelocity = null) {
      ctx.drawer.clearRequest();
      if (!openLayer) return;
      const layer = document.getElementById(openLayer);
      const wasDrawer = openLayer === "detailDrawer";
      const wasFilterDrawer = openLayer === "filterDrawer";
      const wasSortDrawer = openLayer === "sortDrawer";
      const wasBrandSheet = openLayer === "brandSheet";
      const drawerReturn = ctx.drawer.getDrawerReturn();
      if (!wasDrawer && !wasFilterDrawer && !wasSortDrawer && !wasBrandSheet && drawerReturn) {
        const { trigger, scrollTop } = drawerReturn;
        ctx.drawer.setDrawerReturn(null);
        layer.classList.remove("open");
        document.getElementById("drawerBackdrop").classList.add("open");
        const compareButton = document.getElementById("btnShowDrawerCompare");
        const focusId = compareButton.hidden ? "drawerCompareBtn" : compareButton.id;
        openOverlay("detailDrawer", trigger, focusId);
        layer.inert = true;
        layer.setAttribute("aria-hidden", "true");
        document.getElementById("drawerBody").scrollTop = scrollTop;
        return;
      }
      const detailSpring = ctx.drawer.getSpring();
      const filterSpring = ctx.filters.getSpring();
      const activeSpring = wasDrawer ? detailSpring
        : wasFilterDrawer ? filterSpring
        : wasSortDrawer ? sortSpring
        : wasBrandSheet ? ctx.brands.getSheetSpring()
        : null;
      const startY = activeSpring && ctx.phoneSheet.matches ? activeSpring.readY() ?? 0 : 0;
      const velocity = typeof flingVelocity === "number" ? flingVelocity : (activeSpring?.velocity ?? 0);
      const drawerId = ctx.state.activeDrawerId || ctx.drawer.getClosingId();
      const keepClosingInteractive = Boolean(activeSpring && ctx.phoneSheet.matches && !ctx.reducedMotion.matches);
      const id = openLayer;
      ctx.drawer.setClosingId(keepClosingInteractive && wasDrawer ? drawerId : null);
      openLayer = null;
      if (wasDrawer && !ctx.desktopWorkbench.matches) ctx.state.activeDrawerId = null;
      const keepSearchBackdrop = Boolean(ctx.searchOverlay?.isOpen() && !ctx.desktopWorkbench.matches);
      const bgKeys = ctx.desktopWorkbench.matches
        ? ["appTopbar", "appMain", "detailDrawer"]
        : keepSearchBackdrop
          ? ["appTopbar", "searchOverlay"]
          : ["appTopbar", "appMain"];
      const previousFocus = returnFocus;
      const shortClose = keepClosingInteractive && !wasDrawer;
      let backgroundReleased = false;
      function unlockBackground() {
        if (backgroundReleased) return;
        backgroundReleased = true;
        bgKeys.forEach(key => { document.getElementById(key).inert = false; });
        document.getElementById("garageView").inert = false;
        if (keepSearchBackdrop) {
          const searchScrollEl = document.getElementById("searchScroll");
          if (searchScrollEl) searchScrollEl.scrollTop = savedSearchOverlayScroll;
        }
        document.body.classList.remove("layer-open");
      }
      function releaseBackground(restoreFocus = true) {
        unlockBackground();
        let trigger = previousFocus;
        const garageDrawer = wasDrawer && ctx.garage.isActive();
        if (wasDrawer && !garageDrawer && !trigger?.isConnected) {
          trigger = Array.from(document.querySelectorAll("#contentRoot [data-id]")).find(row => row.dataset.id === drawerId)
            ?.querySelector(".result-card-main, .table-car-link");
        }
        const fallback = document.getElementById(keepSearchBackdrop ? "searchInput" : ctx.garage.isActive() ? "garageTitle" : "resultToolbar");
        if (restoreFocus && (!shortClose || document.activeElement === document.body)) {
          if (garageDrawer) ctx.garage.restoreDetailFocus();
          else (trigger?.isConnected ? trigger : fallback).focus({ preventScroll: true });
        }
        returnFocus = null;
      }

      if (keepClosingInteractive) {
        const children = shortClose ? [...layer.children].filter(child => !child.inert) : [];
        closingSheet = {
          id, release: releaseBackground, short: shortClose, spring: activeSpring,
          restoreChildren: () => children.forEach(child => { child.inert = false; })
        };
        document.getElementById(sheetBackdrops[id]).classList.add("is-closing");
        if (layer.contains(document.activeElement)) document.activeElement.blur();
        if (shortClose) {
          for (const child of children) child.inert = true;
          unlockBackground();
        }
      }
      document.getElementById("drawerBackdrop").classList.remove("open");
      if (wasFilterDrawer) {
        ctx.filters.getBackdrop().classList.remove("open");
        document.getElementById("mobileFilterTrigger")?.setAttribute("aria-expanded", "false");
      }
      if (wasSortDrawer) {
        document.getElementById("sortBackdrop").classList.remove("open");
        document.getElementById("mobileSortTrigger").setAttribute("aria-expanded", "false");
      }
      if (wasBrandSheet) ctx.brands.onSheetClosed();
      if (wasDrawer && ctx.state.favoritesOnly && !U.isFavorite(ctx.state.garage[drawerId])) ctx.renderMain();
      if (!keepClosingInteractive) releaseBackground();
      layer.classList.remove("open");
      layer.setAttribute("aria-hidden", "true");
      layer.inert = !keepClosingInteractive;
      if (activeSpring) activeSpring.close(startY, velocity);
      if (wasDrawer) {
        ctx.drawer.clearNearbyPhotos();
        ctx.catalog.syncGarageBadge(drawerId);
        ctx.syncUrlState();
      }
    }

    function handleLayerKey(e) {
      if (closingSheet && !openLayer && !closingSheet.short) {
        if (e.key === "Tab" || e.key === "Escape") e.preventDefault();
        return true;
      }
      if (!openLayer && !(ctx.drawer.hasPendingRequest() && e.key === "Escape")) return false;
      if (e.key === "Escape") {
        e.preventDefault();
        closeOverlay();
      }
      if (e.key === "Tab" && openLayer) {
        const items = Array.from(document.getElementById(openLayer).querySelectorAll('a[href],button,input,textarea,select,summary,[tabindex="0"]'))
          .filter(node => node.tabIndex >= 0 && !node.matches(":disabled") && !node.closest("[inert]") &&
            node.getClientRects().length && getComputedStyle(node).visibility === "visible");
        const first = items[0], last = items.at(-1);
        if (!first) return true;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      return true;
    }

    function updateSortButtonUI() {
      const label = document.getElementById("sortDirLabel");
      const icon = document.getElementById("sortDirIcon");
      const isDefault = ctx.state.sortField === "default";
      document.getElementById("sortDirBtn").hidden = isDefault;
      const field = document.getElementById("sortFieldSelect").selectedOptions[0];
      const arrow = ctx.state.sortDir === "asc" ? " ↑" : " ↓";
      const sortSummary = document.getElementById("sortSummary");
      sortSummary.textContent = isDefault ? "排序" : field.textContent + arrow;
      sortSummary.parentElement.setAttribute("aria-label", isDefault ? "排序" : `排序，${sortSummary.textContent}`);
      const mobileSort = document.getElementById("mobileSortTrigger");
      const mobileFieldLabel = MOBILE_SORT_LABELS[ctx.state.sortField] || field.textContent;
      mobileSort.dataset.sorted = String(!isDefault);
      sortSummary.parentElement.parentElement.dataset.sorted = String(!isDefault);
      mobileSort.querySelector("span").textContent = isDefault ? "排序" : mobileFieldLabel + arrow;
      mobileSort.setAttribute("aria-label", sortSummary.parentElement.getAttribute("aria-label"));
      if (ctx.state.sortDir === "asc") {
        label.textContent = "从低到高";
        icon.style.transform = "rotate(180deg)";
      } else {
        label.textContent = "从高到低";
        icon.style.transform = "rotate(0deg)";
      }
    }

    function backgroundTargets() {
      const search = document.getElementById("searchOverlay");
      return [document.getElementById("appTopbar"),
        search?.classList.contains("is-visible") ? search : document.getElementById("appScroll")];
    }
    function fullPageMotion(dim) {
      return { scaleDrop: .012, sink: 5, dim, originOffset: el => -el.offsetTop };
    }

    function bindSortDrawer() {
      const trigger = document.getElementById("mobileSortTrigger");
      const panel = document.getElementById("sortDrawer");
      const backdrop = document.getElementById("sortBackdrop");
      const form = document.getElementById("sortDrawerForm");
      const fields = document.getElementById("sortDrawerFields");
      const direction = document.getElementById("sortDrawerDirection");
      const select = document.getElementById("sortFieldSelect");
      const optionMarkup = option => `<label><input type="radio" name="field" value="${U.escHtml(option.value)}"><span>${U.escHtml(option.textContent)}</span></label>`;
      fields.innerHTML = Array.from(select.children, group => {
        if (group.tagName === "OPTION") return '<div class="sort-choices">' + optionMarkup(group) + "</div>";
        return `<fieldset><legend>${U.escHtml(group.label)}</legend><div class="sort-choices">${Array.from(group.children, optionMarkup).join("")}</div></fieldset>`;
      }).join("");
      sortSpring = ctx.motion.createSpringDrawer({
        panel,
        getBgTargets: backgroundTargets,
        backgroundMotion: fullPageMotion(.31),
        handleSelector: ".sheet-grabber, .filter-drawer-head",
        scrollEl: form,
        backdrop,
        isEnabled: () => ctx.phoneSheet.matches,
        isOpen: () => openLayer === "sortDrawer",
        onDismissRequest: velocity => closeOverlay(velocity),
        onReopen: () => reopenSheet("sortDrawer", "btnCloseSortDrawer"),
        onSettled: ({ closed }) => { if (closed) finishSheetClose("sortDrawer"); }
      });
      trigger.addEventListener("click", () => {
        form.elements.field.value = ctx.state.sortField;
        form.elements.direction.value = ctx.state.sortDir;
        direction.disabled = ctx.state.sortField === "default";
        form.scrollTop = 0;
        trigger.setAttribute("aria-expanded", "true");
        backdrop.classList.add("open");
        openOverlay("sortDrawer", trigger, "btnCloseSortDrawer");
      });
      form.addEventListener("change", event => {
        if (event.target.name !== "field") return;
        const field = event.target.value;
        direction.disabled = field === "default";
        form.elements.direction.value = field === ctx.state.sortField ? ctx.state.sortDir : field === "regFee" ? "asc" : "desc";
      });
      form.addEventListener("submit", event => {
        event.preventDefault();
        const field = form.elements.field.value;
        const dir = form.elements.direction.value;
        closeOverlay();
        if (field === ctx.state.sortField && dir === ctx.state.sortDir) return;
        ctx.state.sortField = select.value = field;
        ctx.state.sortDir = dir;
        updateSortButtonUI();
        ctx.renderMain({ flip: true, reason: "sort" });
      });
      document.getElementById("btnCloseSortDrawer").addEventListener("click", () => closeOverlay());
      bindSheetBackdrop("sortDrawer");
      ctx.desktopWorkbench.addEventListener("change", () => {
        if (ctx.desktopWorkbench.matches && openLayer === "sortDrawer") closeOverlay();
        sortSpring.reset();
      });
    }

    function bindPersonalEvents(panel) {
      const trigger = document.getElementById("siteMenuTrigger");
      trigger.addEventListener("click", () => {
        ctx.drawer.clearRequest();
        ctx.compare.hideCompareNotice();
        trigger.focus({ preventScroll: true });
        panel.showModal();
        revealControls(panel,".personal-atlas-title,.personal-atlas-btn,.personal-actions > .personal-action",true);
        trigger.setAttribute("aria-expanded", "true");
      });
      panel.addEventListener("close", () => {
        trigger.setAttribute("aria-expanded", String(panel.open));
      });
      let closing = false;
      async function leavePersonal(afterClose) {
        if (!panel.open || closing) return;
        closing = true;
        await ctx.motion.closeDialogAnimated(panel);
        closing = false;
        trigger.setAttribute("aria-expanded", "false");
        afterClose?.();
      }
      document.getElementById("btnClosePersonal").addEventListener("click", () => leavePersonal());
      panel.addEventListener("cancel", event => {
        event.preventDefault();
        leavePersonal();
      });
      let pressedBackdrop = false;
      panel.addEventListener("pointerdown", event => { pressedBackdrop = event.target === panel; });
      panel.addEventListener("click", event => {
        if (pressedBackdrop && event.target === panel) leavePersonal();
        pressedBackdrop = false;
      });
    }

    function hideGlossary() {
      if (!glossaryPopover || glossaryPopover.hidden) return;
      glossaryPopover.hidden = true;
      document.getElementById("appScroll")?.removeEventListener("scroll", hideGlossary);
      if (glossaryAnchor?.isConnected) glossaryAnchor.setAttribute("aria-expanded", "false");
      glossaryAnchor = null;
    }

    function showGlossary(button) {
      const info = GLOSSARY_TERMS[button.dataset.term];
      if (!info || !glossaryPopover) return;
      if (glossaryAnchor === button && !glossaryPopover.hidden) {
        hideGlossary();
        return;
      }
      if (glossaryAnchor?.isConnected) glossaryAnchor.setAttribute("aria-expanded", "false");
      glossaryAnchor = button;
      button.setAttribute("aria-expanded", "true");
      glossaryPopover.innerHTML = `<strong>${U.escHtml(info.title)}</strong><span>${U.escHtml(info.text)}</span>`;
      glossaryPopover.hidden = false;
      document.getElementById("appScroll")?.addEventListener("scroll", hideGlossary, { passive: true, once: true });
      const rect = button.getBoundingClientRect();
      const popRect = glossaryPopover.getBoundingClientRect();
      const left = Math.max(12, Math.min(window.innerWidth - popRect.width - 12, rect.left - 8));
      const below = rect.bottom + 8 + popRect.height <= window.innerHeight - 12;
      const top = below
        ? rect.bottom + 8
        : Math.max(12, rect.top - popRect.height - 8);
      glossaryPopover.dataset.side = below ? "bottom" : "top";
      glossaryPopover.style.transformOrigin = Math.round(Math.max(12, Math.min(popRect.width - 12, rect.left + rect.width / 2 - left))) + "px " + (below ? "0%" : "100%");
      glossaryPopover.style.left = left + "px";
      glossaryPopover.style.top = top + "px";
    }

    function bindGlossaryEvents() {
      document.addEventListener("click", event => {
        const helpBtn = event.target.closest(".term-help");
        if (helpBtn) {
          event.preventDefault();
          event.stopPropagation();
          showGlossary(helpBtn);
          return;
        }
        if (!glossaryPopover.hidden && !glossaryPopover.contains(event.target)) {
          hideGlossary();
        }
      });
      document.getElementById("drawerBody")?.addEventListener("scroll", hideGlossary, { passive: true });
      window.addEventListener("resize", hideGlossary, { passive: true });
    }

    return {
      getOpenLayer: () => openLayer,
      setOpenLayer: id => { openLayer = id; },
      clearOpenLayer: () => { openLayer = null; },
      getReturnFocus: () => returnFocus,
      setReturnFocus: el => { returnFocus = el; },
      openOverlay,
      backgroundTargets,
      fullPageMotion,
      closeOverlay,
      bindSheetBackdrop,
      reopenSheet,
      finishSheetClose,
      handleLayerKey,
      updateSortButtonUI,
      bindSortDrawer,
      bindPersonalEvents,
      hideGlossary,
      isGlossaryVisible: () => Boolean(glossaryPopover && !glossaryPopover.hidden),
      bindGlossaryEvents
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createOverlaysModule = createOverlaysModule;
})();

"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createCompareModule(ctx) {
    const U = GTA_APP.utils;

    const comparisonGroups = [
      { title: "驾驶性能", note: "0–10 分", rows: U.STAT_DEFS.map(({ key, label }) => ({ field: key, label, kind: "score" })) },
      {
        title: "综合评级",
        rows: [
          { label: "柏油路评级", field: "ratingOnRoad" },
          { label: "越野评级", field: "ratingOffRoad" }
        ]
      },
      {
        title: "游戏内经济",
        rows: [
          { label: "出售价值", field: "sellValue", kind: "money" },
          { label: "登记成本", field: "regFee", kind: "money", lower: true },
          { label: "追踪器", html: v => U.escHtml(v.tracker || "—") }
        ]
      },
      {
        title: "车型与原型",
        rows: [
          { label: "类型与领域", html: v => U.escHtml(U.vehicleClassification(v) || "—") },
          { label: "现实原型", html: v => ctx.runtime.prototypeText(v) },
          { label: "现实参考价", html: v => U.escHtml(U.fmtRealPrice(v) || "—") }
        ]
      }
    ];

    let compareNoticeTimer;
    let clearArmTimer;
    let clearArmed = false;
    let choosingCompare = true;
    let compareHighlightBest = true;
    let compareDiffOnly = false;
    let comparisonPosition = null;
    let pickerSignature = "";
    let pickerSlots = Array(4).fill(null);
    let panelMotion;
    let restoringFocus = false;

    function rememberComparison() {
      const scroller = document.getElementById("compareModalBody");
      if (scroller.hidden || !scroller.clientWidth) return;
      const viewport = scroller.getBoundingClientRect();
      const row = [...scroller.querySelectorAll("tr[data-compare-row]:not([hidden])")]
        .find(el => el.getBoundingClientRect().bottom > viewport.top && el.getClientRects().length);
      const header = document.getElementById("comparisonHeader");
      const axis = header.querySelector(".axis-heading");
      const axisRight = axis?.getBoundingClientRect().right ?? viewport.left;
      const column = [...header.querySelectorAll("[data-base-id]")]
        .find(el => el.closest("th").getBoundingClientRect().right > axisRight + 1);
      comparisonPosition = {
        left: scroller.scrollLeft,
        top: scroller.scrollTop,
        row: row?.dataset.compareRow,
        rowOffset: row ? row.getBoundingClientRect().top - viewport.top : 0,
        column: column?.dataset.baseId,
        columnOffset: column ? column.closest("th").getBoundingClientRect().left - axisRight : 0
      };
    }

    function restoreComparison() {
      if (!comparisonPosition) return;
      const scroller = document.getElementById("compareModalBody");
      if (!scroller.clientWidth || scroller.hidden) return;
      const { left, top, row, rowOffset, column, columnOffset } = comparisonPosition;
      scroller.scrollTop = top;
      scroller.scrollLeft = left;
      syncCompareViewport();
      const rowNode = row && scroller.querySelector(`[data-compare-row="${CSS.escape(row)}"]`);
      if (rowNode?.getClientRects().length) {
        scroller.scrollTop += rowNode.getBoundingClientRect().top - scroller.getBoundingClientRect().top - rowOffset;
      }
      const header = document.getElementById("comparisonHeader");
      const columnNode = column && header.querySelector(`[data-base-id="${CSS.escape(column)}"]`)?.closest("th");
      if (columnNode) {
        scroller.scrollLeft += columnNode.getBoundingClientRect().left -
          header.querySelector(".axis-heading").getBoundingClientRect().right - columnOffset;
      }
      syncCompareViewport();
    }

    function focusWithoutMoving(element) {
      restoringFocus = true;
      element?.focus({ preventScroll: true });
      restoringFocus = false;
    }
    let lastClearedCompare = null;

    function resetClearArm() {
      clearTimeout(clearArmTimer);
      clearArmed = false;
      const clearBtn = document.getElementById("btnClearCompare");
      if (clearBtn) {
        clearBtn.textContent = "清空";
        clearBtn.classList.remove("is-confirming");
      }
    }

    function formatCompareValue(value, kind) {
      if (kind === "score") return U.fmtStat(value);
      if (kind === "money") return U.fmtMoney(value);
      return U.fmtNum(value);
    }

    function scorePercent(value) {
      return Math.max(0, Math.min(100, Math.round(value * 10)));
    }

    function comparisonTextFallback(vehicle, field) {
      if (field === "regFee") return U.registrationLabel(vehicle);
      if (field === "sellValue") return U.saleLabel(vehicle);
      return null;
    }

    function comparisonMetric(vehicle, base, row) {
      const value = U.getSortValue(vehicle, row.field);
      if (value == null) {
        const label = comparisonTextFallback(vehicle, row.field);
        return label ? U.escHtml(label) : '<span class="metric-missing" aria-label="暂无数据">—</span>';
      }
      const benchmark = U.getSortValue(base, row.field);
      const showDelta = vehicle.id !== base.id && benchmark != null;
      let delta = "";
      if (showDelta) {
        const difference = Number((value - benchmark).toFixed(1));
        const sign = difference > 0 ? "+" : "−";
        const label = difference === 0 ? "持平" : sign + formatCompareValue(Math.abs(difference), row.kind);
        const better = row.lower ? difference < 0 : difference > 0;
        const tone = difference === 0 ? "neutral" : better ? "positive" : "negative";
        delta = `<small class="metric-delta delta-${tone}"><span class="visually-hidden">相对基准车 </span>${label}</small>`;
      }
      const number = `<div class="metric-values"><strong class="metric-number">${formatCompareValue(value, row.kind)}</strong>${delta}</div>`;
      if (row.kind !== "score") return number;
      const marker = showDelta ? `<i class="baseline-marker" style="left:${scorePercent(benchmark)}%"></i>` : "";
      return number + `<div class="compare-meter" aria-hidden="true"><span style="width:${scorePercent(value)}%"></span>${marker}</div>`;
    }

    function hideCompareNotice() {
      clearTimeout(compareNoticeTimer);
      document.getElementById("compareNotice").hidden = true;
    }

    function syncCompareButton(button, vehicle) {
      const on = ctx.state.compareIds.includes(vehicle.id);
      if (button.getAttribute("aria-pressed") === String(on)) return;
      button.setAttribute("aria-pressed", String(on));
      button.setAttribute("aria-label", U.compareButtonLabel(on) + " " + U.vehicleDisplayName(vehicle));
      button.innerHTML = U.compareButtonContent(on);
    }

    function compareThumbnail(vehicle) {
      const photo = ctx.catalog.getVehiclePhoto(vehicle);
      return photo
        ? '<img src="' + U.escHtml(photo.src) + '" alt="" loading="lazy" decoding="async" draggable="false">'
        : '<span class="compare-no-photo" aria-hidden="true"></span>';
    }

    function renderPicker() {
      const input = document.getElementById("compareSearch");
      const terms = U.normalizeText(input.value).trim().split(/\s+/).filter(Boolean);
      const matches = ctx.vehicles.filter(v => U.matchesText(terms, v._searchNorm, v._searchCompact));
      const limited = matches.slice(0, 24);
      const list = document.getElementById("compareCandidates");
      const signature = limited.map(v => v.id).join("|");
      if (signature !== pickerSignature) {
        pickerSignature = signature;
        list.innerHTML = limited.map(v => {
        const on = ctx.state.compareIds.includes(v.id);
        const prototype = U.displayPrototype(v);
        return `<button type="button" data-pick="${U.escHtml(v.id)}" aria-pressed="${on}" ${!on && ctx.state.compareIds.length === 4 ? "disabled" : ""}>${compareThumbnail(v)}<span><b>${U.vehicleNameMarkup(v.nameZh || v.nameEn)}</b><small>${prototype ? U.escHtml(prototype) : U.vehicleNameMarkup(v.nameEn)}</small></span><i aria-hidden="true">${on ? "✓" : "+"}</i></button>`;
        }).join("");
      } else {
        for (const button of list.children) {
          const selected = ctx.state.compareIds.includes(button.dataset.pick);
          button.setAttribute("aria-pressed", String(selected));
          button.disabled = !selected && ctx.state.compareIds.length === 4;
          button.querySelector("i").textContent = selected ? "✓" : "+";
        }
      }
      document.getElementById("pickerMessage").textContent = !limited.length
        ? "没有找到车辆，试试品牌或英文车名。"
        : matches.length > limited.length ? "显示前 " + limited.length + " 辆，可搜索车名或品牌" : "";
    }

    function syncCompareViewport() {
      const body = document.getElementById("compareModalBody");
      const header = document.getElementById("comparisonHeader");
      if (!body.hidden) {
        header.style.width = body.clientWidth + "px";
        header.scrollLeft = body.scrollLeft;
      }
      const hint = document.getElementById("compareScrollHint");
      const extent = body.scrollWidth - body.clientWidth;
      hint.hidden = body.hidden || extent < 2;
      if (!hint.hidden) {
        hint.querySelector("progress").value = body.scrollLeft / extent;
        hint.firstElementChild.setAttribute("aria-disabled", String(body.scrollLeft < 1));
        hint.lastElementChild.setAttribute("aria-disabled", String(body.scrollLeft + 1 >= extent));
      }
    }

    function renderComparison() {
      const count = ctx.state.compareIds.length;
      if (count < 2) choosingCompare = true;
      ctx.motion.rollText(document.getElementById("compareCount"), count + " / 4");
      document.getElementById("btnClearCompare").hidden = count === 0;
      const edit = document.getElementById("btnToggleComparePicker");
      edit.hidden = choosingCompare;
      edit.setAttribute("aria-expanded", String(choosingCompare));
      document.getElementById("comparePicker").hidden = !choosingCompare;
      const controls = document.getElementById("compareControls");
      const bestBtn = document.getElementById("btnCompareBest");
      const diffBtn = document.getElementById("btnCompareDiff");
      if (controls) controls.hidden = choosingCompare || count < 2;
      if (bestBtn) bestBtn.setAttribute("aria-pressed", String(compareHighlightBest));
      if (diffBtn) {
        const diffDisabled = count < 2;
        diffBtn.disabled = diffDisabled;
        diffBtn.setAttribute("aria-pressed", String(!diffDisabled && compareDiffOnly));
      }
      const table = document.getElementById("comparisonTable");
      const header = document.getElementById("comparisonHeader");
      const scroller = document.getElementById("compareModalBody");
      table.hidden = scroller.hidden = header.hidden = choosingCompare;
      if (choosingCompare) {
        const selected = document.getElementById("compareSelected");
        const previous = [...selected.children].map(slot => slot.dataset.slotId);
        selected.innerHTML = pickerSlots.map((id, index) => {
          if (!id) return '<button type="button" class="compare-empty-slot" data-add>+ 添加第 ' + (index + 1) + " 辆</button>";
          const v = ctx.runtime.VEHICLE_MAP[id];
          const name = U.escHtml(U.vehicleDisplayName(v));
          return '<div class="picked-car" data-slot-id="' + U.escHtml(id) + '">' + compareThumbnail(v) + '<div class="picked-name">' + ctx.runtime.emblem("game", v.gameBrandKey) +
            "<b>" + U.vehicleNameMarkup(v.nameZh || v.nameEn) + "</b></div>" +
            '<button type="button" data-drop="' + U.escHtml(id) + '" aria-label="移除 ' + name + '">×</button></div>';
        }).join("");
        if (previous.length && !ctx.reducedMotion.matches) {
          [...selected.children].forEach((slot, index) => {
            if (previous[index] !== slot.dataset.slotId) {
              slot.animate([{ opacity: .62 }, { opacity: 1 }], { duration: 145, easing: "ease-out" });
            }
          });
        }
        const finish = document.getElementById("btnFinishCompare");
        finish.disabled = count < 2;
        finish.textContent = "完成 · 开始对比 (" + count + " / 4)";
        renderPicker();
        syncCompareViewport();
        return;
      }
      const base = ctx.runtime.VEHICLE_MAP[ctx.state.baselineId];
      const ids = ctx.state.compareIds;
      const heads = ids.map(id => {
        const v = ctx.runtime.VEHICLE_MAP[id];
        const name = U.escHtml(U.vehicleDisplayName(v));
        const isBase = id === base.id;
        const brandMark = v.gameBrandKey !== U.unlabeledBrand ? ctx.runtime.emblem("game", v.gameBrandKey) : "";
        return `<th scope="col" class="vehicle-heading"><button type="button" class="baseline-button" data-base-id="${U.escHtml(id)}" aria-pressed="${isBase}" aria-label="${name}，${isBase ? "当前基准车" : "设为基准车"}">
        <span class="compare-head-card">${brandMark}<span class="compare-head-text"><strong>${U.vehicleNameMarkup(v.nameZh || v.nameEn)}</strong><span class="baseline-label">${isBase ? "基准车" : "设为基准"}</span></span></span></button><button type="button" class="compare-remove" data-drop="${U.escHtml(id)}" aria-label="移除 ${name}">×</button></th>`;
      }).join("");
      const groups = comparisonGroups.map(group => {
        let visibleRows = 0;
        const rows = group.rows.map(row => {
          const rawVals = ids.map(id => {
            const v = ctx.runtime.VEHICLE_MAP[id];
            if (row.field) {
              const num = U.getSortValue(v, row.field);
              return { key: num == null ? comparisonTextFallback(v, row.field) || "__null__" : formatCompareValue(num, row.kind), num: typeof num === "number" && Number.isFinite(num) ? num : null };
            }
            const html = row.html ? row.html(v) : "";
            return { key: String(html).replace(/<[^>]+>/g, "").trim() || "—", num: null };
          });
          const uniqueKeys = new Set(rawVals.map(item => item.key));
          const allSame = ids.length >= 2 && uniqueKeys.size <= 1;
          const hideRow = compareDiffOnly && ids.length >= 2 && allSame;
          if (!hideRow) visibleRows++;

          let bestVal = null;
          if (ids.length >= 2 && row.field) {
            const validNums = rawVals.map(item => item.num).filter(n => n !== null);
            if (validNums.length >= 2 && new Set(validNums).size > 1) {
              bestVal = row.lower ? Math.min(...validNums) : Math.max(...validNums);
            }
          }

          const cells = ids.map((id, idx) => {
            const v = ctx.runtime.VEHICLE_MAP[id];
            const classes = [];
            if (id === base.id) classes.push("is-baseline");
            if (bestVal !== null && rawVals[idx].num === bestVal) classes.push("is-best");
            const clsAttr = classes.length ? ' class="' + classes.join(" ") + '"' : "";
            return `<td data-vehicle-id="${U.escHtml(id)}"${clsAttr}>${row.html ? row.html(v) : comparisonMetric(v, base, row)}</td>`;
          }).join("");
          const label = row.label.replace(/^(柏油路|越野|追踪器|现实)(操控性|评级|等级|参考价)$/, (_, first, last) => `<span class="axis-token">${first}</span><span class="axis-token">${last}</span>`);
          return `<tr data-compare-row="${U.escHtml(row.field || row.label)}"${row.field ? ' data-field="' + row.field + '"' : ""}${allSame && ids.length >= 2 ? ' data-same-row="true"' : ""}${hideRow ? ' class="is-same-row" hidden' : ""}><th scope="row">${label}</th>${cells}</tr>`;
        }).join("");
        const hideGroup = visibleRows === 0;
        return `<tbody${hideGroup ? ' class="is-empty-group" hidden' : ""}><tr class="compare-group"><th scope="rowgroup" colspan="${ids.length + 1}"><span>${group.title}${group.note ? "<small>" + group.note + "</small>" : ""}</span></th></tr>${rows}</tbody>`;
      }).join("");
      const columnLayout = `<colgroup><col class="compare-axis-col">${ids.map(() => "<col>").join("")}</colgroup>`;
      header.innerHTML = `<table class="compare-table" role="presentation" style="--vehicle-columns:${ids.length}">${columnLayout}<thead><tr><th class="axis-heading">项目</th>${heads}</tr></thead></table>`;
      const names = ids.map(id => {
        const v = ctx.runtime.VEHICLE_MAP[id];
        return `<th scope="col">${U.vehicleNameMarkup(v.nameZh || v.nameEn)}</th>`;
      }).join("");
      table.dataset.highlightBest = String(compareHighlightBest);
      table.innerHTML = `<table class="compare-table" style="--vehicle-columns:${ids.length}"><caption class="visually-hidden">车辆指标与相对基准车的差值，性能条刻度线表示基准分</caption>${columnLayout}<thead class="visually-hidden"><tr><th scope="col">项目</th>${names}</tr></thead>${groups}</table>`;
      restoreComparison();
      syncCompareViewport();
    }

    function setComparePickerOpen(open) {
      rememberComparison();
      const changed = choosingCompare !== open;
      choosingCompare = open;
      renderComparison();
      if (!changed || ctx.reducedMotion.matches) return;
      panelMotion?.cancel();
      const surface = document.getElementById(open ? "comparePicker" : "compareModalBody");
      panelMotion = surface.animate([{ opacity: .72 }, { opacity: 1 }], { duration: 175, easing: "ease-out" });
    }

    function syncComparison() {
      pickerSlots = pickerSlots.map(id => ctx.state.compareIds.includes(id) ? id : null);
      for (const id of ctx.state.compareIds) {
        if (!pickerSlots.includes(id)) pickerSlots[pickerSlots.indexOf(null)] = id;
      }
      if (!ctx.state.compareIds.includes(ctx.state.baselineId)) ctx.state.baselineId = ctx.state.compareIds[0] || null;
      ctx.runtime.saveCompare();
      const count = ctx.state.compareIds.length;
      const badge = document.getElementById("resultCompareCount");
      const entrance = document.getElementById("btnCompareResults");
      badge.hidden = !count;
      ctx.motion.rollText(badge, count);
      ctx.motion.rollText(document.getElementById("personalCompareCount"), count);
      entrance.classList.toggle("has-selection", count > 0);
      entrance.setAttribute("aria-label", count ? "车辆对比，已选 " + count + " 辆" : "车辆对比");
      document.querySelectorAll("#contentRoot [data-compare-id]").forEach(btn => syncCompareButton(btn, ctx.runtime.VEHICLE_MAP[btn.dataset.compareId]));
      if (ctx.state.activeDrawerId) ctx.drawer.updateDrawerCompareBtn();
      if (ctx.overlays.getOpenLayer() === "compareModalBackdrop") renderComparison();
    }

    function toggleCompare(id) {
      if (!ctx.runtime.VEHICLE_MAP[id]) return;
      const index = ctx.state.compareIds.indexOf(id);
      if (index < 0 && ctx.state.compareIds.length >= 4) {
        ctx.runtime.showToast("最多可同时选择 4 辆。先移除一辆即可换车。");
        return;
      }
      rememberComparison();
      if (index < 0) {
        pickerSlots[pickerSlots.indexOf(null)] = id;
      } else {
        pickerSlots[pickerSlots.indexOf(id)] = null;
      }
      ctx.state.compareIds = pickerSlots.filter(Boolean);
      syncComparison();
      if (!ctx.overlays.getOpenLayer()) {
        const count = ctx.state.compareIds.length;
        const notice = document.getElementById("compareNotice");
        notice.hidden = false;
        document.getElementById("toast").classList.remove("show", "has-action");
        document.getElementById("compareNoticeText").textContent = "已选 " + count + " / 4 辆 · 还可添加 " + (4 - count) + " 辆";
        clearTimeout(compareNoticeTimer);
        compareNoticeTimer = setTimeout(() => {
          if (notice.contains(document.activeElement)) document.getElementById("btnCompareResults").focus({ preventScroll: true });
          hideCompareNotice();
        }, 3500);
      }
    }

    function openCompareModal(trigger) {
      ctx.drawer.clearRequest();
      if (ctx.overlays.getOpenLayer() === "compareModalBackdrop") return;
      const detailSheet = ctx.drawer.getSheet();
      const detailScrim = ctx.drawer.getBackdrop();
      const fromDrawer = ctx.overlays.getOpenLayer() === "detailDrawer";
      if (fromDrawer) {
        ctx.drawer.setDrawerReturn({ trigger: ctx.overlays.getReturnFocus(), scrollTop: document.getElementById("drawerBody").scrollTop });
        detailSheet.classList.remove("open");
        ctx.drawer.getSpring()?.reset();
        detailScrim.classList.remove("open");
      }
      document.getElementById("compareSearch").value = "";
      resetClearArm();
      setComparePickerOpen(ctx.state.compareIds.length < 2);
      ctx.overlays.openOverlay("compareModalBackdrop", trigger, "btnCloseCompareModal");
      if (fromDrawer) {
        detailSheet.inert = true;
        detailSheet.setAttribute("aria-hidden", "true");
      }
      restoreComparison();
      syncCompareViewport();
    }

    function bindCompareEvents() {
      const scroller = document.getElementById("compareModalBody");
      const header = document.getElementById("comparisonHeader");
      scroller.addEventListener("scroll", () => {
        syncCompareViewport();
        if (ctx.overlays.getOpenLayer() === "compareModalBackdrop") rememberComparison();
      }, { passive: true });
      document.getElementById("compareScrollHint").addEventListener("click", event => {
        const button = event.target.closest("[data-compare-step]");
        if (!button || button.getAttribute("aria-disabled") === "true") return;
        const column = header.querySelector(".vehicle-heading");
        scroller.scrollBy({
          left: Number(button.dataset.compareStep) * column.offsetWidth,
          behavior: ctx.reducedMotion.matches ? "instant" : "smooth"
        });
      });
      header.addEventListener("focusin", event => {
        if (restoringFocus) return;
        const button = event.target.closest(".vehicle-heading");
        if (!button) return;
        scroller.scrollLeft = header.scrollLeft;
        const visible = header.getBoundingClientRect();
        const axis = header.querySelector(".axis-heading").getBoundingClientRect();
        const cell = button.getBoundingClientRect();
        if (cell.left < axis.right) scroller.scrollLeft += cell.left - axis.right;
        else if (cell.right > visible.right) scroller.scrollLeft += cell.right - visible.right;
        header.scrollLeft = scroller.scrollLeft;
      });
      if ("ResizeObserver" in window) {
        new ResizeObserver(syncCompareViewport).observe(scroller);
      }
      const pickerToggle = document.getElementById("btnToggleComparePicker");
      const search = document.getElementById("compareSearch");
      const finish = document.getElementById("btnFinishCompare");
      function openPicker(focusSearch = false) {
        setComparePickerOpen(true);
        (focusSearch ? search : document.querySelector("#compareSelected button")).focus({ preventScroll: true });
      }
      pickerToggle.addEventListener("click", () => openPicker());
      finish.addEventListener("click", () => {
        setComparePickerOpen(false);
        pickerToggle.focus({ preventScroll: true });
      });
      document.getElementById("btnCompareNotice").addEventListener("click", () => openCompareModal(document.getElementById("btnCompareResults")));
      document.getElementById("btnShowDrawerCompare").addEventListener("click", event => openCompareModal(event.currentTarget));
      document.getElementById("btnCompareResults").addEventListener("click", event => openCompareModal(event.currentTarget));
      document.getElementById("btnClearCompare").addEventListener("click", function () {
        if (!ctx.state.compareIds.length) return;
        if (ctx.state.compareIds.length >= 2 && !clearArmed) {
          clearArmed = true;
          this.textContent = "确认清空";
          this.classList.add("is-confirming");
          clearTimeout(clearArmTimer);
          clearArmTimer = setTimeout(resetClearArm, 2600);
          return;
        }
        resetClearArm();
        lastClearedCompare = { ids: [...ctx.state.compareIds], slots: [...pickerSlots], baselineId: ctx.state.baselineId };
        ctx.state.compareIds = [];
        syncComparison();
        document.getElementById("compareSearch").focus({ preventScroll: true });
        ctx.runtime.showToast("已清空对比车辆", {
          actionLabel: "撤销",
          duration: 5000,
          onAction: () => {
            if (!lastClearedCompare) return;
            ctx.state.compareIds = lastClearedCompare.ids.filter(id => ctx.runtime.VEHICLE_MAP[id]);
            pickerSlots = lastClearedCompare.slots;
            ctx.state.baselineId = ctx.state.compareIds.includes(lastClearedCompare.baselineId)
              ? lastClearedCompare.baselineId
              : (ctx.state.compareIds[0] || null);
            lastClearedCompare = null;
            if (ctx.overlays.getOpenLayer() === "compareModalBackdrop") choosingCompare = ctx.state.compareIds.length < 2;
            syncComparison();
          }
        });
      });
      document.getElementById("btnCompareBest")?.addEventListener("click", function () {
        compareHighlightBest = !compareHighlightBest;
        this.setAttribute("aria-pressed", String(compareHighlightBest));
        const table = document.getElementById("comparisonTable");
        if (table) table.dataset.highlightBest = String(compareHighlightBest);
      });
      document.getElementById("btnCompareDiff")?.addEventListener("click", function () {
        if (ctx.state.compareIds.length < 2) return;
        compareDiffOnly = !compareDiffOnly;
        this.setAttribute("aria-pressed", String(compareDiffOnly));
        const table = document.getElementById("comparisonTable");
        const scroller = document.getElementById("compareModalBody");
        if (!table || table.hidden) return;
        const rows = Array.from(table.querySelectorAll("tbody tr"));
        const prevRects = ctx.motion.captureFlip(rows, {
          keyOf: tr => tr.dataset.field || tr.querySelector("th")?.textContent?.trim(),
          viewportEl: scroller,
          maxItems: 30
        });
        table.querySelectorAll("tbody").forEach(tbody => {
          let visibleCount = 0;
          tbody.querySelectorAll("tr:not(.compare-group)").forEach(tr => {
            const hide = compareDiffOnly && tr.dataset.sameRow === "true";
            tr.classList.toggle("is-same-row", hide);
            tr.hidden = hide;
            if (!hide) visibleCount++;
          });
          const empty = visibleCount === 0;
          tbody.classList.toggle("is-empty-group", empty);
          tbody.hidden = empty;
        });
        syncCompareViewport();
        ctx.motion.playFlip(Array.from(table.querySelectorAll("tbody tr")), prevRects, {
          keyOf: tr => tr.dataset.field || tr.querySelector("th")?.textContent?.trim(),
          viewportEl: scroller,
          maxItems: 30
        });
      });
      document.getElementById("compareSelected").addEventListener("click", event => {
        if (event.target.closest("[data-add]")) search.focus({ preventScroll: true });
        const item = event.target.closest("[data-drop]");
        if (!item) return;
        const index = pickerSlots.indexOf(item.dataset.drop);
        toggleCompare(item.dataset.drop);
        (event.currentTarget.children[index]?.querySelector("button") || event.currentTarget.children[index] || search).focus({ preventScroll: true });
      });
      header.addEventListener("click", event => {
        const drop = event.target.closest("[data-drop]");
        if (drop) {
          const index = ctx.state.compareIds.indexOf(drop.dataset.drop);
          toggleCompare(drop.dataset.drop);
          const buttons = header.querySelectorAll("[data-drop]");
          focusWithoutMoving(choosingCompare ? search : buttons[Math.min(index, buttons.length - 1)]);
          return;
        }
        const button = event.target.closest("[data-base-id]");
        if (!button || button.dataset.baseId === ctx.state.baselineId) return;
        rememberComparison();
        ctx.state.baselineId = button.dataset.baseId;
        syncComparison();
        focusWithoutMoving(header.querySelector('[data-base-id][aria-pressed="true"]'));
      });
      search.addEventListener("input", renderPicker);
      document.getElementById("compareCandidates").addEventListener("click", event => {
        const item = event.target.closest("[data-pick]");
        if (!item || item.disabled) return;
        const list = event.currentTarget.parentElement;
        const scroll = list.scrollTop;
        toggleCompare(item.dataset.pick);
        event.currentTarget.querySelector('[data-pick="' + CSS.escape(item.dataset.pick) + '"]')?.focus({ preventScroll: true });
        list.scrollTop = scroll;
      });
      document.getElementById("btnCloseCompareModal").addEventListener("click", () => {
        resetClearArm();
        ctx.overlays.closeOverlay();
      });
      document.getElementById("compareModalBackdrop").addEventListener("click", event => {
        if (event.target === event.currentTarget) {
          resetClearArm();
          ctx.overlays.closeOverlay();
        }
      });
    }

    return {
      hideCompareNotice,
      toggleCompare,
      syncComparison,
      renderComparison,
      openCompareModal,
      bindCompareEvents
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createCompareModule = createCompareModule;
})();

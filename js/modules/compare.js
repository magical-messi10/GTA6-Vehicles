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
    let pickerSlots = Array(4).fill(null);
    let panelMotions = [];
    const nameFlights = new Map();
    let comparisonMembers = "";
    let restoringFocus = false;
    const columnFlights = new Map();
    const markerFlights = new Map();
    const partFlights = new Map();
    const compareEase = "cubic-bezier(.20,.78,.22,1)";
    const comparePanels = { shared: 340, plane: 246, planeDelay: 25, lift: 5, blend: 122 };
    const compareColumns = { settle: 276, laneLift: 4, laneEntry: 232, marker: 246, delta: 174 };


    function cancelFlights(flights) {
      for (const motion of flights.values()) motion.cancel();
      flights.clear();
    }

    function trackFlight(flights, node, motion) {
      flights.get(node)?.cancel();
      flights.set(node, motion);
      motion.finished.catch(() => {}).then(() => {
        if (flights.get(node) === motion) flights.delete(node);
      });
    }

    function captureCompareColumns(header, scroller, ids) {
      if (ctx.reducedMotion.matches || scroller.hidden) return null;
      const viewport = scroller.getBoundingClientRect();
      const axisRight = header.querySelector(".axis-heading")?.getBoundingClientRect().right ?? viewport.left;
      const heads = new Map();
      for (const th of header.querySelectorAll(".vehicle-heading")) {
        const id = th.querySelector("[data-base-id]").dataset.baseId;
        if (ids.includes(id)) heads.set(id, th.getBoundingClientRect());
      }
      if (comparisonPosition && !ids.includes(comparisonPosition.column)) {
        const survivor = [...heads].find(([, rect]) => rect.right > axisRight + 1);
        if (survivor) {
          comparisonPosition.column = survivor[0];
          comparisonPosition.columnOffset = survivor[1].left - axisRight;
        }
      }
      cancelFlights(columnFlights);
      return heads;
    }

    function playCompareColumns(snapshot, header, scroller, addedIds) {
      if (!snapshot || ctx.reducedMotion.matches) return;
      const offsets = new Map();
      const plan = [];
      // A column uses one x-offset for its header and all its visible values.
      // Collect geometry once before creating compositor animations.
      for (const node of header.querySelectorAll(".vehicle-heading")) {
        const id = node.querySelector("[data-base-id]").dataset.baseId;
        const old = snapshot.get(id);
        if (old) offsets.set(id, old.left - node.getBoundingClientRect().left);
        plan.push({ node, id });
      }
      const viewport = scroller.getBoundingClientRect();
      for (const row of scroller.querySelectorAll("tr[data-compare-row]:not([hidden])")) {
        const rect = row.getBoundingClientRect();
        if (rect.bottom < viewport.top || rect.top > viewport.bottom) continue;
        for (const node of row.querySelectorAll("[data-vehicle-id]")) plan.push({ node, id: node.dataset.vehicleId });
      }
      const start = document.timeline.currentTime;
      for (const { node, id } of plan) {
        const dx = offsets.get(id);
        const entry = addedIds.has(id);
        if (!entry && (dx == null || Math.abs(dx) < 1)) continue;
        const lane = entry
          ? [{ opacity: .28, translate: "0 " + compareColumns.laneLift + "px" }, { opacity: 1, translate: "0 0" }]
          : [{ translate: dx + "px 0" }, { translate: "0 0" }];
        const flight = node.animate(lane, { duration: entry ? compareColumns.laneEntry : compareColumns.settle, easing: compareEase });
        if (start != null) flight.startTime = start;
        trackFlight(columnFlights, node, flight);
      }
    }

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
      return `<div class="hud-comparison">${number}<div class="compare-meter" aria-hidden="true"><span style="width:${scorePercent(value)}%"></span>${marker}</div></div>`;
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

    function compareThumbnail(vehicle, framed = false) {
      const photo = ctx.catalog.getVehicleThumbnail(vehicle);
      if (!photo) return '<span class="compare-no-photo" aria-hidden="true"></span>';
      const picture = '<img src="' + U.escHtml(photo.src) + '"' + (photo.transparent ? ' class="vehicle-mini-cutout"' : '') + ' alt="" loading="lazy" decoding="async" draggable="false">';
      if (!framed) return picture;
      const bounds = photo.transparent && photo.cutoutBounds;
      let crop = "";
      if (bounds?.length === 6 && bounds.every(Number.isFinite)) {
        const [w, h, x1, y1, x2, y2] = bounds;
        if (w > 0 && h > 0 && x2 > x1 && y2 > y1) {
          const pct = n => (100 * n).toFixed(3) + "%";
          const scale = Math.min(.91 * w / (x2 - x1 + 1), .85 * w / (2 * (y2 - y1 + 1)));
          crop = '--compare-art-width:' + pct(scale) + ';--compare-art-x:' + pct(-(x1 + x2 + 1) / (2 * w)) + ';--compare-art-y:' + pct(-(y1 + y2 + 1) / (2 * h));
        }
      }
      return '<span class="compare-car-art' + (crop ? ' is-framed" style="' + crop : '') +
        '" data-compare-art="' + U.escHtml(vehicle.id) + '" aria-hidden="true">' + picture + '</span>';
    }

    function prepareCompareArt(header) {
      for (const frame of header.querySelectorAll("[data-compare-art]:not([data-photo-state])")) {
        const image = frame.firstElementChild;
        if (image.complete && image.naturalWidth) {
          frame.dataset.photoState = "ready";
          continue;
        }

        const car = ctx.runtime.VEHICLE_MAP[frame.dataset.compareArt];
        const standby = document.createElement("span");
        standby.className = "compare-art-standby";
        standby.innerHTML = ctx.runtime.emblem("game", car.gameBrandKey);
        Object.assign(standby.style, {
          position: "absolute", inset: "0", display: "grid",
          placeItems: "center", pointerEvents: "none", opacity: ".35"
        });
        frame.dataset.photoState = "waiting";
        image.style.opacity = "0";
        frame.append(standby);

        let handled = false;
        const waitTime = performance.now();
        function fallback() {
          if (handled) return;
          handled = true;
          frame.dataset.photoState = "unavailable";
          image.removeEventListener("load", ready);
          image.removeEventListener("error", fallback);
        }
        async function ready() {
          if (handled) return;
          if (typeof image.decode === "function") {
            try { await image.decode(); } catch { if (!image.naturalWidth) { fallback(); return; } }
          }
          if (handled || !image.naturalWidth) { fallback(); return; }
          handled = true;
          image.removeEventListener("load", ready);
          image.removeEventListener("error", fallback);
          image.style.removeProperty("opacity");
          frame.dataset.photoState = "ready";
          // Do not hold compare, grow a slot or restart a name flight to wait
          // for one photo. A truly late image just trades places with its mark.
          if (choosingCompare || ctx.overlays.getOpenLayer() !== "compareModalBackdrop" || !frame.getClientRects().length || ctx.reducedMotion.matches || performance.now() - waitTime < 85) {
            standby.remove();
            return;
          }
          const a = image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 144, easing: compareEase });
          const b = standby.animate([{ opacity: .35 }, { opacity: 0 }], { duration: 120, easing: compareEase, fill: "both" });
          trackFlight(partFlights, image, a);
          trackFlight(partFlights, standby, b);
          b.finished.catch(() => {}).then(() => standby.remove());
        }
        image.addEventListener("load", ready, { once: true });
        image.addEventListener("error", fallback, { once: true });
        if (image.complete) (image.naturalWidth ? ready : fallback)();
      }
    }

    function reconcileChildren(parent, incoming, keyOf, update = () => {}) {
      const old = new Map(Array.from(parent.children, node => [keyOf(node), node]));
      incoming.forEach((next, index) => {
        const key = keyOf(next);
        const node = old.get(key) || next;
        if (node !== next) update(node, next);
        if (parent.children[index] !== node) parent.insertBefore(node, parent.children[index] || null);
        old.delete(key);
      });
      old.forEach(node => node.remove());
    }

    function markupNode(markup) {
      const template = document.createElement("template");
      template.innerHTML = markup;
      return template.content.firstElementChild;
    }

    const pickerRows = new Map();
    let pickerQuery, pickerMatches;
    function slotNumber(id) {
      return String(pickerSlots.indexOf(id) + 1).padStart(2, "0");
    }

    function renderPicker() {
      const input = document.getElementById("compareSearch");
      const query = U.normalizeText(input.value).trim();
      if (query !== pickerQuery) {
        const includes = U.searchMatcher(query.split(/\s+/).filter(Boolean));
        pickerMatches = query ? ctx.vehicles.filter(v => includes(v._searchNorm, v._searchCompact)) : [];
        pickerQuery = query;
      }
      const matches = query ? pickerMatches : ctx.state.comparePoolIds.map(id => ctx.runtime.VEHICLE_MAP[id]).filter(Boolean);
      const limited = query ? matches.slice(0, 24) : matches;
      const list = document.getElementById("compareCandidates");
      const focused = list.contains(document.activeElement) ? document.activeElement : null;
      const choices = limited.map(v => {
        let row = pickerRows.get(v.id);
        if (row) {
          pickerRows.delete(v.id);
          pickerRows.set(v.id, row);
          return row;
        }
        const photo = ctx.catalog.getVehicleThumbnail(v);
        const thumbnail = photo?.src
          ? '<img src="' + U.escHtml(photo.src) + '"' + (photo.transparent ? ' class="vehicle-mini-cutout"' : '') + ' alt="" loading="lazy" decoding="async" draggable="false">' +
            '<span class="search-row-empty" hidden>暂无车图</span>'
          : '<span class="search-row-empty">暂无车图</span>';
        row = markupNode(`<button type="button" class="search-row" data-pick="${U.escHtml(v.id)}">
          <span class="search-row-thumb" aria-hidden="true">${thumbnail}</span>
          <span class="search-row-copy"><strong class="search-row-title">${U.vehicleNameMarkup(U.vehicleDisplayName(v))}</strong>
            <span class="search-row-proto">${ctx.catalog.prototypeRows(v, true)}</span></span>
          <i class="compare-candidate-action" aria-hidden="true"></i>
        </button>`);
        const image = row.querySelector("img");
        if (image) {
          const showFallback = () => {
            image.hidden = true;
            row.querySelector(".search-row-empty").hidden = false;
          };
          image.addEventListener("error", showFallback, { once: true });
        }
        pickerRows.set(v.id, row);
        return row;
      });
      list.querySelectorAll(".vi-remove").forEach(node => node.remove());
      reconcileChildren(list, choices, node => node.dataset.pick);
      while (pickerRows.size > 48) pickerRows.delete(pickerRows.keys().next().value);
      for (const button of Array.from(list.children)) {
        const selected = ctx.state.compareIds.includes(button.dataset.pick);
        if (button.getAttribute("aria-pressed") !== String(selected)) {
          button.setAttribute("aria-pressed", String(selected));
        }
        const marker = button.querySelector(".compare-candidate-action");
        const symbol = selected ? slotNumber(button.dataset.pick) : "+";
        if (marker.textContent !== symbol) marker.textContent = symbol;
        button.disabled = !selected && ctx.state.compareIds.length === 4;

        if (!query && !selected) {
          const remove = document.createElement("button");
          remove.className = "vi-remove";
          remove.textContent = "×";
          remove.setAttribute("aria-label", "从候选删除 " + button.querySelector("strong").textContent);
          remove.onclick = () => {
            const id = button.dataset.pick;
            if (ctx.state.compareIds.includes(id) || !confirm("从长期候选清单中删除这辆车？")) return;
            ctx.state.comparePoolIds = ctx.state.comparePoolIds.filter(key => key !== id);
            syncComparison();
          };
          button.after(remove);
        }
      }
      if (focused && document.activeElement !== focused) (focused.isConnected ? focused : input).focus({ preventScroll: true });
      const message = document.getElementById("pickerMessage");
      message.classList.toggle("pool-count", !query && limited.length > 0);
      if (!query && limited.length) {
        const total = document.createElement("span");
        total.textContent = limited.length + " 辆";
        message.replaceChildren("候选清单", total);
        return;
      }
      message.textContent = query
        ? (!limited.length ? "没有找到车辆，试试品牌或英文车名。" : matches.length > limited.length ? "显示前 " + limited.length + " 辆，点选后也会加入候选清单" : "点选后也会加入候选清单")
        : "候选清单还是空的。可以在详情页加入，也可以在这里搜车点选。";
    }

    function syncCompareViewport() {
      const body = document.getElementById("compareModalBody");
      const header = document.getElementById("comparisonHeader");
      const hint = document.getElementById("compareScrollHint");
      if (body.hidden) { hint.hidden = true; return; }
      const width = body.clientWidth;
      const extent = body.scrollWidth - width;
      const left = body.scrollLeft;
      const hasScrollX = left > 1;
      header.toggleAttribute("data-scroll-x", hasScrollX);
      body.toggleAttribute("data-scroll-x", hasScrollX);
      header.toggleAttribute("data-scroll-y", body.scrollTop > 1);
      const headerWidth = width + "px";
      if (header.style.width !== headerWidth) header.style.width = headerWidth;
      if (header.scrollLeft !== left) header.scrollLeft = left;
      const hidden = extent < 2;
      if (hint.hidden !== hidden) hint.hidden = hidden;
      if (!hidden) {
        const progress = hint.querySelector("progress");
        const fraction = left / extent;
        if (progress.value !== fraction) progress.value = fraction;
        const first = String(left < 1), last = String(left + 1 >= extent);
        if (hint.firstElementChild.getAttribute("aria-disabled") !== first) hint.firstElementChild.setAttribute("aria-disabled", first);
        if (hint.lastElementChild.getAttribute("aria-disabled") !== last) hint.lastElementChild.setAttribute("aria-disabled", last);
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
        pickerSlots.forEach((id, index) => {
          const slot = selected.children[index] || selected.appendChild(document.createElement("div"));
          const primary = !id && index === pickerSlots.indexOf(null);
          if (slot.firstElementChild && slot.dataset.vehicle === (id || "")) {
            slot.firstElementChild.toggleAttribute("data-primary-slot", primary);
            return;
          }
          let markup = '<button type="button" class="compare-empty-slot" data-add>+ 添加第 ' + (index + 1) + " 辆</button>";
          if (id) {
            const v = ctx.runtime.VEHICLE_MAP[id];
            const name = U.escHtml(U.vehicleDisplayName(v));
            markup = '<div class="picked-car" data-slot-id="' + U.escHtml(id) + '"><span class="slot-num">' + slotNumber(id) + '</span>' +
              compareThumbnail(v) + '<div class="picked-name">' + ctx.runtime.emblem("game", v.gameBrandKey) +
              "<b>" + U.vehicleNameMarkup(v.nameZh || v.nameEn) + "</b></div>" +
              '<button type="button" data-drop="' + U.escHtml(id) + '" aria-label="移除 ' + name + '">×</button></div>';
          }
          const changed = slot.hasChildNodes();
          slot.dataset.vehicle = id || "";
          slot.replaceChildren(markupNode(markup));
          slot.firstElementChild.toggleAttribute("data-primary-slot", primary);
          if (changed) animateComparePart(slot.firstElementChild);
        });
        const finish = document.getElementById("btnFinishCompare");
        finish.disabled = count < 2;
        finish.setAttribute("aria-label", "开始对比，已选 " + count + " 辆，最多 4 辆");
        renderPicker();
        syncCompareViewport();
        return;
      }
      const base = ctx.runtime.VEHICLE_MAP[ctx.state.baselineId];
      const ids = ctx.state.compareIds;
      const signature = JSON.stringify([ids, pickerSlots]);
      if (comparisonMembers === signature) {
        syncComparisonBaseline();
        restoreComparison();
        syncCompareViewport();
        return;
      }
      comparisonMembers = signature;
      const heads = ids.map(id => {
        const v = ctx.runtime.VEHICLE_MAP[id];
        const name = U.escHtml(U.vehicleDisplayName(v));
        const isBase = id === base.id;
        const picture = ctx.catalog.getVehiclePhoto(v) ? compareThumbnail(v, true) :
          v.gameBrandKey !== U.unlabeledBrand ? ctx.runtime.emblem("game", v.gameBrandKey) : compareThumbnail(v);
        return `<th scope="col" class="vehicle-heading"><span class="head-num">${slotNumber(id)}</span><button type="button" class="baseline-button" data-base-id="${U.escHtml(id)}" aria-pressed="${isBase}" aria-label="${name}，${isBase ? "当前基准车" : "设为基准车"}">
        <span class="compare-head-card">${picture}<span class="compare-head-text"><strong>${U.vehicleNameMarkup(v.nameZh || v.nameEn)}</strong><span class="baseline-label">${isBase ? "基准车" : "设为基准"}</span></span></span></button><button type="button" class="compare-remove" data-drop="${U.escHtml(id)}" aria-label="移除 ${name}">×</button></th>`;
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
      const newHeader = markupNode(`<table class="compare-table" role="presentation" style="--vehicle-columns:${ids.length}">${columnLayout}<thead><tr><th class="axis-heading">项目</th>${heads}</tr></thead></table>`);
      const names = ids.map(id => {
        const v = ctx.runtime.VEHICLE_MAP[id];
        return `<th scope="col">${U.vehicleNameMarkup(v.nameZh || v.nameEn)}</th>`;
      }).join("");
      table.dataset.highlightBest = String(compareHighlightBest);
      const newBody = markupNode(`<table class="compare-table" style="--vehicle-columns:${ids.length}"><caption class="visually-hidden">车辆指标与相对基准车的差值，性能条刻度线表示基准分</caption>${columnLayout}<thead class="visually-hidden"><tr><th scope="col">项目</th>${names}</tr></thead>${groups}</table>`);
      const oldHeader = header.firstElementChild;
      const oldBody = table.firstElementChild;
      const snapshot = oldHeader && oldBody ? captureCompareColumns(header, scroller, ids) : null;
      let addedIds = new Set();
      if (oldHeader && oldBody) {
        const previousIds = new Set(Array.from(oldHeader.querySelectorAll("[data-base-id]"), el => el.dataset.baseId));
        addedIds = new Set(ids.filter(id => !previousIds.has(id)));
        for (const [current, next] of [[oldHeader, newHeader], [oldBody, newBody]]) {
          current.style.setProperty("--vehicle-columns", ids.length);
          current.querySelector("colgroup").replaceWith(next.querySelector("colgroup"));
        }
        reconcileChildren(oldHeader.rows[0], [...newHeader.rows[0].cells], cell => cell.querySelector("[data-base-id]")?.dataset.baseId);
        oldBody.tHead.replaceWith(newBody.tHead);
        [...oldBody.tBodies].forEach((group, index) => {
          const incomingGroup = newBody.tBodies[index];
          group.hidden = incomingGroup.hidden;
          group.className = incomingGroup.className;
          group.rows[0].cells[0].colSpan = ids.length + 1;
          [...group.rows].slice(1).forEach((row, rowIndex) => {
            const incoming = incomingGroup.rows[rowIndex + 1];
            row.hidden = incoming.hidden;
            row.className = incoming.className;
            row.toggleAttribute("data-same-row", incoming.hasAttribute("data-same-row"));
            if (incoming.hasAttribute("data-same-row")) row.dataset.sameRow = "true";
            reconcileChildren(row, [...incoming.cells], cell => cell.dataset.vehicleId,
              (cell, next) => { cell.className = next.className; });
          });
        });
      } else {
        header.replaceChildren(newHeader);
        table.replaceChildren(newBody);
      }
      prepareCompareArt(header);
      syncComparisonBaseline();
      restoreComparison();
      syncCompareViewport();
      playCompareColumns(snapshot, header, scroller, addedIds);
    }

    function animateComparePart(node, y = 3, delay = 0) {
      if (!ctx.reducedMotion.matches) {
        const motion = node.animate([{ opacity: .50, translate: `0 ${y}px` }, { opacity: 1, translate: "none" }],
          { duration: compareColumns.delta, delay, fill: delay ? "backwards" : "none", easing: compareEase });
        trackFlight(partFlights, node, motion);
      }
    }

    function syncComparisonBaseline() {
      const base = ctx.runtime.VEHICLE_MAP[ctx.state.baselineId];
      const header = document.getElementById("comparisonHeader");
      const axis = header.querySelector(".axis-heading");
      axis.textContent = "基准 " + slotNumber(base.id);
      axis.title = "基准车 · " + U.vehicleDisplayName(base);
      const previousId = header.querySelector('[data-base-id][aria-pressed="true"]')?.dataset.baseId;
      const previous = previousId && previousId !== base.id ? ctx.runtime.VEHICLE_MAP[previousId] : null;
      for (const button of header.querySelectorAll("[data-base-id]")) {
        const pressed = button.dataset.baseId === base.id;
        if (button.getAttribute("aria-pressed") === String(pressed)) continue;
        button.setAttribute("aria-pressed", String(pressed));
        const vehicle = ctx.runtime.VEHICLE_MAP[button.dataset.baseId];
        button.setAttribute("aria-label", U.vehicleDisplayName(vehicle) + (pressed ? "，当前基准车" : "，设为基准车"));
        const label = button.querySelector(".baseline-label");
        label.textContent = pressed ? "基准车" : "设为基准";
        // Primary measurements stay fixed; the selected reference mark leads.
        if (pressed && !ctx.reducedMotion.matches) {
          const motion = label.animate([{ opacity: .83 }, { opacity: 1 }], { duration: 112, easing: compareEase });
          trackFlight(partFlights, label, motion);
        }
      }
      const table = document.getElementById("comparisonTable");
      const markers = [];
      for (const group of comparisonGroups) {
        for (const row of group.rows) {
          if (!row.field) continue;
          const cells = table.querySelector(`tr[data-field="${row.field}"]`).querySelectorAll("[data-vehicle-id]");
          for (const cell of cells) {
            const vehicle = ctx.runtime.VEHICLE_MAP[cell.dataset.vehicleId];
            const isBase = vehicle.id === base.id;
            cell.classList.toggle("is-baseline", isBase);
            const delta = cell.querySelector(".metric-delta");
            const marker = cell.querySelector(".baseline-marker");
            const benchmark = U.getSortValue(base, row.field);
            const value = U.getSortValue(vehicle, row.field);
            if (isBase || benchmark == null || value == null) {
              delta?.remove();
              marker?.remove();
              continue;
            }
            const template = document.createElement("template");
            template.innerHTML = comparisonMetric(vehicle, base, row);
            const nextDelta = template.content.querySelector(".metric-delta");
            if (delta?.outerHTML !== nextDelta.outerHTML) {
              if (delta) delta.replaceWith(nextDelta);
              else cell.querySelector(".metric-values").append(nextDelta);
              // Commit differences as readable text. Only ruler marks travel.
            }
            if (row.kind === "score") {
              const left = scorePercent(benchmark) + "%";
              if (marker && marker.style.left !== left) markers.push({ marker, left });
              else if (!marker) {
                const nextMarker = template.content.querySelector(".baseline-marker");
                const previousBenchmark = previous && U.getSortValue(previous, row.field);
                if (previousBenchmark != null && !ctx.reducedMotion.matches) {
                  nextMarker.style.left = scorePercent(previousBenchmark) + "%";
                  markers.push({ marker: nextMarker, left });
                }
                cell.querySelector(".compare-meter").append(nextMarker);
              }
            }
          }
        }
      }
      moveBaselineMarkers(markers);
      for (const cell of table.querySelectorAll("tr:not([data-field]) td[data-vehicle-id]")) {
        cell.classList.toggle("is-baseline", cell.dataset.vehicleId === base.id);
      }
    }

    function moveBaselineMarkers(markers) {
      const paint = !ctx.reducedMotion.matches;
      const plans = markers.map(({ marker, left }) => {
        if (!paint || !marker.getClientRects().length) return { marker, left, dx: 0 };
        const carry = markerFlights.has(marker) ? parseFloat(getComputedStyle(marker).translate) || 0 : 0;
        const dx = (parseFloat(marker.style.left) - parseFloat(left)) * marker.parentElement.clientWidth / 100 + carry;
        return { marker, left, dx };
      });
      const start = document.timeline.currentTime;
      for (const { marker, left, dx } of plans) {
        markerFlights.get(marker)?.cancel();
        marker.style.left = left;
        if (Math.abs(dx) < .5) continue;
        const motion = marker.animate([{ translate: dx + "px 0" }, { translate: "0 0" }],
          { duration: compareColumns.marker, easing: compareEase });
        if (start != null) motion.startTime = start;
        trackFlight(markerFlights, marker, motion);
      }
    }

    function visibleCompareNames(panel, choosing) {
      const viewport = panel.getBoundingClientRect();
      const axisRight = choosing ? viewport.left : panel.querySelector(".axis-heading")?.getBoundingClientRect().right;
      const names = choosing ? panel.querySelectorAll("[data-slot-id] .picked-name b") : panel.querySelectorAll("[data-base-id] strong");
      const visible = new Map();
      for (const node of names) {
        const rect = node.getBoundingClientRect();
        const center = rect.left + rect.width / 2;
        if (!rect.width || center < (axisRight ?? viewport.left) || center > viewport.right ||
            rect.bottom < viewport.top || rect.top > viewport.bottom) continue;
        const id = choosing ? node.closest("[data-slot-id]").dataset.slotId : node.closest("[data-base-id]").dataset.baseId;
        const style = getComputedStyle(node);
        const picture = node.closest(choosing ? "[data-slot-id]" : ".compare-head-card")?.querySelector(".compare-car-art, img");
        visible.set(id, { node, rect, picture, pictureRect: picture?.getBoundingClientRect(), font: style.font, color: style.color, vx: 0, vy: 0 });
      }
      return visible;
    }

    function flyCompareName(id, source, target, modal, duration, artOnly = false) {
      const blend = comparePanels.blend;
      const ghost = document.createElement("div");
      ghost.className = "compare-name-flight";
      ghost.dataset.compareFlight = id;
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      ghost.append(...[...source.node.childNodes].map(node => node.cloneNode(true)));
      Object.assign(ghost.style, {
        left: target.rect.left + "px", top: target.rect.top + "px", width: source.rect.width + "px",
        font: source.font, color: source.color
      });
      if (artOnly) ghost.style.visibility = "hidden";
      modal.append(ghost);
      const motion = ctx.motion.moveLayout(ghost, {
        x: source.rect.left - target.rect.left, y: source.rect.top - target.rect.top,
        vx: source.vx, vy: source.vy, duration
      });
      const fadeOptions = { delay: duration - blend, duration: blend, easing: compareEase, fill: "both" };
      const appearing = artOnly ? target.node.animate([{ opacity: .70 }, { opacity: 1 }],
        { delay: 82, duration: 118, easing: compareEase, fill: "backwards" }) :
        target.node.animate([{ opacity: 0 }, { opacity: 1 }], fadeOptions);
      const fading = ghost.animate([{ opacity: source.opacity ?? 1 }, { opacity: 0 }], fadeOptions);
      let pictureGhost, pictureMotion, pictureSize, pictureReveal, pictureFade;
      const sourceImage = source.picture?.matches("img") ? source.picture : source.picture?.querySelector("img");
      if (sourceImage?.complete && sourceImage.naturalWidth && source.pictureRect && target.picture) {
        const a = source.pictureRect, b = target.pictureRect;
        if (a.width && b.width && a.height && b.height) {
          pictureGhost = source.picture.cloneNode(true);
          pictureGhost.classList.add("compare-photo-flight");
          pictureGhost.dataset.compareFlight = id;
          pictureGhost.inert = true;
          pictureGhost.setAttribute("aria-hidden", "true");
          // Use uniform scale: the thumbnail should not stretch while it changes frames.
          const ratio = Math.min(a.width / b.width, a.height / b.height);
          Object.assign(pictureGhost.style, {
            left: b.left + "px", top: b.top + "px", width: b.width + "px", height: b.height + "px",
            objectFit: "contain", transformOrigin: "50% 50%", maxWidth: "none", maxHeight: "none"
          });
          modal.append(pictureGhost);
          pictureMotion = ctx.motion.moveLayout(pictureGhost, {
            x: a.left + a.width / 2 - b.left - b.width / 2,
            y: a.top + a.height / 2 - b.top - b.height / 2,
            vx: source.photoVx, vy: source.photoVy, duration
          });
          pictureSize = pictureGhost.animate([{ scale: ratio }, { scale: 1 }], {
            duration, easing: compareEase, fill: "both"
          });
          pictureFade = pictureGhost.animate([{ opacity: source.photoOpacity ?? 1 }, { opacity: 0 }], fadeOptions);
          pictureReveal = target.picture.animate([{ opacity: 0 }, { opacity: 1 }], fadeOptions);
        }
      }
      const flight = {
        read() {
          const alpha = artOnly ? 0 : Number(getComputedStyle(ghost).opacity);
          const photoAlpha = pictureGhost ? Number(getComputedStyle(pictureGhost).opacity) : 0;
          const name = alpha >= .42 ? ghost : target.node;
          const picture = photoAlpha >= .42 ? pictureGhost : target.picture;
          const velocity = ctx.motion.layoutPose(name === ghost ? motion : null);
          const photoVelocity = ctx.motion.layoutPose(picture === pictureGhost ? pictureMotion : null);
          const pictureRect = picture?.getBoundingClientRect();
          const photoVisible = pictureRect?.width > 0;
          return {
            node: name, rect: name.getBoundingClientRect(), font: source.font, color: source.color,
            vx: velocity.vx, vy: velocity.vy, opacity: Math.min(1, Math.max(alpha, 1 - alpha)),
            picture: photoVisible ? picture : null, pictureRect,
            photoVx: photoVelocity.vx, photoVy: photoVelocity.vy,
            photoOpacity: Math.min(1, Math.max(photoAlpha, 1 - photoAlpha))
          };
        },
        stop() {
          ghost.remove();
          pictureGhost?.remove();
          for (const animation of [motion, appearing, fading, pictureMotion, pictureSize, pictureReveal, pictureFade]) animation?.cancel();
          if (nameFlights.get(id) === flight) nameFlights.delete(id);
        }
      };
      nameFlights.set(id, flight);
      motion.onfinish = flight.stop;
    }

    function chooseSharedCars(pairs, before, restarting, open) {
      const controls = [...document.querySelectorAll(open ? "#compareSearch, #compareSelected [data-drop]" : "#compareControls button")]
        .map(button => button.getBoundingClientRect());
      if (!open) controls.push(document.getElementById("compareModalBody").getBoundingClientRect());
      const slots = open ? [...document.querySelectorAll("#compareSelected > div")].map(node =>
        ({ id: node.dataset.vehicle, rect: node.getBoundingClientRect() })) : [];
      const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
        Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      // Sample the path through the actual rail, not the entire sweep box.
      // Insets remove the transparent margin of thumbnails and typographic boxes.
      const tight = matchMedia("(width <= 360px)").matches;
      const samples = tight || open ? [0, .12, .24, .36, .5, .64, .76, .88, 1] : [.1, .28, .50, .72, .92];
      function along(a, b, p) {
        if (!a?.width || !b?.width) return null;
        const lerp = (x, y) => x + (y - x) * p;
        const x = lerp(a.left, b.left), y = lerp(a.top, b.top);
        const w = lerp(a.width, b.width), h = lerp(a.height, b.height);
        return tight || open ? { left: x, top: y, right: x + w, bottom: y + h } :
          { left: x + w * .10, top: y + h * .12, right: x + w * .90, bottom: y + h * .86 };
      }
      const options = pairs.map(pair => {
        const [id, target] = pair;
        const source = before.get(id);
        const track = samples.map(p => [along(source.rect, target.rect, p),
          along(source.pictureRect, target.pictureRect, p)].filter(Boolean));
        const protectedRects = slots.filter(slot => slot.id !== id).map(slot => slot.rect).concat(controls);
        const occlusion = track.reduce((n, parts) => n + parts.reduce((sum, rect) =>
          sum + protectedRects.reduce((covered, area) => covered + overlap(rect, area), 0), 0), 0);
        const travel = Math.hypot(target.rect.left - source.rect.left, target.rect.top - source.rect.top);
        return { pair, track, occlusion, travel };
      }).sort((a, b) => Number(restarting.has(b.pair[0])) - Number(restarting.has(a.pair[0])) ||
        a.occlusion - b.occlusion || a.travel - b.travel);
      if (!options.length) return { shared: [], obscuresControls: false };
      const first = options[0];
      // On the narrowest phones, a stationary transfer preserves the car
      // without ever lifting it through the two primary controls.
      if ((open && (tight || first.occlusion > 0)) || (!open && first.occlusion > 0)) return {
        shared: [], stillReceiver: open ? first.pair[1].node.closest(".picked-car")?.querySelector("img") :
          first.pair[1].node.closest(".baseline-button")?.querySelector(".compare-car-art, img"), obscuresControls: false
      };
      if (matchMedia("(width <= 720px)").matches) return { shared: [first.pair], obscuresControls: first.occlusion > 0 };
      const second = options.slice(1).find(option => option.occlusion < 12 && first.occlusion < 12 &&
        option.track.every((parts, index) => parts.every(part =>
          first.track[index].every(occupied => overlap(occupied, part) < 12))));
      return { shared: second ? [first.pair, second.pair] : [first.pair], obscuresControls: first.occlusion > 0 || Boolean(second?.occlusion) };
    }


    function setComparePickerOpen(open) {
      rememberComparison();
      const changed = choosingCompare !== open;
      if (!changed) {
        renderComparison();
        return;
      }
      const picker = document.getElementById("comparePicker");
      const header = document.getElementById("comparisonHeader");
      const body = document.getElementById("compareModalBody");
      const modal = document.getElementById("compareModalBackdrop");
      const animate = !ctx.reducedMotion.matches && ctx.overlays.getOpenLayer() === modal.id;
      const before = animate ? visibleCompareNames(open ? header : picker, !open) : new Map();
      const restarting = new Set(nameFlights.keys());
      for (const [id, flight] of nameFlights) {
        if (animate) before.set(id, flight.read());
        flight.stop();
      }
      panelMotions.forEach(motion => motion.cancel());
      panelMotions = [];
      choosingCompare = open;
      renderComparison();
      if (!animate) return;
      const targets = visibleCompareNames(open ? picker : header, open);
      const pairs = [...targets].filter(([id]) => before.has(id));
      const { shared, stillReceiver, obscuresControls } = chooseSharedCars(pairs, before, restarting, open);
      for (const [id, target] of open ? shared : shared.slice(0, 1)) {
        flyCompareName(id, before.get(id), target, modal, open ? comparePanels.shared : 260, !open);
      }
      const settle = { duration: comparePanels.plane, easing: compareEase, fill: "backwards" };
      const surface = direction => [
        { opacity: .52, translate: "0 " + direction * comparePanels.lift + "px" },
        { opacity: 1, translate: "0 0" }
      ];
      // Only the active pane owns text: never layer outgoing candidates over scores.
      // The selected cars are the hinge. Only secondary surfaces settle;
      // never translate the parent of the matched name/photo endpoints.
      panelMotions = open ? [
        picker.querySelector(".compare-list").animate(surface(-1), settle),
        picker.querySelector(".compare-picker-foot").animate(surface(-1), { ...settle, delay: comparePanels.planeDelay })
      ] : [body.animate([{ opacity: .87 }, { opacity: 1 }], { duration: 148, easing: compareEase })];
      // Normally this toolbar is a visual anchor, not part of the transition.
      // Only soften it if all available car tracks cross its actual buttons.
      if (stillReceiver) panelMotions.push(stillReceiver.animate([{ opacity: .26 }, { opacity: 1 }],
        { ...settle, duration: 178, delay: 14 }));
      if (obscuresControls) panelMotions.push(document.getElementById("compareControls").animate(
        [{ opacity: .24 }, { opacity: 1 }], { ...settle, duration: 192, delay: 36 }));
    }

    // Inherited positions also reach cards mounted after a filter or view change.
    function syncPerformanceMarkers() {
      const base = ctx.runtime.VEHICLE_MAP[ctx.state.baselineId];
      const style = document.documentElement.style;
      for (const { key } of U.STAT_DEFS) {
        const value = base?.stats?.[key];
        style.setProperty("--benchmark-" + key, value == null ? "" : scorePercent(value) + "%");
        style.setProperty("--marker-" + key, value == null ? "" : "block");
      }
    }

    let previousSelectedIds = new Set();
    function syncComparison({ save = true } = {}) {
      pickerSlots = pickerSlots.map(id => ctx.state.compareIds.includes(id) ? id : null);
      for (const id of ctx.state.compareIds) {
        if (!pickerSlots.includes(id)) pickerSlots[pickerSlots.indexOf(null)] = id;
      }
      if (!ctx.state.compareIds.includes(ctx.state.baselineId)) ctx.state.baselineId = ctx.state.compareIds[0] || null;
      syncPerformanceMarkers();
      if (save) ctx.runtime.saveCompare();
      const count = ctx.state.compareIds.length;
      const badge = document.getElementById("resultCompareCount");
      const entrance = document.getElementById("btnCompareResults");
      badge.hidden = !count;
      ctx.motion.rollText(badge, count);
      ctx.garage?.render();
      entrance.classList.toggle("has-selection", count > 0);
      entrance.setAttribute("aria-label", count ?  "车辆对比，本次已选 " + count + " 辆" : "车辆对比");
      const selected = new Set(ctx.state.compareIds);
      const changed = [...previousSelectedIds].filter(id => !selected.has(id));
      for (const id of selected) if (!previousSelectedIds.has(id)) changed.push(id);
      ctx.catalog.syncTableCompareIds(changed);
      previousSelectedIds = selected;
      if (ctx.state.activeDrawerId) ctx.drawer.updateDrawerCompareBtn();
      if (ctx.overlays.getOpenLayer() === "compareModalBackdrop") renderComparison();
    }

    // The candidate stays in the pool. Move the new slot's actual photo
    // from the source rectangle, so there is no detached copy to clean up.
    function liftSelection(item,rect) {
      if (!rect?.width || ctx.reducedMotion.matches || !ctx.state.compareIds.includes(item.dataset.pick)) return;
      const slot = [...document.querySelectorAll("#compareSelected .picked-car")]
        .find(el=>el.dataset.slotId===item.dataset.pick);
      const image = slot?.querySelector("img");
      if (!image || !image.getClientRects().length) return;
      partFlights.get(slot)?.cancel();
      const r = image.getBoundingClientRect();
      if (!r.width || r.top>innerHeight || rect.bottom<0) return;
      const dx = rect.left+rect.width/2-r.left-r.width/2;
      const dy = rect.top+rect.height/2-r.top-r.height/2;
      const shift = (x,y) => x+"px "+y+"px";
      const restingScale = parseFloat(getComputedStyle(image).scale) || 1;
      const selected = image.animate([
        {translate:shift(dx,dy),scale:restingScale*rect.width/r.width,opacity:.55},
        {translate:shift(dx*.32,dy*.46),scale:restingScale*1.04,opacity:1,offset:.48},
        {translate:"0 0",scale:restingScale,opacity:1}
      ],{duration:415,easing:"cubic-bezier(.23,.65,.23,1)"});
      trackFlight(partFlights,image,selected);
      const name = slot.querySelector(".picked-name");
      if (name) trackFlight(partFlights,name,name.animate([
        {opacity:0,translate:"0 8px"},{opacity:1,translate:"0 0"}
      ],{duration:230,delay:144,easing:compareEase,fill:"backwards"}));
    }

    function toggleSelection(id) {
      if (!ctx.runtime.VEHICLE_MAP[id]) return;
      const index = ctx.state.compareIds.indexOf(id);
      if (index < 0 && ctx.state.compareIds.length >= 4) {
        ctx.runtime.showToast("最多可同时选择 4 辆。先移除一辆即可换车。");
        return;
      }
      rememberComparison();
      if (index < 0) {
        if (!ctx.state.comparePoolIds.includes(id)) ctx.state.comparePoolIds.push(id);
        pickerSlots[pickerSlots.indexOf(null)] = id;
      } else {
        pickerSlots[pickerSlots.indexOf(id)] = null;
      }
      ctx.state.compareIds = pickerSlots.filter(Boolean);
      syncComparison();
    }

    function toggleCompare(id) {
      if (!ctx.runtime.VEHICLE_MAP[id]) return;
      const saved = ctx.state.compareIds.includes(id);
      if (!saved && ctx.state.compareIds.length >= 4) {
        if (!ctx.state.comparePoolIds.includes(id)) ctx.state.comparePoolIds.push(id);
        syncComparison();
        ctx.runtime.showToast("本次已满，已存入候选");
        return;
      }
      toggleSelection(id);
      if (ctx.overlays.getOpenLayer()) return;
      const notice = document.getElementById("compareNotice");
      notice.hidden = false;
      document.getElementById("toast").classList.remove("show", "has-action");
      document.getElementById("compareNoticeText").textContent = saved ? "已移出本次对比，保留候选" : "已加入本次对比 · 共 " + ctx.state.compareIds.length + " 辆";
      clearTimeout(compareNoticeTimer);
      compareNoticeTimer = setTimeout(() => {
        if (notice.contains(document.activeElement)) document.getElementById("btnCompareResults").focus({ preventScroll: true });
        hideCompareNotice();
      }, 3500);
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
      setComparePickerOpen(ctx.state.compareIds.length < 4);
      if (choosingCompare && !ctx.reducedMotion.matches) {
        const arrive = (el,frames,duration,delay) => {
          trackFlight(partFlights,el,el.animate(frames,{duration,delay,fill:"backwards",easing:compareEase}));
        };
        const slots = document.querySelectorAll("#compareSelected > div");
        slots.forEach((item,i)=>arrive(item,[
          {translate:"0 12px",opacity:.2,scale:.97},{translate:"0 0",opacity:1,scale:1}
        ],340,34+25*i));
        const list = document.querySelectorAll("#compareSearch,#comparePicker .compare-list,#comparePicker .compare-picker-foot");
        list.forEach((item,i)=>arrive(item,[
          {translate:"0 9px",opacity:.18},{translate:"0 0",opacity:1}
        ],310,86+i*25));
      }
      ctx.overlays.openOverlay("compareModalBackdrop", trigger, "btnCloseCompareModal");
      if (fromDrawer) {
        detailSheet.inert = true;
        detailSheet.setAttribute("aria-hidden", "true");
      }
      restoreComparison();
      syncCompareViewport();
    }

    function bindCompareEvents() {
      const stopCompareMotion = () => {
        for (const flight of nameFlights.values()) flight.stop();
        panelMotions.forEach(motion => motion.cancel());
        panelMotions = [];
        cancelFlights(columnFlights);
        cancelFlights(markerFlights);
        cancelFlights(partFlights);
      };
      ctx.reducedMotion.addEventListener("change", () => {
        if (ctx.reducedMotion.matches) stopCompareMotion();
      });
      const modal = document.getElementById("compareModalBackdrop");
      new MutationObserver(() => { if (modal.inert) stopCompareMotion(); }).observe(modal, { attributes: true, attributeFilter: ["inert"] });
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
        ctx.runtime.showToast("已清空本次选择，保留对比清单", {
          actionLabel: "撤销",
          duration: 5000,
          onAction: () => {
            if (!lastClearedCompare) return;
            ctx.state.compareIds = lastClearedCompare.ids.filter(id => ctx.runtime.VEHICLE_MAP[id] && ctx.state.comparePoolIds.includes(id));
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
      document.getElementById("compareControls").addEventListener("focusin", event => {
        event.currentTarget.getAnimations().forEach(motion => motion.cancel());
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
        rememberComparison();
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
        restoreComparison();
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
        toggleSelection(item.dataset.drop);
        (event.currentTarget.children[index]?.querySelector("button") || search).focus({ preventScroll: true });
      });
      header.addEventListener("click", event => {
        const drop = event.target.closest("[data-drop]");
        if (drop) {
          const index = ctx.state.compareIds.indexOf(drop.dataset.drop);
          toggleSelection(drop.dataset.drop);
          const buttons = header.querySelectorAll("[data-drop]");
          focusWithoutMoving(choosingCompare ? search : buttons[Math.min(index, buttons.length - 1)]);
          return;
        }
        const button = event.target.closest("[data-base-id]");
        if (!button || button.dataset.baseId === ctx.state.baselineId) return;
        ctx.state.baselineId = button.dataset.baseId;
        syncPerformanceMarkers();
        ctx.runtime.saveCompare();
        syncComparisonBaseline();
        focusWithoutMoving(button);
      });
      search.addEventListener("input", event => {
        if (!event.isComposing) renderPicker();
      });
      search.addEventListener("compositionend", () => {
        if (U.normalizeText(search.value).trim() !== pickerQuery) renderPicker();
      });
      document.getElementById("compareCandidates").addEventListener("click", event => {
        const item = event.target.closest("[data-pick]");
        if (!item || item.disabled) return;
        const list = event.currentTarget.parentElement;
        const scroll = list.scrollTop;
        const source = !ctx.reducedMotion.matches && !ctx.state.compareIds.includes(item.dataset.pick)
          ? item.querySelector("img")?.getBoundingClientRect() : null;
        toggleSelection(item.dataset.pick);
        if (source) liftSelection(item,source);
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

    function clearAll() {
      ctx.state.compareIds = [];
      pickerSlots.fill(null);
      ctx.state.baselineId = null;
      syncComparison();
    }

    return {
      hideCompareNotice,
      toggleCompare,
      toggleSelection,
      clearAll,
      syncCompareButton,
      syncComparison,
      renderComparison,
      openCompareModal,
      bindCompareEvents
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createCompareModule = createCompareModule;
})();

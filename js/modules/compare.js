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
    let restoreCandidateList;
    let comparisonMembers = "";
    let restoringFocus = false;
    const columnFlights = new Map();

    function captureCompareColumns(header, scroller, ids) {
      const snapshot = new Map();
      if (ctx.reducedMotion.matches || scroller.hidden) return snapshot;
      const viewport = scroller.getBoundingClientRect();
      const headers = [...header.querySelectorAll(".vehicle-heading")];
      const candidates = headers.filter(th => ids.includes(th.querySelector("[data-base-id]")?.dataset.baseId));
      const axisRight = header.querySelector(".axis-heading")?.getBoundingClientRect().right ?? viewport.left;
      if (comparisonPosition && !ids.includes(comparisonPosition.column)) {
        const next = candidates.find(th => th.getBoundingClientRect().right > axisRight + 1);
        if (next) {
          comparisonPosition.column = next.querySelector("[data-base-id]").dataset.baseId;
          comparisonPosition.columnOffset = next.getBoundingClientRect().left - axisRight;
        }
      }
      for (const node of candidates) snapshot.set(node, node.getBoundingClientRect().left);
      for (const row of scroller.querySelectorAll("tr[data-compare-row]:not([hidden])")) {
        const r = row.getBoundingClientRect();
        if (r.bottom < viewport.top || r.top > viewport.bottom) continue;
        for (const node of row.querySelectorAll("[data-vehicle-id]")) {
          if (ids.includes(node.dataset.vehicleId)) snapshot.set(node, node.getBoundingClientRect().left);
        }
      }
      for (const motion of columnFlights.values()) motion.cancel();
      columnFlights.clear();
      return snapshot;
    }

    function playCompareColumns(snapshot) {
      for (const [node, x] of snapshot) {
        if (!node.isConnected || !node.getClientRects().length) continue;
        const dx = x - node.getBoundingClientRect().left;
        if (Math.abs(dx) < 1) continue;
        const flight = node.animate([{ translate: dx + "px 0" }, { translate: "0 0" }],
          { duration: 230, easing: "cubic-bezier(.16,1,.3,1)" });
        columnFlights.set(node, flight);
        flight.finished.catch(() => {}).then(() => {
          if (columnFlights.get(node) === flight) columnFlights.delete(node);
        });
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
      return number + `<div class="compare-meter" aria-hidden="true"><span style="width:${scorePercent(value)}%"></span>${marker}</div>`;
    }

    function hideCompareNotice() {
      clearTimeout(compareNoticeTimer);
      document.getElementById("compareNotice").hidden = true;
    }

    function syncCompareButton(button, vehicle) {
      const on = ctx.state.comparePoolIds.includes(vehicle.id);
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
      return '<span class="compare-car-art' + (crop ? ' is-framed" style="' + crop : '') + '" aria-hidden="true">' + picture + '</span>';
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
      reconcileChildren(list, choices, node => node.dataset.pick);
      while (pickerRows.size > 48) pickerRows.delete(pickerRows.keys().next().value);
      for (const button of list.children) {
        const selected = ctx.state.compareIds.includes(button.dataset.pick);
        if (button.getAttribute("aria-pressed") !== String(selected)) {
          button.setAttribute("aria-pressed", String(selected));
          button.querySelector("i").textContent = selected ? "" : "+";
        }
        button.disabled = !selected && ctx.state.compareIds.length === 4;
      }
      if (focused && document.activeElement !== focused) (focused.isConnected ? focused : input).focus({ preventScroll: true });
      document.getElementById("pickerMessage").textContent = query
        ? (!limited.length ? "没有找到车辆，试试品牌或英文车名。" : matches.length > limited.length ? "显示前 " + limited.length + " 辆，点选后也会加入对比清单" : "点选后也会加入对比清单")
        : (limited.length ? "对比清单 · " + limited.length + " 辆" : "对比清单还是空的。可以在详情页加入，也可以在这里搜车点选。");
    }

    function syncCompareViewport() {
      const body = document.getElementById("compareModalBody");
      const header = document.getElementById("comparisonHeader");
      const hint = document.getElementById("compareScrollHint");
      if (body.hidden) { hint.hidden = true; return; }
      const width = body.clientWidth;
      const extent = body.scrollWidth - width;
      const left = body.scrollLeft;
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
            markup = '<div class="picked-car" data-slot-id="' + U.escHtml(id) + '">' + compareThumbnail(v) + '<div class="picked-name">' + ctx.runtime.emblem("game", v.gameBrandKey) +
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
        finish.textContent = "完成 · 开始对比 (" + count + " / 4)";
        renderPicker();
        syncCompareViewport();
        return;
      }
      const base = ctx.runtime.VEHICLE_MAP[ctx.state.baselineId];
      const ids = ctx.state.compareIds;
      const signature = ids.join("|");
      if (comparisonMembers === signature) {
        syncComparisonBaseline();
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
        return `<th scope="col" class="vehicle-heading"><button type="button" class="baseline-button" data-base-id="${U.escHtml(id)}" aria-pressed="${isBase}" aria-label="${name}，${isBase ? "当前基准车" : "设为基准车"}">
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
      const baseChanged = Boolean(oldHeader?.querySelector("[data-base-id][aria-pressed=true]") &&
        oldHeader.querySelector("[data-base-id][aria-pressed=true]").dataset.baseId !== base.id);
      if (oldHeader && oldBody) {
        const previousIds = new Set(Array.from(oldHeader.querySelectorAll("[data-base-id]"), el => el.dataset.baseId));
        const addedIds = new Set(ids.filter(id => !previousIds.has(id)));
        for (const [current, next] of [[oldHeader, newHeader], [oldBody, newBody]]) {
          current.style.setProperty("--vehicle-columns", ids.length);
          current.querySelector("colgroup").replaceWith(next.querySelector("colgroup"));
        }
        reconcileChildren(oldHeader.rows[0], [...newHeader.rows[0].cells], cell => cell.querySelector("[data-base-id]")?.dataset.baseId);
        if (addedIds.size) {
          for (const th of oldHeader.rows[0].cells) {
            if (addedIds.has(th.querySelector("[data-base-id]")?.dataset.baseId)) animateComparePart(th, 5);
          }
        }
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
            if (addedIds.size && !row.hidden) {
              for (const cell of row.cells) {
                if (addedIds.has(cell.dataset.vehicleId)) animateComparePart(cell, 4);
              }
            }
          });
        });
      } else {
        header.replaceChildren(newHeader);
        table.replaceChildren(newBody);
      }
      syncComparisonBaseline(snapshot?.size && baseChanged ? 115 : 0);
      restoreComparison();
      syncCompareViewport();
      if (snapshot) playCompareColumns(snapshot);
    }

    function animateComparePart(node, y = 3, delay = 0) {
      if (!ctx.reducedMotion.matches) {
        node.animate([{ opacity: .68, translate: `0 ${y}px` }, { opacity: 1, translate: "none" }],
          { duration: 180, delay, fill: delay ? "backwards" : "none", easing: "cubic-bezier(.16,1,.3,1)" });
      }
    }

    function syncComparisonBaseline(delay = 0) {
      const base = ctx.runtime.VEHICLE_MAP[ctx.state.baselineId];
      const header = document.getElementById("comparisonHeader");
      for (const button of header.querySelectorAll("[data-base-id]")) {
        const pressed = button.dataset.baseId === base.id;
        if (button.getAttribute("aria-pressed") === String(pressed)) continue;
        button.setAttribute("aria-pressed", String(pressed));
        const vehicle = ctx.runtime.VEHICLE_MAP[button.dataset.baseId];
        button.setAttribute("aria-label", U.vehicleDisplayName(vehicle) + (pressed ? "，当前基准车" : "，设为基准车"));
        const label = button.querySelector(".baseline-label");
        label.textContent = pressed ? "基准车" : "设为基准";
        animateComparePart(label);
      }
      const table = document.getElementById("comparisonTable");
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
              animateComparePart(nextDelta, 2, delay);
            }
            if (row.kind === "score") {
              const left = scorePercent(benchmark) + "%";
              if (marker) marker.style.left = left;
              else cell.querySelector(".compare-meter").append(template.content.querySelector(".baseline-marker"));
            }
          }
        }
      }
      for (const cell of table.querySelectorAll("tr:not([data-field]) td[data-vehicle-id]")) {
        cell.classList.toggle("is-baseline", cell.dataset.vehicleId === base.id);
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

    function flyCompareName(id, source, target, modal, duration) {
      const ghost = document.createElement("div");
      ghost.className = "compare-name-flight";
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      ghost.append(...[...source.node.childNodes].map(node => node.cloneNode(true)));
      Object.assign(ghost.style, {
        left: target.rect.left + "px", top: target.rect.top + "px", width: source.rect.width + "px",
        font: source.font, color: source.color
      });
      modal.append(ghost);
      const motion = ctx.motion.moveLayout(ghost, {
        x: source.rect.left - target.rect.left, y: source.rect.top - target.rect.top,
        vx: source.vx, vy: source.vy, duration
      });
      const appearing = target.node.animate([{ opacity: 0 }, { opacity: 1 }], {
        delay: duration - 30, duration: 30, fill: "backwards"
      });
      const fading = ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
        delay: duration - 30, duration: 30, fill: "forwards"
      });
      let pictureGhost, pictureMotion, pictureReveal;
      const sourceImage = source.picture?.matches("img") ? source.picture : source.picture?.querySelector("img");
      if (sourceImage?.complete && sourceImage.naturalWidth && source.pictureRect && target.picture) {
        const a = source.pictureRect, b = target.pictureRect;
        if (a.width && b.width) {
          pictureGhost = source.picture.cloneNode(true);
          pictureGhost.classList.add("compare-photo-flight");
          pictureGhost.setAttribute("aria-hidden", "true");
          Object.assign(pictureGhost.style, {
            left: b.left + "px", top: b.top + "px", width: b.width + "px", height: b.height + "px"
          });
          modal.append(pictureGhost);
          pictureMotion = pictureGhost.animate([
            { transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})` },
            { transform: "none" }
          ], { duration, easing: "cubic-bezier(.16,1,.3,1)", fill: "both" });
          pictureReveal = target.picture.animate([{ opacity: 0 }, { opacity: 1 }], { delay: duration - 28, duration: 28, fill: "backwards" });
        }
      }
      const flight = {
        node: ghost, motion, picture: target.picture, font: source.font, color: source.color,
        stop() {
          ghost.remove();
          motion.cancel();
          appearing.cancel();
          fading.cancel();
          pictureGhost?.remove();
          pictureMotion?.cancel();
          pictureReveal?.cancel();
          if (nameFlights.get(id) === flight) nameFlights.delete(id);
        }
      };
      nameFlights.set(id, flight);
      motion.onfinish = flight.stop;
    }

    function leaveCandidateList(list, rect, modal) {
      const before = document.createComment("compare list position");
      list.before(before);
      const scrollTop = list.scrollTop;
      list.inert = true;
      list.setAttribute("aria-hidden", "true");
      list.classList.add("compare-candidates-leaving");
      Object.assign(list.style, { left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" });
      modal.append(list);
      list.scrollTop = scrollTop;
      const animation = list.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 92, easing: "ease-out", fill: "forwards" });
      restoreCandidateList = () => {
        if (!before.parentNode) return;
        animation.cancel();
        for (const property of ["left", "top", "width", "height"]) list.style.removeProperty(property);
        list.classList.remove("compare-candidates-leaving");
        list.inert = false;
        list.removeAttribute("aria-hidden");
        before.replaceWith(list);
        list.scrollTop = scrollTop;
        restoreCandidateList = null;
      };
      animation.onfinish = restoreCandidateList;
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
      for (const [id, flight] of nameFlights) {
        if (animate) before.set(id, { ...flight, ...ctx.motion.layoutPose(flight.motion), rect: flight.node.getBoundingClientRect() });
        flight.stop();
      }
      restoreCandidateList?.();
      const candidates = !open && animate ? picker.querySelector(".compare-list") : null;
      if (candidates) leaveCandidateList(candidates, candidates.getBoundingClientRect(), modal);
      panelMotions.forEach(motion => motion.cancel());
      panelMotions = [];
      choosingCompare = open;
      renderComparison();
      if (!animate) return;
      const targets = visibleCompareNames(open ? picker : header, open);
      const pairs = [...targets].filter(([id]) => before.has(id));
      const cross = pairs.length > 1 && before.get(pairs[0][0]).rect.left >= before.get(pairs[1][0]).rect.left;
      for (const [id, target] of pairs.slice(0, cross ? 1 : 2)) {
        flyCompareName(id, before.get(id), target, modal, 320);
      }
      const easing = "cubic-bezier(.16,1,.3,1)";
      panelMotions = open ? [
        picker.animate([{ opacity: .76 }, { opacity: 1 }], { duration: 200, easing })
      ] : [
        header.animate([{ opacity: .74 }, { opacity: 1 }], { duration: 165, easing }),
        body.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 112, duration: 208, easing, fill: "backwards" })
      ];
    }

    let previousPoolIds = new Set();
    function syncComparison({ save = true } = {}) {
      pickerSlots = pickerSlots.map(id => ctx.state.compareIds.includes(id) ? id : null);
      for (const id of ctx.state.compareIds) {
        if (!pickerSlots.includes(id)) pickerSlots[pickerSlots.indexOf(null)] = id;
      }
      if (!ctx.state.compareIds.includes(ctx.state.baselineId)) ctx.state.baselineId = ctx.state.compareIds[0] || null;
      if (save) ctx.runtime.saveCompare();
      const count = ctx.state.comparePoolIds.length;
      const badge = document.getElementById("resultCompareCount");
      const entrance = document.getElementById("btnCompareResults");
      badge.hidden = !count;
      ctx.motion.rollText(badge, count);
      ctx.garage?.render();
      entrance.classList.toggle("has-selection", count > 0);
      entrance.setAttribute("aria-label", count ?  "车辆对比，清单有 " + count + " 辆" : "车辆对比");
      const selected = new Set(ctx.state.comparePoolIds);
      const changed = [...previousPoolIds].filter(id => !selected.has(id));
      for (const id of selected) if (!previousPoolIds.has(id)) changed.push(id);
      ctx.catalog.syncTableCompareIds(changed);
      previousPoolIds = selected;
      if (ctx.state.activeDrawerId) ctx.drawer.updateDrawerCompareBtn();
      if (ctx.overlays.getOpenLayer() === "compareModalBackdrop") renderComparison();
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
      const saved = ctx.state.comparePoolIds.includes(id);
      if (saved) {
        ctx.state.comparePoolIds = ctx.state.comparePoolIds.filter(vehicleId => vehicleId !== id);
        if (ctx.state.compareIds.includes(id)) {
          rememberComparison();
          ctx.state.compareIds = ctx.state.compareIds.filter(vehicleId => vehicleId !== id);
        }
      } else ctx.state.comparePoolIds.push(id);
      syncComparison();
      if (ctx.overlays.getOpenLayer()) return;
      const notice = document.getElementById("compareNotice");
      notice.hidden = false;
      document.getElementById("toast").classList.remove("show", "has-action");
      document.getElementById("compareNoticeText").textContent = saved ? "已移出对比清单" : "已加入对比清单 · 共 " + ctx.state.comparePoolIds.length + " 辆";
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
      setComparePickerOpen(true);
      ctx.overlays.openOverlay("compareModalBackdrop", trigger, "btnCloseCompareModal");
      if (fromDrawer) {
        detailSheet.inert = true;
        detailSheet.setAttribute("aria-hidden", "true");
      }
      restoreComparison();
      syncCompareViewport();
    }

    function bindCompareEvents() {
      ctx.reducedMotion.addEventListener("change", () => {
        if (!ctx.reducedMotion.matches) return;
        for (const flight of nameFlights.values()) flight.stop();
        restoreCandidateList?.();
        panelMotions.forEach(motion => motion.cancel());
      });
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
        toggleSelection(item.dataset.pick);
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

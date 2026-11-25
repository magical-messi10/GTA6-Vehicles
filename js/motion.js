(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const hover = matchMedia("(hover: hover) and (pointer: fine)");
  const active = new WeakMap();
  const dialogCloses = new WeakMap();
  const tokens = getComputedStyle(document.documentElement);
  const easing = tokens.getPropertyValue("--ease-out").trim();
  const panel = parseFloat(tokens.getPropertyValue("--dur-panel"));
  const ui = parseFloat(tokens.getPropertyValue("--dur-ui"));

  function rollText(element, text) {
    if (element.textContent === String(text)) return;
    element.textContent = text;
    active.get(element)?.cancel();
    if (!reduced.matches && !element.hidden) {
      active.set(element, element.animate([
        {opacity: .6, transform: "translateY(4px)"}, {opacity: 1, transform: "none"}
      ], {duration: ui, easing}));
    }
  }

  function syncMarker(container, activeElement) {
    const measure = () => {
      const selected = activeElement();
      if (!selected || !selected.offsetWidth) return;
      container.style.setProperty("--marker-x", selected.offsetLeft + "px");
      container.style.setProperty("--marker-width", selected.offsetWidth + "px");
    };
    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(measure);
      observer.observe(container);
      container.querySelectorAll("button").forEach(button => observer.observe(button));
    }
    document.fonts?.ready.then(measure);
    measure();
    return measure;
  }

  function transitionHeight(container, update, open = true) {
    const from = container.hidden ? 0 : container.getBoundingClientRect().height;
    active.get(container)?.cancel();
    active.delete(container);
    container.classList.remove("is-resizing");
    container.hidden = false;
    container.inert = !open;
    update();
    const to = open ? container.getBoundingClientRect().height : 0;
    if (reduced.matches || Math.abs(to - from) < 1 || !container.animate) {
      container.hidden = !open;
      return;
    }
    container.classList.add("is-resizing");
    const motion = container.animate([{height: from + "px"}, {height: to + "px"}],
      {duration: panel, easing});
    active.set(container, motion);
    motion.onfinish = () => {
      if (active.get(container) !== motion) return;
      container.hidden = !open;
      container.classList.remove("is-resizing");
      active.delete(container);
    };
  }

  function closeDialogAnimated(dialog, leavingClass = "is-leaving") {
    if (!dialog.open) return Promise.resolve();
    if (dialogCloses.has(dialog)) return dialogCloses.get(dialog);
    if (reduced.matches) {
      dialog.close();
      return Promise.resolve();
    }
    const style = getComputedStyle(dialog);
    dialog.style.setProperty("--personal-close-translate", style.translate);
    dialog.style.setProperty("--personal-close-opacity", style.opacity);
    dialog.classList.add(leavingClass);
    const closing = Promise.allSettled(dialog.getAnimations().map(animation => animation.finished)).then(() => {
      dialog.close();
      dialog.classList.remove(leavingClass);
      dialog.style.removeProperty("--personal-close-translate");
      dialog.style.removeProperty("--personal-close-opacity");
      dialogCloses.delete(dialog);
    });
    dialogCloses.set(dialog, closing);
    return closing;
  }

  function bindPointerGlow(element) {
    let frame = 0;
    element.addEventListener("pointermove", event => {
      if (!hover.matches || reduced.matches || event.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const bounds = element.getBoundingClientRect();
        element.style.setProperty("--px", (event.clientX - bounds.left) / bounds.width);
        element.style.setProperty("--py", (event.clientY - bounds.top) / bounds.height);
      });
    });
    element.addEventListener("pointerleave", () => {
      cancelAnimationFrame(frame);
      element.style.removeProperty("--px");
      element.style.removeProperty("--py");
    });
  }

  function readCompareBars(table) {
    const sizes = new Map();
    if (reduced.matches || table.hidden) return sizes;
    table.querySelectorAll("tr[data-field] .compare-meter > span").forEach(bar => {
      const trackWidth = bar.parentElement.getBoundingClientRect().width;
      if (trackWidth) sizes.set(bar.closest("tr").dataset.field + "|" + bar.closest("td").dataset.vehicleId,
        bar.getBoundingClientRect().width / trackWidth);
    });
    return sizes;
  }

  function animateComparison(table, previous) {
    if (reduced.matches || !table.getClientRects().length) return;
    const viewport = table.closest(".modal-body").getBoundingClientRect();
    for (const row of table.querySelectorAll("tr[data-field]")) {
      const bounds = row.getBoundingClientRect();
      if (bounds.top > viewport.bottom) break;
      if (bounds.bottom < viewport.top) continue;
      for (const bar of row.querySelectorAll(".compare-meter > span")) {
        const to = parseFloat(bar.style.width) / 100;
        const from = previous.get(row.dataset.field + "|" + bar.closest("td").dataset.vehicleId) ?? 0;
        if (to > 0 && to !== from) bar.animate([{transform: "scaleX(" + from / to + ")"}, {transform: "scaleX(1)"}],
          {duration: panel, easing});
      }
    }
  }

  function revealGroup(items, limit = 8) {
    if (reduced.matches) return;
    Array.from(items).slice(0, limit).forEach((item, index) => item.animate(
      [{opacity: .68, transform: "translateY(10px)"}, {opacity: 1, transform: "none"}],
      {duration: ui, delay: index * 14, fill: "backwards", easing}));
  }

  window.GTA_MOTION = {rollText, syncMarker, transitionHeight, closeDialogAnimated,
    bindPointerGlow, readCompareBars, animateComparison, revealGroup};
})();

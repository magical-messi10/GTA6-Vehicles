"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createVehicleGallery(photos, firstImage, { name, caption, tone, reducedMotion }) {
    const gallery = document.createElement("div");
    gallery.className = "vehicle-gallery";
    gallery.setAttribute("role", "group");
    gallery.setAttribute("aria-label", name + "相册");

    const viewport = document.createElement("figure");
    viewport.className = "vehicle-photo gallery-viewport";
    if (tone) viewport.style.setProperty("--photo-placeholder", tone);
    gallery.append(viewport);
    const track = document.createElement("div");
    track.className = "gallery-track";
    viewport.append(track);
    const phone = matchMedia("(max-width: 1099px)");

    const images = [];
    const dots = [];
    let active = 0;
    let pendingTarget = null;
    let settleTimer = 0;
    let drag = null;
    let suppressClick = false;
    let suppressTimer = 0;
    let railMotion = null;
    let railX = 0;
    const clampIndex = index => Math.max(0, Math.min(index, photos.length - 1));
    const transform = x => "translate3d(" + x + "px, 0, 0)";

    function paintRail(x) {
      railX = x;
      track.style.transform = transform(x);
    }

    function stopRail() {
      if (!railMotion) return;
      const matrix = getComputedStyle(track).transform;
      const x = matrix === "none" ? railX : new DOMMatrixReadOnly(matrix).m41;
      railMotion.cancel();
      railMotion = null;
      paintRail(x);
    }

    photos.forEach((photo, index) => {
      const slide = document.createElement("div");
      slide.className = "gallery-slide";
      if (index !== 0) slide.setAttribute("aria-hidden", "true");
      const image = index === 0 ? firstImage : new Image(photo.width, photo.height);
      const alt = [name, photo.angle].filter(Boolean).join(" · ");
      image.alt = alt;
      image.draggable = false;
      image.tabIndex = -1;
      image.setAttribute("role", "button");
      image.setAttribute("aria-label", "放大查看 " + alt);
      image.dataset.caption = [caption, photo.angle, "GTA Wiki"].filter(Boolean).join(" · ");
      image.dataset.original = photo.original;
      if (index > 0) {
        image.decoding = "async";
        image.fetchPriority = index === 1 && phone.matches ? "auto" : "low";
        image.src = photo.src;
      }
      const status = document.createElement("span");
      status.className = "drawer-photo-status";
      status.textContent = "车图载入中";
      slide.append(image, status);
      track.append(slide);
      images.push(image);
      image.decode().then(() => {
        slide.classList.add("is-ready");
        status.remove();
        if (index === active) image.tabIndex = 0;
      }, () => {
        status.textContent = "车图暂不可用";
        image.setAttribute("aria-hidden", "true");
      });
    });

    if (photos.length === 1) return gallery;

    const controls = document.createElement("div");
    controls.className = "gallery-dots";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "选择相册图片");
    gallery.append(controls);

    function clearDragging() {
      clearTimeout(settleTimer);
      settleTimer = 0;
      viewport.classList.remove("is-dragging", "is-animating");
    }

    function update(index) {
      if (index === active) return;
      const restoreFocus = images[active] === document.activeElement;
      images[active].tabIndex = -1;
      images[active].parentElement.setAttribute("aria-hidden", "true");
      dots[active].removeAttribute("aria-current");
      active = index;
      images[active].parentElement.removeAttribute("aria-hidden");
      dots[active].setAttribute("aria-current", "true");
      if (images[active].parentElement.classList.contains("is-ready")) images[active].tabIndex = 0;
      if (restoreFocus) (images[active].tabIndex === 0 ? images[active] : dots[active]).focus({ preventScroll: true });
    }

    function finishProgrammaticScroll(index) {
      if (pendingTarget !== index) return;
      pendingTarget = null;
      clearDragging();
      update(index);
    }

    function goTo(index, animate) {
      index = clampIndex(index);
      const targetLeft = index * viewport.clientWidth;
      if (phone.matches) {
        pendingTarget = null;
        stopRail();
        const from = railX;
        const to = -targetLeft;
        clearDragging();
        paintRail(to);
        update(index);
        if (!animate || reducedMotion.matches || Math.abs(from - to) < 1) return;
        viewport.classList.add("is-animating");
        const motion = track.animate([{ transform: transform(from) }, { transform: transform(to) }], {
          duration: Math.min(295, 155 + Math.abs(to - from) * .28),
          easing: "cubic-bezier(.16,.78,.24,1)"
        });
        railMotion = motion;
        motion.onfinish = () => {
          if (railMotion !== motion) return;
          railMotion = null;
          clearDragging();
        };
        return;
      }
      if (!animate || reducedMotion.matches || Math.abs(viewport.scrollLeft - targetLeft) < 1) {
        pendingTarget = null;
        clearDragging();
        viewport.scrollTo({ left: targetLeft, behavior: "instant" });
        update(index);
        return;
      }
      pendingTarget = index;
      clearTimeout(settleTimer);
      viewport.classList.remove("is-dragging");
      viewport.classList.add("is-animating");
      viewport.scrollTo({ left: targetLeft, behavior: "smooth" });
      viewport.addEventListener("scrollend", () => finishProgrammaticScroll(index), { once: true });
      settleTimer = setTimeout(() => {
        if (pendingTarget === index) {
          clearDragging();
          if (Math.abs(viewport.scrollLeft - index * viewport.clientWidth) > 2) {
            viewport.scrollTo({ left: index * viewport.clientWidth, behavior: "instant" });
          }
          finishProgrammaticScroll(index);
        }
      }, 500);
    }

    photos.forEach((photo, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", `第 ${index + 1} 张，共 ${photos.length} 张`);
      if (index === 0) dot.setAttribute("aria-current", "true");
      dot.addEventListener("click", event => goTo(index, event.detail > 0));
      controls.append(dot);
      dots.push(dot);
    });

    viewport.addEventListener("scroll", () => {
      const width = viewport.clientWidth;
      if (phone.matches || !width) return;
      const idx = Math.max(0, Math.min(photos.length - 1, Math.round(viewport.scrollLeft / width)));
      update(idx);
    }, { passive: true });

    if ("ResizeObserver" in window) {
      let lastWidth = viewport.clientWidth;
      let wasPhone = phone.matches;
      new ResizeObserver(() => {
        const width = viewport.clientWidth;
        if (!width || (width === lastWidth && wasPhone === phone.matches)) return;
        lastWidth = width;
        wasPhone = phone.matches;
        drag = null;
        const keep = pendingTarget ?? active;
        stopRail();
        if (wasPhone) viewport.scrollLeft = 0;
        else track.style.removeProperty("transform");
        goTo(keep, false);
      }).observe(viewport);
    }

    gallery.addEventListener("keydown", event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const step = event.key === "ArrowLeft" ? -1 : 1;
      event.preventDefault();
      event.stopPropagation();
      const base = pendingTarget ?? active;
      const index = Math.max(0, Math.min(base + step, photos.length - 1));
      goTo(index, false);
      if (controls.contains(event.target)) dots[index].focus({ preventScroll: true });
    });

    viewport.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      if (event.pointerType !== "touch") event.stopPropagation();
      clearTimeout(suppressTimer);
      suppressClick = false;
      const follow = phone.matches;
      const width = Math.max(1, viewport.clientWidth);
      const startIndex = pendingTarget ?? active;
      if (pendingTarget !== null) {
        pendingTarget = null;
        clearTimeout(settleTimer);
        viewport.scrollTo({ left: viewport.scrollLeft, behavior: "instant" });
      }
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, index: startIndex, start: event.timeStamp, moved: false,
        follow, width, lastX: event.clientX, lastT: event.timeStamp, velocity: 0 };
    });
    viewport.addEventListener("pointermove", event => {
      if (drag?.id !== event.pointerId) return;
      const delta = drag.x - event.clientX;
      if (!drag.moved) {
        const vertical = Math.abs(drag.y - event.clientY);
        if (Math.abs(delta) < 8 && vertical < 8) return;
        if (vertical > Math.abs(delta) * (drag.follow ? 1 : 1.4)) {
          drag = null;
          return;
        }
        if (drag.follow && vertical * 1.2 > Math.abs(delta)) return;
        if (drag.follow) {
          stopRail();
          viewport.classList.remove("is-animating");
          drag.index = clampIndex(Math.round(-railX / drag.width));
          drag.left = railX;
        } else drag.left = viewport.scrollLeft;
        drag.moved = true;
        viewport.setPointerCapture(event.pointerId);
        viewport.classList.add("is-dragging");
      }
      if (!drag.follow) {
        viewport.scrollLeft = drag.left + delta;
        return;
      }
      if (event.cancelable) event.preventDefault();
      const elapsed = event.timeStamp - drag.lastT;
      if (elapsed > 0) drag.velocity = (drag.lastX - event.clientX) / elapsed;
      drag.lastX = event.clientX;
      drag.lastT = event.timeStamp;
      const end = -(photos.length - 1) * drag.width;
      const x = drag.left - delta;
      const edge = Math.max(end, Math.min(0, x));
      paintRail(edge + Math.max(-24, Math.min(24, (x - edge) * .3)));
    });
    function finishDrag(event) {
      if (drag?.id !== event.pointerId) return;
      const { x, index, start, moved, follow, width: dragWidth, lastT, velocity } = drag;
      drag = null;
      if (viewport.hasPointerCapture?.(event.pointerId)) {
        try { viewport.releasePointerCapture(event.pointerId); } catch {}
      }
      if (!moved) return;
      suppressClick = true;
      clearTimeout(suppressTimer);
      suppressTimer = setTimeout(() => { suppressClick = false; }, follow ? 260 : 120);
      if (follow) {
        const delta = x - event.clientX;
        const flick = Math.abs(delta) >= 20 && event.timeStamp - lastT < 100 && Math.sign(velocity) === Math.sign(delta) && Math.abs(velocity) > .45;
        const advance = Math.abs(delta) > Math.min(70, dragWidth * .24) || flick;
        const target = event.type === "pointerup" && advance ? index + Math.sign(delta) : index;
        goTo(target, true);
        return;
      }
      const width = Math.max(1, viewport.clientWidth);
      const nearest = Math.round(viewport.scrollLeft / width);
      const delta = x - event.clientX;
      const distance = Math.abs(delta);
      const flick = distance >= 18 && distance / Math.max(1, event.timeStamp - start) > .42;
      const advance = distance > Math.min(52, width * .18) || flick;
      let target = index;
      if (event.type === "pointerup") {
        if (Math.abs(nearest - index) >= 1) target = nearest;
        else if (advance) target = index + Math.sign(delta);
      }
      goTo(target, true);
    }
    viewport.addEventListener("pointerup", finishDrag);
    viewport.addEventListener("pointercancel", finishDrag);
    viewport.addEventListener("lostpointercapture", event => {
      if (event.target === viewport) finishDrag(event);
    });
    viewport.addEventListener("click", event => {
      if (!suppressClick || event.detail === 0) return;
      suppressClick = false;
      clearTimeout(suppressTimer);
      event.stopPropagation();
    }, true);

    return gallery;
  }

  GTA_APP.modules.createVehicleGallery = createVehicleGallery;
})();

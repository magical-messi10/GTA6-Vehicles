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
    let wheel = null;
    let wheelTimer = 0;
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

    const loadSlideCallbacks = [];

    function ensureSlideLoaded(i) {
      const fn = loadSlideCallbacks[i];
      if (!fn) return;
      loadSlideCallbacks[i] = null;
      fn();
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
      image.dataset.caption = [caption, photo.angle, photo.credit || "GTA Wiki"].filter(Boolean).join(" · ");
      if (photo.original) image.dataset.original = photo.original; else delete image.dataset.original;
      if (index > 0) {
        image.decoding = "async";
        image.fetchPriority = index === 1 && phone.matches ? "auto" : "low";
      }
      const alreadyReady = index === 0 && image.complete && image.naturalWidth > 0;
      if (alreadyReady) {
        slide.classList.add("is-ready");
        if (index === active) image.tabIndex = 0;
        slide.append(image);
      } else {
        const status = document.createElement("span");
        status.className = "drawer-photo-status";
        status.textContent = "车图载入中";
        slide.append(image, status);
        const startDecode = () => {
          if (index > 0 && !image.getAttribute("src")) image.src = photo.src;
          GTA_APP.utils.decodeImage(image).then(() => {
            slide.classList.add("is-ready");
            status.remove();
            if (index === active) image.tabIndex = 0;
          }, () => {
            status.textContent = "车图暂不可用";
            image.setAttribute("aria-hidden", "true");
          });
        };
        if (index <= 1) {
          startDecode();
        } else {
          loadSlideCallbacks[index] = startDecode;
        }
      }
      track.append(slide);
      images.push(image);
    });

    if (photos.length > 2) {
      let next = 2;
      const schedule = fn => typeof requestIdleCallback === "function"
        ? requestIdleCallback(fn, { timeout: 900 }) : setTimeout(fn, 100);
      const warmNext = () => {
        if (!gallery.isConnected) return;
        while (next < photos.length && !loadSlideCallbacks[next]) next++;
        if (next >= photos.length) return;
        ensureSlideLoaded(next++);
        if (next < photos.length) setTimeout(() => schedule(warmNext), 150);
      };
      setTimeout(() => schedule(warmNext), 140);
    }

    if (photos.length === 1) return gallery;

    const controls = document.createElement("div");
    controls.className = "gallery-dots";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "选择相册图片");
    gallery.append(controls);

    function clearDragging() {
      viewport.classList.remove("is-dragging", "is-animating");
    }

    function update(index) {
      if (index === active) return;
      ensureSlideLoaded(index);
      ensureSlideLoaded(index + 1);
      ensureSlideLoaded(index - 1);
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

    function clearWheel() {
      clearTimeout(wheelTimer);
      wheel = null;
    }

    function paintDrag(x, width) {
      const edge = Math.max(-(photos.length - 1) * width, Math.min(0, x));
      paintRail(edge + Math.max(-24, Math.min(24, (x - edge) * .3)));
    }

    function releaseVelocity(gesture, event) {
      // Average the last part of the drag, including a brief pause at release.
      const samples = gesture.samples;
      const last = samples[samples.length - 1];
      if (event.timeStamp - last.t > 60) return 0;
      const first = samples.find(sample => sample.t >= event.timeStamp - 100);
      const span = first ? event.timeStamp - first.t : 0;
      return span >= 22 ? (event.clientX - first.x) / span : 0;
    }

    function settleRail(from, to, velocity, changingSlide) {
      const distance = to - from;
      // Critically damped: preserve usable release momentum, never overshoot.
      const omega = changingSlide ? .0132 : .024;
      const duration = Math.round(6 / omega);
      const speed = Math.max(0, Math.min(omega, velocity / distance));
      const progress = t => 1 - (1 + (omega - speed) * t) * Math.exp(-omega * t);
      const end = progress(duration);
      const segments = Math.ceil(duration / 12);
      const frames = Array.from({ length: segments + 1 }, (_, step) => {
        const fraction = step / segments;
        return { transform: transform(from + distance * progress(duration * fraction) / end) };
      });
      return track.animate(frames, { duration, easing: "linear" });
    }

    function goTo(index, animate, velocity = 0) {
      index = clampIndex(index);
      clearWheel();
      stopRail();
      const from = railX;
      const to = -index * viewport.clientWidth;
      clearDragging();
      paintRail(to);
      const changingSlide = index !== active;
      update(index);
      if (!animate || reducedMotion.matches || Math.abs(from - to) < 1) return;
      viewport.classList.add("is-animating");
      const motion = settleRail(from, to, velocity, changingSlide);
      railMotion = motion;
      motion.onfinish = () => {
        if (railMotion !== motion) return;
        railMotion = null;
        clearDragging();
      };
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

    // Horizontal trackpad/wheel input stays on the same rail; vertical scrolling
    // is still owned by the surrounding drawer.
    viewport.addEventListener("wheel", event => {
      const horizontal = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
      const vertical = event.shiftKey ? 0 : event.deltaY;
      if (event.ctrlKey || drag || !horizontal || Math.abs(horizontal) <= Math.abs(vertical) || !event.cancelable) return;
      event.preventDefault();
      if (!wheel) {
        stopRail();
        clearDragging();
        const width = Math.max(1, viewport.clientWidth);
        wheel = { width, x: railX, index: clampIndex(Math.round(-railX / width)), delta: 0 };
        viewport.classList.add("is-dragging");
      }
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? wheel.width : 1;
      wheel.delta = Math.max(-wheel.width, Math.min(wheel.width, wheel.delta + horizontal * units));
      paintDrag(wheel.x - wheel.delta, wheel.width);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        if (!wheel) return;
        const { index, delta, width } = wheel;
        const step = Math.abs(delta) > Math.min(70, width * .24) ? Math.sign(delta) : 0;
        goTo(index + step, true);
      }, 105);
    }, { passive: false });

    if ("ResizeObserver" in window) {
      let lastWidth = viewport.clientWidth;
      new ResizeObserver(() => {
        const width = viewport.clientWidth;
        if (!width || width === lastWidth) return;
        lastWidth = width;
        const pointerId = drag?.id;
        drag = null;
        if (pointerId != null && viewport.hasPointerCapture?.(pointerId)) viewport.releasePointerCapture(pointerId);
        goTo(active, false);
      }).observe(viewport);
    }

    gallery.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      const step = event.key === "ArrowLeft" ? -1 : 1;
      event.preventDefault();
      event.stopPropagation();
      const index = clampIndex(active + step);
      goTo(index, false);
      if (controls.contains(event.target)) dots[index].focus({ preventScroll: true });
    });

    viewport.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      if (event.pointerType !== "touch") event.stopPropagation();
      clearTimeout(suppressTimer);
      suppressClick = false;
      if (wheel) goTo(wheel.index, false);
      const width = Math.max(1, viewport.clientWidth);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, index: active, moved: false,
        width, samples: [{ x: event.clientX, t: event.timeStamp }] };
    });
    viewport.addEventListener("pointermove", event => {
      if (drag?.id !== event.pointerId) return;
      const delta = drag.x - event.clientX;
      if (!drag.moved) {
        const vertical = Math.abs(drag.y - event.clientY);
        if (Math.abs(delta) < 8 && vertical < 8) return;
        if (vertical > Math.abs(delta)) {
          drag = null;
          return;
        }
        if (vertical * 1.2 > Math.abs(delta)) return;
        stopRail();
        viewport.classList.remove("is-animating");
        drag.index = clampIndex(Math.round(-railX / drag.width));
        drag.left = railX;
        drag.moved = true;
        viewport.setPointerCapture(event.pointerId);
        viewport.classList.add("is-dragging");
      }
      if (event.cancelable) event.preventDefault();
      const samples = drag.samples;
      samples.push({ x: event.clientX, t: event.timeStamp });
      while (samples.length > 1 && samples[0].t < event.timeStamp - 100) samples.shift();
      paintDrag(drag.left - delta, drag.width);
    });
    function finishDrag(event) {
      if (drag?.id !== event.pointerId) return;
      const gesture = drag;
      const { x, index, moved, width } = gesture;
      drag = null;
      if (viewport.hasPointerCapture?.(event.pointerId)) {
        try { viewport.releasePointerCapture(event.pointerId); } catch {}
      }
      if (!moved) return;
      suppressClick = true;
      clearTimeout(suppressTimer);
      suppressTimer = setTimeout(() => { suppressClick = false; }, 260);
      const delta = x - event.clientX;
      const released = event.type === "pointerup";
      const velocity = released ? releaseVelocity(gesture, event) : 0;
      const flick = Math.abs(delta) >= 40 && Math.sign(-velocity) === Math.sign(delta) && Math.abs(velocity) > .42;
      const advance = Math.abs(delta) > Math.min(70, width * .24) || flick;
      const target = released && advance ? index + Math.sign(delta) : index;
      goTo(target, true, velocity);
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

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
    const travelThreshold = width => Math.min(106, Math.max(56, width * .255));
    const clampIndex = index => Math.max(0, Math.min(index, photos.length - 1));
    const transform = x => "translate3d(" + x + "px, 0, 0)";

    // Derive the depth of each photo from the carriage position. The same
    // function runs for direct manipulation, release, and mid-flight catches.
    const depthAt = (i,x,width) => {
      const offset = Math.max(-1,Math.min(1,i+x/width));
      const scale = 1 + Math.abs(offset)*.128;
      return "translate3d("+(-offset*5.8)+"%,0,0) scale("+scale+")";
    };
    function paintRail(x,width) {
      railX = x;
      track.style.transform = transform(x);
      images.forEach((image,i)=>{
        image.style.transform = reducedMotion.matches || !width ? "" : depthAt(i,x,width);
      });
    }

    function stopRail() {
      if (!railMotion) return;
      const { motion, sample, depth, width } = railMotion;
      const x = sample(Number(motion.currentTime) || 0);
      motion.cancel();
      depth.forEach(a=>a.cancel());
      railMotion = null;
      paintRail(x,width);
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
            // Decode before replacing the well; reveal only the active/visible
            // frame, not images warming in neighboring slots.
            if (!reducedMotion.matches && gallery.isConnected &&
                (index === active || viewport.classList.contains("is-dragging"))) {
              status.style.pointerEvents = "none";
              status.setAttribute("aria-hidden", "true");
              const unveil = status.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: 130, easing: "ease-out", fill: "forwards"
              });
              unveil.onfinish = () => status.remove();
            } else status.remove();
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
      paintRail(edge + Math.max(-24, Math.min(24, (x - edge) * .3)),width);
    }

    function releaseVelocity(gesture, event) {
      // Average the last part of the drag, including a brief pause at release.
      const samples = gesture.samples;
      const last = samples[samples.length - 1];
      if (event.timeStamp - last.t > 60) return 0;
      const first = samples.find(sample => sample.t >= event.timeStamp - 100);
      const span = first ? event.timeStamp - first.t : 0;
      // Very fast polled input can deliver several deliberate moves within
      // 22 ms. Floor the velocity denominator rather than discard the flick;
      // the independent travel gate still rejects tiny pointer noise.
      return span > 0 ? (event.clientX - first.x) / Math.max(22, span) : 0;
    }

    function settleRail(from, to, velocity, changingSlide, width) {
      const distance = to - from;
      // A finite monotone curve: carry release speed toward the target,
      // then finish at rest without the last few pixels crawling.
      const travel = Math.abs(distance) / width;
      const duration = Math.round(changingSlide
        ? 238 + 116 * Math.min(1, travel)
        : Math.min(220, 138 + 210 * travel));
      const initialSlope = Math.max(0, Math.min(2.8, velocity * duration / distance));
      const segments = Math.ceil(duration / 12);
      const positions = Array.from({ length: segments + 1 }, (_, step) => {
        const t = step / segments;
        const left = 1 - t;
        const progress = t * t * (3 - 2 * t) + initialSlope * t * left * left;
        return from + distance * progress;
      });
      const motion = track.animate(positions.map(x => ({ transform: transform(x) })), { duration });
      const sample = time => {
        const phase = Math.max(0, Math.min(segments, time * segments / duration));
        const i = Math.floor(phase);
        return i === segments ? to : positions[i] + (positions[i + 1] - positions[i]) * (phase - i);
      };
      const depth = [];
      images.forEach((image,i)=>{
        const left = Math.min(from,to)+i*width;
        const right = Math.max(from,to)+i*width;
        if (left>=width || right<=-width) return;
        depth.push(image.animate(positions.map(x=>({transform:depthAt(i,x,width)})),{duration}));
      });
      return { motion, sample, depth, width };
    }

    function goTo(index, animate, velocity = 0) {
      index = clampIndex(index);
      clearWheel();
      stopRail();
      const from = railX;
      const width = Math.max(1, viewport.clientWidth);
      const to = -index * width;
      clearDragging();
      paintRail(to,width);
      const changingSlide = index !== active;
      update(index);
      if (!animate || reducedMotion.matches || Math.abs(from - to) < 1) return;
      viewport.classList.add("is-animating");
      const landing = settleRail(from, to, velocity, changingSlide, width);
      railMotion = landing;
      landing.motion.onfinish = () => {
        if (railMotion !== landing) return;
        railMotion = null;
        clearDragging();
      };
    }

    photos.forEach((photo, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", `第 ${index + 1} 张，共 ${photos.length} 张`);
      if (index === 0) dot.setAttribute("aria-current", "true");
      dot.addEventListener("click", () => goTo(index, true));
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
        const step = Math.abs(delta) > travelThreshold(width) ? Math.sign(delta) : 0;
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

    gallery.addEventListener("vi-settle-gallery", () => {
      if (!drag) goTo(active, false);
    });
    gallery.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      const step = event.key === "ArrowLeft" ? -1 : 1;
      event.preventDefault();
      event.stopPropagation();
      const index = clampIndex(active + step);
      goTo(index, true);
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
        const catching = Boolean(railMotion);
        stopRail();
        viewport.classList.remove("is-animating");
        drag.index = clampIndex(Math.round(-railX / drag.width));
        // When catching a rail already in flight, hold the captured pose on
        // the first claimed event; later events follow the pointer 1:1.
        drag.left = railX + (catching ? delta : 0);
        drag.moved = true;
        viewport.setPointerCapture(event.pointerId);
        viewport.classList.add("is-dragging");
      }
      if (event.cancelable) event.preventDefault();
      const samples = drag.samples;
      samples.push({ x: event.clientX, t: event.timeStamp });
      while (samples.length > 2 && samples[1].t < event.timeStamp - 100) samples.shift();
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
      const flick = Math.abs(delta) >= 34 && Math.sign(-velocity) === Math.sign(delta) && Math.abs(velocity) > .58;
      const advance = Math.abs(delta) >= travelThreshold(width) || flick;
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

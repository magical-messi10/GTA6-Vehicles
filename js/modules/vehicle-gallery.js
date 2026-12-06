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

    const images = [];
    const dots = [];
    let active = 0;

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
        image.fetchPriority = "low";
        image.src = photo.src;
      }
      const status = document.createElement("span");
      status.className = "drawer-photo-status";
      status.textContent = "车图载入中";
      slide.append(image, status);
      viewport.append(slide);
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

    function goTo(index, animate) {
      index = Math.max(0, Math.min(index, photos.length - 1));
      viewport.scrollTo({
        left: index * viewport.clientWidth,
        behavior: animate && !reducedMotion.matches ? "smooth" : "instant"
      });
      if (!animate || reducedMotion.matches) update(index);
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
      if (width) update(Math.max(0, Math.min(photos.length - 1, Math.round(viewport.scrollLeft / width))));
    }, { passive: true });

    gallery.addEventListener("keydown", event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const step = event.key === "ArrowLeft" ? -1 : 1;
      event.preventDefault();
      event.stopPropagation();
      const index = Math.max(0, Math.min(active + step, photos.length - 1));
      goTo(index, false);
      if (controls.contains(event.target)) dots[index].focus({ preventScroll: true });
    });

    let drag;
    let suppressClick = false;
    viewport.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      if (event.pointerType !== "touch") event.stopPropagation();
      suppressClick = false;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, index: active, start: event.timeStamp, moved: false };
    });
    viewport.addEventListener("pointermove", event => {
      if (drag?.id !== event.pointerId) return;
      const delta = drag.x - event.clientX;
      if (!drag.moved) {
        const vertical = Math.abs(drag.y - event.clientY);
        if (vertical > 8 && Math.abs(delta) <= vertical * 1.25) {
          drag = null;
          return;
        }
        if (Math.abs(delta) < 8) return;
        drag.left = viewport.scrollLeft;
        drag.moved = true;
        viewport.setPointerCapture(event.pointerId);
        viewport.classList.add("is-dragging");
      }
      viewport.scrollLeft = drag.left + delta;
    });
    function finishDrag(event) {
      if (drag?.id !== event.pointerId) return;
      const { x, index, start, moved } = drag;
      drag = null;
      if (!moved) return;
      suppressClick = true;
      const delta = x - event.clientX;
      const distance = Math.abs(delta);
      const flick = distance >= 18 && distance / Math.max(1, event.timeStamp - start) > .45;
      const advance = distance > Math.min(52, viewport.clientWidth * .18) || flick;
      const target = event.type === "pointerup" && advance ? index + Math.sign(delta) : index;
      viewport.classList.remove("is-dragging");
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
      event.stopPropagation();
    }, true);

    return gallery;
  }

  GTA_APP.modules.createVehicleGallery = createVehicleGallery;
})();

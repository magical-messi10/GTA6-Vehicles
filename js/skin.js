function setVehicleSkin(value) {
  const skin = value === "ios" ? "ios" : "sunset";
  document.documentElement.dataset.skin = skin;
  document.documentElement.dataset.theme = skin === "ios" ? "light" : "dark";
  document.querySelector('meta[name="theme-color"]').content = skin === "ios" ? "#ffffff" : "#efe6f6";
  document.getElementById("sunsetStyle").media = skin === "sunset" ? "all" : "not all";
}
let savedSkin;
try { savedSkin = localStorage.getItem("vehicle-ui-skin"); } catch {}
setVehicleSkin(savedSkin);
document.addEventListener("DOMContentLoaded", () => {
  const menu = document.getElementById("pauseMenu");
  document.getElementById("pauseTrigger").onclick = () => menu.showModal();
  menu.addEventListener("keypress", event => event.stopPropagation());
  menu.addEventListener("keydown", event => event.stopPropagation());
  menu.onclick = event => {
    const item = event.target.closest("[data-dest]");
    if (!item && event.target !== menu) return;
    menu.close();
    const target = item && document.getElementById(item.dataset.dest);
    if (!target) return;
    if (target.id === "btnOpenCompare") { target.click(); return; }
    if (target.id === "brandBrowser") { document.getElementById("brandHome").click(); return; }
    if (target.id === "filterShell") target.open = true;
    target.scrollIntoView({block:"start"});
    (target.querySelector("summary,button") || target).focus({preventScroll:true});
  };
  const picker = document.getElementById("skinPicker");
  picker.querySelector('input[value="'+document.documentElement.dataset.skin+'"]').checked = true;
  picker.addEventListener("change", e => {
    setVehicleSkin(e.target.value);
    try { localStorage.setItem("vehicle-ui-skin", e.target.value); } catch {}
    picker.open = false;
    picker.querySelector("summary").focus({preventScroll:true});
  });
  document.addEventListener("click", e => { if (!picker.contains(e.target)) picker.open = false; });
  picker.addEventListener("keydown", e => {
    if (e.key === "Escape") { picker.open = false; picker.querySelector("summary").focus(); e.stopPropagation(); }
  });
});

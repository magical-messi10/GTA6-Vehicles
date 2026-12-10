"use strict";

(() => {
  const ns = "http://www.w3.org/2000/svg";
  const panel = document.getElementById("titleTuning");
  const opener = document.getElementById("btnTitleTuning");
  const menu = document.getElementById("personalDrawer");
  const preview = document.getElementById("titleTunePreview");
  const controls = document.getElementById("titleTuneFields");
  const mode = document.getElementById("titleTuneMode");
  const status = document.getElementById("titleTuneStatus");
  const copyBox = document.getElementById("titleTuneExport");
  const key = "vice-index.title-tuning.v1";
  const sources = { cover: document.querySelector("#heroTitlePiece .hero-lockup"), lookup: document.querySelector("#vaIntro .lookup-lockup") };
  if (!panel || !opener || !sources.cover || !sources.lookup) return;
  const names = Object.keys(sources);
  const activeView = () => document.body.classList.contains("is-portal-view") ? "cover" : "lookup";
  const hex = (color, fallback) => {
    if (/^#[0-9a-f]{6}$/i.test(color)) return color;
    const channel = color.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    return channel ? "#" + channel.slice(1, 4).map(n => Number(n).toString(16).padStart(2, "0")).join("") : fallback;
  };
  const groups = [
    ["左侧 VI", [
      ["vWidth", "V 字宽", 75, 125, 1, 100, "%"],
      ["iWidth", "I 字宽", 65, 135, 1, 100, "%"],
      ["viWeight", "VI 字重补偿", -0.6, 1.2, .1, 0, " SVG"],
      ["iX", "V 和 I 的横向间距", -4, 9, .25, 0, " SVG"],
      ["iSplit", "I 上下分色位置", 15, 38, .25, 31, " SVG"],
      ["iGap", "I 两段之间的空隙", 0, 8, .25, 0, " SVG"]
    ]],
    ["右侧英文 · 上行 CE", [
      ["ceSize", "CE 字号", 23, 48, .5, 35, ""],
      ["ceFit", "CE 对齐 NDEX 两端", "toggle", null, null, false],
      ["ceWeight", "上行字重", 600, 800, 100, 800, ""],
      ["ceWidth", "上行字宽", 70, 130, 1, 100, "%"],
      ["ceTracking", "上行字距", -2, 6, .1, 0, " SVG"],
      ["ceX", "上行与 VI 的横向间距", -10, 12, .25, 0, " SVG"]
    ]],
    ["右侧英文 · 下行 NDEX", [
      ["indexSize", "NDEX 字号", 13, 30, .5, 20, ""],
      ["indexWeight", "下行字重", 600, 800, 100, 800, ""],
      ["indexWidth", "下行字宽", 70, 130, 1, 100, "%"],
      ["indexTracking", "下行字距", -2, 6, .1, 0, " SVG"],
      ["indexX", "下行与 VI 的横向间距", -10, 12, .25, 0, " SVG"],
      ["lineGap", "两行上下间距", -5, 9, .25, 0, " SVG"]
    ]],
    ["两种主色", [
      ["topColor", "上色 · V、I 上段、CE", "color"],
      ["bottomColor", "下色 · I 下段、NDEX", "color"]
    ]]
  ];
  const fields = new Map(groups.flatMap(([, entries]) => entries.map(f => [f[0], f])));
  const base = {};
  const state = { cover: {}, lookup: {} };
  const ui = new Map();
  const node = (tag, attrs) => {
    const e = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attrs)) e.setAttribute(name, String(value));
    return e;
  };
  for (const name of names) {
    const svg = sources[name];
    const upper = svg.querySelector('use[href="#vice-lockup-mark"]');
    const lower = svg.querySelector('use[href="#vice-lockup-foot"]');
    const [ce, index] = svg.querySelectorAll("text");
    base[name] = {
      upper, lower, ce, index,
      ceStyle: ce.getAttribute("style"), indexStyle: index.getAttribute("style"),
      ceTransform: ce.getAttribute("transform"), indexTransform: index.getAttribute("transform"),
      ceSize: ce.getAttribute("font-size"), indexSize: index.getAttribute("font-size"),
      ceText: ce.textContent,
      ceMarkup: ce.innerHTML, indexMarkup: index.innerHTML,
      indexY: index.getAttribute("y"), indexX: index.getAttribute("x"),
      topColor: hex(getComputedStyle(upper).fill, name === "cover" ? "#d9cbe6" : "#282638"),
      bottomColor: hex(getComputedStyle(lower).fill, name === "cover" ? "#fff1dc" : "#706b7c")
    };
  }
  const letteredDefaults = { iSplit:31, ceSize:37.5, indexSize:18.5 };
  const valueFor = (name, id) => state[name][id] ?? (fields.get(id)[2] === "color" ? base[name][id] : letteredDefaults[id] ?? fields.get(id)[5]);
  const restore = (e, attr, value) => value === null ? e.removeAttribute(attr) : e.setAttribute(attr, value);
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    for (const name of names) for (const [id, [, , min, max]] of fields) {
      const v = saved[name]?.[id];
      if (min === "color" ? /^#[0-9a-f]{6}$/i.test(v || "") : min === "toggle" ? v === true : Number.isFinite(v) && v >= min && v <= max) state[name][id] = v;
    }
  } catch {}
  const save = () => { try { localStorage.setItem(key, JSON.stringify(state)); } catch {} };
  const pendingFonts = new Set();
  let fontMeter;
  function fitUpper(name, svg, ce, index, indexStart, indexScale, gap) {
    const probe = node("svg", {class:svg.getAttribute("class"),"aria-hidden":"true",width:1,height:1});
    probe.style.cssText="position:fixed;left:-200vw;top:0;width:1px;height:1px;opacity:0;pointer-events:none;";
    const upper = ce.cloneNode(false), lower = index.cloneNode(true);
    upper.removeAttribute("transform");lower.removeAttribute("transform");
    upper.style.letterSpacing = "0px";
    upper.textContent="CE";
    probe.append(upper,lower);document.body.append(probe);

    // SVG positioning supplies the real character origins (including tracking);
    // canvas supplies the visible outline rather than a character's advance box.
    const spec = text => {
      const style = getComputedStyle(text);
      return style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
    };
    let c, e, left, right, specs;
    try {
      fontMeter ||= document.createElement("canvas").getContext("2d");
      if (!fontMeter) return;
      const uFont=spec(upper), lFont=spec(lower);
      specs=[[uFont,"CE"],[lFont,lower.textContent]];
      fontMeter.font=uFont;
      const ink = ch => {
        const m=fontMeter.measureText(ch);
        return {left:-m.actualBoundingBoxLeft,right:m.actualBoundingBoxRight};
      };
      c=ink("C");e=ink("E");
      fontMeter.font=lFont;
      const first=lower.getStartPositionOfChar(0).x;
      const last=lower.getStartPositionOfChar(lower.textContent.lastIndexOf("X")).x;
      left=indexStart+indexScale*(first+ink("N").left);
      right=indexStart+indexScale*(last+ink("X").right);
    } finally {probe.remove();}
    const room=right-left, sum=c.right-c.left+e.right-e.left;
    if (!(room>0 && sum>0)) return;
    gap=Math.min(gap,room*.32);
    const scale=(room-gap)/sum;
    const cSpan=node("tspan",{x:-c.left}),eSpan=node("tspan",{x:c.right-c.left+gap/scale-e.left});
    cSpan.textContent="C";eSpan.textContent="E";
    ce.style.letterSpacing="0px";
    ce.replaceChildren(cSpan,eSpan);
    ce.setAttribute("transform","translate("+left+") scale("+scale+" 1)");
    if (document.fonts) {
      for(const [font,sample] of specs){
        if(pendingFonts.has(font)||document.fonts.check(font,sample))continue;
        pendingFonts.add(font);
        document.fonts.load(font,sample).then(()=>{
          if(state[name].ceFit){apply(name);if(panel.open&&mode.value===name)showPreview();}
        }).catch(()=>{}).finally(()=>pendingFonts.delete(font));
      }
    }
  }

  // Preserve the intentional per-letter positions when the cover controls are used.
  function tuneCover(ce, ndex, v, offset) {
    const alpha=v("indexSize")/18.5, beta=v("ceSize")/37.6;
    const lo=[47.997,59.439,69.823,80.119], hi=[-.588,16.695], left=48.05;
    const space=(el,xs,d)=>Array.from(el.children).forEach((p,i)=>p.setAttribute("x",xs[i]+i*Math.max(-1,d)));
    const lowerTrack=v("indexTracking"), upperTrack=v("ceTracking");
    space(ndex,lo,lowerTrack); space(ce,hi,upperTrack);
    ndex.style.stroke=v("bottomColor"); ndex.style.strokeWidth=1.05+(v("indexWeight")-800)/850+"px";
    ce.style.fill=v("topColor"); ndex.style.fontWeight=v("indexWeight"); ce.style.fontWeight=v("ceWeight");
    const xLo=left+offset+v("indexX"), xHi=left+offset+v("ceX"), fit=v("ceFit");
    const a=alpha*v("indexWidth")/100;
    const b=fit?a*(41.26594+3*Math.max(-1,lowerTrack))/(41.26594/1.26747+Math.max(-1,upperTrack)):1.26747*beta*v("ceWidth")/100;
    ndex.setAttribute("transform","translate("+xLo+" "+(44.63+v("lineGap"))+") scale("+a+" "+alpha+") translate(-48.05 -44.63)");
    ce.setAttribute("transform","translate("+(fit?xLo:xHi)+" 28.72) scale("+b+" "+beta+") translate(0 -28.72)");
  }
  function apply(name) {
    const svg = sources[name];
    const {upper, lower, ce, index, ceStyle, indexStyle, ceTransform, indexTransform, indexY, indexX} = base[name];
    svg.querySelectorAll("[data-tuned-part]").forEach(part => part.remove());
    upper.removeAttribute("display");
    lower.removeAttribute("display");
    restore(ce, "style", ceStyle);
    restore(index, "style", indexStyle);
    restore(ce, "transform", ceTransform);
    restore(ce, "font-size", base[name].ceSize);
    restore(index, "font-size", base[name].indexSize);
    ce.innerHTML=base[name].ceMarkup; index.innerHTML=base[name].indexMarkup;
    restore(index, "transform", indexTransform);
    restore(index, "y", indexY);
    restore(index, "x", indexX);
    svg.toggleAttribute("data-title-tuned", Object.keys(state[name]).length > 0);
    if (!svg.hasAttribute("data-title-tuned")) return;
    const v = id => valueFor(name,id);
    const outline = svg.matches(".hero-lockup--outline, .lookup-lockup--lettered");
    const paint = (color, weight) => ({fill:color, stroke:weight > 0 ? color : "none", "stroke-width":Math.max(0,weight), "stroke-linejoin":"round"});
    const vWidth = v("vWidth")/100, iWidth = v("iWidth")/100;
    const iX = 45 + (vWidth - 1) * 42 + v("iX");
    const weight = v("viWeight"), inset = Math.max(0,-weight/2);
    const split = v("iSplit"), gap = v("iGap")/2;
    const iSpan = outline ? 6.05556 : 16;
    const createI = (top,bottom,color) => node("rect", {x:iX+inset,y:top+inset,width:iSpan*iWidth-2*inset,height:Math.max(0,bottom-top-2*inset),...paint(color,weight)});
    const vShape = node("path", {d:"M3 3 H19.7 L24.4 13.4 L29.2 3 H45 V4.7 L24.4 45 Z",
      transform:"translate(3 3) scale("+vWidth*(1-inset/24)+" "+(1-inset/24)+") translate(-3 -3)",...paint(v("topColor"),weight)});
    const part = () => node("g", {"data-tuned-part":"",transform:"translate(.3) scale(.9 1)"});
    const top = part(), bottom = part();
    top.append(vShape,createI(3,split-gap,v("topColor")));
    if (outline) {
      const x = iX + inset - Math.max(0, weight)/2, right = iX + iSpan*iWidth - inset + Math.max(0, weight)/2;
      const y = split+gap+inset-(gap ? 0 : Math.max(0,weight)/2), end = 45-inset, edge = 1.23, side = edge/.9;
      const d = gap
        ? "M "+x+" "+y+" H "+right+" V "+end+" H "+x+" Z M "+(x+side)+" "+(y+edge)+" H "+(right-side)+" V "+(end-edge)+" H "+(x+side)+" Z"
        : "M "+x+" "+y+" H "+(x+side)+" V "+(end-edge)+" H "+(right-side)+" V "+y+" H "+right+" V "+end+" H "+x+" Z";
      bottom.append(node("path",{d,fill:v("bottomColor"),"fill-rule":"evenodd"}));
    } else bottom.append(createI(split+gap,45,v("bottomColor")));
    upper.setAttribute("display","none");lower.setAttribute("display","none");
    upper.after(top);lower.after(bottom);
    const adjustX = (iX + iSpan*iWidth - (45+iSpan))*.9;
    if (outline) {
      tuneCover(ce, index, v, adjustX);
      return;
    }
    const weightText = (text, wt, tracking, fill) => {
      text.style.fontWeight = String(wt);
      text.style.letterSpacing = tracking + "px";
      text.style.fill = fill;
    };
    weightText(ce,v("ceWeight"),v("ceTracking"),v("topColor"));
    weightText(index,v("indexWeight"),v("indexTracking"),v("bottomColor"));
    ce.setAttribute("font-size",v("ceSize"));
    index.setAttribute("font-size",v("indexSize"));
    const ceStart=55.69+adjustX+v("ceX"), indexStart=Number(indexX)+adjustX+v("indexX");
    const indexScale=v("indexWidth")/100;
    ce.setAttribute("transform","translate("+ceStart+") scale("+(1.06*v("ceWidth")/100)+" 1)");
    index.setAttribute("x","0");
    index.setAttribute("transform","translate("+indexStart+") scale("+indexScale+" 1)");
    index.setAttribute("y", String(Number(indexY)+v("lineGap")));
    if (v("ceFit")) fitUpper(name,svg,ce,index,indexStart,indexScale,Math.max(1.1,1.8+v("ceTracking")));
  }

  for (const [section, entries] of groups) {
    const box = document.createElement("details");
    const title = document.createElement("summary");title.textContent = section;box.append(title);
    box.open = section === "左侧 VI";
    const list = document.createElement("div");list.className="title-tune-grid";
    for (const [id,label,min,max,step,,unit] of entries) {
      const row = document.createElement("label"), name = document.createElement("span"), output = document.createElement("output"), input = document.createElement("input");
      name.textContent = label;input.id = "title-tune-"+id;input.dataset.titleTune=id;output.htmlFor=input.id;
      input.type=min==="color"?"color":min==="toggle"?"checkbox":"range";
      if (input.type==="checkbox") row.className="title-tune-toggle";
      if (input.type==="range") {input.min=min;input.max=max;input.step=step;}
      row.append(name,output,input);list.append(row);ui.set(id,{input,output,unit});
    }
    box.append(list);controls.append(box);
  }
  function showPreview() {
    const name = mode.value;
    const svg = sources[name].cloneNode(true);
    svg.setAttribute("viewBox", name === "cover" ? "-6 -5 139 63" : "-6 -5 144 63");
    preview.dataset.surface=name;
    preview.replaceChildren(svg);
  }
  function syncInputs() {
    for (const [id,{input,output,unit}] of ui) {
      const value = valueFor(mode.value,id);
      if (input.type==="checkbox") {input.checked=value;output.value="";}
      else {input.value=value;output.value=value+(unit||"");}
      if (input.type==="range") input.setAttribute("aria-valuetext",output.value);
    }
    for(const id of ["ceWidth","ceX"]){
      const manual=ui.get(id).input;
      manual.disabled=valueFor(mode.value,"ceFit");
      manual.title=manual.disabled?"关闭 CE 对齐后可手动调整":"";
    }
    showPreview();
  }
  controls.addEventListener("input", event => {
    const id = event.target.dataset.titleTune;
    if (!ui.has(id)) return;
    const name = mode.value;
    const v = event.target.type === "color" ? event.target.value : event.target.type === "checkbox" ? event.target.checked : event.target.valueAsNumber;
    if (typeof v === "number" && !Number.isFinite(v)) return;
    const def = fields.get(id)[2] === "color" ? base[name][id] : fields.get(id)[5];
    if (v === def) delete state[name][id]; else state[name][id]=v;
    const {output,unit}=ui.get(id);output.value=event.target.type==="checkbox"?"":v+(unit||"");
    if(event.target.type==="range")event.target.setAttribute("aria-valuetext",output.value);
    apply(name);if(event.target.type==="checkbox")syncInputs();else showPreview();save();
  });
  mode.addEventListener("change",()=>{copyBox.hidden=true;status.textContent="";syncInputs();});
  panel.querySelector("[data-title-reset]").addEventListener("click",()=>{
    state[mode.value]={};apply(mode.value);syncInputs();save();copyBox.hidden=true;status.textContent="已恢复当前标题的默认样式";
  });
  panel.querySelector("[data-title-copy]").addEventListener("click",async()=>{
    const name=mode.value, data=JSON.stringify({surface:name,...Object.fromEntries([...fields.keys()].map(id=>[id,valueFor(name,id)]))},null,2);
    try { await navigator.clipboard.writeText(data);status.textContent="已复制当前标题参数"; }
    catch { copyBox.value=data;copyBox.hidden=false;copyBox.focus();copyBox.select();status.textContent="已选中参数，可手动复制"; }
  });
  function open() {
    if(menu.open) menu.close();
    mode.value=activeView();copyBox.hidden=true;status.textContent="";syncInputs();
    if (!panel.open) panel.showModal();
  }
  panel.addEventListener("keydown",event=>{
    event.stopPropagation();
    if(event.key==="Escape"){event.preventDefault();panel.close();}
  });
  panel.addEventListener("close",()=>{
    if (activeView()==="lookup") document.getElementById("siteMenuTrigger")?.focus({preventScroll:true});
  });
  panel.querySelector("[data-title-close]").addEventListener("click",()=>panel.close());
  opener.addEventListener("click",open);
  for (const name of names) apply(name);
})();

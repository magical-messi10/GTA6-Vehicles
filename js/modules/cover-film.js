"use strict";

(function () {
  const app = window.GTA_APP;
  const ease = "cubic-bezier(.17,.78,.18,1)";
  const focus = "cubic-bezier(.45,0,.19,1)";
  const coast = "cubic-bezier(.23,.52,.23,1)";
  const mix = (a,b,t) => a + (b-a)*t;
  const clamp = x => Math.max(0,Math.min(1,x));
  const smooth = x => x*x*(3-2*x);
  const interval = (t,a,b) => smooth(clamp((t-a)/(b-a)));
  // Solve x(u) for a cubic-bezier(x1,0,x2,1). Apply y(u) to
  // both the live photograph and its projection inside the moving letters.
  function phase(t,start,end,x1,x2) {
    const x = clamp((t-start)/(end-start));
    if (x===0 || x===1) return x;
    let lo=0, hi=1;
    for(let i=0;i<16;i++) {
      const u=(lo+hi)/2, v=1-u;
      if (3*u*v*(v*x1+u*x2)+u*u*u<x) lo=u;
      else hi=u;
    }
    return smooth((lo+hi)/2);
  }
  const frame = r => ({x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height});
  const interpolate = (a,b,t) => ({
    x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),w:mix(a.w,b.w,t),h:mix(a.h,b.h,t)
  });
  const rectTransform = (r,w,h) =>
    "translate3d(" + (r.x-r.w/2) + "px," + (r.y-r.h/2) + "px,0) scale("+r.w/w+","+r.h/h+")";

  function plane(parent, className, style={}) {
    const el = document.createElement("div");
    el.className = className;
    Object.assign(el.style,{position:"absolute",inset:0,pointerEvents:"none"},style);
    parent.append(el);
    return el;
  }

  // Use the live lockup paths and type, including any local title tuning. The
  // picture is registered to the same camera both outside and inside the type.
  function letterpress(layer, photo) {
    const svg = layer.firstElementChild;
    const mark = svg.querySelector("[data-lettered-upper]");
    if (!mark || !photo) return null;
    const ns = "http://www.w3.org/2000/svg";
    const append = (parent,name,attrs) => {
      const el = document.createElementNS(ns,name);
      for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
      parent.append(el);
      return el;
    };
    const wrapper = append(svg,"g",{"data-film-plate":""});
    const defs = append(wrapper,"defs",{});
    const mask = append(defs,"mask",{id:"vi-film-window",maskUnits:"userSpaceOnUse",x:-3,y:0,width:100,height:48});
    const shapes = mark.cloneNode(true);
    shapes.style.cssText = "color:white;fill:white;stroke:none";
    for (const node of shapes.querySelectorAll("[data-tuned-part] > *,text")) {
      node.style.fill = "white";
      if (node.hasAttribute("stroke")) node.style.stroke = "white";
    }
    mask.append(shapes);
    if (!svg.hasAttribute("data-title-tuned")) {
      append(mask,"rect",{x:40,y:31,width:7,height:15,fill:"black"});
    }
    const film = append(wrapper,"g",{mask:"url(#vi-film-window)"});
    const shot = append(film,"image",{href:photo.currentSrc || photo.src,x:0,y:0,width:100,height:56.25,
      preserveAspectRatio:"none"});
    shot.style.transformOrigin = "0 0";
    shot.style.transformBox = "fill-box";
    const light = append(defs,"linearGradient",{id:"vi-film-reflection"});
    for (const [offset,color,alpha] of [[0,"#defbff",0],[.43,"#b7e4ff",.25],[.5,"#fffdfa",.84],[.6,"#ffceab",.33],[1,"#ffc5be",0]]) {
      append(light,"stop",{offset,"stop-color":color,"stop-opacity":alpha});
    }
    const highlight = append(film,"rect",{x:0,y:0,width:29,height:48,fill:"url(#vi-film-reflection)"});
    return {wrapper,shot,highlight};
  }

  function createCoverFilm({stage,matte,old,target,home}) {
    const width = innerWidth, height = innerHeight;
    const mobile = width <= 760;
    const animations = [];
    const play = (el,frames,start,ms,easing=ease) => {
      if (!el) return;
      const a = el.animate(frames,{duration:ms,delay:start,easing,fill:"both"});
      animations.push(a);
      return a;
    };
    const fade = (el,from,to,start,ms,easing=focus) => play(el,[{opacity:from},{opacity:to}],start,ms,easing);
    const title = home ? target : old;
    const ink = home ? old : target;
    const a = frame(title.rect), b = frame(ink.rect);
    const max = Math.max(a.w, Math.min(width * (mobile ? .91 : .57), height * 1.09, 1020));
    const poster = {x:width*.5,y:height*(mobile ? .459 : .48),w:max,h:max*.48};
    const time = home ? 880 : 1450;
    const path = t => {
      // Wind up, push through the photographs, then resolve the centre of the
      // wordmark and its scale on slightly different arcs into the real header.
      const back = interval(t,0,118);
      const approach = phase(t,126,666,.59,.19);
      const drift = phase(t,330,1028,.26,.24);
      const land = phase(t,955,1450,.54,.135);
      const rising = phase(t,955,1450,.45,.105);
      const pull = interpolate(a,poster,approach);
      const zoom = 1 - .033*back - .049*approach + .082*drift;
      const pose = interpolate({...pull,w:pull.w*zoom,h:pull.h*zoom},b,land);
      pose.y = mix(pull.y,b.y,rising);
      return pose;
    };
    const samples = Math.ceil(time/8);
    const frames = Array.from({length:samples+1},(_,i) => {
      const p = i/samples;
      return path(home ? (1-p)*1450 : p*1450);
    });
    const travel = item => {
      const layer = item.layer;
      // Rasterise at poster size so the small desktop destination stays sharp
      // even at the instant of maximum magnification.
      layer.style.width = max+"px";
      layer.style.height = max*.48+"px";
      return play(layer,frames.map(r=>({transform:rectTransform(r,max,max*.48)})),0,time,"linear");
    };
    stage.classList.add("vi-film");
    stage.append(ink.layer,title.layer);
    const clock = travel(ink);
    travel(title);
    target.svg.classList.add("morph-hidden-target");
    const photo = old.art?.querySelector(".tile-cheetah img") ||
      document.querySelector("#heroCollage .tile-cheetah img");
    const type = letterpress(ink.layer,photo?.complete && photo.naturalWidth ? photo : null);
    const daylight = plane(matte,"vi-film-day");
    const halo = plane(daylight,"vi-film-halo");
    const cast = plane(daylight,"vi-film-cast");
    if (!home) {
      if (old.art) matte.prepend(old.art);
      for (const el of old.chrome || []) {
        matte.insertBefore(el,daylight);
        const cue = el.classList.contains("vi-film-key");
        play(el,[
          {opacity:1,transform:"translateY(0) scale(1)"},
          {opacity:0,transform:cue ? "translateY(-12px) scale(.88)" : "translateY(-18px) scale(1)"}
        ],cue?88:12,cue?158:222,coast);
        if (cue) play(el.querySelector("kbd"),[
          {scale:1},{scale:.76,offset:.33},{scale:1.13,offset:.72},{scale:1}
        ],0,200,"ease-in-out");
      }
      // Move the five cameras by different amounts, keeping their original
      // framings and borders through the first beat.
      const panes = [...old.art?.querySelectorAll(".geo-shard") || []];
      const pushes = [null,[-6,4,1.19],[8,-5,1.28],[2,-8,1.36],[-4,-6,1.24]];
      for (const [i,pane] of panes.entries()) {
        if (!i) continue;
        const [x,y,s] = pushes[i];
        play(pane.querySelector("img"),[
          {scale:1,translate:"0% 0%"},
          {scale:s,translate:x+"% "+y+"%"}
        ],i*10,510,focus);
      }
      if (type) {
        // Pan and zoom the complete wall around the actual headlight. No
        // replacement photograph crosses the tile boundaries in this shot.
        const startW = Math.max(width*1.56,height*16/9*1.38);
        const origin = old.camera || {x:width/2,y:height/2,w:startW,h:startW*9/16};
        const lens = t => {
          const w = startW*(1+.094*interval(t,227,733));
          const x = mix(.534,.602,interval(t,231,694));
          const end = {x:width*.5+(.5-x)*w,y:height*.48,w,h:w*9/16};
          const shot = interpolate(origin,end,phase(t,109,510,.60,.205));
          const zoom = 1-.021*interval(t,0,99)*(1-interval(t,99,217));
          return {...shot,w:shot.w*zoom,h:shot.h*zoom};
        };
        if (old.art && old.camera) {
          const ox = origin.x - parseFloat(old.art.style.left);
          const oy = origin.y - parseFloat(old.art.style.top);
          old.art.style.transformOrigin = ox+"px "+oy+"px";
          play(old.art,Array.from({length:87},(_,i)=>{
            const r = lens(i*8.5);
            return {transform:"translate3d("+(r.x-origin.x)+"px,"+(r.y-origin.y)+"px,0) scale("+r.w/origin.w+")"};
          }),0,731,"linear");
          const source = plane(old.art,"vi-film-lamp",{
            inset:"auto",left:ox-origin.w/2+"px",top:oy-origin.h/2+"px",
            width:origin.w+"px",height:origin.h+"px",zIndex:8
          });
          play(source,[{opacity:0,scale:.45},{opacity:1,scale:1,offset:.61},{opacity:0,scale:2}],
            75,443,"ease-in-out");
        }
        const close = Array.from({length:91},(_,i)=>{
          const t = 403 + i*7.5;
          const box = path(t);
          const shot = lens(t);
          const pan = phase(t,488,957,.31,.115);
          const ratio = 100/box.w;
          const x = mix(47+(shot.x-shot.w*.5-box.x)*ratio,-46,pan);
          const y = mix(24+(shot.y-shot.h*.5-box.y)*ratio,-21,pan);
          const s = mix(shot.w/box.w,1.21,pan);
          return {transform:"translate("+x+"px,"+y+"px) scale("+s+")"};
        });
        play(type.shot,close,403,675,"linear");
        fade(type.wrapper,1,0,881,157,"cubic-bezier(.46,.05,.18,1)");
        play(type.highlight,[{transform:"translateX(-38px)"},{transform:"translateX(98px)"}],669,300,"cubic-bezier(.46,.02,.2,1)");
      }
      fade(title.layer,1,0,423,134);
      fade(ink.layer,0,1,389,132);
      fade(daylight,0,1,368,229);
      play(halo,[{scale:.48,opacity:0},{scale:1.12,opacity:1,offset:.36},{scale:1.56,opacity:0}],321,655,"ease-out");
      play(cast,[{opacity:.9,transform:"translateX(-9%)"},{opacity:0,transform:"translateX(10%)"}],599,572,"ease-out");
      fade(matte,1,0,1085,228);
    } else {
      // A shorter reverse exposure reveals the live cover underneath.
      fade(matte,1,0,490,328);
      fade(ink.layer,1,0,476,145);
      fade(title.layer,0,1,499,160);
      if (type) {
        fade(type.wrapper,0,1,174,206);
        play(type.shot,[{transform:"translate(-46px,-21px) scale(1.21)"},{transform:"translate(-62px,-29px) scale(1.95)"}],192,448,coast);
        fade(type.highlight,0,0,0,880);
      }
      play(cast,[{opacity:0},{opacity:1}],0,512);
      fade(halo,0,1,250,330);
      for (const el of document.querySelectorAll("#heroEntryTrigger,#homeNav")) {
        play(el,[{opacity:0,translate:"0 -9px"},{opacity:1,translate:"0 0"}],538,342);
      }
    }
    return {animations,clock};
  }
  app.modules.createCoverFilm = createCoverFilm;
})();

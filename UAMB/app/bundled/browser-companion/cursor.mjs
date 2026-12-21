// Pointer-transparent, compositor-friendly overlay. No input, network or polling.
export function renderCursor(p) {
 if(!document.documentElement||window!==window.top)return 0;
 const id='advertpreneur-agent-cursor-v1';
 let host=document.getElementById(id);
 if(p.remove){host?.remove();return 0;}
 if(!host){
  host=document.createElement('div');host.id=id;host.setAttribute('aria-hidden','true');
  host.style.cssText='all:initial!important;position:fixed!important;left:0!important;top:0!important;width:0!important;height:0!important;z-index:2147483647!important;pointer-events:none!important;overflow:visible!important';
  const root=host.attachShadow({mode:'open'});
  const cursor=document.createElement('div');
  cursor.style.cssText='position:absolute;left:0;top:0;width:32px;height:32px;pointer-events:none;opacity:1;';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 32 32');svg.setAttribute('width','32');svg.setAttribute('height','32');
  const shape=document.createElementNS(svg.namespaceURI,'path');
  shape.setAttribute('d','M4 3 L4 25 L10 19 L16 29 L20 26 L14 16 L25 16 Z');shape.setAttribute('fill','#6758ee');shape.setAttribute('stroke','white');shape.setAttribute('stroke-width','1.6');svg.append(shape);cursor.append(svg);
  const label=document.createElement('span');label.style.cssText='position:absolute;left:23px;top:24px;padding:3px 6px;border-radius:5px;background:#6758ee;color:white;font:600 10px/1.4 system-ui,sans-serif;white-space:nowrap;pointer-events:none;';
  cursor.append(label);root.append(cursor);document.documentElement.append(host);
 }
 const c=host.shadowRoot?.firstElementChild;if(!c)return 0;
 const shape=c.querySelector('path'),label=c.querySelector('span');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(p.mode||!host.dataset.mode){
  p.mode=p.mode||'active';host.dataset.mode=p.mode;
  const paused=p.mode!=='active',color=paused?'#a16207':'#6758ee';
  shape?.setAttribute('fill',color);label.textContent=paused?(p.mode==='human'?'Your control':'AI paused'):'AI';
  label.style.background=color;
  if(paused){const current=getComputedStyle(c).transform;c.getAnimations().forEach(a=>a.cancel());if(current!=='none')c.style.transform=current;return 0;}
 }
 if(p.ripple)return 0; // No decorative click effect.
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return 0;
 const x=Math.max(4,Math.min(innerWidth-4,p.x))-4;
 const y=Math.max(3,Math.min(innerHeight-4,p.y))-3;
 const next='translate3d('+x+'px,'+y+'px,0)';
 // This is a presentation-only trajectory. The browser click still uses
 // its original, exact coordinates; no intermediate input events are sent.
 const prev=getComputedStyle(c).transform;
 let sx=Math.max(0,x-32),sy=Math.max(0,y-18);
 if(prev!=='none')try{const m=new DOMMatrixReadOnly(prev);sx=m.m41;sy=m.m42;}catch{}
 const dx=x-sx,dy=y-sy,distance=Math.hypot(dx,dy);
 const duration=reduced||p.instant||host.dataset.mode!=='active'||document.hidden||distance<2?0:Math.round(Math.min(680,Math.max(170,150+distance*.5)));
 c.getAnimations().forEach(a=>a.cancel());c.style.transform=next;c.style.opacity='1';
 if(duration){
  // A shallow quadratic arc, bent toward the viewport interior. Bound the
  // control point so the arrow remains on-screen. Short moves need no arc.
  const nx=-dy/distance,ny=dx/distance;
  const mx=(sx+x)/2,my=(sy+y)/2;
  const side=(innerWidth/2-mx)*nx+(innerHeight/2-my)*ny>=0?1:-1;
  const bend=distance<20?0:Math.min(42,distance*.055);
  const cx=Math.max(0,Math.min(innerWidth-8,mx+nx*side*2*bend));
  const cy=Math.max(0,Math.min(innerHeight-7,my+ny*side*2*bend));
  const frames=Array.from({length:25},(_,i)=>{
   const t=i/24,u=1-t;
   const px=u*u*sx+2*u*t*cx+t*t*x;
   const py=u*u*sy+2*u*t*cy+t*t*y;
   return {offset:t,transform:'translate3d('+px+'px,'+py+'px,0)'};
  });
  const animation=c.animate(frames,{duration,easing:'ease-in-out'});
  // Await the actual browser animation, not a guessed wall-clock delay.
  // Cancellation during manual takeover releases the wait without snapping.
  if(p.awaitArrival)return animation.finished.then(()=>duration,()=>0);
 }
 return duration;
}

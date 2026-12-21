import assert from 'node:assert/strict';
import {puppeteer} from '../node_modules/chrome-devtools-mcp/build/src/third_party/index.js';
import {renderCursor} from '../bundled/browser-companion/cursor.mjs';
let browser;
try{
 browser=await puppeteer.launch({headless:true,executablePath:(process.env.CHROME_PATH||process.env.HOME+'/.local/bin/google-chrome'),args:['--no-first-run','--disable-background-networking']});
 const page=(await browser.pages())[0];
 await page.setViewport({width:1280,height:800});
 await page.goto('data:text/html,<title>Cursor workload</title><button>Fixture</button>');
 const result=await page.evaluate(async source=>{
  const render=(0,eval)('('+source+')');
  let maxAnimations=0;
  const started=performance.now();
  for(let i=0;i<180;i++){
   render({x:50+(i*37)%1100,y:30+(i*19)%710});
   if(i%4===0)render({ripple:true});
   const c=document.getElementById('advertpreneur-agent-cursor-v1').shadowRoot.firstElementChild;
   maxAnimations=Math.max(maxAnimations,c.getAnimations({subtree:true}).length);
   await new Promise(requestAnimationFrame);
  }
  const host=document.getElementById('advertpreneur-agent-cursor-v1');
  return {count:document.querySelectorAll('#advertpreneur-agent-cursor-v1').length,maxAnimations,pointer:getComputedStyle(host).pointerEvents,elapsed:performance.now()-started,transform:host.shadowRoot.firstElementChild.style.transform};
 },renderCursor.toString());
 assert.equal(result.count,1);assert.equal(result.pointer,'none');assert.ok(result.maxAnimations<=18,result);
 assert.ok(result.transform.includes('translate3d'));
 console.log('PASS sustained cursor workload: 180 movements, one overlay, bounded animations',JSON.stringify(result));
 // A long move must accelerate and decelerate without overshoot or flashing.
 const glide=await page.evaluate(async source=>{
  const render=(0,eval)('('+source+')');
  render({x:100,y:200,instant:true});
  const host=document.getElementById('advertpreneur-agent-cursor-v1'),c=host.shadowRoot.firstElementChild;
  const duration=render({x:1000,y:200});
  const samples=[],start=performance.now();
  while(performance.now()-start<duration+80){
   await new Promise(requestAnimationFrame);
   const m=new DOMMatrixReadOnly(getComputedStyle(c).transform);samples.push([m.m41,m.m42]);
  }
  render({ripple:true});
  return {duration,samples,decorations:c.children.length,animations:c.getAnimations({subtree:true}).length};
 },renderCursor.toString());
 assert.ok(glide.duration>=580&&glide.duration<=680,glide.duration);
 assert.ok(glide.samples.length>=15,glide.samples.length);
 assert.ok(glide.samples.every(([x,y],i)=>x>=95.9&&x<=996.1&&(!i||x>=glide.samples[i-1][0]-.1)&&y>=0&&y<=793),'glide must not overshoot or reverse');
 const bow=Math.max(...glide.samples.map(([,y])=>Math.abs(y-197)));
 assert.ok(bow>20&&bow<=42.1,bow);
 assert.ok(Math.abs(glide.samples.at(-1)[0]-996)<.1&&Math.abs(glide.samples.at(-1)[1]-197)<.1);
 assert.equal(glide.decorations,2,'only arrow and label, no click ring');
 assert.equal(glide.animations,0,'no click animation');
 console.log('PASS smooth long travel: '+glide.duration+'ms, '+glide.samples.length+' sampled frames, '+bow.toFixed(1)+'px arc, no overshoot or click ripple');
 const arrival=await page.evaluate(async source=>{
  const render=(0,eval)('('+source+')');
  render({x:100,y:200,instant:true});
  const started=performance.now();
  const duration=await render({x:1000,y:200,awaitArrival:true});
  const c=document.getElementById('advertpreneur-agent-cursor-v1').shadowRoot.firstElementChild;
  const m=new DOMMatrixReadOnly(getComputedStyle(c).transform);
  return {duration,elapsed:performance.now()-started,x:m.m41,y:m.m42};
 },renderCursor.toString());
 assert.ok(arrival.elapsed>=arrival.duration-20,arrival);
 assert.ok(Math.abs(arrival.x-996)<.1&&Math.abs(arrival.y-197)<.1,arrival);
 console.log('PASS animation completion signal resolves at the destination');
 await new Promise(r=>setTimeout(r,2200));
 assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('advertpreneur-agent-cursor-v1').shadowRoot.firstElementChild).opacity),'1');
 console.log('PASS cursor remains visible after idle');
 const freeze=await page.evaluate(async source=>{
  const render=(0,eval)('('+source+')');
  render({x:100,y:200,instant:true});
  render({x:1000,y:200});
  await new Promise(r=>setTimeout(r,130));
  const c=document.getElementById('advertpreneur-agent-cursor-v1').shadowRoot.firstElementChild;
  const before=new DOMMatrixReadOnly(getComputedStyle(c).transform).m41;
  render({mode:'human',x:1000,y:200,instant:true});
  const after=new DOMMatrixReadOnly(getComputedStyle(c).transform).m41;
  await new Promise(r=>setTimeout(r,750));
  const end=new DOMMatrixReadOnly(getComputedStyle(c).transform).m41;
  render({mode:'active',x:1000,y:200,instant:true});
  return {before,after,end};
 },renderCursor.toString());
 assert.ok(freeze.before>96&&freeze.before<996,freeze);
 assert.ok(Math.abs(freeze.before-freeze.after)<1&&Math.abs(freeze.after-freeze.end)<.1,freeze);
 console.log('PASS takeover freezes the cursor mid-glide without snapping');
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 const reduced=await page.evaluate(renderCursor,{x:100,y:100});assert.equal(reduced,0);
 await page.evaluate(renderCursor,{mode:'human',x:100,y:100,instant:true});
 assert.deepEqual(await page.evaluate(()=>{const host=document.getElementById('advertpreneur-agent-cursor-v1');return [getComputedStyle(host.shadowRoot.firstElementChild).opacity,host.dataset.mode,host.shadowRoot.querySelector('span').textContent,getComputedStyle(host).pointerEvents]}),['1','human','Your control','none']);
 await page.evaluate(renderCursor,{mode:'active',x:100,y:100,instant:true});
 assert.equal(await page.evaluate(()=>document.getElementById('advertpreneur-agent-cursor-v1').dataset.mode),'active');
 await page.evaluate(renderCursor,{remove:true});
 assert.equal(await page.evaluate(()=>!!document.getElementById('advertpreneur-agent-cursor-v1')),false);
 console.log('PASS reduced-motion, stationary manual handoff, release and removal');
}finally{await browser?.close();}

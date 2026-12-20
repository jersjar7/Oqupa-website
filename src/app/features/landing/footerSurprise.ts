/* eslint-disable */
// @ts-nocheck — the prototype's physics, kept as approved and covered by __tests__/footerSurprise.test.ts
// LAND-W (A55) — the footer surprise: a tiny Oqupa town hidden below the footer. Native
// scroll momentum launches miniatures of houses; only transforms are animated, nothing
// intercepts the scroll. Ported from the approved prototype (footer-surprise.js); the
// browser objects are passed in so the physics can be tested without a browser.
/* eslint-disable */
export interface SurpriseEnv {
  document: any
  window: any
  matchMedia: (q: string) => any
  Image: any
  performance: { now(): number }
  requestAnimationFrame: (f: (t: number) => void) => number
  cancelAnimationFrame: (id: number) => void
  random: () => number
}

export const MODEL_ASSETS: ReadonlyArray<readonly [string, string]> = [
   ['casa','costa'],['moderna','urbana'],['departamentos','urbana'],['casita','costa'],
   ['pin-naranja','pin'],['pin-verde','pin'],
   ['piura-casona','costa'],['mancora-bungalow','costa'],['costa-villa','costa'],
   ['lima-balcon','urbana'],['barranco-casona','urbana'],['miraflores-torre','urbana'],
   ['cusco-casa','andes'],['andes-adobe','andes'],['arequipa-sillar','andes'],
   ['amazonas-palafito','selva'],['selva-albergue','selva'],['bosque-cabana','bosque'],
   ['titicaca-totora','andes'],
]

/** Starts the surprise on `footer`; returns a function that stops it and removes its layer. */
export function createFooterSurprise(footer: any, base: string, env: SurpriseEnv): () => void {
  const { document, window, matchMedia, Image, performance, requestAnimationFrame, cancelAnimationFrame } = env
  const assets = MODEL_ASSETS
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const layer = document.createElement('div')
  layer.className = 'footer-surprise'; layer.setAttribute('aria-hidden', 'true')
  footer.appendChild(layer)
  const pool: any[] = assets.map(([name]) => {
    const image = new Image()
    image.className = 'footer-miniature'; image.alt = ''; image.draggable = false
    image.decoding = 'async'; image.src = base + name + '.webp'
    layer.appendChild(image); return image
  })
  const root = document.scrollingElement || document.documentElement
  const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))
  const random = env.random
  const range = (a: number, b: number) => a + random() * (b - a)
  const cleanups: [any, string, any][] = []
  const on = (n: string, f: any, o?: any) => { window.addEventListener(n, f, o); cleanups.push([window, n, f]) }
  const onDoc = (n: string, f: any) => { document.addEventListener(n, f); cleanups.push([document, n, f]) }

 const bottomDistance=()=>Math.max(0,root.scrollHeight-document.documentElement.clientHeight-Math.max(0,window.scrollY));
 const EDGE=10, REARM=100, GRAVITY=1150;
 let lastY=Math.max(0,window.scrollY),lastAt=performance.now(),recentSpeed=0,armed=bottomDistance()>REARM,scrollFrame=0;
 let lastBurst=-Infinity,animationFrame=0,particles=[],previousBurst=[];
 let lastTouchY=null,lastTouchAt=0;

 // Continuous response to speed (CSS pixels per millisecond); the curve
 // deliberately makes slow approaches noticeably smaller than fast ones.
 function energyFor(speed){return clamp((speed-.12)/2.85,0,1)}
 function stop(){
   cancelAnimationFrame(animationFrame);animationFrame=0;
   layer.classList.remove('is-playing');
   pool.forEach(img=>{img.classList.remove('is-airborne');img.style.removeProperty('transform')});
   particles=[];
 }
 function burst(speed,now=performance.now()){
   if(motion.matches||document.hidden||animationFrame||now-lastBurst<850)return false;
   const width=footer.clientWidth;
   if(!width)return false;
   const mobile=width<=620;
   const energy=energyFor(speed);
   const count=mobile?Math.round(4+energy*2):Math.round(6+energy*4);
   // Scatter the launch points in columns without stacking the sprites.
   const order=pool.map((_,i)=>i);
   for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
   // Draw without replacement and alternate families whenever possible.
   // Also avoid the previous burst's miniature in the same launch slot.
   const chosen=[];
   for(let i=0;i<count&&order.length;i++){
     const last=chosen.at(-1),lastFamily=last===undefined?null:assets[last][1];
     let j=order.findIndex(idx=>assets[idx][1]!==lastFamily&&idx!==previousBurst[i]);
     if(j<0)j=order.findIndex(idx=>assets[idx][1]!==lastFamily);
     if(j<0)j=0;
     chosen.push(order.splice(j,1)[0]);
   }
   previousBurst=chosen.slice();
   lastBurst=now;
   layer.classList.add('is-playing');
   const heightLimit=Math.max(48,layer.clientHeight-12);
   const travelLimit=Math.min(mobile?410:535,heightLimit);
   particles=chosen.map((idx,i)=>{
     const image=pool[idx];
     const size=(mobile?range(50,75):range(69,111))*(assets[idx][0].includes('torre')?1.12:1);
     const minimum=Math.min(travelLimit,size*.78+22);
     const travel=Math.min(heightLimit,(minimum+(travelLimit-minimum)*energy)*range(.86,1.05));
     const velocity=Math.sqrt(2*GRAVITY*travel);
     const slot=(i+.5)/count*width;
     const x=clamp(slot-size/2+range(-size*.2,size*.2),-size*.17,width-size*.83);
     image.style.setProperty('--size',size.toFixed(1)+'px');
     return {image,size,x,velocity,delay:range(0,.13),spin:range(-68,68)*(0.5+energy*.5),tilt:range(-14,14),drift:range(-26,26)*(0.6+energy*.4),bounce:.48,started:now,done:false};
   });
   animationFrame=requestAnimationFrame(animate);
   return true;
 }
 function animate(now){
   let remaining=0;
   for(const p of particles){
     if(p.done)continue;
     const t=(now-p.started)/1000-p.delay;
     const flight=2*p.velocity/GRAVITY;
     const rebound=p.velocity*p.bounce;
     const second=2*rebound/GRAVITY;
     if(t<0){remaining++;continue}
     if(t>flight+second){
       p.image.classList.remove('is-airborne');p.done=true;continue;
     }
     let h;
     if(t<=flight)h=p.velocity*t-.5*GRAVITY*t*t;
     else {const u=t-flight;h=rebound*u-.5*GRAVITY*u*u}
     const progress=t/(flight+second);
     const x=p.x+p.drift*progress;
     const rotate=p.tilt+p.spin*Math.sin(Math.min(1,t/flight)*Math.PI)+p.spin*.2*progress;
     p.image.classList.add('is-airborne');
     // At rest the entire image is below the edge of the clipped layer.
     p.image.style.transform='translate3d('+x.toFixed(1)+'px,'+(p.size+8-Math.max(0,h)).toFixed(1)+'px,0) rotate('+rotate.toFixed(2)+'deg)';
     remaining++;
   }
   if(remaining)animationFrame=requestAnimationFrame(animate);
   else stop();
 }
 function sample(){
   scrollFrame=0;
   const now=performance.now(),y=Math.max(0,window.scrollY);
   const dt=Math.max(16,now-lastAt),dy=y-lastY;
   const instant=dy>0?dy/Math.min(dt,120):0;
   recentSpeed=Math.max(instant,recentSpeed*Math.exp(-dt/180));
   lastY=y;lastAt=now;
   const distance=bottomDistance();
   if(distance>REARM)armed=true;
   if(armed&&distance<=EDGE&&dy>0){
     armed=false;burst(recentSpeed,now);
   }
 }
 on('scroll',()=>{
   if(!motion.matches&&!scrollFrame)scrollFrame=requestAnimationFrame(sample);
 },{passive:true});
 // A further down-scroll at the bottom can replay the surprise. Wheel deltas
 // and upward finger gestures are read passively, never prevented.
 on('wheel',event=>{
   if(motion.matches||event.deltaY<=0||event.ctrlKey||bottomDistance()>EDGE)return;
   const pixels=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?window.innerHeight:1);
   if(burst(Math.max(pixels/66,recentSpeed*Math.exp(-(performance.now()-lastAt)/180))))armed=false;
 },{passive:true});
 on('touchstart',event=>{
   if(event.touches.length!==1){lastTouchY=null;return}
   lastTouchY=event.touches[0].clientY;lastTouchAt=performance.now();
 },{passive:true});
 on('touchmove',event=>{
   if(event.touches.length!==1||lastTouchY===null)return;
   const now=performance.now(),y=event.touches[0].clientY;
   const dy=lastTouchY-y,dt=Math.max(12,now-lastTouchAt);
   if(!motion.matches&&dy>2&&bottomDistance()<=EDGE&&burst(Math.max(dy/dt,recentSpeed*Math.exp(-(now-lastAt)/180)),now))armed=false;
   lastTouchY=y;lastTouchAt=now;
 },{passive:true});
 const clearTouch=()=>{lastTouchY=null};
 on('touchcancel',clearTouch,{passive:true});
 on('touchend',clearTouch,{passive:true});
 motion.addEventListener?.('change',()=>{if(motion.matches)stop();lastY=Math.max(0,window.scrollY);lastAt=performance.now();recentSpeed=0;armed=bottomDistance()>REARM});
 onDoc('visibilitychange',()=>{if(document.hidden)stop();lastY=Math.max(0,window.scrollY);lastAt=performance.now();recentSpeed=0;});

  return () => {
    stop()
    cancelAnimationFrame(scrollFrame)
    for (const [t, n, f] of cleanups) t.removeEventListener?.(n, f)
    layer.remove?.()
  }
}

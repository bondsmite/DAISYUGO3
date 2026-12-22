/* Black Panther: presentation only. The game engine owns the 2-second lock. */
(()=>{
 'use strict';
 let scene=null,seen=null;
 const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
 const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
 const AUDIO_MS=1568;
 function stop(resume=true){
   if(!scene)return;
   const local=scene;scene=null;
   cancelAnimationFrame(local.frame);local.layer.remove();
   if(local.audio){local.audio.pause();try{local.audio.currentTime=0;}catch{}}
   local.resume?.(resume);
 }
 window.stopPantherVisual=stop;
 function add(parent,tag,cls){const el=document.createElement(tag);el.className=cls;parent.appendChild(el);return el;}
 function sync(e){
   if(!e||e.endsAt<=Date.now()||seen===e.id||scene?.id===e.id)return;
   stop();seen=e.id;
   const layer=add(document.body,'div','panther-entry');layer.id='pantherEntryScene';
   layer.dataset.eventId=e.id;layer.setAttribute('role','status');layer.setAttribute('aria-label','ブラックパンサー登場演出：試合停止中');
   const local={layer,id:e.id,frame:null};scene=local;
   const halo=add(layer,'div','panther-halo');
   const ring=add(layer,'div','panther-card-ring');
   const animal=add(layer,'img','panther-animal');animal.alt='';animal.src='./effects4/black-panther.png';animal.draggable=false;animal.setAttribute('aria-hidden','true');
   const status=add(layer,'div','panther-status');status.textContent='試合停止中';
   local.resume=window.pauseBattleMusicForEntry?.();
   const duration=e.duration||2000,offset=clamp(duration-(e.endsAt-Date.now()),0,duration);
   if(offset<AUDIO_MS){
     const audio=new Audio('./effects4/black-panther-entry.mp3');local.audio=audio;
     audio.preload='auto';audio.volume=1;if(audio.dataset)audio.dataset.channel='voice';
     try{audio.currentTime=offset/1000;}catch{}
     try{audio.play()?.catch(()=>{});}catch{}
   }
   const start=performance.now(),reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
   function coords(el){
     const r=el.getBoundingClientRect(),l=layer.getBoundingClientRect();
     return matchMedia('(pointer:coarse) and (orientation:portrait)').matches
       ?{x:r.top-l.top,y:l.right-r.right,w:r.height,h:r.width}:{x:r.left-l.left,y:r.top-l.top,w:r.width,h:r.height};
   }
   function frame(now){
     if(scene!==local)return;
     const t=clamp(now-start+offset,0,duration);
     const w=layer.clientWidth||innerWidth,h=layer.clientHeight||innerHeight;
     // Re-find the actual card each frame: render() can replace its DOM during synchronization.
     const field=document.getElementById('field');
     const card=field&&Array.from(field.querySelectorAll('.card[data-id]')).find(n=>n.dataset.id===e.cardId);
     const b=card?coords(card):null;
     if(b&&b.w>0&&b.h>0){
       const appear=smooth(t/260),fade=smooth((t-1540)/460),alpha=appear*(1-fade);
       const width=Math.min(w*.65,h*.88,Math.max(145,b.w*2.65));
       const height=width*.72;
       const cx=clamp(b.x+b.w/2,width*.5+4,Math.max(width*.5+4,w-width*.5-4));
       const cy=clamp(b.y+b.h*.47-height*.5,height*.5+4,Math.max(height*.5+4,h-height*.5-4));
       const scale=reduced?1:.76+.24*appear+.04*Math.sin(t/260)*(1-fade);
       Object.assign(animal.style,{width:width+'px',height:height+'px',left:cx+'px',top:cy+'px',opacity:String(alpha),transform:'translate(-50%,-50%) scale('+scale+')'});
       Object.assign(halo.style,{width:(width*1.1)+'px',height:(height*.88)+'px',left:cx+'px',top:(cy+height*.16)+'px',opacity:String(alpha*.83),transform:'translate(-50%,-50%) scale('+(.86+.14*appear)+')'});
       Object.assign(ring.style,{left:(b.x-3)+'px',top:(b.y-3)+'px',width:(b.w+6)+'px',height:(b.h+6)+'px',opacity:String(alpha*.85)});
       layer.dataset.phase=t<260?'emerge':t<1540?'hold':'fade';
     }else{
       animal.style.opacity=halo.style.opacity=ring.style.opacity='0';
     }
     if(t<duration)local.frame=requestAnimationFrame(frame);
   }
   frame(start);
 }
 window.syncPantherVisual=sync;
})();

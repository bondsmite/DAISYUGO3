/* Presentation only. The shared engine owns the lock, targeting and card resolution. */
(()=>{
  'use strict';
  let scene=null,seen=null;
  const glovePath='./effects4/iron-man-gauntlet.png';
  const glovePreload=new Image();glovePreload.src=glovePath;
  const pumpkinPath='./effects4/goblin-pumpkin.png';
  const pumpkinPreload=new Image();pumpkinPreload.src=pumpkinPath;
  const clip=(n,min,max)=>Math.max(min,Math.min(max,n));
  const ease=t=>1-Math.pow(1-clip(t,0,1),3);
  function add(parent,tag,cls){const el=document.createElement(tag);el.className=cls;parent.appendChild(el);return el;}
  function stop(){
    const current=scene;if(!current)return;
    scene=null;cancelAnimationFrame(current.frame);
    if(current.audio){try{current.audio.pause();current.audio.currentTime=0;}catch{}}
    current.layer.remove();
  }
  function localRect(el,layer){
    if(!el)return null;
    const r=el.getBoundingClientRect(),l=layer.getBoundingClientRect();
    if(!r.width||!r.height)return null;
    return matchMedia('(pointer:coarse) and (orientation:portrait)').matches
      ? {x:r.top-l.top,y:l.right-r.right,w:r.height,h:r.width}
      : {x:r.left-l.left,y:r.top-l.top,w:r.width,h:r.height};
  }
  function point(rect,w,h){return rect?{x:clip(rect.x+rect.w/2,14,w-14),y:clip(rect.y+rect.h/2,14,h-14)}:{x:w/2,y:h/2};}
  function findCard(zone,id){
    return Array.from(document.getElementById(zone)?.querySelectorAll('.card[data-id]')||[]).find(el=>el.dataset.id===id);
  }
  function handAnchor(seat,id,layer,w,h,index=0){
    if(seat===activeHumanSeat()){
      const hand=localRect(document.getElementById('hand'),layer);
      const card=id?localRect(findCard('hand',id),layer):null;
      if(card&&hand){
        // A hidden/scroll-clipped local card is represented at the nearest visible hand edge.
        const x=clip(card.x+card.w/2,hand.x+12,Math.max(hand.x+12,hand.x+hand.w-12));
        const y=clip(card.y+card.h/2,hand.y+12,Math.max(hand.y+12,hand.y+hand.h-12));
        return {x:clip(x,14,w-14),y:clip(y,14,h-14)};
      }
      return point(hand,w,h);
    }
    // The game intentionally never renders other players' private cards.
    // Aim at the corresponding visible hand-count area without revealing identities.
    const player=document.querySelectorAll('#players .player')[seat];
    const counter=Array.from(player?.querySelectorAll('.stats span')||[]).find(el=>el.textContent.trim().startsWith('手札'));
    const anchor=localRect(counter||player,layer),q=point(anchor,w,h);
    const shift=index===0?-7:7;
    return {x:clip(q.x+shift,14,w-14),y:q.y};
  }
  function fieldAnchor(e,layer,w,h){return point(localRect(findCard('field',e.cardId)||document.getElementById('field'),layer),w,h);}
  function position(el,x,y,extra=''){el.style.transform='translate3d('+x+'px,'+y+'px,0) '+extra;}
  function makePumpkin(layer){
    const orb=add(layer,'div','marvel-pumpkin');
    const art=add(orb,'img','marvel-pumpkin-art');art.src=pumpkinPath;art.alt='';art.draggable=false;
    const shell=add(orb,'div','marvel-pumpkin-shell');shell.hidden=true;
    art.addEventListener('error',()=>{art.hidden=true;shell.hidden=false;},{once:true});
    const stem=add(shell,'i','pumpkin-stem');
    add(shell,'i','pumpkin-eye left');add(shell,'i','pumpkin-eye right');add(shell,'i','pumpkin-mouth');
    return orb;
  }
  function playVoice(local,e,elapsed){
    if(elapsed>=e.cueDuration)return;
    try{
      const audio=new Audio(e.kind==='iron'?'./effects4/iron-man-entry.mp3':'./effects4/green-goblin-entry.mp3');
      local.audio=audio;audio.preload='auto';audio.volume=1;audio.playbackRate=1;
      if(audio.dataset)audio.dataset.channel='voice';
      window.DAISHUGO_AUDIO?.buffer(audio);
      if(elapsed>0){try{audio.currentTime=elapsed/1000;}catch{}}
      audio.play()?.catch(()=>{});
    }catch(error){console.warn('Marvel entry voice:',error);}
  }
  function sync(e){
    if(!e||e.endsAt<=Date.now()||e.id===seen)return;
    stop();seen=e.id;
    const layer=add(document.body,'div','marvel-entry '+(e.kind==='iron'?'iron-man-scene':'green-goblin-scene'));
    layer.id='marvelEntryScene';layer.dataset.eventId=e.id;
    layer.setAttribute('role','status');layer.setAttribute('aria-label',e.kind==='iron'?'アイアンマンの登場演出':'グリーンゴブリンの登場演出');
    const local={id:e.id,layer,frame:null,audio:null};scene=local;
    const elapsed=clip(e.duration-(e.endsAt-Date.now()),0,e.duration);
    playVoice(local,e,elapsed);
    const origin=add(layer,'div','marvel-origin');
    const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
    let hand=null,beam=null,impact=null,orb=null,flights=[];
    if(e.kind==='iron'){
      hand=add(layer,'div','marvel-gauntlet');
      const art=add(hand,'img','marvel-gauntlet-art');art.src=glovePath;art.alt='';art.draggable=false;
      const fallback=add(hand,'div','marvel-gauntlet-fallback');fallback.hidden=true;
      for(let i=0;i<5;i++)add(fallback,'i','armored-digit digit-'+i);
      const palm=add(fallback,'div','armored-palm');add(palm,'i','armored-emitter');add(fallback,'i','armored-wrist');
      art.addEventListener('error',()=>{art.hidden=true;fallback.hidden=false;},{once:true});
      beam=add(layer,'div','marvel-repulsor-beam');add(beam,'div','marvel-beam-core');add(beam,'div','marvel-beam-stream');
      impact=add(layer,'div','marvel-impact iron-impact');
    }else{
      // Each saved target receives an independent pumpkin projectile after the voice cue.
      orb=makePumpkin(layer);orb.classList.add('pumpkin-charge');
      const groups=new Map();
      flights=e.targets.map(t=>{
        const index=groups.get(t.seat)||0;groups.set(t.seat,index+1);
        const projectile=makePumpkin(layer),trail=add(layer,'div','pumpkin-trail'),hit=add(layer,'div','marvel-impact goblin-impact');
        return {target:t,index,projectile,trail,hit};
      });
    }
    function draw(){
      if(scene!==local)return;
      const t=clip(e.duration-(e.endsAt-Date.now()),0,e.duration);
      const w=layer.clientWidth||innerWidth,h=layer.clientHeight||innerHeight;
      const from=fieldAnchor(e,layer,w,h);
      const fading=clip((e.duration-t)/140,0,1);
      if(e.kind==='iron'){
        const to=handAnchor(e.owner,null,layer,w,h);
        const size=clip(Math.min(w*.29,h*.48),92,270);
        const aimDx=to.x-from.x,aimDy=to.y-from.y;
        // Keep the palm unobscured, adjacent to the played card, not over the hand.
        const distance=Math.hypot(aimDx,aimDy)||1;
        const sx=clip(from.x-aimDx/distance*size*.11,size*.40,w-size*.40);
        const sy=clip(from.y-aimDy/distance*size*.11,size*.40,h-size*.40);
        const appearing=ease(t/190);
        const pulse=1+.025*Math.sin(t/39),scale=reduced?1:(.70+.30*appearing);
        // The generated glove's emitter is at ~47.7%,42.7% of its portrait frame.
        const px=sx-size*.016*scale,py=sy-size*.073*scale;
        hand.style.width=hand.style.height=size+'px';
        position(hand,sx,sy,'translate(-50%,-50%) scale('+scale+')');
        hand.style.opacity=String(appearing*fading);
        position(origin,px,py,'translate(-50%,-50%) scale('+(appearing*pulse)+')');
        origin.style.opacity=String(appearing*fading);
        const dx=to.x-px,dy=to.y-py,len=Math.hypot(dx,dy);
        const fire=clip((t-250)/240,0,1),retract=clip((e.duration-t)/180,0,1);
        beam.style.width=(len*ease(fire))+'px';beam.style.opacity=String(fire*retract);
        beam.style.transform='translate3d('+px+'px,'+py+'px,0) rotate('+Math.atan2(dy,dx)+'rad) translateY(-50%)';
        const flash=clip((t-390)/150,0,1)*retract;
        position(impact,to.x,to.y,'translate(-50%,-50%) scale('+(0.7+0.5*flash+0.08*Math.sin(t/50))+')');
        impact.style.opacity=String(flash);
      }else{
        const launch=e.cueDuration;
        const charge=clip(t/260,0,1),charged=clip((launch+130-t)/130,0,1);
        const fadeCharge=charge*charged;
        position(orb,from.x,from.y,'translate(-50%,-50%) scale('+(0.8+0.35*charge)+') rotate('+(!reduced?Math.sin(t/180)*8:0)+'deg)');
        orb.style.opacity=String(fadeCharge);
        position(origin,from.x,from.y,'translate(-50%,-50%) scale('+(0.5+charge)+')');
        origin.style.opacity=String(fadeCharge);
        flights.forEach((f,i)=>{
          const end=handAnchor(f.target.seat,f.target.id,layer,w,h,f.index);
          const delay=launch+i*32,flightMS=Math.max(540,e.duration-delay-350);
          const progress=clip((t-delay)/flightMS,0,1);
          const show=t>=delay&&progress<1?1:0;
          const u=1-progress,curve=Math.min(100,h*.18)+f.index*25;
          const control={x:(from.x+end.x)/2+(i%2===0?-12:12),y:Math.min(from.y,end.y)-curve};
          const x=u*u*from.x+2*u*progress*control.x+progress*progress*end.x;
          const y=u*u*from.y+2*u*progress*control.y+progress*progress*end.y;
          const scale=.55+.35*progress;
          position(f.projectile,x,y,'translate(-50%,-50%) scale('+scale+') rotate('+(reduced?0:progress*(i%2?360:-360))+'deg)');
          f.projectile.style.opacity=String(show);
          const back=clip(progress-.11,0,1),v=1-back;
          const bx=v*v*from.x+2*v*back*control.x+back*back*end.x;
          const by=v*v*from.y+2*v*back*control.y+back*back*end.y;
          const dx=x-bx,dy=y-by;
          f.trail.style.width=Math.hypot(dx,dy)+'px';f.trail.style.opacity=String(show*.8);
          f.trail.style.transform='translate3d('+bx+'px,'+by+'px,0) rotate('+Math.atan2(dy,dx)+'rad) translateY(-50%)';
          const hit=clip((t-delay-flightMS)/260,0,1);
          position(f.hit,end.x,end.y,'translate(-50%,-50%) scale('+(0.35+1.65*hit)+')');
          f.hit.style.opacity=String(t>=delay+flightMS?(1-hit)*fading:0);
        });
      }
      if(t<e.duration)local.frame=requestAnimationFrame(draw);
    }
    draw();
  }
  window.syncMarvelVisual=sync;window.stopMarvelVisual=stop;
})();

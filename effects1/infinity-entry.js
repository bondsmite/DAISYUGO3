/* V14: presentation based on the supplied "サノス演出・修正版" preview.
   All target selection, action locks and effect resolution remain in game-engine.js. */
(()=>{
  'use strict';
  let scene=null,seen=null;
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),smooth=p=>{p=clamp(p);return p*p*(3-2*p);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const TAU=Math.PI*2;
  const names=['スペースストーン','マインドストーン','リアリティストーン','パワーストーン','タイムストーン','ソウルストーン'];
  const colorOf=name=>INFINITY_COLORS[infinityStoneNames.indexOf(name)]||'#ffffff';
  function stop(resume=true){
    if(!scene)return;
    cancelAnimationFrame(scene.frame);
    scene.layer.remove();
    if(scene.audio){scene.audio.pause();try{scene.audio.currentTime=0;}catch{}}
    scene.resume?.(resume);
    scene=null;
  }
  window.stopInfinityVisual=stop;
  function add(tag,cls,parent){const el=document.createElement(tag);el.className=cls;parent.appendChild(el);return el;}
  function coords(el,layer){
    const r=el.getBoundingClientRect(),l=layer.getBoundingClientRect();
    return matchMedia('(pointer:coarse) and (orientation:portrait)').matches
      ?{x:r.top-l.top,y:l.right-r.right,w:r.height,h:r.width}:{x:r.left-l.left,y:r.top-l.top,w:r.width,h:r.height};
  }
  function path(ctx,pts){ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();}
  function fillPoly(ctx,pts,color){path(ctx,pts);ctx.fillStyle=color;ctx.fill();}
  function aura(ctx,x,y,r,color,alpha=1){
    ctx.save();ctx.globalAlpha*=alpha;
    const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));
    g.addColorStop(0,color+'9c');g.addColorStop(.25,color+'50');g.addColorStop(1,color+'00');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore();
  }
  // A six-faced asymmetric jewel, with large flat facets and a bright cut edge.
  function rock(ctx,x,y,r,color,angle=0,ring=false){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(r,r);
    const outline=[[-.18,-1],[.71,-.55],[.87,.29],[.13,1],[-.68,.41],[-.82,-.43]],mid=[-.13,-.10];
    if(ring){
      ctx.beginPath();ctx.arc(0,0,1.35,0,TAU);ctx.lineWidth=.09;ctx.strokeStyle=color;ctx.shadowColor=color;ctx.shadowBlur=r*.65;ctx.stroke();
      ctx.shadowBlur=0;ctx.beginPath();ctx.arc(0,0,1.13,0,TAU);ctx.strokeStyle=color+'66';ctx.lineWidth=.042;ctx.stroke();
    }
    fillPoly(ctx,outline,color);
    const facet=['#ffffff80','#ffffff20','#00000032','#00000058','#ffffff1c','#ffffffa3'];
    outline.forEach((a,i)=>fillPoly(ctx,[a,outline[(i+1)%6],mid],facet[i]));
    path(ctx,outline);ctx.lineWidth=.047;ctx.strokeStyle='#e7f0ffcc';ctx.stroke();ctx.restore();
  }
  // Polished, beveled gold armor: slim segmented fingers, palm plates and wrist cuff.
  function metal(ctx,points,light=1){
    const xs=points.map(p=>p[0]),lo=Math.min(...xs),hi=Math.max(...xs);
    const g=ctx.createLinearGradient(lo,0,hi+1,0);
    const colors=light?['#513011','#b08231','#ffdf8a','#c4943d','#80501a','#42270d']:['#37200b','#785022','#b58b42','#875b22','#583613','#261809'];
    [0,.16,.36,.64,.86,1].forEach((p,i)=>g.addColorStop(p,colors[i]));
    path(ctx,points);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#4a2d10';ctx.lineWidth=2.2;ctx.stroke();
    ctx.lineWidth=.7;ctx.strokeStyle='#f7d58c90';ctx.stroke();
  }
  function segment(ctx,w,h){
    metal(ctx,[[-w*.42,1],[-w*.49,-h+5],[-w*.32,-h],[w*.31,-h],[w*.49,-h+5],[w*.44,1],[0,4]]);
    ctx.beginPath();ctx.moveTo(-w*.3,-h+6);ctx.lineTo(w*.29,-h+6);ctx.lineWidth=1;ctx.strokeStyle='#ffe5a88a';ctx.stroke();
    ctx.translate(0,-h-3);
  }
  function finger(ctx,x,y,w,length,base,flex){
    ctx.save();ctx.translate(x,y);ctx.rotate(base);
    segment(ctx,w,length*.37);ctx.rotate(flex*.55);
    segment(ctx,w*.91,length*.31);ctx.rotate(flex*.85);
    segment(ctx,w*.76,length*.25);ctx.restore();
  }
  function gauntlet(ctx,w,h,t,reduce){
    const intro=smooth(t/380),wind=smooth((t-630)/730),snap=smooth((t-1380)/105),settle=smooth((t-1590)/360);
    const fade=smooth((t-1780)/380),scale=Math.min(w/560,h/810)*(.86+.14*intro);
    const cx=w*.5,cy=h*.39;
    aura(ctx,cx,cy,Math.min(w,h)*.36,'#b98b41',.42*intro*(1-fade));
    ctx.save();ctx.globalAlpha=intro*(1-fade);ctx.translate(cx,cy);ctx.scale(scale,scale);
    ctx.rotate(-.14+(reduce?0:.035*Math.sin(t/270))+.08*wind-.14*snap+.03*settle);
    // Fingers are arranged as in the reference: little finger on the left, opposable thumb at right.
    finger(ctx,-61,-42,25,104,-.19,.08+wind*.12+snap*1.12);
    finger(ctx,-27,-65,29,138,-.085,.035+wind*.18+snap*1.12);
    finger(ctx,8,-63,31,137,.09+wind*.41+snap*1.0,.02+wind*2.28-snap*.10);
    finger(ctx,42,-45,27,111,.25+wind*.10,.02+wind*.16-snap*.08);
    // Thumb meets the middle finger in anticipation and releases sharply at the snap.
    finger(ctx,73,29,37,104,.60-wind*.93+snap*.95,.26+wind*.04-snap*.10);
    // Tapered forearm, forearm insets, and cuff band.
    metal(ctx,[[-61,81],[-79,154],[-64,181],[62,181],[81,157],[64,83]]);
    metal(ctx,[[-73,150],[-59,171],[61,171],[76,150],[0,146]]);
    metal(ctx,[[-63,89],[-38,97],[-32,146],[-59,160],[-72,146]]);
    metal(ctx,[[-31,93],[27,93],[38,149],[5,159],[-32,145]]);
    metal(ctx,[[28,96],[62,87],[74,145],[60,159],[37,148]]);
    // Palm base and distinctive geometric panels.
    metal(ctx,[[-69,-43],[-42,-77],[28,-72],[64,-39],[80,13],[68,50],[56,94],[-54,94],[-72,35]]);
    metal(ctx,[[-60,-28],[-41,-51],[35,-48],[62,-22],[52,55],[-48,60]]);
    metal(ctx,[[-59,17],[-34,6],[-20,66],[-43,81],[-61,53]]);
    metal(ctx,[[28,7],[57,1],[64,47],[43,78],[20,70]]);
    metal(ctx,[[-48,65],[0,39],[49,64],[37,87],[-37,87]]);
    const sockets=[[-57,-37,12,'パワーストーン'],[-25,-52,13,'スペースストーン'],[8,-51,13,'リアリティストーン'],[40,-37,12,'タイムストーン'],[0,14,22,'マインドストーン'],[64,11,12,'ソウルストーン']];
    sockets.forEach(([x,y,r,n],i)=>{
      const points=Array.from({length:6},(_,k)=>[x+Math.cos(k*TAU/6-Math.PI/2)*r*1.44,y+Math.sin(k*TAU/6-Math.PI/2)*r*1.44]);
      metal(ctx,points,0);aura(ctx,x,y,r*2.7,colorOf(n),.55);
      rock(ctx,x,y,r*(1+.035*Math.sin(t/170+i)),colorOf(n),i*.09,true);
    });
    ctx.restore();
    if(t>=1380&&t<1890){
      const f=clamp((t-1380)/510),r=Math.min(w,h)*(.06+.72*f);
      ctx.save();ctx.globalAlpha=(1-f)**2*(reduce?.31:.8);
      const g=ctx.createRadialGradient(cx,cy-h*.12,0,cx,cy-h*.12,Math.max(1,r));
      g.addColorStop(0,'#fff');g.addColorStop(.18,'#ffe8a0');g.addColorStop(.50,'#fff2b658');g.addColorStop(1,'#fff0');
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      ctx.beginPath();ctx.arc(cx,cy-h*.12,r*.82,0,TAU);ctx.strokeStyle='#ffe0a6';ctx.lineWidth=2;ctx.stroke();ctx.restore();
    }
  }
  function appendBadge(parent,n){const gem=add('i','infinity-player-gem',parent);gem.style.setProperty('--gem',colorOf(n));gem.setAttribute('aria-label',n);gem.title=n;return gem;}
  function sync(e){
    if(!e||e.endsAt<=Date.now())return;
    if(scene?.id===e.id||seen===e.id)return;
    stop();seen=e.id;
    const layer=add('div','infinity-entry',document.body);layer.id='infinityEntryScene';layer.dataset.eventId=e.id;layer.dataset.kind=e.kind;
    layer.setAttribute('role','status');layer.setAttribute('aria-label',e.kind==='snap'?'サノスの破壊効果演出':e.stone+'の使用演出');
    const local={id:e.id,layer,frame:null};scene=local;
    const canvas=add('canvas','infinity-canvas',layer),ctx=canvas.getContext('2d');
    if(!ctx){stop();return;}
    const w=layer.clientWidth||innerWidth,h=layer.clientHeight||innerHeight,dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.max(1,w*dpr);canvas.height=Math.max(1,h*dpr);ctx.scale(dpr,dpr);
    const started=performance.now(),offset=clamp(e.duration-(e.endsAt-Date.now()),0,e.duration);
    const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
    const color=colorOf(e.stone), cards=[],dust=[];
    const dots=Array.from({length:54},(_,i)=>({x:Math.random()*w,y:Math.random()*h,r:.5+Math.random()*1.55,a:Math.random()*.48,phase:i*1.74}));
    let status,stoneLabel;
    if(e.kind==='stone'){stoneLabel=add('div','infinity-stone-label',layer);stoneLabel.textContent=e.stone.replace('ストーン','・ストーン');}
    if(e.kind==='snap'){
      local.resume=window.pauseBattleMusicForEntry?.();
      const audio=new Audio('./effects4/thanos-snap.mp3');local.audio=audio;audio.preload='auto';audio.dataset&&(audio.dataset.channel='voice');
      try{audio.currentTime=offset/1000;}catch{}
      try{audio.play()?.catch(()=>{});}catch{}
      const header=add('div','infinity-snap-header',layer);
      const title=add('strong','infinity-snap-name',header);title.textContent='サノス';
      const badges=add('span','infinity-snap-gems',header);names.forEach(n=>appendBadge(badges,n));
      const lock=add('strong','infinity-snap-lock',header);lock.textContent='試合停止中';
      const handLabel=add('div','infinity-hand-label',layer);handLabel.textContent='破壊対象の手札';
      status=add('div','infinity-snap-status',layer);
      // Use authoritative selected IDs; never show an opponent's private card faces early.
      const owner=G.players[e.owner],hand=owner.hand.filter(c=>e.handIds.includes(c.id));
      const cols=Math.max(1,Math.min(hand.length,8)),rows=Math.max(1,Math.ceil(hand.length/cols));
      const cw=Math.max(9,Math.min(114,(w*.89-5*(cols-1))/cols,h*.235/(1.42*rows))),ch=cw*1.42;
      hand.forEach((c,i)=>{
        const row=Math.floor(i/cols),rowLen=Math.min(cols,hand.length-row*cols);
        const x=w/2+(i%cols-(rowLen-1)/2)*(cw+5),y=h*.78+(row-(rows-1)/2)*ch;
        const el=add('div','infinity-ash-card',layer);
        Object.assign(el.style,{left:x-cw/2+'px',top:y-ch/2+'px',width:cw+'px',height:ch+'px'});
        if(e.owner===activeHumanSeat()){el.innerHTML=cardHtml(c,false);el.querySelectorAll('[onclick]').forEach(n=>n.removeAttribute('onclick'));}
        else el.classList.add('infinity-card-back');
        const teeth=Array.from({length:13},()=>Math.random()*15-7.5);
        cards.push({el,teeth,delay:Math.min(i*15,140)});
        const n=reduced?24:100;
        for(let j=0;j<n;j++){
          const px=Math.random(),py=Math.random();
          dust.push({x:x+(px-.5)*cw,y:y+(py-.5)*ch,vx:(20+Math.random()*125)*Math.min(1.5,w/700),vy:-25-Math.random()*69,r:.38+Math.random()*1.75,delay:Math.min(i*15,140)+(1-px)*600+Math.random()*80,shade:Math.floor(100+Math.random()*145)});
        }
      });
    }
    function frame(now){
      if(scene!==local)return;
      const t=clamp(now-started+offset,0,e.duration);
      ctx.clearRect(0,0,w,h);
      layer.dataset.phase=e.kind==='stone'?(t<490?'stone-glow':'stone-flight'):(t<1380?'gauntlet':t<2090?'snap':'ash');
      if(e.kind==='stone'){
        const player=document.querySelectorAll('#players .player h3')[e.owner],b=player?coords(player,layer):{x:w*.5-10,y:20,w:20,h:20};
        const destination=player?.querySelector('.infinity-gems'),g=destination?coords(destination,layer):b;
        const existing=destination&&Array.from(destination.querySelectorAll('.infinity-player-gem')).find(el=>el.title===e.stone);
        const slot=existing?coords(existing,layer):null;
        const tx=clamp(slot?slot.x+slot.w/2:g.x+g.w+(g.w>0?3:0)+7,8,w-8),ty=clamp(slot?slot.y+slot.h/2:g.y+g.h/2,8,h-8);
        const travel=smooth((t-490)/740),rise=smooth(t/160);
        layer.style.background='rgba(4,9,21,'+(.94*(1-travel))+')';
        const x=mix(w/2,tx,travel),y=mix(h*.43,ty,travel)-Math.sin(Math.PI*travel)*Math.min(h*.09,42);
        const r=mix(Math.min(w,h)*.075,5.0,travel)*(1+.045*Math.sin(t/85)*(1-travel))*rise;
        aura(ctx,x,y,r*4.5,color,(1-travel*.55)*rise);
        if(travel<.92){
          ctx.save();ctx.globalAlpha=(1-travel)*rise*.45;ctx.strokeStyle=color+'66';ctx.lineWidth=1;
          ctx.beginPath();ctx.ellipse(w/2,h*.45,Math.max(2,w*.24),Math.max(2,h*.12),-.05,0,TAU);ctx.stroke();
          for(const d of dots){const a=d.phase+t/1900,dist=(r*1.4+d.x/w*r*2.6)*(1-travel);ctx.fillStyle=color;ctx.globalAlpha=(1-travel)*d.a;ctx.beginPath();ctx.arc(x+Math.cos(a)*dist,y+Math.sin(a)*dist,d.r,0,TAU);ctx.fill();}
          ctx.restore();
        }
        if(t>490&&t<1190&&!reduced){
          for(let i=5;i>=1;i--){const p=smooth((t-490-35*i)/740);const xx=mix(w/2,tx,p),yy=mix(h*.43,ty,p)-Math.sin(Math.PI*p)*Math.min(h*.09,42);aura(ctx,xx,yy,Math.max(5,r*(1.5+i*.18)),color,.15*(1-i/6));}
        }
        rock(ctx,x,y,Math.max(.1,r),color,travel*.28,travel>.80);
        const showName=(1-smooth((t-390)/220))*rise;
        stoneLabel.style.opacity=String(showName);
        const pulse=1-clamp((t-1130)/220);if(t>1130){ctx.save();ctx.beginPath();ctx.arc(tx,ty,8+(1-pulse)*15,0,TAU);ctx.strokeStyle=color;ctx.globalAlpha=pulse;ctx.lineWidth=1.5;ctx.stroke();ctx.restore();}
      }else{
        for(const d of dots){ctx.globalAlpha=d.a*(.66+.34*Math.sin(t/540+d.phase));ctx.fillStyle='#c9ab73';ctx.beginPath();ctx.arc(d.x,d.y,d.r,0,TAU);ctx.fill();}
        ctx.globalAlpha=1;
        gauntlet(ctx,w,h,t,reduced);
        const bright=.22+.78*smooth((t-1550)/340),gray=smooth((t-1880)/370);
        for(const c of cards){
          const fade=smooth((t-2090-c.delay)/860);
          const points=['0% 0%'];
          c.teeth.forEach((v,i)=>points.push(clamp(100-fade*110+v*Math.sin(Math.PI*fade),0,100).toFixed(1)+'% '+(i/(c.teeth.length-1)*100).toFixed(1)+'%'));
          points.push('0% 100%');
          c.el.style.opacity=String(bright*(1-smooth((fade-.63)/.37)));
          c.el.style.filter='grayscale('+Math.round(gray*100)+'%) brightness('+(1-gray*.23)+')';
          c.el.style.clipPath='polygon('+points.join(',')+')';
        }
        for(const p of dust){
          const dt=(t-2090-p.delay)/1000;if(dt<=0||dt>=.62)continue;
          ctx.globalAlpha=clamp((1-dt/.62)*1.25);ctx.fillStyle='rgb('+p.shade+','+p.shade+','+p.shade+')';ctx.beginPath();
          ctx.arc(p.x+(reduced?0:p.vx*dt),p.y+(reduced?0:p.vy*dt-24*dt*dt),p.r*(1-dt*.65),0,TAU);ctx.fill();
        }
        ctx.globalAlpha=1;
        const msg=t<1380?'破壊効果発動 — 試合を停止':t<2090?'破壊効果発動 — 衝撃波':t<3350?'対象の手札が灰になって消滅':'破壊処理へ';
        if(status.textContent!==msg)status.textContent=msg;
      }
      if(t<e.duration)local.frame=requestAnimationFrame(frame);
    }
    local.frame=requestAnimationFrame(frame);
  }
  window.syncInfinityVisual=sync;
})();

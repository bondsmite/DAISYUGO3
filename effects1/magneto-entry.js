/* Presentation only. The game engine owns the two-second lock and the final effect. */
(()=>{
  'use strict';
  let scene=null,seen=null;
  const MS=2000, clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
  const smooth=t=>t*t*(3-2*t);
  const mix=(a,b,t)=>a+(b-a)*t;
  function stop(){
    if(scene){cancelAnimationFrame(scene.frame);scene.layer.remove();scene=null;}
    document.body?.classList.remove('magneto-entry-active');
  }
  window.stopMagnetoVisual=()=>{stop();seen=null;};
  function sync(event){
    if(!event){window.stopMagnetoVisual();return;}
    if(scene?.id===event.id||seen===event.id)return;
    stop();seen=event.id;
    const field=document.getElementById('field');
    const source=G.field.find(e=>e.card.id===event.targetId);
    const magneto=G.players[event.owner]?.hand.find(c=>c.id===event.followerId);
    if(!field||!source||!magneto||event.endsAt<=Date.now())return;
    const layer=document.createElement('div');layer.id='magnetoEntryScene';
    layer.setAttribute('role','status');layer.setAttribute('aria-label','マグニートー：磁力でフォロワーを移動しています');
    layer.dataset.eventId=event.id;
    document.body.appendChild(layer);
    // Match the virtual landscape orientation on phones; use the overlay's own origin.
    const lr=layer.getBoundingClientRect();
    const rotated=matchMedia('(pointer:coarse) and (orientation:portrait)').matches;
    const rect=el=>{
      const r=el.getBoundingClientRect();
      return rotated?{x:r.top-lr.top,y:lr.right-r.right,w:r.height,h:r.width}
        :{x:r.left-lr.left,y:r.top-lr.top,w:r.width,h:r.height};
    };
    const bounds=rect(field);
    if(!(bounds.w>0&&bounds.h>0)){layer.remove();return;}
    const stage=document.createElement('div');stage.className='magneto-stage';
    Object.assign(stage.style,{left:bounds.x+'px',top:bounds.y+'px',width:bounds.w+'px',height:bounds.h+'px'});
    layer.appendChild(stage);
    const base=document.createElement('div');base.className='magneto-base';stage.appendChild(base);
    const nodes=[...field.querySelectorAll(':scope > .card')];
    const targetNode=nodes.find(el=>el.dataset.id===event.targetId);
    const sample=targetNode||nodes[nodes.length-1];
    if(!sample){layer.remove();return;}
    const sr=rect(sample);
    const W=sr.w,H=sr.h;
    if(!(W>0&&H>0)){layer.remove();return;}
    const y=sr.y-bounds.y;
    const left=r=>r.x-bounds.x;
    const pad=16, avail=Math.max(W,bounds.w-2*pad);
    // Replicate the field's overlapping card-stack placement, including horizontal overflow.
    const slots=n=>{
      const step=n>1?Math.min(W+12,Math.max(26,(avail-W)/(n-1))):W;
      const total=W+(n-1)*step;
      const first=total<=avail?(bounds.w-total)/2:bounds.w-pad-total;
      return Array.from({length:n},(_,i)=>first+i*step);
    };
    const n=G.field.length,mid=slots(n),final=slots(n+1);
    const clampX=x=>clamp(x,pad,Math.max(pad,bounds.w-pad-W));
    const lift=Math.max(25,Math.min(H*.43,bounds.y+y-12));
    const targetFrom=clampX(left(sr)), targetMid=clampX(mid[n-1]),targetFinal=clampX(final[n-1]);
    const heroX=clampX(final[n]), impactX=heroX+W/2,impactY=y+H*.82;
    function makePiece(html,cls,parent){
      const el=document.createElement('div');el.className='magneto-piece '+cls;
      el.style.width=W+'px';el.style.height=H+'px';el.innerHTML=html;
      el.querySelectorAll('[onclick]').forEach(x=>x.removeAttribute('onclick'));
      parent.appendChild(el);return el;
    }
    const entries=G.field.filter(e=>e.card.id!==event.targetId);
    const cards=entries.map((e,i)=>{
      const el=makePiece(cardHtml(e.card,false),'magneto-stationary',base);
      const origin=nodes.find(x=>x.dataset.id===e.card.id);
      el.style.zIndex=String(i+1);
      return {el,x:origin?left(rect(origin)):mid[i],mid:mid[i],final:final[i]};
    });
    const target=makePiece(cardHtml(source.card,false),'magneto-target',stage);
    const hero=makePiece(cardHtml(magneto,false),'magneto-hero',stage);
    const name=document.createElement('h2');name.className='magneto-name';name.textContent='マグニートー';
    name.style.top=Math.max(4,bounds.y-42)+'px';layer.appendChild(name);
    const ring=()=>{const el=document.createElement('div');el.className='magneto-ring';stage.appendChild(el);return el;};
    const rings=[ring(),ring(),ring()];
    const flash=document.createElement('div');flash.className='magneto-impact';stage.appendChild(flash);
    const particles=Array.from({length:18},(_,i)=>{const el=document.createElement('i');el.className='magneto-spark';stage.appendChild(el);return {el,angle:i*Math.PI*2/18,r:42+(i%5)*16};});
    const trails=Array.from({length:7},()=>{const el=document.createElement('i');el.className='magneto-trail';stage.appendChild(el);return el;});
    document.body.classList.add('magneto-entry-active');
    // The original board remains untouched. An independent copy can survive re-renders.
    const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
    const travel=t=>{
      const a=smooth(clamp((t-140)/1030)),up=Math.sin(Math.PI*a);
      return {x:mix(targetFrom,targetMid,a),y:y-lift*up-(reduce?0:Math.sin(t/44)*3*up),angle:reduce?0:Math.sin(Math.PI*a)*-10,scale:1+.075*up};
    };
    const transform=(el,x,y,scale=1,angle=0)=>{el.style.transform='translate('+x+'px,'+y+'px) rotate('+angle+'deg) scale('+scale+')';};
    const start=performance.now(), elapsedAtStart=clamp(MS-(event.endsAt-Date.now()),0,MS);
    const local={id:event.id,layer,frame:null};scene=local;
    function frame(now){
      if(scene!==local)return;
      const t=clamp(now-start+elapsedAtStart,0,MS);
      const reflow=smooth(clamp((t-130)/1040)),landing=smooth(clamp((t-1170)/330));
      for(const c of cards)transform(c.el,mix(mix(c.x,c.mid,reflow),c.final,landing),y);
      const v=travel(t);
      transform(target,mix(v.x,targetFinal,landing),v.y,v.scale,v.angle);
      target.style.filter=t<1170?'':'drop-shadow(0 0 6px #c36bff)';
      const drop=clamp((t-1170)/330),fall=drop*drop;
      hero.style.opacity=String(clamp((t-1170)/100));
      transform(hero,heroX,y-(1-fall)*(H*.75+lift),1+(1-fall)*.32+(t>=1500&&t<1610?.05*(1-(t-1500)/110):0),reduce?0:-7*(1-fall));
      for(let i=0;i<trails.length;i++){
        const dt=t-(i+1)*47, p=travel(dt), a=clamp((dt-150)/120)*clamp((1170-dt)/170);
        trails[i].style.opacity=String(a*(1-i/8)*.65);
        transform(trails[i],p.x+W/2-7,p.y+H*.64-7,1-i*.09);
      }
      const hit=clamp((t-1500)/500);
      const impact=t>=1500;
      flash.style.opacity=impact?String((1-hit)**2*.84):'0';
      transform(flash,impactX-130,impactY-85,.5+hit*1.1);
      rings.forEach((ring,i)=>{
        const q=clamp((t-1500-i*55)/400);
        ring.style.opacity=t>=1500+i*55?String((1-q)*.86):'0';
        transform(ring,impactX-75,impactY-38,.45+q*1.7);
      });
      particles.forEach(p=>{
        const dist=hit*p.r;
        p.el.style.opacity=impact?String((1-hit)*.9):'0';
        transform(p.el,impactX+Math.cos(p.angle)*dist,impactY+Math.sin(p.angle)*dist,.65+.55*(1-hit),p.angle*180/Math.PI);
      });
      // A short, field-only impact shake; no change to the page or underlying game layout.
      const shake=impact&&!reduce?Math.sin((t-1500)/13)*Math.max(0,1-(t-1500)/270)*5:0;
      stage.style.transform='translateX('+shake+'px)';
      layer.dataset.phase=t<1170?'magnetic-flight':t<1500?'magneto-drop':'impact';
      if(t<MS)local.frame=requestAnimationFrame(frame);
      // Hold the last landed frame if a network acknowledgement is still pending.
      // The authoritative snapshot removes the overlay in syncMagnetoEntry.
    }
    frame(start);
  }
  window.syncMagnetoVisual=sync;
})();

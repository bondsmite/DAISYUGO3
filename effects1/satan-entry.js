let satanScene=null;
// Preload the four-frame atlas before the first transformation.
const satanDemonAtlas=new Image();satanDemonAtlas.src='./effects4/satan-demon-flight.png';
function syncSatanEntry(){
 const event=G?.pendingSatanEntry;
 if(satanScene&&satanScene.id!==event?.id){satanScene.stop();satanScene=null;}
 if(!event||satanScene)return;
 const layer=document.createElement('div');layer.id='satanEntry';layer.style.cssText='position:fixed;inset:0;z-index:1000040;pointer-events:auto;background:radial-gradient(ellipse,#3a003544,#080010aa)';
 const title=document.createElement('div');title.textContent='サタン — 悪魔の変化';title.style.cssText='position:absolute;top:8%;width:100%;text-align:center;font-size:26px;color:#ffb1ff;text-shadow:0 0 20px #f0f';layer.append(title);document.body.append(layer);
 const rect=el=>{const r=el?.getBoundingClientRect();if(!r)return null;if(matchMedia('(pointer:coarse) and (orientation:portrait)').matches)return {x:r.y,y:innerWidth-r.right,width:r.height,height:r.width};return r;};const from=rect(document.querySelector('#field [data-id="'+event.cardId+'"]'))||rect(document.getElementById('field'));
 for(const t of event.targets){
  const target=t.seat===activeHumanSeat()?document.querySelector('#hand [data-id="'+t.id+'"]'):document.querySelectorAll('#players .player')[t.seat];
  const to=rect(target);if(!from||!to)continue;
  const devil=document.createElement('div');devil.className='satan-flight';devil.style.cssText='position:fixed;width:144px;height:144px;filter:drop-shadow(0 0 12px #a42edc);left:0;top:0;will-change:transform,opacity';layer.append(devil);
  const sprite=document.createElement('div');sprite.className='satan-demon';sprite.style.cssText='width:100%;height:100%;transform:translate(-50%,-50%);background-image:url(./effects4/satan-demon-flight.png);background-size:200% 200%;background-repeat:no-repeat';devil.append(sprite);
  sprite.animate?.([{backgroundPosition:'0% 0%',offset:0},{backgroundPosition:'100% 0%',offset:.25},{backgroundPosition:'0% 100%',offset:.5},{backgroundPosition:'100% 100%',offset:.75},{backgroundPosition:'0% 0%',offset:1}],{duration:560,iterations:Infinity,easing:'steps(1,end)'});
  const x=from.x+from.width/2,y=from.y+from.height/2,tx=to.x+to.width/2,ty=to.y+to.height/2;
  devil.animate?.([{transform:`translate(${x}px,${y}px) scale(.3)`,opacity:0},{transform:`translate(${x}px,${y}px) scale(1)`,opacity:1,offset:.2},{transform:`translate(${(x+tx)/2}px,${Math.min(y,ty)-40}px) scale(1.3)`,offset:.5},{transform:`translate(${tx}px,${ty}px) scale(1.8)`,opacity:1,offset:.85},{transform:`translate(${tx}px,${ty}px) scale(2.8)`,opacity:0}],{duration:3800,fill:'forwards'});
  target?.animate?.([{filter:'none'},{filter:'brightness(2) drop-shadow(0 0 20px magenta)'},{filter:'none'}],{delay:2800,duration:1200});
 }
 const voice=new Audio('./effects4/satan.m4a');try{voice.play()?.catch(()=>{});}catch{}
 let timer=setTimeout(finish,Math.max(0,Math.min(4000,event.endsAt-Date.now())));
 satanScene={id:event.id,stop(){clearTimeout(timer);voice.pause();layer.getAnimations({subtree:true}).forEach(a=>a.cancel());layer.remove();}};
 function finish(){
  if(G?.pendingSatanEntry?.id!==event.id)return;
  if(activeHumanSeat()!==event.driver){layer.remove();return;}
  if(!canOperateEffect(event.driver)){timer=setTimeout(finish,80);return;}
  delete G.pendingSatanEntry;applySatanTransformation(event);locked=false;G.actionLocked=false;
  satanScene?.stop();satanScene=null;afterAction(event.owner);notifyGameChanged();
 }
}

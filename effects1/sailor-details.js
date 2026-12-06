/* Shared match presentation and card provenance. No private hand contents enter notifications. */
function isMatchLog(message){
  return !/(?:BGM|ＢＧＭ|演出|音声を再生|音声が再生|ブラウザの再生制限|専用音声|音楽を再生|効果音を再生)/i.test(String(message));
}
function recordCardOrigin(card,source,reason){
  if(!card)return;
  const entry=source+'：'+reason;
  const history=card.originHistory ||= [];
  if(history.at(-1)!==entry)history.push(entry);
}
function originDetails(card){
  const history=[...(card.originHistory||[])];
  if(!history.length && card.transformedBy)history.push(card.transformedBy+'：'+(card.transformedFrom||'別のカード')+'から変化');
  if(!history.length && (card.generatedBy||card.tokenSource))history.push((card.generatedBy||card.tokenSource)+'：トークンとして生成');
  if(!history.length)return '';
  return '<section class="card-origin"><strong>生成・取得理由</strong><ul>'+history.map(x=>'<li>'+escapeHtml(x)+'</li>').join('')+'</ul></section>';
}
function trackCardOrigins(context){
  if(!context?.zones)return;
  const previous=new Map();
  context.zones.forEach((zones,owner)=>{for(const zone of ['hand','deck','grave'])for(const card of zones[zone]||[])previous.set(card.id,{card,owner});});
  for(const entry of context.field||[])previous.set(entry.card.id,{card:entry.card,owner:entry.player});
  G.players.forEach((p,owner)=>{
    for(const card of [...p.hand,...p.deck,...p.grave]){
      const old=previous.get(card.id);
      if(!old){if(!card.originHistory?.length)recordCardOrigin(card,context.source,'効果によって生成');}
      else if((card.originHistory?.length||0)>(old.card.originHistory?.length||0))continue;
      else if(old.owner!==owner)recordCardOrigin(card,context.source,G.players[old.owner].name+'から取得');
      else if(old.card.name!==card.name)recordCardOrigin(card,context.source,old.card.name+'から変化');
    }
  });
}
function linkedCardTextHtml(text,selfName){
  const names=[...new Set(DATA.catalog.map(c=>c.name).filter(n=>n!==selfName))].sort((a,b)=>b.length-a.length);
  if(!names.length)return typeof linkedSpecialWordsHtml==='function'?linkedSpecialWordsHtml(text):escapeHtml(text);
  const pattern=new RegExp(names.map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');
  let html='',at=0;
  for(const m of String(text).matchAll(pattern)){
    html+=linkedSpecialWordsHtml(String(text).slice(at,m.index));
    html+='<span class="log-card-link" role="button" tabindex="0" data-card-reference="'+escapeHtml(m[0])+'">'+escapeHtml(m[0])+'</span>';
    at=m.index+m[0].length;
  }
  return html+linkedSpecialWordsHtml(String(text).slice(at));
}
function showMatchLogHistory(){
  if(!G)return;
  document.getElementById('matchLogHistory')?.remove();
  const panel=document.createElement('div');panel.id='matchLogHistory';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','この試合のゲームログ');
  panel.style.cssText='position:fixed;inset:0;z-index:99990;background:#000c;padding:5vh 4vw;display:flex;justify-content:center';
  panel.innerHTML='<section style="background:#172231;color:white;width:min(850px,100%);padding:18px;overflow:auto;border-radius:12px"><button type="button" style="float:right">閉じる</button><h2>この試合のゲームログ</h2><p>新しい順・カード名を押すと詳細を表示</p>'+G.logs.filter(isMatchLog).map(x=>'<div style="padding:9px 0;border-bottom:1px solid #425064">'+linkedLogHtml(x)+'</div>').join('')+'</section>';
  panel.querySelector('button').onclick=()=>panel.remove();panel.onclick=e=>{if(e.target===panel)panel.remove();};
  panel.onkeydown=e=>{if(e.key==='Escape')panel.remove();};
  document.body.appendChild(panel);panel.querySelector('button').focus();
}
function clearSpellUse(){document.getElementById('spellUseNotice')?.remove();}
let sailorScene=null;
window.stopSailorMoonEntry=function(){
  if(!sailorScene)return;
  const scene=sailorScene;sailorScene=null;clearTimeout(scene.timer);scene.panel.remove();
  if(typeof zomaBgmSession!=='undefined'&&zomaBgmSession===scene.session)cancelZomaBgm();
};
window.playSailorMoonEntry=function(done){
  window.stopSailorMoonEntry();
  const match=G?.matchId;
  const panel=document.createElement('div');panel.id='sailorMoonEntryOverlay';panel.setAttribute('role','status');panel.setAttribute('aria-label','セーラームーン 登場');
  panel.style.cssText='position:fixed;inset:0;z-index:999999;background:#000;display:flex;align-items:center;justify-content:center;pointer-events:auto';
  const img=document.createElement('img');img.src='./effects4/sailor-moon-entry.png';img.alt='セーラームーン';img.style.cssText='width:100%;height:100%;object-fit:contain';panel.appendChild(img);document.body.appendChild(panel);
  const scene={panel,timer:null,session:null};sailorScene=scene;
  scene.session=startCharacterBgm('./effects4/sailor-moon-bgm.mp3',{introSource:'./effects4/sailor-moon-voice.m4a',introDurationMs:4000});
  scene.timer=setTimeout(()=>{
    if(sailorScene!==scene)return;
    panel.remove();sailorScene=null;
    if(G?.matchId!==match||G?.winner){if(zomaBgmSession===scene.session)cancelZomaBgm();return;}
    done?.();
  },4000);
};
function handleCardReference(event){
  const link=event.target.closest?.('[data-card-reference]');if(!link)return;
  if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
  event.preventDefault();event.stopImmediatePropagation();openCardZoomByCatalogName(link.dataset.cardReference);
}
document.addEventListener('click',handleCardReference,true);
document.addEventListener('keydown',handleCardReference,true);
document.addEventListener('click',event=>{if(event.target.closest?.('#log')&&!event.target.closest?.('[data-log-card],[data-special-word]'))showMatchLogHistory();});
document.addEventListener('DOMContentLoaded',()=>{
  const log=document.getElementById('log');if(log){log.title='クリックしてこの試合の全ログを表示';log.setAttribute('tabindex','0');log.setAttribute('role','button');log.setAttribute('aria-label','この試合のゲームログをすべて表示');log.addEventListener('keydown',e=>{if(e.target===log&&['Enter',' '].includes(e.key)){e.preventDefault();showMatchLogHistory();}});}
});

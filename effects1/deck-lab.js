/* Integrated Deck Lab v5. Only the deck editor uses this module. */
(function(){
'use strict';
let ui;
window.DAISHUGO_DECK_LAB = {
 load(names){ if(!ui)ui=create(); ui.load(names); },
 collect(){return ui ? ui.collect():cloneStarterNames();}
};
function create(){
const CARDS=DATA.catalog.filter(c=>ONLINE_IMPLEMENTED_NAMES.has(c.name));
const referenceByName=new Map(DATA.catalog.map(c=>[c.name,c]));
const groups=['1','2','3','4','5','6','7','L','S'], limits=Object.fromEntries(groups.map(g=>[g,g==='L'?2:g==='S'?5:4]));const byName=new Map(CARDS.map(c=>[c.name,c])), tribeNames=['神種族','英種族','物種族','龍種族','霊種族','魔種族'];const parts=new Set(['封印されし者の右腕','封印されし者の左腕','封印されし者の右足','封印されし者の左足']);const idMap={"help": "dl-help", "resultCount": "dl-resultCount", "search": "dl-search", "clearFilters": "dl-clearFilters", "tribe": "dl-tribe", "cost": "dl-cost", "bpMin": "dl-bpMin", "bpMax": "dl-bpMax", "kind": "dl-kind", "sort": "dl-sort", "tabs": "dl-tabs", "catalog": "dl-catalog", "deckCount": "dl-deckCount", "save": "deckSave", "deckName": "deckNameInput", "starter": "deckReset", "viewMode": "dl-viewMode", "deckrows": "dl-deckrows", "remaining": "dl-remaining", "progress": "dl-progress", "progressFill": "dl-progressFill", "validity": "dl-validity", "average": "dl-average", "bars": "dl-bars", "tribeCounts": "dl-tribeCounts", "fill": "dl-fill", "clearDeck": "dl-clearDeck", "export": "dl-export", "status": "deckStatus", "detail": "dl-detail", "detailTitle": "dl-detailTitle", "backDetail": "dl-backDetail", "closeDetail": "dl-closeDetail", "detailBody": "dl-detailBody", "detailAction": "dl-detailAction", "keywordDialog": "dl-keywordDialog", "keywordTitle": "dl-keywordTitle", "closeKeyword": "dl-closeKeyword", "keywordBody": "dl-keywordBody", "helpDialog": "dl-helpDialog", "showLocked": "dl-showLocked"}; const $=id=>document.getElementById(idMap[id]||id); const label=g=>g==='S'?'スペル':g;const groupOf=c=>c.kind==='spell'?'S':String(c.number);const clone=o=>JSON.parse(JSON.stringify(o));const blank=()=>Object.fromEntries(groups.map(g=>[g,[]]));const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));let deck=blank(),tab='',full=false,detailName=null;const detailHistory=[];
const selected=()=>groups.flatMap(g=>deck[g]);const has=n=>selected().includes(n);const fmt=n=>Number(n).toLocaleString('ja-JP');const locked=c=>!c||!!(window.DAISHUGO_SHOP&&!window.DAISHUGO_SHOP.isUnlocked(c.name));
const KEYWORDS=Object.assign({"ファンファーレ": "手札から場に出した時に発動する効果。", "階段": "場に出した階段フォロワーと同じコストで、数字が上下どちらかに連続するフォロワーを、指定された枚数だけ場に出すことで発動する効果。", "付与": "墓地にある限り永続で働く効果。別の付与を持つフォロワーを出した際、新しい付与効果で上書きするか選べる。", "アクティベイト": "自分の番中、フォロワーを出す前に指定コストを支払い、手札から見せて発動。発動後は手札に戻す。場が流れるまで自分が使えるアクティベイトは1回。", "チェーン": "相手がスペルを使用したタイミングで、手札からコストを支払って使用できるスペル。", "革命": "数字1〜7の強さが逆転（Lは最上位）。通常・抗争から革命への変化は革命、革命中に革命への変化は通常状態に戻る。場が流れるまでの一時的な変化は、場が流れたら発動前の状態に戻す。ただし後から永続的な状態変更が発動した場合は一時効果が終了し、最新の永続効果が継続する。", "抗争": "数字を使わずBPのみで比較する状態。BP同値では出せない。通常・革命から抗争への変化は抗争、抗争中に抗争への変化は通常状態に戻る。場が流れるまでの一時的な変化は、場が流れたら発動前の状態に戻す。ただし後から永続的な状態変更が発動した場合は一時効果が終了し、最新の永続効果が継続する。", "元数字": "カード左上の本来の数字。効果で現在の数字が変わっても元数字は変わらない。"},Object.fromEntries(LIBRA_WORDS.map(w=>[w.name,w.meaning])));
const regexEscape=n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function linkedEffect(text,self){
 const names=[...new Set([...referenceByName.keys(),...Object.keys(KEYWORDS)])].filter(n=>n&&n!==self).sort((a,b)=>b.length-a.length);
 const pattern=new RegExp(names.map(regexEscape).join('|'),'g');let at=0,out='';
 for(const m of String(text).matchAll(pattern)){const n=m[0],word=Object.hasOwn(KEYWORDS,n);out+=esc(text.slice(at,m.index))+`<button type="button" class="effect-link ${word?'keyword':''}" ${word?'data-keyword':'data-reference'}="${esc(n)}">${esc(n)}</button>`;at=m.index+n.length;}
 return out+esc(text.slice(at));
}

function message(s,error=false){setDeckStatus(s,!error);}
function validate(){const r=validateDeckNames(deck,true);return r.ok?'':r.message;}
function deckBP(c){const i=tribeNames.indexOf(c.tribe);return c.kind==='spell'?'':`<span class="deck-bp">BP ${fmt(c.bp)}${i>=0?`<span class="tribe-icon tribe-${i}" role="img" aria-label="${esc(c.tribe)}" title="${esc(c.tribe)}"></span>`:''}</span>`;}
function cardHTML(c,deckView=false){const g=groupOf(c),i=tribeNames.indexOf(c.tribe);return `<div class="card" data-num="${g}" role="button" tabindex="0" aria-label="${esc(c.name)}の詳細" data-detail="${esc(c.name)}"><span class="cost" data-cost="${c.cost}">${c.cost}</span><div class="num">${g==='S'?'術':g}</div><div class="name"><span>${esc(c.name)}</span></div><div class="meta">${g==='S'?'スペル':esc(c.tribe||'種族なし')}</div><div class="meta bp-meta">${g==='S'?'スペル':deckView?deckBP(c):'BP '+fmt(c.bp)}</div>${!deckView&&i>=0&&g!=='S'?`<span class="tribe-icon tribe-${i}" role="img" aria-label="${esc(c.tribe)}"></span>`:''}</div>`}
function change(n,action="toggle"){const c=byName.get(n);if(!c)return;const g=groupOf(c);if(action==="add"&&has(n)){message(n+" は編成済みです。",true);return;}if(action==="remove"&&!has(n))return;if(has(n)){deck[g]=deck[g].filter(x=>x!==n);}else{if(locked(c)){message('ショップで購入すると編成できます。',true);return;}if(deck[g].length>=limits[g]){message(label(g)+' の枠がいっぱいです。',true);return;}deck[g].push(n);}render();message(n+(has(n)?' を追加しました。':' を外しました。'));if($('detail').open)updateDetail();}
function filterCards(){const q=$('search').value.trim().toLowerCase(),tr=$('tribe').value,co=$('cost').value,kind=$('kind').value,min=$('bpMin').value,max=$('bpMax').value;const rank=c=>groups.indexOf(groupOf(c));let cs=CARDS.filter(c=>(!tab||groupOf(c)===tab)&&(!tr||c.tribe===tr)&&(!co||String(c.cost)===co)&&(!kind||c.kind===kind)&&(!q||(c.name+' '+c.effect).toLowerCase().includes(q))&&(!min||(c.kind==='follower'&&Number(c.bp)>=Number(min)))&&(!max||(c.kind==='follower'&&Number(c.bp)<=Number(max)))&&($('showLocked').checked||!locked(c)));const sort=$('sort').value;return cs.sort((a,b)=>({num:rank(a)-rank(b),cost:a.cost-b.cost,costDesc:b.cost-a.cost,bp:(b.bp??-1)-(a.bp??-1),bpAsc:(a.bp??-1)-(b.bp??-1),name:a.name.localeCompare(b.name,'ja')}[sort]||rank(a)-rank(b)||a.name.localeCompare(b.name,'ja')));}
function fitCatalogNames(){
  for(const name of $('catalog').querySelectorAll('.tile .card .name')){
    name.style.fontSize='';
    const inner=name.querySelector('span');
    if(!inner)continue;
    inner.style.transform='';
    if(!name.clientWidth)continue;
    let size=parseFloat(getComputedStyle(name).fontSize);
    while(size>8&&inner.offsetWidth>name.clientWidth){size-=.5;name.style.fontSize=size+'px';}
    if(inner.offsetWidth>name.clientWidth)inner.style.transform='scaleX('+name.clientWidth/inner.offsetWidth+')';
  }
}
let namesFrame=0;
function scheduleNameFit(){
  if(namesFrame)cancelAnimationFrame(namesFrame);
  namesFrame=requestAnimationFrame(()=>{namesFrame=0;fitCatalogNames();});
}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(scheduleNameFit).observe($('catalog'));
window.addEventListener('resize',scheduleNameFit);
document.fonts?.ready.then(scheduleNameFit);
function renderCatalog(){const cs=filterCards();$('resultCount').textContent=cs.length+' / '+CARDS.length+'枚';$('catalog').innerHTML=cs.length?cs.map(c=>{const g=groupOf(c),inDeck=has(c.name),off=locked(c),filled=deck[g].length===limits[g];return `<div class="tile ${inDeck?'in-deck':''} ${off?'locked':''}">${cardHTML(c)}<button class="add ${inDeck?'selected':''}" data-change="${esc(c.name)}" ${!inDeck&&(off||filled)?'disabled':''}>${inDeck?'− 編成済み':off?'ショップ未解放':filled?'枠が満杯':'＋ 追加'}</button></div>`}).join(''):'<div class="empty-msg">条件に一致するカードがありません。</div>';$('tabs').querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-pressed',b.dataset.tab===tab)});scheduleNameFit();}
function renderDeck(){const all=selected(),total=all.length,err=validate();$('deckCount').innerHTML=total+'<small> / 35枚</small>';$('deckrows').classList.toggle('full',full);$('deckrows').innerHTML=groups.map(g=>{const cs=deck[g],slots=Array.from({length:limits[g]},(_,i)=>{if(!cs[i])return `<button class="empty" data-slot="${g}" aria-label="${label(g)}の空き枠">＋</button>`;const c=byName.get(cs[i]);return `<div class="miniwrap">${full?cardHTML(c,true):`<button class="mini" data-num="${g}" data-detail="${esc(c.name)}"><b>${esc(c.name)}</b><span class="sub"><span class="cost" data-cost="${c.cost}" aria-label="コスト${c.cost}">${c.cost}</span>${deckBP(c)}</span></button>`}</div>`}).join('');return `<div class="deckrow"><button class="group ${cs.length===limits[g]?'complete':''}" data-slot="${g}">${label(g)}<small>${cs.length}/${limits[g]}</small></button><div class="slots" style="grid-template-columns:repeat(${limits[g]},minmax(0,1fr))">${slots}</div></div>`}).join('');$('remaining').textContent='残り '+(35-total)+' 枚';$('progressFill').style.width=total/35*100+'%';$('progress').setAttribute('aria-valuenow',total);$('validity').textContent=err||'編成完了';$('validity').style.color=err?'#e8c879':'#8ce3b2';$('save').disabled=!!err;$('save').title=err||'選択スロットに保存'; refreshDeckStatus();const count=[0,0,0,0];let sum=0;for(const n of all){const c=byName.get(n);count[c.cost]++;sum+=c.cost;}const max=Math.max(1,...count);$('bars').innerHTML=count.map((v,i)=>`<div class="bar" aria-label="コスト${i}：${v}枚"><span class="count">${v}枚</span><div class="track"><div class="fill cost${i}" style="height:${100*v/max}%"></div></div><span class="costlabel cost${i}">${i}</span></div>`).join('');$('average').textContent='平均 '+(total?(sum/total).toFixed(2):'—');const tribes=all.map(n=>byName.get(n)).filter(c=>c.kind==='follower');$('tribeCounts').innerHTML=tribeNames.map((t,i)=>`<div class="tribe-count" title="${esc(t)}" aria-label="${esc(t)} ${tribes.filter(c=>c.tribe===t).length}枚"><span class="tribe-icon tribe-${i}" role="img" aria-label="${esc(t)}"></span><b>${tribes.filter(c=>c.tribe===t).length}枚</b></div>`).join('');}
function render(){const a=$('catalog').scrollTop,b=$('deckrows').scrollTop;renderCatalog();renderDeck();$('catalog').scrollTop=a;$('deckrows').scrollTop=b;}
function setTab(g){tab=g;renderCatalog();$('catalog').scrollTop=0;}
function resetFilters(){for(const id of ['search','tribe','cost','bpMin','bpMax','kind'])$(id).value='';$('sort').value='num';tab='';renderCatalog();$('catalog').scrollTop=0;}
function updateDetail(){const c=referenceByName.get(detailName);if(!c)return;const playable=byName.has(c.name);$('detailTitle').textContent=c.name;$('backDetail').hidden=!detailHistory.length;$('detailBody').innerHTML=cardHTML(c)+`<div class="detail-copy"><b>効果</b><p>${linkedEffect(c.effect||'効果なし',c.name)}</p>${playable&&locked(c)?'<span class="reference-note">ショップ未購入：詳細のみ確認できます。</span>':''}${!playable?'<span class="reference-note">参照専用：オンライン実装対象外のため編成できません。</span>':''}</div>`;const card=$('detailBody').querySelector('.card');card.removeAttribute('role');card.removeAttribute('tabindex');card.removeAttribute('data-detail');const b=$('detailAction');b.textContent=!playable?'参照専用':has(c.name)?'デッキから外す':'デッキに追加';b.disabled=!playable||(!has(c.name)&&(locked(c)||deck[groupOf(c)].length>=limits[groupOf(c)]));}
function showDetail(n,reference=false){if(!referenceByName.has(n))return;if(reference&&$('detail').open&&detailName!==n)detailHistory.push(detailName);else if(!reference)detailHistory.length=0;detailName=n;updateDetail();if(!$('detail').open)$('detail').showModal();}
function showKeyword(n){if(!Object.hasOwn(KEYWORDS,n))return;$('keywordTitle').textContent=n;$('keywordBody').textContent=KEYWORDS[n];if(!$('keywordDialog').open)$('keywordDialog').showModal();}
$('backDetail').onclick=()=>{if(detailHistory.length){detailName=detailHistory.pop();updateDetail();}};
$('closeKeyword').onclick=()=>$('keywordDialog').close();
$('detail').addEventListener('close',()=>{detailHistory.length=0;});
$('tribe').innerHTML='<option value="">すべて</option>'+[...new Set(CARDS.filter(c=>c.kind==='follower'&&c.tribe).map(c=>c.tribe))].map(t=>`<option>${esc(t)}</option>`).join('');
$('tabs').innerHTML=['',...groups].map(g=>`<button type="button" data-tab="${g}">${g?label(g):'すべて'}</button>`).join('')+'<span class="spacer"></span><label><input id="dl-showLocked" type="checkbox" checked>未購入表示</label>';
for(const id of ['search','tribe','cost','bpMin','bpMax','kind','sort','showLocked'])$(id).addEventListener('input',()=>{renderCatalog();$('catalog').scrollTop=0;});
const overlay=document.getElementById('deckOverlay');
// Show every information section initially; users can still collapse each one.
for(const [id,cls] of [['dl-filterToggle','dl-filters-open'],['dl-toolsToggle','dl-tools-open'],['dl-statsToggle','dl-stats-open']]){
 const b=document.getElementById(id);overlay.classList.add(cls);b.setAttribute('aria-expanded','true');b.onclick=()=>{const open=overlay.classList.toggle(cls);b.setAttribute('aria-expanded',String(open));};
}
// Pointer Events support mouse, touch and pen. Vertical touch movement scrolls;
// horizontal movement or a short hold starts a drag. Drop actions are directional.
let drag=null,ignoreClickUntil=0;
const left=overlay.querySelector('.panel.left'),right=overlay.querySelector('.panel.right');
const hit=(panel,x,y)=>{const r=panel.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;};
function clearDrag(){if(!drag)return;const d=drag;drag=null;clearTimeout(d.timer);d.ghost?.remove();d.source.classList.remove('dl-drag-source');left.classList.remove('dl-drop-ready','dl-drop-hover');right.classList.remove('dl-drop-ready','dl-drop-hover');if(d.source.hasPointerCapture(d.id))d.source.releasePointerCapture(d.id);}
function startDrag(d){if(drag!==d||d.mode!=='pending')return;d.mode='drag';clearTimeout(d.timer);d.source.classList.add('dl-drag-source');d.target.classList.add('dl-drop-ready');const ghost=document.createElement('div');ghost.className='dl-drag-ghost';ghost.textContent=d.name;document.documentElement.appendChild(ghost);d.ghost=ghost;moveGhost(d,d.x,d.y);}
function moveGhost(d,x,y){if(!d.ghost)return;d.ghost.style.left=x+'px';d.ghost.style.top=y+'px';d.target.classList.toggle('dl-drop-hover',hit(d.target,x,y));}
overlay.addEventListener('pointerdown',e=>{
 if(drag||!e.isPrimary||e.button!==0)return;
 ignoreClickUntil=0;
 const source=e.target.closest('#dl-catalog .card[data-detail],#dl-deckrows [data-detail]');if(!source)return;
 const from=source.closest('#dl-catalog')?'catalog':'deckrows';
 const scroller=$(from),target=from==='catalog'?right:left;
 // The PWA may rotate the body by 90 degrees when portrait is locked.
 const rotated=Math.abs(new DOMMatrixReadOnly(getComputedStyle(document.body).transform).b)>0.5;
 drag={id:e.pointerId,source,from,target,scroller,rotated,touch:e.pointerType==='touch',name:source.dataset.detail,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,mode:'pending',scrollStart:scroller.scrollTop};
 const d=drag;source.setPointerCapture(e.pointerId);if(d.touch)d.timer=setTimeout(()=>startDrag(d),300);
});
overlay.addEventListener('pointermove',e=>{
 const d=drag;if(!d||e.pointerId!==d.id)return;d.x=e.clientX;d.y=e.clientY;
 const dx=d.x-d.startX,dy=d.y-d.startY,h=d.rotated?dy:dx,v=d.rotated?-dx:dy;
 if(d.mode==='pending'&&Math.hypot(dx,dy)>=7){if(d.touch&&Math.abs(v)>Math.abs(h)*1.15){d.mode='scroll';clearTimeout(d.timer);}else startDrag(d);}
 if(d.mode==='scroll'){d.scroller.scrollTop=d.scrollStart-v;e.preventDefault();}
 if(d.mode==='drag'){moveGhost(d,d.x,d.y);e.preventDefault();}
},{passive:false});
overlay.addEventListener('pointerup',e=>{
 const d=drag;if(!d||e.pointerId!==d.id)return;
 const moved=d.mode!=='pending',drop=d.mode==='drag'&&hit(d.target,e.clientX,e.clientY);clearDrag();
 if(moved){ignoreClickUntil=performance.now()+500;e.preventDefault();}
 if(drop)change(d.name,d.from==='catalog'?'add':'remove');
});
overlay.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId){if(drag.mode!=='pending')ignoreClickUntil=performance.now()+500;clearDrag();}});
overlay.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)clearDrag();});
overlay.addEventListener('dragstart',e=>{if(e.target.closest('#dl-catalog,#dl-deckrows'))e.preventDefault();});
overlay.addEventListener('click',e=>{if(performance.now()<ignoreClickUntil&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();ignoreClickUntil=0;}},true);
window.addEventListener('blur',clearDrag);

overlay.addEventListener('click',e=>{const link=e.target.closest('[data-reference],[data-keyword]');if(link){if(link.dataset.keyword!==undefined)showKeyword(link.dataset.keyword);else showDetail(link.dataset.reference,true);return;}const el=e.target.closest('[data-change],[data-slot],[data-tab],[data-detail]');if(!el)return;if(el.dataset.change!==undefined)change(el.dataset.change);else if(el.dataset.slot!==undefined){resetFilters();setTab(el.dataset.slot);}else if(el.dataset.tab!==undefined)setTab(el.dataset.tab);else if(el.dataset.detail!==undefined&&!el.closest('#dl-detail'))showDetail(el.dataset.detail);});
overlay.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.card[data-detail]')){e.preventDefault();showDetail(e.target.dataset.detail);}});
$('clearFilters').onclick=resetFilters;$('closeDetail').onclick=()=>$('detail').close();$('detailAction').onclick=()=>change(detailName);$('help').onclick=()=>$('helpDialog').showModal();
$('clearDeck').onclick=()=>{if(confirm('編成中のカードをすべて外しますか？')){deck=blank();render();message('全カードを外しました。保存済みデッキは変更されていません。');}};
$('viewMode').onclick=()=>{full=!full;$('viewMode').textContent=full?'一覧表示':'カード表示';$('viewMode').setAttribute('aria-pressed',full);renderDeck();};
$('fill').onclick=()=>{for(const g of groups){const candidates=CARDS.filter(c=>groupOf(c)===g&&!locked(c)&&!has(c.name)&&(!parts.has(c.name)||has('封印されしエクゾディア'))).sort((a,b)=>a.cost-b.cost||b.bp-a.bp);while(deck[g].length<limits[g]&&candidates.length)deck[g].push(candidates.shift().name);}render();const err=validate();message(err||'不足枠を補充しました（低コスト優先）。',!!err);};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify({name:$('deckName').value.trim()||'デッキ',cards:deck},null,2)],{type:'application/json'});const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='daisyugo-deck.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);message('デッキをJSON形式で出力しました。');};
return {load(names){clearDrag();deck=blank();for(const g of groups)deck[g]=[...new Set((names[g]||[]).filter(n=>byName.has(n)&&groupOf(byName.get(n))===g))].slice(0,limits[g]);resetFilters();render();},collect(){return clone(deck);}};
}
})();

/* Both modes load this file. Add/change card rules here, never in online-mode.html. */
let onlineMode = !!window.DAISHUGO_ONLINE_PAGE;
function activeHumanSeat() {
  return onlineMode
    ? Number.isInteger(window.onlineSeat) && window.onlineSeat >= 0
      ? window.onlineSeat
      : 0
    : 0;
}
function isLocalTurn() {
  return (
    !!G &&
    (!onlineMode || window.onlineSeat >= 0) &&
    G.current === activeHumanSeat()
  );
}
function isCpuTurn() {
  return !!G && !!G.players[G.current] && !G.players[G.current].human;
}
function hasPendingEffect() {
  return (
    !!G &&
    (Object.keys(G).some((k) => k.startsWith("pending") && !!G[k]) ||
      !!sunrakuState ||
      !!pendingSuperMushroom)
  );
}
function canOperateEffect(owner) {
  return (
    !onlineMode ||
    (!window.DAISHUGO_ONLINE_ADAPTER?.busy && owner === activeHumanSeat())
  );
}
function notifyGameChanged() {
  if (window.DAISHUGO_ONLINE_ADAPTER) window.DAISHUGO_ONLINE_ADAPTER.changed();
}

const DATA = window.DAISHUGO_CARD_DATA;
const COLORS = {};
let autoSortHand = localStorage.getItem('daishugo.autoSortHand') === 'true';
let previewHandId = null;
let G = null,
  selected = null,
  selectedSpell = null,
  locked = false;
let cpuDifficulty = localStorage.getItem("daishugo.cpuDifficulty") || "normal";
let sunrakuState = null;
let pendingSuperMushroom = null;
function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function cloneCard(c, id) {
  return { ...c, id: id + "-" + Math.random().toString(36).slice(2, 8) };
}
const STARTER_DECK_NAMES = {
  1: ["ネート", "アヤシシ", "球磨川禊", "ベルエンジェル"],
  2: ["リュウ", "ぐら", "スパイダーマン", "スルト"],
  3: ["涼宮ハルヒ", "カレーパンマン", "ソラ", "鹿目まどか"],
  4: ["ハルク", "くちぱっち", "ガブリエル", "仮面ライダーダブル"],
  5: ["ぐり", "アルル", "ソニック", "雪ミク"],
  6: ["ヒソカ", "ダセット", "ネク", "バン"],
  7: ["碇ゲンドウ", "ジェネシスドラゴン", "ゴジラ", "ロクサス"],
  L: ["マキマ", "ニューワード"],
  S: [
    "ビッグライト",
    "鬼人薬",
    "スーパーキノコ",
    "ヴィブラニウム",
    "ハッスルねじ",
  ],
};
function hasFather(p){
  return p.hand.some(c=>c.name==='お父様') || p.deck.some(c=>c.name==='お父様');
}
function needsDoom(p){
  return !p.doomResolved && hasFather(p);
}
function doomPriority(c,p){
  const priority=strategyPriority(c,p);
  if(priority!=null)return priority;
  if(c.name==='ドクタードゥーム' && !needsDoom(p))return 0;
  const values={'ドクタードゥーム':25,'お父様':20,'碇ゲンドウ':8,'鹿目まどか':7,'ホルス':7,'ベルエンジェル':6,'ぐら':5,'円堂守':4};
  if((c.name==='ぐり' && p.hand.some(x=>x.name==='ぐら')) ||
     (c.name==='ぐら' && p.hand.some(x=>x.name==='ぐり'))) return 14;
  return values[c.name]||0;
}
function doomPick(cards,p){
  return p.doomAI?cards.slice().sort((a,b)=>doomPriority(b,p)-doomPriority(a,p))[0]:cards[Math.floor(Math.random()*cards.length)];
}
function doomDiscard(cards,p){
  return cards.slice().sort((a,b)=>value(a)-value(b))[0];
  function value(c){return discardScore(c,p);}
}
function discardScore(c,p){
  const custom=strategyDiscardScore(c,p);if(custom!=null)return custom;
  if(exodiaPlan(p)){
    if(EXODIA_PARTS.includes(c.name))return -80;
    if(c.name===bodyName || ['7','L'].includes(currentNumberLabel(c)))return 100;
  }
  return c.name==='ベルエンジェル'?-30:doomPriority(c,p)+(c.kind==='spell'?4:0);
}
function fatherPlan(p){
  const followers=p.hand.filter(c=>c.kind==='follower' && c.name!=='お父様');
  const future=p.deck.some(c=>c.kind==='follower' && c.number!=='L');
  let best={number:'4',targets:[]};
  for(const number of (p.doomResolved?['4']:['4','1','2','3','5','6','7'])){
    const targets=followers.filter(c=>currentNumberLabel(c)===number);
    if(!future && !followers.some(c=>c.number!=='L' && !targets.includes(c))){
      const keep=targets.filter(c=>c.number!=='L').sort((a,b)=>effectiveCost(a,p)-effectiveCost(b,p))[0];
      if(keep) targets.splice(targets.indexOf(keep),1);
    }
    if(targets.length>best.targets.length)best={number,targets};
  }
  return best;
}
function doomPower(c){return G.conflict?Math.min(9,strength(c)/1800):strength(c);}
function doomStats(p){
  return p.aiStats ||= {high:0,passes:0,stuck:0,late:0,lateHigh:0,plays:0};
}
function doomMemory(){
  try{return JSON.parse(localStorage.getItem('daishugo.ai05')||'{}')||{};}catch{return {};}
}
function doomReview(){
  if(!G.winner || !G.players.some(p=>p.doomAI) || (onlineMode&&!window.DAISHUGO_ONLINE_ADAPTER?.isHost))return;
  const mem=doomMemory();
  if(mem.last===G.matchId || G.aiReviewed)return;
  G.aiReviewed=true;
  const winner=G.players[G.winner.index], ws=doomStats(winner);
  const decks=mem.decks || {};
  for(const p of G.players.filter(p=>p.doomAI && p!==winner)){
    const prev=decks[p.strategy]||{};
    let reserve=prev.reserve||0,tempo=prev.tempo||0,setup=prev.setup||0;
    const s=doomStats(p);
    const stranded=p.hand.filter(c=>c.kind==='follower').length;
    let reason;
    if(s.stuck && s.high){reserve+=0.3;reason='序盤に強札を'+s.high+'枚使い、終盤に出せず'+s.stuck+'回パス';}
    else if(s.passes && stranded){tempo+=0.35;reason='戦略的パス'+s.passes+'回、終了時に手札のフォロワーが'+stranded+'枚';}
    else {reason='終了時の山札'+p.deck.length+'枚、手札のフォロワー'+stranded+'枚';}
    if(p.grave.some(c=>c.name==='お父様') && !s.fatherPlayed)reason+='。お父様は使用前に墓地へ移動';
    if(!s.anchorPlayed){setup+=0.6;reason+='。主軸カードを出す前に決着';}
    if([chizukuDeck,doomExodiaDeck].includes(p.strategy))reason+='。墓地の封印パーツ'+EXODIA_PARTS.filter(n=>p.grave.some(c=>c.name===n)).length+'種';
    if(winner.human && ws.lateHigh)reserve+=0.12;
    decks[p.strategy]={losses:(prev.losses||0)+1,reason,reserve:Math.min(3,reserve*.97),tempo:Math.min(3,tempo*.97),setup:Math.min(6,setup*.97)};
    log('V0.5 敗戦分析（'+p.name+'）：'+reason+'。'+(winner.human?'勝者は終盤に強札を'+ws.lateHigh+'枚使用。':''));
  }
  const humans=G.players.filter(p=>p.human).map(doomStats);
  const calls=humans.reduce((n,s)=>n+(s.highReplies||0)+(s.highPass||0),0);
  const observed=humans.reduce((n,s)=>n+(s.highPass||0),0);
  const highPassRate=calls?0.65*(mem.highPassRate??0.5)+0.35*(observed/calls):(mem.highPassRate??0.5);
  try{localStorage.setItem('daishugo.ai05',JSON.stringify({last:G.matchId,highPassRate,decks}));}catch{}
}
function doomSpellValue(s,c,p){
  if(!s)return 0;
  switch(s.name){
    case 'ヴィブラニウム':return p.deck.some(x=>x.kind==='follower'&&fieldNumber(x)<=3)?7:-Infinity;
    case '油屋':return oilSearchCandidates(p).length?8:-Infinity;
    case 'セレブロ':return c.name==='ぜんまいざむらい'?16:
      cerebroReturnChoices(p,c.id).some(x=>currentNumberLabel(x)==='4' && x.name!=='ドクタードゥーム') && needsDoom(p) && p.deck.some(x=>x.name==='ドクタードゥーム')?13:1;
    case 'アルセウスフォン':return p.deck.some(x=>x.kind==='follower'&&x.tribe==='霊種族')?8:-Infinity;
    case '鬼人薬':return c.name==='お父様'?8:G.conflict && !canPlay(c,p)?14:2;
    case 'スーパーキノコ':{
      const pick=doomDiscard(p.hand.filter(x=>x!==s && x!==c),p);
      return p.hand.length>=4 && pick && doomPriority(pick,p)<18 && !['スルト','バターカップ'].includes(c.name)?(pick.name==='ベルエンジェル'?12:4):-Infinity;
    }
    case 'キラー':return p.deck.length?4:-Infinity;
    case 'ビッグライト':return c.number!=='L'?2:-Infinity;
    case '20世紀博':return !canPlay(c,p)?12:(G.revolution&&Number(c.number)>=4?6:1);
    case 'キュリア':return c.tribe==='龍種族'&&!G.revolution?(c.name==='メルゼナ'?25:5):-Infinity;
    case 'サラマンダーブレス':return c.tribe==='龍種族' && !G.players.some(o=>o!==p&&o.hand.length+o.deck.length<=3)?(publicComboThreat(p)?20:6):-Infinity;
    case 'ハッスルねじ':return (p.turnVisits||1)>=3?4:-Infinity;
    case 'パワーストーン':case 'マインドストーン':case 'タイムストーン':case 'リアリティストーン':case 'スペースストーン':case 'ソウルストーン':return 8;
    default:return -Infinity;
  }
}
function doomMove(pi){
  const p=G.players[pi],memory=doomMemory(),mem={...memory,...memory.decks?.[p.strategy]}, top=G.field.at(-1);
  const forecast=opponentForecast(pi);
  const threat=forecast.some(o=>o.deck+o.hand<=4 || (o.parts>=3 && !o.blocked && o.body>.05));
  const early=p.deck.length>=10 && !threat, stats=doomStats(p);
  const spells=[null,...p.hand.filter(c=>c.kind==='spell')];
  const followers=p.hand.filter(c=>c.kind==='follower');
  const collecting=p.doomResolved && hasFather(p) && !exodiaPlan(p);
  const loadsFour=collecting && p.deck.some(c=>c.kind==='follower' && currentNumberLabel(c)==='4');
  const fatherTargets=followers.some(c=>c.name==='お父様')?fatherPlan(p).targets.length:0;
  let best=null;
  for(const c of followers) for(const spell of spells){
    const utility=doomSpellValue(spell,c,p);
    const cost=effectiveCost(c,p)+(spell?.cost||0);
    const preview=spell?.name==='ビッグライト'?{...c,bigLightBoost:true}:c;
    if(!Number.isFinite(utility)||cost>availableCost(p,spell)||!canPlay(preview,p,spell))continue;
    const power=doomPower(c);
    let score=7+utility-cost*1.4+(early?-(power-3)*(1.6+(mem.reserve||0)*.35):threat?power*1.5:0);
    score+=ob5EffectValue(c,p,pi)+strategyPlayScore(c,p,spell)+(1-replyChance(preview,forecast))*(threat?24:6);
    if(primaryCards[p.strategy]?.includes(c.name) || (strategyPriority(c,p)??0)>=20)score+=(mem.setup||0);
    if(early && top && power>=6 && followers.filter(x=>doomPower(x)>=6).length===1)score-=5;
    if(!early && power>=6)score+=((mem.highPassRate??0.5)-0.5)*6;
    if(c.name==='ドクタードゥーム' && p.deck.length>1 && needsDoom(p))score+=48;
    if(c.name==='お父様'){
      if(collecting){
        const ready=fatherTargets>0 && (!p.deck.length || (!loadsFour && fatherTargets>=2) || (threat && fatherTargets>=2));
        score+=ready?38+fatherTargets*6:-70;
      }else score+=fatherTargets*(early?2:6)-(early?38:12);
    }
    if(collecting && currentNumberLabel(c)==='4')score-=7;
    if(['碇ゲンドウ','バン','ホルス','鹿目まどか'].includes(c.name) && p.deck.length)score+=8;
    if(c.name==='バターカップ' && effectiveCost(c,p)===0)score+=8;
    if(c.name==='ハルク' && p.hand.some(x=>x.name==='ベルエンジェル'))score+=9;
    if(c.name==='ウェスカー' && needsDoom(p) && p.grave.some(x=>x.name==='ドクタードゥーム'))score+=20;
    if(c.name==='ぐら' && (followers.some(x=>x.name==='ぐり')||spell?.name==='アルセウスフォン'))score+=8;
    if(c.name==='球磨川禊' && top && currentNumberLabel(top.card)==='L' && !G.conflict)score+=12;
    if(c.name==='ヒソカ' && top && fieldNumber(top.card)===7)score+=7;
    if(c.number!=='L' && followers.length===1 && !p.deck.some(x=>x.kind==='follower'))score+=1000;
    if(!best||score>best.score)best={i:p.hand.indexOf(c),spell,score};
  }
  const card=best && p.hand[best.i];
  const holdFather=card?.name==='お父様' && collecting && best.score<0 && loadsFour;
  const saveFour=collecting && card && currentNumberLabel(card)==='4' &&
    (p.deck.length>0 || followers.some(x=>x.name==='お父様')) && best.score<8-(mem.tempo||0);
  // A voluntary pass yields the field. Contest the next opportunity instead of passing indefinitely.
  if(top && best && best.score < -55 && (card.name===bodyName || exodiaPlan(p) && ['7','L'].includes(currentNumberLabel(card)))){stats.passes++;return null;}
  if(top && best && !threat && (holdFather || (!p.lastDoomPassRound &&
     (saveFour || (early && best.score<1-(mem.tempo||0)))))){
    stats.passes++;p.lastDoomPassRound=G.turn||1;return null;
  }
  if(!best && !early)stats.stuck++;
  if(best)delete p.lastDoomPassRound;
  return best;
}
function playDoomMove(pi,move){
  const p=G.players[pi],c=p.hand[move.i],s=move.spell;
  if(s && queueSpellAnnouncement(pi,c,s,"doom"))return true;
  if(s?.name==='ヴィブラニウム'){
    const pick=doomPick(p.deck.filter(x=>x.kind==='follower'&&fieldNumber(x)<=3),p);
    startEffectResults(pi,s.name);p.hand.push(pick);p.deck=shuffle(p.deck.filter(x=>x.id!==pick.id));
    log('ヴィブラニウム：'+p.name+'が「'+pick.name+'」を手札に加えました。');
    collectEffectResults(true);G.effectResultContext=null;
  }
  if(s?.name==='スーパーキノコ'){
    const pick=doomDiscard(p.hand.filter(x=>x!==s && x!==c),p);
    startEffectResults(pi,s.name);destroyHandCard(p,pick,s.name,'S');
    collectEffectResults(true);G.effectResultContext=null;
  }
  if(s?.name==='ビッグライト')c.bigLightBoost=true;
  return doPlay(pi,p.hand.indexOf(c),s?.id);
}

function buildComDeckNames() {
  const pool = DATA.catalog.filter((c) => ONLINE_IMPLEMENTED_NAMES.has(c.name) && !EXODIA_PARTS.includes(c.name) && c.name!==bodyName);
  const chosen = [],
    used = new Set();
  const effectText = (c) => String(c.effect || c.text || c.description || "");
  const tags = (c) => {
    const t = effectText(c),
      out = [];
    for (const [k, re] of Object.entries({
      draw: /ドロー|引く|手札に加え/,
      grave: /墓地|破壊|捨てる/,
      deck: /山札|デッキ/,
      cost: /コスト|軽減/,
      field: /場|フォロワー/,
      number: /数字|階段|革命|抗争/,
      buff: /BP|強化|上昇/,
    }))
      if (re.test(t)) out.push(k);
    return out;
  };
  const cost = (c) => Math.max(0, Math.min(3, Number(c.cost) || 0));
  const score = (c, group) => {
    const t = effectText(c),
      tg = tags(c);
    let v = 4 + Math.random() * 4;
    // 低コストは行動の自由度を確保。高コストは効果の大きさで補う。
    v += cost(c) === 0 ? 3 : cost(c) === 1 ? 2 : cost(c) === 2 ? 0 : -2;
    if (/ドロー|引く|手札に加え/.test(t)) v += 3;
    if (/墓地.*手札|墓地から.*加え|山札.*手札/.test(t)) v += 2.5;
    if (/破壊|消滅/.test(t)) v += 1.5;
    if (/全員|すべて|全て/.test(t)) v += 1;
    if (/条件|場合|なら/.test(t)) v -= 0.5;
    if (c.name === "アヴァ" || c.name === "アルセウス") v += 10;
    if (group === "S" && /チェーン/.test(t)) v += 1.5;
    // すでに選んだカードとの効果・種族シナジー
    for (const x of chosen) {
      const xt = tags(x);
      v += tg.filter((k) => xt.includes(k)).length * 0.45;
      if (c.tribe && x.tribe && c.tribe === x.tribe) v += 1.1;
    }
    return v;
  };
  const pick = (group, count) => {
    const candidates = pool.filter((c) =>
      group === "S"
        ? c.kind === "spell"
        : group === "L"
          ? c.kind === "follower" && String(c.number) === "L"
          : c.kind === "follower" && String(c.number) === group,
    );
    if (candidates.length < count)
      throw new Error(
        "COMデッキ構築エラー：" +
          group +
          "の候補カードが" +
          candidates.length +
          "枚しかありません。",
      );
    for (let n = 0; n < count; n++) {
      const available = candidates.filter((c) => !used.has(c.name));
      available.sort((a, b) => score(b, group) - score(a, group));
      // 上位候補からランダムに選び、強さと構築の多様性を両立
      const top = available.slice(
        0,
        Math.min(
          Math.max(3, Math.ceil(available.length * 0.35)),
          available.length,
        ),
      );
      const fresh = available.filter(c => window.DAISHUGO_OB5_CARD_NAMES.includes(c.name));
      const options = fresh.length && Math.random()<0.35 ? fresh : top;
      const c = options[Math.floor(Math.random() * options.length)];
      used.add(c.name);
      chosen.push(c);
    }
  };
  for (const n of ["1", "2", "3", "4", "5", "6", "7"]) pick(n, 4);
  pick("L", 2);
  pick("S", 5);
  return {
    1: chosen
      .filter((c) => c.kind === "follower" && String(c.number) === "1")
      .map((c) => c.name),
    2: chosen
      .filter((c) => c.kind === "follower" && String(c.number) === "2")
      .map((c) => c.name),
    3: chosen
      .filter((c) => c.kind === "follower" && String(c.number) === "3")
      .map((c) => c.name),
    4: chosen
      .filter((c) => c.kind === "follower" && String(c.number) === "4")
      .map((c) => c.name),
    5: chosen
      .filter((c) => c.kind === "follower" && String(c.number) === "5")
      .map((c) => c.name),
    6: chosen
      .filter((c) => c.kind === "follower" && String(c.number) === "6")
      .map((c) => c.name),
    7: chosen
      .filter((c) => c.kind === "follower" && String(c.number) === "7")
      .map((c) => c.name),
    L: chosen
      .filter((c) => c.kind === "follower" && String(c.number) === "L")
      .map((c) => c.name),
    S: chosen.filter((c) => c.kind === "spell").map((c) => c.name),
  };
}
function mkDeck(customNames = null) {
  const d = [];
  const deckNames = customNames || {
    1: ["ネート", "アヤシシ", "球磨川禊", "ベルエンジェル"],
    2: ["リュウ", "ぐら", "スパイダーマン", "スルト"],
    3: ["涼宮ハルヒ", "カレーパンマン", "ソラ", "鹿目まどか"],
    4: ["ハルク", "くちぱっち", "ガブリエル", "仮面ライダーダブル"],
    5: ["ぐり", "アルル", "ソニック", "雪ミク"],
    6: ["ヒソカ", "ダセット", "ネク", "バン"],
    7: ["碇ゲンドウ", "ジェネシスドラゴン", "ゴジラ", "ロクサス"],
    L: ["マキマ", "ニューワード"],
    S: [
      "ビッグライト",
      "鬼人薬",
      "スーパーキノコ",
      "ヴィブラニウム",
      "ハッスルねじ",
    ],
  };
  for (const n of ["1", "2", "3", "4", "5", "6", "7", "L", "S"]) {
    for (const name of deckNames[n]) {
      const c = DATA.catalog.find(
        (x) =>
          x.name === name &&
          ((n === "S" && x.kind === "spell") ||
            (n !== "S" && x.kind === "follower" && String(x.number) === n)),
      );
      if (!c)
        throw new Error(
          "指定デッキのカードが見つかりません：" + name + "（" + n + "）",
        );
      d.push(c);
    }
  }
  if (d.length !== 35)
    throw new Error("デッキ構成エラー：" + d.length + "枚（35枚必要）");
  if (new Set(d.map((c) => c.name)).size !== 35)
    throw new Error("デッキ構成エラー：同名カードが重複しています。");
  const actual=d.some(c=>c.name==='サノス') ? [...d.filter(c=>c.kind!=='spell'), ...infinityStoneNames.map(name=>DATA.catalog.find(c=>c.name===name))] : d;
  return shuffle(actual.map((c,i)=>{const card=cloneCard(c,"d"+i);if(card.token){card.tokenSource='サノス';recordCardOrigin(card,'サノス','試合開始時に生成されたストーン');}return card;}));
}
function log(s) {
  if (!G || !isMatchLog(s)) return;
  G.logs.unshift(s);
}
function resetSunrakuEffect(card) {
  if(card?.marioPenalty){card.bp+=card.marioPenalty;delete card.marioPenalty;}
  if(card?.baronBonus){card.bp-=card.baronBonus;delete card.baronBonus;}
  if (card?.yoshiBoost) { card.bp -= 6000; delete card.yoshiBoost; }
  if (card && card.name === "サンラク") {
    card.number = "1";
    card.cost = (card.arceusDiscount||card.thanosZeroCost)?0:1;
    delete card.sunrakuBoost;
  }
}
function renderSunrakuPanel() {
  const panel = document.getElementById("sunrakuPanel");
  if (!panel) return;
  const active = !!sunrakuState;
  panel.style.display = active ? "block" : "none";
  if (!active) return;
  const p = G.players[activeHumanSeat()],
    state = sunrakuState,
    card = p.hand.find((c) => c.id === state.cardId);
  if (!card) {
    sunrakuState = null;
    panel.style.display = "none";
    return;
  }
  const followers = p.hand.filter(
    (c) => c.kind === "follower" && c.id !== card.id,
  );
  document.getElementById("sunrakuChoices").style.display =
    state.mode === "choice" ? "flex" : "none";
  document.getElementById("sunrakuPickList").style.display =
    state.mode === "pick" ? "flex" : "none";
  document.getElementById("sunrakuConfirmBtn").style.display =
    state.mode === "pick" ? "inline-block" : "none";
  document.getElementById("sunrakuCancelBtn").style.display =
    state.mode === "pick" ? "inline-block" : "none";
  document.getElementById("sunrakuDescription").textContent =
    state.mode === "choice"
      ? "手札のフォロワー3枚を山札に戻すと、サンラクの数字が+4（最大7）になります。戻さずに出すこともできます。"
      : "戻すフォロワーを3枚選択してください。選択中：" +
        state.selected.length +
        "/3";
  document.getElementById("sunrakuPickList").innerHTML =
    followers
      .map(
        (c) =>
          '<button type="button" data-sunraku-pick="' +
          c.id +
          '" class="' +
          (state.selected.includes(c.id) ? "primary" : "") +
          '">' +
          cardHtml(c,false) + "</button>",
      )
      .join("") || "<span>選択できるフォロワーがありません。</span>";
  document.getElementById("sunrakuConfirmBtn").disabled =
    state.selected.length !== 3;
  document.getElementById("playBtn").disabled = true;
  document.getElementById("passBtn").disabled = true;
}
function finishSunraku(returnCards) {
  if (window.DAISHUGO_ONLINE_ADAPTER?.busy) return;
  if (!G || !sunrakuState || !isLocalTurn() || G.winner) return;
  const p = G.players[activeHumanSeat()],
    state = sunrakuState,
    card = p.hand.find((x) => x.id === state.cardId);
  if (!card) {
    sunrakuState = null;
    render();
    return;
  }
  if (returnCards) {
    if (state.selected.length !== 3) return;
    const chosen = state.selected.map((id) => p.hand.find((x) => x.id === id));
    if (chosen.some((x) => !x || x.kind !== "follower" || x.id === card.id))
      return;
    for (const x of chosen) p.hand = p.hand.filter((y) => y.id !== x.id);
    p.returnedHandRound=G.turn;
    p.deck.push(...chosen);
    p.deck = shuffle(p.deck);
    log(
      "サンラクの効果：手札のフォロワー3枚を山札に戻し、山札をシャッフルしました。",
    );
  }
  const idx = p.hand.findIndex((x) => x.id === state.cardId);
  if (idx < 0) {
    sunrakuState = null;
    render();
    return;
  }
  if (returnCards) {
    const played = p.hand[idx];
    played.sunrakuOriginalNumber = String(played.number);
    played.number = String(Math.min(7, (Number(played.number) || 0) + 4));
    played.sunrakuBoost = true;
    log(
      "サンラクの効果：数字が+4され、数字" +
        played.number +
        "として場に出ます。",
    );
  }
  const spellId = state.spellId;
  sunrakuState = null;
  selected = p.hand[idx].id;
  selectedSpell = spellId;
  const spell = spellId ? p.hand.find((x) => x.id === spellId) : null;
  const total = effectiveCost(p.hand[idx], p) + (spell ? spell.cost : 0);
  if (!canPlay(p.hand[idx], p) || total > availableCost(p, spell)) {
    selected = null;
    selectedSpell = null;
    render();
    document.getElementById("notice").textContent =
      "サンラクを出す条件が満たせません。カードは手札に残っています。";
    delete G.spellAnnouncementPermit;
    return;
  }
  const playedSuccessfully = doPlay(activeHumanSeat(), idx, spellId);
  if(playedSuccessfully&&returnCards)recordFollowerEffect(activeHumanSeat(),"サンラク");
  if (playedSuccessfully && p.hand.length === 0 && G.titleMatchProgress)
    addTitleProgress(activeHumanSeat(), "sunraku_empty");
  selected = null;
  selectedSpell = null;
  if (
    G.pendingGodzilla ||
    G.pendingHulk ||
    G.pendingAruru ||
    G.pendingNeku ||
    G.pendingHoshinoAi ||
    G.pendingMadoka ||
    G.pendingGuri ||
    G.pendingGura ||
    G.pendingNeito ||
    G.pendingSpiderMan
  ) {
    render();
    return;
  }
  afterAction(activeHumanSeat());
}
function newGame() {
  clearMagnetoEntry();
  clearInfinityEntry(false);
  clearPantherEntry(false);
  clearFrierenEntry();
  clearMarvelEntry();
  clearBocchiEntry(false);
  stopDeckBuilderBgm(true,false);
  clearShikiScene();
  locked=false;
  resetMatchOutcome();
  window.stopLightEntry?.();
  window.stopDoomEntry?.();
  window.stopHulkEntry?.();
  window.stopSpidermanEntry?.();
  window.stopJokerEntry?.();
  window.stopSailorMoonEntry?.();window.stopSaitamaEntry?.();
  clearSpellUse();
  clearSpellAnnouncement();
  document.getElementById("matchLogHistory")?.remove();
  window.stopMadokaEntry?.();
  window.stopAvaEntry?.();
  window.stopLuxordEntry?.();
  window.stopArceusEntry?.();
  window.stopHomuraRewind?.();
  window.stopSurtMeteors?.();
  window.stopZomaEntry?.();
  window.stopTomodachiEntry?.();
  cancelZomaBgm();
  cpuDifficulty=localStorage.getItem("daishugo.cpuDifficulty")||cpuDifficulty;
  sunrakuState = null;
  pendingSuperMushroom = null;
  G = {
    matchId: Date.now()+"-"+Math.random(),
    players: [
      {
        name: "あなた",
        human: true,
        hand: [],
        deck: [],
        grave: [],
        cost: 3,
        passed: false,
        activated: false,
      },
      {
        name: "CPU A",
        hand: [],
        deck: [],
        grave: [],
        cost: 3,
        passed: false,
        activated: false,
      },
      {
        name: "CPU B",
        hand: [],
        deck: [],
        grave: [],
        cost: 3,
        passed: false,
        activated: false,
      },
    ],
    field: [],
    current: 0,
    lead: 0,
    passes: 0,
    turn: 0,
    revolution: false,
    sherryRestoreRevolution: null,
    sherryRestoreConflict: null,
    conflict: false,
    forbiddenNumber: null,
    forbiddenNumbers: [],
    pendingCureLemonade: false,
    cureLemonadeOwner: null,
    cureLemonadeChoices: [],
    winner: null,
    pendingGodzilla: false,
    godzillaResolved: false,
    pendingGuri: false,
    pendingGura: false,
    pendingMadoka: false,
    pendingVibranium: null,
    madokaPickMode: "madoka",
    madokaOwner: null,
    pendingHulk: false,
    hulkResolved: false,
    pendingAruru: false,
    aruruSelections: [],
    aruruResolved: false,
    pendingNeku: false,
    pendingHoshinoAi: false,
    hoshinoAiOwner: null,
    hoshinoAiSelections: [[], [], []],
    nekuSelections: [null, null, null],
    nekuConfirmed: [false, false, false],
    pendingNeito: false,
    pendingSpiderMan: false,
    neitoChoice: "",
    gabrielBuffOwner: null,
    gabrielPendingOwner: null,
    newWordBuffOwner: null,
    newWordPendingOwner: null,
    makimaPending: false,
    makimaActive: false,
    logs: [],
    titleMatchProgress: {
      ...Object.fromEntries(DAISHUGO_NEW_TITLE_IDS.map(k=>[k,0])),
      roxas_zero: 0,
      neito_play: 0,
      horus_gendo: 0,
      surt_4plus: 0,
      sunraku_empty: 0,
      spiderman_english: 0,
      kumagawa_l: 0,
      madoka_play: 0,
      five_six_deck: 0,
      kuchipatchi_field: 0,
      tokimeki_effect: 0,
      chizuko_takina_combo: 0,
      curry_field: 0,
      haruhi_target: 0,
      extreme_double_flow: 0,
      wandering_fighter_ryu: 0,
      bell_angel_effect: 0,
      barrier_rush_ayashishi: 0,
    },
    titleProgressCommitted: false,
  };
  if (onlineMode) {
    if (!window.onlineSeats)
      throw new Error("オンラインの席情報がありません。");
    G.players = window.onlineSeats.map((seat, i) => ({
      name: seat.name,
      uid: seat.uid || null,
      human: !!seat.human,
      hand: [],
      deck: [],
      grave: [],
      cost: 3,
      passed: false,
      activated: false,
    }));
  } else G.players[0].name = loadPlayerName();
  G.nekuSelections=G.players.map(()=>null);
  G.nekuConfirmed=G.players.map(()=>false);
  G.hoshinoAiSelections=G.players.map(()=>[]);
  G.hoshinoAiConfirmed=G.players.map(()=>false);
  let soloDeck;
  if(!onlineMode){
    try { soloDeck=readMenuDeckInfo().cards; }
    catch(error){
      soloDeck=cloneStarterNames();
      log("保存デッキを使用できないため、この試合は初期デッキで開始します。"+error.message);
    }
  }
  G.players.forEach((p, i) => {
    p.doomAI=!p.human && cpuDifficulty==="doom05";
    if(p.doomAI)p.strategy=Object.keys(strategyCores)[Math.floor(Math.random()*Object.keys(strategyCores).length)];
    const names = p.human
      ? onlineMode
        ? window.onlineSeats[i].deckNames
        : soloDeck
      : p.doomAI ? buildStrategyDeck(p.strategy) : buildComDeckNames();
    const deck = mkDeck(names);
    const soulIndex=deck.findIndex(card=>card.name==='ソウルストーン'&&card.tokenSource==='サノス');
    const soul=soulIndex>=0?deck.splice(soulIndex,1)[0]:null;
    p.hand = deck.splice(0, 5);
    // A follower is required for every seat's opening selection.
    if(!p.hand.some(card=>card.kind==='follower')){
      const next=deck.findIndex(card=>card.kind==='follower');
      [p.hand[0],deck[next]]=[deck[next],p.hand[0]];
    }
    if(soul){p.hand.push(soul);p.infinityStoneDeck=true;log(p.name+'：ソウルストーンを初期手札に加えました。');}
    p.deck = deck;
  });
  G.players.forEach((p,i)=>{p.turnVisits=0;p.titleName=onlineMode?window.onlineSeats[i].titleName||"":i===0?selectedTitle()?.name||"":"";});
  selected = null;
  selectedSpell = null;
  log(
    G.players.some(p=>p.doomAI) ? G.players.filter(p=>p.doomAI).map(p=>p.name+"："+p.strategy+"（V0.5）").join(" ／ ") : "COMはデッキ作成画面の実装済み全カードから、相性・効果・コストバランスを考慮して35枚デッキをランダム構築しました。",
  );
  log(
    "ゲーム開始。各プレイヤーは5枚引きました。実装済みのカード効果が有効です。",
  );
  initialLead();
  render();
}
function initialLead() {
  G.initialLeadPending = true;
  G.initialLeadChoices = G.players.map((p) => {
    if (p.human) return null;
    const cards = p.hand.filter((c) => c.kind === "follower");
    if(p.doomAI)return cards.slice().sort((a,b)=>openingPriority(b,p)-openingPriority(a,p)||compareStart(b,a))[0]?.id||null;
    return (
      cards.reduce(
        (best, c) => (!best || compareStart(c, best) > 0 ? c : best),
        null,
      )?.id || null
    );
  });
  G.initialLeadConfirmed = G.players.map(
    (p, i) => !p.human && !!G.initialLeadChoices[i],
  );
  log("先攻決定：各プレイヤーが手札からフォロワーを1枚選んでいます。");
  renderInitialLead();
}
function renderInitialLead() {
  const modal = document.getElementById("initialLeadModal");
  if (!modal) return;
  modal.hidden=!G?.initialLeadPending;
  modal.setAttribute("aria-hidden",String(modal.hidden));
  modal.style.display = G?.initialLeadPending ? "flex" : "none";
  if (!G?.initialLeadPending) return;
  const seat = activeHumanSeat(),
    p = G.players[seat],
    done = !!G.initialLeadConfirmed[seat];
  document.getElementById("initialLeadChoices").innerHTML = p.hand
    .filter((c) => c.kind === "follower")
    .map(
      (c) =>
        `<button type="button" class="initial-lead-card ${G.initialLeadChoices[seat] === c.id ? "primary" : ""}" data-initial-lead-card="${c.id}" ${done ? "disabled" : ""}>${cardHtml(c,false)}</button>`,
    )
    .join("");
  document.getElementById("initialLeadConfirm").disabled =
    done || !G.initialLeadChoices[seat];
  document.getElementById("initialLeadConfirm").textContent = done
    ? "他のプレイヤーの確定を待っています"
    : "このカードで先攻を決定";
}
function bindInitialLeadControls() {
  document
    .getElementById("initialLeadChoices")
    .addEventListener("click", (e) => {
      const detail = e.target.closest("[data-card-detail-id]");
      if (detail) {
        openCardZoomById(detail.dataset.cardDetailId);
        return;
      }
      const button = e.target.closest("[data-initial-lead-card]");
      if (!button || !G?.initialLeadPending) return;
      const seat = activeHumanSeat();
      if (G.initialLeadConfirmed[seat]) return;
      G.initialLeadChoices[seat] = button.dataset.initialLeadCard;
      renderInitialLead();
    });
  document.getElementById("initialLeadConfirm").onclick = confirmInitialLead;
}
function confirmInitialLead() {
  if (!G?.initialLeadPending) return;
  const seat = activeHumanSeat(),
    id = G.initialLeadChoices[seat];
  if (!id) return;
  if (onlineMode) {
    window.DAISHUGO_ONLINE_ADAPTER.confirmChoice("opening", [id]);
    return;
  }
  G.initialLeadConfirmed[seat] = true;
  resolveOpeningChoices();
  render();
  if (isCpuTurn()) cpuLoop();
}
function resolveOpeningChoices() {
  if (!G?.initialLeadPending || !G.initialLeadConfirmed.every(Boolean))
    return false;
  const chosen = G.players.map((p, i) =>
    p.hand.find((c) => c.id === G.initialLeadChoices[i]),
  );
  if (chosen.some((c) => !c || c.kind !== "follower")) return false;
  const bestCards = shuffle(chosen.map((c,i)=>({c,i})))
    .sort((a,b)=>compareStart(b.c,a.c));
  G.turnOrder=bestCards.map(x=>x.i);
  const best=G.turnOrder[0];
  G.players.forEach((p, i) => {
    p.hand = p.hand.filter((c) => c.id !== chosen[i].id);
    resetSunrakuEffect(chosen[i]);
    p.grave.push(chosen[i]);
    if (!p.hand.length && p.deck.length) p.hand.push(p.deck.pop());
  });
  G.players[best].turnVisits=1;
  G.current = best;
  G.lead = best;
  G.initialLeadPending = false;
  log(
    "先攻決定：" +
      G.turnOrder.map((seat,rank)=>(rank+1)+"番目："+G.players[seat].name).join(" → ") +
      "。各プレイヤーが選んだフォロワーを墓地へ置きました。",
  );
  return true;
}
// Serializable number changes: higher priority wins, ties use the newest effect.
function applyNumberChange(change) {
  G.numberChangeSequence=(G.numberChangeSequence||0)+1;
  G.numberChanges=G.numberChanges||[];
  G.numberChanges.push({...change, priority:Number(change.priority)||0, sequence:G.numberChangeSequence});
}
function activeNumberChange(c) {
  if(!G || c.kind!=='follower')return null;
  const doubleEntry=c.name==='仮面ライダーダブル' && G.field.find(e=>e.card.id===c.id);
  return (G.numberChanges||[]).filter(x=>(!doubleEntry || x.sequence>(doubleEntry.numberChangeAtEntry??0)) && (c.number!=='L'||x.includeL) && (!x.cardIds||x.cardIds.includes(c.id)))
    .reduce((best,x)=>!best||x.priority>best.priority||(x.priority===best.priority&&x.sequence>best.sequence)?x:best,null);
}
function expoActive(){return !!G && Number.isInteger(G.expoUntilRound) && G.turn<=G.expoUntilRound;}
function expoAffects(c,value=fieldNumberWithoutExpo(c)){
  return expoActive()&&c.kind==='follower'&&c.number!=='L'&&value>=4&&value<=7&&G.players.some(p=>p.hand.some(x=>x.id===c.id));
}
function fieldNumber(c) {
  const value=fieldNumberWithoutExpo(c);
  return expoAffects(c,value)?1:value;
}
function fieldNumberWithoutExpo(c) {
 if(c.number==='L')return activeNumberChange(c)?.value ?? Math.max(1,8+(c.goblinNumberDelta||0));
 if(c.kind!=='follower')return 0;
 let n=Number(c.number)||1;
 if(!G)return n;
 const override=activeNumberChange(c);
 if(override && override.priority>=0)return Math.max(1,Math.min(7,Number(override.value)));
 const entry=G.field.find(x=>x.card.id===c.id), owner=G.players.findIndex(p=>p.hand.some(x=>x.id===c.id));
 const seat=owner>=0?owner:entry?.player;
 if(c.name==='仮面ライダーダブル' && entry)return 6;
 if(c.name==='しずくちゃん' && G.field.some(e=>e.card.id!==c.id && isSpirit(e.card)))return 7;
 n+=libraBonus(c,'number');
 n+=c.zomaBonus||0;
 n+=c.goblinNumberDelta||0;
 if(c.name==='サノス'&&powerStoneActive(c))return 7;
 if(G.makimaActive)n+=c.tribe==='英種族'?2:c.tribe==='魔種族'?-2:0;
 if(c.bigLightBoost)n+=1;
 if(seat!=null && seat>=0){
  if(G.gabrielBuffOwner===seat)n++;
  if(G.newWordBuffOwner===seat)n+=2;
  if(c.name==='スルト')n+=Math.floor(G.players[seat].hand.filter(x=>x.id!==c.id).length/5);
 }
 if(c.tribe==='龍種族'&&(entry||owner>=0))n+=G.qurioBonus||0;
 if(c.name==='メルゼナ'&&(entry||owner>=0)&&G.qurioUsed)return 7;
 if(c.name==='ソラ'&&(entry||owner>=0))n+=G.field.filter(x=>x.card.id!==c.id&&x.card.kind==='follower'&&x.card.tribe==='英種族').length;
 return Math.max(1,Math.min(7,n));
}
function currentNumberLabel(c){if(c.kind!=='follower')return String(c.number);const n=fieldNumber(c);return n===8?'L':String(n);}
function num(c) {
  return fieldNumber(c);
}
function compareStart(a, b) {
  let na = num(a),
    nb = num(b);
  if (na !== nb) return na - nb;
  return effectiveBP(a) - effectiveBP(b);
}
function strength(c) {
  const n = fieldNumber(c);
  if (G.conflict) return effectiveBP(c);
  return G.revolution&&n===8?9:currentStrengthOrder().indexOf(n)+1;
}
function effectiveCost(c, p) {
  if(c.kind==="follower"&&c.thanosZeroCost)return 0;
  if(Number.isFinite(c.oilReservedCost))return c.oilReservedCost;
  if(c.name==='戸愚呂弟' && p.hand.length<=3)return 0;
  if (c.name === "ロクサス" && p.grave.some((x) => x.name === "ソラ")) return 0;
  if (c.name === "ジェネシスドラゴン" && p.deck.length === 0) return 0;
  if (
    c.name === "バターカップ" &&
    G &&
    G.field.filter((x) => x.card && x.card.kind === "follower").length >= 2
  )
    return 0;
  return Math.max(0,Number(c.cost)+libraBonus(c,'cost'));
}
function cerebroReturnChoices(player, playedId) {
  const numbers = new Set(player.deck.filter(card => card.kind === "follower" && card.number !== "L")
    .map(card => String(card.sunrakuOriginalNumber || card.number)));
  return player.hand.filter(card => card.kind === "follower" && card.number !== "L" && card.id !== playedId &&
    numbers.has(currentNumberLabel(card)));
}
function canPlay(c, p = G.players[G.current], spell = null) {
  if (!spell && p === G.players[activeHumanSeat()] && c?.id === selected)
    spell = p.hand.find(x=>x.id===selectedSpell);
  if (spell?.name === '見張りのワード' && !spell.excelResolved && !wardTargets(p).length) return false;
  if (spell?.name === 'セレブロ' && !spell.excelResolved && !cerebroReturnChoices(p,c.id).length) return false;
  const bonus=G.qurioBonus, used=G.qurioUsed, expo=G.expoUntilRound;
  if(spell?.name==='20世紀博')G.expoUntilRound=G.turn+1;
  if(spell?.name==='キュリア'){G.qurioBonus=(bonus||0)+2;G.qurioUsed=true;}
  const preview=spell?.name==='鬼人薬' ? {...c,bp:Number(c.bp||0)+4000} : spell?.name==='ビッグライト' ? {...c,bigLightBoost:true} : c;
  try{return canPlayBase(preview,p)||(c.name==='マグニートー'&&!c.magnetoPrepared&&G.field.some(e=>e.card.kind==='follower'&&effectiveCost(e.card,G.players[e.player])===0&&canPlayBase(preview,p,e.card)));}finally{G.qurioBonus=bonus;G.qurioUsed=used;if(expo===undefined)delete G.expoUntilRound;else G.expoUntilRound=expo;}
}
function canPlayBase(c, p, candidateTop=null) {
  if(Number.isInteger(G.spaceStoneRound)&&G.spaceStoneRound===G.turn&&p.followersPlayedRound===G.turn)return false;
  if (p.forcedPassRound===G.turn) return false;
  if (c.kind !== "follower") return false;
  if(G.vegetableRound===G.turn && fieldNumber(c)!==4)return false;
  if (effectiveCost(c, p) > availableCost(p)) return false;
  if (
    G.forbiddenNumber !== null &&
    currentNumberLabel(c) === String(G.forbiddenNumber)
  )
    return false;
  if (
    Array.isArray(G.forbiddenNumbers) &&
    G.forbiddenNumbers.includes(currentNumberLabel(c))
  )
    return false;
  if (!G.field.length) return c.name!=="暁美ほむら";
  let top = candidateTop || G.field[G.field.length - 1].card;
  if (top.name === "梅喧" && [4,5].includes(fieldNumber(c))) return false;
  if (!G.conflict && currentNumberLabel(top) === "L" && c.name === "球磨川禊") return true;
  if (top.name === "雪ミク" && effectiveBP(c) <= effectiveBP(top)) return false;
  if (!G.conflict && fieldNumber(top) === 7 && c.name === "ヒソカ") return true;
  let a = strength(c),
    b = strength(top);
  if (a !== b) return a > b;
  if (G.conflict || G.revolution || a === b) return effectiveBP(c) > effectiveBP(top);
  return false;
}
function render() {
  if(!G){clearMagnetoEntry();clearInfinityEntry(false);clearPantherEntry(false);clearBocchiEntry(false);clearFrierenEntry();clearMarvelEntry();}
  syncShikiPresentation();
  syncLibraPresentation();
  if(G?.winner)doomReview();
  syncBocchiEntry();
  syncGameBgmToDecks();
  if (!G) return;
  syncFollowerVoices();
  renderInitialLead();
  document.body.classList.toggle("revolution-mode", !!G.revolution && !G.conflict);
  document.body.classList.toggle("conflict-mode", !!G.conflict);
  document.getElementById("players").innerHTML = G.players
    .map(
      (p, i) =>
        `<div class="player ${i === G.current && !G.winner ? "active" : ""}"><h3>${p.titleName ? `<div style="font-size:12px;color:#ffe08a;margin-bottom:4px">『${escapeHtml(p.titleName)}』</div>` : ""}${escapeHtml(p.name)}${infinityGemsHtml(p,i)}${i === G.current && !G.winner ? " ◀" : ""}</h3><div class="stats">${G.turnOrder ? `<span class="turn-order-rank">${G.turnOrder.indexOf(i)+1}番目</span>` : ""}<span>手札 <b>${p.hand.length}</b></span><span>山札 <b>${p.deck.length}</b></span><span>残りフォロワー <b>${p.hand.filter((c) => c.kind === "follower").length + p.deck.filter((c) => c.kind === "follower").length}</b></span><button class="grave-count" type="button" onclick="openGraveyard(${i})" aria-label="${escapeHtml(p.name)}の墓地を確認">墓地 <b>${p.grave.length}</b> <span aria-hidden="true">↗</span></button><span>コスト <b>${p.cost}/${p.masterCost?4:3}</b>${costLightsHtml(p.cost,p.masterCost?4:3)}</span></div></div>`,
    )
    .join("");
  document.getElementById("turnTag").textContent = G.winner
    ? G.players[G.winner.index].name + "の勝利"
    : G.players[G.current].name + "の番";
  const orderTag=document.getElementById('strengthOrderTag');
  if(orderTag)orderTag.textContent=G.conflict?'BPの強さ':currentStrengthOrder().map(n=>n===8?'L':n).join('＜');
  document.getElementById("stateTag").textContent =
    (G.conflict ? "抗争状態" : G.revolution ? "革命状態" : "通常状態") +
    (G.forbiddenNumber !== null ? "｜プレイ禁止：" + G.forbiddenNumber : "") +
    (G.forbiddenNumbers?.length
      ? "｜プレイ禁止：" + G.forbiddenNumbers.join("・")
      : "") +
    "｜連続パス " +
    G.passes +
    "/" + G.players.length;
  document.getElementById("deckCount").textContent =
    "山札合計 " + G.players.reduce((a, p) => a + p.deck.length, 0);
  document.getElementById("field").innerHTML = G.field.length
    ? G.field.map((x) => cardHtml(x.card, false, true)).join("")
    : '<div class="field-label">場は空です。フォロワーを出せます。</div>';
  let p = G.players[activeHumanSeat()];
  document.getElementById("handCount").textContent = p.hand.length + "枚";
  const handView = autoSortHand
    ? [...p.hand].sort(compareHandNumbers) : p.hand;
  document.getElementById("hand").innerHTML = handView
    .map((c) => cardHtml(c, true))
    .join("");
  let previewCard =
    p.hand.find((c) => c.id === previewHandId) ||
    p.hand.find((c) => c.id === selected) ||
    p.hand.find((c) => c.id === selectedSpell);
  let preview = document.getElementById("handPreview");
  if (previewCard) {
    preview.classList.add("visible");
    preview.innerHTML =
      cardHtml(previewCard, false, true) +
      '<div class="hand-preview-info"><strong>' +
      escapeHtml(previewCard.name) +
      "</strong><br><strong>カードの効果</strong><br>" +
      cardEffectTextHtml(previewCard) + modifierDetails(previewCard) + originDetails(previewCard) +
      '<button type="button" class="preview-expand" onclick="openCardZoomById(\'' + previewCard.id + '\')">詳細を拡大 ↗</button></div>';
  } else {
    preview.classList.remove("visible");
    preview.innerHTML = "";
  }
  document.getElementById("log").innerHTML = G.logs.filter(isMatchLog).slice(0,80)
    .map((x) => "<div>" + linkedLogHtml(x) + "</div>")
    .join("");
  document.getElementById("notice").textContent = G.winner
    ? "ゲーム終了！「新しいゲーム」で再戦できます。"
    : G.pendingGodzilla ||
        G.pendingHulk ||
        G.pendingAruru ||
        G.pendingNeku ||
        G.pendingMadoka ||
        G.pendingGuri ||
        G.pendingGura
      ? G.pendingGuri
        ? "ぐりの効果処理中です。赤く光っている「ぐら」を選択してください。"
        : G.pendingGura
          ? "ぐらの効果処理中です。赤く光っている「ぐり」を選択してください。"
          : G.pendingGodzilla
            ? "ゴジラの効果処理中です。対象を選択し、完了ボタンを押してください。"
            : G.pendingHulk
              ? "ハルクの効果処理中です。破壊するカードを選択し、完了ボタンを押してください."
              : G.pendingAruru
                ? "アルルの効果処理中です。同じ数字のフォロワーを2枚選び、確認ボタンを押してください。"
                : "ネクの効果処理中です。自分の手札から1枚選び、確認ボタンを押してください。CPUも選択・確認するまでゲームは進行しません。"
      : G.pendingNeito
        ? "ネートの効果処理中です。禁止する数字を選び、効果処理ボタンを押してください。"
        : !isLocalTurn()
          ? "CPUが考えています…"
          : "";
  let chosen = p.hand.find((c) => c.id === selected),
    spell = p.hand.find((c) => c.id === selectedSpell && c.kind === "spell");
  document.getElementById("playBtn").disabled =
    G.winner ||
    !isLocalTurn() ||
    !chosen ||
    !canPlay(chosen, p) ||
    effectiveCost(chosen, p) + (spell ? spell.cost : 0) > availableCost(p, spell);
  document.getElementById("passBtn").disabled = G.winner || !isLocalTurn();
  const effectDoneBtn = document.getElementById("effectDoneBtn");
  effectDoneBtn.style.display =
    G.pendingGodzilla ||
    G.pendingHulk ||
    G.pendingAruru ||
    G.pendingNeku ||
    G.pendingMadoka ||
    G.pendingGuri ||
    G.pendingGura
      ? "inline-block"
      : "none";
  document.getElementById("godzillaSkipBtn").style.display =
    G.pendingGodzilla && !G.godzillaResolved && isLocalTurn() && !G.winner
      ? "inline-block"
      : "none";
  effectDoneBtn.disabled = G.pendingAruru
    ? G.aruruSelections.length !== 2 || G.aruruResolved
    : G.pendingNeku
      ? !G.nekuSelections[activeHumanSeat()] ||
        G.nekuConfirmed[activeHumanSeat()]
      : !(G.pendingGodzilla || G.pendingHulk) ||
        !(G.godzillaResolved || G.hulkResolved);
  effectDoneBtn.textContent = G.pendingAruru
    ? "選択した2枚を確定して破壊"
    : G.pendingNeku
      ? "選択したカードを確定して破壊"
      : G.pendingHulk
        ? "ハルクの効果処理完了・次のプレイヤーへ"
        : "効果処理完了・次のプレイヤーへ";
  const neitoPanel = document.getElementById("neitoPanel");
  neitoPanel.style.display = G.pendingNeito ? "block" : "none";
  document.getElementById("restrictionTitle").textContent = G.pendingSpiderMan
    ? "スパイダーマンの効果処理"
    : "ネートの効果処理";
  document.getElementById("restrictionDescription").textContent =
    G.pendingSpiderMan
      ? "スパイダーマンの効果で数字7が自動選択されています。「効果処理」を押して確定してください。確定するまでゲームは進行しません。"
      : "禁止する数字を1〜7から1つ選び、「効果処理」ボタンを押してください。選択するまでゲームは進行しません。";
  document.getElementById("neitoNumbers").innerHTML = (
    G.pendingSpiderMan ? [7] : [1, 2, 3, 4, 5, 6, 7]
  )
    .map(
      (n) =>
        '<button type="button" data-neito-number="' +
        n +
        '" class="' +
        (String(G.neitoChoice) === String(n) ? "primary" : "") +
        '" ' +
        (G.pendingSpiderMan ? "disabled" : "") +
        ">" +
        n +
        "</button>",
    )
    .join("");
  document.getElementById("neitoDoneBtn").disabled =
    !(G.pendingNeito || G.pendingSpiderMan) || !G.neitoChoice;
  document.getElementById("playBtn").disabled =
    document.getElementById("playBtn").disabled ||
    G.pendingGodzilla ||
    G.pendingHulk ||
    G.pendingAruru ||
    G.pendingNeku ||
    G.pendingMadoka ||
    G.pendingGuri ||
    G.pendingGura ||
    G.pendingNeito ||
    G.pendingSpiderMan;
  document.getElementById("passBtn").disabled =
    document.getElementById("passBtn").disabled ||
    G.pendingGodzilla ||
    G.pendingHulk ||
    G.pendingAruru ||
    G.pendingNeku ||
    G.pendingMadoka ||
    G.pendingGuri ||
    G.pendingGura ||
    G.pendingNeito ||
    G.pendingSpiderMan ||
    !!pendingSuperMushroom;
  if (pendingSuperMushroom) {
    document.getElementById("notice").textContent =
      "スーパーキノコの効果処理中です。出すフォロワーとスペル以外の手札を1枚タップして破壊してください。";
  }
  const bellAngelCanTrigger = (card) =>
    card && card.name === "ベルエンジェル" && card.kind === "follower";
  const bellAngelTargetIds = new Set();
  if (isLocalTurn() && !G.winner) {
    if (G.pendingHulk && !G.hulkResolved) {
      p.hand
        .filter((c) => bellAngelCanTrigger(c))
        .forEach((c) => bellAngelTargetIds.add(c.id));
    }
    if (G.pendingNeku) {
      p.hand
        .filter((c) => bellAngelCanTrigger(c))
        .forEach((c) => bellAngelTargetIds.add(c.id));
    }
    if (G.pendingAruru && G.aruruSelections.length < 2) {
      // アルルは同じ数字のフォロワー2枚が必要。ベルエンジェルは数字1。
      const selectedCards = G.aruruSelections
        .map((id) => p.hand.find((c) => c.id === id))
        .filter(Boolean);
      const hasNumberOne = p.hand.some(
        (c) => c.name === "ベルエンジェル" && !G.aruruSelections.includes(c.id),
      );
      const first = selectedCards[0];
      if (hasNumberOne && (!first || currentNumberLabel(first) === "1")) {
        p.hand
          .filter(
            (c) =>
              c.name === "ベルエンジェル" && !G.aruruSelections.includes(c.id),
          )
          .forEach((c) => bellAngelTargetIds.add(c.id));
      }
    }
  }
  document.querySelectorAll(".hand .card").forEach((el) => {
    el.classList.toggle(
      "selected",
      el.dataset.id === selected || el.dataset.id === selectedSpell,
    );
    const target =
      (G.pendingGodzilla &&
        !G.godzillaResolved &&
        G.players[activeHumanSeat()].hand.some(
          (c) =>
            c.id === el.dataset.id &&
            c.kind === "follower" &&
            fieldNumber(c) >= 5,
        )) ||
      (G.pendingHulk &&
        !G.hulkResolved &&
        G.players[activeHumanSeat()].hand.some(
          (c) => c.id === el.dataset.id,
        )) ||
      (G.pendingNeku &&
        !G.nekuSelections[activeHumanSeat()] &&
        G.players[activeHumanSeat()].hand.some((c) => c.id === el.dataset.id));
    el.classList.toggle("godzilla-target", !!target);
    const bellTarget = bellAngelTargetIds.has(el.dataset.id);
    el.classList.toggle("bell-angel-target", bellTarget);
    if (bellTarget)
      el.title =
        "ベルエンジェルの効果が発動する破壊対象候補です（Lフォロワーの効果を除く）。";
    else if (target)
      el.title = "ゴジラの効果で破壊できるカード：クリックして選択";
  });
  renderResultPresentation();
  placeUnifiedPickers();
  renderSunrakuPanel();
  if (onlineMode && G.winner) commitOnlineTitles();
  renderClassicPicker();
  renderDeathNote();
  renderExcelChoice();
  syncConanEntry();
  syncGasEntry();
  syncZenmaiEntry();
  syncSatanEntry();
  syncTanjiroEntry();
  renderRufusShot();
  syncLemonChains();
  if(G.pendingCureLemonade && (!onlineMode || G.cureLemonadeOwner===activeHumanSeat()))showCureLemonadePicker();
  else {const el=document.getElementById('cureLemonadeModal');if(el){el.style.display='none';el.classList.remove('open');}}
  refreshActionPermissions();
  renderMatchOutcome();
  syncHomuraRewind();
  window.renderLocalTurnNotice?.();
  renderBattleLayout();
  renderSpellAnnouncement();
  syncMagnetoEntry();
  syncInfinityEntry();
  syncPantherEntry();
  syncFrierenEntry();
  syncMarvelEntry();
  notifyGameChanged();
}
let selectedMadokaId = null;
let selectedMadokaIds = [];
function isChizukoNoEffectFollower(card) {
  return (
    !!card &&
    card.kind === "follower" &&
    [
      "ゴブリン",
      "リュウ",
      "カレーパンマン",
      "くちぱっち",
      "青眼の白龍",
      "封印されし者の右腕",
      "封印されし者の左腕",
      "封印されし者の右足",
      "封印されし者の左足",
    ].includes(String(card.name || "").trim())
  );
}
function showMadokaDeck() {
  if (onlineMode && (!G || !canOperateEffect(G.madokaOwner))) return;
  if (!G || !G.pendingMadoka) return;
  const p = G.players[G.madokaOwner];
  const mode = G.madokaPickMode || "madoka";
  const isRibbon = mode === "ribbon",
    isWesker = mode === "wesker",
    isGura = mode === "gura",
    isHorus = mode === "horus",
    isVibranium = mode === "vibranium",
    isChizuko = mode === "chizuko";
  const modal = document.getElementById("madokaModal");
  selectedMadokaId = null;
  selectedMadokaIds = [];
  document.getElementById("madokaTitle").textContent = isChizuko
    ? "錦木千束：山札から「効果なし」のフォロワーを最大3枚選択"
    : isRibbon
      ? "リボンちゃん：墓地から数字5・6のフォロワーを選択"
      : isWesker
        ? "ウェスカー：墓地から数字5以下の魔種族フォロワーを選択"
        : isVibranium
          ? "ヴィブラニウム：山札から数字3以下のフォロワーを選択"
          : isHorus
            ? "ホルス：山札から神種族フォロワーを選択"
            : isGura
              ? "ぐら：山札からカードを選択"
              : "鹿目まどか：山札から魔種族フォロワーを選択";
  const source = isRibbon || isWesker ? p.grave : p.deck;
  document.getElementById("madokaSummary").textContent =
    (isRibbon || isWesker ? "墓地：" : "山札：") +
    source.length +
    "枚｜" +
    (isChizuko
      ? "効果なしのフォロワーを1〜3枚選択してください。選択後「手札に加える」を押してください。"
      : isRibbon
        ? "数字5または6のフォロワーを選択してください。"
        : isWesker
          ? "数字5以下の魔種族フォロワーを1枚選択してください。"
          : "");
  document.getElementById("ribbonPickLayout").style.display =
    "block";
  document.getElementById("madokaAddBtn").textContent = "手札に加える";
  const weskerSkip = document.getElementById("weskerSkipBtn");
  if (weskerSkip) weskerSkip.style.display = isWesker ? "inline-block" : "none";
  document.getElementById("madokaList").innerHTML =
    source
      .map((c) => {
        const noEffect =
          !String(c.effect || "").trim() ||
          /^(（効果なし）|\(効果なし\)|効果なし|（なし）|なし)$/.test(
            String(c.effect || "").trim(),
          );
        const eligible =
          isGura || c.kind === "follower" &&
          (isChizuko
            ? isChizukoNoEffectFollower(c)
            : isRibbon
              ? ["5", "6"].includes(currentNumberLabel(c))
              : isWesker
                ? c.tribe === "魔種族" && fieldNumber(c) <= 5
                : isVibranium
                  ? fieldNumber(c) <= 3
                  : isHorus
                    ? c.tribe === "神種族"
                    : isGura || c.tribe === "魔種族");
        let html = cardHtml(c, false);
        html = html.replace(
          'class="card  ',
          'class="card madoka-pick-card ' +
            (eligible ? "madoka-eligible" : "madoka-ineligible") +
            " ",
        );
        html = html.replace(
          'data-id="' + c.id + '"',
          'data-id="' +
            c.id +
            '" data-madoka-id="' +
            c.id +
            '" role="button" tabindex="0" onclick="selectMadokaDeckCard(\'' +
            c.id +
            "')\" " +
            (eligible
              ? 'title="クリックして選択"'
              : 'aria-disabled="true" title="選択不可"'),
        );
        return html;
      })
      .join("") ||
    '<div class="grave-empty">' +
      (isRibbon ? "墓地にカードがありません。" : "山札がありません。") +
      "</div>";
  document.getElementById("ribbonDetail").innerHTML =
    '<div class="muted"></div>';
  document.getElementById("madokaAddBtn").disabled = true;
  modal.hidden = false;
  modal.style.display = "flex";
  modal.style.visibility = "visible";
  modal.style.pointerEvents = "auto";
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}
function selectMadokaDeckCard(id) {
  if (onlineMode && (!G || !canOperateEffect(G.madokaOwner))) return;
  if (!G || !G.pendingMadoka) return;
  const p = G.players[G.madokaOwner],
    mode = G.madokaPickMode || "madoka",
    isRibbon = mode === "ribbon",
    isWesker = mode === "wesker",
    isChizuko = mode === "chizuko",
    source = isRibbon || isWesker ? p.grave : p.deck,
    c = source.find((x) => x.id === id);
  if (!c) return;
  const noEffect =
    !String(c.effect || "").trim() ||
    /^(（効果なし）|\(効果なし\)|効果なし|（なし）|なし)$/.test(
      String(c.effect || "").trim(),
    );
  const eligible =
    mode === "gura" || c.kind === "follower" &&
    (isChizuko
      ? isChizukoNoEffectFollower(c)
      : isRibbon
        ? ["5", "6"].includes(currentNumberLabel(c))
        : isWesker
          ? c.tribe === "魔種族" && fieldNumber(c) <= 5
          : mode === "vibranium"
            ? fieldNumber(c) <= 3
            : mode === "gura" ||
              (mode === "horus" ? c.tribe === "神種族" : c.tribe === "魔種族"));
  if (eligible && isChizuko) {
    if (selectedMadokaIds.includes(id))
      selectedMadokaIds = selectedMadokaIds.filter((x) => x !== id);
    else if (selectedMadokaIds.length < 3) selectedMadokaIds.push(id);
    selectedMadokaId = selectedMadokaIds[0] || null;
    document
      .querySelectorAll("#madokaList [data-madoka-id]")
      .forEach((el) =>
        el.classList.toggle(
          "madoka-selected",
          selectedMadokaIds.includes(el.dataset.madokaId),
        ),
      );
    document.getElementById("madokaAddBtn").disabled =
      selectedMadokaIds.length === 0;
    document.getElementById("madokaSummary").textContent =
      "選択中：" + selectedMadokaIds.length + " / 3枚｜「手札に加える」で確定";
  } else if (eligible) {
    selectedMadokaId = id;
    document
      .querySelectorAll("#madokaList [data-madoka-id]")
      .forEach((el) =>
        el.classList.toggle("madoka-selected", el.dataset.madokaId === id),
      );
    document.getElementById("madokaAddBtn").disabled = false;
    document.getElementById("madokaSummary").textContent =
      "選択中：" + c.name + "｜「手札に加える」を押してください。";
  }
  if (isRibbon || isWesker) {
    document.getElementById("ribbonDetail").innerHTML =
      cardHtml(c, false) +
      '<div class="ribbon-detail-info"><strong>' +
      escapeHtml(c.name) +
      "</strong><p>数字：" +
      escapeHtml(currentNumberLabel(c)) +
      "｜コスト：" +
      escapeHtml(String(c.cost)) +
      "</p><p>種族：" +
      escapeHtml(c.tribe || "種族なし") +
      "<br>BP：" +
      Number(c.bp || 0).toLocaleString() +
      "</p><p><strong>効果テキスト</strong><br>" +
      cardEffectTextHtml(c) +
      "</p>" + modifierDetails(c) + originDetails(c) + "</div>";
  }
}
function skipWeskerPick() {
  if (onlineMode && (!G || !canOperateEffect(G.madokaOwner))) return;
  if (!G || !G.pendingMadoka || G.madokaPickMode !== "wesker") return;
  const pi = G.madokaOwner;
  G.pendingMadoka = false;
  G.madokaOwner = null;
  G.madokaPickMode = "madoka";
  selectedMadokaId = null;
  selectedMadokaIds = [];
  const modal = document.getElementById("madokaModal");
  modal.classList.remove("open");
  modal.hidden = true;
  modal.style.display = "none";
  modal.style.visibility = "hidden";
  modal.style.pointerEvents = "none";
  modal.setAttribute("aria-hidden", "true");
  closeCardZoom();
  selected = null;
  selectedSpell = null;
  log(
    "ウェスカーのファンファーレ：墓地からフォロワーを手札に加えないことを選択しました。",
  );
  checkWinner();
  render();
  if (!G.winner) afterAction(pi);
}
function confirmMadokaPick() {
  if (G && G.madokaPickMode === "chizuko") {
    if (!selectedMadokaIds.length) return;
    resolveMadokaPick(selectedMadokaIds.slice());
    return;
  }
  if (!selectedMadokaId) return;
  resolveMadokaPick(selectedMadokaId);
}
function resolveMadokaPick(id) {
  if(G?.pendingMadoka && !G.effectResultContext)startEffectResults(G.madokaOwner,({vibranium:"ヴィブラニウム",wesker:"ウェスカー",ribbon:"リボンちゃん",chizuko:"錦木千束",horus:"ホルス",gura:"ぐら"})[G.madokaPickMode]||"鹿目まどか");
  if (onlineMode && (!G || !canOperateEffect(G.madokaOwner))) return;
  if (!G || !G.pendingMadoka) return;
  const pi = G.madokaOwner,
    p = G.players[pi],
    mode = G.madokaPickMode || "madoka",
    isRibbon = mode === "ribbon",
    isWesker = mode === "wesker",
    isGura = mode === "gura",
    isHorus = mode === "horus",
    isVibranium = mode === "vibranium",
    isChizuko = mode === "chizuko",
    source = isRibbon || isWesker ? p.grave : p.deck;
  if (isChizuko) {
    const ids = Array.isArray(id) ? id : [id];
    const unique = [...new Set(ids)].slice(0, 3);
    const chosen = unique
      .map((x) => source.find((c) => c.id === x))
      .filter((c) => isChizukoNoEffectFollower(c));
    if (!chosen.length) return;
    chosen.forEach((c) => {
      c.chizukoTitleMarked = true;
      const ix = source.findIndex((x) => x.id === c.id);
      if (ix >= 0) {
        source.splice(ix, 1);
        p.hand.push(c);
      }
    });
    p.deck = shuffle(p.deck);
    G.pendingMadoka = false;
    G.madokaOwner = null;
    G.madokaPickMode = "madoka";
    selectedMadokaId = null;
    selectedMadokaIds = [];
    const pickModal = document.getElementById("madokaModal");
    pickModal.classList.remove("open");
    pickModal.hidden = true;
    pickModal.style.display = "none";
    pickModal.style.visibility = "hidden";
    pickModal.style.pointerEvents = "none";
    pickModal.setAttribute("aria-hidden", "true");
    closeCardZoom();
    selected = null;
    selectedSpell = null;
    log(
      "錦木千束のファンファーレ：山札から「効果なし」のフォロワー" +
        chosen.length +
        "枚（" +
        chosen.map((c) => "「" + c.name + "」").join("、") +
        "）を手札に加え、その後山札をシャッフルしました。",
    );
    checkWinner();
    render();
    if (!G.winner) afterAction(pi);
    return;
  }
  const ix = source.findIndex((c) => c.id === id);
  if (ix < 0) return;
  const c = source[ix];
  if (
    (!isGura && c.kind !== "follower") ||
    (isRibbon
      ? !["5", "6"].includes(currentNumberLabel(c))
      : isWesker
        ? c.tribe !== "魔種族" || fieldNumber(c) > 5
        : isVibranium
          ? fieldNumber(c) > 3
          : isHorus
            ? c.tribe !== "神種族"
            : !isGura && c.tribe !== "魔種族")
  )
    return;
  source.splice(ix, 1);
  p.hand.push(c);
  if(isWesker) { addTitleProgress(pi,"wesker_recover"); recordFollowerEffect(pi,"ウェスカー"); }
  if (pi >= 0 && isHorus && c.name === "碇ゲンドウ" && G.titleMatchProgress)
    addTitleProgress(pi, "horus_gendo");
  if (!isRibbon && !isWesker) p.deck = shuffle(p.deck);
  G.pendingMadoka = false;
  G.madokaOwner = null;
  G.madokaPickMode = "madoka";
  selectedMadokaId = null;
  selectedMadokaIds = [];
  const pickModal = document.getElementById("madokaModal");
  pickModal.classList.remove("open");
  pickModal.hidden = true;
  pickModal.style.display = "none";
  pickModal.style.visibility = "hidden";
  pickModal.style.pointerEvents = "none";
  pickModal.setAttribute("aria-hidden", "true");
  closeCardZoom();
  if (isVibranium) {
    collectEffectResults();G.effectResultContext=null;
    const pending = G.pendingVibranium;
    G.pendingVibranium = null;
    log(
      "ヴィブラニウムの効果：山札から数字" +
        c.number +
        "のフォロワー「" +
        c.name +
        "」を相手に見せて手札に加え、その後山札をシャッフルしました。",
    );
    selected = null;
    selectedSpell = null;
    const idx = p.hand.findIndex((x) => x.id === pending.followerId);
    if (idx >= 0 && doPlay(pi, idx, pending.spellId)) {
      render();
      if (!G.winner) afterAction(pi);
    } else {
      render();
      document.getElementById("notice").textContent =
        "ヴィブラニウムの効果は解決しましたが、フォロワーを出せませんでした。";
    }
    return;
  }
  selected = null;
  selectedSpell = null;
  log(
    isRibbon
      ? "リボンちゃんのファンファーレ：墓地から数字" +
          c.number +
          "のフォロワー「" +
          c.name +
          "」を手札に加えました。"
      : isWesker
        ? "ウェスカーのファンファーレ：墓地から数字" +
          c.number +
          "の魔種族フォロワー「" +
          c.name +
          "」を手札に加えました。"
        : isHorus
          ? "ホルスのファンファーレ：山札から神種族フォロワー「" +
            c.name +
            "」を手札に加え、その後山札をシャッフルしました。"
          : isGura
            ? "ぐらのファンファーレ：山札からカード「" +
              c.name +
              "」を手札に加え、その後山札をシャッフルしました。"
            : "鹿目まどかのファンファーレ：山札から魔種族フォロワー「" +
              c.name +
              "」を手札に加えました。その後、山札をシャッフルしました。",
  );
  checkWinner();
  render();
  if (!G.winner) afterAction(pi);
}
function handSortRank(card) {
  if (card.kind === "spell" || card.number === "S") return 9;
  if (currentNumberLabel(card).toUpperCase() === "L") return 8;
  const number = fieldNumber(card);
  return Number.isFinite(number) ? number : 10;
}
function compareHandNumbers(a, b) {
  return handSortRank(a) - handSortRank(b);
}

function cardHtml(c, hand, zoomable = false) {
  const game = G || {
    players: [],
    field: [],
    gabrielBuffOwner: null,
    newWordBuffOwner: null,
    makimaActive: false,
  };
  const emptyOwner = { hand: [], grave: [], deck: [] };
  const fieldEntry = game.field.find((x) => x.card.id === c.id);
  const owner = hand
    ? game.players[activeHumanSeat()] || emptyOwner
    : fieldEntry
      ? game.players[fieldEntry.player] || emptyOwner
      : game.players[activeHumanSeat()] || emptyOwner;
  const freeRoxas =
    c.name === "ロクサス" && owner.grave.some((x) => x.name === "ソラ");
  const freeGenesis =
    c.name === "ジェネシスドラゴン" && owner.deck.length === 0;
  const freeButtercup =
    c.name === "バターカップ" &&
    hand &&
    game.field.filter((x) => x.card && x.card.kind === "follower").length >= 2;
  const freeCost = freeRoxas || freeGenesis || freeButtercup;
  const shownCost = G && cardOwner(c)>=0 ? effectiveCost(c,G.players[cardOwner(c)]) : Number(c.cost);
  const originalCost = Number(DATA.catalog.find(x=>x.name===c.name)?.cost ?? c.cost);
  const costReduced = shownCost < originalCost;
  const arceusReduced = !!c.arceusDiscount && c.kind === "follower" && Number(c.cost) < Number(DATA.catalog.find(x=>x.name===c.name)?.cost ?? c.cost);
  const guriTarget = !!(
    hand &&
    ((game.pendingGuri && c.name === "ぐら") ||
      (game.pendingGura && c.name === "ぐり"))
  );
  const blocked = !!(
    hand &&
    game.forbiddenNumber !== null &&
    c.kind === "follower" &&
    currentNumberLabel(c) === String(game.forbiddenNumber)
  );
  const effectSelection = !!(
    hand &&
    (game.pendingGodzilla ||
      game.pendingHulk ||
      game.pendingAruru ||
      game.pendingNeku)
  );
  const selectableForEffect = !!(
    effectSelection &&
    (game.pendingHulk ||
      game.pendingNeku ||
      (game.pendingGodzilla &&
        c.kind === "follower" &&
        fieldNumber(c) >= 5) ||
      (game.pendingAruru &&
        c.kind === "follower" &&
        !game.aruruSelections.includes(c.id) &&
        (!game.aruruSelections.length ||
          game.players[activeHumanSeat()].hand.some(
            (x) => x.id === game.aruruSelections[0] && currentNumberLabel(x) === currentNumberLabel(c),
          ))))
  );
  const unplayable = !!(
    hand &&
    c.kind === "follower" &&
    !(
      game.players[activeHumanSeat()] &&
      canPlay(c, game.players[activeHumanSeat()])
    ) &&
    !selectableForEffect
  );
  // Compare the final displayed values, after priority, caps and stacked effects.
  const original = DATA.catalog.find(x=>x.name===c.name) || c;
  const originalNumber = original.number === 'L' ? 8 : Number(c.sunrakuOriginalNumber || original.number);
  const displayedNumber = fieldNumber(c);
  const numberUp = c.kind === 'follower' && displayedNumber > originalNumber;
  const numberDown = c.kind === 'follower' && displayedNumber < originalNumber;
  const displayedBP = effectiveBP(c);
  const originalBP = Number(original.bp || 0);
  const bpUp = c.kind === 'follower' && displayedBP > originalBP;
  const bpDown = c.kind === 'follower' && displayedBP < originalBP;
  const doomColor = activeNumberChange(c)?.source === 'ドクタードゥーム';
  const shownNumber = c.kind === "spell" ? "術" : currentNumberLabel(c);
  const avaDecorated = !!(c.avaBlessedByAva && fieldEntry);
  const click = hand
    ? "onclick=\"selectCard('" + c.id + "')\""
    : zoomable
      ? "onclick=\"openCardZoomById('" + c.id + "')\""
      : "";
  return `<div class="card ${avaDecorated ? "ava-blessing" : ""} ${numberUp ? "sora-number-changed" : ""} ${numberDown ? "makima-negative-number" : ""} ${bpUp ? "demon-drug-boost" : ""} ${bpDown ? "bp-reduced" : ""} ${guriTarget ? "guri-target-glow" : ""} ${hand && selected === c.id ? "selected" : ""} ${blocked ? "neito-blocked" : ""} ${unplayable ? "unplayable" : ""}" data-num="${doomColor ? "4" : c.kind === "spell" ? "S" : c.sunrakuBoost && c.sunrakuOriginalNumber ? c.sunrakuOriginalNumber : c.number}" data-id="${c.id}" ${click} title="${blocked ? "効果によりプレイ不可。場が流れるまで禁止。 " : ""}${escapeHtml(c.effect)}"><span class="cost ${costReduced ? "roxas-free cost-reduced" : ""}" data-cost="${shownCost}" title="${costReduced ? "効果でコストが" + originalCost + "から" + shownCost + "に減少" : ""}">${shownCost}</span><div class="num">${shownNumber}</div><div class="name">${escapeHtml(c.name)}</div><div class="meta">${c.kind === "spell" ? "スペル" : c.tribe ? escapeHtml(c.tribe) : "種族なし"}</div><div class="meta bp-meta">${c.number === "S" ? "スペル" : "BP " + displayedBP.toLocaleString()}</div><div class="effect">${cardEffectTextHtml(c)}</div>${c.kind === "follower" ? tribeIconHtml(c.tribe) : ""}</div>`;
}
function openCardZoom(card) {
  if (!card) return;
  const modal = document.getElementById("cardZoomModal");
  const dialog = document.getElementById("cardZoomDialog");
  if (!modal || !dialog) return;
  /* iPhone Safari: deckOverlayの内側に残すと重なり順やスクロールで隠れるため、必ずbody直下に移す */ if (
    modal.parentElement !== document.body
  )
    document.body.appendChild(modal);
  const isHandCard = !!(
    G &&
    G.players &&
    G.players.some((p) => p.hand.some((c) => c.id === card.id))
  );
  dialog.innerHTML =
    cardHtml(card, false) +
    '<div class="card-zoom-info"><strong>' +
    escapeHtml(card.name) +
    "</strong><p>数字：" +
    escapeHtml(card.number === "S" ? "スペル" : currentNumberLabel(card)) +
    "｜コスト：" +
    escapeHtml(String(cardOwner(card)>=0?effectiveCost(card,G.players[cardOwner(card)]):card.cost)) +
    "</p><p>" +
    (card.kind === "follower"
      ? "種族：" +
        escapeHtml(card.tribe || "種族なし") +
        "<br>BP：" +
        effectiveBP(card).toLocaleString()
      : "種類：スペル") +
    "</p><p><strong>効果テキスト</strong><br>" +
    cardEffectTextHtml(card) +
    "</p>" + modifierDetails(card) + originDetails(card) +
    (isHandCard &&
    G.players[activeHumanSeat()].hand.some((c) => c.id === card.id)
      ? '<button type="button" class="zoom-play-card" onclick="closeCardZoom();selectCard(\'' +
        card.id +
        "')\">このカードを選択／プレイ</button>"
      : "") +
    "</div>";
  modal.style.setProperty("display", "flex", "important");
  modal.style.setProperty("position", "fixed", "important");
  modal.style.setProperty("inset", "0", "important");
  modal.style.setProperty("z-index", "99999", "important");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("card-zoom-open");
}
function openCardZoomById(id) {
  if (!G) return;
  let card = G.field.map((x) => x.card).find((c) => c.id === id);
  if (!card)
    for (const p of G.players) {
      card =
        p.hand.find((c) => c.id === id) || p.grave.find((c) => c.id === id);
      if (card) break;
    }
  if (card) openCardZoom(card);
}
function openCardZoomByCatalogName(name) {
  const card = DATA.catalog.find((c) => c.name === name);
  if (card) openCardZoom(card);
}
function closeCardZoom() {
  const modal = document.getElementById("cardZoomModal");
  if (!modal) return;
  modal.classList.remove("open");
  modal.style.removeProperty("display");
  modal.style.removeProperty("position");
  modal.style.removeProperty("inset");
  modal.style.removeProperty("z-index");
  modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("card-zoom-open");
}
function escapeHtml(s) {
  return String(s).replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
}
function selectCard(id) {
  if(G?.pendingSpellAnnouncement)return;
  // Browsing an owned card never changes the opponent's turn or effect selection.
  if(G && !G.initialLeadPending && !isLocalTurn() && !G.pendingNeku){
    const ownCard=G.players[activeHumanSeat()]?.hand.find(c=>c.id===id);
    if(ownCard)openCardZoom(ownCard);
    return;
  }

  if (
    !G ||
    G.initialLeadPending ||
    (onlineMode &&
      (locked ||
        window.DAISHUGO_ONLINE_ADAPTER?.busy ||
        (!isLocalTurn() && !G.pendingNeku)))
  )
    return;
  if (sunrakuState && sunrakuState.mode === "pick") {
    const p = G.players[activeHumanSeat()],
      c = p.hand.find((x) => x.id === id);
    if (!c || c.kind !== "follower" || c.id === sunrakuState.cardId) {
      document.getElementById("notice").textContent =
        "サンラク以外のフォロワーを選択してください。";
      return;
    }
    const at = sunrakuState.selected.indexOf(id);
    if (at >= 0) sunrakuState.selected.splice(at, 1);
    else if (sunrakuState.selected.length < 3) sunrakuState.selected.push(id);
    render();
    return;
  }
  if (sunrakuState) {
    document.getElementById("notice").textContent =
      "サンラクの効果処理中です。";
    return;
  }
  if (G.pendingMadoka) return;
  if ((!isLocalTurn() && !G.pendingNeku && !G.pendingAruru) || G.winner) return;
  let p = G.players[activeHumanSeat()],
    c = p.hand.find((x) => x.id === id);
  if (!c) return;
  if (pendingSuperMushroom) {
    if (
      c.id === pendingSuperMushroom.followerId ||
      c.id === pendingSuperMushroom.spellId
    ) {
      document.getElementById("notice").textContent =
        "スーパーキノコでは、出すフォロワーと使用スペル以外の手札を選んでください。";
      return;
    }
    const state = pendingSuperMushroom;
    startEffectResults(activeHumanSeat(),"スーパーキノコ");
    destroyHandCard(p, c, "スーパーキノコ", "S");
    log("スーパーキノコの効果：手札から「" + c.name + "」を破壊しました。");
    pendingSuperMushroom = null;
    collectEffectResults();G.effectResultContext=null;
    const fi = p.hand.findIndex((x) => x.id === state.followerId),
      si = p.hand.findIndex((x) => x.id === state.spellId);
    if (fi < 0 || si < 0) {
      selected = null;
      selectedSpell = null;
      render();
      document.getElementById("notice").textContent =
        "選択対象が見つからないため、フォロワーのプレイを中止しました。";
      return;
    }
    doPlay(activeHumanSeat(), fi, state.spellId);
    selected = null;
    selectedSpell = null;
    if (
      G.pendingGodzilla ||
      G.pendingHulk ||
      G.pendingAruru ||
      G.pendingNeku ||
      G.pendingMadoka ||
      G.pendingGuri ||
      G.pendingGura ||
      G.pendingNeito ||
      G.pendingSpiderMan
    ) {
      render();
      return;
    }
    checkWinner();
    render();
    if (!G.winner) afterAction(activeHumanSeat());
    return;
  }
  if (
    G.forbiddenNumber !== null &&
    c.kind === "follower" &&
    currentNumberLabel(c) === String(G.forbiddenNumber) &&
    !(
      G.pendingHulk ||
      G.pendingAruru ||
      G.pendingNeku ||
      G.pendingGodzilla ||
      G.pendingGuri ||
      G.pendingGura
    )
  ) {
    document.getElementById("notice").textContent =
      "効果により「" +
      G.forbiddenNumber +
      "」のフォロワーは、場が流れるまで手札から場に出せません。ただし、効果の対象として選び破壊することはできます。";
    return;
  }
  if (G.pendingGuri) {
    if (c.name !== "ぐら") {
      document.getElementById("notice").textContent =
        "赤く光っている「ぐら」を選択してください。";
      return;
    }
    destroyHandCard(p, c, "ぐり", "5");
    const drawn = drawCards(p, 3);
    G.pendingGuri = false;
    selected = null;
    selectedSpell = null;
    log(
      "ぐりのファンファーレ：手札の「ぐら」を破壊し、山札からカードを" +
        drawn +
        "枚引きました。",
    );
    checkWinner();
    render();
    if (!G.winner) afterAction(activeHumanSeat());
    return;
  }
  if (G.pendingGura) {
    if (c.name !== "ぐり") {
      document.getElementById("notice").textContent =
        "赤く光っている「ぐり」を選択してください。";
      return;
    }
    destroyHandCard(p, c, "ぐら", "2");
    G.pendingGura = false;
    const eligible = p.deck;
    if (!eligible.length) {
      log(
        "ぐらのファンファーレ：手札の「ぐり」を破壊しましたが、山札にカードがないためカードを加えられません。",
      );
      selected = null;
      selectedSpell = null;
      checkWinner();
      render();
      if (!G.winner) afterAction(activeHumanSeat());
      return;
    }
    G.pendingMadoka = true;
    G.madokaPickMode = "gura";
    G.madokaOwner = activeHumanSeat();
    selected = null;
    selectedSpell = null;
    showMadokaDeck();
    log(
      "ぐらのファンファーレ：手札の「ぐり」を破壊しました。山札から好きなカードを1枚選んでください。",
    );
    render();
    return;
  }
  if (G.pendingAruru) {
    if (c.kind !== "follower") {
      document.getElementById("notice").textContent =
        "アルルではフォロワーを2枚選んでください。";
      return;
    }
    if (G.aruruSelections.includes(id)) {
      G.aruruSelections = G.aruruSelections.filter((x) => x !== id);
    } else if (G.aruruSelections.length === 0) {
      G.aruruSelections = [id];
    } else {
      const first = p.hand.find((x) => x.id === G.aruruSelections[0]);
      if (first && currentNumberLabel(first) === currentNumberLabel(c) && G.aruruSelections.length < 2)
        G.aruruSelections.push(id);
      else {
        document.getElementById("notice").textContent =
          "最初に選んだカードと同じ数字のフォロワーを選んでください。";
        return;
      }
    }
    selected = G.aruruSelections[G.aruruSelections.length - 1] || null;
    selectedSpell = null;
    log("アルルの効果：" + G.aruruSelections.length + "枚選択中。");
    render();
    return;
  }
  if (G.pendingNeku) {
    G.nekuSelections[activeHumanSeat()] = id;
    selected = id;
    selectedSpell = null;
    log(
      "ネクの効果：あなたは「" +
        c.name +
        "」を破壊対象に選びました。確認ボタンを押すまで破壊されません。",
    );
    render();
    return;
  }
  if (G.pendingHulk && !G.hulkResolved) {
    destroyHandCard(p, c, "ハルク", "4");
    G.hulkResolved = true;
    selected = null;
    selectedSpell = null;
    log(
      "ハルクのファンファーレ：手札から「" +
        c.name +
        "」を選択して破壊しました。",
    );
    log(
      "効果処理が完了したら「ハルクの効果処理完了・次のプレイヤーへ」を押してください。",
    );
    render();
    return;
  }
  if (G.pendingGodzilla && !G.godzillaResolved) {
    if (c.kind !== "follower" || fieldNumber(c) < 5) {
      document.getElementById("notice").textContent =
        "黄色く光っているフォロワーを選んでください。";
      return;
    }
    destroyHandCard(p, c, "ゴジラ", "7");
    G.godzillaResolved = true;
    selected = null;
    selectedSpell = null;
    log(
      "ゴジラのファンファーレ：手札の「" +
        c.name +
        "」（数字" +
        c.number +
        "）を選択して破壊しました。",
    );
    log(
      "効果処理が完了したら「効果処理完了・次のプレイヤーへ」を押してください。",
    );
    render();
    return;
  }
  if (c.kind === "spell") {
    if (c.name === '見張りのワード' && selectedSpell !== id && !wardTargets(p).length) {
      document.getElementById('notice').textContent = '山札が1枚以上ある相手がいません。';
      return;
    }
    if (c.name === 'セレブロ' && selectedSpell !== id && !cerebroReturnChoices(p,selected).length) {
      document.getElementById('notice').textContent = p.deck.length
        ? 'セレブロで戻せる手札がありません。山札に同じ元数字のフォロワーが必要です。'
        : '山札が0枚のため、セレブロは使えません。';
      return;
    }
    selectedSpell = selectedSpell === id ? null : id;
    previewHandId = selectedSpell;
  } else {
    selected = selected === id ? null : id;
    previewHandId = selected;
  }
  document.getElementById("notice").textContent =
    c.name +
    (c.kind === "spell"
      ? "をスペルとして選択"
      : "をフォロワーとして選択");
  render();
}
function playCard() {
  if (
    onlineMode &&
    (locked || G?.initialLeadPending || window.DAISHUGO_ONLINE_ADAPTER?.busy)
  )
    return;
  if (!G || G.winner || G.pendingExcelChoice || G.pendingSpellAnnouncement || G.pendingMagnetoEntry || G.pendingInfinityEntry || G.pendingPantherEntry || G.pendingBocchiEntry || G.pendingFrierenEntry || G.pendingMarvelEntry) return;
  if (sunrakuState) {
    document.getElementById("notice").textContent =
      "サンラクの効果処理中です。選択を完了してください。";
    return;
  }
  if (!G || G.winner) return;
  if (G.pendingAruru || G.pendingNeku) {
    document.getElementById("notice").textContent =
      "ネク／アルルの効果処理中です。効果処理が完了するまでカードを場に出せません。";
    return;
  }
  if (!selected || !isLocalTurn()) return;
  let p = G.players[activeHumanSeat()],
    idx = p.hand.findIndex((c) => c.id === selected),
    c = p.hand[idx],
    spell = selectedSpell ? p.hand.find((x) => x.id === selectedSpell) : null;
  if(!c || c.kind!=="follower")return;
  let total = effectiveCost(c, p) + (spell ? spell.cost : 0);
  if(spell && !hasSpellAnnouncementPermit(activeHumanSeat(),c,spell)) {
    const candidate=spell.name==='ビッグライト'?{...c,bigLightBoost:true}:c;
    if(total>availableCost(p,spell) || (c.name!=="サンラク" && !canPlay(candidate,p,spell))) {
      document.getElementById("notice").textContent="強さ条件または合計コストが足りません。";
      return;
    }
    if(spell.name==="ヴィブラニウム"&&!p.deck.some(x=>x.kind==='follower'&&fieldNumber(x)<=3)) {
      document.getElementById("notice").textContent="山札に数字3以下のフォロワーがいないため、ヴィブラニウムを使用できません。";
      return;
    }
    if(queueSpellAnnouncement(activeHumanSeat(),c,spell,"human"))return;
  }
  if (spell && spell.name === "ヴィブラニウム") {
    if (total > availableCost(p, spell)) {
      document.getElementById("notice").textContent =
        "合計コストが足りません。";
      return;
    }
    const eligible = p.deck.some(
      (x) => x.kind === "follower" && fieldNumber(x) <= 3,
    );
    if (!eligible) {
      document.getElementById("notice").textContent =
        "山札に数字3以下のフォロワーがいないため、ヴィブラニウムを使用できません。";
      return;
    }
    G.pendingVibranium = { followerId: c.id, spellId: spell.id };
    G.pendingMadoka = true;
    G.madokaPickMode = "vibranium";
    G.madokaOwner = activeHumanSeat();
    selected = null;
    selectedSpell = null;
    showMadokaDeck();
    render();
    document.getElementById("notice").textContent =
      "ヴィブラニウムの効果：山札から数字3以下のフォロワーを選び、相手に見せて手札に加えてください。選択後、山札をシャッフルしてフォロワーを場に出します。";
    log(
      "ヴィブラニウムをフォロワーと同時使用。山札から数字3以下のフォロワーを選択してください。",
    );
    return;
  }
  if (spell && spell.name === "スーパーキノコ" && p.hand.length - 1 >= 3) {
    if (total > availableCost(p, spell)) {
      document.getElementById("notice").textContent =
        "合計コストが足りません。";
      return;
    }
    pendingSuperMushroom = { followerId: c.id, spellId: spell.id };
    selected = null;
    selectedSpell = null;
    render();
    document.getElementById("notice").textContent =
      "スーパーキノコの効果処理：出すフォロワーとスペル以外の手札を1枚選んで破壊してください。効果解決後にフォロワーを場に出します。";
    log(
      "スーパーキノコをフォロワーと同時使用。先に効果を処理します。手札から破壊するカードを選んでください。",
    );
    return;
  }
  if (c.name === "サンラク") {
    if (total > availableCost(p, spell)) {
      document.getElementById("notice").textContent =
        "合計コストが足りません。";
      return;
    }
    sunrakuState = {
      cardId: c.id,
      spellId: spell ? spell.id : null,
      mode: "choice",
      selected: [],
    };
    selected = null;
    selectedSpell = null;
    render();
    document.getElementById("notice").textContent =
      "サンラクを出す前に、手札のフォロワー3枚を山札に戻すか選択してください。";
    return;
  }
  const bigLightPreview = !!(
    spell &&
    spell.name === "ビッグライト" &&
    c.kind === "follower" &&
    c.number !== "L"
  );
  if (bigLightPreview) c.bigLightBoost = true;
  if (!canPlay(c, p, spell) || total > availableCost(p, spell)) {
    if (bigLightPreview) delete c.bigLightBoost;
    document.getElementById("notice").textContent =
      "強さ条件または合計コストが足りません。";
    return;
  }
  doPlay(activeHumanSeat(), idx, spell ? spell.id : null);
  selected = null;
  selectedSpell = null;
  if (locked) {
    render();
    return;
  }
  if (
    G.pendingGodzilla ||
    G.pendingHulk ||
    G.pendingAruru ||
    G.pendingNeku ||
    G.pendingMadoka ||
    G.pendingGuri ||
    G.pendingGura ||
    G.pendingNeito ||
    G.pendingSpiderMan
  ) {
    render();
    return;
  }
  afterAction(activeHumanSeat());
}
let entryBgmPause=null;
window.pauseBattleMusicForEntry=function(){
  const hold={match:G?.matchId,session:zomaBgmSession,tracks:[]};
  entryBgmPause=hold;
  for(const audio of [document.getElementById('gameBgm1'),document.getElementById('gameBgm2'),zomaBgmSession?.audio]){
    if(!audio)continue;
    if(!audio.paused || window.DAISHUGO_AUDIO?.isPending(audio))hold.tracks.push(audio);
    audio.pause();
  }
  return function(resume=true){
    if(entryBgmPause!==hold)return;
    entryBgmPause=null;
    if(!resume || !G || G.matchId!==hold.match || G.winner || !gameBgmEnabled)return;
    if(zomaBgmSession!==hold.session)return;
    for(const audio of hold.tracks){
      if(audio===hold.session?.audio || (!zomaBgmSession && ['gameBgm1','gameBgm2'].includes(audio.id)))safeZomaPlay(audio);
    }
  };
};
let activeGameBgm = 0;
let gameBgmEnabled = true;
const mobileBgmMultiplier = (/iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) ? 0.5 : 1;
// iOS Safari ignores HTMLAudioElement.volume; GainNode is necessary for character BGM.
let characterBgmAudioContext=null;
const characterBgmSources=new WeakMap();
function applyCharacterBgmMobileVolume(audio,base=0.7){
  // Keep native streaming audible even if Web Audio is suspended or unavailable.
  audio.volume=base*mobileBgmMultiplier;
  window.DAISHUGO_AUDIO?.setGain(audio,base*mobileBgmMultiplier);
}
function applyGameBgmVolume(audio, id) {
  stabilizeBgmPlayback(audio);
  // V15: base tracks are already attenuated by ~6 dB at the asset level (including iOS native streaming).
  const gain=0.2*mobileBgmMultiplier*(onlineMode?Math.pow(10,(id==="gameBgm2"?5.63:4.60)/20):1);
  audio.volume=gain;
  window.DAISHUGO_AUDIO?.setGain(audio,gain);
}
function stopGameBgms() {
  cancelZomaBgm();
  ["gameBgm1", "gameBgm2"].forEach((id) => {
    const a = document.getElementById(id);
    if (a) {
      a.pause();
      try {
        a.currentTime = 0;
      } catch (e) {}
    }
  });
  activeGameBgm = 0;
}
function playGameBgm(which) {
  if(entryBgmPause||deckBuilderIsOpen())return;
  if(G?.shikiResolution || G?.pendingShikiEntry || (G?.pendingExcelChoice?.stage.startsWith('libra') && G.pendingExcelChoice.stage!=='libraSearch'))return;
  if(zomaBgmSession)return;
  if (!gameBgmEnabled) {
    stopGameBgms();
    return;
  }
  const id = which === 2 ? "gameBgm2" : "gameBgm1";
  if (activeGameBgm === which) {
    const current = document.getElementById(id);
    if(current)stabilizeBgmPlayback(current);
    if (current && !current.paused) return;
  }
  ["gameBgm1", "gameBgm2"].forEach((otherId) => {
    const a = document.getElementById(otherId);
    if (a && otherId !== id) {
      a.pause();
      try {
        a.currentTime = 0;
      } catch (e) {}
    }
  });
  const audio = document.getElementById(id);
  if (!audio) return;
  applyGameBgmVolume(audio, id);
  audio.loop = true;
  activeGameBgm = which;
  const result = audio.play();
  if (result && typeof result.catch === "function") result.catch(() => {});
}
function syncGameBgmToDecks() {
  if(deckBuilderIsOpen())return;
  if(entryBgmPause && G && !G.winner)return;
  if(G?.winner){stopGameBgms();return;}
  if(zomaBgmSession){ if(!G || G.winner)cancelZomaBgm(); else return; }
  if (onlineMode) {
    if (!G || !gameBgmEnabled || G.winner) { if(activeGameBgm)stopGameBgms(); return; }
    if (!G.players?.length) return;
    const which=G.players.some(p=>Array.isArray(p.deck)&&p.deck.length===0)?2:activeGameBgm===2?2:1;
    playGameBgm(which);
    return;
  }
  if(!gameBgmEnabled){if(activeGameBgm)stopGameBgms();return;}
  if (!G || !Array.isArray(G.players) || !G.players.length)
    return;
  if(gameStarted)playGameBgm(activeGameBgm===2 || G.players.some(p=>!p.deck.length) ? 2 : 1);
}
function drawCards(p, count) {
  let drawn = 0;
  for (let i = 0; i < count && p.deck.length > 0; i++) {
    const drawnCard=p.deck.pop();
    p.hand.push(drawnCard);
    if(G.effectResultContext)(G.effectResultContext.directDrawIds ||= []).push(drawnCard.id);
    drawn++;
  }
  if (drawn < count)
    log(p.name + "の山札が足りず、" + drawn + "枚だけドローしました。");
  syncGameBgmToDecks();
  return drawn;
}
// One replacement per opponent effect, covering all its destruction batches.
function preventEndoDestruction(p, sourceName, actor = G.effectResultContext?.owner ?? G.current) {
  const target=G.players.indexOf(p);
  if(actor===target)return false;
  const key=[G.effectSequence||0,actor,target,sourceName].join(':');
  if(G.endoPreventedEffects?.includes(key))return true;
  const guard=p.hand.find(x=>x.name==='円堂守');
  if(!guard)return false;
  (G.endoPreventedEffects ||= []).push(key);
  collectEffectResults(true);
  const context=G.effectResultContext, originalSource=context?.source;
  if(context)context.source='円堂守';
  p.hand=p.hand.filter(x=>x.id!==guard.id);
  resetSunrakuEffect(guard);p.grave.push(guard);
  collectEffectResults(true);
  if(context)context.source=originalSource;
  recordFollowerEffect(target,'円堂守');addTitleProgress(target,'endo_guard');
  log(p.name+'の円堂守を身代わりに破壊し、'+sourceName+'による自分の手札・山札の破壊を無効にしました。');
  return true;
}
const EXODIA_PARTS=['封印されし者の右腕','封印されし者の左腕','封印されし者の右足','封印されし者の左足'];
function canWinWithExodia(p){
  return !p.grave.some(c=>['7','L'].includes(currentNumberLabel(c))) && EXODIA_PARTS.every(name=>p.grave.some(c=>c.name===name));
}
function isDestructionImmune(card){return card?.name==='サノス';}
function destroyHandCard(p, card, sourceName, sourceNumber) {
  if(isDestructionImmune(card)){log('サノス：カードの効果による破壊を無効にしました。');return false;}
  if (!card || !p.hand.some(x=>x.id===card.id)) return false;
  if (preventEndoDestruction(p, sourceName)) return false;
  collectEffectResults(true);
  p.hand = p.hand.filter((x) => x.id !== card.id);
  resetSunrakuEffect(card);
  p.grave.push(card);
  const owner = G.players.indexOf(p);
  if (sourceName==='ぐり' && card.name==='ぐら') addTitleProgress(owner,'guri_destroy');
  if (sourceName==='ぐら' && card.name==='ぐり') addTitleProgress(owner,'gura_destroy');
  if (sourceName==='アルル' && card.kind==='follower' && p.lastAruruTitleSequence!==G.effectSequence) {
    p.lastAruruTitleSequence=G.effectSequence;
    addTitleProgress(owner,'aruru_destroy');
  }
  if(sourceName==="ゴジラ"&&card.kind==="follower")addTitleProgress(G.players.indexOf(p),"godzilla_destroy");
  collectEffectResults(true);
  log(
    p.name +
      "は「" +
      card.name +
      "」を" +
      sourceName +
      "の効果で破壊し、墓地へ置きました。",
  );
  if (card.name === "ベルエンジェル" && String(sourceNumber) !== "L") {
    if (p.human && G && G.titleMatchProgress)
      addTitleProgress(G.players.indexOf(p), "bell_angel_effect");
    collectEffectResults(true);
    const resultContext=G.effectResultContext,originalSource=resultContext?.source;
    if(resultContext)resultContext.source="ベルエンジェル";
    const drawn = drawCards(p, 2);
    collectEffectResults(true);
    if(resultContext)resultContext.source=originalSource;
    syncFollowerVoices();
    G.bellAngelSoundCount = (G.bellAngelSoundCount || 0) + 1;
    syncFollowerVoices();
    recordFollowerEffect(G.players.indexOf(p),"ベルエンジェル");
    log(
      "ベルエンジェルの効果：L以外のフォロワー「" +
        sourceName +
        "」の効果で手札から破壊されたため、山札からカードを" +
        drawn +
        "枚引きました。",
    );
  }
  queueDestroyedTrigger(p,card,sourceName,sourceNumber);
  return true;
}
function applyNeitoNumber(n, pi = 0, source = "ネート") {
  G.forbiddenNumber = String(n);
  G.pendingNeito = false;
  G.pendingSpiderMan = false;
  G.neitoChoice = "";
  if (G.players[pi].human && selected) {
    const chosen = G.players[pi].hand.find((card) => card.id === selected);
    if (
      chosen &&
      chosen.kind === "follower" &&
      currentNumberLabel(chosen) === String(n)
    )
      selected = null;
  }
  const targetLabel =
    String(n) === "L" ? "Lフォロワー" : "数字" + n + "のフォロワー";
  log(
    source +
      "の効果：場が流れるまで、全プレイヤーは" +
      targetLabel +
      "を手札から出せません（効果によるプレイも含む）。",
  );
  G.players.forEach((pl) => {
    if (
      pl.hand.some(
        (card) => card.kind === "follower" && currentNumberLabel(card) === String(n),
      )
    )
      log(pl.name + "の手札に禁止された" + targetLabel + "があります。");
  });
}
function showCureLemonadePicker() {
  if (!G?.pendingCureLemonade || (onlineMode && G.cureLemonadeOwner!==activeHumanSeat())) return;
  const modal = document.getElementById("cureLemonadeModal");
  document.getElementById("neitoPanel").after(modal);
  const list = document.getElementById("cureLemonadeNumbers");
  const summary = document.getElementById("cureLemonadeSummary");
  const confirm = document.getElementById("cureLemonadeConfirm");
  if (!modal || !list || !confirm) return;
  G.cureLemonadeChoices = G.cureLemonadeChoices || [];
  list.innerHTML = [1, 2, 3, 4, 5, 6, 7]
    .map(
      (n) =>
        `<button type="button" class="cure-number-btn" data-cure-number="${n}">${n}</button>`,
    )
    .join("");
  list.querySelectorAll("[data-cure-number]").forEach((btn) =>
    btn.addEventListener("click", () => {
      if (!G?.pendingCureLemonade || !canOperateEffect(G.cureLemonadeOwner)) return;
      const n = String(btn.dataset.cureNumber);
      if (G.cureLemonadeChoices.includes(n))
        G.cureLemonadeChoices = G.cureLemonadeChoices.filter((x) => x !== n);
      else if (G.cureLemonadeChoices.length < 2) G.cureLemonadeChoices.push(n);
      list
        .querySelectorAll("[data-cure-number]")
        .forEach((b) =>
          b.classList.toggle(
            "selected",
            G.cureLemonadeChoices.includes(String(b.dataset.cureNumber)),
          ),
        );
      summary.textContent =
        "選択中：" +
        (G.cureLemonadeChoices.length
          ? G.cureLemonadeChoices.join("・")
          : "なし") +
        "（2つ選択）";
      confirm.disabled = G.cureLemonadeChoices.length !== 2;
    }),
  );
  list.querySelectorAll('[data-cure-number]').forEach(b=>{
    b.classList.toggle('selected',G.cureLemonadeChoices.includes(b.dataset.cureNumber));
    b.disabled=!canOperateEffect(G.cureLemonadeOwner);
  });
  summary.textContent='選択中：'+(G.cureLemonadeChoices.join('・')||'なし')+'（2つ選択）';
  confirm.disabled=G.cureLemonadeChoices.length!==2||!canOperateEffect(G.cureLemonadeOwner);
  modal.hidden=false;modal.style.display='flex';
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}
function confirmCureLemonade() {
  if (onlineMode && (!G || !canOperateEffect(G.cureLemonadeOwner))) return;
  if (!G || !G.pendingCureLemonade || G.cureLemonadeChoices.length !== 2)
    return;
  const owner=G.cureLemonadeOwner;
  const nums = [...new Set(G.cureLemonadeChoices)];
  if(nums.length!==2 || nums.some(n=>!/[1-7]/.test(n)||n.length!==1))return;
  G.forbiddenNumbers = nums;
  G.pendingCureLemonade = false;
  G.cureLemonadeOwner = null;
  G.cureLemonadeChoices = [];
  const modal = document.getElementById("cureLemonadeModal");
  modal.classList.remove("open");
  modal.style.display="none";
  modal.setAttribute("aria-hidden", "true");
  log(
    "キュアレモネードのファンファーレ：数字" +
      nums.join("と") +
      "を宣言しました。場が流れるまで全プレイヤーはその数字のフォロワーを出せません。",
  );
  startLemonChains(owner,nums);
}
document
  .getElementById("cureLemonadeConfirm")
  .addEventListener("click", confirmCureLemonade);
const TAKINA_DESTROYABLE_NAMES = [
  "ゴブリン",
  "リュウ",
  "カレーパンマン",
  "くちぱっち",
  "青眼の白龍",
  "封印されし者の右腕",
  "封印されし者の左腕",
  "封印されし者の右足",
  "封印されし者の左足",
];
function isTakinaDestroyable(card) {
  return (
    !!card &&
    card.kind === "follower" &&
    TAKINA_DESTROYABLE_NAMES.includes(String(card.name || "").trim())
  );
}
let selectedTakinaIds = [];
function showTakinaPicker() {
  if (onlineMode && (!G || !canOperateEffect(G.takinaOwner))) return;
  if (!G || !G.pendingTakina) return;
  let modal = document.getElementById("takinaPicker");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "takinaPicker";
    modal.style.cssText =
      "position:fixed;inset:0;z-index:5000;background:#000d;display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;";
    modal.innerHTML =
      '<div style="width:min(900px,100%);max-height:90vh;overflow:auto;background:#172231;color:#fff;border:2px solid #d5b45b;border-radius:14px;padding:18px;box-sizing:border-box"><h2 style="margin:0 0 8px">井ノ上たきな：破壊するカードを選択</h2><p id="takinaPickerSummary" style="margin:0 0 12px;color:#d5deea">手札にある対象カードを好きな枚数選択できます。選ばない場合は「破壊せず終了」を押してください。</p><div id="takinaPickerList" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(125px,1fr));gap:9px"></div><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap"><button type="button" id="takinaCancel" style="padding:10px 16px">破壊せず終了</button><button type="button" id="takinaConfirm" style="padding:10px 18px;background:#b52e2e;color:white;border:0;border-radius:7px;font-weight:bold">選択したカードを破壊</button></div></div>';
    document.body.appendChild(modal);
    document
      .getElementById("takinaCancel")
      .addEventListener("click", () => confirmTakinaDestroy(true));
    document
      .getElementById("takinaConfirm")
      .addEventListener("click", () => confirmTakinaDestroy(false));
  }
  selectedTakinaIds = [];
  const p = G.players[G.takinaOwner];
  const targets = p.hand.filter(isTakinaDestroyable);
  document.getElementById("takinaPickerList").innerHTML =
    targets
      .map((card) => {
        let html = cardHtml(card, false).replace(
          'class="card ',
          'class="card takina-pick-card ',
        );
        return (
          '<div data-takina-id="' +
          String(card.id).replace(/"/g, "&quot;") +
          '" onclick="toggleTakinaSelection(this.dataset.takinaId)" style="cursor:pointer;border:2px solid #53657b;border-radius:8px;padding:4px">' +
          html +
          "</div>"
        );
      })
      .join("") || "<p>破壊できるカードがありません。</p>";
  document.getElementById("takinaPickerSummary").textContent =
    "対象カード" + targets.length + "枚｜選択中：0枚";
  modal.style.display = "flex";
}
function toggleTakinaSelection(id) {
  if (onlineMode && (!G || !canOperateEffect(G.takinaOwner))) return;
  if (!G || !G.pendingTakina) return;
  selectedTakinaIds = selectedTakinaIds.includes(id)
    ? selectedTakinaIds.filter((x) => x !== id)
    : selectedTakinaIds.concat(id);
  document
    .querySelectorAll("#takinaPickerList [data-takina-id]")
    .forEach((el) => {
      const selected = selectedTakinaIds.includes(el.dataset.takinaId);
      el.style.borderColor = selected ? "#ffd84d" : "#53657b";
      el.style.boxShadow = selected ? "0 0 12px #ffd84d" : "none";
    });
  document.getElementById("takinaPickerSummary").textContent =
    "選択中：" + selectedTakinaIds.length + "枚";
}
function confirmTakinaDestroy(skip) {
  if (onlineMode && (!G || !canOperateEffect(G.takinaOwner))) return;
  if (!G || !G.pendingTakina) return;
  const pi = G.takinaOwner,
    p = G.players[pi],
    chosen = skip
      ? []
      : selectedTakinaIds
          .map((id) => p.hand.find((c) => c.id === id))
          .filter(isTakinaDestroyable);
  const chizukoMarked = chosen.filter((card) => card.chizukoTitleMarked);
  chosen.forEach((card) => {
    const ix = p.hand.findIndex((c) => c.id === card.id);
    if (ix >= 0) {
      p.hand.splice(ix, 1);
      p.grave.push(card);
    }
  });
  if (
    pi >= 0 &&
    chosen.length === 3 &&
    chizukoMarked.length === 3 &&
    G.titleMatchProgress
  )
    addTitleProgress(activeHumanSeat(), "chizuko_takina_combo");
  G.pendingTakina = false;
  G.takinaOwner = null;
  selectedTakinaIds = [];
  const modal = document.getElementById("takinaPicker");
  if (modal) modal.style.display = "none";
  log(
    "井ノ上たきなのファンファーレ：" +
      (chosen.length
        ? "手札の「" +
          chosen.map((c) => c.name).join("」「") +
          "」" +
          chosen.length +
          "枚を破壊しました。"
        : "カードを破壊しませんでした。"),
  );
  checkWinner();
  if (!G.winner) afterAction(pi);
  else render();
}
let selectedHoshinoAiIds = [];
function showHoshinoAiPicker() {
  if (!G || !G.pendingHoshinoAi || G.hoshinoAiConfirmed?.[activeHumanSeat()])
    return;
  let modal = document.getElementById("hoshinoAiPicker");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "hoshinoAiPicker";
    modal.style.cssText =
      "position:fixed;inset:0;z-index:5100;background:#000d;display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;";
    modal.innerHTML =
      '<div style="width:min(900px,100%);max-height:90vh;overflow:auto;background:#172231;color:#fff;border:2px solid #d5b45b;border-radius:14px;padding:18px;box-sizing:border-box"><h2 style="margin:0 0 8px">星野アイ：破壊する英種族フォロワーを選択</h2><p id="hoshinoAiSummary" style="margin:0 0 12px;color:#d5deea">0〜2枚まで選択できます。1枚も選ばずに確定することもできます。</p><div id="hoshinoAiList" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(125px,1fr));gap:9px"></div><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px"><button type="button" id="hoshinoAiConfirm" style="padding:10px 18px;background:#b52e2e;color:white;border:0;border-radius:7px;font-weight:bold">選択を確定</button></div></div>';
    document.body.appendChild(modal);
    document
      .getElementById("hoshinoAiConfirm")
      .addEventListener("click", confirmHoshinoAi);
  }
  selectedHoshinoAiIds = [];
  const p = G.players[activeHumanSeat()],
    targets = p.hand.filter(
      (card) => card.kind === "follower" && card.tribe === "英種族",
    );
  document.getElementById("hoshinoAiList").innerHTML =
    targets
      .map((card) => {
        const html = cardHtml(card, false).replace(
          'class="card ',
          'class="card hoshino-ai-pick-card ',
        );
        return (
          '<div data-hoshino-ai-id="' +
          String(card.id).replace(/"/g, "&quot;") +
          '" onclick="toggleHoshinoAiSelection(this.dataset.hoshinoAiId)" style="cursor:pointer;border:2px solid #53657b;border-radius:8px;padding:4px">' +
          html +
          "</div>"
        );
      })
      .join("") || "<p>手札に英種族フォロワーがありません。</p>";
  document.getElementById("hoshinoAiSummary").textContent =
    "あなたの手札：対象" + targets.length + "枚｜選択中：0 / 2枚";
  modal.style.display = "flex";
}
function toggleHoshinoAiSelection(id) {
  if (!G || !G.pendingHoshinoAi) return;
  if (selectedHoshinoAiIds.includes(id))
    selectedHoshinoAiIds = selectedHoshinoAiIds.filter((x) => x !== id);
  else if (selectedHoshinoAiIds.length < 2) selectedHoshinoAiIds.push(id);
  document
    .querySelectorAll("#hoshinoAiList [data-hoshino-ai-id]")
    .forEach((el) => {
      const yes = selectedHoshinoAiIds.includes(el.dataset.hoshinoAiId);
      el.style.borderColor = yes ? "#ffd84d" : "#53657b";
      el.style.boxShadow = yes ? "0 0 12px #ffd84d" : "none";
    });
  document.getElementById("hoshinoAiSummary").textContent =
    "あなたの手札：選択中 " + selectedHoshinoAiIds.length + " / 2枚";
}
function confirmHoshinoAi() {
  if (!G?.pendingHoshinoAi) return;
  if (onlineMode) {
    window.DAISHUGO_ONLINE_ADAPTER.confirmChoice(
      "ai",
      selectedHoshinoAiIds.slice(),
    );
    return;
  }
  G.hoshinoAiSelections[activeHumanSeat()] = selectedHoshinoAiIds.slice();
  resolveHoshinoAiChoices();
}
let selectedFatherIds = [];
function showFatherNumberPicker() {
  if (onlineMode && (!G || !canOperateEffect(G.fatherOwner))) return;
  if (!G || !G.pendingFather) return;
  let modal = document.getElementById("fatherPicker");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "fatherPicker";
    modal.style.cssText =
      "position:fixed;inset:0;z-index:5200;background:#000d;display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;";
    modal.innerHTML =
      '<div style="width:min(900px,100%);max-height:90vh;overflow:auto;background:#172231;color:#fff;border:2px solid #d5b45b;border-radius:14px;padding:18px;box-sizing:border-box"><h2 id="fatherTitle" style="margin:0 0 8px">お父様：数字を選択</h2><p id="fatherSummary" style="margin:0 0 12px;color:#d5deea">破壊するフォロワーの数字を1〜7から1つ選んでください。</p><div id="fatherNumbers" style="display:grid;grid-template-columns:repeat(7,minmax(35px,1fr));gap:8px"></div><div id="fatherCards" style="display:none;grid-template-columns:repeat(auto-fill,minmax(125px,1fr));gap:9px;margin-top:14px"></div><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px"><button type="button" id="fatherBack" style="display:none;padding:10px 18px;background:#53657b;color:white;border:0;border-radius:7px">数字を選び直す</button><button type="button" id="fatherConfirm" style="display:none;padding:10px 18px;background:#b52e2e;color:white;border:0;border-radius:7px;font-weight:bold">選択を確定</button></div></div>';
    document.body.appendChild(modal);
    document
      .getElementById("fatherConfirm")
      .addEventListener("click", confirmFatherSelection);
    document
      .getElementById("fatherBack")
      .addEventListener("click", showFatherNumberPicker);
  }
  document.getElementById("neitoPanel").after(modal);modal.classList.add("number-inline");
  selectedFatherIds = [];
  G.fatherNumber = null;
  document.getElementById("fatherTitle").textContent = "お父様：数字を選択";
  document.getElementById("fatherSummary").textContent =
    "破壊するフォロワーの数字を1〜7から1つ選んでください。";
  document.getElementById("fatherNumbers").style.display = "grid";
  document.getElementById("fatherCards").style.display = "none";
  document.getElementById("fatherBack").style.display = "none";
  document.getElementById("fatherConfirm").style.display = "inline-block";
  document.getElementById("fatherConfirm").disabled=true;
  document.getElementById("fatherNumbers").innerHTML = [1, 2, 3, 4, 5, 6, 7]
    .map(
      (n) =>
        '<button type="button" data-father-number="' +
        n +
        '" style="padding:14px 4px;background:#263b55;color:white;border:1px solid #8295aa;border-radius:8px;font-size:20px;font-weight:bold">' +
        n +
        "</button>",
    )
    .join("");
  document
    .querySelectorAll("#fatherNumbers [data-father-number]")
    .forEach((btn) =>
      btn.addEventListener("click", () =>
        { G.fatherNumber=String(btn.dataset.fatherNumber); document.querySelectorAll("[data-father-number]").forEach(b=>b.classList.toggle("primary",b===btn)); document.getElementById("fatherConfirm").disabled=false; },
      ),
    );
  modal.style.display = "flex";
}
function showFatherCards(number) {
  if (onlineMode && (!G || !canOperateEffect(G.fatherOwner))) return;
  if (!G || !G.pendingFather) return;
  const modal=document.getElementById("fatherPicker");document.body.appendChild(modal);modal.classList.remove("number-inline");
  G.fatherNumber = String(number);
  selectedFatherIds = [];
  const p = G.players[G.fatherOwner],
    targets = p.hand.filter(
      (card) =>
        card.kind === "follower" && currentNumberLabel(card) === String(number),
    );
  document.getElementById("fatherTitle").textContent =
    "お父様：数字" + number + "のフォロワー";
  document.getElementById("fatherSummary").textContent =
    "破壊するカードを好きな枚数選択してください。0枚でも確定できます。対象：" +
    targets.length +
    "枚";
  document.getElementById("fatherNumbers").style.display = "none";
  const list = document.getElementById("fatherCards");
  list.style.display = "grid";
  list.innerHTML =
    targets
      .map(
        (card) =>
          '<div data-father-id="' +
          String(card.id).replace(/"/g, "&quot;") +
          '" onclick="toggleFatherSelection(this.dataset.fatherId)" style="cursor:pointer;border:2px solid #53657b;border-radius:8px;padding:4px">' +
          cardHtml(card, false) +
          "</div>",
      )
      .join("") || "<p>該当するフォロワーは手札にありません。</p>";
  document.getElementById("fatherBack").style.display = "inline-block";
  document.getElementById("fatherConfirm").style.display = "inline-block";
}
function toggleFatherSelection(id) {
  if (onlineMode && (!G || !canOperateEffect(G.fatherOwner))) return;
  if (!G || !G.pendingFather) return;
  selectedFatherIds = selectedFatherIds.includes(id)
    ? selectedFatherIds.filter((x) => x !== id)
    : selectedFatherIds.concat(id);
  document.querySelectorAll("#fatherCards [data-father-id]").forEach((el) => {
    const yes = selectedFatherIds.includes(el.dataset.fatherId);
    el.style.borderColor = yes ? "#ffd84d" : "#53657b";
    el.style.boxShadow = yes ? "0 0 12px #ffd84d" : "none";
  });
  document.getElementById("fatherSummary").textContent =
    "数字" +
    G.fatherNumber +
    "｜選択中：" +
    selectedFatherIds.length +
    "枚（0枚でも確定できます）";
}
function confirmFatherSelection() {
  if(document.getElementById("fatherNumbers")?.style.display!=="none"){if(G?.fatherNumber)showFatherCards(G.fatherNumber);return;}
  if (onlineMode && (!G || !canOperateEffect(G.fatherOwner))) return;
  if (!G || !G.pendingFather) return;
  const pi = G.fatherOwner,
    p = G.players[pi],
    number = String(G.fatherNumber),
    chosen = selectedFatherIds
      .map((id) => p.hand.find((card) => card.id === id))
      .filter(
        (card) =>
          card && card.kind === "follower" && currentNumberLabel(card) === number,
      );
  const destroyed=chosen.filter(card=>destroyHandCard(p,card,"お父様","L")).length;
  G.pendingFather = false;
  G.fatherOwner = null;
  G.fatherNumber = null;
  selectedFatherIds = [];
  const modal = document.getElementById("fatherPicker");
  if (modal) modal.style.display = "none";
  log(
    "お父様のファンファーレ：数字" +
      number +
      "を宣言し、該当するフォロワー" +
      destroyed +
      "枚を破壊しました。",
  );
  locked = false;
  checkWinner();
  if (!G.winner) afterAction(pi);
  else render();
}
let effectResolutionDepth=0;
function resolveFanfare(pi,c) {
  if(!G.titleEffectPending)beginFollowerEffect(pi,c);
  effectResolutionDepth++;
  try{return resolveFanfareCore(pi,c);}finally{effectResolutionDepth--;finishFollowerEffect();}
}
// 共通ルール：通常・革命・抗争のどれか1つだけを有効にする。
// 同じ状態を指定すると通常へ、異なる状態を指定すると指定した状態へ。
// 一時的な効果の発動前の状態を保存する。後から永続的な状態変更が発動したら復元予約を解除する。
function currentFieldState(){
  return G.conflict?'conflict':G.revolution?'revolution':'normal';
}
function fieldStateLabel(state){
  return {normal:'通常状態',revolution:'革命状態',conflict:'抗争状態'}[state];
}
function nextFieldState(current,target){
  return target==='normal'||current===target?'normal':target;
}
function setFieldState(state){
  if(!['normal','revolution','conflict'].includes(state))throw new Error('Invalid field state: '+state);
  G.revolution=state==='revolution';
  G.conflict=state==='conflict';
  return state;
}
function temporaryFieldRestoreState(){
  // 既存のネットワーク同期フィールドを維持（false と null を区別）。
  if(G.sherryRestoreRevolution==null)return null;
  return G.sherryRestoreConflict?'conflict':G.sherryRestoreRevolution?'revolution':'normal';
}
function clearTemporaryFieldRestore(){
  G.sherryRestoreRevolution=null;
  G.sherryRestoreConflict=null;
}
function transitionFieldState(target,{temporary=false}={}){
  const before=currentFieldState();
  const restore=temporaryFieldRestoreState();
  const after=nextFieldState(before,target);
  if(temporary){
    if(restore===null){
      G.sherryRestoreRevolution=before==='revolution';
      G.sherryRestoreConflict=before==='conflict';
    }
  }else if(restore!==null){
    // 現在表示されている状態を基準に切り替え、最新の永続効果を次の場にも残す。
    clearTemporaryFieldRestore();
    log('永続的な状態変更が発動したため、一時的な状態変更は終了しました。');
  }
  return setFieldState(after);
}
function restoreTemporaryFieldState(){
  const restore=temporaryFieldRestoreState();
  if(restore===null)return false;
  setFieldState(restore);
  clearTemporaryFieldRestore();
  log('一時的な状態変更の効果終了：場が流れたため、発動前の'+fieldStateLabel(restore)+'に戻しました。');
  return true;
}
function realityStoneOptionLabel(target){
  return fieldStateLabel(target);
}
function applySherryState(){
  const state=transitionFieldState('revolution',{temporary:true});
  log('シェリー＆ブラゴ：場が流れるまで'+fieldStateLabel(state)+'。場が流れたら発動前の'+fieldStateLabel(temporaryFieldRestoreState())+ 'に戻します（後から永続的な状態変更が発動しない場合）。');
}
function resolveFanfareCore(pi, c) {
  const p = G.players[pi];
  if (resolveAddedFanfare(pi,c) || resolveExcelFanfare(pi, c)) return;
  const effect = String(c.effect || "");
  if (!effect.includes("ファンファーレ：")) return;
  const text = effect
    .split("ファンファーレ：")
    .slice(1)
    .join("ファンファーレ：")
    .trim();
  if (/^シェリー[＆&]ブラ[コゴ]$/.test(String(c.name || ""))) { applySherryState(); return; }
  if (c.name === "うちはマダラ") {
    transitionFieldState('revolution');
    log(
      "うちはマダラのファンファーレ：" +
        (G.revolution
          ? "場を革命状態にしました。数字の強さが逆転します。"
          : "既に革命状態だったため、場を通常状態に戻しました。"),
    );
    return;
  }
  if (c.name === "お父様") {
    if (p.human) {
      G.pendingFather = true;
      G.fatherOwner = pi;
      G.fatherNumber = null;
      G.fatherSelected = [];
      showFatherNumberPicker();
      log("お父様のファンファーレ：数字を1〜7から1つ選んでください。");
    } else {
      const plan=p.doomAI?fatherPlan(p):null;
      const n = plan?.number ?? String(1 + Math.floor(Math.random() * 7));
      const targets = plan?.targets ?? p.hand.filter(
        (card) => card.kind === "follower" && currentNumberLabel(card) === n,
      );
      const destroyed=targets.filter(card=>destroyHandCard(p,card,"お父様","L")).length;
      log(
        "お父様のファンファーレ：COMは数字" +
          n +
          "を宣言し、該当するフォロワー" +
          destroyed +
          "枚を破壊しました。",
      );
    }
    return;
  }
  if (c.name === "ネルギガンテ") {
    const returned = [];
    for (let i = G.field.length - 1; i >= 0; i--) {
      const entry = G.field[i];
      if (
        !entry ||
        !entry.card ||
        entry.card.id === c.id ||
        entry.card.kind !== "follower"
      )
        continue;
      const owner = G.players[entry.player];
      if (owner) {
        owner.hand.push(entry.card);
        returned.push({ name: entry.card.name, player: owner.name });
        G.field.splice(i, 1);
      }
    }
    if(returned.length>=3)addTitleProgress(pi,"nergigante_three");
    const nergDrawn=drawCards(p,Math.min(5,returned.length));
    log("ネルギガンテ：戻した枚数に応じて山札から"+nergDrawn+"枚引きました（最大5枚）。");
    log(
      "ネルギガンテのファンファーレ：自身を除く場のフォロワー" +
        returned.length +
        "枚を、それぞれの持ち主の手札に戻しました。" +
        (returned.length
          ? "（" +
            returned.map((x) => "「" + x.name + "」→" + x.player).join("、") +
            "）"
          : ""),
    );
    return;
  }
  if (c.name === "キュアレモネード") {
    if (p.human) {
      G.pendingCureLemonade = true;
      G.cureLemonadeOwner = pi;
      G.cureLemonadeChoices = [];
      showCureLemonadePicker();
      log(
        "キュアレモネードのファンファーレ：禁止する数字を1〜7から重複なしで2つ選び、確定してください。確定するまでゲーム進行は停止します。",
      );
    } else {
      const nums = p.doomAI ? strategyForbiddenNumbers(p,2) : [1, 2, 3, 4, 5, 6, 7]
        .sort(() => Math.random() - 0.5)
        .slice(0, 2)
        .map(String);
      G.forbiddenNumbers = nums;
      startLemonChains(pi,nums);
      log(
        "キュアレモネードのファンファーレ：数字" +
          nums.join("と") +
          "を宣言しました。場が流れるまで全プレイヤーはその数字のフォロワーを出せません。",
      );
    }
    return;
  }
  if (c.name === "ネート") {
    if (p.human) {
      G.pendingNeito = true;
      G.neitoChoice = "";
      log(
        "ネートの効果：禁止する数字を1〜7から1つ選び、「効果処理」ボタンを押してください。選択中はゲーム進行が停止します。",
      );
    } else {
      const n = p.doomAI ? strategyForbiddenNumbers(p,1)[0] : String(1 + Math.floor(Math.random() * 7));
      applyNeitoNumber(n, pi);
    }
    return;
  }
  if (c.name === "チャク") {
    const changed = !!(G.revolution || G.conflict);
    if (changed) {
      transitionFieldState('normal');
      const drawn = drawCards(p, 2);
      log("チャク：場を通常状態に戻し、山札からカードを" + drawn + "枚引きました。");
    } else log("チャク：場が通常状態のため、カードを引きません。");
    return;
  }
  if (c.name === "ソニック") {
    // 出札処理でソニック自身が場に置かれた直後のため、
    // 場に自身しかなければ「場にカードが1枚もない状態で出した」と判定する。
    const emptyFieldAtPlay =
      G.field.length === 1 && G.field[0].card.id === c.id;
    const count = emptyFieldAtPlay ? 2 : 1;
    const drawn = drawCards(p, count);
    log(
      "ソニックのファンファーレ：" +
        (emptyFieldAtPlay ? "場が空の状態で出したため" : "通常効果で") +
        "山札からカードを" +
        drawn +
        "枚引きました。",
    );
    return;
  }
  if (c.name === "井ノ上たきな") {
    const eligible = p.hand.filter((card) => isTakinaDestroyable(card));
    if (!eligible.length) {
      log(
        "井ノ上たきなのファンファーレ：破壊できる対象カードが手札にありません。",
      );
      return;
    }
    if (p.human) {
      G.pendingTakina = true;
      G.takinaOwner = pi;
      G.takinaSelected = [];
      showTakinaPicker();
      log(
        "井ノ上たきなのファンファーレ：手札の対象カードを好きな枚数選択してください。",
      );
    } else {
      eligible.forEach((card) => {
        const ix = p.hand.findIndex((x) => x.id === card.id);
        if (ix >= 0) {
          p.hand.splice(ix, 1);
          p.grave.push(card);
        }
      });
      log(
        "井ノ上たきなのファンファーレ：CPUは対象カード" +
          eligible.length +
          "枚（" +
          eligible.map((x) => "「" + x.name + "」").join("、") +
          "）を破壊しました。",
      );
    }
    return;
  }
  if (c.name === "星野アイ" && !c.hoshinoAiStageSkipOnce) {
    // このファンファーレ処理中の再呼び出しだけ演出をスキップする。一度手札に戻って再使用した場合は再演出する。
    locked = true;
    const stageOverlay = document.getElementById("hoshinoAiStageOverlay");
    const stageAudio = document.getElementById("hoshinoAiStageSound");
    if (stageOverlay) {
      stageOverlay.classList.add("show");
      stageOverlay.setAttribute("aria-hidden", "false");
    }
    if (stageAudio) {
      try {
        // HTMLの loop は boolean 属性なので loop="false" でも有効になる。
        // 属性とプロパティの両方を無効化してから再生する。
        stageAudio.pause();
        stageAudio.loop = false;
        stageAudio.removeAttribute("loop");
        stageAudio.currentTime = 0;
        const playPromise = stageAudio.play();
        if (playPromise && typeof playPromise.catch === "function")
          playPromise.catch(() =>
            log(
              "星野アイの演出音声：ブラウザの再生制限により音声を再生できませんでした。",
            ),
          );
      } catch (e) {
        log("星野アイの演出音声を再生できませんでした。");
      }
    }
    log("星野アイのステージ演出を2.5秒間再生します。");
    render();
    // 音声の ended イベントには依存せず、必ずタイマーで演出を終了する。
    window.setTimeout(() => {
      try {
        if (stageOverlay) {
          stageOverlay.classList.remove("show");
          stageOverlay.setAttribute("aria-hidden", "true");
        }
      } finally {
        locked = false;
        if (G && !G.winner) {
          // 演出終了後に効果本体を1回だけ解決する。
          c.hoshinoAiStageSkipOnce = true;
          resolveFanfare(pi, c);
          checkWinner();
        }
        if (G && !G.winner) {
          afterAction(pi);
        } else {
          render();
        }
      }
    }, 2500);
    return true;
  }
  if (c.name === "星野アイ" && c.hoshinoAiStageSkipOnce) {
    delete c.hoshinoAiStageSkipOnce;
  }
  if (c.name === "成歩堂龍一") {
    G.players.forEach((player) => {
      const returned = player.hand.length;
      if(returned)player.returnedHandRound=G.turn;
      player.deck = shuffle(player.deck.concat(player.hand));
      player.hand = [];
      log(
        "成歩堂龍一のファンファーレ：" +
          player.name +
          "は手札" +
          returned +
          "枚を山札に戻してシャッフルしました。",
      );
    });
    G.players.forEach((player) => {
      const drawn = drawCards(player, 5);
      log(
        "成歩堂龍一のファンファーレ：" +
          player.name +
          "は山札から" +
          drawn +
          "枚引きました。",
      );
    });
    return;
  }
  if (c.name === "バターカップ") {
    const freeCost = c.buttercupFreeCostAtPlay === true;
    delete c.buttercupFreeCostAtPlay;
    const count = freeCost ? 2 : 1;
    const drawn = drawCards(p, count);
    log(
      "バターカップのファンファーレ：" +
        (freeCost
          ? "場にフォロワーが2枚以上ありコストが0だったため"
          : "コストが0ではなかったため") +
        "山札からカードを" +
        drawn +
        "枚引きました。",
    );
    return;
  }
  if (c.name === "トキメキ") {
    const numberCounts = {};
    p.grave
      .filter(
        (card) =>
          card.kind === "follower" &&
          ["1", "2", "3", "4", "5", "6", "7", "L"].includes(
            currentNumberLabel(card),
          ),
      )
      .forEach((card) => {
        const n = currentNumberLabel(card);
        numberCounts[n] = (numberCounts[n] || 0) + 1;
      });
    const matched = Object.entries(numberCounts).find(
      ([, count]) => count >= 3,
    );
    if (matched) {
      if (pi >= 0 && G.titleMatchProgress)
        addTitleProgress(pi, "tokimeki_effect");
      const drawn = drawCards(p, 2);
      log(
        "トキメキのファンファーレ：墓地に数字" +
          matched[0] +
          "のフォロワーが" +
          matched[1] +
          "枚あるため、山札からカードを" +
          drawn +
          "枚引きました。",
      );
    } else {
      log(
        "トキメキのファンファーレ：墓地に同じ数字のフォロワーが3枚以上ないため、効果は発動しません。",
      );
    }
    return;
  }
  if (c.name === "バン") {
    const below = G.field.length >= 2 ? G.field[G.field.length - 2].card : null;
    if (below && below.kind === "follower" && Number(below.cost) === 0) {
      const drawn = drawCards(p, 3);
      if(drawn>0)addTitleProgress(pi,"ban_draw");
      log(
        "バンのファンファーレ：下にあるフォロワーのコストが0のため、山札からカードを" +
          drawn +
          "枚引きました。",
      );
    } else {
      log(
        "バンのファンファーレ：場にある一番上のフォロワーのコストが0ではないため、効果は発動しません。",
      );
    }
    return;
  }
  if (c.name === "スパイダーマン") {
    const drawn = drawCards(p, 1);
    if (
      pi >= 0 &&
      drawn === 1 &&
      p.hand.length &&
      p.hand[p.hand.length - 1].kind === "follower" &&
      p.hand[p.hand.length - 1].tribe === "英種族" &&
      G.titleMatchProgress
    )
      addTitleProgress(pi, "spiderman_english");
    log(
      "スパイダーマンのファンファーレ①：山札からカードを" +
        drawn +
        "枚引きました。",
    );
    applyNeitoNumber("7", pi, "スパイダーマン");
    log(
      "スパイダーマンのファンファーレ②：数字7を指定し、演出後の効果処理を完了しました。",
    );
    return;
  }
  if (c.name === "雪ミク") {
    log(
      "雪ミクの効果：雪ミクの上には通常ルールに加えてBPが雪ミクより高いフォロワーのみ出せます。",
    );
    return;
  }
  if (c.name === "ダセット" && !c.dasetEntryEffectPlayed) {
    locked = true;
    log("ダセットの登場演出：紫色の音符と音声を3秒間再生します。");
    render();
    window.playDasetEntryEffect(() => {
      c.dasetEntryEffectPlayed = true;
      locked = false;
      if (G && !G.winner) {
        resolveFanfare(pi, c);
        checkWinner();
      }
      if (G && !G.winner) {
        afterAction(pi);
      } else {
        render();
      }
    });
    return;
  }
  if (c.name === "ダセット") {
    const drawn = drawCards(p, 1);
    log("ダセットの機動①：山札からカードを" + drawn + "枚引きました。");
    applyNeitoNumber("L", pi, "ダセット");
    log(
      "ダセットの機動②：場が流れるまで全プレイヤーのLフォロワーを自動的に禁止しました。試合進行は停止しません。",
    );
    return;
  }
  if (c.name === "涼宮ハルヒ") {
    const counts = G.players.map((pl, i) => ({ i, count: pl.hand.length }));
    const min = Math.min(...counts.map((x) => x.count));
    const targets = counts.filter((x) => x.count === min);
    if (targets.length >= 2) {
      targets.forEach(x => addTitleProgress(x.i, "haruhi_target"));
      G.players.forEach((pl, i) => {
        const drawn = drawCards(pl, 3);
        log(
          "涼宮ハルヒのファンファーレ：手札最少が複数人（" +
            min +
            "枚）だったため、" +
            pl.name +
            "が" +
            drawn +
            "枚ドローしました。",
        );
      });
    } else {
      const target = targets[0];
      if (G.titleMatchProgress)
        addTitleProgress(target.i, "haruhi_target");
      const drawn = drawCards(G.players[target.i], 3);
      log(
        "涼宮ハルヒのファンファーレ：手札が最も少ない" +
          G.players[target.i].name +
          "（" +
          min +
          "枚）が" +
          drawn +
          "枚ドローしました。",
      );
    }
    return;
  }
  if (c.name === "ぐら") {
    const eligible = p.hand.filter((card) => card.name === "ぐり");
    if (!eligible.length) {
      log(
        "ぐらのファンファーレ：手札に「ぐり」がないため、効果は発動しません。",
      );
      return;
    }
    if (p.human) {
      G.pendingGura = true;
      log(
        "ぐらのファンファーレ：赤く光っている手札の「ぐり」をクリックして破壊してください。",
      );
    } else {
      const chosen = eligible[Math.floor(Math.random() * eligible.length)];
      destroyHandCard(p, chosen, "ぐら", "2");
      const deckFollowers = p.deck;
      if (deckFollowers.length) {
        const pick =
          doomPick(deckFollowers,p);
        p.deck = p.deck.filter((card) => card.id !== pick.id);
        p.hand.push(pick);
        p.deck = shuffle(p.deck);
        log(
          "ぐらのファンファーレ：CPUは山札からカード「" +
            pick.name +
            "」を手札に加え、山札をシャッフルしました。",
        );
      } else
        log(
          "ぐらのファンファーレ：山札にカードがないため、カードを加えられません。",
        );
    }
    return;
  }
  if (c.name === "ぐり") {
    const eligible = p.hand.filter((card) => card.name === "ぐら");
    if (!eligible.length) {
      log(
        "ぐりのファンファーレ：手札に「ぐら」がないため、効果は発動しません。",
      );
      return;
    }
    if (p.human) {
      G.pendingGuri = true;
      log(
        "ぐりのファンファーレ：赤く光っている手札の「ぐら」をクリックして破壊してください。",
      );
    } else {
      const chosen = eligible[Math.floor(Math.random() * eligible.length)];
      destroyHandCard(p, chosen, "ぐり", "5");
      const drawn = drawCards(p, 3);
      log(
        "ぐりのファンファーレ：手札の「ぐら」を破壊し、山札からカードを" +
          drawn +
          "枚引きました。",
      );
    }
    return;
  }
  if (c.name === "ゴジラ") {
    const eligible = p.hand.filter(
      (card) =>
        card.kind === "follower" &&
        fieldNumber(card) >= 5 &&
        true,
    );
    if (!eligible.length) {
      log(
        "ゴジラのファンファーレ：手札に「数字5以上」のフォロワーがいないため、破壊しません。",
      );
      return;
    }
    if (p.human) {
      G.pendingGodzilla = true;
      G.godzillaResolved = false;
      log(
        "ゴジラのファンファーレ：対象を選んで破壊するか、「破壊しない」を選んでください。",
      );
    } else {
      const chosen = eligible[Math.floor(Math.random() * eligible.length)];
      destroyHandCard(p, chosen, "ゴジラ", "7");
      log(
        "ゴジラのファンファーレ：手札の「" +
          chosen.name +
          "」（数字" +
          chosen.number +
          "）を破壊しました。",
      );
    }
    return;
  }
  if (c.name === "ウェスカー") {
    const eligible = p.grave.filter(
      (card) =>
        card.kind === "follower" &&
        card.tribe === "魔種族" &&
        fieldNumber(card) <= 5,
    );
    if (!eligible.length) {
      log(
        "ウェスカーのファンファーレ：墓地に数字5以下の魔種族フォロワーがいないため、効果を終了します。",
      );
      return;
    }
    if (p.human) {
      G.pendingMadoka = true;
      G.madokaOwner = pi;
      G.madokaPickMode = "wesker";
      showMadokaDeck();
      log(
        "ウェスカーのファンファーレ：墓地から数字5以下の魔種族フォロワーを1枚選んで手札に加えてください。選択するまでゲームは停止します。",
      );
    } else {
      const chosen = doomPick(eligible,p);
      p.grave = p.grave.filter((card) => card.id !== chosen.id);
      p.hand.push(chosen);
      addTitleProgress(pi,"wesker_recover");
      log(
        "ウェスカーのファンファーレ：CPUは墓地から数字" +
          chosen.number +
          "の魔種族フォロワー「" +
          chosen.name +
          "」を手札に加えました。",
      );
    }
    return;
  }
  if (c.name === "リボンちゃん") {
    const eligible = p.grave.filter(
      (card) =>
        card.kind === "follower" && ["5", "6"].includes(currentNumberLabel(card)),
    );
    if (!eligible.length) {
      log(
        "リボンちゃんのファンファーレ：墓地に数字5または6のフォロワーがいないため、効果を終了します。",
      );
      return;
    }
    if (p.human) {
      G.pendingMadoka = true;
      G.madokaOwner = pi;
      G.madokaPickMode = "ribbon";
      showMadokaDeck();
      log(
        "リボンちゃんのファンファーレ：墓地から数字5または6のフォロワーを1枚選んで手札に加えてください。選択するまでゲームは停止します。",
      );
    } else {
      const chosen = doomPick(eligible,p);
      p.grave = p.grave.filter((card) => card.id !== chosen.id);
      p.hand.push(chosen);
      log(
        "リボンちゃんのファンファーレ：CPUは墓地から数字" +
          chosen.number +
          "のフォロワー「" +
          chosen.name +
          "」を手札に加えました。",
      );
    }
    return;
  }
  if (c.name === "錦木千束") {
    const eligible = p.deck.filter((card) => isChizukoNoEffectFollower(card));
    if (!eligible.length) {
      log(
        "錦木千束のファンファーレ：山札に「効果なし」のフォロワーがいないため、効果を終了します。",
      );
      return;
    }
    if (p.human) {
      G.pendingMadoka = true;
      G.madokaOwner = pi;
      G.madokaPickMode = "chizuko";
      showMadokaDeck();
      log(
        "錦木千束のファンファーレ：山札から「効果なし」のフォロワーを最大3枚選んで手札に加えてください。1〜3枚で確定できます。",
      );
    } else {
      const chosen = (p.doomAI && exodiaPlan(p)?eligible.slice().sort((a,b)=>Number(EXODIA_PARTS.includes(b.name))-Number(EXODIA_PARTS.includes(a.name))):shuffle(eligible.slice())).slice(0,3);
      chosen.forEach((card) => {
        card.chizukoTitleMarked = true;
        p.deck = p.deck.filter((x) => x.id !== card.id);
        p.hand.push(card);
      });
      p.deck = shuffle(p.deck);
      log(
        "錦木千束のファンファーレ：CPUは山札から「効果なし」のフォロワー" +
          chosen.length +
          "枚を手札に加え、その後山札をシャッフルしました。",
      );
    }
    return;
  }
  if (c.name === "鹿目まどか") {
    const eligible = p.deck.filter(
      (card) => card.kind === "follower" && card.tribe === "魔種族",
    );
    if (!eligible.length) {
      log(
        "鹿目まどかのファンファーレ：山札に選択できる魔種族フォロワーがいないため、効果を終了します。",
      );
      return;
    }
    if (p.human) {
      G.pendingMadoka = true;
      G.madokaOwner = pi;
      showMadokaDeck();
      log(
        "鹿目まどかのファンファーレ：山札を確認し、魔種族フォロワーを1枚選んでください。選択するまでゲームは停止します。",
      );
    } else {
      const chosen = doomPick(eligible,p);
      p.deck = p.deck.filter((card) => card.id !== chosen.id);
      p.hand.push(chosen);
      p.deck = shuffle(p.deck);
      log(
        "鹿目まどかのファンファーレ：CPUは山札から魔種族フォロワー「" +
          chosen.name +
          "」を手札に加え、山札をシャッフルしました。",
      );
    }
    return;
  }
  if (c.name === "ホルス") {
    const eligible = p.deck.filter(
      (card) => card.kind === "follower" && card.tribe === "神種族",
    );
    if (!eligible.length) {
      log(
        "ホルスのファンファーレ：山札に選択できる神種族フォロワーがいないため、効果を終了します。",
      );
      return;
    }
    if (p.human) {
      G.pendingMadoka = true;
      G.madokaPickMode = "horus";
      G.madokaOwner = pi;
      showMadokaDeck();
      log(
        "ホルスのファンファーレ：山札を確認し、神種族フォロワーを1枚選んでください。選択するまでゲームは停止します。",
      );
    } else {
      const chosen = doomPick(eligible,p);
      p.deck = p.deck.filter((card) => card.id !== chosen.id);
      p.hand.push(chosen);
      p.deck = shuffle(p.deck);
      log(
        "ホルスのファンファーレ：CPUは山札から神種族フォロワー「" +
          chosen.name +
          "」を手札に加え、山札をシャッフルしました。",
      );
    }
    return;
  }
  if (c.name === "星野アイ") {
    G.pendingHoshinoAi = true;
    G.hoshinoAiOwner = pi;
    G.hoshinoAiSelections = G.players.map(()=>[]);
    G.hoshinoAiConfirmed = G.players.map((pl) => !pl.human);
    locked = !onlineMode;
    G.players.forEach((pl, i) => {
      const eligible = pl.hand.filter(
        (card) => card.kind === "follower" && card.tribe === "英種族",
      );
      if (pl.human) return;
      const count = Math.min(eligible.length, Math.floor(Math.random() * 3));
      G.hoshinoAiSelections[i] = shuffle(eligible)
        .slice(0, count)
        .map((card) => card.id);
      log(
        pl.name +
          "は星野アイの効果で英種族フォロワーを" +
          count +
          "枚選択しました。",
      );
    });
    showHoshinoAiPicker();
    log(
      "星野アイのファンファーレ：全プレイヤーの選択が終わるまで試合を一時停止します。各プレイヤーは手札の英種族フォロワーを0〜2枚破壊できます。",
    );
    return;
  }
  if (c.name === "ネク") {
    G.nekuOwner = pi;
    G.pendingNeku = true;
    G.nekuSelections = G.players.map(()=>null);
    G.nekuConfirmed = G.players.map(()=>false);
    G.players.forEach((pl, i) => {
      if (pl.human) {
        if (pl.hand.length === 0) {
          G.nekuSelections[i] = "";
          G.nekuConfirmed[i] = true;
          log(pl.name + "は手札がないためネクの効果をスキップします。");
        }
      } else {
        if (pl.hand.length === 0) {
          G.nekuSelections[i] = "";
          G.nekuConfirmed[i] = true;
          log(pl.name + "は手札がないためネクの効果をスキップします。");
        } else {
          const chosen = pl.doomAI?doomDiscard(pl.hand,pl):pl.hand[Math.floor(Math.random() * pl.hand.length)];
          G.nekuSelections[i] = chosen.id;
          G.nekuConfirmed[i] = true;
          log(
            pl.name +
              "は手札から「" +
              chosen.name +
              "」を選択し、効果処理を確認しました。",
          );
        }
      }
    });
    log(
      "ネクのファンファーレ：ネクは場に残ります。ゲーム進行を一時停止し、全プレイヤーが手札から1枚ずつ選びます。CPUは選択・確認済みです。あなたは手札を選び、確認ボタンを押してください。全員の確認後に破壊し、次のプレイヤーの番になります。",
    );
    return;
  }
  if (c.name === "アルル") {
    const groups = {};
    p.hand
      .filter((card) => card.kind === "follower")
      .forEach((card) => (groups[currentNumberLabel(card)] ??= []).push(card));
    const pairs = Object.values(groups).filter((arr) => arr.length >= 2);
    if (!pairs.length) {
      log(
        "アルルのファンファーレ：手札に同じ数字のフォロワーが2枚以上ないため、効果は発動しません。",
      );
      return;
    }
    if (p.human) {
      G.pendingAruru = true;
      G.aruruSelections = [];
      G.aruruResolved = false;
      log(
        "アルルのファンファーレ：アルルは場に残ります。ゲーム進行を一時停止し、手札から同じ数字のフォロワーを2枚選んでください。効果処理完了後、次のプレイヤーの番になります。",
      );
    } else {
      const pair = pairs[Math.floor(Math.random() * pairs.length)];
      const chosen = p.doomAI ? pairs.map(g=>g.slice().sort((a,b)=>discardScore(a,p)-discardScore(b,p)).slice(0,2)).sort((a,b)=>a.reduce((n,c)=>n+discardScore(c,p),0)-b.reduce((n,c)=>n+discardScore(c,p),0))[0] : shuffle(pair).slice(0,2);
      chosen.forEach((card) => destroyHandCard(p, card, "アルル", "5"));
      log(
        "アルルのファンファーレ：CPUは同じ数字（" +
          chosen[0].number +
          "）のフォロワー「" +
          chosen[0].name +
          "」「" +
          chosen[1].name +
          "」を破壊しました。",
      );
    }
    return;
  }
  if (c.name === "ハルク") {
    if (!p.hand.length) {
      log(
        "ハルクのファンファーレ：破壊できる手札がないため、効果を処理しません。",
      );
      return;
    }
    if (p.human) {
      G.pendingHulk = true;
      G.hulkResolved = false;
      log(
        "ハルクのファンファーレ：破壊したい手札のカードを1枚クリックしてください。カードの種類や数字は問いません。",
      );
    } else {
      const chosen = p.doomAI?doomDiscard(p.hand,p):p.hand[Math.floor(Math.random() * p.hand.length)];
      destroyHandCard(p, chosen, "ハルク", "4");
      log(
        "ハルクのファンファーレ：手札から「" +
          chosen.name +
          "」を選んで破壊しました。",
      );
    }
    return;
  }
  const m = text.match(/^(?:自分の)?山札からカードを(\d+)枚引く。?$/);
  if (m) {
    const count = Number(m[1]);
    const drawn = drawCards(p, count);
    log("ファンファーレ発動：「" + c.name + "」で" + drawn + "枚ドロー。");
    return;
  }
  if (/山札からカードを\d+枚引く|山札からカードを1枚引く/.test(text))
    log(
      "「" +
        c.name +
        "」のファンファーレは未実装の追加条件を含むため、まだ処理していません。",
    );
}
function playAllMightEffectSound() {
  const audio = document.getElementById("allMightEffectSound");
  if (!audio) return;
  try {
    audio.pause();
    audio.currentTime = 0;
    const result = audio.play();
    if (result && typeof result.catch === "function")
      result.catch(() =>
        log(
          "オールマイト効果音：音声の準備またはブラウザの再生許可が間に合いませんでした。",
        ),
      );
  } catch (e) {
    log("オールマイト効果音を再生できませんでした。");
  }
}
function doPlay(pi, idx, spellId = null, effectPlay = false) {
  if(G.pendingSpellAnnouncement||G.pendingMagnetoEntry||G.pendingInfinityEntry||G.pendingPantherEntry||G.pendingBocchiEntry||G.pendingFrierenEntry||G.pendingMarvelEntry)return false;
  const announcingPlayer=G.players[pi], announcingCard=announcingPlayer?.hand[idx];
  const announcingSpell=announcingPlayer?.hand.find(x=>x.id===spellId);
  if(!announcingCard)return false;
  if(Number.isInteger(G.spaceStoneRound)&&G.spaceStoneRound===G.turn&&announcingPlayer.followersPlayedRound===G.turn)return false;
  if(announcingSpell && !hasSpellAnnouncementPermit(pi,announcingCard,announcingSpell)) {
    const candidate=announcingSpell.name==='ビッグライト'?{...announcingCard,bigLightBoost:true}:announcingCard;
    if(!effectPlay && (!canPlay(candidate,announcingPlayer,announcingSpell) || effectiveCost(announcingCard,announcingPlayer)+(announcingSpell.cost||0)>availableCost(announcingPlayer,announcingSpell)))return false;
    if(queueSpellAnnouncement(pi,announcingCard,announcingSpell,"direct",effectPlay))return true;
  }
  G.effectSequence = (G.effectSequence || 0) + 1;
  let p = G.players[pi],
    c = p.hand[idx];
  if (!effectPlay && !canPlay(c, p, p.hand.find(x=>x.id===spellId))) return false;
  if(c.name==='マグニートー' && G.field.length && !c.magnetoPrepared){
    const moveSpell=p.hand.find(x=>x.id===spellId);
    if(!effectPlay&&effectiveCost(c,p)+(moveSpell?.cost||0)>availableCost(p,moveSpell))return false;
    const choices=magnetoChoices(c,p,p.hand.find(x=>x.id===spellId));
    if(choices.ids.length){
      beginExcelChoice({actor:pi,owner:pi,source:c.name,stage:'magnetoMove',ids:choices.ids,min:choices.canSkip?0:1,max:1,followerId:c.id,spellId,effectPlay});
      return true;
    }
  }
  const buttercupFreeCostAtPlay =
    c.name === "バターカップ" && effectiveCost(c, p) === 0;
  if (c.name === "バターカップ")
    c.buttercupFreeCostAtPlay = buttercupFreeCostAtPlay;
  const allMightBelow = G.field.length
    ? G.field[G.field.length - 1].card
    : null;
  const allMightFlowTrigger =
    c.name === "オールマイト" &&
    allMightBelow &&
    allMightBelow.kind === "follower" &&
    Number(fieldNumber(allMightBelow)) === 3;
  let spell = spellId ? p.hand.find((x) => x.id === spellId) : null;
  let total = effectPlay ? 0 : effectiveCost(c, p) + (spell ? spell.cost : 0);
  if (total > availableCost(p, spell)) return false;
  if (spell?.name === '見張りのワード' && !spell.excelResolved) {
    const ids = wardTargets(p);
    if (!ids.length) return false;
    beginExcelChoice({actor:pi,owner:pi,source:spell.name,stage:'wardTarget',ids,min:1,max:1,followerId:c.id,spellId:spell.id});
    return true;
  }
  if(spell?.name==='油屋' && !spell.excelResolved){
    const numbers=new Set(p.grave.filter(x=>x.kind==='follower').map(currentNumberLabel));
    const ids=p.deck.filter(x=>x.kind==='follower'&&x.number!=='L'&&!numbers.has(currentNumberLabel(x))).map(x=>x.id);
    if(ids.length){c.oilReservedCost=effectiveCost(c,p);beginExcelChoice({owner:pi,source:spell.name,stage:'oilSearch',ids,min:1,max:1,followerId:c.id,spellId:spell.id});return true;}
    p.deck=shuffle(p.deck);
  }
  if (spell?.name === "アルセウスフォン" && !spell.excelResolved) {
    const choices = p.deck.filter(x => x.kind === "follower" && isSpirit(x));
    if (choices.length) {
      beginExcelChoice({owner:pi, source:spell.name, stage:"phone", ids:choices.map(x=>x.id), min:1, max:1, followerId:c.id, spellId:spell.id});
      return true;
    }
  }
  if(spell?.name==='キラー'&&!spell.excelResolved&&p.deck.length){
    beginExcelChoice({owner:pi,source:spell.name,stage:'killer',ids:['add','destroy'],revealed:[p.deck[p.deck.length-1]],min:1,max:1,followerId:c.id,spellId:spell.id});return true;
  }
  if(spell && !spell.excelResolved && ['満月','セレブロ'].includes(spell.name)){
    const context={actor:pi,followerId:c.id,spellId:spell.id,source:spell.name};
    if(spell.name==='満月'){
      startEffectResults(pi,spell.name);drawCards(p,2);
      continueFullMoon({...context,remaining:G.players.map((_,i)=>i).filter(i=>i!==pi)});
    }else{
      const choices=cerebroReturnChoices(p,c.id);
      if(!choices.length)return false;
      beginExcelChoice({...context,owner:pi,stage:'cerebroReturn',ids:choices.map(x=>x.id),min:1,max:1});
    }
    return true;
  }
  const handPlayTitle = {ダセット:'daset_play',リオレウス:'rathalos_play',ルーファウス:'rufus_play'}[c.name];
  if (handPlayTitle) addTitleProgress(pi, handPlayTitle);
  if (c.name === '大魔王ゾーマ') p.playedZomaFromHand = true;
  p.victoryBlockedByL=c.number === "L";
  if (c.number === "L") p.playedLRounds = [...new Set([...(p.playedLRounds || []), G.turn])].filter(n => n >= G.turn - 1);
  if (pi >= 0 && G.titleMatchProgress) {
    if (
      c.name === "ロクサス" &&
      effectiveCost(c, p) === 0 &&
      p.grave.some((x) => x.name === "ソラ")
    )
      addTitleProgress(pi, "roxas_zero");
    if (c.name === "ネート") addTitleProgress(pi, "neito_play");
    if (
      c.name === "球磨川禊" &&
      allMightBelow &&
      currentNumberLabel(allMightBelow) === "L"
    )
      addTitleProgress(pi, "kumagawa_l");
    if (c.name === "鹿目まどか") addTitleProgress(pi, "madoka_play");
    if (
      c.name === "くちぱっち" &&
      G.field.some((entry) => entry.card && entry.card.kind === "follower")
    )
      addTitleProgress(pi, "kuchipatchi_field");
    if (
      c.name === "カレーパンマン" &&
      G.field.some((entry) => entry.card && entry.card.kind === "follower")
    )
      addTitleProgress(pi, "curry_field");
    if (
      c.name === "リュウ" &&
      G.field.some((entry) => entry.card && entry.card.kind === "follower")
    )
      addTitleProgress(pi, "wandering_fighter_ryu");
    if (c.name === "アヤシシ") addTitleProgress(pi, "barrier_rush_ayashishi");
    const owned = [
      ...p.hand,
      ...p.deck,
      ...p.grave,
      ...G.field
        .filter((entry) => entry.player === pi)
        .map((entry) => entry.card),
    ];
    const fiveCount = owned.filter(
      (card) => card.kind === "follower" && String(card.number) === "5",
    ).length;
    const sixCount = owned.filter(
      (card) => card.kind === "follower" && String(card.number) === "6",
    ).length;
    if (fiveCount === 4 && sixCount === 4) addTitleProgress(pi, "five_six_deck");
  }
  if(buttercupFreeCostAtPlay)addTitleProgress(pi,'buttercup_zero');
  if(c.name==='マキマ')addTitleProgress(pi,'makima_play');
  if(c.name==='ヒソカ'&&allMightBelow?.kind==='follower'&&fieldNumber(allMightBelow)===7)addTitleProgress(pi,'hisoka_seven');
  if(G.players.some(x=>x.doomAI)){
    const s=doomStats(p),high=doomPower(c)>=6;
    if(c.name==='お父様')s.fatherPlayed=true;
    if(p.doomAI && primaryCards[p.strategy]?.includes(c.name))s.anchorPlayed=true;
    if(p.human && allMightBelow && doomPower(allMightBelow)>=6)s.highReplies=(s.highReplies||0)+1;
    s.plays++;if(p.deck.length>=10 && high)s.high++;
    if(p.deck.length<10){s.late++;if(high)s.lateHigh++;}
  }
  G.playEvent = {
    sequence: G.effectSequence,
    playedAt: Date.now(),
    actor: pi,
    spell: spell ? {...spell} : null,
    card: { id: c.id, name: c.name, number: c.number, effectActivated: c.name === "ともだち" ? tomodachiCanActivate() : true },
    below: allMightBelow
      ? {
          kind: allMightBelow.kind,
          name: allMightBelow.name,
          number: currentNumberLabel(allMightBelow),
        }
      : null,
  };
  G.playEvents=[...(G.playEvents||[]),G.playEvent].slice(-64);
  if(spell)delete G.spellAnnouncementPermit;
  c.entryPaidCost=effectPlay?0:effectiveCost(c,p);
  let ids = [c.id];
  if (spell) ids.push(spell.id);
  p.hand = p.hand.filter((x) => !ids.includes(x.id));
  p.cost = availableCost(p, spell) - total;
  G.players.forEach((x) => (x.passed = x.forcedPassRound===G.turn));
  G.passes = 0;
  p.activated = false;
  if (spell && spell.name === "鬼人薬") {
    c.bp = Number(c.bp || 0) + 4000;
    c.demonDrugBoost = true;
    c.demonDrugBonus = (Number(c.demonDrugBonus)||0) + 4000;
    log(
      "鬼人薬の効果：" +
        c.name +
        "のBPが+4000され、BP " +
        Number(c.bp).toLocaleString() +
        "で場に出ます。",
    );
  }
  if (
    spell &&
    spell.name === "ビッグライト" &&
    c.kind === "follower" &&
    c.number !== "L"
  ) {
    c.bigLightBoost = true;
    log(
      "ビッグライトの効果：" +
        c.name +
        "の数字が" +
        c.number +
        "から" +
        fieldNumber(c) +
        "に+1され、数字が発光表示されます。",
    );
  }
  if(spell?.name==='キュリア') {
    G.qurioBonus=(G.qurioBonus||0)+2; G.qurioUsed=true;
    log('キュリア：場が流れるまで全員の手札・場の龍種族は数字+2。メルゼナは優先的に7になります。');
  }
  if(spell?.name==='20世紀博'){
    G.expoUntilRound=G.turn+1;
    log('20世紀博：次の場が流れた後の番が終わるまで、全員の手札にある数字4〜7のフォロワーは数字1になります（場・山札・墓地・Lを除く）。');
  }
  delete c.magnetoPrepared;
  p.followersPlayedRound=G.turn;
  if(c.name==='サノス'&&p.powerStoneRound===G.turn)c.powerStoneFieldRound=G.turn;
  const belowEntry=G.field.at(-1);
  const playedEntry={player:pi,card:c};
  if(c.name==='仮面ライダーダブル')playedEntry.numberChangeAtEntry=G.numberChangeSequence||0;
  G.field.push(playedEntry);
  if(c.name==='メルゼナ'&&fieldNumber(c)===7)addTitleProgress(pi,'malzeno_seven');
  if(c.name==='ソラ'&&fieldNumber(c)>=7)addTitleProgress(pi,'sora_seven');
  if(belowEntry?.card.name==='マリオ'&&belowEntry.player!==pi){const before=Number(c.bp)||0;c.bp=Math.max(0,before-5000);const reduction=before-c.bp;c.marioPenalty=(c.marioPenalty||0)+reduction;log('マリオ：'+c.name+'のBPを'+reduction+'下げました（最低0）。');if(effectiveBP(c)===0){const marioOwner=G.players[belowEntry.player];const drawn=drawCards(marioOwner,2);if(reduction>0&&drawn===2)addTitleProgress(belowEntry.player,'mario_draw');log('マリオ：上にのった'+c.name+'のBPが0のため、'+marioOwner.name+'が'+drawn+'枚引きました。');}}


  if(c.number!=='L'&&fieldNumber(c)%2===0)p.evenPlayedRound=G.turn;
  if(c.name==='スルト'){
    const surtNumber=fieldNumber(c);
    G.playEvent.card.surtMeteorActive=surtNumber>=3 && surtNumber!==Number(c.number);
    if(G.playEvent.card.surtMeteorActive)window.playSurtMeteors?.();
  }
  if(G.newWordBuffOwner===pi&&c.number!=='L'&&fieldNumber(c)===7){
    const owner=G.newWordBuffOwner;G.newWordBuffOwner=null;
    const without=fieldNumber(c);G.newWordBuffOwner=owner;
    if(without<7)addTitleProgress(pi,'newword_seven');
  }
  if (spell?.name === "サラマンダーブレス" && c.tribe === "龍種族") {
    collectEffectResults();startEffectResults(pi,spell.name);
    G.players.forEach((op, oi) => {
      if (oi === pi) return;
      const followers = op.hand.filter(x=>x.kind === "follower");
      const highest = Math.max(...followers.map(x=>x.number === "L" ? Infinity : fieldNumber(x)));
      const choices = followers.filter(x=>(x.number === "L" ? Infinity : fieldNumber(x)) === highest);
      if (choices.length) destroyHandCard(op, choices[Math.floor(Math.random()*choices.length)], spell.name, "S");
    });
    collectEffectResults(true);G.effectResultContext=null;
  }
  if (
    pi >= 0 &&
    G.titleMatchProgress &&
    c.name === "スルト" &&
    Number(fieldNumber(c)) >= 4
  )
    addTitleProgress(pi, "surt_4plus");
  if (spell) {
    p.grave.push(spell);

    if(infinityStoneNames.includes(spell.name)){log(p.name+"はスペル「"+spell.name+"」を使用しました。");}
    else if (
      spell.name === "油屋" ||
      spell.name === "キュリア" ||
      spell.name === "ハッスルねじ" ||
      spell.name === "アルセウスフォン" ||
      spell.name === "サラマンダーブレス" ||
      spell.name === "スーパーキノコ" ||
      spell.name === "鬼人薬" ||
      spell.name === "ヴィブラニウム" ||
      spell.name === "ビッグライト" || spell.name === "見張りのワード" || spell.name === "20世紀博"
    ) {
      log(
        p.name +
          "はスペル「" +
          spell.name +
          "」をフォロワーと同時使用し、効果を解決しました。",
      );
    } else {
      log(
        p.name +
          "はスペル「" +
          spell.name +
          "」をフォロワーと同時使用（効果未実装）。",
      );
    }
  }
  G.passes = 0;
  log(
    p.name +
      "が「" +
      c.name +
      "」（数字 " +
      c.number +
      " / BP " +
      c.bp +
      " / コスト" +
      c.cost +
      "）を出しました。",
  );
  // Only the first eligible follower played in the next round consumes the grant.
  if(p.strangeRound===G.turn && c.number!=='L' && Number(DATA.catalog.find(x=>x.name===c.name)?.cost??c.cost)<=2){
    delete p.strangeRound;
    if(String(c.effect).includes('ファンファーレ：'))
      (G.strangeRepeatQueue ||= []).push({owner:pi,card:{...c},remaining:1,below:allMightBelow?{...allMightBelow}:null});
  }
  if(spell&&infinityStoneNames.includes(spell.name)){
    queueStoneEntry(pi,spell,c,{allMightBelow,allMightFlowTrigger,buttercupFreeCostAtPlay});return true;
  }
  return continueFollowerPlay(pi,c,{allMightBelow,allMightFlowTrigger,buttercupFreeCostAtPlay});
}
function continueFollowerPlay(pi,c,{allMightBelow,allMightFlowTrigger,buttercupFreeCostAtPlay,pantherShown,frierenShown,marvelShown}={}){
  const p=G.players[pi];
  if(c.name==='ブラックパンサー'&&!pantherShown){
    queuePantherEntry(pi,c,{allMightBelow,allMightFlowTrigger,buttercupFreeCostAtPlay});return true;
  }
  if(c.name==='フリーレン'&&!frierenShown){
    queueFrierenEntry(pi,c,{allMightBelow,allMightFlowTrigger,buttercupFreeCostAtPlay});return true;
  }
  if((c.name==='アイアンマン'||c.name==='グリーンゴブリン')&&!marvelShown){
    queueMarvelEntry(pi,c,{allMightBelow,allMightFlowTrigger,buttercupFreeCostAtPlay});return true;
  }
  beginFollowerEffect(pi,c);
  if (
    c.name === "球磨川禊" &&
    allMightBelow &&
    currentNumberLabel(allMightBelow) === "L"
  ) {
    locked = true;
    const overlay = document.createElement("div");
    recordFollowerEffect(pi,c.name);
    overlay.id = "kumagawaEntryOverlay";
    overlay.innerHTML =
      '<img src="./effects4/kumagawa-entry.jpg" alt="球磨川禊 登場演出">';
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.94);display:flex;align-items:center;justify-content:center;opacity:1;animation:kumagawaEntryFade .18s ease-out forwards;";
    const style = document.createElement("style");
    style.id = "kumagawaEntryStyle";
    style.textContent =
      "@keyframes kumagawaEntryFade{to{opacity:1}}#kumagawaEntryOverlay img{display:block;max-width:100vw;max-height:100vh;width:100%;height:100%;object-fit:contain;animation:kumagawaEntryZoom 2s cubic-bezier(.16,.75,.25,1) both}@keyframes kumagawaEntryZoom{0%{transform:scale(1.12);filter:brightness(.55)}35%{transform:scale(1);filter:brightness(1.12)}100%{transform:scale(1);filter:brightness(1)}}";
    document.head.appendChild(style);
    document.body.appendChild(overlay);
    const entryAudio = new Audio("./effects4/kumagawa-voice.mp3");
    entryAudio.preload = "auto";
    entryAudio.volume = 1;
    entryAudio
      .play()
      .catch(() =>
        log(
          "球磨川禊の登場音声を再生できませんでした。ブラウザの音声再生設定を確認してください。",
        ),
      );
    log("球磨川禊の登場演出：画像と音声を2秒間再生します。");
    render();
    window.setTimeout(() => {
      entryAudio.pause();
      try {
        entryAudio.currentTime = 0;
      } catch (e) {}
      overlay.remove();
      style.remove();
      locked = false;
      if (G && !G.winner) {
        checkWinner();
        if (!G.winner) afterAction(pi);
        else render();
      } else render();
    }, 2000);
    return true;
  }

  const intrinsicActive = (c.name==='スルト'&&p.hand.length>=5)
    || (c.name==='ソラ'&&G.field.some(x=>x.card.id!==c.id&&x.card.tribe==='英種族'))
    || (c.name==='メルゼナ'&&G.qurioUsed)
    || (c.name==='ロクサス'&&effectiveCost(c,p)===0)
    || (c.name==='ジェネシスドラゴン'&&p.deck.length===0)
    || (c.name==='ヒソカ'&&allMightBelow?.kind==='follower'&&fieldNumber(allMightBelow)===7)
    || (c.name==='球磨川禊'&&allMightBelow?.number==='L')
    || ['仮面ライダーダブル','梅喧','雪ミク'].includes(c.name)
    || buttercupFreeCostAtPlay;
  if(intrinsicActive)recordFollowerEffect(pi,c.name);
  if (c.name === "仮面ライダーダブル") {
    log(
      "仮面ライダーダブルのファンファーレ：場に出たため数字が6になりました。",
    );
  }
  if (c.name === "ガブリエル") {
    G.gabrielPendingOwner = pi;
    log(
      "ガブリエルの効果待機：ガブリエルを場に出しました。他のプレイヤー全員がパスして場が流れると、効果が発動します。",
    );
    return true;
  }
  if (c.name === "ニューワード") {
    G.newWordPendingOwner = pi;
    log(
      "ニューワードの効果待機：ニューワードを場に出しました。残りのプレイヤーがパスして場が流れると、次の自分の番の数字上昇効果が発動します。",
    );
    return true;
  }
  if (/^シェリー[＆&]ブラ[コゴ]$/.test(String(c.name || ""))) { applySherryState(); render(); return true; }
  if (c.name === "オールマイト") {
    const drawn = drawCards(p, 1);
    log(
      "オールマイトのファンファーレ：山札からカードを" +
        drawn +
        "枚引きました。",
    );
    if (allMightFlowTrigger) {
      locked = true;
      playAllMightEffectSound();
      const overlay = document.getElementById("allMightEffectOverlay");
      if (overlay) {
        overlay.classList.add("show");
        overlay.setAttribute("aria-hidden", "false");
      }
      log(
        "オールマイトの効果発動：直下のフォロワーの数字が3のため、2秒後にパス状況に関係なく場を流します。「私が来た！」",
      );
      render();
      setTimeout(() => {
        if (overlay) {
          overlay.classList.remove("show");
          overlay.setAttribute("aria-hidden", "true");
        }
        locked = false;
        if (G && !G.winner) {
          addTitleProgress(pi,'allmight_flow');flow(pi);
        }
        render();
        if (G && !G.winner && !isLocalTurn()) cpuLoop();
      }, 2000);
      checkWinner();
      return true;
    }
    checkWinner();
    return true;
  }
  if (c.name === "ネルギガンテ") {
    locked = true;
    const thornOverlay = document.getElementById("nergiganteThornStageOverlay");
    const thornAudio = document.getElementById("nergiganteStageSound");
    if (thornAudio) {
      try {
        thornAudio.pause();
        thornAudio.currentTime = 0;
        const playPromise = thornAudio.play();
        if (playPromise && typeof playPromise.catch === "function")
          playPromise.catch(() =>
            log(
              "ネルギガンテの演出音声：ブラウザの再生制限により音声を再生できませんでした。",
            ),
          );
      } catch (e) {
        log("ネルギガンテの演出音声を再生できませんでした。");
      }
    }
    if (thornOverlay) {
      thornOverlay.innerHTML = "";
      const addEffect = (tag, cls, style = "") => {
        const el = document.createElement(tag);
        el.className = cls;
        if (style) el.style.cssText = style;
        thornOverlay.appendChild(el);
        return el;
      };
      addEffect("i", "impact-core");
      addEffect("i", "shockwave", "--delay:.22s");
      addEffect("i", "shockwave", "--delay:.38s");
      addEffect("i", "flash");
      // 画面の外周から中心へ、巨大な黒棘が時間差で一斉に突き刺さる
      for (let i = 0; i < 58; i++) {
        const thorn = document.createElement("i");
        thorn.className = "thorn";
        const side = i % 4,
          along = Math.random() * 112 - 6;
        const x =
          side === 0
            ? along
            : side === 1
              ? along
              : side === 2
                ? Math.random() * 22 - 11
                : 78 + Math.random() * 22;
        const y =
          side === 0
            ? Math.random() * 22 - 11
            : side === 1
              ? 78 + Math.random() * 22
              : along;
        const w = (18 + Math.random() * 48).toFixed(1) + "px";
        const h = (170 + Math.random() * 310).toFixed(1) + "px";
        const rot =
          (
            Math.random() * 110 -
            55 +
            (side === 1 || side === 3 ? 90 : 0)
          ).toFixed(1) + "deg";
        const dx = ((50 - x) * (0.7 + Math.random() * 0.45)).toFixed(0) + "vw";
        const dy = ((50 - y) * (0.7 + Math.random() * 0.45)).toFixed(0) + "vh";
        const delay = (0.08 + Math.random() * 0.42).toFixed(3) + "s";
        thorn.style.cssText =
          "--x:" +
          x.toFixed(2) +
          "%;--y:" +
          y.toFixed(2) +
          "%;--w:" +
          w +
          ";--h:" +
          h +
          ";--rot:" +
          rot +
          ";--dx:" +
          dx +
          ";--dy:" +
          dy +
          ";--delay:" +
          delay +
          ";";
        thornOverlay.appendChild(thorn);
      }
      // 爆風で飛び散る岩片・棘の破片
      for (let i = 0; i < 52; i++) {
        const debris = document.createElement("i");
        debris.className = "debris";
        const angle = Math.random() * Math.PI * 2,
          dist = 25 + Math.random() * 65;
        const tx = (Math.cos(angle) * dist).toFixed(1) + "vw",
          ty = (Math.sin(angle) * dist).toFixed(1) + "vh";
        const size = (5 + Math.random() * 22).toFixed(1) + "px";
        const delay = (0.28 + Math.random() * 0.28).toFixed(3) + "s";
        debris.style.cssText =
          "--x:" +
          (45 + Math.random() * 10).toFixed(2) +
          "%;--y:" +
          (42 + Math.random() * 16).toFixed(2) +
          "%;--size:" +
          size +
          ";--tx:" +
          tx +
          ";--ty:" +
          ty +
          ";--spin:" +
          (Math.random() * 720 - 360).toFixed(0) +
          "deg;--delay:" +
          delay +
          ";";
        thornOverlay.appendChild(debris);
      }
      thornOverlay.classList.remove("show");
      void thornOverlay.offsetWidth;
      thornOverlay.classList.add("show");
      thornOverlay.setAttribute("aria-hidden", "false");
    }
    log(
      "ネルギガンテの登場演出：巨大な衝撃波と閃光が広がり、黒い棘と岩片が画面全体へ炸裂します。専用音声とともに4.3秒間、試合進行を停止します。",
    );
    render();
    window.setTimeout(() => {
      if (thornAudio) {
        thornAudio.pause();
        try {
          thornAudio.currentTime = 0;
        } catch (e) {}
      }
      if (thornOverlay) {
        thornOverlay.classList.remove("show");
        thornOverlay.setAttribute("aria-hidden", "true");
        thornOverlay.innerHTML = "";
      }
      locked = false;
      if (G && !G.winner) {
        resolveFanfare(pi, c);
        checkWinner();
      }
      if (G && !G.winner) {
        afterAction(pi);
      } else {
        render();
      }
    }, 4300);
    return true;
  }
  if (c.name === "成歩堂龍一") {
    locked = true;
    const objectionOverlay = document.getElementById(
      "naruhodoObjectionOverlay",
    );
    const objectionAudio = document.getElementById("naruhodoObjectionSound");
    if (objectionOverlay) {
      objectionOverlay.classList.add("show");
      objectionOverlay.setAttribute("aria-hidden", "false");
    }
    if (objectionAudio) {
      try {
        objectionAudio.currentTime = 0;
        const playPromise = objectionAudio.play();
        if (playPromise && typeof playPromise.catch === "function")
          playPromise.catch(() =>
            log(
              "成歩堂龍一の効果音：ブラウザの再生制限により音声を再生できませんでした。",
            ),
          );
      } catch (e) {
        log("成歩堂龍一の効果音を再生できませんでした。");
      }
    }
    log("成歩堂龍一の演出：「異議あり！」。2秒間、試合進行を停止します。");
    render();
    setTimeout(() => {
      if (objectionOverlay) {
        objectionOverlay.classList.remove("show");
        objectionOverlay.setAttribute("aria-hidden", "true");
      }
      if (objectionAudio) {
        objectionAudio.pause();
        objectionAudio.currentTime = 0;
      }
      locked = false;
      if (G && !G.winner) {
        resolveFanfare(pi, c);
        checkWinner();
      }
      if (G && !G.winner) {
        // 演出中は doPlay 後の通常ターン進行が保留されるため、
        // 効果解決後に通常の afterAction で次のプレイヤーへ番を渡す。
        afterAction(pi);
      } else {
        render();
      }
    }, 2000);
    return true;
  }
  if (c.name === "マキマ") {
    G.makimaPending = true;
    log(
      "マキマの効果待機：山札から2枚引き、場が流れた後に全プレイヤーの手札・場の英種族を+2、魔種族を-2します。",
    );
    const drawn = drawCards(p, 2);
    log("マキマのファンファーレ：山札からカードを" + drawn + "枚引きました。");
    return true;
  }
  if (c.name === "うちはマダラ") {
    locked = true;
    const stage = document.getElementById("madaraSharinganStage");
    const sound = document.getElementById("madaraSharinganSound");
    if (stage) {
      stage.classList.remove("active");
      void stage.offsetWidth;
      stage.classList.add("active");
      stage.setAttribute("aria-hidden", "false");
    }
    if (sound) {
      try {
        sound.pause();
        sound.currentTime = 0;
        sound.volume = 1;
        const playPromise = sound.play();
        if (playPromise && typeof playPromise.catch === "function")
          playPromise.catch(() =>
            log("うちはマダラの演出音声を再生できませんでした。"),
          );
      } catch (e) {
        log("うちはマダラの演出音声を再生できませんでした。");
      }
    }
    log("うちはマダラの登場演出：写輪眼が発動。2秒間、試合を停止します。");
    render();
    setTimeout(() => {
      if (stage) {
        stage.classList.remove("active");
        stage.setAttribute("aria-hidden", "true");
      }
      if (sound) {
        sound.pause();
        try {
          sound.currentTime = 0;
        } catch (e) {}
      }
      locked = false;
      if (G && !G.winner) {
        resolveFanfare(pi, c);
        checkWinner();
      }
      if (G && !G.winner) {
        afterAction(pi);
      } else {
        render();
      }
    }, 2000);
    return true;
  }
  if (c.name === "ルクソード" && luxordCanActivate(pi)) {
    const count = luxordTargetCount();
    // The event is transmitted with the same count to all online seats.
    if (G.playEvent?.card) {
      G.playEvent.card.luxordTargetCount = count;
      G.playEvent.card.effectActivated = true;
    }
    const match = G.matchId, sequence = G.effectSequence;
    locked = true;
    G.actionLocked = true;
    log('ルクソード：破壊対象Lフォロワー' + count + '枚のカードを散らし、3秒間試合を停止します。');
    render();
    window.playLuxordEntry?.(count, () => {
      if (G?.matchId !== match || G.effectSequence !== sequence) return;
      locked = false;
      G.actionLocked = false;
      if (!G.winner) resolveFanfare(pi, G.field.find(entry=>entry.card.id===c.id)?.card || c);
      if (!hasPendingEffect()) checkWinner();
      if (!G.winner) afterAction(pi); else render();
      notifyGameChanged();
    }, c.id);
    return true;
  }
  if (c.name === "ルクソード" && G.playEvent?.card) {
    G.playEvent.card.effectActivated = false;
    G.playEvent.card.luxordTargetCount = 0;
  }
  if (c.name === "アルセウス") {
    const matchId = G.matchId, sequence = G.effectSequence;
    locked = true;
    G.actionLocked = true;
    log("アルセウス：鳴き声と創造の光を6.5秒間再生し、試合を停止します。");
    render();
    window.playArceusEntry?.(() => {
      if (!G || G.matchId !== matchId || G.effectSequence !== sequence) return;
      locked = false;
      G.actionLocked = false;
      if (!G.winner) resolveFanfare(pi, c);
      if (!hasPendingEffect()) checkWinner();
      if (!G.winner) afterAction(pi); else render();
      notifyGameChanged();
    });
    return true;
  }
  if (c.name === "ドクタードゥーム") {
    const match = G.matchId, sequence = G.effectSequence;
    locked = true;
    G.actionLocked = true;
    log("ドクタードゥーム：登場演出を5秒間再生します。");
    window.playDoomEntry?.(() => {
      if (G?.matchId !== match || G.effectSequence !== sequence) return;
      locked = false;
      G.actionLocked = false;
      if (!G.winner) resolveFanfare(pi, G.field.find(entry=>entry.card.id===c.id)?.card || c);
      if (!hasPendingEffect()) checkWinner();
      if (!G.winner) afterAction(pi); else render();
      notifyGameChanged();
    });
    render();
    return true;
  }
  if (c.name === "ガス人間") {
    locked=true;
    G.actionLocked=true;
    G.pendingGasEntry={sequence:G.effectSequence,cardId:c.id,owner:pi,driver:activeHumanSeat()};
    log('ガス人間：白い煙が場を駆け巡る。7.5秒間、試合を停止します。');
    render();
    return true;
  }
  if (c.name === "ともだち" && tomodachiCanActivate()) {
    const matchId=G.matchId, sequence=G.effectSequence;
    locked=true;G.actionLocked=true;
    log("ともだち：ケンヂ君。7秒間、試合を停止します。");
    window.playTomodachiEntry(()=>{
      if(!G || G.matchId!==matchId || G.effectSequence!==sequence)return;
      locked=false;G.actionLocked=false;
      if(!G.winner)resolveFanfare(pi,c);
      if(!hasPendingEffect())checkWinner();
      if(!G.winner)afterAction(pi);else render();
    });
    render();
    return true;
  }
  if (c.name === "大魔王ゾーマ") {
    const matchId=G.matchId, sequence=G.effectSequence;
    locked=true;G.actionLocked=true;
    log("大魔王ゾーマ：2秒間、試合を停止します。");
    window.playZomaEntry(()=>{
      if(!G || G.matchId!==matchId || G.effectSequence!==sequence)return;
      locked=false;G.actionLocked=false;
      if(!G.winner)resolveFanfare(pi,c);
      if(!hasPendingEffect())checkWinner();
      if(!G.winner)afterAction(pi);else render();
    });
    render();
    return true;
  }
  if (c.name === "サイタマ") {
    const match=G.matchId,sequence=G.effectSequence;
    locked=true;G.actionLocked=true;
    window.playSaitamaEntry(()=>{
      if(G?.matchId!==match||G.effectSequence!==sequence)return;
      locked=false;G.actionLocked=false;
      if(!G.winner)resolveFanfare(pi,c);
      if(!hasPendingEffect())checkWinner();
      if(!G.winner)afterAction(pi);else render();
    });
    render();return true;
  }
  if (c.name === "セーラームーン") {
    const match=G.matchId, sequence=G.effectSequence;
    locked=true;G.actionLocked=true;
    window.playSailorMoonEntry(()=>{
      if(G?.matchId!==match || G.effectSequence!==sequence)return;
      locked=false;G.actionLocked=false;
      if(!G.winner)resolveFanfare(pi,G.field.find(e=>e.card.id===c.id)?.card || c);
      if(!hasPendingEffect())checkWinner();
      if(!G.winner)afterAction(pi);else render();
    });
    render();return true;
  }
  if (c.name === "鹿目まどか") {
    const match=G.matchId, sequence=G.effectSequence;
    locked=true;
    log("鹿目まどかの登場演出：3秒間、試合を停止します。");
    window.playMadokaEntry(()=>{
      if(G?.matchId!==match || G.effectSequence!==sequence)return;
      locked=false;
      if(!G.winner)resolveFanfare(pi,G.field.find(entry=>entry.card.id===c.id)?.card || c);
      if(!hasPendingEffect())checkWinner();
      if(!G.winner)afterAction(pi);else render();
    });
    render();
    return true;
  }
  if (c.name === "アヴァ") {
    const match=G.matchId, sequence=G.effectSequence;
    locked=true;
    log("アヴァの登場演出：3.5秒間、試合を停止します。");
    window.playAvaEntry?.(()=>{
      if(G?.matchId!==match || G.effectSequence!==sequence)return;
      locked=false;
      if(!G.winner)resolveFanfare(pi,G.field.find(entry=>entry.card.id===c.id)?.card || c);
      if(!hasPendingEffect())checkWinner();
      if(!G.winner)afterAction(pi);else render();
    });
    render();
    return true;
  }
  if (c.name === "ジョーカー") {
    const match=G.matchId, sequence=G.effectSequence;
    locked=true;G.actionLocked=true;
    log("ジョーカーの登場演出：8秒間、試合を停止します。");
    window.playJokerEntry(()=>{
      if(G?.matchId!==match || G.effectSequence!==sequence)return;
      locked=false;G.actionLocked=false;
      if(!G.winner)resolveFanfare(pi,G.field.find(entry=>entry.card.id===c.id)?.card || c);
      if(!hasPendingEffect())checkWinner();
      if(!G.winner)afterAction(pi);else render();
    });
    render();
    return true;
  }
  if (c.name === "ハルク") {
    const match=G.matchId, sequence=G.effectSequence;
    locked=true;
    log("ハルクの登場演出：岩を破壊！3秒間、試合を停止します。");
    window.playHulkEntry(()=>{
      if(G?.matchId!==match || G.effectSequence!==sequence)return;
      locked=false;
      if(!G.winner)resolveFanfare(pi,G.field.find(entry=>entry.card.id===c.id)?.card || c);
      if(!hasPendingEffect())checkWinner();
      if(!G.winner)afterAction(pi);else render();
    });
    render();
    return true;
  }
  if (c.name === "スパイダーマン") {
    const match=G.matchId,sequence=G.effectSequence;
    locked=true;G.actionLocked=true;
    log("スパイダーマンの登場演出：3.8秒間、試合を停止します。");
    const finish=()=>{
      if(G?.matchId!==match || G.effectSequence!==sequence)return;
      locked=false;G.actionLocked=false;
      if(!G.winner)resolveFanfare(pi,G.field.find(entry=>entry.card.id===c.id)?.card || c);
      if(!hasPendingEffect())checkWinner();
      if(!G.winner)afterAction(pi);else render();
    };
    if(window.playSpidermanEntry)window.playSpidermanEntry(finish);else setTimeout(finish,3800);
    render();return true;
  }
  resolveFanfare(pi, c);
  if (!hasPendingEffect()) checkWinner();
  return true;
}
function pass() {
  if (
    !G ||
    G.winner ||
    locked ||
    G.initialLeadPending ||
    hasPendingEffect() ||
    !isLocalTurn() ||
    window.DAISHUGO_ONLINE_ADAPTER?.busy
  )
    return;
  const flowed = doPass(activeHumanSeat());
  if (flowed) {
    render();
    if (isCpuTurn()) cpuLoop();
  } else afterAction(activeHumanSeat());
}
function doPass(pi) {
  if(G.pendingMagnetoEntry||G.pendingInfinityEntry||G.pendingPantherEntry||G.pendingBocchiEntry||G.pendingFrierenEntry||G.pendingMarvelEntry)return false;
  let p = G.players[pi];
  if(p.human && G.field.length && G.players.some(x=>x.doomAI) && doomPower(G.field.at(-1).card)>=6){const stats=doomStats(p);stats.highPass=(stats.highPass||0)+1;}
  p.passed = true;
  G.passes++;
  log(p.name + "はパス。");
  let lastPlayer = G.field.length ? G.field[G.field.length - 1].player : -1;
  let allOpponentsPassed =
    lastPlayer >= 0 &&
    G.players.every((pl, i) => i === lastPlayer || pl.passed);
  if (G.passes >= G.players.length || allOpponentsPassed) {
    flow(lastPlayer >= 0 ? lastPlayer : pi);
    return true;
  }
  G.current = nextTurnSeat(pi);
  return false;
}
function flow(flowPlayer) {
  if(G.pendingBocchiEntry||G.pendingFrierenEntry||G.pendingMarvelEntry)return;
  const fairy=G.field.some(e=>e.player===flowPlayer && e.card.name==='ティンカーベル');
  const top=G.field.at(-1);
  const homura=top && top.player===flowPlayer && top.card.name==='暁美ほむら' && !top.card.homuraFlowDecided && !top.card.avaReturn ? top : null;
  if(homura){beginExcelChoice({owner:homura.player,source:'暁美ほむら',stage:'homuraReturn',ids:[homura.card.id],min:0,max:1,flowPlayer});return;}

  if(G.field.length===1&&top?.card.name==='後藤ひとり'&&!top.card.bocchiFlowResolved){
    const p=G.players[top.player],count=Math.min(3,p.hand.length);
    top.card.bocchiFlowResolved=true;
    if(count){queueBocchiEntry(top,flowPlayer);return;}
  }
  if(top?.card.name==="雪ミク"&&top.player===flowPlayer)addTitleProgress(flowPlayer,"snow_miku_flow");
  collectEffectResults();
  G.effectResultContext=null;
  // A follower that clears the field belongs to the ending round.
  if(G.titleEffectPending&&G.field.length)recordFollowerEffect(G.titleEffectPending.owner,G.titleEffectPending.name);
  G.titleEffectPending=null;
  G.titleComboBySeat={};
  // Expire round-limited spell modifiers in every zone, including returned cards.
  const roundCards=[...G.field.map(x=>x.card),...G.players.flatMap(p=>[...p.hand,...p.deck,...p.grave])];
  for(const card of new Set(roundCards)){
    delete card.bigLightBoost;
    if(card.demonDrugBoost || card.demonDrugBonus){
      card.bp=Number(card.bp)-(Number(card.demonDrugBonus)||4000);
      delete card.demonDrugBoost;delete card.demonDrugBonus;
    }
  }
  G.qurioBonus=0; G.qurioUsed=false;
  if(G.scarletSwaps?.length){for(const swap of G.scarletSwaps)if(--swap.remaining===0)log('スカーレットウィッチ：数字'+swap.a+'と'+swap.b+'の強さ入れ替え効果が終了しました。');G.scarletSwaps=G.scarletSwaps.filter(x=>x.remaining>0);}
  delete G.spaceStoneRound;
  log("全員がパス。場が流れました。");
  if (
    G.titleMatchProgress &&
    G.field.length === 1 &&
    G.field[0].player >= 0 &&
    G.field[0].card &&
    G.field[0].card.name === "仮面ライダーダブル"
  )
    addTitleProgress(G.field[0].player, "extreme_double_flow");
  restoreTemporaryFieldState();
  const activateGabriel = G.gabrielPendingOwner !== null;
  const endGabriel = G.gabrielBuffOwner !== null;
  const activateNewWord = G.newWordPendingOwner !== null;
  const endNewWord = G.newWordBuffOwner !== null;
  const activateMakima = G.makimaPending;
  const endMakima = G.makimaActive;
  G.field.forEach((x) => {
    resetSunrakuEffect(x.card);
    const returnToHand=x.card.avaReturn||x.card.homuraReturn;
    delete x.card.avaReturn;delete x.card.avaBlessedByAva;delete x.card.homuraReturn;delete x.card.homuraFlowDecided;delete x.card.bocchiFlowResolved;
    G.players[x.player][returnToHand?'hand':'grave'].push(x.card);
  });
  G.field = [];
  resolveBannerFlow();
  if (activateGabriel) {
    G.gabrielBuffOwner = G.gabrielPendingOwner;
    G.gabrielPendingOwner = null;
    log(
      "ガブリエルの効果発動：場が流れたため、次に場が流れるまで自分の手札・場のフォロワーの数字が+1されます（最大7）。",
    );
  } else if (endGabriel) {
    log(
      "ガブリエルの効果終了：もう一度場が流れたため、数字+1の効果がなくなりました。",
    );
    G.gabrielBuffOwner = null;
  }
  if (activateNewWord) {
    G.newWordBuffOwner = G.newWordPendingOwner;
    G.newWordPendingOwner = null;
    log(
      "ニューワードの効果発動：場が流れたため、次に場が流れるまで自分の手札・場のフォロワーの数字が+2されます（最大7）。",
    );
  } else if (endNewWord) {
    log(
      "ニューワードの効果終了：もう一度場が流れたため、数字+2の効果がなくなりました。",
    );
    G.newWordBuffOwner = null;
  }
  if (activateMakima) {
    G.makimaActive = true;
    G.makimaPending = false;
    log(
      "マキマの効果発動：次に場が流れるまで、全プレイヤーの手札・場にある英種族フォロワーの数字を+2、魔種族フォロワーの数字を-2します。",
    );
  } else if (endMakima) {
    G.makimaActive = false;
    log("マキマの効果終了：数字変更効果がなくなりました。");
  }
  G.players.forEach((p) => {
    if(p.masterPendingCost){p.masterCost=true;delete p.masterPendingCost;}
    p.cost = p.masterCost ? 4 : 3;
    p.turnVisits = 0;
    p.passed = p.forcedPassRound===G.turn+1;
    p.activated = false;
    if (p.deck.length) p.hand.push(p.deck.pop());
    else log(p.name + "の山札は0枚です。");
  });
  // Each grant lasts for the next three completed field clears.
  for (const grant of G.gasEffects || []) {
    startEffectResults(grant.owner,'ガス人間');
    destroyGasTop(G.players[flowPlayer],grant.owner,true);
    collectEffectResults(true);
    G.effectResultContext = null;
    grant.remaining--;
  }
  if (G.gasEffects) G.gasEffects = G.gasEffects.filter(x => x.remaining > 0);
  G.passes = G.players.filter(p=>p.passed).length;
  G.forbiddenNumber = null;
  G.forbiddenNumbers = [];
  G.players[flowPlayer].turnVisits=1;
  G.current = flowPlayer;
  for(let i=0;i<G.players.length&&G.players[G.current].passed;i++)G.current=nextTurnSeat(G.current);
  G.lead = G.current;
  G.turn++;
  for(const p of G.players)if(Number.isInteger(p.strangeRound)&&p.strangeRound<G.turn)delete p.strangeRound;
  if(Number.isInteger(G.expoUntilRound)&&G.turn>G.expoUntilRound){delete G.expoUntilRound;log('20世紀博：数字変更効果が終了しました。');}
  if(G.players.every(p=>p.passed)){log("全員が強制パスのため、もう一度場を流します。");flow(flowPlayer);return;}
  // A flow already assigned the first seat of the new round. The result
  // overlay must resume that seat rather than end its first action.
  if (G.effectResultBuffer?.length) G.flowResumeSeat=G.current;
  if(fairy){const p=G.players[flowPlayer], ids=p.deck.filter(c=>c.kind==='follower'&&c.number!=='L').map(c=>c.id);if(ids.length){G.flowResumeSeat=G.current;beginExcelChoice({owner:flowPlayer,source:'ティンカーベル',stage:'search',ids,min:1,max:1});}}
  checkWinner();
  if(!hasPendingEffect() && G.addedQueue?.length){G.flowResumeSeat=G.current;resumeAddedQueue(G.current);}
  if (!G.winner) log(G.players[G.current].name + "から再開。コストは各プレイヤーの最大値に回復。");
}
function checkWinner() {
  if(G?.addedQueue?.length)return;
  if(G&&!locked&&!hasPendingEffect())resumeCaptainQueue();
  if(!G||G.winner||effectResolutionDepth>0||locked||hasPendingEffect()||G.initialLeadPending)return;
  finishFollowerEffect();
  G.players.forEach(p=>{if([...p.hand,...p.deck].some(c=>c.kind==="follower"))p.victoryBlockedByL=false;});
  if(startResultPresentation(G.current))return;
  if(resumeStrangeRepeat())return;
  if(Number.isInteger(G.exodiaVictoryOwner)){
    const owner=G.exodiaVictoryOwner;delete G.exodiaVictoryOwner;
    if(canWinWithExodia(G.players[owner])){
      G.winner={index:owner,reason:'exodia'};commitTitleProgress();
      log('勝利！'+G.players[owner].name+'は封印されしエクゾディアの効果で特殊勝利しました。');return;
    }
  }
  let winners = G.players
    .map((p, i) => ({ p, i }))
    .filter(
      (x) =>
        !x.p.victoryBlockedByL && ![...x.p.hand,...x.p.deck].some((c) => c.kind === "follower"),
    );
  if (winners.length) {
    winners.sort(
      (a, b) => turnDistance(a.i,G.current)-turnDistance(b.i,G.current),
    );
    G.winner = { index: winners[0].i };
    commitTitleProgress();
    log(
      "勝利！" +
        winners[0].p.name +
        "は手札・山札のフォロワーが0枚になりました（スペルは残っていても勝利）。",
    );
  }
}
function afterAction(pi) {
  if(!hasPendingEffect() && resumeAddedQueue(pi)){render();return;}
  if(!onlineMode && G?.pendingNeku && G.nekuConfirmed.every(Boolean)){
    resolveNekuChoices();
    return;
  }
  if(G&&!locked&&!hasPendingEffect())resumeCaptainQueue();
  if(G&&!locked&&!hasPendingEffect()&&G.field.length){
    const top=G.field.at(-1);
    if(G.players.every((p,i)=>i===top.player||p.forcedPassRound===G.turn)){flow(top.player);G.flowResumeSeat=G.current;}
  }
  finishFollowerEffect();
  if (!locked && !hasPendingEffect()) {startResultPresentation(pi);checkWinner();}
  if (locked || hasPendingEffect() || G.winner) {
    render();
    return;
  }
  if(Number.isInteger(G.flowResumeSeat)){G.current=G.flowResumeSeat;delete G.flowResumeSeat;render();if(isCpuTurn())cpuLoop();return;}
  G.current = nextTurnSeat(pi);
  let skipped = 0;
  while (G.players[G.current].passed && skipped < G.players.length) {
    G.current = nextTurnSeat(G.current);
    skipped++;
  }
  G.players[G.current].turnVisits=(G.players[G.current].turnVisits||0)+1;
  render();
  if (isCpuTurn()) cpuLoop();
}
function creationOrAvaValue(card, player) {
  if (card.name === "アヴァ")
    return player.hand.some(c => c.id !== card.id && isAvaTarget(c, player)) ? 9 : 0;
  if (card.name === "アルセウス")
    return Math.min(10, player.deck.filter(c => c.kind === "follower").length * 1.5);
  return 0;
}
function isAvaTarget(card, player) {
  return card.kind === "follower" && fieldNumber(card) <= 5 && effectiveCost(card, player) <= 2;
}
function komatsungoEffectValue(card, p, pi) {
  // 実装済みカード効果の価値を、勝利条件・相手の残り枚数・効果の実行可能性から評価する。
  const opponents = G.players
    .map((op, i) => ({ op, i }))
    .filter((x) => x.i !== pi);
  const minOppRemaining = Math.min(
    ...opponents.map((x) => x.op.deck.length + x.op.hand.length),
  );
  const ownRemaining = p.deck.length + p.hand.length;
  const deck = p.deck.length,
    hand = p.hand.length;
  const canDraw = Math.min(
    deck,
    {
      アヤシシ: 1,
      ソニック: 1,
      バン: 3,
      ダセット: 1,
      碇ゲンドウ: 2,
      戸愚呂弟: 3,
      涼宮ハルヒ: 3,
      マキマ: 2,
      スパイダーマン: 1,
    }[card.name] || 0,
  );
  let v = creationOrAvaValue(card, p)+ob5EffectValue(card,p,pi);
  // ドローは山札を減らして勝利条件へ進む。山札切れ後は価値がない。
  v += canDraw * (deck <= 3 ? 5.0 : deck <= 8 ? 3.4 : 2.1);
  if (card.name === "ジェネシスドラゴン" && deck === 0) v += 7;
  if (card.name === "ロクサス" && p.grave.some((c) => c.name === "ソラ"))
    v += 5;
  if (card.name === "ネート") {
    const freq = {};
    opponents.forEach(({ op }) =>
      op.hand
        .filter((c) => c.kind === "follower")
        .forEach((c) => {
          freq[String(c.number)] = (freq[String(c.number)] || 0) + 1;
        }),
    );
    v += Math.max(0, ...Object.values(freq)) * 1.6;
    if (minOppRemaining <= ownRemaining + 3) v += 2.5;
  }
  if (card.name === "スパイダーマン") {
    const n7 = opponents.reduce(
      (s, { op }) =>
        s +
        op.hand.filter((c) => c.kind === "follower" && String(c.number) === "7")
          .length,
      0,
    );
    v += n7 * 1.7 + (minOppRemaining <= ownRemaining + 3 ? 2 : 0);
  }
  if (card.name === "ハルク")
    v += opponents.reduce((s, { op }) => s + (op.hand.length ? 2.0 : 0), 0);
  if (card.name === "アルル") {
    const pairs = p.hand
      .filter((c) => c.kind === "follower")
      .reduce(
        (a, c) => ((a[String(c.number)] = (a[String(c.number)] || 0) + 1), a),
        {},
      );
    if (Object.values(pairs).some((n) => n >= 2)) v += 3.5;
  }
  if (card.name === "ネク")
    v += opponents.reduce((s, { op }) => s + (op.hand.length ? 2.4 : 0), 0);
  if (
    card.name === "ゴジラ" &&
    p.hand.some(
      (c) =>
        c.kind === "follower" && fieldNumber(c) >= 5,
    )
  )
    v += 2.5;
  if (card.name === "鹿目まどか" && deck > 0) v += 2.0;
  if (card.name === "ぐら" && deck > 0) v += 2.0;
  if (card.name === "マキマ") v += 2.5;
  if (card.name === "ニューワード") v += 2.0;
  if (card.name === "ガブリエル") v += 1.7;
  // 終盤は手札を減らす価値が高い。ただし、勝利判定に残るフォロワーをむやみに残さない。
  if (deck === 0 && card.kind === "follower") v += 5.0;
  if (hand <= 3 && card.kind === "follower") v += 2.0;
  return v;
}
function komatsungoSearchScore(card, p, pi) {
  // V0.4：現局面・次の一手・相手の圧力・再始動力を比較する浅い先読み。
  // ゲーム状態を一時的に差し替え、探索終了時に必ず復元する。
  const ownRemaining = p.deck.length + p.hand.length;
  const opponents = G.players
    .map((op, i) => ({ op, i }))
    .filter((x) => x.i !== pi);
  const minOppRemaining = Math.min(
    ...opponents.map((x) => x.op.deck.length + x.op.hand.length),
  );
  const cost = effectiveCost(card, p),
    baseEffect = komatsungoEffectValue(card, p, pi);
  const playableBefore = p.hand.filter((c) => canPlay(c, p)).length;
  const top = G.field.length ? G.field[G.field.length - 1] : null;
  let immediate = 100 + baseEffect * 2.2 - cost * 1.25;
  // 場を取れること、次の相手がパスしそうな状況、勝利までの残り枚数を評価。
  if (!top) immediate += 3;
  else {
    const tn = fieldNumber(top.card),
      cn = fieldNumber(card);
    if (cn > tn) immediate += 2.5;
    if (cn === tn && effectiveBP(card) > effectiveBP(top.card)) immediate += 1.5;
    if (card.name === "雪ミク" && effectiveBP(card) >= effectiveBP(top.card))
      immediate += 1.8;
  }
  immediate += Math.max(0, 8 - ownRemaining) * 0.65;
  immediate += Math.max(0, 5 - p.deck.length) * 0.55;
  immediate += Math.max(0, 7 - minOppRemaining) * 0.3;
  if (card.kind === "follower" && card.number !== "L") {
    const same = p.grave.filter(
      (c) => c.kind === "follower" && String(c.number) === String(card.number),
    ).length;
    if (same === 0) immediate += 0.25;
  }
  // 仮想着手：実際の場の比較・コスト・手札枚数を反映し、次の候補の質を探索。
  const oldHand = p.hand,
    oldField = G.field,
    oldCost = p.cost;
  const ix = oldHand.findIndex((c) => c.id === card.id);
  if (ix >= 0) {
    const nextHand = oldHand.slice();
    nextHand.splice(ix, 1);
    p.hand = nextHand;
    p.cost = Math.max(0, oldCost - cost);
    G.field = oldField.concat([{ card, player: pi }]);
    let nextBest = 0,
      nextCount = 0;
    for (const c of p.hand) {
      if (canPlay(c, p)) {
        nextCount++;
        const v =
          komatsungoEffectValue(c, p, pi) * 1.6 -
          effectiveCost(c, p) * 0.9 +
          (G.field.length &&
          fieldNumber(c) > fieldNumber(G.field[G.field.length - 1].card)
            ? 1.4
            : 0);
        if (v > nextBest) nextBest = v;
      }
    }
    immediate += Math.min(8, nextBest) * 0.7 + Math.min(3, nextCount) * 0.35;

    // V0.4：相手の合法手・場の維持・次ラウンドの再始動力を評価。
    const fieldTop = G.field.length ? G.field[G.field.length - 1] : null;
    const nextPlayers = G.players.map((_,i)=>(pi+i+1)%G.players.length).slice(0,-1);
    let rivalPressure = 0;
    for (const oi of nextPlayers) {
      const op = G.players[oi];
      if (!op || op.passed) continue;
      const legal = op.hand.filter((x) => canPlay(x, op));
      rivalPressure += Math.min(3, legal.length) * 0.55;
      if (
        legal.some(
          (x) => fieldTop && fieldNumber(x) > fieldNumber(fieldTop.card),
        )
      )
        rivalPressure += 0.8;
    }
    immediate += Math.min(3, nextCount) * 0.3 - rivalPressure * 0.45;
    const remainingCost = Math.max(0, p.cost - cost);
    if (remainingCost >= 1 && nextCount > 0) immediate += 0.35;
    if (minOppRemaining <= ownRemaining + 2) immediate += baseEffect * 0.18;
    // 勝利条件に直結する最後のフォロワーを残す判断も含める。
    if (p.deck.length === 0 && !p.hand.some((c) => c.kind === "follower"))
      immediate += 10000;
  }
  p.hand = oldHand;
  p.cost = oldCost;
  G.field = oldField;
  // 同点時の乱数は極小にし、判断を安定させる。
  return immediate + Math.random() * 0.0001;
}
function cpuCardScore(card, p, pi, level) {
  const cost = effectiveCost(card, p),
    n = fieldNumber(card),
    top = G.field.length ? G.field[G.field.length - 1].card : null;
  const playableCount = p.hand.filter((c) => canPlay(c, p)).length;
  const deckRatio = p.deck.length,
    handCount = p.hand.length;
  const drawValue =
    {
      アヤシシ: 1,
      ソニック: 1,
      バン: 3,
      ダセット: 1,
      碇ゲンドウ: 2,
      戸愚呂弟: 3,
      涼宮ハルヒ: 3,
      マキマ: 2,
      スパイダーマン: 1,
    }[card.name] || 0;
  const knownDraw = drawValue > 0 ? drawValue * 2.2 : 0;
  if (level === "weak") return 10 - cost * 0.2 + Math.random() * 0.3;
  let score = 20 - cost * 1.6 + knownDraw + creationOrAvaValue(card, p);
  score += p.deck.length <= 5 ? drawValue * 1.8 : 0;
  score += handCount <= 3 ? 2 : 0;
  if (card.name === "ジェネシスドラゴン" && p.deck.length === 0) score += 8;
  if (card.name === "ロクサス" && p.grave.some((c) => c.name === "ソラ"))
    score += 5;
  if (level === "normal") return score + Math.random() * 0.15;
  const opponents = G.players
    .map((op, i) => ({ op, i }))
    .filter((x) => x.i !== pi);
  const threat = Math.max(
    ...opponents.map(
      (x) => Math.max(0, 10 - x.op.deck.length) * 1.5 + x.op.hand.length * 0.2,
    ),
  );
  score += threat * 0.18;
  if (card.name === "ネート")
    score += Math.max(...opponents.map((x) => x.op.hand.length)) * 0.4;
  if (level === "strong") return score + Math.random() * 0.05;
  const ownRemaining = p.deck.length + p.hand.length;
  const oppThreats = opponents.map(({ op }) => ({
    remaining: op.deck.length + op.hand.length,
    lowDeck: op.deck.length,
    graveCounts: op.grave.reduce(
      (a, c) => ((a[String(c.number)] = (a[String(c.number)] || 0) + 1), a),
      {},
    ),
    handNumbers: op.hand
      .filter((c) => c.kind === "follower")
      .map((c) => String(c.number)),
  }));
  const nearest = Math.min(...oppThreats.map((x) => x.remaining));
  score += nearest < ownRemaining ? -3 : 2;
  score += p.deck.length === 0 ? drawValue * 4 : 0;
  score += p.deck.length <= 2 ? drawValue * 3 : 0;
  score += Math.min(6, playableCount) * 0.35;
  if (top && G.revolution && n < Number(top.number)) score += 1;
  if (card.name === "ネート") {
    score += Math.max(...oppThreats.map((x) => x.handNumbers.length)) * 0.5;
    const freq = {};
    oppThreats.forEach((x) =>
      x.handNumbers.forEach((n) => (freq[n] = (freq[n] || 0) + 1)),
    );
    score += Math.max(0, ...Object.values(freq)) * 1.4;
  }
  if (card.kind === "follower" && card.number !== "L") {
    const sameInGrave = p.grave.filter(
      (c) => c.kind === "follower" && String(c.number) === String(card.number),
    ).length;
    score += sameInGrave === 0 ? 0.7 : 0;
  }
  if (level === "komatsungo") return komatsungoSearchScore(card, p, pi);
  return score + Math.random() * 0.01;
}
function cpuLoop() {
  if (onlineMode) {
    window.DAISHUGO_ONLINE_ADAPTER?.scheduleCpu();
    return;
  }
  if (locked || !G || G.winner || isLocalTurn() || hasPendingEffect()) return;
  let guard = 0;
  while (!locked && !isLocalTurn() && !G.winner && !hasPendingEffect() && guard++ < 10) {
    let pi = G.current,
      p = G.players[pi];
    if (p.passed) {
      G.current = nextTurnSeat(pi);
      continue;
    }
    const move=p.doomAI?doomMove(pi):null;
    let opts = p.doomAI?(move?[move]:[]):p.hand.map((c,i)=>{
      if(canPlay(c,p))return {c,i};
      const spell=p.hand.find(s=>s.name==='20世紀博'&&c.kind==='follower'&&effectiveCost(c,p)+s.cost<=availableCost(p,s)&&canPlay(c,p,s));
      return spell?{c,i,spell}:null;
    }).filter(Boolean);
    if (opts.length) {
      if (cpuDifficulty === "weak") {
        opts.sort((a, b) => effectiveCost(a.c, p) - effectiveCost(b.c, p));
      } else {
        opts.sort(
          (a, b) =>
            cpuCardScore(b.c, p, pi, cpuDifficulty) -
            cpuCardScore(a.c, p, pi, cpuDifficulty),
        );
      }
      const pick = opts[0];
      if(p.doomAI)playDoomMove(pi,pick);else doPlay(pi, pick.i,pick.spell?.id||chooseCpuOb5Spell(p.hand[pick.i],p)?.id);
      if(G.pendingNeku || G.addedQueue?.length || G.strangeRepeatQueue?.length){afterAction(pi);return;}
      if (G.winner || locked || hasPendingEffect()) break;
      if(Number.isInteger(G.flowResumeSeat)){G.current=G.flowResumeSeat;delete G.flowResumeSeat;}else G.current = nextTurnSeat(pi);
      render();
      continue;
    } else {
      let flowed = doPass(pi);
      render();
      if (flowed) continue;
    }
  }
  if (isLocalTurn() || G.winner) render();
  else if (guard >= 10) {
    if(G.players.some(p=>p.doomAI)){const match=G;setTimeout(()=>{if(G===match)cpuLoop();},0);}
    else log("CPU処理の安全上限に到達しました。進行を停止しました。");
    render();
  }
}
document.getElementById("cpuDifficulty").addEventListener("change", (e) => {
  cpuDifficulty = e.target.value;
  localStorage.setItem("daishugo.cpuDifficulty", cpuDifficulty);
  const names = {
    weak: "弱い",
    normal: "普通",
    strong: "強い",
    strongest: "最強",
    doom05: "V0.5（9デッキ戦略AI）",
    komatsungo: "V0.4（先読みAI）",
  };
  if (G) log(cpuDifficulty==="doom05" || G.players.some(p=>p.doomAI) ? "次の対戦からCOMの強さ「"+names[cpuDifficulty]+"」を使用します。" : "COMの強さを「" + names[cpuDifficulty] + "」に変更しました。");
  render();
});
function startSoloMatch(){
  stopGameBgms();
  gameStarted=true;
  newGame();
  const menu=document.getElementById("mainMenu");
  menu.hidden=true;
  menu.style.display="none";
  playGameBgm(1);
}
document.getElementById("newGame").onclick = () => {
  if (onlineMode) {
    alert("再戦はルームを退出して、新しいルームで開始してください。");
    return;
  }
  startSoloMatch();
};

document.getElementById("playBtn").onclick = playCard;
document.getElementById("passBtn").onclick = pass;
document.getElementById("neitoNumbers").addEventListener("click", (e) => {
  const b = e.target.closest("[data-neito-number]");
  if (!b || !G || !G.pendingNeito) return;
  G.neitoChoice = String(b.dataset.neitoNumber);
  render();
});
document.getElementById("neitoDoneBtn").onclick = () => {
  if (window.DAISHUGO_ONLINE_ADAPTER?.busy) return;
  if (
    !G ||
    (!G.pendingNeito && !G.pendingSpiderMan) ||
    !isLocalTurn() ||
    G.winner ||
    !["1", "2", "3", "4", "5", "6", "7"].includes(String(G.neitoChoice))
  )
    return;
  const isSpider = G.pendingSpiderMan;
  const n = String(isSpider ? "7" : G.neitoChoice);
  applyNeitoNumber(
    n,
    activeHumanSeat(),
    isSpider ? "スパイダーマン" : "ネート",
  );
  log(
    (isSpider ? "スパイダーマンの数字7指定" : "ネートの数字指定") +
      "を確定しました。効果処理完了。次のプレイヤーへ進みます。",
  );
  afterAction(activeHumanSeat());
};
document.getElementById("effectDoneBtn").onclick = () => {
  if (
    onlineMode &&
    (window.DAISHUGO_ONLINE_ADAPTER?.busy ||
      (!isLocalTurn() && !G?.pendingNeku))
  )
    return;
  if (
    !G ||
    (!G.pendingGodzilla &&
      !G.pendingHulk &&
      !G.pendingAruru &&
      !G.pendingNeku) ||
    (!isLocalTurn() && !G.pendingNeku && !G.pendingAruru) ||
    G.winner
  )
    return;
  if (G.pendingAruru) {
    if (G.aruruSelections.length !== 2) return;
    const chosen = G.aruruSelections.map((id) =>
      G.players[activeHumanSeat()].hand.find((card) => card.id === id),
    );
    if (
      chosen.some((card) => !card) ||
      chosen[0].kind !== "follower" ||
      chosen[1].kind !== "follower" ||
      currentNumberLabel(chosen[0]) !== currentNumberLabel(chosen[1])
    )
      return;
    chosen.forEach((card) =>
      destroyHandCard(G.players[activeHumanSeat()], card, "アルル", "5"),
    );
    G.pendingAruru = false;
    G.aruruSelections = [];
    G.aruruResolved = false;
    selected = null;
    selectedSpell = null;
    log("アルルの効果処理完了。");
    afterAction(activeHumanSeat());
    return;
  }
  if (G.pendingNeku) {
    if (onlineMode) {
      window.DAISHUGO_ONLINE_ADAPTER.confirmChoice("neku", [
        G.nekuSelections[activeHumanSeat()],
      ]);
      return;
    }
    if (
      !G.nekuSelections[activeHumanSeat()] &&
      G.players[activeHumanSeat()].hand.length
    )
      return;
    G.nekuConfirmed[activeHumanSeat()] = true;
    resolveNekuChoices();
    return;
  }
  if (G.pendingHulk) {
    if (!G.hulkResolved) return;
    G.pendingHulk = false;
    G.hulkResolved = false;
    log("ハルクの効果処理完了。次のプレイヤーへ進みます。");
  } else {
    if (!G.godzillaResolved) return;
    G.pendingGodzilla = false;
    G.godzillaResolved = false;
    log("ゴジラの効果処理完了。次のプレイヤーへ進みます。");
  }
  afterAction(activeHumanSeat());
};
document.getElementById("godzillaSkipBtn").onclick = () => {
  if (
    !G ||
    !G.pendingGodzilla ||
    !canOperateEffect(activeHumanSeat()) ||
    G.godzillaResolved ||
    !isLocalTurn() ||
    G.winner
  )
    return;
  G.pendingGodzilla = false;
  G.godzillaResolved = false;
  selected = null;
  selectedSpell = null;
  log("ゴジラのファンファーレ：手札を破壊しないことを選択しました。");
  afterAction(activeHumanSeat());
}; // ルールボタンはメイン画面から削除しました。

function openGraveyard(playerIndex) {
  if (!G || !G.players[playerIndex]) return;
  const p = G.players[playerIndex];
  document.getElementById("graveTitle").textContent = p.name + "の墓地";
  document.getElementById("graveSummary").textContent =
    "墓地 " + p.grave.length + "枚｜数字ごとに分類（各カードを色分け表示）";
  const list = document.getElementById("graveList");
  if (!p.grave.length) {
    list.innerHTML =
      '<div class="grave-empty">墓地にカードはありません。</div>';
  } else {
    const order = (n) => (n === "S" ? 9 : n === "L" ? 8 : Number(n) || 10);
    const cards = p.grave
      .map((c, idx) => ({ ...c, _graveIndex: idx }))
      .sort(
        (a, b) =>
          order(a.number) - order(b.number) || b._graveIndex - a._graveIndex,
      );
    const groups = [];
    cards.forEach((c) => {
      const key =
        c.kind === "spell"
          ? "スペル"
          : c.number === "L"
            ? "L"
            : `数字${c.number}`;
      let g = groups.find((x) => x.key === key);
      if (!g) {
        g = { key, number: c.kind === "spell" ? "S" : c.number, cards: [] };
        groups.push(g);
      }
      g.cards.push(c);
    });
    list.innerHTML = groups
      .map(
        (g) =>
          `<section class="grave-group"><h3 class="grave-group-title"><span>${escapeHtml(g.key)}</span><span>${g.cards.length}枚</span></h3><div class="grave-group-cards">${g.cards.map((c) => cardHtml(c, false, true)).join("")}</div></section>`,
      )
      .join("");
  }
  const modal = document.getElementById("graveModal");
  modal.hidden = false;
  modal.style.display = "flex";
  modal.style.visibility = "visible";
  modal.style.pointerEvents = "auto";
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}
function closeGraveyard() {
  const modal = document.getElementById("graveModal");
  if (!modal) return;
  modal.classList.remove("open");
  modal.style.display = "none";
  modal.setAttribute("aria-hidden", "true");
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeGraveyard();
    closeCardZoom();
  }
});
const ONLINE_IMPLEMENTED_NAMES = new Set(
  window.DAISHUGO_ONLINE_CARD_NAMES || [],
);
const DAISHUGO_DECK_KEY = "daishugo.customDeck.v1";
const DAISHUGO_DECKS_KEY = "daishugo.customDecks.v1";
const DAISHUGO_ACTIVE_DECK_KEY = "daishugo.activeDeckSlot.v1";
let activeDeckSlot = 1;
const DAISHUGO_PLAYER_NAME_KEY = "daishugo.playerName.v1";
function loadPlayerName() {
  try {
    return (
      (localStorage.getItem(DAISHUGO_PLAYER_NAME_KEY) || "")
        .trim()
        .slice(0, 20) || "あなた"
    );
  } catch (e) {
    return "あなた";
  }
}
function savePlayerName() {
  const input = document.getElementById("playerNameInput");
  const name = (input.value || "").trim().slice(0, 20);
  if (!name) {
    document.getElementById("playerSaveStatus").textContent =
      "名前を入力してください";
    return false;
  }
  try {
    localStorage.setItem(DAISHUGO_PLAYER_NAME_KEY, name);
    input.value = name;
    document.getElementById("playerSaveStatus").textContent =
      "「" + name + "」を保存しました";
    if (G && G.players && G.players[activeHumanSeat()]) {
      G.players[activeHumanSeat()].name = name;
      render();
    }
    return true;
  } catch (e) {
    document.getElementById("playerSaveStatus").textContent =
      "保存できませんでした";
    return false;
  }
}
const DAISHUGO_TITLE_STATS_KEY = "daishugo.titleStats.v1";
const DAISHUGO_SELECTED_TITLE_KEY = "daishugo.selectedTitle.v1";
const ADDITIONAL_TITLES = [
{"id": "sailor_draw", "name": "月にかわっておしおき！", "description": "セーラームーンの付与効果でカードを引く（累計枚数）", "goal": 100},
{"id": "endo_guard", "name": "ゴッドハンド", "description": "円堂守の効果で破壊を無効にする", "goal": 30},
{"id": "arceus_transform", "name": "創造神", "description": "アルセウスの効果で山札のカードを変化させる（累計枚数）", "goal": 500},
{"id": "gas_self_destroy", "name": "恐怖のガス人間", "description": "ガス人間の付与効果で自分の山札を破壊する（累計枚数）", "goal": 50},
{"id": "jibanyan_destroy", "name": "ひゃくれつ肉球", "description": "ジバニャンが破壊された時の効果で霊種族フォロワーを破壊する", "goal": 30},
{"id": "mario_draw", "name": "マンマミーア！", "description": "マリオの効果で相手フォロワーのBPを0にして2枚引く", "goal": 30},
{"id": "malzeno_seven", "name": "爵銀龍", "description": "メルゼナを数字7の状態で場に出す", "goal": 50},
{"id": "tanjiro_three", "name": "ヒノカミ神楽", "description": "竈門炭治郎の1回の効果で手札1枚・山札2枚の計3枚を破壊する", "goal": 30},
{"id": "allmight_flow", "name": "私が来た！", "description": "オールマイトのファンファーレで場を流す", "goal": 50},
{"id": "tinkerbell_search", "name": "夢と魔法の妖精", "description": "ティンカーベルの効果で山札からカードを手札に加える", "goal": 30},
{"id": "sora_seven", "name": "つながる心が俺の力だ！", "description": "ソラを数字7以上の状態で場に出す", "goal": 30},
{"id": "toguro_three", "name": "100%中の100%", "description": "戸愚呂弟をコスト0で場に出し、効果で3枚引く", "goal": 30},
  {
    "id": "conan_hit",
    "name": "迷宮なしの名探偵",
    "description": "江戸川コナンの効果で宣言したフォロワー名が非公開のカードと一致した回数",
    "goal": 1
  },
  {
    "id": "zoma_win",
    "name": "世界征服",
    "description": "大魔王ゾーマを手札から場に出した試合で勝利した回数",
    "goal": 30
  },
  {
    "id": "aruru_destroy",
    "name": "ばよえ～ん",
    "description": "アルルの効果でフォロワーを破壊した回数",
    "goal": 30
  },
  {
    "id": "tomodachi_revolt",
    "name": "せかいだいとうりょう",
    "description": "ともだちの効果で革命にした回数",
    "goal": 15
  },
  {
    "id": "daset_play",
    "name": "無響のコンダクト",
    "description": "ダセットを手札から場に出した回数",
    "goal": 50
  },
  {
    "id": "rathalos_play",
    "name": "火竜",
    "description": "リオレウスを手札から場に出した回数",
    "goal": 50
  },
  {
    "id": "rufus_play",
    "name": "2人きりだな",
    "description": "ルーファウスを手札から場に出した回数",
    "goal": 50
  },
  {
    "id": "ai04_win",
    "name": "AI初期型攻略",
    "description": "COM対戦で強さ「V0.4（先読みAI）」に勝利した回数",
    "goal": 5
  },
  {
    "id": "guri_destroy",
    "name": "兄弟愛",
    "description": "ぐりの効果でぐらを破壊した回数",
    "goal": 50
  },
  {
    "id": "gura_destroy",
    "name": "仲良し兄弟",
    "description": "ぐらの効果でぐりを破壊した回数",
    "goal": 15
  }
];
const DAISHUGO_NEW_TITLE_IDS = [...ADDITIONAL_TITLES.map(t=>t.id),"godzilla_destroy","snow_miku_flow","hoshino_ai_draw","exodia_win","online_exodia_win","online_win","doom_changed","deathnote_three","sano_conflict_win","buttercup_zero", "nergigante_three", "newword_seven", "makima_play", "hisoka_seven", "ban_draw", "wesker_recover", "ultimate_combo"];
const DAISHUGO_TITLES = [
...ADDITIONAL_TITLES,
{"id": "godzilla_destroy", "name": "怪獣王", "description": "ゴジラの効果でフォロワーを破壊した回数", "goal": 30},
{"id": "snow_miku_flow", "name": "雪の歌姫", "description": "自分が出した雪ミクで場を流した回数", "goal": 30},
{"id": "hoshino_ai_draw", "name": "嘘はとびきりの愛なんだよ？", "description": "自分が出した星野アイの効果で実際に引いたカードの累計枚数", "goal": 100},
{"id": "exodia_win", "name": "見習いエクゾディア", "description": "封印されしエクゾディアの効果で特殊勝利した回数", "goal": 10},
{"id": "online_exodia_win", "name": "エクゾディアの使い手", "description": "オンラインマッチで封印されしエクゾディアの効果で特殊勝利した回数", "goal": 1},
{"id": "online_win", "name": "強者", "description": "オンラインマッチで勝利した回数", "goal": 10},
{"id": "doom_changed", "name": "ドゥームズデイ", "description": "自分のドクタードゥームの効果で数字が4に変わったフォロワーの累計枚数", "goal": 150},
{"id": "deathnote_three", "name": "新世界の神", "description": "夜神月の効果で同時に3枚以上のフォロワーを破壊した回数", "goal": 15},
{"id": "sano_conflict_win", "name": "無敵のマイキー", "description": "自分の佐野万次郎で抗争状態にし、抗争状態のまま勝利した回数", "goal": 30},
{"id": "buttercup_zero", "name": "最強の女の子", "description": "バターカップをコスト0で場に出した回数", "goal": 30},
{"id": "nergigante_three", "name": "滅尽龍", "description": "ネルギガンテの効果で3枚以上のフォロワーを同時に手札に戻した回数", "goal": 30},
{"id": "newword_seven", "name": "新たなる言葉", "description": "ニューワードの効果で数字7に強化されたフォロワーを場に出した回数", "goal": 30},
{"id": "makima_play", "name": "支配の悪魔", "description": "マキマを場に出した回数", "goal": 100},
{"id": "hisoka_seven", "name": "そろそろ狩るか…♠", "description": "ヒソカを数字7のフォロワーの上に出した回数", "goal": 50},
{"id": "ban_draw", "name": "強欲の罪", "description": "バンの効果で山札からカードを引いた回数（1回の効果につき1回）", "goal": 50},
{"id": "wesker_recover", "name": "完全なる存在", "description": "ウェスカーの効果で墓地から魔種族フォロワーを回収した回数", "goal": 50},
{"id": "ultimate_combo", "name": "究極のコンボ", "description": "場が流れるまでに自分の異なるフォロワー5種類の効果を発動した回数（1つの場につき1回）", "goal": 2},
  {
    id: "roxas_zero",
    name: "めぐりあう鍵",
    description: "「ロクサス」の効果でコストを0にした回数",
    goal: 100,
  },
  {
    id: "neito_play",
    name: "世界の織り手",
    description: "「ネート」を手札から場に出した回数",
    goal: 100,
  },
  {
    id: "com_normal_win",
    name: "かけだしプレイヤー",
    description: "COM（普通）に勝利した回数",
    goal: 1,
  },
  {
    id: "horus_gendo",
    name: "くそコンボ",
    description: "「ホルス」の効果で「碇ゲンドウ」を手札に加えた回数",
    goal: 100,
  },
  {
    id: "surt_4plus",
    name: "End of days",
    description: "「スルト」を数字4以上で場に出した回数",
    goal: 20,
  },
  {
    id: "sunraku_empty",
    name: "クソゲーハンター",
    description: "「サンラク」の効果使用後、手札が0枚になった回数",
    goal: 3,
  },
  {
    id: "spiderman_english",
    name: "親愛なる隣人",
    description:
      "「スパイダーマン」の効果で引いたカードが英種族フォロワーだった回数",
    goal: 20,
  },
  {
    id: "kumagawa_l",
    name: "僕は悪くない",
    description: "「球磨川禊」をLフォロワーの上に出した回数",
    goal: 50,
  },
  {
    id: "madoka_play",
    name: "もう絶望する必要なんてない！",
    description: "「鹿目まどか」を場に出した回数",
    goal: 100,
  },
  {
    id: "kuchipatchi_field",
    name: "好物は小松菜とオムライス",
    description: "場にフォロワーがある状態で「くちぱっち」を場に出した回数",
    goal: 50,
  },
  {
    id: "tokimeki_effect",
    name: "歴史は愛　愛は世界♪",
    description: "「トキメキ」のファンファーレ効果が発動した回数",
    goal: 50,
  },
  {
    id: "chizuko_takina_combo",
    name: "魚ー！チンアナゴ＝！",
    description:
      "「錦木千束」で山札から手札に加えたフォロワー3枚を「井ノ上たきな」の効果で破壊した回数",
    goal: 15,
  },
  {
    id: "curry_field",
    name: "辛さ100倍",
    description: "場にフォロワーがある状態で「カレーパンマン」を場に出した回数",
    goal: 50,
  },
  {
    id: "haruhi_target",
    name: "God knows",
    description: "「涼宮ハルヒ」の効果で自分が効果の対象になった回数",
    goal: 30,
  },
  {
    id: "extreme_double_flow",
    name: "エクストリーム",
    description: "自分の「仮面ライダーダブル」1枚だけで場を流した回数",
    goal: 20,
  },
  {
    id: "wandering_fighter_ryu",
    name: "放浪の格闘家",
    description: "自分の場にフォロワーがある状態で「リュウ」を場に出した回数",
    goal: 50,
  },
  {
    id: "bell_angel_effect",
    name: "リンゴンリンゴン♪",
    description: "自分の「ベルエンジェル」の効果が発動した回数",
    goal: 30,
  },
  {
    id: "barrier_rush_ayashishi",
    name: "「バリアーラッシュ",
    description: "「アヤシシ」を場に出した回数",
    goal: 50,
  },
].map(title => ({ ...title, rewardPoints: 10 }));
function loadTitleStats() {
  try {
    const x = JSON.parse(
      localStorage.getItem(DAISHUGO_TITLE_STATS_KEY) || "{}",
    );
    return {
      ...Object.fromEntries(DAISHUGO_NEW_TITLE_IDS.map(k=>[k,Math.max(0,Number(x[k])||0)])),
      roxas_zero: Math.max(0, Number(x.roxas_zero) || 0),
      neito_play: Math.max(0, Number(x.neito_play) || 0),
      com_normal_win: Math.max(0, Number(x.com_normal_win) || 0),
      horus_gendo: Math.max(0, Number(x.horus_gendo) || 0),
      surt_4plus: Math.max(0, Number(x.surt_4plus) || 0),
      sunraku_empty: Math.max(0, Number(x.sunraku_empty) || 0),
      spiderman_english: Math.max(0, Number(x.spiderman_english) || 0),
      kumagawa_l: Math.max(0, Number(x.kumagawa_l) || 0),
      madoka_play: Math.max(0, Number(x.madoka_play) || 0),
      five_six_deck: Math.max(0, Number(x.five_six_deck) || 0),
      kuchipatchi_field: Math.max(0, Number(x.kuchipatchi_field) || 0),
      tokimeki_effect: Math.max(0, Number(x.tokimeki_effect) || 0),
      chizuko_takina_combo: Math.max(0, Number(x.chizuko_takina_combo) || 0),
      curry_field: Math.max(0, Number(x.curry_field) || 0),
      haruhi_target: Math.max(0, Number(x.haruhi_target) || 0),
      extreme_double_flow: Math.max(0, Number(x.extreme_double_flow) || 0),
      wandering_fighter_ryu: Math.max(0, Number(x.wandering_fighter_ryu) || 0),
      bell_angel_effect: Math.max(0, Number(x.bell_angel_effect) || 0),
      barrier_rush_ayashishi: Math.max(
        0,
        Number(x.barrier_rush_ayashishi) || 0,
      ),
    };
  } catch (e) {
    return {
      ...Object.fromEntries(DAISHUGO_NEW_TITLE_IDS.map(k=>[k,0])),
      roxas_zero: 0,
      neito_play: 0,
      com_normal_win: 0,
      horus_gendo: 0,
      surt_4plus: 0,
      sunraku_empty: 0,
      spiderman_english: 0,
      kumagawa_l: 0,
      madoka_play: 0,
      five_six_deck: 0,
      kuchipatchi_field: 0,
      tokimeki_effect: 0,
      chizuko_takina_combo: 0,
      curry_field: 0,
      haruhi_target: 0,
      extreme_double_flow: 0,
      wandering_fighter_ryu: 0,
      bell_angel_effect: 0,
      barrier_rush_ayashishi: 0,
    };
  }
}
function selectedTitle() {
  try {
    const id = localStorage.getItem(DAISHUGO_SELECTED_TITLE_KEY) || "",
      stats = loadTitleStats();
    return (
      DAISHUGO_TITLES.find((t) => t.id === id && stats[t.id] >= t.goal) || null
    );
  } catch (e) {
    return null;
  }
}
function openTitles() {
  const m = document.getElementById("titlesModal");
  const menu = document.getElementById("mainMenu");
  if (!m) return;
  renderTitles();
  ["optionsOverlay", "deckOverlay"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.style.display = "none";
      el.setAttribute("aria-hidden", "true");
    }
  });
  if (menu) {
    menu.hidden = true;
    menu.style.display = "none";
  }
  m.hidden = false;
  m.style.display = "block";
  m.style.visibility = "visible";
  m.style.pointerEvents = "auto";
  m.setAttribute("aria-hidden", "false");
  window.scrollTo(0, 0);
}
function closeTitles() {
  const m = document.getElementById("titlesModal");
  if (m) {
    m.style.display = "none";
    m.hidden = true;
    m.setAttribute("aria-hidden", "true");
  }
  const menu = document.getElementById("mainMenu");
  if (menu) {
    menu.hidden = false;
    menu.style.display = "";
  }
  window.scrollTo(0, 0);
}
function chooseTitle(id) {
  const stats = loadTitleStats(),
    t = DAISHUGO_TITLES.find((x) => x.id === id);
  if (!t || stats[id] < t.goal) return;
  try {
    localStorage.setItem(DAISHUGO_SELECTED_TITLE_KEY, id);
    document.getElementById("titleSaveStatus").textContent =
      "称号「" + t.name + "」を設定しました。";
    renderTitles();
    if (G) render();
  } catch (e) {
    document.getElementById("titleSaveStatus").textContent =
      "称号を保存できませんでした。";
  }
}
function renderTitles() {
  window.DAISHUGO_SHOP?.refresh();
  const stats = loadTitleStats(),
    sel = selectedTitle(),
    root = document.getElementById("titlesList");
  if (!root) return;
  root.innerHTML = DAISHUGO_TITLES.map((t) => {
    const n = stats[t.id],
      pct = Math.min(100, Math.floor((n / t.goal) * 100)),
      earned = n >= t.goal;
    return `<article style="margin:14px 0;padding:14px;border:1px solid ${earned ? "#d5b45c" : "#40536b"};border-radius:12px;background:#0d1724"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong style="color:${earned ? "#ffe08a" : "#edf3fa"}">${t.name}</strong><span style="font-size:12px;color:${earned ? "#ffe08a" : "#9bb0c8"}">${earned ? "獲得済み" : "未獲得"}</span></div><p style="margin:8px 0;font-size:13px;color:#b9c9dc">${t.description}</p><p style="color:#ffe08a;font-size:13px">${earned ? "獲得報酬：10 pt（受取済み）" : "獲得報酬：10 pt"}</p><div style="height:10px;border-radius:99px;background:#29384b;overflow:hidden"><div style="height:100%;width:${pct}%;background:${earned ? "#e5bd56" : "#58a6ff"};border-radius:99px"></div></div><div style="display:flex;justify-content:space-between;margin-top:7px;font-size:13px"><span>${Math.min(n, t.goal).toLocaleString("ja-JP")} / ${t.goal}</span><strong>${pct}%</strong></div><button type="button" ${earned ? "" : "disabled"} onclick="chooseTitle('${t.id}')" style="margin-top:10px;width:100%;padding:10px;border-radius:8px;border:1px solid #52667e;background:${sel && sel.id === t.id ? "#426b91" : "#223348"};color:#fff;opacity:${earned ? 1 : 0.55}">${earned ? (sel && sel.id === t.id ? "選択中" : "この称号を選ぶ") : "目標達成で選択可能"}</button></article>`;
  }).join("");
}
function commitTitleProgress() {
  if (onlineMode) { commitOnlineTitles(); return; }
  if (!G || G.titleProgressCommitted) return;
  G.titleProgressCommitted = true;
  const add = G.titleMatchProgress || {},
    stats = loadTitleStats();
  for(const k of DAISHUGO_NEW_TITLE_IDS)stats[k]+=Math.max(0,Number(add[k])||0);
  stats.roxas_zero += Math.max(0, Number(add.roxas_zero) || 0);
  stats.neito_play += Math.max(0, Number(add.neito_play) || 0);
  stats.horus_gendo += Math.max(0, Number(add.horus_gendo) || 0);
  stats.surt_4plus += Math.max(0, Number(add.surt_4plus) || 0);
  stats.sunraku_empty += Math.max(0, Number(add.sunraku_empty) || 0);
  stats.spiderman_english += Math.max(0, Number(add.spiderman_english) || 0);
  stats.kumagawa_l += Math.max(0, Number(add.kumagawa_l) || 0);
  stats.madoka_play += Math.max(0, Number(add.madoka_play) || 0);
  stats.five_six_deck += Math.max(0, Number(add.five_six_deck) || 0);
  stats.kuchipatchi_field += Math.max(0, Number(add.kuchipatchi_field) || 0);
  stats.tokimeki_effect += Math.max(0, Number(add.tokimeki_effect) || 0);
  stats.chizuko_takina_combo += Math.max(
    0,
    Number(add.chizuko_takina_combo) || 0,
  );
  stats.curry_field += Math.max(0, Number(add.curry_field) || 0);
  stats.haruhi_target += Math.max(0, Number(add.haruhi_target) || 0);
  stats.extreme_double_flow += Math.max(
    0,
    Number(add.extreme_double_flow) || 0,
  );
  stats.wandering_fighter_ryu += Math.max(
    0,
    Number(add.wandering_fighter_ryu) || 0,
  );
  stats.bell_angel_effect += Math.max(0, Number(add.bell_angel_effect) || 0);
  stats.barrier_rush_ayashishi += Math.max(
    0,
    Number(add.barrier_rush_ayashishi) || 0,
  );
  applyVictoryTitleStats(stats,0,false);
  if (G.winner && G.winner.index === 0 && cpuDifficulty === "normal")
    stats.com_normal_win += 1;
  try {
    localStorage.setItem(DAISHUGO_TITLE_STATS_KEY, JSON.stringify(stats));
    window.DAISHUGO_SHOP?.refresh();
  } catch (e) {}
}
function initPlayerProfile() {
  const input = document.getElementById("playerNameInput");
  if (input) {
    input.value = loadPlayerName() === "あなた" ? "" : loadPlayerName();
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        savePlayerName();
      }
    });
    input.addEventListener("change", () => {
      if (input.value.trim()) savePlayerName();
    });
  }
  const save = document.getElementById("savePlayerNameBtn");
  if (save) save.addEventListener("click", savePlayerName);
  const deckMenuButton = document.getElementById("menuDeckBtn");
  if (deckMenuButton)
    deckMenuButton.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      const menu = document.getElementById("mainMenu");
      if (menu) {
        menu.hidden = true;
        menu.style.display = "none";
      }
      openDeckBuilder();
    });
  document.addEventListener(
    "click",
    function (e) {
      const el =
        e.target && e.target.closest
          ? e.target.closest(
              "#menuDeckBtn,#menuSoloBtn,#menuOptionsBtn,#menuOnlineBtn,#menuOnline4Btn,#menuTitlesBtn,#closeTitlesBtn",
            )
          : null;
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const menu = document.getElementById("mainMenu");
      if (el.id === "menuDeckBtn") {
        if (menu) {
          menu.hidden = true;
          menu.style.display = "none";
        }
        openDeckBuilder();
        return;
      }
      if (el.id === "menuSoloBtn") {
        startSoloMatch();
        return;
      }
      if (el.id === "menuOptionsBtn") {
        const o = document.getElementById("optionsOverlay");
        const t = document.getElementById("bgmToggle");
        const l = document.getElementById("bgmToggleLabel");
        if (t) t.checked = gameBgmEnabled;
        if (l) l.textContent = gameBgmEnabled ? "オン" : "オフ";
        o.classList.add("open");
        o.style.display = "flex";
        o.setAttribute("aria-hidden", "false");
        return;
      }
      if (el.id === "menuOnlineBtn" || el.id === "menuOnline4Btn") {
        const onlineShell = document.getElementById("onlineModeShell");
        if (onlineShell) {
          const frame=document.getElementById("onlineModeFrame");
          const path=el.id==="menuOnline4Btn"?"./online-mode-4.html":"./online-mode.html";
          if(frame && frame.getAttribute("src")!==path)frame.setAttribute("src",path);
          onlineShell.classList.add("open");
          onlineShell.setAttribute("aria-hidden", "false");
        } else {
          alert(
            "オンライン画面を読み込めません。ページを再読み込みしてください。",
          );
        }
        return;
      }
      if (el.id === "menuTitlesBtn") {
        openTitles();
        return;
      }
      if (el.id === "closeTitlesBtn") {
        closeTitles();
        return;
      }
    },
    true,
  );
}
function cloneStarterNames() {
  const out = {};
  for (const n of ["1", "2", "3", "4", "5", "6", "7", "L", "S"])
    out[n] = STARTER_DECK_NAMES[n].filter((name) =>
      ONLINE_IMPLEMENTED_NAMES.has(name),
    );
  return out;
}
function cardKey(c) {
  return c.name;
}
function validateDeckNames(names, requireCounts = true, checkOwnership = true) {
  if (!names || typeof names !== "object")
    return { ok: false, message: "デッキデータを読み取れません。" };
  const rules = { 1: 4, 2: 4, 3: 4, 4: 4, 5: 4, 6: 4, 7: 4, L: 2, S: 5 };
  let all = [];
  for (const n of Object.keys(rules)) {
    if (!Array.isArray(names[n]))
      return {
        ok: false,
        message: `${n === "S" ? "スペル" : n === "L" ? "L" : "数字" + n}の選択内容が不正です。`,
      };
    if (requireCounts && names[n].length !== rules[n])
      return {
        ok: false,
        message: `${n === "S" ? "スペル" : n === "L" ? "L" : "数字" + n}は${rules[n]}枚選んでください（現在${names[n].length}枚）。`,
      };
    if (names[n].length > rules[n])
      return {
        ok: false,
        message: `${n === "S" ? "スペル" : n === "L" ? "L" : "数字" + n}は最大${rules[n]}枚です。`,
      };
    for (const name of names[n]) {
      const c = DATA.catalog.find(
        (x) =>
          x.name === name &&
          ONLINE_IMPLEMENTED_NAMES.has(x.name) &&
          ((n === "S" && x.kind === "spell") ||
            (n !== "S" && x.kind === "follower" && x.number === n)),
      );
      if (!c)
        return {
          ok: false,
          message: `カード「${name}」がオンライン実装対象のカード一覧に見つかりません。`,
        };
      if (checkOwnership && window.DAISHUGO_SHOP && !window.DAISHUGO_SHOP.isUnlocked(name)) return {ok:false,message:`カード「${name}」はショップで購入すると使えます。`};
      all.push(name);
    }
  }
  if (new Set(all).size !== all.length)
    return { ok: false, message: "同じカード名が重複しています。" };
  if(all.some(name=>EXODIA_PARTS.includes(name)) && !all.includes("封印されしエクゾディア"))
    return {ok:false,message:"封印パーツを入れるには、封印されしエクゾディアを同じデッキに入れてください。"};
  const count = all.length;
  if (requireCounts && count !== 35)
    return { ok: false, message: `デッキは35枚必要です（現在${count}枚）。` };
  return { ok: true, count };
}
function loadDeckSlots() {
  let slots = {};
  try {
    slots = JSON.parse(localStorage.getItem(DAISHUGO_DECKS_KEY) || "{}") || {};
  } catch (e) {
    slots = {};
  }
  if (!slots["1"]) {
    try {
      const old = JSON.parse(localStorage.getItem(DAISHUGO_DECK_KEY) || "null");
      if (old && validateDeckNames(old, true).ok)
        slots["1"] = { name: "デッキ1", cards: old };
    } catch (e) {}
  }
  return slots;
}
// 1人用とオンラインで同じ保存デッキを解決する。
function readMenuDeckInfo() {
  let slot = Number(localStorage.getItem(DAISHUGO_ACTIVE_DECK_KEY) || 1);
  if (!Number.isInteger(slot) || slot < 1 || slot > 6) slot = 1;
  const slots = loadDeckSlots(),
    selected = slots[String(slot)];
  if (selected && selected.cards) {
    const check = validateDeckNames(selected.cards, true);
    if (!check.ok) throw new Error(check.message);
    return {
      cards: JSON.parse(JSON.stringify(selected.cards)),
      name: selected.name || "デッキ" + slot,
      slot,
      source: "saved",
    };
  }
  const raw = localStorage.getItem(DAISHUGO_DECK_KEY);
  if (raw) {
    const cards = JSON.parse(raw),
      check = validateDeckNames(cards, true);
    if (!check.ok) throw new Error(check.message);
    const savedSlot = Object.keys(slots).find(
      (k) => JSON.stringify(slots[k].cards) === JSON.stringify(cards),
    );
    return {
      cards,
      name: savedSlot
        ? slots[savedSlot].name || "デッキ" + savedSlot
        : "保存デッキ",
      slot: savedSlot ? Number(savedSlot) : slot,
      source: "legacy",
    };
  }
  return {
    cards: cloneStarterNames(),
    name: "初期デッキ",
    slot,
    source: "starter",
  };
}
window.DAISHUGO_READ_MENU_DECK = readMenuDeckInfo;
window.DAISHUGO_OPEN_MENU_DECK = function () {
  const shell = document.getElementById("onlineModeShell");
  if (shell) {
    shell.classList.remove("open");
    shell.setAttribute("aria-hidden", "true");
  }
  openDeckBuilder();
};
function persistDeckSlots(slots) {
  localStorage.setItem(DAISHUGO_DECKS_KEY, JSON.stringify(slots));
}
function selectedDeckSlot() {
  return String(
    Math.max(
      1,
      Math.min(6, Number(document.getElementById("deckSlotSelect").value) || 1),
    ),
  );
}
function refreshDeckSlotOptions() {
  const slots = loadDeckSlots(),
    sel = document.getElementById("deckSlotSelect");
  [...sel.options].forEach((o) => {
    const d = slots[o.value];
    o.textContent = `デッキ${o.value}${d ? "：" + (d.name || "保存済み") : "（未保存）"}`;
  });
  sel.value = String(activeDeckSlot);
  const d = slots[String(activeDeckSlot)];
  document.getElementById("deckNameInput").value =
    d?.name || `デッキ${activeDeckSlot}`;
}
function loadDeckSlotIntoEditor() {
  activeDeckSlot = Number(selectedDeckSlot());
  try {
    localStorage.setItem(DAISHUGO_ACTIVE_DECK_KEY, String(activeDeckSlot));
  } catch (e) {}
  const d = loadDeckSlots()[String(activeDeckSlot)];
  renderDeckBuilder(
    d && validateDeckNames(d.cards, true).ok ? d.cards : cloneStarterNames(),
  );
  document.getElementById("deckNameInput").value =
    d?.name || `デッキ${activeDeckSlot}`;
  setDeckStatus(
    d
      ? "「" + (d.name || "デッキ" + activeDeckSlot) + "」を読み込みました。"
      : "未保存スロットです。カードを選んで保存してください。",
    true,
  );
}
// V15: the deck editor owns one independent looping menu-category track.
let deckBuilderMusic=null,deckMusicHold=null;
function deckBuilderIsOpen(){
  const overlay=document.getElementById('deckOverlay');
  return !!overlay&&!overlay.hidden&&overlay.style.display!=='none'&&overlay.classList.contains('open');
}
function stopDeckBuilderBgm(reset=true,resume=true){
  if(deckBuilderMusic){
    deckBuilderMusic.pause();
    if(reset)try{deckBuilderMusic.currentTime=0;}catch{}
  }
  if(reset&&deckMusicHold){const release=deckMusicHold;deckMusicHold=null;release(resume);}
}
function syncDeckBuilderBgm(){
  if(!deckBuilderIsOpen()){stopDeckBuilderBgm();return;}
  if(!deckBuilderMusic){
    const audio=new Audio('./effects4/deck-hand-in-hand.mp3');
    audio.preload='auto';audio.loop=true;audio.dataset.channel='menu';
    audio.volume=.45;window.DAISHUGO_AUDIO?.setGain(audio,.45);
    stabilizeBgmPlayback(audio);
    deckBuilderMusic=audio;
  }
  if(document.hidden || (window.DAISHUGO_AUDIO?.level?.('menu')??1)<=0){
    stopDeckBuilderBgm(false);return;
  }
  if(!deckBuilderMusic.paused || window.DAISHUGO_AUDIO?.isPending(deckBuilderMusic))return;
  try{deckBuilderMusic.play()?.catch(()=>{});}catch{}
}
window.syncDeckBuilderBgm=syncDeckBuilderBgm;
document.addEventListener('visibilitychange',syncDeckBuilderBgm);
window.addEventListener('pageshow',syncDeckBuilderBgm);
window.addEventListener('pagehide',()=>stopDeckBuilderBgm(false));
document.addEventListener('pointerup',syncDeckBuilderBgm);
function openDeckBuilder() {
  if (
    onlineMode &&
    window.parent !== window &&
    window.parent.DAISHUGO_OPEN_MENU_DECK
  ) {
    window.parent.DAISHUGO_OPEN_MENU_DECK();
    return;
  }
  const overlay = document.getElementById("deckOverlay");
  if (!overlay) return;
  try {
    activeDeckSlot = Number(
      localStorage.getItem(DAISHUGO_ACTIVE_DECK_KEY) || 1,
    );
    if (activeDeckSlot < 1 || activeDeckSlot > 6) activeDeckSlot = 1;
  } catch (e) {
    activeDeckSlot = 1;
  }
  try {
    refreshDeckSlotOptions();
    loadDeckSlotIntoEditor();
  } catch (e) {
    console.error("デッキ作成画面の初期化エラー", e);
    try {
      renderDeckBuilder(cloneStarterNames());
      refreshDeckStatus();
    } catch (err) {
      console.error(err);
    }
  }
  overlay.hidden = false;
  overlay.style.display = "flex";
  overlay.classList.add("open");
  overlay.setAttribute("aria-hidden", "false");
  // A deck opened from a menu uses only the deck track; a match track resumes if needed.
  if(G && !G.winner && gameStarted && !entryBgmPause && !deckMusicHold)deckMusicHold=window.pauseBattleMusicForEntry?.();
  window.syncLobbyMusic?.();
  syncDeckBuilderBgm();
}
function renderDeckBuilder(names) {
  window.DAISHUGO_DECK_LAB.load(names);
}
function collectDeckNames() {
  return window.DAISHUGO_DECK_LAB.collect();
}
function setDeckStatus(msg, ok) {
  const el = document.getElementById("deckStatus");
  el.textContent = msg;
  el.className = "deck-status " + (ok ? "ok" : "error");
}
function refreshDeckStatus() {
  const names = collectDeckNames();
  const result = validateDeckNames(names, true);
  for (const n of ["1", "2", "3", "4", "5", "6", "7", "L", "S"]) {
    const el = document.getElementById("deckGroupCount" + n);
    if (el)
      el.textContent = `${names[n].length}/${{ 1: 4, 2: 4, 3: 4, 4: 4, 5: 4, 6: 4, 7: 4, L: 2, S: 5 }[n]}枚`;
  }
  const total = Object.values(names).reduce((a, v) => a + v.length, 0);
  setDeckStatus(
    result.ok
      ? `保存可能：${total}/35枚。`
      : `現在 ${total}/35枚。${result.message}`,
    result.ok,
  );
}
function saveCustomDeck() {
  const names = collectDeckNames();
  const result = validateDeckNames(names, true);
  if (!result.ok) {
    setDeckStatus(result.message, false);
    return;
  }
  try {
    activeDeckSlot = Number(selectedDeckSlot());
    const slots = loadDeckSlots();
    const name =
      (document.getElementById("deckNameInput").value || "")
        .trim()
        .slice(0, 24) || `デッキ${activeDeckSlot}`;
    slots[String(activeDeckSlot)] = { name, cards: names };
    persistDeckSlots(slots);
    localStorage.setItem(DAISHUGO_ACTIVE_DECK_KEY, String(activeDeckSlot));
    localStorage.setItem(DAISHUGO_DECK_KEY, JSON.stringify(names));
    refreshDeckSlotOptions();
    document.getElementById("deckNameInput").value = name;
    setDeckStatus(
      "「" +
        name +
        "」をデッキ" +
        activeDeckSlot +
        "に保存しました。次回ブラウザ起動時も保存されます。新しいゲームでは選択中のデッキを使用します。",
      true,
    );
  } catch (e) {
    setDeckStatus(
      "保存できませんでした。ブラウザのプライベート設定や保存容量を確認してください。",
      false,
    );
  }
}
function resetCustomDeck() {
  renderDeckBuilder(cloneStarterNames());
  document.getElementById("deckNameInput").value =
    `デッキ${selectedDeckSlot()}`;
  setDeckStatus(
    "初期デッキを表示しています。保存済みデッキは削除されていません。保存すると選択スロットを上書きします。",
    true,
  );
}
function deleteSelectedDeckSlot() {
  const slot = selectedDeckSlot();
  const slots = loadDeckSlots();
  if (!slots[slot]) {
    setDeckStatus("このスロットには保存済みデッキがありません。", false);
    return;
  }
  delete slots[slot];
  try {
    persistDeckSlots(slots);
    if (Number(slot) === activeDeckSlot) {
      activeDeckSlot = 1;
      localStorage.setItem(DAISHUGO_ACTIVE_DECK_KEY, "1");
    }
    refreshDeckSlotOptions();
    loadDeckSlotIntoEditor();
    setDeckStatus("デッキ" + slot + "を削除しました。", true);
  } catch (e) {
    setDeckStatus("削除できませんでした。", false);
  }
}
function closeDeckBuilder() {
  const el = document.getElementById("deckOverlay");
  el.classList.remove("open");
  el.style.display = "none";
  el.setAttribute("aria-hidden", "true");
  stopDeckBuilderBgm();
  window.syncLobbyMusic?.();
  if (!gameStarted) {
    const menu = document.getElementById("mainMenu");
    menu.hidden = false;
    menu.style.display = "";
  }
}
let gameStarted = false;
const optionsOverlay = document.getElementById("optionsOverlay");
const bgmToggle = document.getElementById("bgmToggle");
const bgmToggleLabel = document.getElementById("bgmToggleLabel");
function closeOptions() {
  optionsOverlay.classList.remove("open");
  optionsOverlay.style.display = "none";
  optionsOverlay.setAttribute("aria-hidden", "true");
}

document.getElementById("optionsClose").addEventListener("click", closeOptions);
optionsOverlay.addEventListener("click", (e) => {
  if (e.target === optionsOverlay) closeOptions();
});
bgmToggle.addEventListener("change", () => {
  gameBgmEnabled = bgmToggle.checked;
  bgmToggleLabel.textContent = gameBgmEnabled ? "オン" : "オフ";
  if(zomaBgmSession){
    if(gameBgmEnabled)safeZomaPlay(zomaBgmSession.audio);else zomaBgmSession.audio.pause();
    return;
  }
  if (!gameBgmEnabled) stopGameBgms();
  else if (G && !G.winner)
    playGameBgm(
      G.players.some((p) => Array.isArray(p.deck) && p.deck.length === 0)
        ? 2
        : 1,
    );
});
initPlayerProfile();
document
  .getElementById("deckClose")
  .addEventListener("click", closeDeckBuilder);
document.getElementById("deckSave").addEventListener("click", saveCustomDeck);
document.getElementById("deckReset").addEventListener("click", resetCustomDeck);
document
  .getElementById("deckSlotSelect")
  .addEventListener("change", loadDeckSlotIntoEditor);
document
  .getElementById("deckLoadSlot")
  .addEventListener("click", loadDeckSlotIntoEditor);
document
  .getElementById("deckDeleteSlot")
  .addEventListener("click", deleteSelectedDeckSlot);
document.getElementById("deckOverlay").addEventListener("click", (e) => {
  if (e.target.id === "deckOverlay") closeDeckBuilder();
});

function showFieldStatus() {
  if (!G) return;
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (ch) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[ch],
    );
  const effects = [];
  for(const grant of G.gasEffects || []) {
    if(grant.remaining>0)effects.push('ガス人間（'+G.players[grant.owner].name+'）：残り'+grant.remaining+'ターン。場が流れるたび、流した人の山札の一番上を破壊');
  }
  if (G.revolution) effects.push("革命：数字1〜7の強さが逆転（Lは最上位）");
  if (G.conflict) effects.push("抗争：数字を使わずBPのみで比較");
  const restoreState=temporaryFieldRestoreState();
  if(restoreState!==null)effects.push('一時的な状態変更：場が流れたら'+fieldStateLabel(restoreState)+'に戻る（後から永続的な状態変更が発動しない場合）');
  if (G.forbiddenNumber !== null)
    effects.push("プレイ禁止：数字" + G.forbiddenNumber + "のカードを出せない");
  if (G.makimaActive)
    effects.push("マキマ：英種族の数字+2、魔種族の数字-2（範囲1〜7）");
  if (G.gabrielBuffOwner !== null)
    effects.push(
      "ガブリエル：" +
        (G.players[G.gabrielBuffOwner]?.name || "プレイヤー") +
        "の対象カードの数字が上昇",
    );
  if (G.newWordBuffOwner !== null)
    effects.push(
      "ニューワード：" +
        (G.players[G.newWordBuffOwner]?.name || "プレイヤー") +
        "の対象カードの数字が上昇",
    );
  if (G.pendingGodzilla) effects.push("ゴジラ：効果処理待ち");
  for(const swap of G.scarletSwaps||[])effects.push('スカーレットウィッチ：数字'+swap.a+'と'+swap.b+'の強さを入れ替え（残り'+swap.remaining+'回）');
  if(expoActive())effects.push('20世紀博：全員の手札の数字4〜7→1（場流しあと'+(G.expoUntilRound-G.turn+1)+'回）');
  if(G.spaceStoneRound===G.turn)effects.push('スペースストーン：各プレイヤーの出札は1枚まで');
  if (G.pendingHulk) effects.push("ハルク：効果処理待ち");
  if (G.pendingAruru) effects.push("アルル：効果処理待ち");
  if (G.pendingNeku) effects.push("ネク：効果処理待ち");
  if (G.pendingMadoka) effects.push("まどか：効果処理待ち");
  if (G.pendingGuri) effects.push("グリ：効果処理待ち");
  if (G.pendingGura) effects.push("グラ：効果処理待ち");
  if (G.pendingNeito) effects.push("ネート：数字指定の効果処理待ち");
  if (G.pendingSpiderMan)
    effects.push("スパイダーマン：数字7指定の効果処理待ち");
  let html =
    '<section style="padding:12px;border:1px solid #40536b;border-radius:12px;margin-bottom:14px"><h3 style="margin:0 0 8px">全体に適用中の状態・効果</h3>';
  html += effects.length
    ? '<ul style="margin:0;padding-left:22px">' +
      effects.map((x) => "<li>" + esc(x) + "</li>").join("") +
      "</ul>"
    : '<p style="margin:0;color:#aab8ca">現在、全体に適用中として記録されている特殊状態・効果はありません。</p>';
  html += '<p style="margin:10px 0 0;color:#aab8ca;font-size:12px">共通ルール：革命→革命、抗争→抗争は通常に戻ります。異なる状態への変化はその状態になります。一時的な状態変更は場が流れたら発動前に戻ります。ただし後から永続的な状態変更が発動した場合は一時効果が終了し、最新の永続効果が継続します。</p>';
  html += "</section>";
  html +=
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">';
  G.players.forEach((p, i) => {
    const own = [];
    own.push("コスト：" + p.cost + "/" + (p.masterCost?4:3));
    own.push(p.passed ? "この場ではパス済み" : "この場では未パス");
    own.push(p.activated ? "アクティベイト使用済み" : "アクティベイト未使用");
    if(p.sailorMoonGranted)own.push("セーラームーン：自分の霊種族による手札・山札の破壊1枚につき1ドロー（重複なし）");
    if (G.gabrielBuffOwner === i) own.push("ガブリエルの数字上昇効果の対象");
    if(Number.isInteger(p.strangeRound))own.push('ドクターストレンジ：'+(p.strangeRound===G.turn?'この番':'次の番')+'の最初の対象フォロワーのファンファーレ再発動待機');
    if(p.powerStoneRound===G.turn)own.push('パワーストーン：手札のサノスを強化中');
    if (G.newWordBuffOwner === i) own.push("ニューワードの数字上昇効果の対象");
    if (G.makimaActive) own.push("マキマの種族別数字変動が適用");
    const grantCards = p.grave.filter((c) =>
      /付与/.test(String(c.effect || c.text || c.description || "")),
    );
    if (grantCards.length)
      own.push("墓地の付与カード：" + grantCards.map((c) => c.name).join("、"));
    const fieldCards = G.field
      .filter((x) => x.player === i)
      .map((x) => x.card?.name)
      .filter(Boolean);
    html +=
      '<section style="padding:12px;border:1px solid #40536b;border-radius:12px"><h3 style="margin:0 0 8px">' +
      esc(p.name) +
      '</h3><ul style="margin:0;padding-left:20px">' +
      own.map((x) => "<li>" + esc(x) + "</li>").join("") +
      '</ul><p style="margin:8px 0 0;color:#aab8ca;font-size:13px">場のカード：' +
      (fieldCards.length ? fieldCards.map(esc).join("、") : "なし") +
      "</p></section>";
  });
  html +=
    '</div><p style="font-size:12px;color:#9baec4;margin:12px 0 0">※実装済みの効果状態を表示します。カード固有の継続効果のうち、内部状態として管理されていないものは、場・墓地のカード情報として確認してください。</p>';
  document.getElementById("fieldStatusContent").innerHTML = html;
  const overlay = document.getElementById("fieldStatusOverlay");
  overlay.style.display = "flex";
  overlay.setAttribute("aria-hidden", "false");
}
function closeFieldStatus() {
  const overlay = document.getElementById("fieldStatusOverlay");
  overlay.style.display = "none";
  overlay.setAttribute("aria-hidden", "true");
}

// サンラク効果の選択UIイベント（PC・タッチ端末共通）
document.getElementById("sunrakuReturnBtn").addEventListener("click", () => {
  if (!sunrakuState) return;
  sunrakuState.mode = "pick";
  sunrakuState.selected = [];
  render();
});
document
  .getElementById("sunrakuSkipBtn")
  .addEventListener("click", () => finishSunraku(false));
document
  .getElementById("sunrakuConfirmBtn")
  .addEventListener("click", () => finishSunraku(true));
document.getElementById("sunrakuCancelBtn").addEventListener("click", () => {
  if (!sunrakuState) return;
  sunrakuState.mode = "choice";
  sunrakuState.selected = [];
  render();
});
document.getElementById("sunrakuPickList").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-sunraku-pick]");
  if (!btn || !sunrakuState || sunrakuState.mode !== "pick") return;
  selectCard(btn.dataset.sunrakuPick);
});
document
  .getElementById("fieldStatusBtn")
  .addEventListener("click", showFieldStatus);
document
  .getElementById("fieldStatusClose")
  .addEventListener("click", closeFieldStatus);
document.getElementById("fieldStatusOverlay").addEventListener("click", (e) => {
  if (e.target.id === "fieldStatusOverlay") closeFieldStatus();
});
document.getElementById("returnMenuBtn").addEventListener("click", () => {
  clearMagnetoEntry();
  clearInfinityEntry(false);
  clearPantherEntry(false);
  clearFrierenEntry();
  clearMarvelEntry();
  clearBocchiEntry(false);
  stopDeckBuilderBgm(true,false);
  clearShikiScene();
  resetMatchOutcome();
  window.stopLightEntry?.();
  window.stopDoomEntry?.();
  window.stopHulkEntry?.();
  window.stopSpidermanEntry?.();
  window.stopJokerEntry?.();
  window.stopSailorMoonEntry?.();window.stopSaitamaEntry?.();
  clearSpellUse();
  clearSpellAnnouncement();
  document.getElementById("matchLogHistory")?.remove();
  window.stopMadokaEntry?.();
  window.stopAvaEntry?.();
  window.stopLuxordEntry?.();
  window.stopArceusEntry?.();
  window.stopHomuraRewind?.();
  window.stopSurtMeteors?.();
  window.stopZomaEntry?.();
  window.stopTomodachiEntry?.();
  cancelZomaBgm();
  closeFieldStatus();
  // メニューへ戻る際は革命状態の画面演出を必ず解除する
  document.body.classList.remove("revolution-mode","conflict-mode");
  document.getElementById("deathNoteModal")?.remove();
  gameStarted = false;
  stopGameBgms();
  window.DAISHUGO_AUDIO?.stopAll();
  [
    "classicPicker",
    "excelChoiceModal",
    "deckOverlay",
    "optionsOverlay",
    "titlesModal",
    "graveModal",
    "madokaModal",
    "cardZoomModal",
    "initialLeadModal",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("open");
    el.hidden = true;
    el.style.display = "none";
    el.setAttribute("aria-hidden", "true");
  });
  const menu = document.getElementById("mainMenu");
  if (menu) {
    menu.hidden = false;
    menu.style.display = "flex";
    menu.style.visibility = "visible";
    menu.style.pointerEvents = "auto";
  }
  window.scrollTo(0, 0);
});

// These hooks adapt presentation/ownership, never duplicate a card effect.
function refreshActionPermissions() {
  if (!G) return;
  const busy = !!window.DAISHUGO_ONLINE_ADAPTER?.busy;
  const blocked = !!(
    G.winner ||
    G.initialLeadPending ||
    locked ||
    G.actionLocked ||
    busy ||
    !isLocalTurn()
  );
  const pass = document.getElementById("passBtn");
  pass.disabled = blocked || hasPendingEffect();
  if (blocked || hasPendingEffect()) {
    document.getElementById("playBtn").disabled = true;
  }
  if (onlineMode) {
    document.getElementById("turnTag").textContent = G.winner
      ? G.players[G.winner.index].name + "の勝利"
      : G.players[G.current].name + "の番";
    if (!isLocalTurn() && !G.pendingNeku && !G.pendingHoshinoAi && !G.winner)
      document.getElementById("notice").textContent = "相手の手番です。";
    if (G.pendingNeku) {
      const seat = activeHumanSeat(),
        done = G.nekuConfirmed[seat];
      document.getElementById("effectDoneBtn").disabled =
        busy ||
        done ||
        (!G.nekuSelections[seat] && G.players[seat].hand.length > 0);
      document.getElementById("effectDoneBtn").textContent = done
        ? "全員の確定を待っています"
        : "自分の選択を確定";
    } else if (!isLocalTurn())
      document.getElementById("effectDoneBtn").disabled = true;
  }
}
function restoreEffectUI() {
  if (!G) return;
  const seat = activeHumanSeat();
  if (G.pendingMadoka && G.madokaOwner === seat) showMadokaDeck();
  if (G.pendingCureLemonade && G.cureLemonadeOwner === seat)
    showCureLemonadePicker();
  if (G.pendingTakina && G.takinaOwner === seat) showTakinaPicker();
  if (G.pendingFather && G.fatherOwner === seat) showFatherNumberPicker();
  if (
    G.pendingHoshinoAi &&
    !G.hoshinoAiConfirmed?.[seat] &&
    document.getElementById("hoshinoAiPicker")?.style.display !== "flex"
  )
    showHoshinoAiPicker();
}
function resolveNekuChoices() {
  if (!G?.pendingNeku || !G.nekuConfirmed.every(Boolean)) return false;
  const owner = G.nekuOwner;
  G.players.forEach((p, i) => {
    const c = p.hand.find((c) => c.id === G.nekuSelections[i]);
    if (c) destroyHandCard(p, c, "ネク", "6");
  });
  G.pendingNeku = false;
  G.nekuSelections = G.players.map(()=>null);
  G.nekuConfirmed = G.players.map(()=>false);
  G.nekuOwner = null;
  selected = null;
  selectedSpell = null;
  checkWinner();
  afterAction(owner);
  return true;
}
function resolveHoshinoAiChoices() {
  if (!G?.pendingHoshinoAi) return false;
  const owner = G.hoshinoAiOwner;
  let total = 0;
  G.players.forEach((p, i) => {
    const cards = (G.hoshinoAiSelections[i] || [])
      .map((id) => p.hand.find((c) => c.id === id))
      .filter((c) => c && c.kind === "follower" && c.tribe === "英種族")
      .slice(0, 2);
    const destroyedCount=cards.reduce((n,c)=>n+(destroyHandCard(p,c,"星野アイ","5")?1:0),0);
    total += destroyedCount;
    log(
      "星野アイの効果：" +
        p.name +
        "は英種族フォロワーを" +
        destroyedCount +
        "枚破壊しました。",
    );
  });
  const drawn = drawCards(G.players[owner], total);
  addTitleProgress(owner,"hoshino_ai_draw",drawn);
  log(
    "星野アイの効果：" +
      G.players[owner].name +
      "は山札から" +
      drawn +
      "枚引きました。",
  );
  G.pendingHoshinoAi = false;
  G.hoshinoAiOwner = null;
  G.hoshinoAiSelections = G.players.map(()=>[]);
  G.hoshinoAiConfirmed = G.players.map(()=>false);
  selectedHoshinoAiIds = [];
  const modal = document.getElementById("hoshinoAiPicker");
  if (modal) modal.style.display = "none";
  locked = false;
  checkWinner();
  afterAction(owner);
  return true;
}

// Excel 2026-11-07: shared choices are serializable, so reconnects restore them.
function wardTargets(player) {
  return G.players.map((_,i)=>String(i)).filter(id=>G.players[id]!==player && G.players[id].deck.length);
}
function destroyGasTop(player,owner,granted=false) {
  if (!player.deck.length || isDestructionImmune(player.deck.at(-1)) || preventEndoDestruction(player,'ガス人間',owner)) return;
  const card = player.deck.pop();
  resetSunrakuEffect(card);
  player.grave.push(card);if(granted&&G.players.indexOf(player)===owner)addTitleProgress(owner,'gas_self_destroy');queueDestroyedTrigger(player,card,'ガス人間','1');
  log('ガス人間：'+player.name+'の山札から「'+card.name+'」を破壊しました。');
}
const targetStages = ['scarletNumbers','realityStone','rufusTarget','wardTarget','conanTarget','jokerTarget','libraTarget'];
const cardChoiceHints = {
  zenmaiDestroy:'山札から破壊するカードを1枚選択。その後、山札を切って2枚引きます。',
  wardTarget:'山札が1枚以上ある相手を選択',
  wardView:'相手の手札を確認したら、確定してください。',
  conanVerdict:'宣言を照合しています。',
  conanTarget:'手札のフォロワーを1枚選んでもらう相手を指名',
  conanSecret:'手札のフォロワーを1枚選択。選んだカードは相手の画面に表示されません。',
  conanGuess:'相手が選んだカードの名前を宣言',
  tanjiroHand:'手札から数字1または2のフォロワーを1枚選んで破壊',
  tanjiroDeck:'山札から同じ数字のフォロワーを0〜2枚選んで破壊'
};
function isPublicConanStage(q) {
  return q?.stage==='conanTarget' || q?.stage==='conanGuess';
}
let conanCpuTimer=null;
function scheduleConanCpu(q) {
  if (conanCpuTimer!==null || (onlineMode && !window.DAISHUGO_ONLINE_ADAPTER?.isHost)) return;
  conanCpuTimer=setTimeout(()=>{
    conanCpuTimer=null;
    const live=G?.pendingExcelChoice;
    if (!live || live.token!==q.token || live.stage!==q.stage || G.players[live.owner].human) return;
    if (window.DAISHUGO_ONLINE_ADAPTER?.busy) { scheduleConanCpu(live); return; }
    finishExcelChoice(true);
    afterAction(live.actor);
  },1000);
}
function beginExcelChoice(choice) {
  if(!G.effectResultContext)startEffectResults(choice.owner,choice.source);
  G.pendingExcelChoice = {...choice, selected: []};
  if(choice.stage.startsWith('libra') && choice.stage!=='libraSearch'){renderExcelChoice();return;}
  if (choice.stage === 'conanVerdict') { renderExcelChoice(); return; }
  if (!G.players[choice.owner].human) {
    if (choice.stage === 'conanGuess') {
      const pool = DATA.catalog.filter(c=>c.kind==='follower' && ONLINE_IMPLEMENTED_NAMES.has(c.name));
      G.pendingExcelChoice.guess = (G.players[choice.owner].doomAI && Number.isInteger(choice.target) && predictedFollower(choice.target,pool)) || pool[Math.floor(Math.random()*pool.length)].name;
    }
    const owner=G.players[choice.owner];
    let ids=choice.ids;
    if(owner.doomAI && ['search','oilSearch','phone','cerebroReturn','cerebroSearch','captain','ava','takemichi','sazaeDestroy','tanjiroHand','zenmaiDestroy','addedDestroy','dragapultReturn','dragonDestroy','tanjiroDeck','cinnamonPlay','bocchiFlowDestroy'].includes(choice.stage)){
      const score=id=>{
        const card=[...owner.deck,...owner.hand,...owner.grave].find(c=>c.id===id);
        if(!card)return 0;
        if(['sazaeDestroy','tanjiroHand','zenmaiDestroy','addedDestroy','dragapultReturn','dragonDestroy','tanjiroDeck','bocchiFlowDestroy'].includes(choice.stage))return -discardScore(card,owner);
        if(choice.stage==='captain' && card.name==='ゾロリ')return G.field[0]?.card.name==='キャプテン・アメリカ' && G.field[0]?.player===choice.owner && owner.deck.length>0?100:-100;
        if(choice.stage==='cerebroReturn')return Math.max(0,...owner.deck.filter(x=>x.kind==='follower' && String(x.number)===currentNumberLabel(card)).map(x=>doomPriority(x,owner)))-doomPriority(card,owner);
        if(choice.stage==='phone' && owner.strategy===spiritDeck)return doomPriority(card,owner);
        if(choice.stage==='phone' && ['ぐり','ぐら'].includes(card.name))return owner.hand.some(x=>x.name===(card.name==='ぐり'?'ぐら':'ぐり'))?50:30;
        return doomPriority(card,owner);
      };
      ids=ids.slice().sort((a,b)=>score(b)-score(a));
      if(choice.min===0)ids=ids.filter(id=>score(id)>=0);
    }
    if(choice.stage==='realityStone'){
      const hand=owner.hand.filter(c=>c.kind==='follower');
      const avg=hand.length?hand.reduce((n,c)=>n+fieldNumber(c),0)/hand.length:4;
      ids=[avg<4?'revolution':'normal'];if(ids[0]===currentFieldState())ids=[];
    }
    if(choice.stage==='magnetoMove'){
      ids=ids.slice().sort((a,b)=>{const x=G.field.find(e=>e.card.id===a),y=G.field.find(e=>e.card.id===b);return Number(effectiveCost(x.card,G.players[x.player])!==0)-Number(effectiveCost(y.card,G.players[y.player])!==0);});
      if(choice.min===0&&ids.length && effectiveCost(G.field.find(e=>e.card.id===ids[0]).card,G.players[G.field.find(e=>e.card.id===ids[0]).player])!==0)ids=[];
    }
    if(choice.stage==='cinnamonPlay'&&ids.length===0)ids=choice.ids;
    G.pendingExcelChoice.selected = ids.slice(0, choice.max);
    if (isPublicConanStage(choice)) renderExcelChoice();
    else finishExcelChoice(true);
  } else renderExcelChoice();
}
function renderExcelChoice() {
  let modal = document.getElementById('excelChoiceModal');
  const q = G?.pendingExcelChoice;
  syncLibraPresentation();
  if(q?.stage.startsWith('libra') && q.stage!=='libraSearch'){modal?.remove();renderLibraChoice(q);return;}
  document.getElementById('libraScene')?.remove();
  const publicConan=isPublicConanStage(q);
  const cpuConan=publicConan && !G.players[q.owner].human;
  if(cpuConan) scheduleConanCpu(q);
  const spectator=(q?.stage==='rufusDestroy' || publicConan) && (q.owner!==activeHumanSeat() || cpuConan);
  const preview=publicConan && spectator ? window.DAISHUGO_ONLINE_ADAPTER?.conanPreview(q) : null;
  if (!q || (q.owner !== activeHumanSeat() && !spectator)) { if (modal) modal.remove(); return; }
  if (q.stage === 'conanVerdict') {
    modal?.remove();
    // Wait for the synchronized snapshot to finish applying before sending the result.
    setTimeout(() => {
      if (G?.pendingExcelChoice !== q || !canOperateEffect(q.owner)) return;
      if (localStorage.getItem('daishugo.conan.'+q.token) === null) {
        document.getElementById('notice').textContent = '秘密のカードを選んだ端末で再接続してください。';
        return;
      }
      finishExcelChoice();
    },0);
    return;
  }
  if (!modal) {
    modal = document.createElement('div'); modal.id = 'excelChoiceModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:5300;background:#000d;display:flex;align-items:center;justify-content:center;padding:16px';
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  modal.classList.toggle('conan-guess',q.stage==='conanGuess');
  // Keep the same input node while typing with a Japanese IME.
  if (q.stage==='conanGuess' && modal.conanToken===q.token) {
    const input=modal.querySelector('#excelChoiceCards input');
    if (input) {
      if(spectator) input.value=preview?.text ?? q.guess ?? '';
      modal.querySelector('#excelChoiceConfirm').disabled=!canOperateEffect(q.owner)||!input.value.trim();
      return;
    }
  }
  modal.conanToken=q.stage==='conanGuess'?q.token:null;
  const draft = q.stage === 'conanGuess' ? modal.querySelector('#excelChoiceCards input')?.value || '' : '';
  if (modal.choiceState !== q) { modal.choiceState = q; modal.privateSelection = []; }
  const selection = q.stage === 'conanSecret' ? modal.privateSelection : (q.stage==='conanTarget' && preview ? [preview.text] : q.selected);
  const p = G.players[q.owner], cards = q.stage==='libraVote' ? [{id:'1',name:'① 使用者の数字+1／他全員のBP+2000'},{id:'2',name:'② 使用者のBP+4000／他全員の英種族の数字+1'}] : q.stage==='killer' ? [{id:'add',name:'手札に加える'},{id:'destroy',name:'破壊する'}] : ['homuraReturn','magnetoMove','mindStone'].includes(q.stage) ? G.field.filter(x=>q.ids.includes(x.card.id)).map(x=>x.card) : q.stage==='wardView' ? G.players[q.target].hand : targetStages.includes(q.stage)
    ? q.ids.map(id=>({id,name:q.stage==='scarletNumbers'?id:q.stage==='realityStone'?realityStoneOptionLabel(id):G.players[Number(id)].name}))
    : q.stage==='rufusDestroy' ? q.revealed : [...p.hand,...p.deck,...p.grave].filter(c=>q.ids.includes(c.id));
  const instructions=({cinnamonPlay:'コストを払わず出す数字1のフォロワーを選択（未選択で確定すると出さない）',bocchiFlowDestroy:'後藤ひとり：手札から破壊するカードを'+q.min+'枚選択',ironMan:'BPを2倍にする英種族フォロワーを選択',frierenDestroy:'破壊する英種族フォロワーを1枚選択',magnetoMove:'場の一番上へ移動するコスト0のフォロワーを選択（未選択で確定すると移動なし）',scarletNumbers:'強さを入れ替える異なる数字を2つ選択',timeStone:'墓地のL以外のフォロワーを山札の下へ戻す（任意）',mindStone:'手札に加える相手のL以外のフォロワーを選択',realityStone:'場が流れるまでの状態を選択（未選択で確定すると変更しない）',soulStone:'未使用のストーンを山札・墓地から2枚まで選択（相手に公開）',addedDestroy:'手札から破壊するカードを'+q.min+'〜'+q.max+'枚選択',dragapultReturn:'山札に戻す手札を2枚選択',jokerTarget:'手札を奪う相手を1人選択（最小数字が同じ場合はランダム）',libraTarget:'効果を選んでもらう相手を1人選択',libraVote:'どちらかの永続効果を選んでください'})[q.stage] || cardChoiceHints[q.stage] || (spectator?escapeHtml(G.players[q.owner].name)+'が破壊するカードを選んでいます。':q.stage==='moonDestroy'?'自分の山札から破壊するカードを1枚選択。未選択で破壊せず終了':q.stage==='cerebroReturn'?'相手に公開して山札へ戻すフォロワーを1枚選択':q.stage==='captain'?'コスト1以下の英種族を2枚まで選択（数字の小さいカードが上になります）':q.stage==='homuraReturn'?'手札に戻すならカードを選択。戻さない場合は未選択で確定':q.stage==='ava'?'このカードの上に出すフォロワーを1枚選択':q.stage==='killer'?'山札の一番上：'+q.revealed[0].name+'。手札に加えるか破壊するか選択':q.stage==='sazaeDestroy'?'破壊するコスト3のフォロワーを1枚選択':q.stage==='rufusTarget'?'相手プレイヤーを1人選択':q.stage==='rufusDestroy'?'公開したカードから破壊する1枚を選択':q.stage==='dragonDestroy'?'破壊する龍種族フォロワーを1枚選択':q.stage==='destroy'?'破壊する魔種族フォロワーを0〜2枚選択':'手札に加えるフォロワーを'+q.min+'枚選択');
  modal.innerHTML = '<section style="background:#172231;color:white;padding:20px;border-radius:14px;max-width:950px;max-height:85vh;overflow:auto"><h2>'+escapeHtml(q.source)+'</h2><p>'+instructions+'</p>'+(q.stage==='killer'?cardHtml(q.revealed[0],false):'')+'<div id="excelChoiceCards" style="display:flex;gap:8px;flex-wrap:wrap"></div><button id="excelChoiceConfirm" style="padding:12px;margin-top:16px">選択を確定</button></section>';
  const list = modal.querySelector('#excelChoiceCards');
  if (q.stage === 'conanGuess') {
    const input = document.createElement('input');
    input.type = 'text'; input.placeholder = 'カード名'; input.value = draft;
    input.readOnly=spectator;
    if(spectator) input.value=preview?.text ?? q.guess ?? '';
    input.setAttribute('aria-label','宣言するカード名');
    input.oninput = () => { if(spectator)return; window.DAISHUGO_ONLINE_ADAPTER?.publishConanPreview(q,input.value); modal.querySelector('#excelChoiceConfirm').disabled = !input.value.trim() || !canOperateEffect(q.owner); };
    const portrait=document.createElement('img');
    portrait.loading='eager';
    portrait.width=1000;portrait.height=666;
    portrait.src='./effects4/kogoro-sleeping.jpg';
    portrait.alt='うつむいて眠る毛利小五郎';
    const bubble=document.createElement('label');
    bubble.className='conan-bubble';
    bubble.textContent='犯人は・・・';
    bubble.appendChild(input);
    list.append(portrait,bubble);
    modal.querySelector('#excelChoiceConfirm').textContent='この名前で宣言する';
  }
  if (q.stage === 'wardView' && !cards.length) list.textContent = '手札は0枚です。';
  cards.forEach(c=>{
    if (q.stage === 'wardView') { list.insertAdjacentHTML('beforeend',cardHtml(c,false)); return; }
    const b=document.createElement('button'); b.type='button'; b.innerHTML=(targetStages.includes(q.stage)||q.stage==='killer'||q.stage==='libraVote')?escapeHtml(c.name):cardHtml(c,false);
    b.style.cssText='width:140px;border:3px solid '+(selection.includes(c.id)?'#ffd84d':'#53657b');
    b.disabled=spectator||!canOperateEffect(q.owner);
    b.onclick=()=>{ if(spectator||!canOperateEffect(q.owner))return; const next=selection.includes(c.id)?selection.filter(id=>id!==c.id):selection.length<q.max?[...selection,c.id]:selection;
      if(q.stage==='conanSecret') modal.privateSelection=next; else q.selected=next;
      if(q.stage==='conanTarget') window.DAISHUGO_ONLINE_ADAPTER?.publishConanPreview(q,next[0]??'');
      renderExcelChoice(); };
    list.appendChild(b);
  });
  const confirm=modal.querySelector('#excelChoiceConfirm');
  confirm.hidden=spectator;
  confirm.disabled=(q.stage==='conanGuess'&&!draft.trim())||spectator||!canOperateEffect(q.owner)||selection.length<q.min||selection.length>q.max;
  confirm.onclick=()=>{
    if (q.stage === 'conanSecret') q.selected = modal.privateSelection;
    if (q.stage === 'conanGuess') G.pendingExcelChoice.guess = list.querySelector('input').value;
    finishExcelChoice();
  };
}
function finishExcelChoice(cpu = false) {
  const q=G?.pendingExcelChoice;
  if(!q || (!cpu && !canOperateEffect(q.owner)))return;
  const p=G.players[q.owner], zone=['ironMan','frierenDestroy','cinnamonPlay','bocchiFlowDestroy'].includes(q.stage)?p.hand:q.stage==='timeStone'?p.grave:q.stage==='soulStone'?[...p.deck,...p.grave]:['magnetoMove','mindStone'].includes(q.stage)?G.field.map(x=>x.card):q.stage==='libraVote'?q.ids.map(id=>({id})):q.stage==='addedDestroy'||q.stage==='dragapultReturn'?p.hand:q.stage==='killer'?q.ids.map(id=>({id})):q.stage==='homuraReturn'?G.field.map(x=>x.card):q.stage==='ava'?p.hand:q.stage==='takemichi'?[...p.deck,...p.grave]:targetStages.includes(q.stage)?q.ids.map(id=>({id})):q.stage==='rufusDestroy'?q.revealed:['tanjiroHand','conanSecret','destroy','dragonDestroy','sazaeDestroy','captain','cerebroReturn'].includes(q.stage)?p.hand:p.deck;
  const ids=[...new Set(q.selected)];
  if(ids.length<q.min || ids.length>q.max || ids.some(id=>!q.ids.includes(id)||!zone.some(c=>c.id===id)))return;
  if(q.stage==='libraVote' && !libraAvailableWords().some(w=>w.id===ids[0]))return;
  if(q.stage==='conanSecret'&&!p.hand.some(c=>c.kind==='follower' && c.id===ids[0]))return;
  if(q.stage==='conanGuess'&&!q.guess?.trim())return;
  if(q.stage==='cerebroReturn'&&!cerebroReturnChoices(p,q.followerId).some(card=>card.id===ids[0]))return;
  if(q.stage==='cerebroSearch'&&ids.includes(q.returnedCardId))return;
  if(['oilSearch','cerebroSearch'].includes(q.stage)&&ids.some(id=>{const c=p.deck.find(x=>x.id===id);return !c||c.kind!=='follower'||c.number==='L';}))return;
  G.pendingExcelChoice=null;
  document.getElementById('excelChoiceModal')?.remove();
  if(q.stage==='bocchiFlowDestroy'){
    for(const id of ids)destroyHandCard(p,p.hand.find(c=>c.id===id),q.source,'6');
    delete G.flowResumeSeat;flow(q.flowPlayer);render();
    if(!cpu&&isCpuTurn()&&!hasPendingEffect())cpuLoop();
    return;
  }
  if(q.stage==='zenmaiDestroy') {
    const card=p.deck.find(c=>c.id===ids[0]);
    if(card && !isDestructionImmune(card) && !preventEndoDestruction(p,q.source,q.owner)) {
      p.deck=p.deck.filter(c=>c.id!==card.id);
      resetSunrakuEffect(card);p.grave.push(card);
      queueDestroyedTrigger(p,card,q.source,'4');
      log(q.source+'：山札の「'+card.name+'」を破壊しました。');
    }
    p.deck=shuffle(p.deck);
    const count=drawCards(p,2);
    log(q.source+'：山札を切り、'+count+'枚引きました。');
    if(!cpu){if(!hasPendingEffect())checkWinner();afterAction(q.owner);}
    return;
  }
  if(resolveDecemberChoice(q,ids,cpu)) { if(!cpu){if(!hasPendingEffect())checkWinner();afterAction(q.actor??q.owner);} return; }
  if(resolveAddedChoice(q,ids,cpu)) { if(!cpu){if(!hasPendingEffect())checkWinner();afterAction(q.actor??q.owner);} return; }
  if (cardChoiceHints[q.stage]) {
    const actor = q.actor ?? q.owner;
    if (q.stage === 'wardTarget') {
      beginExcelChoice({...q,target:Number(ids[0]),stage:'wardView',ids:[],min:0,max:0});
    } else if (q.stage === 'wardView') {
      resumeNewSpell(q);
    } else if (q.stage === 'conanTarget') {
      const target = Number(ids[0]);
      beginExcelChoice({...q,owner:target,target,stage:'conanSecret',ids:G.players[target].hand.filter(c=>c.kind==='follower').map(c=>c.id)});
    } else if (q.stage === 'conanSecret') {
      const secret = p.hand.find(c=>c.id===ids[0]).name;
      // A human opponent keeps their answer on their device until the declaration.
      const token = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
      const driver = activeHumanSeat();
      localStorage.setItem('daishugo.conan.'+token,secret);
      beginExcelChoice({actor,owner:actor,driver,token,target:q.target,source:q.source,stage:'conanGuess',ids:[],min:0,max:0});
    } else if (q.stage === 'conanGuess') {
      beginExcelChoice({...q,owner:q.driver,stage:'conanVerdict',ids:[],min:0,max:0});
    } else if (q.stage === 'conanVerdict') {
      const guess = q.guess.trim().normalize('NFKC');
      const answer = localStorage.getItem('daishugo.conan.'+q.token);
      const hit = answer?.normalize('NFKC') === guess;
      const p = G.players[actor];
      log('江戸川コナン：'+p.name+'は「'+guess+'」を宣言。'+(hit?'正解！':'不正解。'));
      G.pendingConanEntry={token:q.token,driver:q.driver,actor,miss:!hit};
      locked=true;
      G.actionLocked=true;
      if (hit) {
        addTitleProgress(actor,"conan_hit");
        drawCards(p,p.deck.length);
        const cards = p.hand.filter(c=>c.kind==='follower' && c.tribe==='英種族');
        applyNumberChange({source:q.source,value:7,priority:0,includeL:true,cardIds:cards.map(c=>c.id)});
        if(currentFieldState()!=='normal'){
          transitionFieldState('normal');
          log('江戸川コナン：場を通常状態に戻しました。');
        }
      }
    } else if (q.stage === 'tanjiroHand') {
      const card = p.hand.find(c=>c.id===ids[0]);
      const number = currentNumberLabel(card);
      if (destroyHandCard(p,card,q.source,'2')) {
        const deckIds = p.deck.filter(c=>c.kind==='follower' && currentNumberLabel(c)===number).map(c=>c.id);
        if (deckIds.length) beginExcelChoice({...q,handDestroyed:true,stage:'tanjiroDeck',ids:deckIds,min:0,max:Math.min(2,deckIds.length)});
        else p.deck = shuffle(p.deck);
      }
    } else if (q.stage === 'tanjiroDeck') {
      const chosen = p.deck.filter(c=>ids.includes(c.id)&&!isDestructionImmune(c));
      if(q.handDestroyed&&chosen.length===2)addTitleProgress(q.owner,'tanjiro_three');
      p.deck = shuffle(p.deck.filter(c=>!chosen.includes(c)));
      for (const card of chosen) { resetSunrakuEffect(card); p.grave.push(card);queueDestroyedTrigger(p,card,q.source,'2'); }
    }
    if (!cpu) { if (!hasPendingEffect()) checkWinner(); afterAction(actor); }
    return;
  }
  if(['moonDestroy','cerebroReturn','cerebroSearch','captain'].includes(q.stage)){
    if(q.stage==='moonDestroy'){
      const card=p.deck.find(x=>x.id===ids[0]);
      if(card&&!isDestructionImmune(card)&&!preventEndoDestruction(p,q.source,q.actor)){p.deck=p.deck.filter(x=>x.id!==card.id);resetSunrakuEffect(card);p.grave.push(card);log(p.name+'：満月で「'+card.name+'」を破壊しました。');}
      continueFullMoon(q);
    }else if(q.stage==='cerebroReturn'){
      const card=p.hand.find(x=>x.id===ids[0]), number=currentNumberLabel(card);
      log('セレブロ：'+p.name+'が「'+card.name+'」を公開して山札に戻しました。');
      p.hand=p.hand.filter(x=>x.id!==card.id);resetSunrakuEffect(card);p.deck.push(card);p.returnedHandRound=G.turn;
      collectEffectResults(true);recordNewCardReveal(q,card,'を公開して山札に戻した。');
      const choices=p.deck.filter(x=>x.id!==card.id&&x.kind==='follower'&&x.number!=='L'&&String(x.sunrakuOriginalNumber||x.number)===number);
      if(choices.length)beginExcelChoice({...q,returnedCardId:card.id,stage:'cerebroSearch',ids:choices.map(x=>x.id),min:1,max:1});
      else {p.deck=shuffle(p.deck);resumeNewSpell(q);}
    }else if(q.stage==='cerebroSearch'){
      const card=p.deck.find(x=>x.id===ids[0]);p.deck=shuffle(p.deck.filter(x=>x.id!==card.id));p.hand.push(card);
      log('セレブロ：'+p.name+'が「'+card.name+'」を公開して手札に加えました。');
      if(G.effectResultContext)G.effectResultContext.zones=resultZones();
      recordNewCardReveal(q,card,'を公開して手札に加えた。');resumeNewSpell(q);
    }else{
      G.captainQueue={owner:q.owner,ids:ids.map(id=>p.hand.find(x=>x.id===id)).sort((a,b)=>fieldNumber(b)-fieldNumber(a)).map(x=>x.id)};
      resumeCaptainQueue();
    }
    if(!cpu){if(!hasPendingEffect())checkWinner();afterAction(q.actor??q.owner);}
    return;
  } else if(q.stage==='homuraReturn') {
    const card=G.field.find(x=>x.card.id===q.ids[0])?.card;
    if(card){card.homuraFlowDecided=true;card.homuraReturn=ids.length>0;}
    if(card && ids.length){
      G.field=G.field.filter(x=>x.card.id!==card.id);
      delete card.homuraReturn;delete card.homuraFlowDecided;
      G.players[q.owner].hand.push(card);
      G.homuraRewindSerial=(G.homuraRewindSerial||0)+1;
      G.pendingHomuraRewind={id:String(G.matchId)+':'+G.homuraRewindSerial,driver:onlineMode?activeHumanSeat():q.owner,flowPlayer:q.flowPlayer,endsAt:Date.now()+5000};
      G.actionLocked=true;locked=true;render();return;
    }
    flow(q.flowPlayer);render();if(!cpu&&isCpuTurn()&&!hasPendingEffect())cpuLoop();return;
  } else if(q.stage==='ava') {
    const card=p.hand.find(x=>x.id===ids[0]);
    if(!card||card.kind!=='follower'||fieldNumber(card)>5||effectiveCost(card,p)>2)return;
    card.avaReturn=true;
    card.avaBlessedByAva=true;
    log('アヴァ：'+card.name+'をコストを払わず場に出しました。場が流れたら手札に戻します。');
    doPlay(q.owner,p.hand.findIndex(x=>x.id===card.id),null,true);
  } else if(q.stage==='takemichi') {
    const chosen=[...p.deck,...p.grave].find(x=>x.id===ids[0]);
    p.deck=shuffle(p.deck.filter(x=>x.id!==chosen.id));p.grave=p.grave.filter(x=>x.id!==chosen.id);p.hand.push(chosen);
    log('花垣武道：佐野万次郎を手札に加えました。');
  } else if(q.stage==='killer') {
    const top=p.deck[p.deck.length-1];
    if(top?.id===q.revealed[0].id && !(ids[0]==='destroy'&&isDestructionImmune(top))){p.deck.pop();if(ids[0]==='destroy'){resetSunrakuEffect(top);p.grave.push(top);}else p.hand.push(top);}
    collectEffectResults();G.effectResultContext=null;
    const spell=p.hand.find(x=>x.id===q.spellId);spell.excelResolved=true;
    doPlay(q.owner,p.hand.findIndex(x=>x.id===q.followerId),q.spellId);delete spell.excelResolved;
  } else if(q.stage==='rufusTarget') {
    const target=Number(ids[0]), op=G.players[target];
    const revealed=op.deck.slice(-3).reverse();
    log('ルーファウス：'+op.name+'の山札上から公開：'+(revealed.map(c=>c.name).join('、')||'カードなし'));
    if(revealed.length){
      beginExcelChoice({owner:q.owner,source:q.source,stage:'rufusDestroy',target,revealed,ids:revealed.map(c=>c.id),min:1,max:1});
      if(!cpu)render();
      return;
    }
  } else if(q.stage==='rufusDestroy') {
    const op=G.players[q.target], chosen=q.revealed.find(c=>c.id===ids[0]);
    G.rufusShot={sequence:G.effectSequence,at:Date.now(),cards:q.revealed.map(c=>({...c})),chosen:chosen.id};
    const prevented=isDestructionImmune(chosen)||preventEndoDestruction(op,q.source,q.owner);
    op.deck=op.deck.filter(c=>!q.ids.includes(c.id));
    if(!prevented){resetSunrakuEffect(chosen);op.grave.push(chosen);queueDestroyedTrigger(op,chosen,q.source,'5');}
    op.deck.unshift(...shuffle(q.revealed.filter(c=>prevented||c.id!==chosen.id)));
    log('ルーファウス：'+(prevented?'破壊は無効になり、公開したカードを':'選んだカードを破壊し、残りを')+'ランダムに山札の下へ戻しました。');
  } else if(q.stage==='sazaeDestroy') {
    if(destroyHandCard(p,p.hand.find(c=>c.id===ids[0]),q.source,'1')) {
      const count=drawCards(p,2);log(q.source+'：山札から'+count+'枚引きました。');
    }
  } else if(q.stage==='dragonDestroy') {
    ids.forEach(id=>destroyHandCard(p,p.hand.find(c=>c.id===id),q.source,'6'));
  } else if(q.stage==='destroy') {
    const destroyed=ids.filter(id=>destroyHandCard(p,p.hand.find(c=>c.id===id),q.source,'L')).length;
    const candidates=p.deck.filter(c=>c.kind==='follower'&&c.tribe==='魔種族');
    const count=Math.min(destroyed,candidates.length);
    if(count) {
      beginExcelChoice({owner:q.owner,source:q.source,stage:'search',ids:candidates.map(c=>c.id),min:count,max:count});
      if(!cpu)render();
      return;
    }
    p.deck=shuffle(p.deck);
  } else {
    const chosen=ids.map(id=>p.deck.find(c=>c.id===id));
    p.deck=p.deck.filter(c=>!ids.includes(c.id)); p.hand.push(...chosen);
    if(q.source==='ティンカーベル'&&chosen.length)addTitleProgress(q.owner,'tinkerbell_search');
    if(q.stage!=='phone')p.deck=shuffle(p.deck);
    log(q.source+'：'+chosen.map(c=>'「'+c.name+'」').join('、')+'を手札に加えました。');
    if(q.stage==='phone'||q.stage==='oilSearch') {
      collectEffectResults();G.effectResultContext=null;
      const spell=p.hand.find(c=>c.id===q.spellId);
      spell.excelResolved=true;
      doPlay(q.owner,p.hand.findIndex(c=>c.id===q.followerId),q.spellId);
      delete spell.excelResolved;
      if(q.stage==='oilSearch'){const follower=[...p.hand,...G.field.map(e=>e.card)].find(c=>c.id===q.followerId);if(follower)delete follower.oilReservedCost;}
    }
  }
  if(!cpu) { if(!hasPendingEffect())checkWinner(); afterAction(q.owner); }
}
function tomodachiCanActivate() {
  return G.players.reduce((n,p)=>n+p.grave.filter(c=>c.kind==='follower'&&c.number==='L').length,0)===6;
}
function luxordCanActivate(pi) {
  return !(G.players[pi].playedLRounds || []).includes(G.turn - 1);
}
function luxordTargetCount() {
  return G.players.reduce((n, p) => n + p.hand.filter(c => c.kind === 'follower' && c.number === 'L').length + p.deck.filter(c => c.kind === 'follower' && c.number === 'L').length, 0);
}
function resolveExcelFanfare(pi,c) {
  const p=G.players[pi];
  if(resolveDecemberFanfare(pi,c))return true;
  switch(c.name) {
    case 'サタン': {
      const targets=[];
      G.players.forEach((op,seat)=>{if(seat===pi)return;const cards=op.hand.filter(x=>x.kind==='follower'&&x.number!=='L');if(cards.length)targets.push({seat,id:cards[Math.floor(Math.random()*cards.length)].id});});
      G.pendingSatanEntry={id:G.matchId+':satan:'+G.effectSequence+':'+c.id,owner:pi,driver:activeHumanSeat(),cardId:c.id,targets,endsAt:Date.now()+4000};
      locked=true;G.actionLocked=true;render();return true;
    }

    case '竈門炭治郎': {
      const cards = p.hand.filter(x => x.kind === 'follower' && ['1','2'].includes(currentNumberLabel(x)));
      if(cards.length){
        const endsAt=Date.now()+4000;
        G.pendingTanjiroEntry={id:[G.matchId,c.id,endsAt].join(':'),owner:pi,driver:activeHumanSeat(),endsAt,ids:cards.map(x=>x.id)};
        locked=true;
        G.actionLocked=true;
        render();
      }
      return true;
    }
    case '江戸川コナン': {
      const ids = G.players.map((_,i)=>String(i)).filter(id=>Number(id)!==pi && G.players[id].hand.some(c=>c.kind==='follower'));
      if (ids.length) beginExcelChoice({actor:pi,owner:pi,source:c.name,stage:'conanTarget',token:c.id+'-'+G.effectSequence,ids,min:1,max:1});
      return true;
    }
    case 'ガス人間':
      destroyGasTop(p,pi);
      (G.gasEffects ||= []).push({owner:pi,remaining:3});
      return true;
    case 'ぜんまいざむらい': {
      if(p.returnedHandRound!==G.turn || !p.deck.length)return true;
      const endsAt=Date.now()+6500;
      G.pendingZenmaiEntry={owner:pi,driver:activeHumanSeat(),endsAt,id:[G.matchId,c.id,endsAt].join(':')};
      locked=true;
      G.actionLocked=true;
      render();
      return true;
    }
    case 'さくらももこ': {
      const choices=p.deck.filter(x=>x.kind==='follower'&&Number(x.sunrakuOriginalNumber||x.number)<=2);
      if(choices.length)beginExcelChoice({owner:pi,source:c.name,stage:'search',ids:choices.map(x=>x.id),min:1,max:1});
      else p.deck=shuffle(p.deck);return true;
    }
    case 'マリオ':return true;
    case 'ゾロリ': {
      if (!G.field.length || G.field[0].card.id === c.id) return true;
      const bottom=G.field.shift();
      if(bottom){resetSunrakuEffect(bottom.card);G.players[bottom.player].hand.push(bottom.card);log('ゾロリ：'+bottom.card.name+'を'+G.players[bottom.player].name+'の手札に戻しました。');}
      return true;
    }
    case 'キャプテン・アメリカ': {
      const choices=p.hand.filter(x=>x.kind==='follower'&&x.tribe==='英種族'&&effectiveCost(x,p)<=1&&!isNumberForbidden(x));
      const endsAt=Date.now()+3000;
      G.pendingCaptainEntry={owner:pi,driver:activeHumanSeat(),endsAt,id:[G.matchId,c.id,endsAt].join(':'),ids:choices.map(x=>x.id)};
      locked=true;
      G.actionLocked=true;
      render();
      return true;
    }
    case 'バロン・サメディ': {
      const at=G.field.findIndex(x=>x.card.id===c.id);
      const bonus=G.field.slice(0,Math.max(0,at)).filter(x=>x.card.kind==='follower').length*2000;
      c.bp+=bonus;c.baronBonus=(c.baronBonus||0)+bonus;log('バロン・サメディ：BPを'+bonus+'追加しました。');return true;
    }
    case 'オーマジオウ':
      G.players.forEach(op=>{if(op.evenPlayedRound===G.turn)op.forcedPassRound=G.turn+1;});
      log('オーマジオウ：この番に偶数のフォロワーを出したプレイヤーは次の番、場が流れるまでパスになります。');return true;
    case 'サイタマ':
      flow(pi);G.flowResumeSeat=G.current;return true;
    case 'アルセウス': {
      const pool=DATA.catalog.filter(x=>ONLINE_IMPLEMENTED_NAMES.has(x.name)&&x.name!==bodyName&&!EXODIA_PARTS.includes(x.name));
      let transformed=0;
      p.deck=p.deck.map((old,i)=>{
        const choices=pool.filter(x=>x.kind===old.kind&&(x.kind==='spell'||String(x.number)===String(old.number)));
        if(!choices.length)return old;
        const card=cloneCard(choices[Math.floor(Math.random()*choices.length)],'arceus-'+G.turn+'-'+pi+'-'+i);
        if(card.name!==old.name)transformed++;
        card.transformedBy='アルセウス';card.transformedFrom=old.name;
        card.originHistory=[...(old.originHistory||[])];recordCardOrigin(card,'アルセウス',old.name+'から変化');
        if(card.kind==='follower'){card.cost=Math.max(0,Number(card.cost)-1);card.arceusDiscount=true;}
        return card;
      });
      addTitleProgress(pi,'arceus_transform',transformed);
      log('アルセウス：山札を数字別・スペルの枚数を維持してランダムに変化させ、変化したフォロワーのコストを1下げました。');return true;
    }
    case 'スヌーピー':
    case '花垣武道':
    case 'アヴァ': {
      const choices=c.name==='スヌーピー'?p.deck.filter(x=>x.kind==='follower'&&Number(x.cost)===0):c.name==='花垣武道'?[...p.deck,...p.grave].filter(x=>x.name==='佐野万次郎'):p.hand.filter(x=>isAvaTarget(x,p));
      if(choices.length)beginExcelChoice({owner:pi,source:c.name,stage:c.name==='アヴァ'?'ava':c.name==='花垣武道'?'takemichi':'search',ids:choices.map(x=>x.id),min:1,max:1});
      else if(c.name!=='アヴァ')p.deck=shuffle(p.deck);
      return true;
    }
    case '佐野万次郎':
      transitionFieldState('conflict');
      if(G.conflict)(G.sanoConflictActivatedBy ||= {})[pi]=true;
      log('佐野万次郎：場を'+(G.conflict?'抗争状態（BPのみで比較）':'通常状態')+'にしました。');
      // セリフ再生中のみ番を停止する。BGM本編は操作を再開してから流す。
      locked=true;
      G.actionLocked=true;
      window.startSanoEntry?.(pi);
      return true;
    case 'ドクタードゥーム':
      drawCards(p,1);
      if (!p.deck.length) {
        log('ドクタードゥーム：山札が0枚のため、数字変更は発動しません。');
        return true;
      }
      // Excel原文：自分の山札・場・墓地にあるフォロワーのみ（L以外）。
      // 発動時の対象カードIDを記録して永続適用し、手札と相手のカードは対象外とする。
      const doomTargets=[
        ...p.deck,
        ...p.grave,
        ...G.field.filter(entry=>entry.player===pi).map(entry=>entry.card),
      ].filter(card=>card && card.kind==='follower' && String(card.number)!=='L');
      const doomBefore=new Map(doomTargets.map(card=>[card.id,fieldNumber(card)]));
      applyNumberChange({source:c.name,value:4,priority:2,cardIds:[...new Set(doomTargets.map(card=>card.id))]});
      if(p.doomAI)p.doomResolved=true;
      addTitleProgress(pi,"doom_changed",[...new Map(doomTargets.map(card=>[card.id,card])).values()].filter(card=>doomBefore.get(card.id)!==4&&fieldNumber(card)===4).length);
      log('ドクタードゥーム：1枚ドロー。発動時に自分の山札・場・墓地にあるフォロワー（L以外）の数字を永続で4にしました（優先度+2）。');
      return true;
    case '夜神月':
      G.pendingDeathNote={owner:pi};
      if(!p.human){
        const pool=DATA.catalog.filter(x=>x.kind==='follower'&&x.name!=='夜神月'&&ONLINE_IMPLEMENTED_NAMES.has(x.name)&&!p.hand.some(h=>h.name===x.name));
        G.pendingDeathNote.cpuName=(p.doomAI && notePrediction(pi,p,pool)) || pool[Math.floor(Math.random()*pool.length)]?.name||'ゴブリン';
      }
      renderDeathNote();
      return true;
    case '封印されしエクゾディア':
      if(canWinWithExodia(p)){G.exodiaVictoryOwner=pi;recordFollowerEffect(pi,c.name);log('封印されしエクゾディア：特殊勝利条件を満たしました。');}
      else log('封印されしエクゾディア：墓地の封印パーツ4種、数字7・Lが0枚の条件を満たしていません。');
      return true;
    case 'フグ田サザエ': {
      const choices=p.hand.filter(x=>x.kind==='follower'&&Number(x.cost)===3);
      if(choices.length){
        G.sazaeSoundCount=(G.sazaeSoundCount||0)+1;
        beginExcelChoice({owner:pi,source:c.name,stage:'sazaeDestroy',ids:choices.map(x=>x.id),min:1,max:1});
      }
      else log('フグ田サザエ：手札にコスト3のフォロワーがないため、カードは引きません。');
      return true;
    }
    case 'ハウル': {
      const at=G.field.findIndex(x=>x.card.id===c.id), below=G.field[at-1]?.card;
      if(below?.tribe==='魔種族')drawCards(p,2);
      return true;
    }
    case '金木研': {
      const at=G.field.findIndex(x=>x.card.id===c.id), below=G.field[at-1]?.card;
      if(below)drawCards(p,Number(below.cost)||0);
      return true;
    }
    case 'マガイマガド': {
      const choices=p.hand.filter(x=>x.kind==='follower'&&x.tribe==='龍種族');
      if(choices.length)beginExcelChoice({owner:pi,source:c.name,stage:'dragonDestroy',ids:choices.map(x=>x.id),min:1,max:1});
      return true;
    }
    case 'ルーファウス':
      beginExcelChoice({owner:pi,source:c.name,stage:'rufusTarget',ids:G.players.map((_,i)=>String(i)).filter(i=>Number(i)!==pi),min:1,max:1});
      return true;
    case 'ルクソード':
      if(luxordCanActivate(pi)) {
        G.players.forEach(op=>{
          op.hand.filter(x=>x.kind==='follower'&&x.number==='L').forEach(x=>destroyHandCard(op,x,c.name,c.number));
          const doomed=op.deck.filter(x=>x.kind==='follower'&&x.number==='L');
          if(doomed.length && !preventEndoDestruction(op,c.name,pi)){op.deck=op.deck.filter(x=>!doomed.includes(x)); op.grave.push(...doomed);doomed.forEach(x=>queueDestroyedTrigger(op,x,c.name,c.number));}
        });
        log('ルクソード：全員の手札・山札のLフォロワーを破壊しました。');
      } else log('ルクソード：前の番にLを出していたため効果は発動しません。');
      return true;
    case 'リオレウス': {
      const choices=p.deck.filter(x=>x.kind==='follower'&&x.tribe==='龍種族'&&fieldNumber(x)<=5);
      if(choices.length)beginExcelChoice({owner:pi,source:c.name,stage:'search',ids:choices.map(x=>x.id),min:1,max:1});
      else { p.deck=shuffle(p.deck); log('リオレウス：山札に対象がありません。'); }
      return true;
    }
    case 'ヨッシー':
      if(!c.yoshiBoost && G.field.some(x=>x.card.id===c.id)) { c.bp+=6000; c.yoshiBoost=true; }
      log('ヨッシー：場にある間BPを6000上げます。'); return true;
    case '大魔王ゾーマ':
      if(p.doomAI)p.zomaPlayed=true;
      [...p.hand,...p.deck].filter(x=>x.kind==='follower'&&x.number!=='L').forEach(x=>{x.zomaBonus=(x.zomaBonus||0)+(x.tribe==='魔種族'?2:-2);});
      log('大魔王ゾーマ：自分の手札・山札の魔種族は数字+2、それ以外は-2。'); return true;
    case 'ともだち':
      if(tomodachiCanActivate()) {
        recordFollowerEffect(pi,c.name);
        transitionFieldState('revolution');
        if(G.revolution)addTitleProgress(pi,"tomodachi_revolt");
        log('ともだち：全員の墓地にLが合計6枚あるため'+(G.revolution?'革命状態':'通常状態')+'にしました。');
      } else log('ともだち：墓地のLが合計6枚ではないため効果は発動しません。');
      return true;
    case 'アルティメットまどか': {
      const choices=p.hand.filter(x=>x.kind==='follower'&&x.tribe==='魔種族');
      if(choices.length)beginExcelChoice({owner:pi,source:c.name,stage:'destroy',ids:choices.map(x=>x.id),min:0,max:Math.min(2,choices.length)});
      else p.deck=shuffle(p.deck);
      return true;
    }
  }
  return false;
}

function availableCost(p, spell=null){
 spell=spell||p.hand.find(c=>c.id===selectedSpell);
 return spell?.name==='ハッスルねじ' && (p.turnVisits||1)>=3 ? Math.min(p.masterCost?4:3,p.cost+3) : p.cost;
}
document.getElementById('cpuDifficulty').value=cpuDifficulty;
let classicDraft=[], classicKey='';
function renderClassicPicker(){
 const seat=activeHumanSeat(), p=G?.players[seat];
 const kind=G?.pendingNeku&&!G.nekuConfirmed?.[seat]?'ネク':isLocalTurn()&&G?.pendingAruru?'アルル':isLocalTurn()&&G?.pendingHulk&&!G.hulkResolved?'ハルク':isLocalTurn()&&G?.pendingGodzilla&&!G.godzillaResolved?'ゴジラ':isLocalTurn()&&G?.pendingGuri?'ぐり':isLocalTurn()&&G?.pendingGura?'ぐら':isLocalTurn()&&pendingSuperMushroom?'スーパーキノコ':null;
 let modal=document.getElementById('classicPicker');
 if(!kind){modal?.remove();classicKey='';return;}
 const key=(G.effectSequence||0)+kind+seat;
 if(key!==classicKey){classicDraft=[];classicKey=key;}
 if(!modal){modal=document.createElement('div');modal.id='classicPicker';document.body.appendChild(modal);}
 modal.style.cssText='position:fixed;inset:0;z-index:5100;background:#000d;display:flex;align-items:center;justify-content:center;padding:14px';
 modal.innerHTML='<section style="background:#172231;color:white;padding:20px;max-height:85vh;overflow:auto;max-width:900px"><h2>'+kind+'：破壊するカードを選択</h2><p>カードを選び、確定してください。確定前は選び直せます。</p><div id="classicCards" style="display:flex;flex-wrap:wrap;gap:8px"></div><button id="classicConfirm">選択を確定</button></section>';
 p.hand.filter(c=>kind==='ゴジラ'?c.kind==='follower'&&fieldNumber(c)>=5:kind==='ぐり'?c.name==='ぐら':kind==='ぐら'?c.name==='ぐり':kind==='スーパーキノコ'?![pendingSuperMushroom.followerId,pendingSuperMushroom.spellId].includes(c.id):kind!=='アルル'||c.kind==='follower').forEach(c=>{
 const b=document.createElement('button');b.innerHTML=cardHtml(c,false);b.style.cssText='width:140px;border:3px solid '+(classicDraft.includes(c.id)?'#ffd84d':'#53657b');
 b.onclick=()=>{if(!canOperateEffect(seat))return; if(classicDraft.includes(c.id))classicDraft=classicDraft.filter(id=>id!==c.id);else if(kind!=='アルル')classicDraft=[c.id];else if(classicDraft.length<2&&(!classicDraft.length||currentNumberLabel(p.hand.find(x=>x.id===classicDraft[0]))===currentNumberLabel(c)))classicDraft.push(c.id);renderClassicPicker();};modal.querySelector('#classicCards').appendChild(b);
 });
 if(kind==='ゴジラ'){
   const skip=document.createElement('button');skip.id='classicGodzillaSkip';skip.textContent='破壊しない';
   skip.disabled=!canOperateEffect(seat);
   skip.onclick=()=>{if(!canOperateEffect(seat))return;document.getElementById('godzillaSkipBtn').onclick();};
   modal.querySelector('section').appendChild(skip);
 }
 const btn=modal.querySelector('#classicConfirm');btn.disabled=!canOperateEffect(seat)||classicDraft.length!==(kind==='アルル'?2:p.hand.length?1:0);
 btn.onclick=()=>{if(btn.disabled||!canOperateEffect(seat))return;const ids=[...classicDraft];modal.remove();
 if(['ゴジラ','ぐり','ぐら','スーパーキノコ'].includes(kind)){selectCard(ids[0]);if(kind==='ゴジラ')document.getElementById('effectDoneBtn').onclick();return;}
 if(kind==='ネク')G.nekuSelections[seat]=ids[0]||null;
 if(kind==='アルル')G.aruruSelections=ids;
 if(kind==='ハルク'){destroyHandCard(p,p.hand.find(c=>c.id===ids[0]),'ハルク','4');G.hulkResolved=true;}
 document.getElementById('effectDoneBtn').onclick();};
}


function followerEffectSnapshot(){
  const card=c=>[c.id,c.number,c.bp,c.cost,c.tribe,c.zomaBonus||0,c.bigLightBoost||false];
  const flags=['numberChanges','revolution','conflict','sherryRestoreRevolution','sherryRestoreConflict','forbiddenNumber','forbiddenNumbers','gabrielPendingOwner','newWordPendingOwner','makimaPending','gabrielBuffOwner','newWordBuffOwner','makimaActive'];
  return JSON.stringify({players:G.players.map(p=>({hand:p.hand.map(card),deck:p.deck.map(card),grave:p.grave.map(card),cost:p.cost})),field:G.field.map(x=>[x.player,card(x.card)]),flags:flags.map(k=>G[k]??null)});
}
function beginFollowerEffect(owner,c){
  collectEffectResults();
  startEffectResults(owner,c.name);
  G.titleEffectPending={owner,name:c.name,before:followerEffectSnapshot()};
}
function recordFollowerEffect(owner,name){
  if(!G||owner<0||!name)return;
  G.titleComboBySeat=G.titleComboBySeat||{};
  const q=G.titleComboBySeat[owner]||(G.titleComboBySeat[owner]={names:[],awarded:false});
  if(!q.names.includes(name))q.names.push(name);
  if(q.names.length>=5&&!q.awarded){q.awarded=true;addTitleProgress(owner,'ultimate_combo');}
}
function finishFollowerEffect(){
  collectEffectResults();
  const q=G?.titleEffectPending;if(!q)return;
  if(q.before!==followerEffectSnapshot())recordFollowerEffect(q.owner,q.name);
  if(!locked&&!hasPendingEffect())G.titleEffectPending=null;
}

function addTitleProgress(owner,key,amount=1){
 amount=Math.max(0,Math.floor(Number(amount)||0));if(!amount)return;
 if(!G || owner<0)return;
 if(!onlineMode){if(owner===0)G.titleMatchProgress[key]=(G.titleMatchProgress[key]||0)+amount;return;}
 G.titleBySeat=G.titleBySeat||{};
 const stats=G.titleBySeat[owner]||(G.titleBySeat[owner]={});stats[key]=(stats[key]||0)+amount;
}
function commitOnlineTitles(){
 if(!G?.winner || !G.matchId || activeHumanSeat()<0)return;
 const key='daishugo.titleCommitted.'+G.matchId+'.'+activeHumanSeat();
 if(localStorage.getItem(key))return;
 const stats=loadTitleStats(),add=G.titleBySeat?.[activeHumanSeat()]||{};
 for(const [k,v] of Object.entries(add))if(k!=='com_normal_win')stats[k]=(stats[k]||0)+v;
 applyVictoryTitleStats(stats,activeHumanSeat(),true);
 localStorage.setItem(DAISHUGO_TITLE_STATS_KEY,JSON.stringify(stats));localStorage.setItem(key,'1');window.DAISHUGO_SHOP?.refresh();
}

// One-shot character BGM: newer card audio takes priority.
// When a character theme ends, return to the ordinary match BGM, never another character theme.
let zomaBgmSession = null;
function safeZomaPlay(audio) {
  if(entryBgmPause)return;
  if(["gameBgm1","gameBgm2"].includes(audio.id))stabilizeBgmPlayback(audio);
  try { const p=audio.play(); if(p?.catch)p.catch(()=>{}); } catch(e) {}
}
function cancelZomaBgm() {
  const session=zomaBgmSession;
  zomaBgmSession=null;
  if(session){
    session.dispose?.();
    session.audio.onended=null;
    session.audio.onerror=null;
    session.audio.pause();
  }
}
function startCharacterBgm(source,options={}){
  const old=zomaBgmSession;
  // Only one character theme may play at a time. The normal match BGM
  // remains paused in the background until the current theme finishes.
  if(old){
    zomaBgmSession=null;
    old.dispose?.();
    old.audio.onended=null;old.audio.onerror=null;old.audio.pause();
  }
  ['gameBgm1','gameBgm2'].forEach(id=>document.getElementById(id)?.pause());
  const audio=options.preloadedAudio || new Audio(options.introSource||source);
  window.DAISHUGO_AUDIO?.buffer(audio);
  if(audio.dataset)audio.dataset.channel=options.introSource?'voice':'battle';
  audio.loop=false;audio.preload='auto';
  if(options.introOffset>0){try{audio.currentTime=options.introOffset;}catch{}}
  if(options.introSource)audio.volume=1;else applyCharacterBgmMobileVolume(audio,options.baseVolume??0.7);
  const session={audio,source,stage:options.introSource?'intro':'song'};
  zomaBgmSession=session;
  let introTimer=null,disposed=false,stage=options.introSource?'intro':'song';
  const dispose=()=>{
    if(disposed)return;
    disposed=true;
    if(introTimer!==null){clearTimeout(introTimer);introTimer=null;}
    options.cleanup?.();
  };
  session.dispose=dispose;
  const finish=()=>{
    if(zomaBgmSession!==session)return;
    dispose();
    session.audio.pause();session.audio.onended=null;session.audio.onerror=null;
    zomaBgmSession=null;
    if(!G || G.winner)return;
    if(!gameBgmEnabled)return;
    // Never reinstate Zoma, Sano, Tomodachi or any other old
    // character track. Restore only the appropriate normal battle BGM.
    const normalTrack = G.players?.some(p => Array.isArray(p.deck) && p.deck.length === 0) ? 2 : 1;
    playGameBgm(normalTrack);
  };
  const beginSong=()=>{
    if(zomaBgmSession!==session || stage!=='intro')return;
    if(entryBgmPause){introTimer=setTimeout(beginSong,100);return;}
    stage='song';
    session.stage='song';
    if(introTimer!==null){clearTimeout(introTimer);introTimer=null;}
    audio.onended=null;audio.onerror=null;audio.pause();
    options.introFinished?.();
    if(zomaBgmSession!==session)return;
    const music=options.songAudio || new Audio(source);window.DAISHUGO_AUDIO?.buffer(music);music.loop=false;music.preload='auto';
    if(music.dataset)music.dataset.channel="battle";
    applyCharacterBgmMobileVolume(music,options.baseVolume??0.7);
    session.audio=music;
    music.onended=finish;music.onerror=finish;
    if(!gameBgmEnabled){finish();return;}
    try{const promise=music.play();if(promise?.catch)promise.catch(finish);}catch(e){finish();}
  };
  if(options.introSource){
    // An explicitly fixed introduction duration does not end early if the voice is short.
    audio.onended=options.introDurationMs?null:beginSong;audio.onerror=options.introDurationMs?null:beginSong;
    introTimer=setTimeout(beginSong,options.introDurationMs||options.introMaxMs||8100);
    try{const promise=audio.play();if(promise?.catch)promise.catch(()=>{if(!options.introDurationMs)beginSong();});}catch(e){if(!options.introDurationMs)beginSong();}
  }else{
    audio.onended=finish;audio.onerror=finish;
    if(Number.isFinite(options.resumeAt) && options.resumeAt>0){try{audio.currentTime=options.resumeAt;}catch(e){}}
    if(gameBgmEnabled)safeZomaPlay(audio);
  }
  return session;
}
window.startZomaBgm=preloadedAudio=>startCharacterBgm('./effects4/zoma-bgm.mp3',{preloadedAudio});
window.startTomodachiBgm=options=>startCharacterBgm('./effects4/tomodachi-bgm.mp3',options);
window.startSanoEntry=(owner)=>{
  const hide=window.showSanoEntryImage?.();
  // 他のオンライン席では画像・音だけを再生。対戦状態は操作権限のある席が進める。
  const authoritative=Number.isInteger(owner) && !!G?.players?.[owner];
  const matchId=G?.matchId;
  const effectSequence=G?.effectSequence;
  let completed=false;
  const finishIntro=()=>{
    hide?.();
    if(!authoritative || completed)return;
    completed=true;
    if(!G || G.matchId!==matchId || G.effectSequence!==effectSequence || G.winner)return;
    if(!G.actionLocked)return;
    locked=false;
    G.actionLocked=false;
    afterAction(owner);
    notifyGameChanged();
  };
  const song=new Audio('./effects4/sano-white-noise.mp3');
  song.preload='auto';
  song.load?.();
  startCharacterBgm('./effects4/sano-white-noise.mp3',{
    songAudio:song,
    introSource:'./effects4/sano-inaiyona.mp3',
    introFinished:finishIntro,cleanup:hide,introDurationMs:8000
  });
};

let lastConanToken=null;
function syncConanEntry(){
  const event=G?.pendingConanEntry;
  if (!event || lastConanToken===event.token) return;
  lastConanToken=event.token;
  const overlay=document.createElement('div');
  overlay.className=event.miss?'conan-miss':'conan-correct';
  overlay.setAttribute('role','status');
  const image=document.createElement('img');
  image.src=event.miss?'./effects2/assets/conan-miss.png':'./effects2/assets/conan-correct.jpg';
  image.alt=event.miss?'不正解！ 江戸川コナン「あれれ～」':'正解！ 江戸川コナン「真実はいつもひとつ」';
  overlay.appendChild(image);
  document.body.appendChild(overlay);
  function resume(){
    if (G?.pendingConanEntry?.token!==event.token || (onlineMode && activeHumanSeat()!==event.driver)) return;
    if (!canOperateEffect(event.driver)) { setTimeout(resume,80); return; }
    delete G.pendingConanEntry;
    G.actionLocked=false;
    locked=false;
    afterAction(event.actor);
  }
  // Give a newly fetched result image time to paint even when audio ends or fails immediately.
  let showingSince=0;
  image.addEventListener('load',()=>{showingSince=Date.now();},{once:true});
  if(image.complete && image.naturalWidth)showingSince=Date.now();
  const deadlineAt=Date.now()+3000;
  let closing=false;
  function closeImage(){
    if(closing)return;
    closing=true;
    function close(){
      if(G?.pendingConanEntry?.token!==event.token){overlay.remove();return;}
      const left=Math.min(deadlineAt-Date.now(),showingSince?1000-(Date.now()-showingSince):80);
      if(left>0){setTimeout(close,left);return;}
      overlay.remove();
      resume();
    }
    close();
  }
  if(event.miss){
    const voice=new Audio('./effects2/assets/conan-miss.mp3');
    function finish(){
      clearTimeout(deadline);
      voice.onended=null;
      voice.pause();
      closeImage();
    }
    // Release the turn even when the browser cannot start audio.
    const deadline=setTimeout(finish,3000);
    voice.onended=finish;
    try{voice.play()?.catch(()=>{});}catch{}
    return;
  }
  startCharacterBgm('./effects2/assets/conan-theme.mp3',{
    introSource:'./effects2/assets/conan-voice.m4a',
    introMaxMs:9000,
    introFinished:closeImage,
    cleanup:closeImage
  });
}

function matchTurnOrder(){
 const order=G?.turnOrder;
 return order?.length===G.players.length&&new Set(order).size===G.players.length&&order.every(i=>Number.isInteger(i)&&i>=0&&i<G.players.length)?order:G.players.map((_,i)=>i);
}
function nextTurnSeat(seat){const order=matchTurnOrder();return order[(order.indexOf(seat)+1)%order.length];}
function turnDistance(seat,from){const order=matchTurnOrder();return (order.indexOf(seat)-order.indexOf(from)+order.length)%order.length;}

// Sound-only effect: shared counter reaches every seat without locking gameplay.
let followerVoiceMatch=null;
const voiceCounts=new Map();
function syncFollowerVoices(){
  if(!G)return;
  const newMatch=followerVoiceMatch!==G.matchId;
  followerVoiceMatch=G.matchId;
  for(const [key,file] of [['bellAngelSoundCount','./effects2/assets/bell-angel.m4a'],['sazaeSoundCount','./effects4/sazae-voice.mp3']]){
    const count=G[key]||0;
    const seen=voiceCounts.get(key)||0;
    if(!newMatch && count<=seen)continue;
    voiceCounts.set(key,count);
    if(newMatch)continue;
    for(let i=seen;i<count;i++){
      try{
        const voice=new Audio(file);
        voice.play()?.catch(()=>{});
      }catch{} // Audio availability must never interrupt card resolution.
    }
  }
}

// The notebook is owner-editable; only the confirmed, exact name enters game state.
function renderDeathNote(){
  scheduleCpuDeathNote();
  const q=G?.pendingDeathNote;let modal=document.getElementById('deathNoteModal');
  if(!q){modal?.remove();return;}
  const owner=q.owner===activeHumanSeat();
  if(!modal){
    modal=document.createElement('div');modal.id='deathNoteModal';modal.className='death-note-overlay';
    modal.innerHTML='<section class="death-note-book" role="dialog" aria-modal="true" aria-labelledby="deathNoteTitle"><h2 id="deathNoteTitle">DEATH NOTE</h2><p id="deathNoteGuide"></p><label for="deathNoteName">フォロワーの名前</label><input id="deathNoteName" maxlength="120" autocomplete="off" spellcheck="false" placeholder="名前をここに記す"><p class="death-note-help">入力した名前と完全に一致するフォロワーを、全員の手札・山札から破壊します。「夜神月」は宣言できません。</p><button id="deathNoteConfirm" type="button">この名前を確定する</button><p id="deathNoteError" role="status"></p></section>';
    document.body.appendChild(modal);
    modal.querySelector('#deathNoteConfirm').onclick=()=>resolveDeathNote(modal.querySelector('#deathNoteName').value);
    modal.querySelector('#deathNoteName').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)resolveDeathNote(e.target.value);});
    modal.querySelector('#deathNoteName').addEventListener('input',e=>{
      if(G?.pendingDeathNote?.owner!==activeHumanSeat()||!G.players[activeHumanSeat()]?.human)return;
      window.DAISHUGO_ONLINE_ADAPTER?.publishDeathNoteDraft?.(e.target.value,G.pendingDeathNote.owner);
    });
  }
  const editable=owner && G.players[q.owner]?.human && canOperateEffect(q.owner);
  modal.querySelector('#deathNoteGuide').textContent=editable?'名前を1つ記してください。':G.players[q.owner].name+'が名前を記しています…';
  const input=modal.querySelector('#deathNoteName');
  input.readOnly=!editable;
  input.placeholder=editable?'名前をここに記す':'記入中…';
  if(!editable)input.value=String(q.draft??window.DAISHUGO_DEATH_NOTE_DRAFT??'');
  modal.querySelector('#deathNoteConfirm').disabled=!editable;
}
window.DAISHUGO_SHOW_DEATH_NOTE_DRAFT=function(text){
  window.DAISHUGO_DEATH_NOTE_DRAFT=String(text||'');
  const input=document.querySelector('#deathNoteModal #deathNoteName');
  if(input&&input.readOnly)input.value=window.DAISHUGO_DEATH_NOTE_DRAFT;
};
function resolveDeathNote(name,cpu=false){
  const q=G?.pendingDeathNote;
  if(!q||(!cpu&&(q.owner!==activeHumanSeat()||!canOperateEffect(q.owner))))return false;
  if(typeof name!=='string'||!name.trim()||name.length>120){
    const error=document.getElementById('deathNoteError');if(error)error.textContent='フォロワーの名前を入力してください。';return false;
  }
  if(name.trim()==='夜神月'){
    const error=document.getElementById('deathNoteError');if(error)error.textContent='「夜神月」は宣言できません。別の名前を入力してください。';return false;
  }
  // Snapshot all targets before any Bell Angel draw/replacement effect resolves.
  const targets=G.players.map(p=>({p,hand:p.hand.filter(c=>c.kind==='follower'&&c.name===name&&!isDestructionImmune(c)),deck:p.deck.filter(c=>c.kind==='follower'&&c.name===name&&!isDestructionImmune(c))}));
  let destroyedCount=0;
  for(const {p,hand,deck} of targets){
    if(!hand.length&&!deck.length)continue;
    if(preventEndoDestruction(p,'夜神月',q.owner))continue;
    p.deck=p.deck.filter(c=>!deck.includes(c));deck.forEach(c=>{resetSunrakuEffect(c);p.grave.push(c);queueDestroyedTrigger(p,c,'夜神月','7');});
    destroyedCount+=deck.length;
    collectEffectResults(true);
    hand.forEach(c=>{if(destroyHandCard(p,c,'夜神月','7'))destroyedCount++;});
  }
  if(destroyedCount>=3)addTitleProgress(q.owner,'deathnote_three');
  log('夜神月：ノートに「'+name+'」と記し、全員の手札・山札から同名のフォロワーを破壊しました。');
  // Collect targets immediately, but delay all result cards until the 2-second cut-in ends.
  const matchId=G.matchId, sequence=G.effectSequence;
  G.lastDeathNote={owner:q.owner,name,destroyedCount,sequence:(G.deathNoteAnimationSequence||0)+1};
  G.deathNoteAnimationSequence=G.lastDeathNote.sequence;
  G.pendingDeathNote=null;
  window.DAISHUGO_DEATH_NOTE_DRAFT='';
  window.DAISHUGO_ONLINE_ADAPTER?.publishDeathNoteDraft?.('',q.owner);
  document.getElementById('deathNoteModal')?.remove();
  locked=true;
  G.actionLocked=true;
  window.playLightEntry?.(G.lastDeathNote.sequence,()=>{
    if(!G || G.matchId!==matchId || G.effectSequence!==sequence || G.winner)return;
    locked=false;
    G.actionLocked=false;
    afterAction(q.owner); // The existing card-by-card destruction results play after the image.
    notifyGameChanged();
  }, destroyedCount);
  render();
  notifyGameChanged(); // Publish the cut-in to all online participants before it completes.
  return true;
}

let homuraRewindSeen=null;
function syncHomuraRewind(){
  const event=G?.pendingHomuraRewind;
  if(!event)return;
  if(homuraRewindSeen===event.id)return;
  homuraRewindSeen=event.id;
  const spectator=onlineMode && activeHumanSeat()!==event.driver;
  const remaining=spectator?5000:Math.max(0,event.endsAt-Date.now());
  window.playHomuraRewind?.(()=>{
    if(!G || G.pendingHomuraRewind?.id!==event.id)return;
    if(onlineMode && activeHumanSeat()!==event.driver)return;
    G.pendingHomuraRewind=null;G.actionLocked=false;locked=false;
    flow(event.flowPlayer);render();
    if(isCpuTurn()&&!hasPendingEffect())cpuLoop();
  },remaining);
}

let cpuDeathNoteTimer=null;
function scheduleCpuDeathNote(){
  const q=G?.pendingDeathNote;
  if(!q || G.winner || G.players[q.owner]?.human || (onlineMode&&!window.DAISHUGO_ONLINE_ADAPTER?.isHost))return;
  if(cpuDeathNoteTimer!==null)return;
  const matchId=G.matchId,sequence=G.effectSequence,owner=q.owner;
  cpuDeathNoteTimer=setTimeout(function typeNext(){
    cpuDeathNoteTimer=null;
    const live=G?.pendingDeathNote;
    if(!G || G.matchId!==matchId || G.effectSequence!==sequence || live?.owner!==owner){scheduleCpuDeathNote();return;}
    if(G.winner||G.players[owner]?.human||(onlineMode&&!window.DAISHUGO_ONLINE_ADAPTER?.isHost))return;
    if(onlineMode&&window.DAISHUGO_ONLINE_ADAPTER.busy){scheduleCpuDeathNote();return;}
    // The state object may be replaced by a synchronized snapshot at any time.
    if(!live.cpuName||live.cpuName.trim()==='夜神月'){live.cpuName='ゴブリン';live.draft='';}
    const name=live.cpuName;
    if((live.draft||'').length>=name.length){resolveDeathNote(name,true);return;}
    live.draft=name.slice(0,(live.draft||'').length+1);
    window.DAISHUGO_SHOW_DEATH_NOTE_DRAFT?.(live.draft);
    window.DAISHUGO_ONLINE_ADAPTER?.publishDeathNoteDraft?.(live.draft,owner);
    scheduleCpuDeathNote();
  },250);
}

// Continuations remain in match state so online choices survive synchronization.
function isNumberForbidden(c){return String(G.forbiddenNumber)===currentNumberLabel(c)||(G.forbiddenNumbers||[]).includes(currentNumberLabel(c));}
function resumeNewSpell(q){
  collectEffectResults(true);G.effectResultContext=null;
  const p=G.players[q.actor],spell=p.hand.find(x=>x.id===q.spellId);
  if(!spell)return;
  spell.excelResolved=true;
  doPlay(q.actor,p.hand.findIndex(x=>x.id===q.followerId),q.spellId);
  delete spell.excelResolved;
}
function continueFullMoon(q){
  const remaining=[...q.remaining];
  while(remaining.length){
    const owner=remaining.shift(),p=G.players[owner];
    if(p.deck.length){beginExcelChoice({...q,owner,remaining,stage:'moonDestroy',ids:p.deck.map(x=>x.id),min:0,max:1});return;}
  }
  resumeNewSpell(q);
}
let captainResuming=false;
function resumeCaptainQueue(){
  if(captainResuming||!G?.captainQueue||locked||hasPendingEffect())return;
  captainResuming=true;
  try{
    while(G.captainQueue?.ids.length&&!locked&&!hasPendingEffect()){
      const q=G.captainQueue,id=q.ids.shift(),p=G.players[q.owner],idx=p.hand.findIndex(x=>x.id===id);
      if(idx>=0&&!isNumberForbidden(p.hand[idx]))doPlay(q.owner,idx,null,true);
    }
    if(G.captainQueue&&!G.captainQueue.ids.length)delete G.captainQueue;
  }finally{captainResuming=false;}
}

function recordNewCardReveal(q,card,verb){const effectId=G.effectResultContext?.effectId||(G.resultEffectSequence=(G.resultEffectSequence||0)+1);(G.effectResultBuffer ||= []).push({effectId,source:q.source,player:q.owner,verb,cards:[{...card}],message:G.players[q.owner].name+'：'+card.name+verb});}

// Victory rewards are added at the existing once-per-match persistence boundary.
function applyVictoryTitleStats(stats,seat,isOnline){
 if(G?.winner?.index!==seat)return;
 const add=key=>stats[key]=(stats[key]||0)+1;
 if(G.players[seat]?.playedZomaFromHand)add('zoma_win');
 if(!isOnline && cpuDifficulty==='komatsungo')add('ai04_win');
 if(G.winner.reason==='exodia'){add('exodia_win');if(isOnline)add('online_exodia_win');}
 if(isOnline)add('online_win');
 if(G.conflict&&G.sanoConflictActivatedBy?.[seat])add('sano_conflict_win');
}

function playRufusEntry(){
  const audio=new Audio('./effects4/rufus-entry.mp3');
  audio.play()?.catch(()=>{});
}
let lastRufusShot='';
function renderRufusShot(){
  const shot=G?.rufusShot;
  if(!shot||Date.now()-shot.at>10000)return;
  const key=G.matchId+'-'+shot.sequence+'-'+shot.at;
  if(key===lastRufusShot)return;
  lastRufusShot=key;
  playRufusEntry();
  document.getElementById('rufusShot')?.remove();
  const panel=document.createElement('div');
  panel.id='rufusShot';
  for(const card of shot.cards){
    const frame=document.createElement('div');
    frame.className='rufus-frame'+(card.id===shot.chosen?' rufus-hit':'');
    frame.innerHTML=cardHtml(card,false);
    panel.append(frame);
  }
  document.body.append(panel);
  setTimeout(()=>{
    if(panel.isConnected)new Audio('./effects4/rufus-impact.mp3').play()?.catch(()=>{});
  },520);
  setTimeout(()=>panel.remove(),1550);
}

function startLemonChains(owner,numbers){
  G.pendingLemonChains={id:G.matchId+'-'+G.effectSequence,owner,driver:activeHumanSeat(),numbers:[...numbers],endsAt:Date.now()+3000};
  locked=true;
  G.actionLocked=true;
  render();
}
function syncLemonChains(){
  const event=G.pendingLemonChains;
  let panel=document.getElementById('lemonChains');
  if(!event){panel?.remove();return;}
  if(panel?.dataset.event===event.id)return;
  panel?.remove();
  panel=document.createElement('div');
  // The sending player's clock can differ from this device's clock.
  if(activeHumanSeat()!==event.driver || Date.now()<event.endsAt){
    const voice=new Audio('./effects4/lemon-chain.mp3');
    voice.play()?.catch(()=>{});
  }
  panel.id='lemonChains';
  panel.dataset.event=event.id;
  [-32,-15,0,15,32].forEach((angle,index)=>{
    const chain=document.createElement('div');
    chain.className='lemon-chain';
    chain.style.setProperty('--angle',angle+'deg');
    chain.style.setProperty('--offset',(index-2)*5+'vh');
    for(let link=0;link<64;link++)chain.append(document.createElement('i'));
    panel.append(chain);
  });
  const seals=document.createElement('div');
  seals.className='lemon-seals';
  event.numbers.forEach(n=>{const seal=document.createElement('b');seal.textContent=n;seals.append(seal);});
  panel.append(seals);
  document.body.append(panel);

  function finish(){
    if(!panel.isConnected||G?.pendingLemonChains?.id!==event.id)return;
    if(onlineMode&&activeHumanSeat()!==event.driver)return;
    if(window.DAISHUGO_ONLINE_ADAPTER?.busy){setTimeout(finish,40);return;}
    G.pendingLemonChains=null;
    G.actionLocked=false;
    locked=false;
    panel.remove();
    afterAction(event.owner);
  }
  setTimeout(finish,Math.max(0,event.endsAt-Date.now()));
}

function recoverMatchMusic(){
  if(entryBgmPause||deckBuilderIsOpen())return;
  if(G?.shikiResolution || G?.pendingShikiEntry || (G?.pendingExcelChoice?.stage.startsWith('libra') && G.pendingExcelChoice.stage!=='libraSearch'))return;
  if(document.hidden || !G || G.winner || !gameBgmEnabled || (!onlineMode && !gameStarted))return;
  const session=zomaBgmSession;
  if(session && session.stage!=='song')return;
  const audio=session?.audio || document.getElementById(activeGameBgm===2?'gameBgm2':'gameBgm1');
  if(!audio)return;
  if(window.DAISHUGO_AUDIO?.context()?.state==='suspended')window.DAISHUGO_AUDIO.resume();
  if(!audio.paused || audio.ended || window.DAISHUGO_AUDIO?.isPending(audio))return;
  if(session)safeZomaPlay(audio);else syncGameBgmToDecks();
}
document.addEventListener('visibilitychange',recoverMatchMusic);
window.addEventListener('pageshow',recoverMatchMusic);
document.addEventListener('pointerup',recoverMatchMusic);
setInterval(recoverMatchMusic,3000);

// 2026-11-29: all pending choices are serializable and owned by the choosing seat.
function cardOwner(c){
 if(!G||!c.id)return -1;
 const field=G.field.find(e=>e.card.id===c.id);if(field)return field.player;
 return G.players.findIndex(p=>[...p.hand,...p.deck,...p.grave].some(x=>x.id===c.id));
}
function isSpirit(c){return c.kind==='follower' && (c.tribe==='霊種族'||c.name==='ドラパルト');}
function libraBonus(c,kind){
 const owner=cardOwner(c);if(owner<0||c.kind!=='follower')return 0;
 return (G.libraGrants||[]).reduce((v,g)=>{
  if(kind==='cost')return v+(g.choice==='4'&&(owner===g.actor||c.tribe==='英種族')?-1:0);
  if(kind==='bp')return v+(g.choice==='1'&&owner!==g.actor?2000:g.choice==='2'&&owner===g.actor?4000:0);
  if(c.number==='L')return v;
  return v+(g.choice==='1'&&owner===g.actor?1:g.choice==='2'&&owner!==g.actor&&c.tribe==='英種族'?1:0);
 },0);
}
function effectiveBP(c){return Number(c.bp||0)+libraBonus(c,'bp')+(c.name==='サノス'&&powerStoneActive(c)?10000:0);}
function resolveAddedFanfare(pi,c){
 const p=G.players[pi], choose=(stage,cards,min,max)=>{if(cards.length)beginExcelChoice({actor:pi,owner:pi,source:c.name,stage,ids:cards.map(x=>x.id),min,max:Math.min(max,cards.length)});};
 switch(c.name){
 case 'セーラームーン':p.sailorMoonGranted=true;log(p.name+'にセーラームーンの効果を付与しました（重複なし）。');return true;
 case 'ムーミン':drawCards(p,4);p.forcedPassRound=G.turn;p.passed=true;G.passes=G.players.filter(x=>x.passed).length;return true;
 case '関東野菜連合':G.vegetableRound=G.turn+1;return true;
 case 'レム':choose('addedDestroy',p.hand.filter(isSpirit),0,2);return true;
 case 'ドラパルト':if(p.hand.length>=2)choose('dragapultReturn',p.hand,2,2);return true;
 case '戸愚呂弟':{let drawn=drawCards(p,1);if(p.hand.length<=3)drawn+=drawCards(p,2);if(c.entryPaidCost===0&&drawn===3)addTitleProgress(pi,'toguro_three');return true;}
 case 'マスターオブマスター':p.masterPendingCost=true;return true;
 case 'ジョーカー':case 'リブラ':{
   if(c.name==='リブラ'){
    if(p.libraUsed){log('リブラ：'+p.name+'はこの試合ですでに効果を発動しています（各プレイヤー1回まで）。');return true;}
    if(libraAvailableWords().length){
     p.libraUsed=true;
     beginExcelChoice({actor:pi,owner:pi,source:c.name,stage:'libraIntro',token:G.matchId+':libra:'+G.effectSequence,endsAt:Date.now()+2500,ids:[],min:0,max:0});
    }
    else log('リブラ：すべての特殊ワードが選択済みです。');return true;
   }
   const ids=G.players.map((_,i)=>String(i)).filter(i=>Number(i)!==pi && (c.name==='リブラ'||G.players[i].hand.some(x=>x.kind==='follower')));
   if(ids.length){beginExcelChoice({actor:pi,owner:pi,source:c.name,stage:c.name==='リブラ'?'libraTarget':'jokerTarget',ids,min:1,max:1});}return true;
 }
 }
 return false;
}
function queueDestroyedTrigger(p,c,source,number){
 const owner=G.players.indexOf(p), actor=G.current;
 sailorMoonDraw(p,source);
 if(c.name==='ジバニャン' && DATA.catalog.some(x=>x.name===source&&x.kind==='follower'))(G.addedQueue ||= []).push({owner,actor,sourceOwner:owner,source:c.name,spirit:true,count:1});
 if(c.name==='シキ' && source==='ネク'){
  const id=[G.matchId||'solo','shiki',G.effectSequence,c.id].join(':');
  (G.addedQueue ||= []).push({type:'shikiEntry',id,owner,actor,source:c.name});
  G.players.forEach((_,target)=>G.addedQueue.push({owner:target,actor,sourceOwner:owner,source:c.name,count:2}));
 }
}
function resumeAddedQueue(actor){
 while(G.addedQueue?.length){
  const q=G.addedQueue.shift();
  if(q.type==='shikiEntry'){
   G.shikiResolution={id:q.id,actor};
   G.pendingShikiEntry={id:q.id,actor,driver:activeHumanSeat(),endsAt:Date.now()+5000};
   locked=true;G.actionLocked=true;syncShikiPresentation();return true;
  }
  const cards=G.players[q.owner].hand.filter(c=>!q.spirit||isSpirit(c)), count=Math.min(q.count,cards.length);
  if(count){beginExcelChoice({...q,actor,stage:'addedDestroy',ids:cards.map(c=>c.id),min:count,max:count});return !!G.pendingExcelChoice || resumeAddedQueue(actor);}
 }
 if(G.shikiResolution){
  G.shikiSong={id:G.shikiResolution.id,startedAt:Date.now()};
  delete G.shikiResolution;
  syncShikiPresentation();
 }
 return false;
}
function resolveAddedChoice(q,ids,cpu){
 const p=G.players[q.owner];
 if(q.stage==='addedDestroy'){
  const context=G.effectResultContext,previous=context?.owner;if(context)context.owner=q.sourceOwner??q.actor;
  let destroyed=0;ids.forEach(id=>{if(destroyHandCard(p,p.hand.find(c=>c.id===id),q.source,DATA.catalog.find(c=>c.name===q.source)?.number))destroyed++;});
  if(q.source==='ジバニャン'&&destroyed)addTitleProgress(q.sourceOwner??q.owner,'jibanyan_destroy');
  if(context)context.owner=previous;
 }else if(q.stage==='dragapultReturn'){
  const cards=ids.map(id=>p.hand.find(c=>c.id===id));p.hand=p.hand.filter(c=>!ids.includes(c.id));p.deck=shuffle([...p.deck,...cards]);if(cards.length)p.returnedHandRound=G.turn;drawCards(p,2);
 }else if(q.stage==='jokerTarget'){
  const target=G.players[Number(ids[0])],cards=target.hand.filter(c=>c.kind==='follower');
  const low=Math.min(...cards.map(fieldNumber)), chosen=shuffle(cards.filter(c=>fieldNumber(c)===low))[0];
  if(chosen){recordCardOrigin(chosen,'ジョーカー',target.name+'の手札から取得');target.hand=target.hand.filter(c=>c.id!==chosen.id);p.hand.push(chosen);log('ジョーカー：'+chosen.name+'を手札に加えました。');}
 }else if(q.stage==='libraTarget'){
  beginExcelChoice({...q,owner:Number(ids[0]),stage:'libraVote',ids:libraAvailableWords().map(w=>w.id),min:1,max:1});
 }else if(q.stage==='libraVote'){
  if(!libraAvailableWords().some(w=>w.id===ids[0]))return true;
  (G.libraUsedWords ||= []).push(ids[0]);
  log('リブラ：'+p.name+'が「'+LIBRA_WORDS.find(w=>w.id===ids[0]).name+'」を選びました。');
  beginExcelChoice({...q,stage:'libraDecision',choice:ids[0],endsAt:Date.now()+4800,ids:[],min:0,max:0});
 }else if(q.stage==='libraIntro'){
  beginExcelChoice({...q,stage:'libraTarget',ids:G.players.map((_,i)=>String(i)).filter(i=>Number(i)!==q.actor),min:1,max:1});
 }else if(q.stage==='libraDecision'){
  G.libraSong={id:q.token,startedAt:Date.now()};syncLibraPresentation();
  if(['1','2','4'].includes(q.choice))(G.libraGrants ||= []).push({actor:q.actor,choice:q.choice});
  if(q.choice==='5' && (G.libraGrants||[]).length){G.libraGrants=[];G.players.forEach(x=>drawCards(x,1));}
  // Draw/search choices are instant effects; retain their activation for the reset condition.
  else if(q.choice==='5' && G.libraDrawActivated){G.players.forEach(x=>drawCards(x,1));}
  if(q.choice==='5')G.libraDrawActivated=false;
  if(q.choice==='3'){
   G.libraDrawActivated=true;G.players.forEach((x,i)=>{if(i!==q.actor)drawCards(x,3);});
   const deck=G.players[q.actor].deck;
   if(deck.length)beginExcelChoice({...q,owner:q.actor,stage:'libraSearch',ids:deck.map(c=>c.id),min:Math.min(2,deck.length),max:Math.min(2,deck.length)});
  }
 }else if(q.stage==='libraSearch'){
  const cards=p.deck.filter(c=>ids.includes(c.id));
  if(G.effectResultContext)(G.effectResultContext.directDrawIds ||= []).push(...cards.map(c=>c.id));
  p.deck=shuffle(p.deck.filter(c=>!ids.includes(c.id)));p.hand.push(...cards);
  log('リブラ：'+p.name+'が山札から'+cards.length+'枚を非公開で手札に加えました。');
 }else return false;
 return true;
}
function modifierDetails(c){
 if(!G||cardOwner(c)<0)return '';
 const base=DATA.catalog.find(x=>x.name===c.name)||c, owner=cardOwner(c), notes=[];
 const add=(source,what)=>notes.push(source+'：'+what);
 const override=activeNumberChange(c);
 if(override)add(override.source||'数字変更効果','数字を'+currentNumberLabel(c)+'に変更（優先度 '+override.priority+'）');
 else if(c.kind==='follower'&&c.number!=='L'){
  if(powerStoneActive(c))add('パワーストーン','数字7・BP +10000');
  if(c.zomaBonus)add('大魔王ゾーマ','数字 '+(c.zomaBonus>0?'+':'')+c.zomaBonus);
  if(G.makimaActive&&['英種族','魔種族'].includes(c.tribe))add('マキマ',c.tribe==='英種族'?'数字 +2':'数字 -2');
  if(c.bigLightBoost)add('ビッグライト','数字 +1');
  if(G.gabrielBuffOwner===owner)add('ガブリエル','数字 +1');
  if(G.newWordBuffOwner===owner)add('ニューワード','数字 +2');
  if(c.tribe==='龍種族'&&G.qurioBonus)add('キュリア','数字 +'+G.qurioBonus);
  if(c.name==='メルゼナ'&&G.qurioUsed)add('メルゼナ','数字を7に変更');
  if(c.name==='しずくちゃん'&&G.field.some(e=>e.card.id!==c.id&&isSpirit(e.card)))add('しずくちゃん','場の霊種族により数字を7に変更');
  if(c.name==='スルト'&&G.players[owner].hand.length>=5)add('スルト','手札枚数に応じて数字が上昇');
  if(c.name==='ソラ'&&G.field.some(e=>e.card.id!==c.id&&e.card.tribe==='英種族'))add('ソラ','場の英種族の枚数に応じて数字が上昇');
  if(c.name==='仮面ライダーダブル'&&G.field.some(e=>e.card.id===c.id))add(c.name,'場では数字6');
  if(libraBonus(c,'number'))add('リブラ','数字 +'+libraBonus(c,'number'));
 }
 if(c.goblinNumberDelta)add('グリーンゴブリン','数字 '+c.goblinNumberDelta);
 if(libraBonus(c,'bp'))add('リブラ','BP +'+libraBonus(c,'bp'));
 if(libraBonus(c,'cost'))add('リブラ','コスト '+libraBonus(c,'cost')+'（最小0）');
 for(const [key,source] of [['demonDrugBonus','鬼人薬'],['baronBonus','バロン・サメディ'],['marioPenalty','マリオ']])if(c[key])add(source,'BP '+(key==='marioPenalty'?'-':'+')+c[key]);
 if(c.yoshiBoost)add('ヨッシー','BP +6000');
 if(c.ironManBoost)add('アイアンマン','BPを2倍（累計 +'+c.ironManBoost+'）');
 if(c.blackPantherBoost)add('ブラックパンサー','BPを2倍（累計 +'+c.blackPantherBoost+'）');
 if(c.magnetoCostChanged)add('マグニートー','コストを3に変更');
 if(c.thanosZeroCost)add('サノス','コストを0に変更');
 if(c.sunrakuBoost)add('サンラク','数字・効果を変更');
 if(c.arceusDiscount)add('アルセウス','コストを軽減');
 if(c.transformedBy)add(c.transformedBy,c.transformedFrom+'からカード（BP・効果を含む）を変化');
 if(c.avaBlessedByAva||c.avaReturn)add('アヴァ','場が流れた時に手札に戻す効果');
 if(c.homuraReturn)add('暁美ほむら','場が流れた時に手札に戻す効果');
 const cost=effectiveCost(c,G.players[owner]);if(Number.isFinite(c.oilReservedCost))add('油屋','コスト '+cost);else if(cost!==Number(c.cost)&&!libraBonus(c,'cost'))add(c.name,'条件成立によりコスト '+cost);
 if(expoAffects(c))add('20世紀博','数字を1に変更（残り'+(G.expoUntilRound-G.turn+1)+'回の場流し）');
 const changes=[];
 const numberChanged=c.kind==='follower' && String(base.number)!==String(currentNumberLabel(c));
 const bpChanged=c.kind==='follower' && Number(base.bp||0)!==effectiveBP(c);
 const costChanged=Number(base.cost)!==cost;
 if(numberChanged)changes.push('数字 '+base.number+' → '+currentNumberLabel(c));
 if(bpChanged)changes.push('BP '+Number(base.bp||0).toLocaleString()+' → '+effectiveBP(c).toLocaleString());
 if(costChanged)changes.push('コスト '+base.cost+' → '+cost);
 const visible=notes.filter(n=>{
   if(n.includes('からカード（'))return false;
   if(n.includes('数字・効果'))return numberChanged;
   if(n.includes('数字'))return numberChanged;
   if(n.includes('BP'))return bpChanged;
   if(n.includes('コスト'))return costChanged;
   return true;
 });
 if(!changes.length&&!visible.length)return '';
 return '<section class="card-modifiers"><strong>現在の変動・効果の発生元</strong>'+(changes.length?'<p>'+escapeHtml(changes.join(' ／ '))+'</p>':'')+'<ul>'+visible.map(x=>'<li>'+escapeHtml(x)+'</li>').join('')+'</ul></section>';
}

// Shiki's scene is driven by one serialized event; every seat displays it once.
let shikiSceneLocal=null, shikiSongSeen=null, shikiSilenceSeen=null;
function clearShikiScene(){
 if(!shikiSceneLocal)return;
 clearTimeout(shikiSceneLocal.timer);
 shikiSceneLocal.voice.pause();
 shikiSceneLocal.panel.remove();
 shikiSceneLocal=null;
}
function syncShikiPresentation(){
 const event=G?.pendingShikiEntry;
 if(!G || G.winner){clearShikiScene();return;}
 if(G.shikiResolution && shikiSilenceSeen!==G.shikiResolution.id){
  shikiSilenceSeen=G.shikiResolution.id;
  cancelZomaBgm();
  ['gameBgm1','gameBgm2'].forEach(id=>document.getElementById(id)?.pause());
 }
 if(!event)clearShikiScene();
 else if(shikiSceneLocal?.id!==event.id){
  clearShikiScene();
  const panel=document.createElement('div');panel.id='shikiEntryOverlay';
  panel.setAttribute('role','status');panel.setAttribute('aria-label','シキの効果発動');
  panel.style.cssText='position:fixed;inset:0;z-index:999999;background:#000e;display:flex;align-items:center;justify-content:center;pointer-events:auto';
  const img=document.createElement('img');img.src='./effects2/assets/shiki-neku.jpg';img.alt='ネクとシキ';
  img.style.cssText='width:100%;height:100%;object-fit:contain';panel.appendChild(img);document.body.appendChild(panel);
  const voice=new Audio('./effects2/assets/shiki-thanks.m4a');voice.preload='auto';voice.volume=1;if(voice.dataset)voice.dataset.channel='voice';
  window.DAISHUGO_AUDIO?.buffer(voice);
  const elapsed=Math.max(0,5000-(event.endsAt-Date.now()));
  if(elapsed<5000){if(elapsed>200){try{voice.currentTime=elapsed/1000;}catch{}}safeZomaPlay(voice);}
  const local={id:event.id,panel,voice,timer:null};shikiSceneLocal=local;
  const finish=()=>{
   if(shikiSceneLocal!==local || G?.pendingShikiEntry?.id!==event.id)return;
   if(onlineMode && activeHumanSeat()!==event.driver)return;
   if(window.DAISHUGO_ONLINE_ADAPTER?.busy){local.timer=setTimeout(finish,40);return;}
   G.pendingShikiEntry=null;G.actionLocked=false;locked=false;
   clearShikiScene();afterAction(event.actor);
  };
  local.timer=setTimeout(finish,Math.max(0,event.endsAt-Date.now()));
 }
 const song=G.shikiSong;
 if(song && !G.shikiResolution && !event && shikiSongSeen!==song.id){
  shikiSongSeen=song.id;
  const elapsed=Math.max(0,(Date.now()-song.startedAt)/1000);
  // A reconnect must not replace a later character theme or replay an ended song.
  if(elapsed>=219.036735 || (zomaBgmSession && G.playEvent?.playedAt>song.startedAt))return;
  startCharacterBgm('./effects2/assets/shiki-someday.mp3',{resumeAt:elapsed});
 }
}

// Libra choices are match state, so all seats see the same scene after reconnecting.
const LIBRA_WORDS = [
 {id:'2',name:'数字の強さで勝利したい',meaning:'使用者の全フォロワーのBP＋4000。その他全員の英種族フォロワーの数字＋1。'},
 {id:'1',name:'BPで勝利したい',meaning:'使用者の全フォロワーの数字＋1。その他全員の全フォロワーのBP＋2000。'},
 {id:'3',name:'山札をたくさん引きたい',meaning:'使用者は山札から好きなカードを2枚、非公開で手札に加える。その他全員は3枚引く。'},
 {id:'4',name:'コストを低くしたい',meaning:'使用者の全フォロワーのコスト－1。その他全員の英種族フォロワーのコスト－1（最小0）。'},
 {id:'5',name:'元に戻したい',meaning:'試合中最初のリブラの効果発動時は選べない。①〜④が発動済みなら、リブラによる補正をすべて解除し、全員が1枚引く。すでに引いたカードは戻さない。使用済みの選択肢は復活しない。'}
];
function libraAvailableWords(){
 const used=G.libraUsedWords||[];
 return LIBRA_WORDS.filter(w=>!used.includes(w.id) && (w.id!=='5'||used.length>0));
}
function sailorMoonDraw(player,source){
 const owner=G.players.indexOf(player),actor=G.effectResultContext?.owner??G.current;
 const follower=DATA.catalog.find(c=>c.name===source);
 if(!player.sailorMoonGranted||actor!==owner||!follower||!isSpirit(follower))return;
 collectEffectResults(true);
 const drawn=drawCards(player,1);addTitleProgress(owner,'sailor_draw',drawn);
 log('セーラームーン：'+player.name+'が自分の'+source+'の破壊効果により'+drawn+'枚引きました。');
}
let libraLocal=null,libraSongSeen=null,libraTimer=null;
function libraCanDrive(q){return G.players[q.owner].human?canOperateEffect(q.owner):(!onlineMode||window.DAISHUGO_ONLINE_ADAPTER?.isHost)&&!window.DAISHUGO_ONLINE_ADAPTER?.busy;}
function syncLibraPresentation(){
 const q=G?.pendingExcelChoice;
 const active=G&&!G.winner&&q?.stage.startsWith('libra')&&q.stage!=='libraSearch';
 if(!active){
  document.getElementById('libraScene')?.remove();
  if(libraLocal){libraLocal.audio?.pause();libraLocal=null;}
  if(libraTimer){clearTimeout(libraTimer);libraTimer=null;}
 }else{
  const key=q.token+':'+q.stage;
  if(libraLocal?.key!==key){
   libraLocal?.audio?.pause();
   cancelZomaBgm();['gameBgm1','gameBgm2'].forEach(id=>document.getElementById(id)?.pause());
   libraLocal={key,audio:null};
   const source=q.stage==='libraIntro'?'libra-choice.m4a':q.stage==='libraDecision'?'libra-decision.m4a':null;
   if(source){
    const audio=new Audio('./effects3/'+source);audio.preload='auto';audio.volume=1;audio.dataset.channel='voice';
    window.DAISHUGO_AUDIO?.buffer(audio);libraLocal.audio=audio;
    const duration=q.stage==='libraIntro'?2500:4800,elapsed=Math.max(0,duration-(q.endsAt-Date.now()));
    if(elapsed<duration){try{audio.currentTime=elapsed/1000;}catch{}safeZomaPlay(audio);}
   }
  }
 }
 const song=G?.libraSong;
 if(!active&&G&&!G.winner&&song&&song.id!==libraSongSeen){
  libraSongSeen=song.id;
  if(Date.now()-song.startedAt<224557 && !(G.playEvent?.playedAt>song.startedAt))startCharacterBgm('./effects3/libra-bgm.m4a',{resumeAt:Math.max(0,(Date.now()-song.startedAt)/1000)});
 }
}
function renderLibraChoice(q){
 let panel=document.getElementById('libraScene');
 if(!panel){panel=document.createElement('div');panel.id='libraScene';document.body.appendChild(panel);}
 panel.style.cssText='position:fixed;inset:0;z-index:5400;background:#080a09;display:grid;grid-template-columns:minmax(0,44%) minmax(0,56%);color:white;overflow:auto';
 panel.innerHTML='<section style="padding:clamp(10px,3vw,36px);align-self:center;max-height:95vh;overflow:auto"><h2 style="font-size:clamp(16px,2.4vw,28px)">秤を持った商人 リブラ</h2><div class="libra-options"></div><p class="libra-meaning" style="line-height:1.7;font-size:clamp(12px,1.6vw,18px);min-height:4em"></p><button class="libra-confirm" style="padding:12px;color:white;background:#343a35;border:1px solid #aaa">選択を確定</button></section><div style="height:100vh;min-width:0;display:flex;flex-direction:column;justify-content:center"><img src="./effects3/libra-scene.png" alt="リブラ" style="width:100%;max-height:85vh;object-fit:contain;object-position:center">'+libraSubtitleHtml(q)+'</div>';
 const list=panel.querySelector('.libra-options'),meaning=panel.querySelector('.libra-meaning'),confirm=panel.querySelector('.libra-confirm');
 const timed=['libraIntro','libraDecision'].includes(q.stage),human=G.players[q.owner].human,operable=human&&canOperateEffect(q.owner);
 confirm.hidden=timed||!operable;
 if(timed){meaning.textContent=q.stage==='libraIntro'?'効果を選ぶ相手を指定します。':'「'+LIBRA_WORDS.find(w=>w.id===q.choice).name+'」';}
 else{
  const vote=q.stage==='libraVote';
  const title=document.createElement('p');title.textContent=G.players[q.owner].name+(vote?'：特殊ワードを選択':'：効果を選ぶ相手を指定');list.appendChild(title);
  const options=vote?libraAvailableWords():q.ids.map(id=>({id,name:G.players[Number(id)].name}));
  const selected=q.selected[0];
  meaning.textContent=vote&&selected?LIBRA_WORDS.find(w=>w.id===selected).meaning:vote?'ワード名を押すと意味が表示されます。':'';
  options.forEach(w=>{
   const button=document.createElement('button');button.textContent=w.name;
   button.style.cssText='display:block;text-align:left;width:100%;padding:12px 4px;background:'+(selected===w.id?'#ffffff20':'transparent')+';border:0;border-left:2px solid '+(selected===w.id?'#eee':'transparent')+';color:white;font-family:"Yu Mincho","YuMincho","Hiragino Mincho ProN","Hiragino Mincho Pro","Noto Serif CJK JP","Noto Serif JP","MS PMincho",serif;font-size:clamp(13px,2vw,24px);cursor:pointer';
   button.onclick=()=>{if(vote)meaning.textContent=w.meaning;if(!operable)return;q.selected=[w.id];renderLibraChoice(q);};
   if(!vote)button.disabled=!operable;
   list.appendChild(button);
  });
  confirm.disabled=!selected||!operable;
  confirm.onclick=()=>{if(libraCanDrive(q))finishExcelChoice();};
 }
 if(libraTimer){clearTimeout(libraTimer);libraTimer=null;}
 if(timed||!human){
  const token=q.token,stage=q.stage;
  const advance=()=>{
   libraTimer=null;const live=G?.pendingExcelChoice;
   if(!live||live.token!==token||live.stage!==stage)return;
   if(!libraCanDrive(live)){libraTimer=setTimeout(advance,250);return;}
   if(!timed)live.selected=[live.ids[Math.floor(Math.random()*live.ids.length)]];
   finishExcelChoice(!human);
   if(!human)afterAction(live.actor);
  };
  libraTimer=setTimeout(advance,timed?Math.max(0,q.endsAt-Date.now()):1600);
 }
}

function linkedSpecialWordsHtml(text){
 let html=escapeHtml(String(text));
 for(const word of LIBRA_WORDS){
  const label=escapeHtml(word.name);
  html=html.split(label).join('<span role="button" tabindex="0" data-special-word="'+word.id+'" style="color:inherit;text-decoration:underline;text-underline-offset:3px;cursor:pointer">'+label+'</span>');
 }
 return html;
}
function cardEffectTextHtml(card){
 return linkedCardTextHtml(card.effect||'効果なし',card.name);
}
function showSpecialWord(id){
 const word=LIBRA_WORDS.find(w=>w.id===id);if(!word)return;
 document.getElementById('specialWordModal')?.remove();
 const panel=document.createElement('div');panel.id='specialWordModal';
 panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',word.name);
 panel.style.cssText='position:fixed;inset:0;z-index:1000010;background:#000b;display:flex;align-items:center;justify-content:center;padding:20px';
 panel.innerHTML='<section style="width:min(560px,100%);max-height:85vh;overflow:auto;background:#172231;color:white;border:1px solid #aab5be;border-radius:12px;padding:24px"><h2>'+escapeHtml(word.name)+'</h2><p style="line-height:1.8">'+escapeHtml(word.meaning)+'</p><button type="button" style="padding:10px 24px">閉じる</button></section>';
 const previous=document.activeElement;
 const close=()=>{panel.remove();if(previous?.isConnected)previous.focus?.();};
 panel.querySelector('button').onclick=close;
 panel.onclick=e=>{if(e.target===panel)close();};
 panel.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close();}if(e.key==='Tab'){e.preventDefault();panel.querySelector('button').focus();}};
 document.body.appendChild(panel);panel.querySelector('button').focus();
}
// Capture before card-selection and drag handlers; looking up a word never plays a card.
document.addEventListener('click',e=>{
 const link=e.target.closest?.('[data-special-word]');if(!link)return;
 e.preventDefault();e.stopImmediatePropagation();showSpecialWord(link.dataset.specialWord);
},true);
document.addEventListener('keydown',e=>{
 const link=e.target.closest?.('[data-special-word]');if(!link||!['Enter',' '].includes(e.key))return;
 e.preventDefault();e.stopImmediatePropagation();showSpecialWord(link.dataset.specialWord);
},true);


function libraSubtitleHtml(q,now=Date.now()){
 if(!['libraIntro','libraDecision'].includes(q.stage))return '';
 const style='position:relative;min-height:2em;text-align:center;color:#fff;font-family:"Yu Mincho","Hiragino Mincho ProN",serif;font-size:clamp(18px,2.4vw,30px);line-height:1.7;text-shadow:0 2px 4px #000;padding:8px 4px';
 if(q.stage==='libraIntro')return '<div class="libra-subtitle" style="'+style+'">（選択せよ）</div>';
 const elapsed=Math.max(0,Math.min(4800,4800-(q.endsAt-now)));
 return '<style>@keyframes libraCaptionFirst{0%,49.99%{opacity:1}50%,100%{opacity:0}}@keyframes libraCaptionSecond{0%,49.99%{opacity:0}50%,100%{opacity:1}}</style><div class="libra-subtitle" style="'+style+'"><span style="display:block;animation:libraCaptionFirst 4800ms linear -'+elapsed+'ms both">（決まりだ）</span><span style="position:absolute;inset:8px 4px;animation:libraCaptionSecond 4800ms linear -'+elapsed+'ms both">（時は満ちた）</span></div>';
}

function ob5EffectValue(c,p,pi){
  const spirits=p.hand.filter(x=>x!==c && isSpirit(x)).length;
  switch(c.name){
    case 'シナモン':return p.hand.some(x=>x.id!==c.id&&x.kind==='follower'&&fieldNumber(x)===1)?12:0;
    case '後藤ひとり':return !G.field.length&&p.hand.length>=3?8:2;
    case 'ムーミン':return Math.min(4,p.deck.length)*2-3;
    case 'セーラームーン':return p.sailorMoonGranted?0:spirits*2;
    case 'レム':return Math.min(2,spirits)*5;
    case 'ドラパルト':return p.hand.length>=3 && p.deck.length?3:0;
    case '戸愚呂弟':return Math.min(p.deck.length,p.hand.length<=3?3:1)*2;
    case 'マスターオブマスター':return (p.masterCost||p.masterPendingCost)?0:p.deck.length>8?6:1;
    case 'ジョーカー':return G.players.some((o,i)=>i!==pi && o.hand.length)?2:0;
    case 'リブラ':return 3;
    case 'サタン':return G.players.filter((o,i)=>i!==pi && o.hand.length).length*2;
    case 'ぜんまいざむらい':return p.returnedHandRound===G.turn?Math.min(3,p.deck.length)*3:0;
    default:return 0;
  }
}

function oilSearchCandidates(p){
  const numbers=new Set(p.grave.filter(c=>c.kind==='follower').map(currentNumberLabel));
  return p.deck.filter(c=>c.kind==='follower' && c.number!=='L' && !numbers.has(currentNumberLabel(c)));
}
function chooseCpuOb5Spell(c,p){
  const stone=p.hand.filter(s=>infinityStoneNames.includes(s.name)&&effectiveCost(c,p)+s.cost<=availableCost(p,s)&&canPlay(c,p,s)).sort((a,b)=>doomSpellValue(b,c,p)-doomSpellValue(a,c,p))[0];
  if(stone)return stone;
  const expo=p.hand.find(s=>s.name==='20世紀博'&&effectiveCost(c,p)+s.cost<=availableCost(p,s)&&canPlay(c,p,s));
  if(expo&&G.revolution&&Number(c.number)>=4)return expo;
  if(cpuDifficulty!=='komatsungo')return null;
  const spell=p.hand.find(s=>s.name==='油屋');
  return spell && oilSearchCandidates(p).length && effectiveCost(c,p)+spell.cost<=availableCost(p,spell) && canPlay(c,p,spell)?spell:null;
}

(function initAutoSortOption(){
 const panel=document.querySelector('#optionsOverlay .deck-dialog');
 if(!panel)return;
 const row=document.createElement('label');row.className='auto-sort-option';
 row.innerHTML='<input id="autoSortHand" type="checkbox"> 手札を数字の低い順に自動で並べ替える';
 const input=row.querySelector('input');input.checked=autoSortHand;
 input.onchange=()=>{autoSortHand=input.checked;localStorage.setItem('daishugo.autoSortHand',String(autoSortHand));if(G)render();};
 panel.append(row);
 window.addEventListener('storage',e=>{if(e.key==='daishugo.autoSortHand'){autoSortHand=e.newValue==='true';input.checked=autoSortHand;if(G)render();}});
})();

function applySatanTransformation(event){
      event.targets.forEach(({seat,id})=>{
        const op=G.players[seat],old=op.hand.find(x=>x.id===id);
        if(!old||old.kind!=='follower'||old.number==='L')return;
        const original=DATA.catalog.find(x=>x.name===old.name);
        const number=String(original?.number || old.sunrakuOriginalNumber || old.number);
        const servant={id:old.id,name:'サタンズサーヴァント',number,bp:12000,cost:3,
          tribe:'魔種族',effect:'（効果なし）',kind:'follower',tokenSource:'サタン',
          transformedBy:'サタン',transformedFrom:old.name,originHistory:[...(old.originHistory||[])]};
        recordCardOrigin(servant,'サタン',old.name+'から変化（元の数字'+number+'・コスト3）');
        op.hand[op.hand.indexOf(old)]=servant;
        // Keep the identity: transforming is neither destruction nor a draw.
        // Do not disclose the random target's original name in the public log.
        log('サタン：'+op.name+'の手札のフォロワー1枚をサタンズサーヴァントに変化させました。');
      });

}

// 2026-12-19: card update. All effects use the shared serializable game state.
const infinityStoneNames=['パワーストーン','マインドストーン','タイムストーン','リアリティストーン','スペースストーン','ソウルストーン'];
function currentStrengthOrder(){
  const order=G?.revolution?[7,6,5,4,3,2,1,8]:[1,2,3,4,5,6,7,8];
  for(const swap of G?.scarletSwaps||[]){const a=order.indexOf(swap.a),b=order.indexOf(swap.b);if(a>=0&&b>=0)[order[a],order[b]]=[order[b],order[a]];}
  return order;
}
function powerStoneActive(c){
  if(!G||!Number.isInteger(G.turn)||c.name!=='サノス')return false;
  const owner=G.players.findIndex(p=>p.hand.some(x=>x.id===c.id));
  return (owner>=0&&G.players[owner].powerStoneRound===G.turn)||(c.powerStoneFieldRound===G.turn&&G.field.some(e=>e.card.id===c.id));
}
function resolveBannerFlow(){
  for(const p of G.players)for(let i=0;i<p.hand.length;i++){
    const old=p.hand[i];
    const name=old.name==='ハルク'&&old.bannerHulk?'ブルースバナー':old.name==='ブルースバナー'&&Math.random()<0.2?'ハルク':null;
    if(!name)continue;
    const target=DATA.catalog.find(c=>c.name===name);
    const card={...target,id:old.id,originHistory:[...(old.originHistory||[])]};
    if(name==='ハルク')card.bannerHulk=true;
    recordCardOrigin(card,'ブルースバナー',old.name+'から変化');
    p.hand[i]=card;
    log('ブルースバナー：'+p.name+'の手札のカードが'+name+'に変化しました。');
  }
}
// Magneto: serializable pre-play phase. No card movement or cost payment until landing.
const MAGNETO_ENTRY_MS=2000;
let magnetoEntryTimer=null,magnetoEntryTimerId=null;
function clearMagnetoEntry(){
  if(magnetoEntryTimer!==null)clearTimeout(magnetoEntryTimer);
  magnetoEntryTimer=null;magnetoEntryTimerId=null;
  window.stopMagnetoVisual?.();
}
function queueMagnetoEntry(q,targetId){
  G.magnetoEntrySerial=(G.magnetoEntrySerial||0)+1;
  G.pendingMagnetoEntry={
    id:String(G.matchId)+':magneto:'+G.magnetoEntrySerial,
    owner:q.owner,driver:activeHumanSeat(),followerId:q.followerId,targetId,
    spellId:q.spellId??null,effectPlay:!!q.effectPlay,endsAt:Date.now()+MAGNETO_ENTRY_MS
  };
  locked=true;G.actionLocked=true;
  selected=selectedSpell=previewHandId=null;
  closeCardZoom();
  render();
}
function syncMagnetoEntry(){
  const event=G?.pendingMagnetoEntry;
  if(!event||G.winner){clearMagnetoEntry();return;}
  // Visual errors must never strand the shared game phase.
  try{window.syncMagnetoVisual?.(event);}catch(e){console.warn('Magneto visual:',e);window.stopMagnetoVisual?.();}
  if(magnetoEntryTimerId===event.id)return;
  if(magnetoEntryTimer!==null)clearTimeout(magnetoEntryTimer);
  magnetoEntryTimerId=event.id;
  const finish=()=>{
    magnetoEntryTimer=null;
    if(G?.pendingMagnetoEntry?.id!==event.id||G.winner){clearMagnetoEntry();return;}
    if(onlineMode&&activeHumanSeat()!==event.driver)return; // viewers never change match state
    if(!finishMagnetoEntry(event.id))magnetoEntryTimer=setTimeout(finish,80);
  };
  magnetoEntryTimer=setTimeout(finish,Math.max(0,Math.min(MAGNETO_ENTRY_MS,event.endsAt-Date.now())));
}
function finishMagnetoEntry(id){
  const e=G?.pendingMagnetoEntry;
  if(!e||e.id!==id||G.winner||Date.now()<e.endsAt)return false;
  if(onlineMode){
    const a=window.DAISHUGO_ONLINE_ADAPTER;
    if(activeHumanSeat()!==e.driver||!canOperateEffect(e.driver)||a&&!a.hasCommittedMagnetoEntry?.(id))return false;
  }
  const p=G.players[e.owner],c=p?.hand.find(x=>x.id===e.followerId),spell=p?.hand.find(x=>x.id===e.spellId);
  const eligible=c&&c.name==='マグニートー'&&(!e.spellId||spell)&&magnetoChoices(c,p,spell).ids.includes(e.targetId)
    &&(e.effectPlay||effectiveCost(c,p)+(spell?.cost||0)<=availableCost(p,spell));
  delete G.pendingMagnetoEntry;
  clearMagnetoEntry();locked=false;G.actionLocked=false;
  if(!eligible){delete G.spellAnnouncementPermit;render();if(isCpuTurn())cpuLoop();return true;}
  const i=G.field.findIndex(x=>x.card.id===e.targetId),entry=G.field[i];
  G.field.push(G.field.splice(i,1)[0]);
  log('マグニートー：'+entry.card.name+'を場の一番上に移動しました。');
  c.magnetoPrepared=true;
  if(!doPlay(e.owner,p.hand.indexOf(c),e.spellId,e.effectPlay)){
    // Guard stale/invalid continuations without consuming a card or leaving a partial reorder.
    delete c.magnetoPrepared;
    G.field.splice(G.field.indexOf(entry),1);G.field.splice(i,0,entry);
    delete G.spellAnnouncementPermit;
    render();if(isCpuTurn())cpuLoop();return true;
  }
  afterAction(e.owner);
  notifyGameChanged();
  return true;
}
function magnetoChoices(c,p,spell){
  const bonus=G.qurioBonus,used=G.qurioUsed,expo=G.expoUntilRound;
  if(spell?.name==='20世紀博')G.expoUntilRound=G.turn+1;
  const preview=spell?.name==='鬼人薬'?{...c,bp:c.bp+4000}:spell?.name==='ビッグライト'?{...c,bigLightBoost:true}:c;
  if(spell?.name==='キュリア'){G.qurioBonus=(bonus||0)+2;G.qurioUsed=true;}
  try{return {ids:G.field.filter(e=>e.card.kind==='follower'&&effectiveCost(e.card,G.players[e.player])===0&&canPlayBase(preview,p,e.card)).map(e=>e.card.id),canSkip:canPlayBase(preview,p)};}
  finally{G.qurioBonus=bonus;G.qurioUsed=used;if(expo===undefined)delete G.expoUntilRound;else G.expoUntilRound=expo;}
}
function resolveDecemberFanfare(pi,c){
  const p=G.players[pi],choose=(stage,cards,count)=>{const n=Math.min(count,cards.length);if(n)beginExcelChoice({actor:pi,owner:pi,source:c.name,stage,ids:cards.map(x=>x.id),min:n,max:n});};
  switch(c.name){
    case 'シナモン':{
      const cards=p.hand.filter(x=>x.id!==c.id&&x.kind==='follower'&&fieldNumber(x)===1&&!isNumberForbidden(x));
      if(cards.length&&!(G.spaceStoneRound===G.turn&&p.followersPlayedRound===G.turn))beginExcelChoice({actor:pi,owner:pi,source:c.name,stage:'cinnamonPlay',ids:cards.map(x=>x.id),min:0,max:1});
      return true;
    }
    case '後藤ひとり':drawCards(p,1);return true;
    case 'ブルースバナー':return true;
    case 'アイアンマン':choose('ironMan',p.hand.filter(x=>x.kind==='follower'&&x.tribe==='英種族'),2);return true;
    case 'フリーレン':choose('frierenDestroy',p.hand.filter(x=>x.kind==='follower'&&x.tribe==='英種族'),1);return true;
    case 'グリーンゴブリン':{
      // Use precisely the cards that received the bombs. A repeated fanfare draws a new set.
      const targets=Array.isArray(c.goblinEntryTargets)?c.goblinEntryTargets:chooseGoblinTargets(pi);
      delete c.goblinEntryTargets;
      applyGoblinTargets(pi,targets);return true;
    }
    case 'ドラえもん':choose('search',p.deck.filter(x=>x.kind==='spell'),1);return true;
    case 'マグニートー':{
      const at=G.field.findIndex(e=>e.card.id===c.id),below=G.field[at-1];
      if(!below||effectiveCost(below.card,G.players[below.player])!==0)return true;
      const returned=G.field.filter(e=>e.card.kind==='follower'&&effectiveCost(e.card,G.players[e.player])===0);
      for(const entry of returned){resetSunrakuEffect(entry.card);entry.card.cost=3;delete entry.card.thanosZeroCost;entry.card.magnetoCostChanged=true;G.players[entry.player].deck.unshift(entry.card);}
      G.field=G.field.filter(e=>!returned.includes(e));log('マグニートー：コスト0のフォロワー'+returned.length+'枚をコスト3に変更して持ち主の山札の下へ戻しました。');return true;
    }
    case 'ブラックパンサー':doubleDecemberBP(c,'blackPantherBoost');log('ブラックパンサー：自身のBPを2倍にしました。');return true;
    case 'ドクターストレンジ':p.strangeRound=G.turn+1;log('ドクターストレンジ：次の番に最初に出す元コスト2以下のフォロワー（Lを除く）のファンファーレを2回発動します。');return true;
    case 'スカーレットウィッチ':
      if(p.deck.length)beginExcelChoice({actor:pi,owner:pi,source:c.name,stage:'scarletNumbers',ids:['1','2','3','4','5','6','7'],min:2,max:2});
      return true;
    case 'サノス':{
      const used=p.usedInfinityStones||[];
      if(p.thanosSnapUsed||!infinityStoneNames.every(name=>used.includes(name)&&p.grave.some(x=>x.name===name)))return true;
      p.thanosSnapUsed=true;
      queueThanosSnap(pi,c);
      return true;
    }
    default:return false;
  }
}
function doubleDecemberBP(c,key){
  const add=effectiveBP(c);
  c.bp=Number(c.bp||0)+add;c[key]=(c[key]||0)+add;
}
function resolveDecemberChoice(q,ids,cpu){
  const p=G.players[q.owner];
  switch(q.stage){
    case 'cinnamonPlay':{
      if(!ids.length)return true;
      const card=p.hand.find(x=>x.id===ids[0]);
      if(card&&card.kind==='follower'&&fieldNumber(card)===1&&!isNumberForbidden(card)){
        log('シナモン：'+card.name+'をコストを払わず場に出しました。');
        doPlay(q.owner,p.hand.indexOf(card),null,true);
      }
      return true;
    }
    case 'ironMan':ids.forEach(id=>doubleDecemberBP(p.hand.find(c=>c.id===id),'ironManBoost'));log('アイアンマン：英種族フォロワー'+ids.length+'枚のBPを2倍にしました。');return true;
    case 'frierenDestroy':if(destroyHandCard(p,p.hand.find(c=>c.id===ids[0]),q.source,'3'))drawCards(p,2);return true;
    case 'magnetoMove':{
      const c=p.hand.find(x=>x.id===q.followerId),spell=p.hand.find(x=>x.id===q.spellId);
      if(!c)return true;
      const options=magnetoChoices(c,p,spell);
      if(ids.length&&!options.ids.includes(ids[0])||!ids.length&&!options.canSkip)return true;
      if(ids.length){queueMagnetoEntry(q,ids[0]);return true;}
      c.magnetoPrepared=true;doPlay(q.owner,p.hand.indexOf(c),q.spellId,q.effectPlay);return true;
    }
    case 'scarletNumbers':(G.scarletSwaps ||= []).push({a:Number(ids[0]),b:Number(ids[1]),remaining:3});log('スカーレットウィッチ：数字'+ids[0]+'と'+ids[1]+'の強さを3回の場流しまで入れ替えます。');return true;
    case 'realityStone':
      if(['normal','revolution','conflict'].includes(ids[0])){
        const before=currentFieldState();
        if(temporaryFieldRestoreState()===null){G.sherryRestoreRevolution=before==='revolution';G.sherryRestoreConflict=before==='conflict';}
        setFieldState(ids[0]);
        log('リアリティストーン：場が流れるまで'+fieldStateLabel(ids[0])+'にしました。');
      }else log('リアリティストーン：場の状態を変更しませんでした。');
      break;
    case 'timeStone':{
      const card=p.grave.find(x=>x.id===ids[0]);if(card){p.grave=p.grave.filter(x=>x.id!==card.id);p.deck.unshift(card);}break;
    }
    case 'soulStone':{
      const cards=[...p.deck,...p.grave].filter(x=>ids.includes(x.id)&&infinityStoneNames.includes(x.name)&&x.name!=='ソウルストーン'&&!(p.usedInfinityStones||[]).includes(x.name));
      for(const card of cards){
        const zone=p.deck.includes(card)?p.deck:p.grave;
        zone.splice(zone.indexOf(card),1);p.hand.push(card);
        log('ソウルストーン：'+card.name+'を相手に公開して手札に加えました。');
      }
      p.deck=shuffle(p.deck);break;
    }
    case 'mindStone':{
      const entry=G.field.find(x=>x.card.id===ids[0]);if(entry){G.field=G.field.filter(x=>x!==entry);resetSunrakuEffect(entry.card);recordCardOrigin(entry.card,'マインドストーン',G.players[entry.player].name+'の場から取得');p.hand.push(entry.card);recordNewCardReveal(q,entry.card,'を手札に加えた。');}break;
    }
    default:return false;
  }
  finishStoneFanfare(q.actor,q.followerId,q.follower,q.continuation);
  return true;
}
function applyInfinityStone(pi,spell,c,continuation){
  const p=G.players[pi], context={actor:pi,owner:pi,source:spell.name,followerId:c.id,follower:{...c},continuation};
  startEffectResults(pi,spell.name);
  const choice=(stage,ids,min=1,max=1)=>{if(!ids.length)return false;beginExcelChoice({...context,stage,ids,min,max:Math.min(max,ids.length)});return true;};
  switch(spell.name){
    case 'パワーストーン':drawCards(p,1);p.powerStoneRound=G.turn+1;break;
    case 'タイムストーン':drawCards(p,2);if(choice('timeStone',p.grave.filter(x=>x.kind==='follower'&&x.number!=='L').map(x=>x.id),0))return true;break;
    case 'リアリティストーン':drawCards(p,1);if(choice('realityStone',['normal','revolution','conflict'],0))return true;break;
    case 'スペースストーン':drawCards(p,1);G.spaceStoneRound=G.turn;break;
    case 'マインドストーン':drawCards(p,1);if(choice('mindStone',G.field.filter(e=>e.player!==pi&&e.card.kind==='follower'&&e.card.number!=='L').map(e=>e.card.id)))return true;break;
    case 'ソウルストーン':{
      const cards=[...p.deck,...p.grave].filter(x=>infinityStoneNames.includes(x.name)&&x.name!=='ソウルストーン'&&!(p.usedInfinityStones||[]).includes(x.name)).filter((x,i,a)=>a.findIndex(y=>y.name===x.name)===i);
      if(choice('soulStone',cards.map(x=>x.id),0,2))return true;
      p.deck=shuffle(p.deck);break;
    }
  }
  collectEffectResults(true);G.effectResultContext=null;
  return false;
}
function finishStoneFanfare(pi,id,fallback,continuation){
  collectEffectResults(true);G.effectResultContext=null;
  const c=G.field.find(e=>e.card.id===id)?.card||fallback;
  if(c)continueFollowerPlay(pi,c,continuation||{});
}
function resumeStrangeRepeat(){
  if(!G?.strangeRepeatQueue?.length||locked||hasPendingEffect()||effectResolutionDepth>0)return false;
  const q=G.strangeRepeatQueue.shift();
  const c=G.field.find(e=>e.card.id===q.card.id)?.card||q.card;
  if(q.remaining>1)G.strangeRepeatQueue.unshift({...q,remaining:q.remaining-1});
  log('ドクターストレンジ：'+c.name+'のファンファーレを再発動します。');
  beginFollowerEffect(q.owner,c);
  if(c.name==='オールマイト'){drawCards(G.players[q.owner],1);if(q.below&&fieldNumber(q.below)===3&&G.field.length){flow(q.owner);G.flowResumeSeat=G.current;}}
  else if(c.name==='ガブリエル')G.gabrielPendingOwner=q.owner;
  else resolveFanfare(q.owner,c);
  // Keep resolution serial: if another choice or presentation starts, wait for it.
  if(!locked&&!hasPendingEffect())checkWinner();
  return true;
}


// V13: serializable Infinity Stone and snap phases. Only the driver can resolve a committed phase.
const INFINITY_STONE_MS=1350, THANOS_SNAP_MS=3600;
const INFINITY_COLORS=['#ad55ff','#ffda44','#50f18c','#ff425d','#4ba9ff','#ff9d3b'];
let infinityTimer=null,infinityTimerId=null;
function infinityGemsHtml(p,i){
  const used=Array.from(new Set(p.usedInfinityStones||[])).filter(n=>infinityStoneNames.includes(n));
  return '<span class="infinity-gems" data-infinity-seat="'+i+'">'+used.map(n=>'<i class="infinity-player-gem" style="--gem:'+INFINITY_COLORS[infinityStoneNames.indexOf(n)]+'" title="'+n+'" aria-label="'+n+'"></i>').join('')+'</span>';
}
function clearInfinityEntry(resume=true){
  if(infinityTimer!==null)clearTimeout(infinityTimer);
  infinityTimer=null;infinityTimerId=null;
  window.stopInfinityVisual?.(resume);
}
function queueInfinityEntry(pi,kind,details,duration){
  const serial=G.infinityEntrySerial=(G.infinityEntrySerial||0)+1;
  G.pendingInfinityEntry={id:String(G.matchId)+':infinity:'+serial,owner:pi,driver:activeHumanSeat(),kind,...details,duration,endsAt:Date.now()+duration};
  locked=true;G.actionLocked=true;selected=selectedSpell=previewHandId=null;
  closeCardZoom();render();
}
function queueStoneEntry(pi,spell,c,continuation){
  queueInfinityEntry(pi,'stone',{stone:spell.name,spellId:spell.id,followerId:c.id,follower:{...c},continuation},INFINITY_STONE_MS);
}
function queueThanosSnap(pi,c){
  const p=G.players[pi],targets=zone=>shuffle(zone.filter(x=>!isDestructionImmune(x))).slice(0,Math.ceil(zone.length/2)).map(x=>x.id);
  queueInfinityEntry(pi,'snap',{followerId:c.id,sourceNumber:String(c.number),deckIds:targets(p.deck),handIds:targets(p.hand)},THANOS_SNAP_MS);
}
function syncInfinityEntry(){
  const e=G?.pendingInfinityEntry;
  if(!e||G.winner){clearInfinityEntry(!G?.winner);return;}
  try{window.syncInfinityVisual?.(e);}catch(error){console.warn('Infinity visual:',error);window.stopInfinityVisual?.(true);}
  if(infinityTimerId===e.id)return;
  if(infinityTimer!==null)clearTimeout(infinityTimer);
  infinityTimerId=e.id;
  const finish=()=>{
    infinityTimer=null;
    if(G?.pendingInfinityEntry?.id!==e.id||G.winner){clearInfinityEntry(false);return;}
    if(onlineMode&&activeHumanSeat()!==e.driver)return;
    if(!finishInfinityEntry(e.id))infinityTimer=setTimeout(finish,80);
  };
  infinityTimer=setTimeout(finish,Math.max(0,Math.min(e.duration,e.endsAt-Date.now())));
}
function finishInfinityEntry(id){
  const e=G?.pendingInfinityEntry;
  if(!e||e.id!==id||G.winner||Date.now()<e.endsAt)return false;
  if(onlineMode&&(activeHumanSeat()!==e.driver||!canOperateEffect(e.driver)||!window.DAISHUGO_ONLINE_ADAPTER?.hasCommittedInfinityEntry?.(id)))return false;
  const p=G.players[e.owner];
  delete G.pendingInfinityEntry;clearInfinityEntry(true);locked=false;G.actionLocked=false;
  if(e.kind==='stone'){
    const spell=p.grave.find(x=>x.id===e.spellId&&x.name===e.stone);
    const c=G.field.find(x=>x.card.id===e.followerId)?.card||e.follower;
    if(spell&&c){
      p.usedInfinityStones=[...new Set([...(p.usedInfinityStones||[]),spell.name])];
      if(!applyInfinityStone(e.owner,spell,c,e.continuation))continueFollowerPlay(e.owner,c,e.continuation||{});
    }
  }else{
    startEffectResults(e.owner,'サノス');
    const deck=p.deck.filter(x=>e.deckIds.includes(x.id)&&!isDestructionImmune(x));
    p.deck=p.deck.filter(x=>!deck.includes(x));
    for(const x of deck){resetSunrakuEffect(x);p.grave.push(x);queueDestroyedTrigger(p,x,'サノス',e.sourceNumber);}
    let handCount=0;
    for(const id of e.handIds){if(destroyHandCard(p,p.hand.find(x=>x.id===id),'サノス',e.sourceNumber))handCount++;}
    for(const x of p.hand.filter(x=>x.kind==='follower')){x.cost=0;x.thanosZeroCost=true;}
    log('サノス：山札'+deck.length+'枚・手札'+handCount+'枚をランダムに破壊し、残った手札のフォロワーのコストを0にしました。');
    collectEffectResults(true);G.effectResultContext=null;
  }
  afterAction(e.owner);notifyGameChanged();return true;
}

// V15: a field-entry cut-in, serialized so all three/four seats pause at once.
// The card has already been paid for and placed; BP effect resolves only after 2 seconds.
const PANTHER_ENTRY_MS=2000;
let pantherTimer=null,pantherTimerId=null;
function clearPantherEntry(resume=true){
  if(pantherTimer!==null)clearTimeout(pantherTimer);
  pantherTimer=null;pantherTimerId=null;
  window.stopPantherVisual?.(resume);
}
function queuePantherEntry(pi,c,continuation){
  G.pantherEntrySerial=(G.pantherEntrySerial||0)+1;
  G.pendingPantherEntry={id:String(G.matchId)+':panther:'+G.pantherEntrySerial,owner:pi,driver:activeHumanSeat(),cardId:c.id,continuation,duration:PANTHER_ENTRY_MS,endsAt:Date.now()+PANTHER_ENTRY_MS};
  locked=true;G.actionLocked=true;selected=selectedSpell=previewHandId=null;
  closeCardZoom();render();
}
function syncPantherEntry(){
  const e=G?.pendingPantherEntry;
  if(!e||G.winner){clearPantherEntry(!G?.winner);return;}
  try{window.syncPantherVisual?.(e);}catch(error){console.warn('Panther visual:',error);window.stopPantherVisual?.(true);}
  if(pantherTimerId===e.id)return;
  if(pantherTimer!==null)clearTimeout(pantherTimer);
  pantherTimerId=e.id;
  const finish=()=>{
    pantherTimer=null;
    if(G?.pendingPantherEntry?.id!==e.id||G.winner){clearPantherEntry(false);return;}
    if(onlineMode&&activeHumanSeat()!==e.driver)return;
    if(!finishPantherEntry(e.id))pantherTimer=setTimeout(finish,80);
  };
  pantherTimer=setTimeout(finish,Math.max(0,Math.min(e.duration,e.endsAt-Date.now())));
}
function finishPantherEntry(id){
  const e=G?.pendingPantherEntry;
  if(!e||e.id!==id||G.winner||Date.now()<e.endsAt)return false;
  if(onlineMode&&(activeHumanSeat()!==e.driver||!canOperateEffect(e.driver)||!window.DAISHUGO_ONLINE_ADAPTER?.hasCommittedPantherEntry?.(id)))return false;
  const entry=G.field.find(x=>x.player===e.owner&&x.card.id===e.cardId&&x.card.name==='ブラックパンサー');
  delete G.pendingPantherEntry;clearPantherEntry(true);locked=false;G.actionLocked=false;
  if(entry)continueFollowerPlay(e.owner,entry.card,{...e.continuation,pantherShown:true});
  afterAction(e.owner);notifyGameChanged();
  return true;
}


// OB6 update: Bocchi's lone-field destruction waits for the committed five-second cut-in.
const BOCCHI_ENTRY_MS=5000, BOCCHI_BGM_MS=233718;
let bocchiTimer=null,bocchiTimerId=null,lastBocchiBgmId=null;
function clearBocchiEntry(resume=true){
  if(bocchiTimer!==null)clearTimeout(bocchiTimer);
  bocchiTimer=null;bocchiTimerId=null;
  window.stopBocchiVisual?.(resume);
}
function queueBocchiEntry(top,flowPlayer){
  const serial=G.bocchiEntrySerial=(G.bocchiEntrySerial||0)+1;
  G.pendingBocchiEntry={id:String(G.matchId)+':bocchi:'+serial,owner:top.player,driver:activeHumanSeat(),flowPlayer,cardId:top.card.id,duration:BOCCHI_ENTRY_MS,endsAt:Date.now()+BOCCHI_ENTRY_MS};
  locked=true;G.actionLocked=true;selected=selectedSpell=previewHandId=null;
  closeCardZoom();
  log('後藤ひとり：手札破壊効果発動前に5秒間試合を停止します。');
  render();
}
function syncBocchiBgm(){
  const e=G?.bocchiBgmEvent;
  if(!e||G.winner||lastBocchiBgmId===e.id)return;
  lastBocchiBgmId=e.id;
  const elapsed=Math.max(0,Date.now()-e.startedAt);
  if(elapsed>=BOCCHI_BGM_MS)return;
  try{startCharacterBgm('./effects4/bocchi-bgm.mp3',{resumeAt:elapsed/1000});}catch(error){console.warn('Bocchi BGM:',error);}
}
function syncBocchiEntry(){
  const e=G?.pendingBocchiEntry;
  if(!e||G.winner){
    // On scene completion, the new character BGM replaces the previous one.
    clearBocchiEntry(!G?.winner&&(!G?.bocchiBgmEvent||lastBocchiBgmId===G.bocchiBgmEvent.id));
    syncBocchiBgm();return;
  }
  try{window.syncBocchiVisual?.(e);}catch(error){console.warn('Bocchi visual:',error);window.stopBocchiVisual?.(true);}
  if(bocchiTimerId===e.id)return;
  if(bocchiTimer!==null)clearTimeout(bocchiTimer);
  bocchiTimerId=e.id;
  const finish=()=>{
    bocchiTimer=null;
    if(G?.pendingBocchiEntry?.id!==e.id||G.winner){clearBocchiEntry(false);return;}
    if(onlineMode&&activeHumanSeat()!==e.driver)return;
    if(!finishBocchiEntry(e.id))bocchiTimer=setTimeout(finish,80);
  };
  bocchiTimer=setTimeout(finish,Math.max(0,Math.min(e.duration,e.endsAt-Date.now())));
}
function finishBocchiEntry(id){
  const e=G?.pendingBocchiEntry;
  if(!e||e.id!==id||G.winner||Date.now()<e.endsAt)return false;
  if(onlineMode&&(activeHumanSeat()!==e.driver||!canOperateEffect(e.driver)||!window.DAISHUGO_ONLINE_ADAPTER?.hasCommittedBocchiEntry?.(id)))return false;
  const top=G.field.at(-1),p=G.players[e.owner];
  const valid=G.field.length===1&&top?.card.id===e.cardId&&top.card.name==='後藤ひとり'&&top.player===e.owner;
  delete G.pendingBocchiEntry;clearBocchiEntry(!valid);locked=false;G.actionLocked=false;
  const count=valid?Math.min(3,p.hand.length):0;
  if(count){
    G.bocchiBgmEvent={id:e.id,startedAt:Date.now()};
    syncBocchiBgm();
    beginExcelChoice({actor:e.owner,owner:e.owner,source:top.card.name,stage:'bocchiFlowDestroy',ids:p.hand.map(x=>x.id),min:count,max:count,flowPlayer:e.flowPlayer,fieldCardId:e.cardId});
  }else flow(e.flowPlayer);
  render();
  if(isCpuTurn()&&!hasPendingEffect())cpuLoop();
  notifyGameChanged();return true;
}


// OB6: Frieren's entry is a shared, timed phase. Unlike other cut-ins, the existing battle BGM is untouched.
// Original supplied MP3 container duration 1.044898s, rounded up to the nearest millisecond.
const FRIEREN_ENTRY_MS=1045;
let frierenTimer=null,frierenTimerId=null;
function clearFrierenEntry(){
  if(frierenTimer!==null)clearTimeout(frierenTimer);
  frierenTimer=null;frierenTimerId=null;
  window.stopFrierenVisual?.();
}
function queueFrierenEntry(pi,c,continuation){
  const serial=G.frierenEntrySerial=(G.frierenEntrySerial||0)+1;
  G.pendingFrierenEntry={id:String(G.matchId)+':frieren:'+serial,owner:pi,driver:activeHumanSeat(),cardId:c.id,continuation,duration:FRIEREN_ENTRY_MS,endsAt:Date.now()+FRIEREN_ENTRY_MS};
  locked=true;G.actionLocked=true;selected=selectedSpell=previewHandId=null;
  closeCardZoom();render();
}
function syncFrierenEntry(){
  const e=G?.pendingFrierenEntry;
  if(!e||G.winner){clearFrierenEntry();return;}
  try{window.syncFrierenVisual?.(e);}catch(error){console.warn('Frieren visual:',error);window.stopFrierenVisual?.();}
  if(frierenTimerId===e.id)return;
  if(frierenTimer!==null)clearTimeout(frierenTimer);
  frierenTimerId=e.id;
  const finish=()=>{
    frierenTimer=null;
    if(G?.pendingFrierenEntry?.id!==e.id||G.winner){clearFrierenEntry();return;}
    if(Date.now()<e.endsAt){frierenTimer=setTimeout(finish,e.endsAt-Date.now());return;}
    // Remove the scene at its deadline even if a remote commitment is delayed.
    // Only the authoritative seat may advance the card effect and the match.
    window.stopFrierenVisual?.();
    if(onlineMode&&activeHumanSeat()!==e.driver)return;
    if(!finishFrierenEntry(e.id))frierenTimer=setTimeout(finish,80);
  };
  frierenTimer=setTimeout(finish,Math.max(0,e.endsAt-Date.now()));
}
function finishFrierenEntry(id){
  const e=G?.pendingFrierenEntry;
  if(!e||e.id!==id||G.winner||Date.now()<e.endsAt)return false;
  if(onlineMode&&(activeHumanSeat()!==e.driver||!canOperateEffect(e.driver)||!window.DAISHUGO_ONLINE_ADAPTER?.hasCommittedFrierenEntry?.(id)))return false;
  const entry=G.field.find(x=>x.player===e.owner&&x.card.id===e.cardId&&x.card.name==='フリーレン');
  delete G.pendingFrierenEntry;clearFrierenEntry();locked=false;G.actionLocked=false;
  if(entry)continueFollowerPlay(e.owner,entry.card,{...e.continuation,frierenShown:true});
  afterAction(e.owner);notifyGameChanged();return true;
}


// OB6: the entry phase commits one shared target list before any visuals or card effects.
// The audio assets are unmodified: Iron Man MP3 1.880816s; Goblin MP3 1.436735s.
const IRON_ENTRY_MS=1881,GOBLIN_ENTRY_MS=3000,GOBLIN_CUE_MS=1437;
let marvelTimer=null,marvelTimerId=null;
function chooseGoblinTargets(pi){
  const targets=[];
  G.players.forEach((op,seat)=>{
    if(seat===pi)return;
    const cards=shuffle(op.hand.filter(x=>x.kind==='follower'&&x.number!=='L')).slice(0,2);
    for(const card of cards)targets.push({seat,id:card.id});
  });
  return targets;
}
function applyGoblinTargets(pi,targets){
  for(let seat=0;seat<G.players.length;seat++){
    if(seat===pi)continue;
    const op=G.players[seat],ids=new Set(targets.filter(t=>t.seat===seat).map(t=>t.id));
    const cards=op.hand.filter(x=>ids.has(x.id)&&x.kind==='follower'&&x.number!=='L').slice(0,2);
    for(const card of cards)card.goblinNumberDelta=(card.goblinNumberDelta||0)-1;
    if(cards.length)log('グリーンゴブリン：'+op.name+'の手札のフォロワー'+cards.length+'枚の数字を-1しました。');
  }
}
function clearMarvelEntry(){
  if(marvelTimer!==null)clearTimeout(marvelTimer);
  marvelTimer=null;marvelTimerId=null;
  window.stopMarvelVisual?.();
}
function queueMarvelEntry(pi,c,continuation){
  const kind=c.name==='アイアンマン'?'iron':'goblin';
  const duration=kind==='iron'?IRON_ENTRY_MS:GOBLIN_ENTRY_MS;
  const targets=kind==='iron'?[]:chooseGoblinTargets(pi);
  const serial=G.marvelEntrySerial=(G.marvelEntrySerial||0)+1;
  G.pendingMarvelEntry={id:String(G.matchId)+':marvel:'+serial,kind,owner:pi,driver:activeHumanSeat(),cardId:c.id,continuation,targets,duration,cueDuration:kind==='iron'?IRON_ENTRY_MS:GOBLIN_CUE_MS,endsAt:Date.now()+duration};
  locked=true;G.actionLocked=true;selected=selectedSpell=previewHandId=null;
  closeCardZoom();render();
}
function syncMarvelEntry(){
  const e=G?.pendingMarvelEntry;
  if(!e||G.winner){clearMarvelEntry();return;}
  try{window.syncMarvelVisual?.(e);}catch(error){console.warn('Marvel visual:',error);window.stopMarvelVisual?.();}
  if(marvelTimerId===e.id)return;
  if(marvelTimer!==null)clearTimeout(marvelTimer);
  marvelTimerId=e.id;
  const finish=()=>{
    marvelTimer=null;
    if(G?.pendingMarvelEntry?.id!==e.id||G.winner){clearMarvelEntry();return;}
    if(Date.now()<e.endsAt){marvelTimer=setTimeout(finish,e.endsAt-Date.now());return;}
    window.stopMarvelVisual?.();
    if(onlineMode&&activeHumanSeat()!==e.driver)return;
    if(!finishMarvelEntry(e.id))marvelTimer=setTimeout(finish,80);
  };
  marvelTimer=setTimeout(finish,Math.max(0,e.endsAt-Date.now()));
}
function finishMarvelEntry(id){
  const e=G?.pendingMarvelEntry;
  if(!e||e.id!==id||G.winner||Date.now()<e.endsAt)return false;
  if(onlineMode&&(activeHumanSeat()!==e.driver||!canOperateEffect(e.driver)||!window.DAISHUGO_ONLINE_ADAPTER?.hasCommittedMarvelEntry?.(id)))return false;
  const expected=e.kind==='iron'?'アイアンマン':'グリーンゴブリン';
  const entry=G.field.find(x=>x.player===e.owner&&x.card.id===e.cardId&&x.card.name===expected);
  delete G.pendingMarvelEntry;clearMarvelEntry();locked=false;G.actionLocked=false;
  if(entry){
    if(e.kind==='goblin')entry.card.goblinEntryTargets=e.targets;
    try{continueFollowerPlay(e.owner,entry.card,{...e.continuation,marvelShown:true});}
    finally{delete entry.card.goblinEntryTargets;}
  }
  afterAction(e.owner);notifyGameChanged();return true;
}

// Required cards transcribed from the updated deck workbook (2026-12-09).
const strategyCores = {
  "ドゥームお父様": [
    "球磨川禊",
    "ベルエンジェル",
    "ホルス",
    "ぐら",
    "円堂守",
    "鹿目まどか",
    "ぜんまいざむらい",
    "ドクタードゥーム",
    "バターカップ",
    "ぐり",
    "バン",
    "ヒソカ",
    "碇ゲンドウ",
    "夜神月",
    "ウェスカー",
    "お父様",
    "アルセウスフォン",
    "ヴィブラニウム",
    "セレブロ"
  ],
  "キャプテン英種族": [
    "さくらももこ",
    "リボンちゃん",
    "ルクソード",
    "マリオ",
    "スパイダーマン",
    "竈門炭治郎",
    "ソラ",
    "ゾロリ",
    "円堂守",
    "バターカップ",
    "ぜんまいざむらい",
    "キャプテン・アメリカ",
    "ソニック",
    "アヴァ",
    "星野アイ",
    "ロクサス",
    "サイタマ",
    "ヴィブラニウム",
    "セレブロ"
  ],
  "千束たきなエクゾディア": [
    "さくらももこ",
    "リボンちゃん",
    "フグ田サザエ",
    "封印されしエクゾディア",
    "錦木千束",
    "ホルス",
    "ぐら",
    "封印されし者の右腕",
    "円堂守",
    "封印されし者の左腕",
    "ハルク",
    "ぜんまいざむらい",
    "封印されし者の右足",
    "井ノ上たきな",
    "ぐり",
    "封印されし者の左足",
    "ヴィブラニウム",
    "スーパーキノコ",
    "セレブロ"
  ],
  "佐野万次郎・抗争ロクサス": [
    "さくらももこ",
    "ベルエンジェル",
    "スヌーピー",
    "花垣武道",
    "スルト",
    "竈門炭治郎",
    "ソラ",
    "オールマイト",
    "円堂守",
    "ハルク",
    "バターカップ",
    "ヨッシー",
    "青眼の白龍",
    "雪ミク",
    "バロン・サメディ",
    "ロクサス",
    "佐野万次郎",
    "サイタマ",
    "鬼人薬"
  ],
  "ドゥーム・エクゾディア": [
    "さくらももこ",
    "フグ田サザエ",
    "封印されしエクゾディア",
    "錦木千束",
    "ホルス",
    "封印されし者の右腕",
    "鹿目まどか",
    "円堂守",
    "封印されし者の左腕",
    "ドクタードゥーム",
    "封印されし者の右足",
    "井ノ上たきな",
    "アルル",
    "封印されし者の左足",
    "ネク",
    "碇ゲンドウ",
    "お父様",
    "ヴィブラニウム",
    "スーパーキノコ"
  ],
  "ゾーマ革命": [
    "さくらももこ",
    "リボンちゃん",
    "球磨川禊",
    "ぐら",
    "梅喧",
    "鹿目まどか",
    "円堂守",
    "ソラ",
    "ぜんまいざむらい",
    "バターカップ",
    "大魔王ゾーマ",
    "ぐり",
    "アルル",
    "シェリー＆ブラゴ",
    "ネク",
    "ともだち",
    "うちはマダラ",
    "アルセウスフォン",
    "セレブロ"
  ],
  "セーラームーン・霊種族破壊": [
    "アヤシシ",
    "スヌーピー",
    "リボンちゃん",
    "ジバニャン",
    "ぐら",
    "竈門炭治郎",
    "セーラームーン",
    "ティンカーベル",
    "ソラ",
    "バターカップ",
    "チャク",
    "ぐり",
    "しずくちゃん",
    "レム",
    "ドラパルト",
    "戸愚呂弟",
    "ロクサス",
    "サイタマ",
    "アルセウスフォン"
  ],
  "メルゼナ・龍種族制圧": [
    "ルクソード",
    "リオレウス",
    "メルゼナ",
    "ソラ",
    "ヨッシー",
    "チャク",
    "青眼の白龍",
    "マガイマガド",
    "ドラパルト",
    "ダセット",
    "ネルギガンテ",
    "ジェネシスドラゴン",
    "夜神月",
    "ロクサス",
    "ニューワード",
    "サイタマ",
    "キュリア",
    "サラマンダーブレス"
  ],
  "マスターオブマスター・封鎖": [
    "ルクソード",
    "ネート",
    "さくらももこ",
    "リボンちゃん",
    "梅喧",
    "スパイダーマン",
    "竈門炭治郎",
    "キュアレモネード",
    "関東野菜連合",
    "チャク",
    "成歩堂龍一",
    "ダセット",
    "サタン",
    "ネク",
    "オーマジオウ",
    "夜神月",
    "ゴジラ",
    "マスターオブマスター",
    "サイタマ",
    "セレブロ",
    "鬼人薬"
  ]
};
const [fatherDeck, captainDeck, chizukuDeck, sanoDeck, doomExodiaDeck, zomaDeck, spiritDeck, dragonDeck, lockdownDeck] = Object.keys(strategyCores);
const bodyName = '封印されしエクゾディア';
function exodiaPlan(p) {
  return [chizukuDeck, doomExodiaDeck].includes(p.strategy) &&
    !p.grave.some(c => c.name === bodyName || currentNumberLabel(c) === 'L') &&
    (!p.grave.some(c => currentNumberLabel(c) === '7') ||
      (p.strategy === doomExodiaDeck && !p.doomResolved && [...p.deck,...p.hand].some(c=>c.name==='ドクタードゥーム')));
}
function buildStrategyDeck(strategy) {
  const names = strategyCores[strategy];
  const pool = DATA.catalog.filter(c => ONLINE_IMPLEMENTED_NAMES.has(c.name));
  const result = {};
  for (const group of ['1','2','3','4','5','6','7','L','S']) {
    const cards = pool.filter(c => (c.kind === 'spell' ? 'S' : String(c.number)) === group);
    const core = cards.filter(c => names.includes(c.name));
    const size = group === 'S' ? 5 : group === 'L' ? 2 : 4;
    const candidates = cards.filter(c => !names.includes(c.name) && !EXODIA_PARTS.includes(c.name) && c.name !== bodyName);
    const ranked = candidates.map(c => {
      let fit = 2 + (3-c.cost)*0.6;
      if(window.DAISHUGO_OB5_CARD_NAMES.includes(c.name))fit += 5;
      if(strategy===spiritDeck && isSpirit(c))fit+=14;
      if(strategy===dragonDeck && c.tribe==='龍種族')fit+=14;
      if(strategy===lockdownDeck && /破壊|引く|出せな/.test(c.effect))fit+=7;
      if (/引く|手札に加え/.test(c.effect)) fit += 2;
      if (strategy === captainDeck && c.tribe === '英種族' && c.cost <= 1) fit += 10;
      if (strategy === sanoDeck) fit += (c.bp || 0)/1300;
      if (strategy === zomaDeck && (c.tribe === '魔種族' || Number(c.number)<=3)) fit += 5;
      if ([doomExodiaDeck,chizukuDeck].includes(strategy) && /自分の手札.*破壊|墓地から.*手札/.test(c.effect)) fit += 5;
      if (strategy === fatherDeck && /引く|手札に加え|数字4/.test(c.effect)) fit += 4;
      if (c.name === '鬼人薬' && [sanoDeck,fatherDeck].includes(strategy)) fit += 12;
      if (c.name === 'ロクサス' && names.includes('ソラ')) fit += 15;
      return {c, key: -Math.log(1-Math.random()) / (fit*fit)};
    }).sort((a,b)=>a.key-b.key);
    result[group] = [...core,...ranked.slice(0,size-core.length).map(x=>x.c)].map(c=>c.name);
  }
  const validation=validateDeckNames(result,true,false);
  if (!validation.ok || !names.every(n=>Object.values(result).flat().includes(n))) throw Error('V0.5 デッキ構築：'+strategy);
  return result;
}
function openingPriority(c,p) {
  if(exodiaPlan(p)){
    if(p.strategy===doomExodiaDeck && c.number==='7' && p.hand.some(x=>['ドクタードゥーム','鹿目まどか'].includes(x.name)))return 120;
    if(EXODIA_PARTS.includes(c.name))return 100;
    if(['7','L'].includes(c.number) || c.name===bodyName)return -110;
  }
  if(c.name==='ソラ' && [...p.hand,...p.deck].some(x=>x.name==='ロクサス'))return 105;
  return -doomPriority(c,p);
}
function strategyPriority(c,p) {
  const custom=newStrategyPriority(c,p);
  if(custom!=null)return custom;
  const has=n=>p.hand.some(x=>x.name===n);
  if(exodiaPlan(p)){
    if(c.name==='ドクタードゥーム' && !p.doomResolved)return 45;
    if(c.name===bodyName)return p.strategy===doomExodiaDeck && !p.doomResolved && !canWinWithExodia(p)?15:38;
    if(c.name==='錦木千束' && p.deck.some(x=>EXODIA_PARTS.includes(x.name)))return 40;
    if(c.name==='井ノ上たきな')return p.hand.some(x=>EXODIA_PARTS.includes(x.name))?42:22;
    if(EXODIA_PARTS.includes(c.name))return 25;
  }
  const order=p.strategy===captainDeck?['キャプテン・アメリカ','ゾロリ','さくらももこ','スパイダーマン']:
    p.strategy===sanoDeck?['佐野万次郎','花垣武道','ロクサス','鬼人薬']:
    p.strategy===zomaDeck?['大魔王ゾーマ','うちはマダラ','鹿目まどか','ネク']: [];
  const i=order.indexOf(c.name);
  if(i>=0 && !(c.name==='大魔王ゾーマ' && p.zomaPlayed))return 33-i*4;
  if(['ぐり','ぐら'].includes(c.name)&&has(c.name==='ぐり'?'ぐら':'ぐり'))return 18;
  return null;
}
// Estimate unseen rank slots from public original ranks. A rank can be in
// either hidden zone; use the public hand size to estimate immediate replies.
function opponentForecast(pi) {
  return G.players.flatMap((op,i)=>{
    if(i===pi || op.passed)return [];
    const unseen=[0,4,4,4,4,4,4,4,2];
    const visible=[...op.grave,...G.field.filter(e=>e.player===i).map(e=>e.card)];
    for(const c of visible)if(c.kind==='follower'){
      const rank=c.number==='L'?8:Number(c.number);
      unseen[rank]=Math.max(0,unseen[rank]-1);
    }
    const body=expectedNames(op,i).find(x=>x.name===bodyName);
    return [{unseen, body:body?.hand||0, hand:op.hand.length, deck:op.deck.length, cost:op.cost,
      parts:new Set(op.grave.filter(c=>EXODIA_PARTS.includes(c.name)).map(c=>c.name)).size,
      blocked:op.grave.some(c=>['7','L'].includes(currentNumberLabel(c)))}];
  });
}
function replyChance(c, opponents) {
  const rank=fieldNumber(c);
  let noReply=1;
  for(const o of opponents){
    const total=Math.max(1,o.hand+o.deck);
    let stronger=0;
    for(let n=1;n<=8;n++) {
      const wins=n===rank?0.45:n===8|| (rank!==8 && (G.revolution?n<rank:n>rank))?1:0;
      stronger+=o.unseen[n]*wins;
    }
    const fraction=G.conflict?Math.max(.05,1-(c.bp||0)/15000):stronger/total;
    noReply*=Math.pow(1-Math.min(.98,fraction*(o.cost+1)/4),o.hand);
  }
  return 1-noReply;
}
function strategyPlayScore(c,p,spell) {
  const custom=newStrategyPlayScore(c,p,spell);
  if(custom!=null)return custom;
  const name=c.name, h=p.hand, rank=fieldNumber(c);
  const parts=h.filter(x=>EXODIA_PARTS.includes(x.name)).length;
  if(exodiaPlan(p)){
    if(name===bodyName)return canWinWithExodia(p)?5000:-160;
    if(c.number==='L' || rank===7 && !(p.strategy===doomExodiaDeck && !p.doomResolved))return -70;
    if(name==='ドクタードゥーム' && !p.doomResolved)return 65;
    if(name==='錦木千束')return Math.min(3,p.deck.filter(x=>EXODIA_PARTS.includes(x.name)).length)*13;
    if(name==='井ノ上たきな')return parts?parts*21:-18;
    if(['ネク','ハルク','フグ田サザエ'].includes(name))return parts?25:h.some(x=>x.name===bodyName)&&name==='フグ田サザエ'?-70:0;
    if(EXODIA_PARTS.includes(name))return 12;
  }
  if(p.strategy===captainDeck){
    if(name==='キャプテン・アメリカ'){
      const partners=h.filter(x=>x!==c && x.tribe==='英種族' && effectiveCost(x,p)<=1);
      return partners.length?Math.min(2,partners.length)*14+(!G.field.length&&partners.some(x=>x.name==='ゾロリ')?30:0):-18;
    }
    if(name==='ゾロリ' && h.some(x=>x.name==='キャプテン・アメリカ'))return -18;
    if(name==='リボンちゃん' && p.grave.some(x=>x.name==='キャプテン・アメリカ'))return 25;
  }
  if(p.strategy===sanoDeck){
    if(name==='佐野万次郎')return G.conflict?-50:h.filter(x=>x.bp>=8000).length*10+5;
    if(name==='花垣武道' && !G.conflict)return 25;
    if(name==='ソラ' && !p.grave.some(x=>x.name==='ソラ'))return 14;
    if(G.conflict)return Math.min(10,(c.bp||0)/1200)+(spell?.name==='鬼人薬'?5:0);
  }
  if(p.strategy===zomaDeck){
    if(name==='大魔王ゾーマ')return p.zomaPlayed?0:45;
    const low=h.filter(x=>x!==c && x.kind==='follower' && fieldNumber(x)<=3).length;
    const high=h.filter(x=>x!==c && x.kind==='follower' && fieldNumber(x)>=6).length;
    if(name==='うちはマダラ'||name==='シェリー＆ブラゴ'||(name==='ともだち' && G.players.flatMap(o=>o.grave).filter(x=>x.number==='L').length===6))
      return (G.revolution?-1:1)*(low-high)*10-(p.zomaPlayed?0:14);
    if(!G.revolution && rank>=6 && c.number!=='L')return 15;
    if(p.zomaPlayed && !G.revolution && rank<=3)return -10;
  }
  return 0;
}
const primaryCards = {
  [fatherDeck]:['ドクタードゥーム','お父様'],[captainDeck]:['キャプテン・アメリカ'],
  [chizukuDeck]:['錦木千束','井ノ上たきな'],[sanoDeck]:['佐野万次郎'],
  [doomExodiaDeck]:['ドクタードゥーム','錦木千束'],[zomaDeck]:['大魔王ゾーマ','うちはマダラ'],
  [spiritDeck]:['セーラームーン','レム'],[dragonDeck]:['メルゼナ','キュリア'],[lockdownDeck]:['マスターオブマスター']
};
// A public card shared by many decks is weaker evidence than a unique anchor.
function expectedNames(op, seat) {
  const seen=new Set([...op.grave,...G.field.filter(e=>e.player===seat).map(e=>e.card)].map(c=>c.name));
  const profiles=Object.values(strategyCores);
  const weights=profiles.map(core=>1+core.reduce((sum,name)=>{
    if(!seen.has(name))return sum;
    return sum+2/profiles.filter(other=>other.includes(name)).length;
  },0)**2);
  const total=weights.reduce((a,b)=>a+b,0), unknown=Math.max(1,op.hand.length+op.deck.length);
  const names=new Map();
  profiles.forEach((core,i)=>core.forEach(name=>{
    if(!seen.has(name))names.set(name,(names.get(name)||0)+weights[i]/total);
  }));
  return [...names].map(([name,present])=>({name,hand:present*op.hand.length/unknown,deck:present*op.deck.length/unknown}));
}
function predictedFollower(seat, pool) {
  const legal=new Set(pool.map(c=>c.name));
  return expectedNames(G.players[seat],seat).filter(x=>legal.has(x.name)).sort((a,b)=>b.hand-a.hand)[0]?.name;
}
function notePrediction(pi,p,pool) {
  const scores=new Map();
  G.players.forEach((op,i)=>{
    if(i===pi)return;
    for(const x of expectedNames(op,i)){
      let value=x.hand+x.deck*.8;
      if(hasFather(p) && ['ルクソード','ルーファウス'].includes(x.name))value+=2;
      if(x.name===bodyName && op.grave.some(c=>EXODIA_PARTS.includes(c.name)))value+=1;
      scores.set(x.name,(scores.get(x.name)||0)+value);
    }
  });
  return pool.filter(c=>scores.has(c.name) && !p.deck.some(x=>x.name===c.name))
    .sort((a,b)=>scores.get(b.name)-scores.get(a.name))[0]?.name;
}

// Workbook strategies are explicit heuristics; opponent estimates use public evidence only.
function newStrategyPriority(c,p){
 const has=n=>p.hand.some(x=>x.name===n), n=c.name;
 if(p.strategy===spiritDeck){
  if(n==='セーラームーン')return p.sailorMoonGranted?1:65;
  if(n==='レム')return p.sailorMoonGranted?44:22;
  if(n==='ジバニャン')return has('レム')?24:12;
  if(n==='ぐら')return has('ぐり')?38:18;
  if(n==='ぐり')return has('ぐら')?35:12;
  if(n==='アルセウスフォン')return !p.sailorMoonGranted?48:20;
  if(['しずくちゃん','ロクサス','戸愚呂弟'].includes(n))return p.deck.length<8?24:12;
 }
 if(p.strategy===dragonDeck){
  if(n==='メルゼナ')return has('キュリア')?55:28;
  if(n==='キュリア')return G.revolution?4:has('メルゼナ')?58:25;
  if(n==='リオレウス')return has('メルゼナ')?12:35;
  if(['青眼の白龍','ヨッシー'].includes(n))return G.conflict?35:18;
  if(['ジェネシスドラゴン','ロクサス'].includes(n))return p.deck.length<8?30:14;
 }
 if(p.strategy===lockdownDeck){
  if(n==='マスターオブマスター')return p.masterCost||p.masterPendingCost?0:60;
  if(n==='ルクソード' && has('マスターオブマスター'))return 2;
  if(['サタン','成歩堂龍一','夜神月'].includes(n))return publicComboThreat(p)?36:8;
  if(['ネート','梅喧','キュアレモネード','スパイダーマン','ダセット'].includes(n))return 22;
 }
 if([spiritDeck,dragonDeck,lockdownDeck].includes(p.strategy)){
  if(n==='チャク')return stateResetValue(p)>0?38:2;
  if(n==='ソラ' && [...p.hand,...p.deck].some(x=>x.name==='ロクサス'))return 12;
  if(n==='リボンちゃん')return p.deck.length>3?10:0;
  if(n==='サイタマ')return 18;
  return 0;
 }
 return null;
}
function publicComboThreat(p){
 return G.players.some((o,i)=>o!==p && [...o.grave,...G.field.filter(e=>e.player===i).map(e=>e.card)].some(c=>EXODIA_PARTS.includes(c.name)||['ドクタードゥーム','錦木千束','大魔王ゾーマ'].includes(c.name)));
}
function stateResetValue(p){
 const cards=p.hand.filter(c=>c.kind==='follower'&&c.number!=='L');
 if(G.revolution)return cards.filter(c=>fieldNumber(c)>=5).length*7-cards.filter(c=>fieldNumber(c)<=2).length*7;
 if(G.conflict)return cards.filter(c=>effectiveBP(c)<7000).length*5-cards.filter(c=>effectiveBP(c)>=10000).length*5;
 return -12;
}
function newStrategyPlayScore(c,p,spell){
 if(![spiritDeck,dragonDeck,lockdownDeck].includes(p.strategy))return null;
 const n=c.name, other=p.hand.filter(x=>x!==c&&x.kind==='follower'), late=p.deck.length<=4;
 const urgent=G.players.some(o=>o!==p&&o.hand.length+o.deck.length<=4), combo=publicComboThreat(p);
 if(n==='チャク')return stateResetValue(p);
 if(n==='ソラ'&&p.deck.some(x=>x.name==='ロクサス'))return 15;
 if(n==='リボンちゃん')return late?-18:p.grave.some(x=>['レム','成歩堂龍一','サタン'].includes(x.name))?22:0;
 if(n==='ルクソード')return p.hand.some(x=>x.name==='マスターオブマスター')?-65:combo?20:-12;
 if(n==='ネク' && urgent)return -18;
 if(p.strategy===spiritDeck){
  if(n==='セーラームーン')return p.sailorMoonGranted?-12:55;
  if(n==='レム')return Math.min(2,other.filter(isSpirit).length)*(p.sailorMoonGranted?20:10)+(other.some(x=>x.name==='ジバニャン')?22:0);
  if(n==='ジバニャン'&&other.some(x=>x.name==='レム'))return -24;
  if(n==='ぐり'&&!p.sailorMoonGranted&&other.some(x=>x.name==='ぐら')&&p.deck.some(x=>x.name==='セーラームーン'))return -28;
  if(n==='ぐら'&&other.some(x=>x.name==='ぐり'))return p.sailorMoonGranted?18:35;
  if(['しずくちゃん','戸愚呂弟','ロクサス'].includes(n))return late?14:-6;
 }
 if(p.strategy===dragonDeck){
  if(n==='メルゼナ')return spell?.name==='キュリア'&&!G.revolution?65:G.qurioUsed?20:-32;
  if(n==='リオレウス'&&!other.some(x=>x.name==='メルゼナ'))return 22;
  if(n==='ジェネシスドラゴン')return p.deck.length?-16:24;
  if(n==='ネルギガンテ')return G.field.reduce((v,e)=>v+(G.players[e.player]===p?-9:7),0);
  if(n==='ニューワード')return other.filter(x=>fieldNumber(x)<=4).length*7;
 }
 if(p.strategy===lockdownDeck){
  if(n==='マスターオブマスター')return p.masterCost||p.masterPendingCost?-20:p.deck.length>4?55:8;
  if(n==='成歩堂龍一')return combo&&!urgent?28:-24;
  if(n==='サタン')return combo?26:8;
  if(n==='関東野菜連合')return G.players.some((o,i)=>o!==p&&[...o.grave,...G.field.filter(e=>e.player===i).map(e=>e.card)].some(x=>x.name==='ドクタードゥーム'))?-40:10;
  if(n==='ダセット')return combo?24:8;
  if(n==='スパイダーマン')return urgent?25:12;
  if(n==='オーマジオウ')return p.evenPlayedRound===G.turn?-15:8;
 }
 return 0;
}
function strategyDiscardScore(c,p){
 if(![spiritDeck,dragonDeck,lockdownDeck].includes(p.strategy))return null;
 if(c.name==='ベルエンジェル')return -35;
 if(p.strategy===spiritDeck&&c.name==='ジバニャン')return -45;
 let v=newStrategyPriority(c,p)+(c.kind==='spell'?8:0);
 if(c.kind==='follower'&&c.number!=='L')v+=(G.revolution?8-fieldNumber(c):fieldNumber(c))*1.5;
 return v;
}
function strategyForbiddenNumbers(p,count){
 const pi=G.players.indexOf(p), scores=Array.from({length:7},(_,i)=>({n:String(i+1),v:0}));
 for(const o of G.players){if(o===p)continue;
  for(const x of expectedNames(o,G.players.indexOf(o))){
   const c=DATA.catalog.find(c=>c.name===x.name);if(!c||c.kind!=='follower'||c.number==='L')continue;
   const slot=scores.find(s=>s.n===String(c.number));if(slot)slot.v+=x.hand*([4,5,7].includes(Number(c.number))?2:1);
  }
 }
 for(const c of p.hand){const slot=scores.find(s=>s.n===currentNumberLabel(c));if(slot)slot.v-=3;}
 return scores.sort((a,b)=>b.v-a.v).slice(0,count).map(s=>s.n);
}

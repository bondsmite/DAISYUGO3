(()=>{
 'use strict';if(window.top!==window.self)return;
 const menu=document.querySelector('.lobby');if(!menu)return;
 const button=document.createElement('button');button.type='button';button.className='pwa-install-btn';button.id='gameDataBtn';button.textContent='ゲームデータのダウンロード・更新';menu.append(button);
 const dialog=document.createElement('dialog');dialog.className='pwa-dialog';dialog.id='gameDataDialog';
 dialog.innerHTML='<h2>大集合 ゲームデータ</h2><p>初回は画像・音声を含むゲームデータをまとめて保存します。次回からは追加・変更されたファイルだけを取得します。</p><p>初回は約60MBです。オンライン対戦には通信接続が必要です。</p><progress id="gameDataProgress" max="100" value="0" style="width:100%"></progress><p id="gameDataStatus" role="status" aria-live="polite"></p><button id="gameDataStart" type="button" class="primary">ダウンロード・更新を開始</button><button id="gameDataApply" type="button" hidden>更新を反映して開き直す</button><button id="gameDataClose" type="button">閉じる</button>';
 document.body.append(dialog);const el=id=>document.getElementById(id),status=t=>el('gameDataStatus').textContent=t;
 let busy=false,worker;
 const inBattle=()=>document.getElementById('mainMenu')?.hidden||document.getElementById('onlineModeShell')?.classList.contains('open');
 const open=()=>{if(!dialog.open)dialog.showModal();};button.onclick=()=>{open();start();};
 el('gameDataClose').onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 async function getWorker(){
  if(!('serviceWorker' in navigator)||!window.isSecureContext)throw Error('HTTPSの公開URLから開いてください。ZIP内のHTMLを直接開いた場合はダウンロードできません。');
  const timeout=(promise,ms)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('更新管理の準備が完了しませんでした。公開先にsw.jsがあるか確認して再試行してください。')),ms))]);
  const reg=await timeout(navigator.serviceWorker.register(new URL('./sw.js',location.href),{scope:'./',updateViaCache:'none'}),20000);
  await timeout(reg.update(),20000);
  const next=reg.installing||reg.waiting||reg.active;
  if(!next)throw Error('更新管理を開始できませんでした。');
  if(next.state!=='activated')await timeout(new Promise((resolve,reject)=>{const check=()=>{if(next.state==='activated')resolve();else if(next.state==='redundant')reject(Error('更新の準備に失敗しました。再試行してください。'));};next.addEventListener('statechange',check);check();}),25000);
  return reg.active||next;
 }

 function request(type,onMessage){const channel=new MessageChannel();let timeout;const reset=()=>{clearTimeout(timeout);timeout=setTimeout(()=>{channel.port1.close();onMessage({type:'error',message:'応答が途切れました。通信を確認して再試行してください。'});},120000);};channel.port1.onmessage=e=>{reset();onMessage(e.data);if(['done','error','status'].includes(e.data.type)){clearTimeout(timeout);channel.port1.close();}};reset();worker.postMessage({type},[channel.port2]);}
 async function start(){
  if(busy)return;if(inBattle()){status('対戦を終了し、メニューに戻ってから更新してください。');return;}
  busy=true;open();el('gameDataStart').disabled=true;el('gameDataClose').disabled=true;el('gameDataApply').hidden=true;status('ゲームデータを確認しています…');
  const finish=()=>{busy=false;el('gameDataStart').disabled=false;el('gameDataClose').disabled=false;};
  try{worker=await getWorker();request('DOWNLOAD',m=>{
   if(m.type==='progress'){el('gameDataProgress').value=m.total?100*m.done/m.total:0;status(`${(m.done/1048576).toFixed(1)} / ${(m.total/1048576).toFixed(1)} MB　取得 ${m.downloaded}件・保存済み ${m.reused}件`);}
   if(m.type==='done'){finish();el('gameDataProgress').value=100;status(m.changed?`準備完了。${m.downloaded}ファイルを取得しました。「更新を反映して開き直す」を押してください。`:'データは取得済みです。古い画面が残る場合は「更新を反映して開き直す」を押してください。');el('gameDataApply').hidden=false;}
   if(m.type==='error'){finish();status(m.message+' 取得済みデータを利用して再開できます。');}
  });}catch(e){finish();status(e.message);}
 }
 el('gameDataStart').onclick=start;el('gameDataApply').onclick=()=>{if(inBattle()){status('メニューに戻ってから反映してください。');return;}location.reload();};
 // Check at each menu launch. Never reload or update in an active match.
 getWorker().then(w=>{worker=w;request('STATUS',m=>{if(m.type==='status'&&!m.ready)start();else if(m.type==='status'){status('保存済みのゲームデータがあります。更新ボタンで差分を確認できます。');fetch('./data-manifest.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(next=>{if(next.revision!==m.revision&&!inBattle())start();}).catch(()=>{});}});}).catch(e=>status(e.message));
})();

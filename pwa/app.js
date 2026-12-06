(()=>{
  'use strict';
  if(window.top!==window.self)return;
  const trigger=document.getElementById('pwaInstallBtn');
  if(!trigger)return;
  let pending=null,registration=null;
  const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
  const isiOS=/iPad|iPhone|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const isAndroid=/Android/i.test(navigator.userAgent);
  const dialog=document.createElement('dialog');dialog.className='pwa-dialog';dialog.setAttribute('aria-labelledby','pwaTitle');
  dialog.innerHTML='<h2 id="pwaTitle">アプリとして追加・更新</h2><p id="pwaState"></p><div id="pwaGuide"></div><p class="pwa-notice" id="pwaBackupNote">追加前に「データ保存・引き継ぎ」で保存ファイルを作成してください。アプリ起動後、データがない場合は保存ファイルから復元できます。</p><button id="pwaNativeInstall" class="primary" type="button" hidden>アプリをインストール</button><button id="pwaReload" type="button">最新版を読み込む</button><p id="pwaStatus" role="status" aria-live="polite"></p><button id="pwaClose" type="button">閉じる</button>';
  document.body.append(dialog);
  const el=id=>document.getElementById(id);
  const status=s=>{el('pwaStatus').textContent=s;};
  function render(){
    const installed=standalone();
    el('pwaState').textContent=installed?'アプリモードで起動中です。':'App Store・Google Playを使わずホーム画面に追加できます。';
    el('pwaGuide').innerHTML=installed?'':isiOS?'<ol><li>Safariで大集合を開く。</li><li>共有メニューから「ホーム画面に追加」を選択する。</li><li>「Webアプリとして開く」が表示されたらオンにして追加する。</li></ol>':isAndroid?'<ol><li>Chromeで大集合を開く。</li><li>右上の︙から「ホーム画面に追加」または「アプリをインストール」を選択する。</li><li>インストールを確定する。</li></ol>':'<p>Chrome・Edgeのアドレスバーのインストールアイコン、またはブラウザのメニューからアプリをインストールできます。</p>';
    el('pwaNativeInstall').hidden=installed||!pending;
    el('pwaBackupNote').textContent=installed?'以前のデータが表示されない場合は「データ保存・引き継ぎ」から復元してください。':'追加前に「データ保存・引き継ぎ」で保存ファイルを作成してください。アプリ起動後、データがない場合は保存ファイルから復元できます。';
  }
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pending=e;render();});
  window.addEventListener('appinstalled',()=>{pending=null;render();status('追加が完了しました。ホーム画面から起動できます。');});
  trigger.addEventListener('click',()=>{render();dialog.showModal();});
  el('pwaClose').onclick=()=>dialog.close();
  el('pwaNativeInstall').onclick=async()=>{if(!pending)return;const p=pending;pending=null;try{await p.prompt();const choice=await p.userChoice;status(choice.outcome==='accepted'?'インストール操作を受け付けました。':'インストールをキャンセルしました。');}catch(e){status('ブラウザのメニューから追加してください。');}render();};
  el('pwaReload').onclick=()=>{
    // This control is only available from the main lobby, never auto-reload a battle.
    if(document.getElementById('mainMenu')?.hidden||document.getElementById('onlineModeShell')?.classList.contains('open')){status('対戦を終了してメニューから更新してください。');return;}
    dialog.close();document.getElementById('gameDataBtn')?.click();
  };
  if('serviceWorker' in navigator&&window.isSecureContext){
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(r=>{registration=r;}).catch(e=>{console.warn('PWA service worker:',e);status('更新管理を利用できません。通常のブラウザ操作は利用できます。');});
    window.addEventListener('pageshow',()=>{registration?.update().catch(()=>{});});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)registration?.update().catch(()=>{});});
  }else status('HTTPSで公開するとアプリの更新管理が有効になります。');
  render();
})();

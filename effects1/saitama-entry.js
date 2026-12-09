/* A fixed two-second cue; media failures never hold the match lock. */
(()=>{
 let cancel=null;
 window.stopSaitamaEntry=()=>cancel?.();
 window.playSaitamaEntry=(done)=>{
  window.stopSaitamaEntry();
  const panel=document.createElement('div');panel.id='saitamaEntryOverlay';panel.setAttribute('role','status');panel.setAttribute('aria-label','サイタマ マジ殴り');
  panel.style.cssText='position:fixed;inset:0;z-index:999999;background:#000;display:flex;align-items:center;justify-content:center;pointer-events:auto';
  const img=document.createElement('img');img.src='./effects4/saitama-entry.png';img.alt='サイタマ マジ殴り';img.style.cssText='width:100%;height:100%;object-fit:contain';panel.append(img);document.body.append(panel);
  const sound=new Audio('./effects4/saitama-punch.m4a');sound.preload='auto';
  let finished=false;
  const cleanup=()=>{if(finished)return;finished=true;clearTimeout(timer);sound.pause();panel.remove();if(cancel===cleanup)cancel=null;};
  const timer=setTimeout(()=>{if(finished)return;cleanup();done?.();},2000);
  cancel=cleanup;
  try{sound.play()?.catch(()=>{});}catch{}
 };
})();

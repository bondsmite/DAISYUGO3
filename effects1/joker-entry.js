/* Eight-second entry; video rotated a further 180 degrees as requested. */
(()=>{
 'use strict';let cancel=null;
 window.stopJokerEntry=()=>{if(cancel)cancel();};
 window.playJokerEntry=function(done){
  if(cancel)cancel(true);
  const releaseMusic=window.pauseBattleMusicForEntry?.();
  const overlay=document.createElement('div');overlay.id='jokerEntryOverlay';
  overlay.style.cssText='position:fixed;inset:0;z-index:1000000;background:#000;display:flex;align-items:center;justify-content:center';
  const video=document.createElement('video');video.src='./effects3/joker-entry.mp4?v=joker8-20261204';video.preload='auto';video.playsInline=true;video.setAttribute('playsinline','');video.setAttribute('webkit-playsinline','');video.style.cssText='width:100%;height:100%;object-fit:contain;transform:rotate(180deg);transform-origin:center';
  overlay.appendChild(video);document.body.appendChild(overlay);
  let finished=false;
  const cleanup=(resume=false)=>{if(finished)return;finished=true;clearTimeout(timer);video.pause();overlay.remove();releaseMusic?.(resume);if(cancel===cleanup)cancel=null;};
  const timer=setTimeout(()=>{if(finished)return;cleanup(true);if(done)done();},8000);cancel=cleanup;
  try{Promise.resolve(video.play()).catch(()=>{if(finished)return;video.muted=true;video.play()?.catch(()=>{});});}catch(_){}
 };
})();

/* Presentation only; the serialized engine phase owns timing and card effects. */
(()=>{
  'use strict';
  let scene=null,seen=null;
  const imagePath='./effects4/bocchi-entry.webp';
  const cuePath='./effects4/bocchi-entry.mp3';
  const preloadedImage=new Image();preloadedImage.src=imagePath;
  function stop(resume=true){
    const current=scene;if(!current)return;
    scene=null;current.layer.remove();
    if(current.audio){current.audio.pause();try{current.audio.currentTime=0;}catch{}}
    current.resume?.(resume);
  }
  function sync(e){
    if(!e||e.endsAt<=Date.now()||seen===e.id)return;
    stop();seen=e.id;
    const layer=document.createElement('div');
    layer.className='bocchi-entry';layer.id='bocchiEntryScene';
    layer.setAttribute('role','status');layer.setAttribute('aria-label','後藤ひとりの演出：試合停止中');
    const picture=document.createElement('img');picture.alt='後藤ひとり';picture.src=imagePath;picture.draggable=false;
    layer.appendChild(picture);document.body.appendChild(layer);
    const current={layer,audio:null,resume:window.pauseBattleMusicForEntry?.()};scene=current;
    const duration=e.duration||5000;
    const elapsed=Math.max(0,Math.min(duration,duration-(e.endsAt-Date.now())));
    try{
      const audio=new Audio(cuePath);current.audio=audio;
      audio.preload='auto';audio.volume=1;if(audio.dataset)audio.dataset.channel='voice';
      window.DAISHUGO_AUDIO?.buffer(audio);
      if(elapsed){try{audio.currentTime=elapsed/1000;}catch{}}
      audio.play()?.catch(()=>{});
    }catch(error){console.warn('Bocchi entry audio:',error);}
  }
  window.syncBocchiVisual=sync;window.stopBocchiVisual=stop;
})();

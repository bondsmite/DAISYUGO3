/* A synchronized image and voice cut-in, with no battle-BGM changes. */
(()=>{
  'use strict';
  let scene=null,seen=null;
  const imagePath='./effects4/frieren-entry.webp';
  const cuePath='./effects4/frieren-entry.mp3';
  const preloadedImage=new Image();preloadedImage.src=imagePath;
  function stop(){
    const current=scene;if(!current)return;
    scene=null;current.layer.remove();
    if(current.audio){current.audio.pause();try{current.audio.currentTime=0;}catch{}}
  }
  function sync(e){
    if(!e||e.endsAt<=Date.now()||seen===e.id)return;
    stop();seen=e.id;
    const layer=document.createElement('div');
    layer.className='frieren-entry';layer.id='frierenEntryScene';
    layer.setAttribute('role','status');layer.setAttribute('aria-label','フリーレン 登場演出');
    const picture=document.createElement('img');
    picture.alt='フリーレン';picture.src=imagePath;picture.draggable=false;
    layer.appendChild(picture);document.body.appendChild(layer);
    const current={layer,audio:null};scene=current;
    const elapsed=Math.max(0,Math.min(e.duration,e.duration-(e.endsAt-Date.now())));
    try{
      const audio=new Audio(cuePath);current.audio=audio;
      audio.preload='auto';audio.volume=1;audio.playbackRate=1;
      if(audio.dataset)audio.dataset.channel='voice';
      window.DAISHUGO_AUDIO?.buffer(audio);
      if(elapsed){try{audio.currentTime=elapsed/1000;}catch{}}
      audio.play()?.catch(()=>{});
    }catch(error){console.warn('Frieren entry audio:',error);}
  }
  window.syncFrierenVisual=sync;window.stopFrierenVisual=stop;
})();

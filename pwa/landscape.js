(()=>{
 const mobile=()=>matchMedia('(pointer:coarse)').matches;
 const lock=()=>{if(mobile())try{screen.orientation?.lock?.('landscape').catch(()=>{});}catch{}};
 document.addEventListener('dblclick',e=>{if(mobile())e.preventDefault();},{passive:false});
 lock();document.addEventListener('pointerdown',lock,{once:true});
 for(const name of ['gesturestart','gesturechange','gestureend'])document.addEventListener(name,e=>{if(mobile())e.preventDefault();},{passive:false});
 document.addEventListener('touchmove',e=>{if(mobile()&&e.touches.length>1)e.preventDefault();},{passive:false});
})();

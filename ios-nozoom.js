// iOS Safari: stop long-press / double-tap / pinch from zooming the game, and undo any zoom that slips through.
(()=>{
 const stop=e=>{if(e.cancelable)e.preventDefault()};
 const opt={passive:false};
 ['gesturestart','gesturechange','gestureend'].forEach(t=>document.addEventListener(t,stop,opt));
 document.addEventListener('dblclick',stop,opt);
 document.addEventListener('contextmenu',e=>{if(!e.target.closest('aside,input,textarea'))stop(e)},opt);
 const game=t=>!!(t&&t.closest&&t.closest('#gas,#brake,#hand,#wheel,#world,canvas'));
 document.addEventListener('touchstart',e=>{if(e.touches.length>1||game(e.target))stop(e)},opt);
 document.addEventListener('touchmove',e=>{if(e.touches.length>1||game(e.target))stop(e)},opt);
 let last=0;
 document.addEventListener('touchend',e=>{const n=Date.now();if(n-last<350&&game(e.target))stop(e);last=n},opt);
 const meta=document.querySelector('meta[name=viewport]');
 const base='width=device-width,initial-scale=1,maximum-scale=1,minimum-scale=1,viewport-fit=cover,user-scalable=no';
 const reset=()=>{const v=window.visualViewport;if(v&&v.scale>1.01&&meta){meta.content=base+',x=1';requestAnimationFrame(()=>{meta.content=base;window.scrollTo(0,0)})}};
 window.visualViewport?.addEventListener('resize',reset);
 document.addEventListener('touchend',()=>setTimeout(reset,60),{passive:true});
})();

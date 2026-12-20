import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';

// Toggleable GLB rider (moto_rider.glb). rider_root sits on the saddle contact
// point, forward -Z, up +Y. Shared by the three upgraded GLB motorcycles.
export const riderState={on:true};

// Saddle contact point and the fitting from the rider's rest pose to each bike.
// Rider rest pose: grips at (+-0.34, 0.28, -0.42), boot soles at y=-0.44.
const mounts={
  benelli:{seat:[0,.775,.24]},
  bmw_r90s:{seat:[0,.815,.20]},
  super_cub_c125:{seat:[0,.775,.31]}
};
export const hasGlbRider=id=>Object.hasOwn(mounts,id);

let riderPromise;
function riderAsset(){
  riderPromise??=new GLTFLoader().loadAsync(new URL('./assets/vehicles/moto_rider.glb',import.meta.url).href)
    .then(g=>g.scene);
  return riderPromise;
}

export async function attachRider(id,body){
  const scene=await riderAsset();
  const rider=scene.clone(true);
  rider.name='glb_rider';
  rider.position.fromArray(mounts[id].seat);
  rider.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true}});
  body.add(rider);
  return rider;
}

// view: 0 chase/near/high, 1 cockpit (and rear mirror), 2 garage showcase.
export function poseRider(rider,view){
  if(rider)rider.visible=riderState.on&&view!==1;
}

export function setupRiderToggle(game,say){
  const nav=document.querySelector('header nav');
  const button=document.createElement('button');
  button.id='rider';
  button.title='騎士 顯示/隱藏 (B)';
  button.innerHTML='<span>騎士</span>';
  button.setAttribute('aria-pressed',String(riderState.on));
  nav.insertBefore(button,document.getElementById('view'));
  const refresh=()=>{
    const bike=!!game.car.bike;
    button.hidden=!bike;
    button.setAttribute('aria-pressed',String(riderState.on));
    button.classList.toggle('off',!riderState.on);
  };
  const toggle=()=>{
    if(!game.car.bike){say('騎士只會出現在機車上');return}
    riderState.on=!riderState.on;
    refresh();
    say(riderState.on?'騎士 顯示':'騎士 隱藏');
  };
  button.onclick=toggle;
  addEventListener('keydown',ev=>{
    if(ev.code!=='KeyB'||ev.repeat||ev.altKey||ev.metaKey||ev.ctrlKey)return;
    if(game.state.loading||document.getElementById('panel').open)return;
    toggle();
  });
  // Keep the button in sync with the selected vehicle.
  setInterval(refresh,400);
  refresh();
  game.rider={toggle,state:riderState};
}

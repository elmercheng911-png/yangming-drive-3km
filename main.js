import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {loadStream} from './assets/main_2a/stream3km.mjs';
import {sunShadows} from './shadows.js';
import {addRidges} from './ridges.js';
import {makeCar} from './car.js';
import {setup} from './controls.js';
import {makeClimate} from './climate.js';
import {makeAtmosphere} from './atmosphere.js';
import {prepareBaked} from './baked.js';
import {addRoadside} from './roadside.js';
import {setupRiderToggle} from './rider.js';

const $=id=>document.getElementById(id);
const touch=navigator.maxTouchPoints>0 || matchMedia('(pointer:coarse)').matches;
const quality=new URLSearchParams(location.search).get('q');
const places=['小油坑起點','小油坑橋後','百拉卡路口','小觀音棧','陽金下坡','馬槽上彎']
  .map((label,i)=>({s:i*500,label}));
const state={touch,loading:true,view:0,tour:false,orbit:0,
  q:/^[012]$/.test(quality)?Number(quality):touch?0:1};
const climate=makeClimate(),env=climate.e;
const stats={fps:0,calls:0,triangles:0};
const scene=new T.Scene(),cam=new T.PerspectiveCamera(53,1,.075,500);
const game={state,stats,scene,cam,places,climate,env,reset,jump,resize};
let renderer,controls,last,start,frames=0,mirror,mirrorAge=1,stream;
const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const idle={gas:0,brake:0,turn:0,hand:false};

async function init(){
  renderer=game.r=new T.WebGLRenderer({canvas:$('world'),powerPreference:'high-performance',antialias:!touch});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.info.autoReset=false;
  mirror=new T.WebGLRenderTarget(396,120,{colorSpace:T.SRGBColorSpace});
  renderer.toneMapping=T.NoToneMapping;
  window.addEventListener('resize',resize);
  window.visualViewport?.addEventListener('resize',resize);
  resize();
  progress(0,'讀取路線');
  game.atmosphere=await makeAtmosphere(scene);
  game.shadows=sunShadows(renderer,scene,game.atmosphere.uniforms);
  const prepare=root=>prepareBaked(root,renderer,touch,game.atmosphere.uniforms);
  const ridges=addRidges(scene,game.atmosphere.uniforms);
  const route=loadStream(new GLTFLoader(),new T.Group(),progress,prepare,{
    renderer,compact:touch&&state.q===0,onError:()=>controls?.say('路段載入中斷，正在重試')
  });
  [stream]=await Promise.all([route,ridges]);
  game.stream=stream;
  const {lon,lat}=stream.manifest.startGeographic;
  climate.locate([lon,lat]);
  game.geo=stream.ground;
  game.area=stream.root;
  scene.add(stream.root);
  progress(.94,'準備車輛');
  await next();
  game.car=makeCar(scene,cam,game.geo);
  place(0);
  controls=game.controls=setup(game);
  setupRiderToggle(game,controls.say);
  // Roadside landmarks and Taiwan road furniture load after the drive starts,
  // and are placed again if some spots were in chunks not yet resident.
  let tries=0;
  const roadside=()=>addRoadside(game).then(r=>{
    if(r.deferred.length && tries++<40) setTimeout(roadside,3000);
  }).catch(error=>console.warn('roadside',error));
  roadside();
  controls.bindRoute();
  progress(.98,'準備出發');
  await next();
  step(0);
  progress(1,'完成');
  await next();
  resume();
  window.game=game;
}
function resize(){
  if(!innerHeight || !innerWidth)return;
  const dpr=Math.min(devicePixelRatio,[1.1,1.55,2][state.q],
    Math.sqrt([960000,2200000,4200000][state.q]/(innerWidth*innerHeight)));
  cam.aspect=innerWidth/innerHeight;
  cam.far=state.q===0?685:1025;
  cam.updateProjectionMatrix();
  renderer.setDrawingBufferSize(innerWidth,innerHeight,dpr);
}
function progress(p,label){
  $('bar').style.transform='scaleX('+p+')';
  $('pct').textContent=Math.round(p*100)+'%';
  $('status').textContent=label;
}
function resume(){
  last=start=performance.now();
  frames=0;
  $('loader').hidden=true;
  state.loading=false;
}
function place(s){
  state.tour=false;
  const g=game.geo,p=g.at(s);
  const x=p.x+1.53*Math.cos(p.yaw),z=p.z+1.53*Math.sin(p.yaw);
  if(g.paved(x,z))Object.assign(p,{x,z,y:g.height(x,z)});
  game.car.reset(p);
  mirrorAge=1;
}
// Recovery stays synchronous on the current stretch. A distant restart must
// keep the old frame on screen until the destination's meshes are live.
function reset(s=0){
  if(state.loading)return;
  if(!stream.loaded.includes(stream.indexAt(s)))return jump(s);
  place(s);
}
let jumpToken=0;
async function jump(s){
  const token=++jumpToken;
  state.loading=true;
  controls.clear();
  $('loader').hidden=false;
  progress(0,'載入路段');
  try{
    await stream.ensureAt(s,(p,label)=>{if(token===jumpToken)progress(p,label)});
    if(token!==jumpToken)return;
    place(s);
    step(0);
    await next();
    if(token===jumpToken)resume();
  }catch(error){
    if(token===jumpToken)fail(error);
  }
}

// Frame the parked vehicle inside the uncovered part of the garage dialog.
// A lens shift keeps the horizon level even with a list beside the model.
function showcase(){
  const {car}=game;
  const w=innerWidth,h=innerHeight;
  const box=$('panel').getBoundingClientRect();
  const portrait=box.width>w*.69;
  const vw=portrait?w:w-box.right, vh=portrait?box.top:h;
  const theta=car.yaw+state.orbit;
  const radius=car.bike?2.75:5.55;
  const halfFov=Math.max((car.bike?.85:1.66)/Math.max(100,vh),(car.bike?1.4:2.92)/Math.max(100,vw));
  cam.fov=2*Math.atan(halfFov*h/radius)*180/Math.PI;
  cam.setViewOffset(w,h,portrait?0:-box.right/2,portrait?(h-box.top)/2:0,w,h);
  cam.position.set(car.x+radius*Math.sin(theta),car.y+(car.bike?.94:1.21),car.z-radius*Math.cos(theta));
  cam.up.set(0,1,0);
  cam.lookAt(car.x,car.y+(car.bike?.58:.64),car.z);
}
function step(dt,mode=''){
  const garage=mode==='vehicle',car=game.car;
  climate.update(dt);
  controls.clock.update();
  if(!garage&&cam.view?.enabled)cam.clearViewOffset();
  const input=mode?idle:controls.drive();
  car.update(mode?0:dt,input,env,garage?4:state.view);
  if(garage)showcase();
  if(!mode){
    const s=game.geo.nearest(car.x,car.z).s;
    stream.update(s);
    controls.update(dt,input,s);
  }
  game.atmosphere.update(dt,env,car,state.q);
  renderer.info.reset();
  if(garage||state.view!==2)mirrorAge=1;
  else if((mirrorAge+=dt)>[.17,.09,.05][state.q]){
    const {rearCamera,rearMaterial,group}=car;
    mirrorAge=0;
    if(!rearMaterial.map){
      rearMaterial.map=mirror.texture;
      rearMaterial.needsUpdate=true;
      rearMaterial.color.set(0xffffff);
      rearCamera.far=760;
      rearCamera.updateProjectionMatrix();
    }
    group.visible=false;
    stream.terrain(rearCamera,0);
    stream.flora(car.x,car.z,0,rearCamera);
    renderer.setRenderTarget(mirror);
    renderer.render(scene,rearCamera);
    renderer.setRenderTarget(null);
    group.visible=true;
  }
  stream.flora(car.x,car.z,state.q,cam);
  stream.terrain(cam,state.q);
  game.shadows(car,env,state.q,garage);
  renderer.render(scene,cam);
  stats.calls=renderer.info.render.calls;
  stats.triangles=renderer.info.render.triangles;
}
function frame(t){
  const panel=$('panel');
  const mode=panel.open?panel.dataset.mode:'';
  if(!state.loading&&!document.hidden&&(!mode||mode==='clock'||mode==='vehicle')){
    const dt=Math.min(.1,Math.max(.001,(t-last)*.001));
    step(dt,mode);
    if(++frames&&t-start>=1000){
      stats.fps=Math.round(frames*1000/(t-start));
      start=t;frames=0;
    }
  }else{start=t;frames=0}
  last=t;
  requestAnimationFrame(frame);
}
function fail(error){
  console.error(error);
  $('loader').hidden=false;
  $('status').textContent='載入失敗，請檢查連線及 WebGL 2。';
  $('pct').hidden=true;
  $('retry').hidden=false;
}
try{
  await init();
  requestAnimationFrame(frame);
}catch(error){fail(error)}

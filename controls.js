import {setupClock} from './clock.js';
import {navigation} from './navigation.js';
import {vehicles} from './car.js';
import {audio} from './exhaust.js';
const $=id=>document.getElementById(id);
const glyphs={
 light:'M12 5Q7 12 12 19Q22 19 22 12Q22 5 12 5M2 7L7 6M2 11L6 10M2 15L6 14M2 19L7 18',
 mute:'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M22 9L16 15',
 left:'M15 5L8 12L15 19',right:'M9 5L16 12L9 19',
 gas:'M5 18L12 12L19 18M5 11L12 5L19 11',brake:'M5 9H19M5 15H19',
 car:'M3 12L5 7Q5 6 7 6H17Q19 6 19 7L21 12M2 12H22V18H2ZM5 18V20M19 18V20M5 15H7M17 15H19M2 10H4M20 10H22',
 bike:'M8 16A3.5 3.5 0 1 1 1 16A3.5 3.5 0 1 1 8 16M23 16A3.5 3.5 0 1 1 16 16A3.5 3.5 0 1 1 23 16M4.5 16L10 9H16L19.5 16M17 11L11 16H5M11 16L7 9H4M16 9L14 5H11',
 check:'M4 13L9 18L20 6',sound:'M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 6Q25 12 19 18',
 expand:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
 shrink:'M9 3V9H3M21 9H15V3M15 21V15H21M3 15H9V21',
 live:'M12 9a3 3 0 1 0 .01 0M6.5 6.5Q2 12 6.5 17.5M17.5 6.5Q22 12 17.5 17.5M3.5 3.5Q-3 12 3.5 20.5M20.5 3.5Q27 12 20.5 20.5',
 camera:'M3 6.8H7L9 4H15L17 6.8H21Q22 6.8 22 8V19Q22 20 21 20H3Q2 20 2 19V8Q2 6.8 3 6.8 M16 13A4 4 0 1 0 8 13A4 4 0 1 0 16 13',
 settings:'M3 6H13M18 6H21M3 12H6M11 12H21M3 18H14M19 18H21M13 6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0 M6 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M14 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0',
 flag:'M5 22V3C11 0 14 7 20 3V14C14 18 11 11 5 14',
 up:'M5 15L12 8L19 15',down:'M5 9L12 16L19 9',x:'M5 5L19 19M5 19L19 5',
 play:'M7 4L20 12L7 20Z',pause:'M8 5V19M16 5V19',reset:'M3 10A9 9 0 1 1 5 18M3 4V10H9',
};
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>';
const clamp=(x,low=0,high=1)=>Math.min(high,Math.max(low,x));
const views=['追車','近距離','駕駛座','高空'];
function dial(){
  const point=(i,r)=>[110+r*Math.sin(i),110-r*Math.cos(i)];
  const path='M'+point(-1.98,99)+'A99 99 0 1 1 '+point(1.98,99);
  for(const id of ['scale','rev'])$(id).setAttribute('d',path);
  for(let i=0;i<=40;i++){
    const a=3.96*i/40-1.98;
    const d='M'+point(a,90)+'L'+point(a,i%5?86:80);
    $('ticks').insertAdjacentHTML('beforeend','<path d="'+d+'" stroke="'+(i>=35?'#ff7356':'#ffffffcc')+'" stroke-width="'+(i%5?1.4:3)+'"/>');
  }
}
function track(geo){
  const xs=geo.route.map(p=>p[0]),zs=geo.route.map(p=>p[2]);
  const mid=v=>(Math.max(...v)+Math.min(...v))/2;
  const x0=mid(xs),z0=mid(zs);
  const scale=Math.min(175/(Math.max(...xs)-Math.min(...xs)),125/(Math.max(...zs)-Math.min(...zs)));
  const xy=(x,z)=>[105+(x-x0)*scale,79+(z-z0)*scale];
  // Preserve both endpoints but avoid rasterizing 7,501 subpixel SVG segments.
  const path='M'+geo.route.filter((_,i)=>i%10===0||i===xs.length-1)
    .map(([x,,z])=>xy(x,z).map(n=>n.toFixed(2))).join('L');
  $('begin').setAttribute('transform','translate('+xy(xs[0],zs[0])+')');
  for(const id of ['line','under','trail'])$(id).setAttribute('d',path);
  $('end').setAttribute('transform','translate('+xy(xs.at(-1),zs.at(-1))+')');
  return xy;
}
export function setup(game){
  const {state,car,places,env,stats}=game;
  const sound=game.sound=audio(),panel=$('panel');
  let nav,xy,keys={},buttons={},wheel=0,noise=false,timer,mode='',lastTour,redraw=0;
  document.body.classList.toggle('touch',state.touch);
  document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
  const clock=setupClock(game,icon);
  const cancelPointers=[];
  dial();
  function say(msg){
    $('toast').hidden=false;$('toast').textContent=msg;
    clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,1100);
  }
  function clear(){
    for(const cancel of cancelPointers)cancel();
    keys={};buttons={};wheel=0;
    for(const el of document.querySelectorAll('.pressed'))el.classList.remove('pressed');
    sound(false,car.vehicle,car.speed,0,0);
  }
  function bindRoute(){
    $('total').textContent='/ '+game.geo.length.toLocaleString('en-US')+' m';
    nav=navigation(game.geo,car);
    xy=track(game.geo);
    redraw=0;
  }
  async function toggleTour(){
    if(!state.tour){
      const n=game.geo.nearest(car.x,car.z);
      if(n.s>game.geo.length-1)await game.reset();
      else if(n.distance>2.8||Math.cos(n.yaw-car.yaw)<.7)await game.reset(n.s);
    }
    state.tour=!state.tour;
    say(state.tour?'自動巡航 · 操作即可接手':'已結束巡航');
  }
  function recover(){
    clear();
    game.reset(game.geo.nearest(car.x,car.z).s);
    say('已返回道路');
  }
  function camera(){
    state.view=(state.view+1)%4;
    $('view').lastElementChild.textContent=views[state.view];
    say(views[state.view]);
  }
  function mute(){
    noise=!noise;
    $('sound').setAttribute('aria-pressed',noise);
    $('sound').innerHTML=icon(noise?'sound':'mute');
    sound(noise,car.vehicle,car.speed,0,0);
    say(noise?'引擎聲開啟':'靜音');
  }
  function headlights(){
    env.manualLight=!env.lights;
    if(env.manualLight===env.autoLights)env.manualLight=null;
    game.climate.update(0);
    say((env.manualLight===null?'自動車燈':'車燈')+(env.lights?'開啟':'關閉'));
  }
  async function choose(id){
    const row=$(id);
    row.setAttribute('aria-busy','true');
    try{
      if(!await car.selectVehicle(id))return;
      const {short,label,bike}=vehicles[id];
      $('model').textContent=short;
      $('vehicle').title=label+' (V)';
      $('vehicle').firstElementChild.innerHTML=icon(bike?'bike':'car');
      for(const button of document.querySelectorAll('#panel[data-mode=vehicle] #choices button')){
        button.setAttribute('aria-pressed',button.id===id);
      }
    }catch{
      panel.close();
      say('車輛載入失敗，請稍後再試');
    }finally{
      row.removeAttribute('aria-busy');
    }
  }
  $('orbitLeft').onclick=()=>state.orbit-=Math.PI/6;
  $('orbitRight').onclick=()=>state.orbit+=Math.PI/6;
  $('resumeDrive').onclick=()=>panel.close();
  function open(kind){
    clear();mode=kind;panel.dataset.mode=kind;
    $('garageActions').hidden=kind!=='vehicle';
    panel.querySelector('h2').textContent={vehicle:'選擇車輛',place:'快速移動',options:'駕駛設定',clock:'時間與氣候'}[kind];
    const list=$('choices');
    list.replaceChildren();
    function option(html,active,action,id,container=list){
      const button=document.createElement('button');
      button.innerHTML=html;
      button.id=id;
      if(active!==null)button.setAttribute('aria-pressed',active);
      button.onclick=action;
      container.append(button);
    }
    if(kind==='clock'){
      clock.open(list);
    }else if(kind==='vehicle'){
      state.orbit=-1.02;
      for(const [id,{label,bike}] of Object.entries(vehicles)){
        option(icon(bike?'bike':'car')+label,car.vehicle===id,()=>choose(id),id);
      }
    }else if(kind==='place'){
      const pos=Math.round(game.geo.nearest(car.x,car.z).s);
      for(const {s,label} of places){
        option(icon('flag')+label+'<small>'+s.toLocaleString('en-US')+' m</small>',
          pos>=s&&(pos<s+500||s===2500),()=>{
            panel.close();
            game.jump(s);
          },'jump'+s);
      }
    }else{
      const row=document.createElement('div');row.className='row';
      row.innerHTML='<span>畫質</span>';list.append(row);
      ['低','中','高'].forEach((label,i)=>option(label,state.q===i,()=>{
        state.q=i;game.resize();panel.close();say('畫質 · '+label);
      },'quality'+i,row));
      option(icon('live')+'顯示效能',!$('perf').hidden,()=>{$('perf').hidden=!$('perf').hidden;panel.close()},'numbers');
      option(icon('reset')+'回到起點',null,()=>{panel.close();game.reset()},'restart');
      const info=document.createElement('p');
      info.className='credits';
      info.innerHTML='© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap 貢獻者</a> · 內政部 20 m DTM<br>國土測繪中心 PHOTO2 · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>';
      list.append(info);
      option(icon('check')+'繼續行駛',null,()=>panel.close(),'resume');
    }
    panel.showModal();
    panel.scrollTop=0;
    if(kind==='vehicle')$(car.vehicle).scrollIntoView({block:'nearest'});
  }
  for(const id of ['vehicle','options','place','clock'])$(id).onclick=()=>open(id);
  $('close').onclick=()=>panel.close();
  panel.onclick=e=>{
    if(e.target!==panel)return;
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
  };
  $('reset').onclick=recover;
  $('again').onclick=()=>game.reset();
  $('view').onclick=camera;
  $('tour').onclick=toggleTour;
  $('sound').onclick=mute;
  const root=document.documentElement;
  const isFull=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
  $('full').onclick=async()=>{
    try{
      if(isFull())await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
      else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root);
    }catch{say('瀏覽器未允許全螢幕')}
  };
  for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,()=>{
    $('full').innerHTML=icon(isFull()?'shrink':'expand');
    game.resize();
  });
  const shortcuts={KeyL:headlights,KeyV:()=>open('vehicle'),KeyR:recover,KeyC:camera,KeyP:toggleTour,KeyM:mute};
  const driveKeys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Space'];
  addEventListener('keydown',ev=>{
    if(state.loading||ev.altKey||ev.metaKey||ev.ctrlKey)return;
    if(panel.open){
      if(mode==='vehicle'){
        if(ev.code==='KeyV'&&!ev.repeat)panel.close();
        if(ev.code==='ArrowLeft'||ev.code==='ArrowRight'){
          ev.preventDefault();
          state.orbit+=ev.code==='ArrowLeft'?-.12:.12;
        }
      }
      return;
    }
    if(driveKeys.includes(ev.code)){ev.preventDefault();keys[ev.code]=true}
    if(!ev.repeat)shortcuts[ev.code]?.();
  });
  addEventListener('keyup',ev=>keys[ev.code]=false);
  addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  function pointer(el,start,move,end){
    let active=null;
    // A held pedal or steering finger must not survive a modal or tab switch.
    cancelPointers.push(()=>{
      if(active===null)return;
      if(el.hasPointerCapture(active))el.releasePointerCapture(active);
      active=null;
    });
    el.onpointerdown=ev=>{
      if(active!==null||panel.open||state.loading)return;
      ev.preventDefault();active=ev.pointerId;
      el.setPointerCapture(active);start(ev);
    };
    el.onpointermove=ev=>{if(ev.pointerId===active)move(ev)};
    el.onlostpointercapture=el.onpointercancel=el.onpointerup=ev=>{
      if(ev.pointerId===active){active=null;end()}
    };
  }
  for(const k of ['gas','brake'])pointer($(k),()=>{$(k).classList.add('pressed');buttons[k]=1},()=>{},()=>{$(k).classList.remove('pressed');buttons[k]=0});
  function turn(ev){
    const b=$('wheel').getBoundingClientRect();
    wheel=ev?clamp((ev.clientX-b.left-b.width*.5)/(b.width*.32),-1,1):0;
    $('left').classList.toggle('pressed',wheel<0);
    $('right').classList.toggle('pressed',wheel>0);
  }
  pointer($('wheel'),turn,turn,()=>turn());
  // Poll again every frame so reconnects, index gaps and vJoy do not steal
  // the controls. A live controller wins over a standard one sitting idle.
  const value=(p,i)=>clamp(p.buttons[i]?.value || Number(!!p.buttons[i]?.pressed));
  let lastPad='',held=0;
  function readPad(){
    let pad,rank=-1;
    try{
      const pads=Array.from(navigator.getGamepads?.() || []).filter(p=>p && p.connected && !/vjoy/i.test(p.id));
      for(const p of pads){
        const live=p.axes.some(a=>Math.abs(a)>.08)||p.buttons.some(b=>b.pressed||b.value>.02);
        const score=(live?4:0)+(p.mapping==='standard'?2:0)+(lastPad===p.index?1:0);
        if(score>rank){pad=p;rank=score}
      }
    }catch{
      // Gamepad access can be denied by the embedding page.
    }
    if(!pad){held=0;lastPad='';return {gas:0,brake:0,turn:0,hand:false}}
    if(lastPad!==pad.index)held=0;
    lastPad=pad.index;
    const down=(value(pad,1)>.5?1:0)|(value(pad,2)>.5?2:0)|(value(pad,3)>.5?4:0);
    const edge=down&~held;
    held=down;
    if(edge&1)headlights();
    if(edge&2)camera();
    if(edge&4)recover();
    const a=pad.axes[0]||0,turn=Math.sign(a)*clamp((Math.abs(a)-.08)/.92);
    return {turn,gas:value(pad,7),brake:value(pad,6),hand:value(pad,0)>.5};
  }
  function drive(){
    const pad=readPad();
    const turn=pad.turn+wheel+Number(!!(keys.KeyD||keys.ArrowRight))-Number(!!(keys.KeyA||keys.ArrowLeft)),
      gas=buttons.gas||keys.KeyW||keys.ArrowUp?1:pad.gas,
      brake=buttons.brake||keys.KeyS||keys.ArrowDown?1:pad.brake,hand=!!keys.Space||pad.hand;
    if(gas||brake||hand||turn)state.tour=false;
    if(gas||brake||hand||turn||state.tour)$('hints').style.opacity=0;
    if(state.tour)return nav.drive(env);
    return {gas,brake,hand,turn:clamp(turn,-1,1)};
  }
  function update(dt,input,s){
    sound(noise,car.vehicle,car.speed,input.gas,env.rain,dt);
    car.rpm=sound.rpm;
    if(state.tour!==lastTour){
      lastTour=state.tour;
      $('tour').setAttribute('aria-pressed',state.tour);
      $('tour').firstElementChild.innerHTML=icon(state.tour?'pause':'play');
    }
    if((redraw-=dt)>0&&dt>0)return;
    redraw=.05;
    const f=s/game.geo.length;
    $('landmark').textContent=places[Math.min(5,Math.floor(Math.round(s)/500))].label;
    $('height').textContent=Math.round(car.groundY);
    $('lit').classList.toggle('on',env.lights);
    $('rpm').textContent=Math.round(car.rpm/10)*10;
    $('again').hidden=s<game.geo.length-.45;
    if(!$('again').hidden&&state.tour&&Math.abs(car.speed)<.08)state.tour=false;
    $('metres').textContent=Math.round(s).toLocaleString('en-US');
    $('fill').style.transform='scaleX('+($('again').hidden?f:1)+')';
    $('speed').textContent=Math.round(Math.abs(car.speed)*3.6);
    $('gear').textContent=car.speed<-.07?'R':car.speed>.07?sound.gear:'N';
    $('rev').style.strokeDasharray=clamp(car.rpm/sound.redline)+' 1';
    $('trail').style.strokeDasharray=f+' 1';
    $('arrow').setAttribute('transform','translate('+xy(car.x,car.z)+') rotate('+(car.yaw*180/Math.PI)+')');
    if(!$('perf').hidden)$('perf').textContent=stats.fps+' FPS · '+stats.calls+' calls · '+Math.round(stats.triangles/1000)+'k △';
  }
  return {drive,update,bindRoute,clear,clock,say};
}

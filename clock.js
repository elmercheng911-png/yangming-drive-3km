import {modes,rates} from './climate.js';

const pad=n=>String(n).padStart(2,'0');
const shortcuts=[[6,'清晨'],[12,'正午'],[18,'傍晚'],[22,'夜間']];
const sky=['live','sun','cloud','rain','fog','storm'];
const cloud='M6 15A4 4 0 0 1 6 7A6.4 6.4 0 0 1 18 8A3.5 3.5 0 0 1 18 15Z';
const glyphs={
 sun:'M17 12a5 5 0 1 1 -10 0a5 5 0 1 1 10 0M12 1V4M12 20V23M1 12H4M20 12H23M4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4',
 moon:'M21 15A9 9 0 0 1 9 3A9 9 0 1 0 21 15Z',
 cloud, fog:'M4 6H21M2 10H16M6 14H22M3 18H18',
 rain:cloud+'M7 18L6 21M12 18L11 21M17 18L16 21',
 storm:cloud+'M5 18L3 21M19 18L17 21M13 12L9 18H14L10 23',
 light:'M12 5Q7 12 12 19Q22 19 22 12Q22 5 12 5M2 7L7 6M2 11L6 10M2 15L6 14M2 19L7 18',
 now:'M5 8a8.4 8.4 0 1 1 -.8 6M5 3V8H.7M12 8V12L15 14'
};

export function setupClock(game,icon){
 const {climate}=game,{e}=climate;
 const symbol=k=>glyphs[k]?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>':icon(k);
 const hud=document.getElementById('clock');
 hud.innerHTML='<i></i><time></time>';
 const pane=document.createElement('div');
 pane.id='climate';
 pane.innerHTML=`
  <section>
   <div class="climateTitle"><output id="timeDisplay" for="hour"></output><span>台北 UTC+8</span></div>
   <input type="range" id="hour" min="0" max="1440" step="1" aria-label="台北時間">
   <div class="hourMarks" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
   <div id="times">${shortcuts.map(([h,label])=>`<button id="time${h}" aria-label="${label} ${pad(h)}:00">${label}</button>`).join('')}</div>
   <div id="playback">
    <button id="play"></button>
    <button id="rate" title="切換時間倍率"></button>
    <button id="now" title="與裝置時鐘同步">${symbol('now')}現在</button>
   </div>
  </section>
  <section>
   <div class="climateTitle"><b>天氣</b><button id="lamps" title="切換自動、開燈或關燈">${symbol('light')}<span></span></button></div>
   <div id="weathers">${[1,2,4,3,5,0].map(i=>`<button id="weather${i}">${symbol(sky[i])}${i?modes[i]:'即時天氣'}</button>`).join('')}</div>
   <div id="weatherStatus"></div>
  </section>`;
 const $=id=>pane.querySelector('#'+id);
 const hour=$('hour');
 let last='',lastType,lastPlaying;
 function update(opening=false){
  const minute=Math.floor(e.hour*60+1e-8);
  const type=e.mode||(e.rain>.8?5:e.rain>.05?3:e.fog>.5?4:e.cloud>.45?2:1);
  const glyph=type===1&&e.night>.5?'moon':sky[type];
  const key=[minute,e.mode,e.playing,e.sync,e.rate,e.lights,e.manualLight,e.status,e.live?.time,glyph].join('/');
  if(key===last)return;
  last=key;
  const time=pad(Math.floor(minute/60))+':'+pad(minute%60);
  const live=e.live;
  const label=e.mode?modes[e.mode]:live?'即時・'+e.liveLabel:e.status;
  if(glyph!==lastType){
   lastType=glyph;
   hud.firstElementChild.innerHTML=symbol(glyph);
  }
  hud.lastElementChild.textContent=time;
  hud.title='時間與氣候・'+label;
  hud.setAttribute('aria-label',hud.title+' '+time);
  if(!opening&&!pane.closest('dialog[open]'))return;
  $('timeDisplay').textContent=time;
  if(hour.valueAsNumber!==minute)hour.value=minute;
  hour.setAttribute('aria-valuetext',time);
  for(const [h] of shortcuts)$('time'+h).setAttribute('aria-pressed',!e.playing&&minute===h*60);
  if(lastPlaying!==e.playing){
   lastPlaying=e.playing;
   $('play').innerHTML=e.playing?icon('pause')+'暫停':icon('play')+'播放';
  }
  $('rate').textContent=e.rate+'×';
  $('now').setAttribute('aria-pressed',e.sync);
  modes.forEach((_,i)=>$('weather'+i).setAttribute('aria-pressed',i===e.mode));
  $('lamps').classList.toggle('lit',e.lights);
  $('lamps').lastElementChild.textContent=(e.manualLight===null?'自動車燈':'手動車燈')+(e.lights?'開啟':'關閉');
  $('weatherStatus').textContent=e.mode?'即時天氣由 Open-Meteo 提供':
   live?`Open-Meteo · ${live.time.slice(11,16)} · ${e.liveLabel} ${live.temperature_2m.toFixed(1)}°C`:
   e.status==='天氣離線'?'天氣離線，暫用多雲，將自動重試':'正在連線至 Open-Meteo…';
 }
 function change(action){
  action();
  climate.update(0);
  climate.save();
  update();
 }
 $('lamps').onclick=()=>{
   e.manualLight=e.manualLight===null?!e.lights:e.manualLight!==e.autoLights?e.autoLights:null;
   climate.update(0);update();
 };
 hour.oninput=()=>{climate.hour(hour.valueAsNumber/60);climate.update(0);update()};
 hour.onchange=climate.save;
 for(const [h] of shortcuts)$('time'+h).onclick=()=>change(()=>climate.hour(h));
 modes.forEach((_,i)=>$('weather'+i).onclick=()=>change(()=>climate.mode(i)));
 $('play').onclick=()=>change(e.playing?climate.pause:climate.play);
 $('rate').onclick=()=>change(()=>climate.play(rates[(rates.indexOf(e.rate)+1)%rates.length]));
 $('now').onclick=()=>change(climate.now);
 function open(list){
  list.replaceChildren(pane);
  last='';
  update(true);
 }
 update();
 return {open,update};
}

// Taipei has a fixed +08:00 civil clock. Keep the scrubber right edge at 24:00.
import * as T from 'three';
import './vendor/suncalc.js';
const {min,max,sin,cos,PI}=Math, clamp=x=>max(0,min(1,x)), smooth=T.MathUtils.smoothstep;
const offset=8*3600e3;
export const modes=['即時','晴','多雲','雨','霧','暴雨'];
export const rates=[1,60,600,1800];
const storageKey='yangming.baked.climate';

// Keep the original numeric URL format. Also accept ?h=06:30&w=rain.
function preferences(){
 const query=new URLSearchParams(location.search);
 let saved;
 try{saved=JSON.parse(localStorage.getItem(storageKey))}catch{}
 const w=query.get('w')?.toLowerCase()||String(saved?.w??1);
 const weather=['live','clear','cloudy','rain','fog','storm'].indexOf(w);
 const mode=weather>=0?weather:modes.includes(w)?modes.indexOf(w):/^[0-5]$/.test(w)?+w:1;
 const h=query.has('h')?query.get('h'):saved?.h;
 const hour=/^\d{1,2}:[0-5]\d$/.test(h)?Number(h.split(':')[0])+Number(h.slice(-2))/60:parseFloat(h);
 const rate=Number(query.get('rate')??(!query.has('h')?saved?.rate:1));
 const playing=query.has('play')?query.get('play')==='1':!query.has('h')&&saved?.play===1;
 return {mode,hour,playing,rate:rates.includes(rate)?rate:1};
}
const fields=['temperature_2m','relative_humidity_2m','precipitation','rain','cloud_cover','visibility','wind_speed_10m','wind_direction_10m','weather_code'];
// WMO weather interpretation codes returned by Open-Meteo.
const names={
 0:'晴',1:'晴時多雲',2:'多雲',3:'陰',45:'霧',48:'霧凇',
 51:'毛毛雨',53:'毛毛雨',55:'毛毛雨',56:'凍毛雨',57:'凍毛雨',
 61:'小雨',63:'中雨',65:'大雨',66:'凍雨',67:'強凍雨',
 71:'小雪',73:'中雪',75:'大雪',77:'雪粒',80:'陣雨',81:'陣雨',82:'強陣雨',
 85:'陣雪',86:'強陣雪',95:'雷雨',96:'雷雨伴冰雹',97:'強雷雨',99:'雷雨伴冰雹'
};
const presets=[null,[.08,0,.015,0,19000,9,122],[.72,0,.14,.16,6900,15,95],[.94,.68,.28,.95,1600,22,56],[.74,0,1,.52,87,6,42],[1,1,.67,1,355,54,64]];
function state([cloud,rain,fog,wet,visibility,kph,angle]){
 const theta=angle*PI/180;
 return {cloud,rain,fog,wet,visibility,windX:-sin(theta)*kph/3.6,windZ:cos(theta)*kph/3.6};
}
export function makeClimate(origin){
 let [lon,lat]=origin??[121.543,25.1766];
 const transition=1.2;
 let target=state(presets[2]),start=target,blend=transition,day=0,simTime=0;
 const e={...target,mode:0,time:0,sync:true,rate:1,playing:true,date:new Date(),sun:new T.Vector3(),moon:new T.Vector3(),live:null,liveLabel:'',status:'連線中',manualLight:null};
 const set=(s,instant=false)=>{start={...e};target=state(s);blend=instant?transition:0};
 function liveState(c){
  // Normalise the reported accumulation to 15 minutes. A trace of drizzle
  // can be rounded down to zero even while the weather code indicates rain.
  const mm=max(c.rain,c.precipitation)*900/c.interval;
  const rainCode=c.weather_code>=51&&c.weather_code<=67||[80,81,82,95,96,97,99].includes(c.weather_code);
  const rain=clamp(max(Math.sqrt(mm/2.6),rainCode ? .14 : 0)),cloud=clamp(c.cloud_cover*.01);
  const fog=clamp(Math.max([45,48].includes(c.weather_code)?.77:0,Math.pow(120/(120+c.visibility),.53),smooth(c.relative_humidity_2m,85,100)*.24));
  return [cloud,rain,fog,clamp(rain*1.67+fog*.36),Math.max(40,c.visibility),c.wind_speed_10m,c.wind_direction_10m];
 }
 let pending=null,timer;
 function clearLive(status){
  clearTimeout(timer);
  pending?.abort();pending=null;
  e.live=null;e.liveLabel='';e.status=status;
  if(!e.mode)set(presets[2]);
 }
 function offline(){
  if(e.mode)return;
  clearLive('天氣離線');
  timer=setTimeout(refresh,60000);
 }
 async function refresh(){
  if(e.mode||pending||!origin)return;
  if(!navigator.onLine)return offline();
  if(!e.live)e.status='連線中';
  clearTimeout(timer);
  const request=pending=new AbortController();
  const timeout=setTimeout(()=>request.abort(),8500);
  try{
   const api='https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current='+fields.join(',')+'&timezone=Asia/Taipei';
   const r=await fetch(api,{signal:request.signal,cache:'no-store'});
   if(!r.ok)throw Error('HTTP');
   const c=(await r.json()).current;
   if(request!==pending)return; // A route change superseded this response.
   if(!c||!fields.every(k=>Number.isFinite(c[k]))||c.visibility<0||
      !Number.isFinite(c.interval)||c.interval<=0||!Number.isFinite(Date.parse(c.time+'+08:00')))throw Error('Invalid weather');
   e.live=c;e.status='即時';
   e.liveLabel=names[c.weather_code]??(c.precipitation>0?'雨':c.cloud_cover>50?'多雲':'晴');
   if(!e.mode)set(liveState(c));
   timer=setTimeout(refresh,720000);
  }catch{
   if(request===pending)offline();
  }finally{
   clearTimeout(timeout);
   if(request===pending)pending=null;
  }
 }
 function locate(coords){
  if(origin&&lon===coords[0]&&lat===coords[1])return;
  origin=coords;[lon,lat]=coords;
  clearLive(e.mode?'':'連線中');
  update(0);
  return refresh();
 }
 window.addEventListener('offline',offline);
 window.addEventListener('online',refresh);
 function mode(m,instant=false){
  if(!Number.isInteger(m)||m<0||m>=modes.length)return;
  e.mode=m;
  if(m){
   clearLive('');
   return set(presets[m],instant);
  }
  if(!e.live)e.status='連線中';
  set(e.live?liveState(e.live):presets[2],instant);
  return refresh();
 }
 function hour(h){
  if(!Number.isFinite(h))return;
  const ms=Math.round(max(0,min(h,24))*36e5);
  e.sync=e.playing=false;e.hour=ms/36e5;
  simTime=day+ms-offset;
  e.date.setTime(simTime);
 }
 function play(rate=e.rate){
  e.sync=false;e.playing=true;e.rate=rate;
 }
 function pause(){e.sync=e.playing=false}
 function now(){e.sync=e.playing=true;e.rate=1;update(0)}
 function direction(p,v){
  let h=cos(p.altitude);v.set(-sin(p.azimuth)*h,sin(p.altitude),cos(p.azimuth)*h)
 }
 function update(dt){
  e.time+=dt;
  blend+=dt;let k=smooth(blend,0,transition);
  for(let key in target)e[key]=T.MathUtils.lerp(start[key],target[key],k);
  if(e.playing){
   simTime=e.sync?Date.now():simTime+dt*1000*e.rate;
   e.date.setTime(Math.round(simTime));
   let local=+e.date+offset;day=Math.floor(local/864e5)*864e5;e.hour=(local-day)/36e5;
  }
  const p=SunCalc.getPosition(e.date,lat,lon),q=SunCalc.getMoonPosition(e.date,lat,lon),m=SunCalc.getMoonIllumination(e.date);
  direction(p,e.sun);direction(q,e.moon);
  e.phase=m.phase;e.lunar=m.fraction;
  e.night=1-smooth(p.altitude,-.17,.041);
  e.gold=smooth(p.altitude,-.16,.015)*(1-smooth(p.altitude,.035,.37));
  e.lamps=clamp(1-smooth(p.altitude,-.063,.058)+smooth(e.fog,.6,.96)*.68);
  e.autoLights=e.lamps>.22||e.rain>.05||e.fog>.5;
  e.lights=e.manualLight??e.autoLights;
  return e;
 }
 // Persist on a deliberate change, never per frame while the clock is running.
 function save(){
  const data={w:e.mode};
  if(!e.sync){
   data.h=Number(e.hour.toFixed(7));
   data.play=Number(e.playing);
   data.rate=e.rate;
  }
  try{localStorage.setItem(storageKey,JSON.stringify(data))}catch{}
  const url=new URL(location.href);
  for(const key of ['h','w','play','rate']){
   if(key in data)url.searchParams.set(key,data[key]);
   else url.searchParams.delete(key);
  }
  if(url.href!==location.href)history.replaceState(history.state,'',url);
 }
 update(0);
 const pref=preferences();
 if(Number.isFinite(pref.hour)){
  hour(pref.hour);e.rate=pref.rate;
  if(pref.playing)play();
 }
 mode(pref.mode,true);
 update(0);
 return {e,update,mode,hour,play,pause,now,locate,save};
}

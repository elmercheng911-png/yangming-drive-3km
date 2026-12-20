import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';

// Roadside upgrade: Yangmingshan landmarks (landmarks_3km.glb) and Taiwan
// MOTC road furniture (tw_road_furniture_v2.glb), placed along the 3 km 台2甲.
// Both packs face +Z locally, base at y=0. Loaded lazily after the drive starts.

const D2R=Math.PI/180;
// Fitted so each model's "exact OSM outline" foundation matches osm_buildings_3km.json
// (rotation about +Y by -deg, root placed at t).
const osmLandmarks=[
  {node:'landmark_yangming_mt_lab',deg:63.8,t:[386.794,-382.877],label:'陽明實驗山屋'},
  {node:'landmark_bus_shelter_tw',deg:21.0,t:[0.957,-345.248],label:'公車亭'},
  {node:'landmark_public_toilets',deg:66.3,t:[138.484,-274.740],label:'公廁'}
];

export async function addRoadside(game){
  const loader=new GLTFLoader();
  const base=new URL('./assets/upgrade/',import.meta.url);
  const [lm,fw]=await Promise.all([
    loader.loadAsync(new URL('landmarks_3km.glb',base).href),
    loader.loadAsync(new URL('tw_road_furniture_v2.glb',base).href)
  ]);
  const geo=game.geo, man=game.stream.manifest;
  const route=man.route, step=man.routeStep;
  const group=new T.Group(); group.name='roadside_upgrade';
  const placed=[], deferred=[];
  const done=game.roadside?.done ?? new Set();
  const keyOf=(...a)=>JSON.stringify(a);

  function at(s){
    s=Math.max(0,Math.min(man.length,s));
    const i=Math.min(route.length-2,Math.floor(s/step)), t=s/step-i;
    const a=route[i], b=route[i+1];
    const x=a[0]+(b[0]-a[0])*t, z=a[2]+(b[2]-a[2])*t;
    const p=at0(Math.max(0,s-3)), q=at0(Math.min(man.length,s+3));
    const dx=q[0]-p[0], dz=q[1]-p[1], len=Math.hypot(dx,dz);
    const fx=dx/len, fz=dz/len;
    return {x,z,fx,fz,rx:-fz,rz:fx,s};
  }
  function at0(s){
    const i=Math.min(route.length-2,Math.floor(s/step)), t=s/step-i;
    const a=route[i], b=route[i+1];
    return [a[0]+(b[0]-a[0])*t,a[2]+(b[2]-a[2])*t];
  }
  function width(s){
    for(const w of man.widths) if(s>=w.s0&&s<w.s1){
      if(w.width) return w.width;
      const t=(s-w.s0)/(w.s1-w.s0), u=t*t*(3-2*t);
      return w.width0+(w.width1-w.width0)*u;
    }
    return 7.8;
  }
  // signed heading change (deg) over [s-d, s+d]; sign tells turn direction
  function turn(s,d=12){
    const a=at(Math.max(0,s-d)), b=at(Math.min(man.length,s+d));
    let h=Math.atan2(b.fx,-b.fz)-Math.atan2(a.fx,-a.fz);
    while(h>Math.PI)h-=2*Math.PI; while(h<-Math.PI)h+=2*Math.PI;
    return h*180/Math.PI;
  }
  const groundY=(x,z)=>geo.sample(x,z)?.y;
  const roadY=(s)=>{const p=at(s);return groundY(p.x,p.z)??geo.at(s).y};

  function proto(root,name){
    const n=root.getObjectByName(name);
    if(!n)throw Error('missing '+name);
    const c=n.clone(true);
    c.position.set(0,0,0); c.rotation.set(0,0,0); c.scale.set(1,1,1);
    c.updateMatrix();
    c.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
    return c;
  }
  // Put an object at (x,z) with local +Z pointing along dir (dx,dz), yaw extra.
  function orient(obj,dx,dz){obj.rotation.y=Math.atan2(dx,dz)}

  function placeLandmark(p,x,z,rotY,label,sink=0.08){
    const k=keyOf('lm',label); if(done.has(k))return null;
    const obj=proto(lm.scene,p);
    obj.rotation.y=rotY;
    // ground on the lowest sampled terrain under the footprint centre area
    const ys=[];
    for(const [ox,oz] of [[0,0],[2,0],[-2,0],[0,2],[0,-2],[3,3],[-3,-3],[3,-3],[-3,3]]){
      const y=groundY(x+ox,z+oz); if(y!==undefined)ys.push(y);
    }
    if(!ys.length){deferred.push(k);return null}
    done.add(k);
    obj.position.set(x,Math.min(...ys)-sink,z);
    obj.name=label;
    group.add(obj);
    placed.push({label,x:+x.toFixed(1),y:+obj.position.y.toFixed(2),z:+z.toFixed(1)});
    return obj;
  }

  // --- OSM-matched landmarks
  for(const l of osmLandmarks) placeLandmark(l.node,l.t[0],l.t[1],-l.deg*D2R,l.label,0.05);

  // --- roadside helper: point at lateral offset from centreline
  function side(s,lat){const p=at(s);return {p,x:p.x+p.rx*lat,z:p.z+p.rz*lat}}

  // Viewing pavilions on the right shoulder at scenic stretches.
  const pavilionSpots=[{s:1700,lat:1},{s:2700,lat:1}];
  for(const {s,lat} of pavilionSpots){
    const off=width(s)/2+4.6;
    const {p,x,z}=side(s,lat*off);
    // entrance steps are on local +Z: face the road (toward -right on right side)
    const obj=placeLandmark('landmark_viewing_pavilion',x,z,Math.atan2(-p.rx*lat,-p.rz*lat),'涼亭 '+s+'m',0.06);
  }

  // Volcanic stone retaining wall segments along the uphill side.
  function walls(s0,s1,lat){
    const n=Math.floor((s1-s0)/10);
    for(let i=0;i<n;i++){
      const s=s0+5+i*10;
      const off=width(s)/2+1.9;
      const {p,x,z}=side(s,lat*off);
      const obj=proto(lm.scene,'landmark_stone_retaining_wall_seg');
      // wall runs along local X, visible face +Z -> face the road
      const face=[-p.rx*lat,-p.rz*lat];
      obj.rotation.y=Math.atan2(face[0],face[1]);
      const ys=[];
      for(const ds of [-5,0,5]){const q=side(s+ds,lat*off);const y=groundY(q.x,q.z);if(y!==undefined)ys.push(y)}
      const yr=roadY(s);
      const k=keyOf('wall',s,lat); if(done.has(k))continue;
      if(!ys.length){deferred.push(k);continue}
      done.add(k);
      // sit at the lower of roadside ground and road edge, slightly sunk
      obj.position.set(x,Math.min(...ys,yr+1.2)-0.15,z);
      obj.name='擋土牆 '+Math.round(s)+'m';
      group.add(obj);
      placed.push({label:obj.name,x:+x.toFixed(1),y:+obj.position.y.toFixed(2),z:+z.toFixed(1)});
    }
  }

  // Drainage culverts: grated U-channel parallel to the road at the shoulder edge.
  function culvert(s,lat){
    const off=width(s)/2+0.95;
    const {p,x,z}=side(s,lat*off);
    const obj=proto(lm.scene,'landmark_drainage_culvert');
    // channel runs along local X; align local X with road direction
    obj.rotation.y=Math.atan2(-p.fz,p.fx);
    const k=keyOf('culvert',s,lat); if(done.has(k))return;
    const y=groundY(x,z); if(y===undefined){deferred.push(k);return}
    done.add(k);
    obj.position.set(x,Math.min(y,roadY(s))-0.62,z);
    obj.name='排水溝 '+s+'m';
    group.add(obj);
    placed.push({label:obj.name,x:+x.toFixed(1),y:+obj.position.y.toFixed(2),z:+z.toFixed(1)});
  }

  // --- furniture
  function furniture(name,s,lat,opt={}){
    const k=keyOf('fw',name,s,lat,opt.gap??null); if(done.has(k))return null;
    const off=opt.off??(width(s)/2+(opt.gap??0.9));
    const {p,x,z}=side(s,lat*off);
    const obj=proto(fw.scene,name);
    if(opt.along){
      // long objects (guardrail, jersey) run along local X
      obj.rotation.y=Math.atan2(-p.fz,p.fx);
    }else{
      // face oncoming traffic: local +Z toward -forward, plus optional extra turn
      let dx=-p.fx, dz=-p.fz;
      if(opt.faceRoad){dx=-p.rx*lat; dz=-p.rz*lat}
      if(opt.turnDeg){
        const a=opt.turnDeg*D2R, c=Math.cos(a), sn=Math.sin(a);
        [dx,dz]=[dx*c+dz*sn,-dx*sn+dz*c];
      }
      obj.rotation.y=Math.atan2(dx,dz);
    }
    let y=groundY(x,z);
    if(y===undefined){deferred.push(k);return null}
    done.add(k);
    if(opt.roadLevel)y=Math.min(y,roadY(s)+0.05);
    obj.position.set(x,y-(opt.sink??0.03),z);
    obj.name=name+'@'+Math.round(s);
    group.add(obj);
    placed.push({label:obj.name,s,lat,x:+x.toFixed(1),y:+obj.position.y.toFixed(2),z:+z.toFixed(1)});
    return obj;
  }

  // Curves: find local maxima of |heading change|.
  const curves=[];
  for(let s=30;s<man.length-30;s+=5){
    const t=turn(s,15);
    if(Math.abs(t)<16)continue;
    const near=curves.find(c=>Math.abs(c.s-s)<70);
    if(near){ if(Math.abs(t)>Math.abs(near.t)){near.s=s;near.t=t} }
    else curves.push({s,t});
  }

  // km posts each 500 m on the right shoulder.
  for(const s of [500,1000,1500,2000,2500,3000-15]) furniture('tw_km_post_2a',s,1,{gap:1.0});

  for(const c of curves){
    const outside = c.t>0 ? -1 : 1; // heading+ is a right turn -> outside is left
    // chevrons on the outside of the bend, facing approaching drivers
    for(const ds of [-14,0,14]) furniture('tw_chevron_curve_sign',c.s+ds,outside,{gap:1.1});
    // warning signs ahead of the bend for each direction
    furniture(Math.abs(c.t)>45?'tw_warning_sign_curve':'tw_warning_sign_curve',c.s-75,1,{gap:1.0});
    if(Math.abs(c.t)>40){
      // blind hairpin: convex mirror on the outside, angled toward drivers
      furniture('tw_convex_mirror',c.s,outside,{gap:1.3});
      furniture('tw_speed_limit_40',c.s-120,1,{gap:1.0});
    }
    // delineators on the outside through the bend
    for(let ds=-30;ds<=30;ds+=10) furniture('tw_delineator_post',c.s+ds,outside,{gap:0.55});
    // guardrail on the outside of sharp bends
    if(Math.abs(c.t)>30) for(const ds of [-22,-18,-14,14,18,22]) furniture('tw_guardrail_wbeam_4m',c.s+ds,outside,{gap:1.0,along:true});
  }

  // Retaining walls and culverts on straight-ish stretches (right side).
  walls(1000,1060,1);
  walls(2200,2260,-1);
  culvert(640,-1);
  culvert(1560,1);
  culvert(2460,1);
  furniture('tw_concrete_jersey_barrier_2m',3000-40,-1,{gap:0.8,along:true});
  furniture('tw_concrete_jersey_barrier_2m',3000-38,-1,{gap:0.8,along:true});

  if(game.roadside?.group){
    // carry already placed objects over to the new group
    for(const c of [...game.roadside.group.children]) group.add(c);
    game.scene.remove(game.roadside.group);
  }
  game.scene.add(group);
  game.roadside={group,placed:[...(game.roadside?.placed??[]),...placed],curves,deferred,done};
  return game.roadside;
}

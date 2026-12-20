import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {motorcycleKit,makeRider} from './motorcycle.js';
import {attachRider,poseRider,hasGlbRider} from './rider.js';

// Coordinates from each export's seats, footrests, grips and mirrors, in metres.
// Fork pitch, tyre radii, wheelbase and headlamp mounting come from the GLB.
const fittings={
  cb350:{
    accent:0xaa202b,foot:[.208,.334,.058],
    mirror:[.425,1.252,-.412,.057,.009,-.172,.05]
  },
  bmw_r50_2:{
    accent:0xd3a366,helmetColor:0x182231,grip:[.275,.977,-.297],
    seat:[.748,.291],foot:[.208,.274,.202],knee:[.202,.637,-.013],pitch:-.08,
    mirror:[.315,1.143,-.374,.045,.028,-.13,.095],single:true
  },
  ninja400:{
    accent:0x79ce26,helmetColor:0x1a2027,grip:[.33,.949,-.344],
    seat:[.786,.263],foot:[.215,.381,.145],knee:[.216,.703,-.068],pitch:-.28,
    mirror:[.354,1.115,-.672],display:[.049,1,-.515]
  },
  mt07:{
    accent:0x39cacf,helmetColor:0x25303c,grip:[.33,1.048,-.27],
    seat:[.802,.267],foot:[.221,.36,.144],knee:[.223,.7,-.044],pitch:-.1,
    mirror:[.367,1.216,-.412],display:[0,1.064,-.426]
  },
  vespa150:{
    accent:0x14544b,grip:[.33,1.04,-.354],
    seat:[.789,.234],foot:[.137,.264,-.097],knee:[.15,.706,-.135],
    mirror:[.392,1.254,-.452,.059,.025,0,0]
  },
  drgbt:{
    accent:0x7548d5,helmetColor:0xe9e6e3,grip:[.33,1.03,-.273],
    seat:[.777,.243],foot:[.145,.32,-.086],knee:[.161,.721,-.116],
    mirror:[.367,1.216,-.412],display:[0,1.07,-.41]
  }
};

function mirrors(fork,material,{mirror:[x,y,z,r,d,dx,dy],single}){
  const pair=new T.Group();
  for(const side of single?[-1]:[-1,1]){
    const center=new T.Vector3(side*x,y,z);
    let geometry;
    if(r){
      geometry=new T.CircleGeometry(r,36);
      const axis=new T.Vector3(side*dx,dy,1).normalize();
      geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),axis));
      center.addScaledVector(axis,d);
    }else{
      // The swept mirror facets have an asymmetric nine-sided bezel.
      const edge=[[-76,-13],[-71,12],[-39,31],[30,45],[82,37],[88,22],[54,-31],[28,-44],[-50,-36]];
      const shape=new T.Shape(edge.map(([u,v])=>new T.Vector2(side*u*.00085,v*.00085)));
      geometry=new T.ShapeGeometry(shape);
      const {position,uv}=geometry.attributes;
      for(let i=0;i<position.count;i++){
        const a=position.getX(i),b=position.getY(i);
        uv.setXY(i,.5+a/.15,.5+b/.08);
        position.setZ(i,.0165-.25*a*side);
      }
    }
    const uv=geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,.5-side*.245+(.5-uv.getX(i))*.276,.045+.91*uv.getY(i));
    const face=new T.Mesh(geometry,material);
    face.position.copy(center);
    pair.add(face);
  }
  fork.add(pair);
  return pair;
}

// In cockpit view put the working instrument just inside the original
// chrome rim. Positions and dial tilt are measured in the export frame.
const dials={
  cb350:[0,1.054,-.502,-.514,.076,.0217,160],
  bmw_r50_2:[0,.985,-.522,-Math.atan2(.9,.44),.039,.0043,160],
  vespa150:[0,1.102,-.372,-1,.041,.0222,140],
  ninja400:[-.044,1,-.515,-.737,.041,.0222,14]
};
function analogDial(id,fork,kit){
  if(!dials[id])return;
  const [x,y,z,tilt,radius,depth,max]=dials[id];
  const rev=id==='ninja400',ivory=id==='bmw_r50_2';
  const bg=ivory?'#f4e7bf':'#101519',ink=ivory?'#182026':'#f5f4e6';
  const sweep=4.5,start=(3*Math.PI-sweep)/2;
  const dial=document.createElement('canvas');
  dial.width=dial.height=384;
  const pen=dial.getContext('2d');
  pen.fillStyle=bg;
  pen.fillRect(0,0,384,384);
  pen.translate(192,192);
  pen.textAlign='center';pen.textBaseline='middle';
  pen.font='bold 22px Arial';
  const ticks=max===160?32:28;
  for(let i=0;i<=ticks;i++){
    const angle=start+sweep*i/ticks;
    const c=Math.cos(angle),s=Math.sin(angle);
    pen.strokeStyle=rev&&i>=24?'#ff5041':ink;
    pen.lineWidth=i%4?2:5;
    const r=i%4?154:142;
    pen.beginPath();pen.moveTo(c*r,s*r);pen.lineTo(c*173,s*173);pen.stroke();
    if(!(i%4)){
      pen.fillStyle=ink;
      pen.fillText(max*i/ticks,c*116,s*116);
    }
  }
  pen.fillText(ivory?'VDO':id==='cb350'?'HONDA':rev?'× 1000':'Vespa',0,-63);
  pen.font='bold 16px Arial';pen.fillText(rev?'RPM':'km/h',0,-36);
  const texture=kit.canvasMap(384,384,()=>{});
  const face=kit.mesh(fork,new T.MeshBasicMaterial({map:texture}),new T.CircleGeometry(radius,64));
  face.rotation.x=tilt;
  face.position.set(x,y,z);
  face.translateZ(depth);
  const ctx=texture.image.getContext('2d');
  let last;
  return (view,speed,rpm)=>{
    face.visible=view===1;
    const value=rev?Math.round((rpm||1300)/100)*.1:Math.round(Math.abs(speed)*3.6);
    if(!face.visible||value===last)return;
    last=value;
    ctx.drawImage(dial,0,0);
    if(!rev){
      ctx.fillStyle=ivory?'#191d1b':'#cfe6d7';ctx.fillRect(136,254,112,53);
      ctx.fillStyle=bg;ctx.font='bold 43px Arial';ctx.textAlign='center';ctx.fillText(value,192,295);
    }
    ctx.save();ctx.translate(192,192);ctx.rotate(start+sweep*Math.min(1,value/max));
    ctx.fillStyle='#fc4d32';ctx.fillRect(-24,-4,166,8);
    ctx.restore();
    ctx.fillStyle='#a3aaa7';ctx.beginPath();ctx.arc(192,192,13,0,Math.PI*2);ctx.fill();
    texture.needsUpdate=true;
  };
}

// Cover the exported static digital zero with a live readout in cockpit view.
function speedometer(fork,kit,display){
  if(!display)return;
  const texture=kit.canvasMap(256,128,()=>{});
  const ctx=texture.image.getContext('2d');
  const face=kit.mesh(fork,new T.MeshBasicMaterial({map:texture}),new T.PlaneGeometry(.071,.039));
  face.rotation.x=-.737;
  face.position.fromArray(display);
  face.translateY(-.002).translateZ(.018);
  let last;
  return (view,speed)=>{
    face.visible=view===1;
    const kph=Math.round(Math.abs(speed)*3.6);
    if(!face.visible||kph===last)return;
    last=kph;
    ctx.fillStyle='#10191d';ctx.fillRect(0,0,256,128);
    ctx.fillStyle='#dcf7ff';ctx.font='bold 103px Arial';ctx.textAlign='right';
    ctx.fillText(kph,166,102,157);
    ctx.font='bold 28px Arial';ctx.fillText('km/h',250,98);
    texture.needsUpdate=true;
  };
}

export async function loadBike(id,file,body,M,H,rearMaterial){
  const url=new URL('./assets/vehicles/'+file,import.meta.url);
  const {scene}=await new GLTFLoader().loadAsync(url.href);
  const front=scene.getObjectByName('front_wheel'),rear=scene.getObjectByName('rear_wheel');
  const bars=scene.getObjectByName('steer_group');
  const head=scene.getObjectByName('headlight_lens'),tail=scene.getObjectByName('taillight_lens');
  if(!bars||!(front?.userData.radius>0)||!(rear?.userData.radius>0)||
     !head?.material?.emissive||!tail?.material?.emissive)throw Error('車輛模型缺少必要部件');
  if(hasGlbRider(id))return loadUpgradeBike(id,scene,body,M,H);
  const fit=fittings[id],kit=motorcycleKit(M,H,fit);
  const axle=front.getWorldPosition(H.v()),wheelbase=rear.getWorldPosition(H.v()).z-axle.z;
  const axis=H.v(0,1,0).applyQuaternion(bars.quaternion);
  const fork=new T.Group();
  const pose=makeRider(body,fork,M,kit,axle,axis,fit);
  const glass=mirrors(fork,rearMaterial,fit);
  const display=speedometer(fork,kit,fit.display),dial=analogDial(id,fork,kit);
  scene.traverse(node=>{
    if(node.material?.isMeshStandardMaterial)node.material.onBeforeCompile=H.reflectSky;
  });
  // Reparent without changing the authored zero-angle positions.
  bars.attach(fork);
  body.add(scene);
  const low=head.material.emissiveIntensity,run=tail.material.emissiveIntensity;
  function illuminate(env,braking){
    head.material.emissiveIntensity=env.lights?Math.max(2,low):0;
    tail.material.emissiveIntensity=braking?4:run*(env.lights?1:.25);
  }
  function update({view,travel,steer,speed,rpm}){
    // Incremental rotation preserves the front wheel's inverse rake.
    front.rotation.x-=travel/front.userData.radius;
    rear.rotation.x-=travel/rear.userData.radius;
    bars.rotation.y=-steer;
    pose(view,steer);
    glass.visible=view===1;
    display?.(view,speed);
    dial?.(view,speed,rpm);
  }
  const [height,z]=fit.seat??[.79,.302];
  return {wheelbase,steeringLight:head.parent===bars,illuminate,update,
    eye:[0,height+.645,z-.065],eyePitch:-.24};
}

// New 5090/OpenAI GLB motorcycles already include mirrors and instruments.
// They carry the toggleable GLB rider instead of the procedural one.
const upgradeEyes={
  benelli:[0,1.44,.20],
  bmw_r90s:[0,1.47,.16],
  super_cub_c125:[0,1.43,.27]
};
async function loadUpgradeBike(id,scene,body,M,H){
  const front=scene.getObjectByName('front_wheel'),rear=scene.getObjectByName('rear_wheel');
  const bars=scene.getObjectByName('steer_group');
  const head=scene.getObjectByName('headlight_lens'),tail=scene.getObjectByName('taillight_lens');
  const axle=front.getWorldPosition(H.v()),wheelbase=rear.getWorldPosition(H.v()).z-axle.z;
  scene.traverse(node=>{
    if(node.isMesh){node.castShadow=true;node.receiveShadow=true}
    if(node.material?.isMeshStandardMaterial)node.material.onBeforeCompile=H.reflectSky;
  });
  body.add(scene);
  let rider=null;
  try{rider=await attachRider(id,body)}catch(error){console.warn('rider',error)}
  const low=head.material.emissiveIntensity,run=tail.material.emissiveIntensity;
  function illuminate(env,braking){
    head.material.emissiveIntensity=env.lights?Math.max(2,low):0;
    tail.material.emissiveIntensity=braking?4:run*(env.lights?1:.25);
  }
  function update({view,travel,steer}){
    front.rotation.x-=travel/front.userData.radius;
    rear.rotation.x-=travel/rear.userData.radius;
    bars.rotation.y=-steer;
    poseRider(rider,view);
  }
  return {wheelbase,steeringLight:head.parent===bars,illuminate,update,
    eye:upgradeEyes[id],eyePitch:-.24};
}

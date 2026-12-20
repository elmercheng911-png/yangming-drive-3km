// Original procedural 4.36 m GT. Local front = -Z, axle plane = ground + 0.33 m.
import * as T from 'three';
import {loadBike} from './bike-glb.js';
import {makeAE86} from './ae86.js';
import {makeCB350} from './cb350.js';
import {makeImperiale} from './benelli.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

const {sin,cos,abs,atan2,exp,PI,hypot,sqrt,min,max}=Math;
const clamp=(v,a,b)=>max(a,min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const v=(...a)=>new T.Vector3(...a);
function add(parent,object,x=0,y=0,z=0){
  object.position.set(x,y,z);parent.add(object);return object;
}
function group(parent,...p){return add(parent,new T.Group(),...p)}
function mat(color,metalness=0,roughness=.5){
  // No environment map. Keep chrome and silver paint visible in diffuse daylight.
  return new T.MeshStandardMaterial({color,metalness:metalness*.45,roughness:max(.2,roughness),side:T.DoubleSide});
}
function mesh(parent,m,geometry,...p){
  const obj=add(parent,new T.Mesh(geometry,m),...p);
  obj.castShadow=true;obj.receiveShadow=true;
  return obj;
}
function box(g,m,w,h,d,...p){return mesh(g,m,new T.BoxGeometry(w,h,d),...p)}
function ell(g,m,w,h,d,...p){
  const n=w>.18?24:16;
  const a=mesh(g,m,new T.SphereGeometry(1,n,n/2),...p);
  a.scale.set(w,h,d);return a;
}
function cable(g,m,r,points,smooth=false){
  const curve = new T.CatmullRomCurve3(points.map(p=>v(...p)));
  return mesh(g,m,new T.TubeGeometry(curve,smooth?max(14,points.length*4):points.length-1,r,6,false));
}
function line(g,m,r,a,b){
  const u=v(...a),d=v(...b).sub(u);
  const o=mesh(g,m,new T.CylinderGeometry(r,r,d.length(),8),...u.addScaledVector(d,.5).toArray());
  o.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());return o;
}
function surface(g,m,n,k,sample){
  const pos=[],idx=[],uv=[];
  for(let j=0;j<=k;j++)for(let i=0;i<=n;i++){
    pos.push(...sample(i/n,j/k,i,j));uv.push(i/n,j/k);
    let a=j*(n+1)+i,b=a+n+1;if(i<n&&j<k)idx.push(a,a+1,b,b,a+1,b+1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();
  return mesh(g,m,geo);
}
// Use a single draw per untextured assembly. Preserve vertex indexing and
// pack each part's finish (roughness, metalness) in the otherwise unused UVs.
// The live lamps, instrument displays, GT livery and decals remain separate.
const finishes=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide});
finishes.defines.USE_UV='';
finishes.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vUv.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vUv.y;');
  reflectSky(shader);
};
// Vary the existing specular response with the daylight and cloud cover.
const reflectedSky={value:new T.Color(.54,.66,.78)};
function reflectSky(shader){
  shader.uniforms.reflectedSky=reflectedSky;
  shader.fragmentShader='uniform vec3 reflectedSky;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 reflectionRay=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
    float gloss=1.0-smoothstep(.2,.55,roughnessFactor);
    float rim=pow(1.0-clamp(dot(normal,geometryViewDir),0.0,1.0),4.0);
    vec3 gradient=mix(reflectedSky*vec3(.083,.073,.052),reflectedSky,smoothstep(-.12,.35,reflectionRay.y));
    outgoingLight+=gradient*(.024+metalnessFactor*.34+rim*.32)*gloss;
    #include <opaque_fragment>
  `);
}
function pack(g){
  const buckets=new Map();
  for(const a of [...g.children])if(a.isMesh){
    a.updateMatrix();
    const geo=a.geometry,n=geo.attributes.position.count;
    if(!geo.index)geo.setIndex(Array.from({length:n},(_,i)=>i));
    geo.applyMatrix4(a.matrix);
    let m=a.material;
    if(m.isMeshStandardMaterial&&!m.map&&!m.emissive.getHex()&&!m.userData.livery){
      const rgb=new Float32Array(3*n);
      for(let i=0;i<n;i++){
        m.color.toArray(rgb,3*i);
        geo.attributes.uv.setXY(i,m.roughness,m.metalness);
      }
      geo.setAttribute('color',new T.BufferAttribute(rgb,3));
      m=finishes;
    }
    if(!buckets.has(m))buckets.set(m,[]);
    buckets.get(m).push(geo);g.remove(a);
  }
  for(const [m,geos] of buckets)mesh(g,m,mergeGeometries(geos));
}
function canvasMap(w,h,draw){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;m.anisotropy=4;return m;
}
function plate(){
  const m=mat(0xffffff,.06,.34);
  m.map=canvasMap(512,216,(c,w,h)=>{
    c.fillStyle='#eeeede';c.fillRect(0,0,w,h);
    c.strokeStyle='#343737';c.lineWidth=6;c.strokeRect(4,4,w-8,h-8);
    c.font='bold 127px Arial';c.textAlign='center';c.fillStyle='#152024';
    c.fillText('YMS-0201',256,158,460);
    for(const a of [110,402])for(const b of [18,198]){
      c.beginPath();c.arc(a,b,6,0,2*PI);c.fill();
    }
  });
  m.emissiveMap=m.map;m.emissive.set(0xffffff);return m;
}
function carBody(parent,M){
  const shell=group(parent), glass=group(parent);
  const {paint,black,trim,mirror,window,led,brake,reverse,head,ruby,chrome}=M;
  const width=z=>.894+.036*exp(-(((abs(z)-1.29)/.56)**2));
  const belt=z=>.937+.035*clamp(z,-.9,1.78)-.19*max(0,-z-1.32);
  const shoulder=(x,z)=>belt(z)+.04*(1-(x/width(z))**2);
  const stations=[[.155,-.058,-.068],[.194,-.024,-.007],[.229,-.016,0],
    [.255,-.021,-.02],[.376,-.028,-.012],[.43,-.005,.008],[.536,.002,.013],
    [.583,0,.006],[.669,-.012,-.015],[.709,-.005,-.011],[.761,.002,0],
    [.855,.003,.007],[.913,0,0],[.968,-.014,-.028],[1,-.042,-.06]];
  const arch=z=>.33+sqrt(max(0,.367**2-(abs(z)-1.25)**2));
  function panel(sign,i,j){
    const [a,b,c]=stations[j];
    const corner=i<=24||i>=144;
    const u=corner?clamp(min(i,168-i)/24,0,1):1;
    const w=corner?sin(u*PI/2):1;
    const dz=1-.35*w*w-.618*w**8-.032*u**14;
    let z=i<=24?-1.886-(.26+c)*dz:i>=144?1.886+(.27+c)*dz:1.886*(i-84)/60;
    const inner=abs(abs(z)-1.25);
    let y=belt(z)*a;
    if(!corner&&inner<.39){
      const edge=inner<.367?arch(z):mix(.33,.155,(inner-.367)/.023);
      y=mix(edge,belt(z),clamp((a-.155)/.845,0,1));
    }
    const x=w*(width(z)+b);
    return [sign*x,y,z];
  }
  for(const s of [-1,1]){
    for(const [start,end,m] of [[0,4,black],[4,14,paint]]){
      surface(shell,m,168,end-start,(u,f,i,j)=>panel(s,i,start+j));
    }
    // Two halves of a single crowned hood and trunk deck.
    for(const [start,end,inset] of [[0,52,0],[52,143,.9],[143,168,0]])
    surface(shell,paint,end-start,inset?2:10,(u,f,i)=>{
      const [x,y,z]=panel(s,start+i,14);
      f=mix(inset,1,f);
      return [x*f,y+.04*(1-f*f)*(x/.86)**2,z];
    });
    for(const ax of [-1.25,1.25]){
      const outline=[];
      for(let i=0;i<=48;i++){
        const a=PI*i/48,z=ax-.366*cos(a);
        outline.push([s*(width(z)-.017),.33+.366*sin(a),z]);
      }
      cable(shell,black,.016,outline);
      surface(shell,black,48,1,(u,f,i)=>[outline[i][0]-s*.257*f,outline[i][1],outline[i][2]]);
      ell(shell,black,.09,.37,.374,s*.675,.326,ax);
    }
    cable(shell,trim,.01,[[s*.865,.234,-.873],[s*.883,.248,0],[s*.865,.234,.875]],true);
    for(const z of [-.83,.58]){
      cable(shell,black,.0035,[4,5,6,7,8,9,10,11,12,13,14].map(j=>{
        const [a,b]=stations[j];return [s*(width(z)+b+.002),belt(z)*a,z];
      }));
    }
    ell(shell,trim,.013,.022,.091,s*.898,.826,.415);
    ell(shell,paint,.016,.014,.083,s*.902,.833,.417);
    const crease=[];
    for(let a=0;a<=40;a++){
      const z=-1.98+a*.022;
      crease.push([s*.56,shoulder(.576,z)+.001,z]);
    }
    cable(shell,trim,.003,crease);
  }
  box(shell,black,1.53,.13,3.91,0,.221,0);
  // Compound-curved glazing. A smooth transverse crown follows a raked roof profile.
  const profile=[[-1.11,.888,.875],[-1.047,.962,.866],[-.825,1.131,.806],
    [-.44,1.342,.713],[-.29,1.393,.698],[-.11,1.425,.685],
    [.38,1.447,.681],[.9,1.431,.695],[1.17,1.407,.703],
    [1.34,1.37,.722],[1.575,1.245,.75],[1.936,1.006,.798]];
  function roof(i,u,lift=0){
    const [z,y,w]=profile[i];
    const bulge=i<5?-.097:i>8?.09:0;
    return [w*u,y-.064*u*u+lift,z+bulge*(1-u*u)];
  }
  for(const [start,end,target,m] of [[0,1,shell,paint],[1,5,glass,window],[5,9,shell,paint],[9,11,glass,window]])
    surface(target,m,32,end-start,(u,f,i,j)=>roof(j+start,u*2-1));
  for(const s of [-1,1]){
    function side(j,f){
      const [x,y,z]=roof(j,s);
      return [mix(.856*s,x,f)+s*.017*sin(f*PI),mix(belt(z)-.018,max(belt(z),y),f),z];
    }
    for(const [start,end,target,m] of [[0,1,shell,paint],[1,8,glass,window],[8,11,shell,paint]])
      surface(target,m,end-start,6,(u,f,i)=>side(i+start,f));
    const a=Array.from({length:11},(_,i)=>roof(i+1,s));
    cable(shell,paint,.033,a,true);
    cable(shell,black,.018,a.slice(0,8).map(([x,y,z])=>[x+s*.017,y-.023,z]),true);
    cable(shell,chrome,.009,a.slice(0,8).map(([x,y,z])=>[x+s*.021,y-.036,z]),true);
    cable(shell,trim,.018,Array.from({length:8},(_,i)=>side(i+1,0)),true);
    for(const i of [6,8])line(shell,black,i===6?.037:.05,side(i,0),side(i,1));
    line(shell,trim,.029,[s*.844,.969,-.672],[s*.979,1.004,-.647]);
    ell(shell,black,.138,.066,.075,s*.985,1.049,-.672);
    ell(shell,paint,.135,.057,.068,s*.986,1.068,-.68);
    ell(shell,trim,.109,.051,.016,s*.975,1.05,-.607);
    ell(shell,head,.053,.004,.041,s*1.059,1.04,-.697);
  }
  // Narrow roof rails, antenna base and rear window weather seal.
  for(const s of [-1,1]){
    cable(shell,trim,.008,[5,6,7,8,9].map(j=>roof(j,s*.916,.002)),true);
    cable(shell,trim,.017,[9,10,11].map(j=>roof(j,s*.965,.005)),true);
  }
  ell(shell,trim,.048,.022,.093,0,1.429,.979);
  cable(shell,trim,.014,Array.from({length:31},(_,i)=>{
    const u=i/15-1;
    return [u*.775,1.046-.035*u*u,1.963-.067*u*u];
  }));
  for(let i=0;i<8;i++){
    const l=.10+i*.1, pts=[];
    for(let j=-8;j<=8;j++){
      const u=j/9;
      const a=roof(10,u),b=roof(11,u);
      pts.push(a.map((x,k)=>mix(x,b[k],l)+(k===1?.001:0)));
    }
    cable(glass,trim,.0016,pts);
  }
  surface(shell,trim,40,4,(u,f)=>{
    const a=2*u-1;
    return [a*.766,1.39-.063*a*a+.017*sin(f*PI),1.241+.29*f-.073*a*a];
  });
  ell(shell,black,.72,.019,.108,0,1.363,1.411);
  ell(shell,brake,.319,.011,.012,0,1.367,1.513);
  ell(shell,black,.031,.046,.096,0,1.455,.991).rotation.x=.29;
  // Recessed lamp bar with double return running lights and independent stop elements.
  const back=x=>2.176-.095*x*x-.167*x**8;
  const trace=(s,m,r,points)=>cable(shell,m,r,points.map(([x,y])=>[x*s,y,back(x)+.009]),true);
  surface(shell,black,64,6,(u,f)=>{
    const x=(2*u-1)*.875;
    return [x,.714+.144*f+.025*x*x,back(x)-.003-.011*(2*f-1)**2];
  });
  for(const s of [-1,1]){
    trace(s,ruby,.017,[[0,.792],[.32,.79],[.59,.797],[.775,.819],[.838,.833]]);
    trace(s,led,.008,[[0,.798],[.32,.797],[.59,.804],[.775,.826],[.838,.84]].map(([x,y])=>[x,y+.009]));
    trace(s,led,.009,[[.401,.739],[.553,.744],[.668,.754],[.756,.773],[.835,.831]]);
    for(let i=0;i<13;i++){
      const x=.423+.023*i;
      line(shell,brake,.008,[s*x,.754+.073*(x-.423),back(x)+.012],[s*(x+.022),.779+.074*(x-.423),back(x+.022)+.012]);
    }
    trace(s,reverse,.009,[[.202,.739],[.278,.74],[.316,.742]]);
    // Flush parking sensors and lower rear return between wheel and diffuser.
    for(const x of [.347,.804]){
      const z=back(x)-.002;
      ell(shell,trim,.014,.014,.008,s*x,.537,z);
      ell(shell,paint,.011,.011,.006,s*x,.537,z+.004);
    }
    trace(s,trim,.023,[[.535,.466],[.702,.466],[.814,.477]]);
    trace(s,ruby,.014,[[.59,.48],[.702,.48],[.793,.489]]);
    ell(shell,trim,.159,.065,.079,s*.567,.277,2.091);
    for(const dx of [-.059,.059]){
      line(shell,chrome,.051,[s*.567+dx,.28,2.08],[s*.567+dx,.28,2.176]);
      line(shell,black,.042,[s*.567+dx,.28,2.17],[s*.567+dx,.28,2.178]);
      mesh(shell,chrome,new T.TorusGeometry(.047,.0045,5,24),s*.567+dx,.28,2.176);
    }
    for(let j=0;j<3;j++)box(shell,trim,.016,.096,.264,s*(.09+j*.116),.197,2.04);
    cable(shell,black,.004,[[s*.65,1.01,1.912],[s*.681,.974,2.03],[s*.728,.899,back(.728)],[s*.728,.861,back(.728)]],true);
    // Grille, outer intake, running light and projector.
    ell(shell,black,.108,.109,.069,s*.693,.415,-2.041);
    ell(shell,trim,.203,.071,.104,s*.639,.597,-2.046);
    for(const a of [.562,.657])ell(shell,head,.038,.03,.022,s*a,.605,-2.149+.14*(a-.58));
    cable(shell,head,.011,[[s*.447,.646,-2.141],[s*.621,.659,-2.138],[s*.769,.636,-2.105],[s*.817,.607,-2.062]],true);
  }
  ell(shell,black,.532,.123,.055,0,.409,-2.12);
  for(let i=-13;i<=13;i++)box(shell,trim,.012,.18-.04*(i/13)**2,.025,i*.035,.402,-2.156+.022*(i/13)**2);
  // Recessed plate surround, lip and contour line below the tailgate.
  surface(shell,trim,18,4,(u,f)=>{
    const x=(.249+.055*f)*(2*u-1);
    return [x,.417+.228*f,2.177-.012*x*x];
  });
  box(shell,black,.424,.194,.024,0,.539,2.171);
  cable(shell,chrome,.007,[[-.27,.651,2.169],[0,.654,2.181],[.27,.651,2.169]],true);
  cable(shell,trim,.005,[[-.69,.718,back(.69)],[-.626,.671,back(.626)],[-.416,.659,back(.416)-.011],[0,.666,2.163],[.416,.659,back(.416)-.011],[.626,.671,back(.626)],[.69,.718,back(.69)]],true);
  cable(shell,black,.008,[[-.754,.426,back(.754)],[-.522,.421,back(.522)],[0,.405,2.175],[.522,.421,back(.522)],[.754,.426,back(.754)]],true);
  ell(shell,trim,.067,.036,.011,0,.917,2.164);
  mesh(shell,M.plate,new T.PlaneGeometry(.39,.164),0,.541,2.185);
  for(const s of [-1,1]){
    line(shell,chrome,.005,[0,.899,2.178],[s*.046,.943,2.177]);
    line(shell,chrome,.005,[s*.046,.943,2.177],[0,.922,2.179]);
  }
  pack(shell);pack(glass);
  return glass;
}
function wheel(parent,M,side,z){
  const hub=group(parent,side*.782,.334,z), rim=group(hub);
  const tire=[[-.111,.215],[-.116,.25],[-.115,.295],[-.101,.324],[-.083,.334],[.083,.334],[.101,.324],[.115,.295],[.116,.25],[.111,.215]];
  surface(rim,M.rubber,48,tire.length-1,(u,f,i,j)=>{
    const [x,r]=tire[j];return [x,r*cos(u*PI*2),r*sin(u*PI*2)];
  });
  function disc(m,r,x,thick){
    const a=mesh(rim,m,new T.CylinderGeometry(r,r,thick,40),side*x,0,0);a.rotation.z=PI/2;
  }
  disc(M.trim,.223,.012,.151);disc(M.rotor,.177,.088,.006);
  disc(M.black,.078,.094,.009);disc(M.chrome,.045,.112,.014);
  for(let i=0;i<10;i++){
    const a=i*PI/5,x=cos(a),y=sin(a);
    const spoke=box(rim,M.chrome,.019,.186,.016,side*.107,x*.132,y*.132);
    spoke.rotation.x=a+.143;
    const b=box(rim,M.trim,.016,.19,.038,side*.103,x*.129,y*.129);
    b.rotation.x=a+.17;
  }
  for(const r of [.218,.299]){
    const ring=mesh(rim,r===.218?M.chrome:M.trim,new T.TorusGeometry(r,.004,5,48),side*.114,0,0);
    ring.rotation.y=PI/2;
  }
  pack(rim);return {rim,hub,z,side};
}
function gauges(c,w,h,speed,rpm=840){
  c.fillStyle='#091116';c.fillRect(0,0,w,h);
  c.textAlign='center';c.lineCap='round';
  for(const i of [-1,1]){
    const x=w/2+i*292;
    for(let j=0;j<=48;j++){
      const a=2.29+j*.102;
      c.strokeStyle=j>40?'#fe6a39':'#accacb';
      c.lineWidth=j%6===0?6:3;c.beginPath();
      const r=j%6===0?99:110;
      c.moveTo(x+cos(a)*r,175+sin(a)*r);c.lineTo(x+cos(a)*121,175+sin(a)*121);c.stroke();
      if(j%6===0){
        c.font='bold 24px Arial';c.fillStyle='#d8ebeb';
        c.fillText(j/6*(i===-1?1:20),x+cos(a)*78,184+sin(a)*78);
      }
    }
    const a=2.29+min(4.86,i===-1?rpm*.000612:abs(speed)*.0306);
    c.strokeStyle='#ff7956';c.lineWidth=6;c.beginPath();c.moveTo(x,175);c.lineTo(x+cos(a)*108,175+sin(a)*108);c.stroke();
  }
  c.fillStyle='#dcf7f9';c.font='bold 133px Arial';c.fillText(abs(speed),512,186);
  c.fillStyle='#cfdbdf';c.font='32px Menlo, monospace';c.fillText('km/h',512,229);
  c.fillStyle='#ffa659';c.font='bold 41px Arial';c.fillText(speed<0?'R':'D',512,286);
}
function cockpit(parent,M){
  const cab=group(parent), fixed=group(cab),{trim,black,chrome,paint}=M;
  const driver=-.341;
  ell(fixed,black,.962,.17,.337,0,.781,-.798);
  box(fixed,trim,1.677,.041,.326,0,.914,-.936);
  for(const s of [-1,1]){
    line(fixed,trim,.069,[s*.874,.919,-1.032],[s*.69,1.365,-.317]);
    line(fixed,black,.023,[s*.814,.926,-1.029],[s*.661,1.349,-.333]);
    line(fixed,black,.054,[s*.888,.933,-1],[s*.89,.927,.55]);
  }
  box(fixed,trim,1.804,.142,.167,0,.752,-.467);
  box(fixed,chrome,1.788,.008,.012,0,.834,-.377);
  for(let j=-4;j<=4;j++)box(fixed,black,.49,.006,.016,.24,.793+j*.009,-.37);
  // Contrasting dash seam, recessed defogger slots and brushed aluminium insets.
  for(const s of [-1,1]){
    for(let i=0;i<4;i++)box(fixed,black,.37,.009,.009,.357*s,.937,-.989+i*.016);
    line(fixed,trim,.022,[.833*s,.922,-.954],[.745*s,1.298,-.431]);
    box(fixed,black,.169,.122,1.01,s*.801,.889,-.446);
    line(fixed,chrome,.003,[.725*s,.952,-.947],[.725*s,.952,-.029]);
  }
  for(const [center,w] of [[-.713,.149],[.218,.364]]){
    box(fixed,black,w+.043,.121,.218,center,.868,-.552);
    box(fixed,trim,w+.008,.071,.04,center,.877,-.43);
    box(fixed,black,w,.062,.032,center,.877,-.421);
    for(let i=-2;i<=2;i++)box(fixed,trim,w,.005,.007,center,.877+i*.012,-.404);
    box(fixed,chrome,.041,.007,.011,center,.877,-.398);
  }
  for(let i=0;i<2;i++)line(fixed,i?M.stitch:chrome,.0018,[-.133,.851+i*.011,-.384],[.793,.851+i*.011,-.384]);
  const cluster=canvasMap(1024,320,(c,w,h)=>gauges(c,w,h,0));
  const inst=new T.MeshBasicMaterial({map:cluster});
  ell(fixed,trim,.266,.128,.206,driver,.907,-.681);
  box(fixed,black,.446,.148,.059,driver,.897,-.464);
  mesh(fixed,inst,new T.PlaneGeometry(.341,.1066),driver,.897,-.425).rotation.x=-.083;
  const alcantara=group(cab,driver,.856,-.305);
  alcantara.rotation.x=-.304;
  const helm=group(alcantara);
  mesh(helm,trim,new T.TorusGeometry(.167,.019,12,60));
  mesh(helm,black,new T.TorusGeometry(.165,.003,5,60),0,0,.017);
  for(const s of [-1,1]){
    line(helm,black,.021,[s*.04,0,0],[s*.163,.001,0]);
    line(helm,chrome,.006,[s*.037,-.026,.018],[s*.154,-.021,.013]);
    line(helm,trim,.023,[s*.015,-.045,0],[s*.022,-.163,0]);
    line(helm,chrome,.004,[s*.033,-.058,.016],[s*.024,-.149,.018]);
    for(let i=0;i<3;i++)box(helm,chrome,.009,.005,.002,s*(.088+i*.014),.002,.021);
    box(fixed,black,.069,.014,.024,driver+s*.169,.867,-.37);
  }
  box(helm,M.stitch,.017,.036,.04,0,.167,0);
  ell(helm,black,.087,.061,.033,0,0,.01);
  for(const s of [-1,1])line(helm,chrome,.003,[0,-.006,.046],[s*.023,.007,.046]);
  // Slim A-pillar handles and rear-view mirror just inside windshield.
  line(fixed,trim,.012,[0,1.618,-.448],[0,1.357,-.449]);
  box(fixed,black,.223,.074,.024,0,1.356,-.444).rotation.y=-.16;
  // Flip the rear view in mirror UVs, leave its render target unmodified.
  const rearMaterial=new T.MeshBasicMaterial({side:T.DoubleSide});
  const rearMirror=surface(fixed,rearMaterial,28,10,(u,f)=>{
    const a=2*u-1,b=2*f-1;
    const x=.102*a*(1-.04*Math.pow(b,6));
    return [x-.002,1.356+b*.03*(1-.14*Math.pow(a,8)),-.43+.16*x];
  });
  const uv=rearMirror.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
  const sideMirror=surface(fixed,rearMaterial,16,8,(u,f)=>{
    const a=2*u-1,b=2*f-1;
    return [-.932+.086*a*(1-.12*b**4),1.058+.039*b*(1-.31*a**4),-.585+.011*a];
  });
  const sideUV=sideMirror.geometry.attributes.uv;
  for(let i=0;i<sideUV.count;i++)sideUV.setXY(i,.99-.42*sideUV.getX(i),.138+.67*sideUV.getY(i));
  const rearCamera=new T.PerspectiveCamera(27,3.3,.12,8500);
  pack(fixed);pack(helm);
  return {cab,helm,cluster,rearCamera,rearMaterial};
}
function wiper(parent,M,x){
  const arm=group(parent,x,.968,-1.155+.06*Math.abs(x));
  arm.rotation.x=.959;
  const blade=group(arm);
  line(blade,M.trim,.007,[0,0,0],[.06,.339,.002]);
  line(blade,M.black,.011,[.068,.079,0],[.044,.651,0]);
  pack(blade);
  blade.rotation.z=-1.413;
  return blade;
}
// Emissive lamps only. Extra point and spot lights would slow every leaf shader.
function lamps(M){
  return (env,stopping,speed)=>{
    M.head.emissiveIntensity=env.lights?1:0;
    M.brake.emissiveIntensity=stopping?4:.025;
    M.led.emissiveIntensity=env.lights?1.45:.36;
    M.reverse.emissiveIntensity=speed<-.05?2:0;
    if(M.plate)M.plate.emissiveIntensity=.16;
  };
}
function shadow(parent,bike){
  const map=canvasMap(256,512,(c,w,h)=>{
    const grad=c.createRadialGradient(w/2,w/2,45,w/2,w/2,128);
    for(const [t,v] of [[0,.91],[.27,.74],[.57,.31],[1,0]])grad.addColorStop(t,'rgba(0,0,0,'+v+')');
    c.scale(1,2);c.fillStyle=grad;c.fillRect(0,0,w,w);
  });
  const m=new T.MeshBasicMaterial({map,opacity:bike?.64:.87,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const a=add(parent,new T.Mesh(new T.PlaneGeometry(bike?1.26:3.44,bike?3.28:6.73),m),0,.034,0);
  a.rotation.x=-PI/2;
}
function materials(id){
  const M={
    paint:mat(0xb5b4a9,.63,.203),chrome:mat(0xcbd1d4,.83,.234),
    rubber:mat(0x1a1a1a,.02,.79),rotor:mat(0x615e57,.71,.46),
    black:mat(0x101214,.09,.66),trim:mat(0x25292b,.36,.33),stitch:mat(0xe15b28,.1,.55),
    mirror:mat(0x8399a0,.84,.094),window:mat(0x1c2a32,.41,.106),
    ruby:mat(0x9a1613,.31,.19),led:mat(0x851913,.23,.184),brake:mat(0xa21215,.1,.22),
    reverse:mat(0x666974,.21,.187),head:mat(0xd2e3ef,.33,.139),plate:vehicles[id].bike?null:plate()
  };
  M.paint.userData.livery=id==='gt';
  if(id==='gt')M.paint.onBeforeCompile=s=>{
    reflectSky(s);
    s.vertexShader='varying vec3 carLocal;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncarLocal=position;');
    s.fragmentShader='varying vec3 carLocal;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float livery=.62+.38*smoothstep(.35,.74,carLocal.y);
      float hatch=smoothstep(1.7,2.1,carLocal.z);
      livery*=1.-hatch*.39*exp(-24.*abs(carLocal.y-.697));
      livery*=1.-.25*hatch*smoothstep(.92,1.,carLocal.y);
      diffuseColor.rgb*=livery;
    `);
  };
  M.head.emissive.set(0xfff6dc);M.led.emissive.set(0xff170a);M.brake.emissive.set(0xff0c04);M.reverse.emissive.set(0xfff8de);
  return M;
}
const helpers={add,group,mat,mesh,box,ell,cable,line,surface,pack,canvasMap,v,wheel,wiper,reflectSky};
function makeGT(body,M){
  const glass=carBody(body,M),{cab,helm,cluster,rearCamera,rearMaterial}=cockpit(body,M);
  const wipers=[-.665,.024].map(x=>wiper(body,M,x));
  const wheels=[-1.25,1.25].flatMap(z=>[-1,1].map(side=>wheel(body.parent,M,side,z)));
  let lastReading=NaN,lastRpm,wipe=0;
  function update({view,speed,rpm,steer,env,dt}){
    glass.visible=view===0;cab.visible=view===1;
    if(cab.visible){
      helm.rotation.z=-steer*4.65;
      const kmh=Math.round(speed*3.6),rev=Math.round((rpm??840)/60)*60;
      if(lastReading!==kmh||lastRpm!==rev){
        lastRpm=rev;
        gauges(cluster.image.getContext('2d'),1024,320,kmh,rev);
        cluster.needsUpdate=true;lastReading=kmh;
      }
    }
    if(env.rain>.06||wipe>.0001){
      wipe+=dt*(.67+.58*env.rain);
      if(wipe>1)wipe=env.rain>.06?wipe-1:0;
    }
    for(const a of wipers)a.rotation.z=-1.413+.673*(1-cos(wipe*2*PI));
  }
  return {wheels,rearCamera,rearMaterial,update,eye:[-.341,1.183,.066],front:[0,1.181,-1.067],eyePitch:-.126,frontPitch:-.132};
}
// Launch acceleration and torque falloff are tuned for this route, in m/s² and m/s.
const motorcycleSpec={bike:true,wheelbase:1.44,track:0,fov:[53,59,70,54],distance:5.08,launch:4.95,falloff:34};
// One registry drives both the garage UI and the physics/model loader.
export const vehicles={
  gt:{label:'GT',short:'GT',bike:false,make:makeGT,launch:5.17,falloff:39,wheelbase:2.5,track:1.564,fov:[53,59,68,54],distance:7.15},
  ae86:{label:'Toyota AE86',short:'AE86',bike:false,make:makeAE86,launch:4.42,falloff:42,wheelbase:2.4,track:1.39,fov:[52,58,70,54],distance:7.28},
  cb350:{...motorcycleSpec,label:'Honda CB350 Highness',short:'CB350',file:'cb350_highness.glb',make:makeCB350},
  bmw_r50_2:{...motorcycleSpec,launch:4.6,falloff:35,label:'1960 BMW R50/2',short:'R50/2',file:'bmw_r50_2.glb'},
  ninja400:{...motorcycleSpec,launch:6.55,falloff:43,label:'Kawasaki Ninja 400',short:'Ninja 400',file:'ninja400.glb'},
  mt07:{...motorcycleSpec,launch:7.4,falloff:46,label:'Yamaha MT-07',short:'MT-07',file:'mt07.glb'},
  vespa150:{...motorcycleSpec,launch:3.65,falloff:30,label:'Vespa Sprint 150',short:'Sprint 150',file:'vespa150.glb'},
  drgbt:{...motorcycleSpec,launch:4.25,falloff:33,label:'SYM DRGBT',short:'DRGBT',file:'drgbt.glb'},
  benelli:{...motorcycleSpec,label:'Benelli Imperiale 400',short:'Imperiale',file:'benelli_imperiale_400.glb',make:makeImperiale},
  bmw_r90s:{...motorcycleSpec,launch:5.6,falloff:40,label:'1976 BMW R90S',short:'R90S',file:'bmw_r90s.glb'},
  super_cub_c125:{...motorcycleSpec,launch:3.2,falloff:26,label:'Honda Super Cub C125',short:'Cub C125',file:'super_cub_c125.glb'}
};
export function makeCar(scene,camera,geo){
  const chassis=group(scene),models=new Map(),pending=new Map();
  let model,spec,body,wheels,bike,selection=0;
  // The original cockpit owns the rear texture. All other vehicles sample it too.
  function build(id,rear){
    const base=new T.Group(),shell=group(base),M=materials(id),vehicle=vehicles[id];
    function finish(rig,source){
      rig.illuminate??=lamps(M);
      shadow(base,vehicle.bike);
      base.name=id;
      Object.assign(rig,{base,body:shell,source});
      models.set(id,rig);
      return rig;
    }
    const procedural=()=>finish(vehicle.make(shell,M,helpers,rear),'procedural');
    if(!vehicle.file)return procedural();
    // Only the CB350 has a procedural equivalent. Keep the last working
    // vehicle visible and let the caller report other asset failures.
    const asset=loadBike(id,vehicle.file,shell,M,helpers,rear);
    return asset.then(rig=>finish(rig,vehicle.file),error=>{
      if(!vehicle.make)throw error;
      shell.clear();
      return procedural();
    });
  }
  const {rearCamera,rearMaterial}=build('gt');
  function setRoads(next){geo=next}
  const car={reflectedSky:reflectedSky.value,get bike(){return bike},
    get beamSteer(){return model.steeringLight?car.steer:0},
    get vehicleSource(){return model.source},
    setRoads,selectVehicle,group:chassis,rearCamera,rearMaterial,reset,update,x:0,y:0,z:0,yaw:0,speed:0,steer:0,steerLimit:.55};
  let lat=0,rate=0,squat=0,lean=0,heave=0,damper=0,heading=0,tilt=0,roll=0,pitch=0;
  let reverseWait=0,travel=0;
  async function selectVehicle(id){
    if(!Object.hasOwn(vehicles,id))return false;
    const token=++selection;
    if(id===car.vehicle)return true;
    let next=models.get(id);
    if(!next){
      if(!pending.has(id)){
        const result=Promise.resolve(build(id,rearMaterial)).finally(()=>pending.delete(id));
        pending.set(id,result);
      }
      try{next=await pending.get(id)}
      catch(error){
        if(token!==selection)return false;
        throw error;
      }
      if(token!==selection)return false;
    }
    activate(id,next);
    return true;
  }
  function activate(id,next){
    if(model)chassis.remove(model.base);
    model=next;body=model.body;spec=vehicles[id];bike=spec.bike;
    chassis.add(model.base);
    car.vehicle=id;car.rpm=undefined;car.wheelbase=model.wheelbase??spec.wheelbase;
    // Motorcycle suspension samples the ground at the actual tyre contacts.
    wheels=bike?[{z:-car.wheelbase/2,side:0},{z:car.wheelbase/2,side:0}]:model.wheels;
    const speed=car.speed;
    reset(car);
    car.speed=bike?clamp(speed,-1.25,32):speed;
  }
  activate('gt',models.get('gt'));
  function reset({x,y,z,yaw}){
    Object.assign(car,{x,z,y:y??geo.height(x,z),yaw,speed:0,steer:0,steerLimit:bike?.49:.55,lean:0});
    heading=yaw;lat=rate=squat=lean=reverseWait=damper=pitch=roll=0;
    contact(0);tilt=pitch;heave=car.y;
    position();
  }
  function contact(h,ground=geo.sample(car.x,car.z)){
    const center=ground?.y??car.y;
    car.onRoad=!!ground?.road;
    car.groundY=center;
    const s=sin(car.yaw),c=cos(car.yaw);
    let avg=0,front=0,left=0;
    for(const wheel of wheels){
      const dx=spec.track*.5*wheel.side,dz=wheel.z;
      const hit=geo.sample(car.x+c*dx-s*dz,car.z+s*dx+c*dz);
      // A wheel over a bridge lip must not pull the chassis down to the ravine.
      const y=hit&&abs(hit.y-center)<(ground?.road ? .48 : 1.1)?hit.y:center;
      wheel.floor=y;
      avg+=y;front+=dz<0?y:-y;left+=dx<0?y:-y;
    }
    const a=h===0?1:1-exp(-h*23);
    pitch=mix(pitch,clamp(atan2(front,car.wheelbase*wheels.length/2),-.53,.53),a);
    roll=bike?0:mix(roll,clamp(atan2(-left,2*spec.track),-.47,.47),a);
    car.y=clamp(avg/wheels.length,center-.05,center+.062);
    if(h){
      // Damped vertical suspension; stops constrain travel on abrupt transitions.
      damper+=((car.y-heave)*242-25*damper)*h;
      heave=clamp(heave+damper*h,car.y-.105,car.y+.103);
    }
    if(!bike)for(const w of wheels){
      w.hub.position.y=(w.radius??.334)+clamp(w.floor-car.y+w.z*sin(pitch)-spec.track*.5*w.side*sin(roll),-.113,.084);
    }
  }
  function position(){
    chassis.position.set(car.x,car.y,car.z);
    chassis.rotation.set(pitch,-car.yaw,roll,'YXZ');
    car.lean=lean;
    // Roll the whole bike around the contact line. Limit suspension travel so
    // the wheels, which are part of the bike assembly, stay on the pavement.
    body.position.y=bike?clamp((heave-car.y)*.15,-.016,.016)+.061*(1-cos(lean)):heave-car.y;
    body.rotation.set(squat,0,lean);
  }
  function motorcycle(h,turn,speed,grip){
    // Bank into a coordinated turn: tan(bank) = v * yawRate / g.
    // Blend to direct steering below walking speed. No tyre-slip accumulator.
    const v=abs(speed);
    car.steerLimit=.49/(1+.039*v*v);
    car.steer=mix(car.steer,turn*car.steerLimit,1-exp(-h*(turn?11:15)));
    const curve=Math.tan(car.steer)/car.wheelbase;
    const lateral=clamp(speed*speed*curve,-7.65*grip,7.65*grip);
    const target=-Math.atan(lateral/9.81);
    lean=mix(lean,target,1-exp(-h*(turn?7.8:9.5)));
    const direct=speed*curve;
    const bankRate=-9.81*Math.tan(lean)/(v>.01?speed:1);
    const limit=7.65*grip/max(2,v);
    rate=clamp(mix(direct,bankRate,T.MathUtils.smoothstep(v,1.5,4)),-limit,limit);
    lat=0;
  }
  function automobile(h,turn,speed,grip,hand){
    car.steerLimit=.55/(1+.009*speed*speed);
    car.steer=mix(car.steer,turn*car.steerLimit,1-exp(-h*(turn?8:12)));
    const maxRate=9.2*grip/max(2,abs(speed));
    const ideal=speed*Math.tan(car.steer)/car.wheelbase;
    const target=clamp(ideal,-maxRate,maxRate)*(hand?1.53:1);
    rate=mix(rate,target,1-exp(-h*(hand?4.2:10)*sqrt(grip)));
    lat+=(-rate*speed+(rate*car.wheelbase*.5-lat)*(hand?1.14:14*grip))*h;
    lat=clamp(lat,-abs(speed)*.68,abs(speed)*.68);
    lean=mix(lean,clamp(rate*speed*.007,-.067,.067),1-exp(-h*8));
  }
  function step(h,input,env){
    const {gas,brake,turn,hand}=input,old=car.speed;
    const road=car.onRoad;
    const grip=(road?1:.54)*(1-.427*env.wet);
    // S doubles as reverse after a stop. On the bike, walk it back slowly.
    reverseWait=brake>0&&old<=.06?reverseWait+h:0;
    const thrust=spec.launch*(1-max(old,0)/spec.falloff);
    const back=bike?(reverseWait>.85?2.9*(1+old/1.25):0):(reverseWait>.32?3.6*(1+old/9):0);
    const demand=gas>0?gas*(old<-.08?9.4:thrust)
      :brake>0?-brake*(old>.06?(bike?8.35:10):back):0;
    const downhill=-9.81*sin(pitch);
    const hold=abs(old)<.065&&abs(demand)<.01;
    const engineBrake=bike&&old>1?(1-gas)*min(.96,old*.155):0;
    const drag=.214+old**2*(road?(bike?.0036:.0027):.083)+(!road?.63:0)+(hand?10*grip:0)+engineBrake;
    const torque=clamp(demand,-9.35*grip,9.35*grip);
    let speed=hold?0:old+(torque+downhill)*h;
    speed=Math.sign(speed)*max(0,abs(speed)-drag*h);
    if(speed*old<0&&brake>0&&old>0)speed=0;
    speed=bike?clamp(speed,-1.25,32):clamp(speed,-10,36);
    if(geo.limitSpeed)speed=geo.limitSpeed(car.x,car.z,car.yaw,speed);
    car.speed=speed;
    if(bike)motorcycle(h,turn,speed,grip);
    else automobile(h,turn,speed,grip,hand);
    const accel=(speed-old)/h;
    squat=mix(squat,bike?clamp(accel*.003,-.027,.013):clamp(accel*.0047,-.044,.025),1-exp(-h*7));
    const oldYaw=car.yaw;
    car.yaw+=rate*h;
    const s=sin(car.yaw),c=cos(car.yaw);
    const vx=s*speed+c*lat,vz=-c*speed+s*lat;
    let x=car.x+vx*h,z=car.z+vz*h;
    const next=geo.sample(x,z);
    // Only bound the non-road shoulder. Slow progressively; stop on missing
    // triangles and steep discontinuities (especially bridge parapets).
    const offset=next&&!next.road?geo.nearest(x,z).distance:0;
    const stepHeight=abs((next?.y??car.groundY)-car.groundY);
    if(!next||stepHeight>.34+hypot(vx,vz)*h*.85||
       (offset>25&&offset>geo.nearest(car.x,car.z).distance)){
      car.speed*=-.11;lat=rate=0;car.yaw=oldYaw;
      speed=0;
      contact(h);
    }else{
      if(offset>10)car.speed*=exp(-h*min(6,(offset-10)*.36));
      car.x=x;car.z=z;
      contact(h,next);
    }
    travel+=speed*h;
    if(!bike)for(const w of wheels){
      w.rim.rotation.x-=speed*h/(w.radius??.334);
      if(w.z<0)w.hub.rotation.y=-car.steer;
    }
    heading=mix(heading,car.yaw,1-exp(-h*7.75));
    tilt=mix(tilt,pitch,1-exp(-h*6));
  }
  const eye=v(),look=v(),up=v(0,1,0);
  function frame(view){
    const tall=clamp(1.48-camera.aspect,0,1);
    const fov=spec.fov[view]+tall*17+min(4,abs(car.speed)*.178);
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    if(view!==2){
      const near=view===1,high=view===3;
      const r=spec.distance*(near?.75:high?1.5:1)+tall*.86,s=sin(heading),c=cos(heading);
      const x=car.x-s*r,z=car.z+c*r;
      const level=high?7.8:near?(bike?1.87:1.92):(bike?2.38:2.64);
      const ahead=high?4.1:near?5:6.4;
      let y=car.y+level-tilt*r;
      // Keep line of sight when backing into a slope or tight uphill corner.
      for(let i=1;i<=5;i++){
        const t=i/5;
        const hit=geo.sample(mix(car.x,x,t),mix(car.z,z,t));
        if(hit)y=max(y,car.y+1.28+(hit.y+.45-car.y-1.28)/t);
      }
      camera.position.set(x,y,z);
      look.set(car.x+ahead*s,car.y+(bike?.23:.56)+tilt*ahead,car.z-ahead*c);
      camera.up.copy(up);camera.lookAt(look);
    }else{
      eye.fromArray(model.eye);
      body.localToWorld(eye);camera.position.copy(eye);
      body.getWorldQuaternion(camera.quaternion);
      if(bike)camera.rotateZ(-lean*.63);
      camera.rotateX(model.eyePitch);
    }
  }
  function update(dt,input,env,view=0){
    let remain=min(.12,dt);
    while(remain>1e-6){const h=min(remain,1/100);step(h,input,env);remain-=h}
    position();
    // A parked preview stays upright even if the menu opened mid-corner.
    if(view===4){
      body.rotation.set(0,0,0);
      body.position.y=0;
    }
    const modelView=view===2?1:bike&&view===4?2:0;
    model.update({view:modelView,speed:car.speed,rpm:car.rpm,steer:car.steer,travel,dt,env,input});
    travel=0;
    if(view===2){
      rearCamera.position.copy(body.localToWorld(eye.set(0,bike?1.14:1.27,bike?.87:1.667)));
      body.getWorldQuaternion(rearCamera.quaternion);
      rearCamera.rotateY(Math.PI);rearCamera.rotateX(-.094);
      rearCamera.updateMatrixWorld();
      rearMaterial.color.setHex(rearMaterial.map?0xffffff:0x455b67);
    }
    model.illuminate(env,input.brake>.02||input.hand||car.speed<-.1&&input.gas>.02,car.speed);
    frame(view===4?0:view);
  }
  return car;
}

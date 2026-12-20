// Honda CB350 bodywork and instruments, mounted on the shared rider rig.
import * as T from 'three';
import {motorcycle} from './motorcycle.js';

const {PI,cos,sin,abs,pow,sign}=Math, tau=2*PI;
const rounded=(x,k)=>sign(x)*pow(abs(x),k);

export function makeCB350(body,M,H,rearMaterial){
  return motorcycle(body,M,H,rearMaterial,{build,instruments});
}

function build(bike,fork,M,K){
  const {group,mat,mesh,box,ell,cable,line,surface,disc,ring,form,lettering,flatten,fender,candy,bone,gold,leather,suede,ink}=K;
  const {chrome,black,trim,led,brake,head}=M;
  const amber=mat(0xef7418,.28,.16),saddle=mat(0x482b22,.04,.6);
  const sides=[-1,1];
  fender(fork,-.72,.334,.378,.068,-.756,1.34,chrome);
  fender(bike,.72,.327,.384,.089,-1.56,1.31,candy);
  for(const s of sides){
    const x=s*.104;
    cable(bike,chrome,.014,[[x,.728,.475],[s*.154,.763,.526],[s*.154,.829,.757],[s*.111,.841,.866],[0,.841,.888]],true);
  }
  // Air-cooled single. Dark fin recesses, machined edges, exposed cases.
  const engine=group(bike,0,.352,-.082);
  engine.rotation.x=-.104;
  disc(engine,black,.159,.288,0,0,.042);
  disc(engine,trim,.113,.242,0,.011,-.062);
  box(engine,black,.197,.287,.187,0,.198,-.068);
  for(let i=0;i<12;i++){
    const y=.092+i*.02,r=.128+.009*(i>8);
    disc(engine,black,r,.014,0,y,-.068,'y',12);
    disc(engine,chrome,r+.001,.003,0,y+.007,-.068,'y',12);
  }
  box(engine,trim,.246,.059,.167,0,.359,-.069);
  for(const s of sides){
    disc(engine,trim,.114,.033,s*.144,0,.036);
    ring(engine,chrome,.099,.003,s*.161,0,.036);
    disc(engine,black,.081,.004,s*.162,0,.036);
    for(let i=0;i<8;i++)disc(engine,chrome,.007,.006,s*.162,.103*cos(i*PI/4),.036+.103*sin(i*PI/4),'x',6);
    line(engine,trim,.008,[s*.096,.109,-.157],[s*.096,.346,-.157]);
    cable(engine,black,.01,[[s*.06,.379,-.121],[s*.115,.431,-.14],[s*.107,.428,.114]],true);
  }
  flatten(engine);
  // One right-hand swept header, widening silencer and dark recessed outlet.
  cable(bike,chrome,.027,[[.037,.593,-.262],[.059,.531,-.386],[.102,.29,-.377],
    [.151,.202,-.242],[.171,.201,.083],[.188,.234,.321]],true);
  form(bike,chrome,[[.245,.03,.03,.22,.182],[.445,.057,.058,.265,.193],
    [.494,.059,.059,.276,.194],[.91,.057,.057,.376,.194],[.981,.05,.05,.392,.194]],1);
  for(const [m,r,z] of [[trim,.049,.982],[chrome,.033,.989],[ink,.026,.996]]){
    disc(bike,m,r,.009,.194,.392+(z-.981)*.23,z,'z').rotation.x=PI/2-.23;
  }
  ring(bike,chrome,.057,.005,.194,.367,.879,'z').rotation.x=-.23;
  line(bike,trim,.013,[.183,.285,.459],[.137,.422,.386]);

  // Pressed steel teardrop with a two-tone panel following the tank curvature.
  const tank=[[-.454,.012,.018,.842],[-.426,.115,.104,.842],[-.353,.169,.129,.843],
    [-.253,.184,.135,.84],[-.136,.181,.118,.827],[-.042,.158,.096,.805],
    [.056,.116,.063,.785],[.112,.07,.041,.775],[.132,0,0,.78]];
  form(bike,candy,tank,.85,false,40);
  const badge=lettering('HONDA','#211611','transparent','bold 118px Georgia');
  badge.alphaTest=.34;
  const sideBadge=lettering('H’ness   CB350','#ede7d4','#141619','italic bold 70px Arial');
  for(const s of sides){
    const point=(i,t)=>{
      const [z,w,h,y]=tank[i+1],a=.16+t*.47+.094*i;
      return [s*(w*rounded(cos(a),.85)+.002),y+h*rounded(sin(a),.85),z];
    };
    surface(bike,bone,5,8,(u,t,i)=>point(i,t-.52));
    for(const t of [-.52,.48])cable(bike,gold,.002,Array.from({length:6},(_,i)=>point(i,t)));
    const a=mesh(bike,badge,new T.PlaneGeometry(.155,.038),s*.19,.875,-.245);
    a.rotation.order='YXZ';a.rotation.set(-.214,s*1.573,.044*s);
    ell(bike,black,.061,.115,.208,s*.109,.597,.271);
    mesh(bike,sideBadge,new T.PlaneGeometry(.155,.039),s*.172,.605,.27).rotation.y=s*PI/2;
  }
  disc(bike,black,.052,.01,0,.975,-.252,'y');
  disc(bike,chrome,.048,.012,0,.98,-.252,'y');
  ring(bike,trim,.033,.0012,0,.986,-.252,'y');
  disc(bike,chrome,.031,.006,0,.988,-.252,'y');
  for(let i=0;i<6;i++){
    const a=i*PI/3;
    disc(bike,trim,.003,.002,.04*sin(a),.986,-.252+.04*cos(a),'y',6);
  }
  box(bike,trim,.025,.003,.006,0,.992,-.256);
  box(bike,chrome,.033,.008,.009,0,.992,-.233);
  form(bike,saddle,[[.038,0,0,.785],[.077,.111,.037,.778],[.238,.163,.047,.756],
    [.351,.165,.051,.754],[.456,.155,.061,.77],[.548,.145,.055,.787],
    [.75,.132,.051,.786],[.799,.103,.041,.781],[.823,0,0,.777]],.63);
  for(const s of sides)cable(bike,suede,.005,[[s*.141,.77,.153],[s*.158,.772,.342],[s*.141,.808,.543],[s*.12,.81,.75],[0,.8,.818]],true);
  box(bike,leather,.297,.127,.029,0,.774,.532);

  // Round headlamp and horizontally split reflector; concentric round tail light.
  ell(fork,trim,.107,.104,.103,0,.9,-.598);
  disc(fork,chrome,.111,.05,0,.9,-.681,'z',40);
  disc(fork,trim,.1,.009,0,.9,-.708,'z',40);
  disc(fork,head,.089,.01,0,.9,-.716,'z',40);
  ring(fork,chrome,.094,.005,0,.9,-.722,'z');
  box(fork,trim,.18,.011,.006,0,.9,-.724);
  line(bike,trim,.018,[0,.671,.823],[0,.726,.915]);
  disc(bike,chrome,.064,.043,0,.722,.924,'z');
  disc(bike,brake,.054,.025,0,.722,.951,'z');
  ring(bike,led,.047,.007,0,.722,.966,'z');
  ring(bike,brake,.025,.004,0,.722,.965,'z');
  box(bike,black,.205,.126,.027,0,.602,1.018).rotation.x=-.28;
  mesh(bike,lettering('CB-350','#131820','#eeeae1'),new T.PlaneGeometry(.19,.109),0,.606,1.034).rotation.x=-.28;
  box(bike,brake,.071,.017,.018,0,.53,1.047);
  for(const s of sides)for(const [g,y,z,dir] of [[bike,.715,.922,1],[fork,.831,-.564,-1]]){
    line(g,trim,.012,[0,y,z],[s*.18,y,z]);
    disc(g,chrome,.036,.044,s*.185,y,z,'z');
    disc(g,amber,.032,.012,s*.185,y,z+.026*dir,'z');
    ring(g,chrome,.033,.002,s*.185,y,z+.033*dir,'z',24);
  }
}

function instruments(fork,{black,chrome,trim},{canvasMap,group,disc,ring,mesh,flatten}){
  // Chrome-bezel analogue speedometer with an inset LCD.
  function dial(c,w,h,kph){
    c.fillStyle='#090d12';c.fillRect(0,0,w,h);c.save();c.translate(w/2,h/2);
    c.lineCap='round';c.textAlign='center';c.textBaseline='middle';
    c.strokeStyle='#ceb992';c.lineWidth=3;c.beginPath();c.arc(0,0,237,0,tau);c.stroke();
    const angle=s=>2.495+4.435*s/160;
    for(let i=0;i<=32;i++){
      const a=angle(i*5),x=cos(a),y=sin(a);
      c.strokeStyle=i>27?'#ff652d':'#f8e7c5';c.lineWidth=i%4===0?7:3;
      c.beginPath();const r=i%4===0?184:210;c.moveTo(x*r,y*r);c.lineTo(x*226,y*226);c.stroke();
      if(i%4===0){
        c.font='bold 34px Arial';c.fillStyle='#fff4da';c.fillText(i*5,x*148,y*148);
      }
    }
    c.fillStyle='#ede8dc';c.font='bold 25px Georgia';c.fillText('HONDA',0,-79);
    c.font='24px Arial';c.fillText('km/h',0,-47);
    c.fillStyle='#bfdfda';c.fillRect(-110,91,220,88);c.fillStyle='#142629';
    c.font='bold 81px monospace';c.fillText(kph,0,142);
    c.strokeStyle='#fe4821';c.lineWidth=11;c.beginPath();
    const a=angle(Math.min(160,kph));c.moveTo(-22*cos(a),-22*sin(a));c.lineTo(190*cos(a),190*sin(a));c.stroke();
    c.fillStyle='#dadbd5';c.beginPath();c.arc(0,0,19,0,tau);c.fill();
    c.restore();
  }
  const cluster=canvasMap(512,512,(c,w,h)=>dial(c,w,h,0));
  const gauge=group(fork,0,1.054,-.502);
  gauge.rotation.x=-.514;
  disc(gauge,black,.084,.074,0,0,-.031,'z',48);
  disc(gauge,chrome,.084,.015,0,0,.009,'z',48);
  ring(gauge,trim,.076,.003,0,0,.017,'z',48);
  ring(gauge,chrome,.081,.003,0,0,.015,'z',48);
  mesh(gauge,new T.MeshBasicMaterial({map:cluster}),new T.CircleGeometry(.074,48),0,0,.018);
  flatten(gauge);
  let reading=-1;
  return kph=>{
    if(reading!==kph){
      dial(cluster.image.getContext('2d'),512,512,kph);
      cluster.needsUpdate=true;reading=kph;
    }
  };
}

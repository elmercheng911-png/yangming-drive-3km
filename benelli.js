// Imperiale 400. Original geometry in metres, right +X, front -Z.
import * as T from 'three';
import {motorcycle} from './motorcycle.js';

const {PI,sin,cos,sqrt}=Math, tau=2*PI, sides=[-1,1];

export function makeImperiale(body,M,H,rearMaterial){
  return motorcycle(body,M,H,rearMaterial,{
    build,instruments,wire:true,twinDials:true,accent:0xcf994f,helmetColor:0x1e302d
  });
}

function build(bike,fork,M,K){
  const {mat,mesh,box,ell,line,cable,disc,ring,lettering,fender,ink}=K;
  const {chrome,black,trim,head,led,brake}=M;
  const enamel=mat(0x101615,.28,.18),amber=mat(0xf27812,.18,.18);
  const silver=mat(0xdbdad2,.52,.205);
  silver.envMapIntensity=1.28;
  tank(bike,M,K,silver,enamel);
  seats(bike,M,K,enamel);
  single(bike,M,K,enamel);
  fender(fork,-.72,.334,.376,.075,-1.02,1.47,chrome);
  fender(bike,.72,.327,.384,.094,-1.48,1.53,chrome);
  for(const s of sides){
    for(const [y,z] of [[.58,-.975],[.473,-.404]]){
      line(fork,chrome,.005,[s*.105,.366,-.702],[s*.073,y,z]);
      disc(fork,trim,.008,.008,s*.076,y,z,'x',6);
    }
    line(bike,black,.009,[s*.116,.335,.72],[s*.088,.493,1.036]);
    const a=y=>[s*.102,y,-.72+(y-.334)*.438];
    line(fork,chrome,.030,a(.328),a(.576));
    // Rubber gaiters, painted fork caps, brackets and turn signals.
    line(fork,black,.029,a(.608),a(.796));
    for(let j=0;j<11;j++){
      const y=.614+.016*j;
      line(fork,trim,.035,a(y),a(y+.008));
    }
    line(fork,enamel,.034,a(.795),a(.965));
    line(fork,chrome,.035,a(.95),a(.966));
    line(fork,enamel,.02,a(.893),[s*.116,.9,-.645]);
    disc(fork,chrome,.014,.015,s*.128,.9,-.636,'x',6);
    for(const [p,y,z,d] of [[fork,.808,-.57,-1],[bike,.675,.966,1]]){
      line(p,black,.012,[0,y,z],[s*.185,y,z]);
      ell(p,chrome,.039,.039,.047,s*.196,y,z);
      disc(p,trim,.039,.019,s*.196,y,z+d*.022,'z');
      disc(p,amber,.035,.019,s*.196,y,z+d*.04,'z');
      ring(p,chrome,.036,.003,s*.196,y,z+d*.041,'z');
      ell(p,amber,.033,.033,.012,s*.196,y,z+d*.047);
    }
  }
  // Deep black bowl and chromed bezel with a fluted warm reflector.
  ell(fork,enamel,.119,.119,.134,0,.9,-.612);
  disc(fork,chrome,.119,.047,0,.9,-.689,'z',48);
  ring(fork,chrome,.11,.01,0,.9,-.715,'z',48);
  ring(fork,ink,.101,.003,0,.9,-.718,'z',48);
  head.color.setHex(0xffefd0);
  ell(fork,head,.099,.099,.024,0,.9,-.718);
  for(let i=-6;i<=6;i++){
    const x=i*.014,y=sqrt(.098**2-x*x);
    cable(fork,silver,.00086,Array.from({length:13},(_,j)=>{
      const h=y*(j/6-1);
      return [x,.9+h,-.7185-.024*sqrt(1-(h*h+x*x)/.099**2)];
    }));
  }
  ell(fork,head,.025,.025,.011,0,.9,-.739);
  // Rear light, plate bracket and reflector on the trailing edge of the guard.
  line(bike,enamel,.031,[0,.652,.88],[0,.698,.99]);
  ell(bike,chrome,.08,.068,.071,0,.707,.962);
  disc(bike,enamel,.072,.023,0,.707,1,'z');
  disc(bike,brake,.063,.032,0,.707,1.021,'z');
  ring(bike,chrome,.066,.004,0,.707,1.028,'z');
  ring(bike,led,.053,.008,0,.707,1.038,'z');
  ell(bike,brake,.051,.051,.014,0,.707,1.036);
  box(bike,enamel,.205,.132,.026,0,.572,1.055).rotation.x=-.3;
  mesh(bike,lettering('IM-400','#ffebbc','#111a18','bold 106px Georgia'),
    new T.PlaneGeometry(.192,.111),0,.577,1.07).rotation.x=-.3;
  for(const s of sides)disc(bike,chrome,.006,.009,s*.077,.615,1.063,'z',6);
  box(bike,led,.079,.017,.012,0,.488,1.095);
}

function tank(bike,{black,trim,rubber,chrome},{mat,ell,canvasMap,mesh,disc,ring,cable,surface,gold},silver,enamel){
  // Loft a broad nose into a narrow waist. Stripes and pads follow the
  // same continuous surface so they stay seated on the compound curves.
  const curve=new T.CatmullRomCurve3([
    [-.465,.001,.848],[-.448,.09,.851],[-.402,.155,.857],[-.332,.191,.86],
    [-.249,.196,.858],[-.142,.174,.841],[-.039,.139,.812],[.06,.105,.79],
    [.117,.059,.772],[.128,.001,.771]
  ].map(p=>new T.Vector3(...p)));
  function point(t,a,dr=0){
    const {x:z,y:w,z:y}=curve.getPoint(t),h=.74*w;
    return [(w+dr)*cos(a),y+(h+dr)*sin(a),z];
  }
  surface(bike,silver,56,42,(u,t)=>point(t,u*tau));
  surface(bike,enamel,8,36,(u,t)=>point(.04+t*.92,PI/2+(u-.5)*.23,.0015));
  const crest=mat(0xffffff,.2,.31);
  crest.map=canvasMap(384,384,c=>{
    c.translate(192,192);
    for(const [r,color] of [[192,'#172e27'],[178,'#cfb779'],[170,'#faf3dc'],[158,'#243f38']]){
      c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,tau);c.fill();
    }
    c.fillStyle='#fdf3d8';c.textAlign='center';c.font='bold 92px Georgia';c.fillText('Benelli',0,25,312);
    c.fillStyle='#e8bf72';c.font='42px Arial';c.fillText('★ ★ ★',0,-55);
    c.font='bold 32px Georgia';c.fillText('1911',0,93);
  });
  for(const s of sides){
    cable(bike,gold,.0022,Array.from({length:37},(_,i)=>point(.04+i*.92/36,PI/2+s*.14,.002)));
    // Gold-lined dark side inset, ribbed rubber knee grip and raised roundel.
    const panel=(u,v,dr)=>{
      const a=.12+(v-.5)*1.22*Math.pow(Math.max(0,sin(PI*u)),.48);
      return point(.16+.58*u,s===1?a:PI-a,dr);
    };
    surface(bike,enamel,32,16,(u,v)=>panel(u,v,.002));
    for(const v of [0,1])cable(bike,gold,.0023,Array.from({length:33},(_,i)=>panel(i/32,v,.0035)));
    const pad=(u,v,dr)=>{
      const a=(v-.5)*.94*Math.pow(Math.max(0,sin(PI*u)),.38);
      return point(.48+.32*u,s===1?a:PI-a,dr);
    };
    surface(bike,black,20,12,(u,v)=>pad(u,v,.009));
    for(let j=1;j<8;j++){
      cable(bike,rubber,.005,Array.from({length:20},(_,i)=>pad(.055+i*.046,j/8,.011)));
    }
    disc(bike,chrome,.068,.021,s*.192,.88,-.309);
    ring(bike,gold,.061,.004,s*.203,.88,-.309);
    mesh(bike,crest,new T.CircleGeometry(.059,48),s*.205,.88,-.309).rotation.y=s*PI/2;
  }
  disc(bike,black,.049,.016,0,1.003,-.286,'y');
  disc(bike,chrome,.046,.017,0,1.011,-.286,'y');
  ell(bike,chrome,.045,.012,.045,0,1.019,-.286);
  ring(bike,trim,.023,.0014,0,1.029,-.286,'y');
  disc(bike,chrome,.021,.005,0,1.03,-.286,'y');
  cable(bike,black,.003,[[-.01,1.033,-.286],[.01,1.033,-.286]]);
}

function seats(bike,{chrome,black,trim},{mat,mesh,box,form,line,disc,ring,cable,ell,lettering,gold},enamel){
  const hide=mat(0x98502a,.025,.6),welt=mat(0xd79659,.05,.47);
  // Low, level tandem cushions with a separate sprung front saddle.
  for(const [start,end,width,y] of [[.072,.502,.169,.754],[.511,.885,.143,.766]]){
    const section=[[0,0,0],[.034,.57,.64],[.105,.84,.94],[.27,.98,1],
      [.65,1,1],[.86,.97,.99],[.95,.86,.93],[.992,.61,.73],[1,0,0]];
    form(bike,hide,section.map(([t,w,h])=>[start+(end-start)*t,width*w,.049*h,y]),.59);
    for(const s of sides)cable(bike,welt,.0035,section.map(([t,w])=>
      [s*width*w,y+.014*w,start+(end-start)*t]),true);
    for(let i=0;i<6;i++){
      const z=start+(end-start)*(.22+i*.121);
      cable(bike,hide,.0033,Array.from({length:15},(_,j)=>{
        const u=j/7-1;
        return [width*u*.94,y+.049-.014*u**6,z];
      }));
    }
  }
  box(bike,black,.279,.032,.325,0,.719,.663);
  const script=lettering('Imperiale 400','#f1d5a2','transparent','italic bold 78px Georgia');
  script.alphaTest=.33;
  for(const s of sides){
    cable(bike,chrome,.012,[[s*.116,.71,.479],[s*.169,.769,.578],[s*.162,.816,.834],
      [s*.133,.835,.898],[0,.835,.926]],true);
    for(let i=0;i<4;i++)ring(bike,chrome,.027,.004,s*.12,.664+i*.014,.381,'y',18);
    // Side covers, pinstriping, fasteners and pillion foot rests.
    form(bike,enamel,[[.455,0,0,.296,s*.114],[.486,.04,.056,.291,s*.114],
      [.573,.055,.162,.289,s*.114],[.641,.055,.178,.286,s*.114],
      [.679,.043,.15,.276,s*.114],[.685,0,0,.265,s*.114]],.55,true);
    mesh(bike,script,new T.PlaneGeometry(.212,.053),s*.172,.604,.287).rotation.y=s*PI/2;
    line(bike,gold,.002,[s*.169,.568,.199],[s*.169,.568,.367]);
    disc(bike,chrome,.012,.013,s*.164,.529,.298,'x',8);
    line(bike,black,.012,[s*.115,.464,.336],[s*.149,.364,.46]);
    line(bike,trim,.013,[s*.147,.361,.455],[s*.227,.361,.455]);
    ell(bike,black,.045,.019,.022,s*.203,.365,.455);
  }
}

function single(bike,{black,chrome,trim,rotor},{group,disc,ring,box,flatten,line,cable,form,ink},enamel){
  const motor=group(bike,0,.352,-.131);
  motor.rotation.x=-.06;
  disc(motor,black,.153,.274,0,0,.059);
  disc(motor,trim,.124,.306,0,0,-.044);
  box(motor,enamel,.188,.273,.19,0,.204,-.08);
  for(let i=0;i<13;i++){
    const y=.11+i*.018,w=i>7?.139:.119,d=i>7?.117:.107;
    form(motor,black,[[y,w,d,-.08],[y+.011,w,d,-.08]],.54,true,16);
    form(motor,chrome,[[y+.011,w,d,-.08],[y+.014,w,d,-.08]],.54,true,16);
  }
  form(motor,rotor,[[.339,.129,.105,-.08],[.369,.126,.101,-.08],[.387,.108,.088,-.08],[.39,0,0,-.08]],.55,true);
  for(const s of sides){
    disc(motor,enamel,.116,.035,s*.153,0,-.044);
    ring(motor,chrome,.11,.003,s*.17,0,-.044);
    disc(motor,trim,.065,.009,s*.171,0,-.044);
    ring(motor,rotor,.061,.004,s*.178,0,-.044);
    for(let j=0;j<8;j++)disc(motor,chrome,.006,.008,s*.173,.098*cos(j*PI/4),-.044+.098*sin(j*PI/4),'x',6);
    line(motor,trim,.009,[s*.105,.103,-.165],[s*.105,.349,-.165]);
    cable(motor,black,.008,[[s*.07,.367,-.09],[s*.122,.385,-.022],
      [s*.084,.355,.135],[s*.071,.246,.175]],true);
    disc(motor,trim,.041,.037,s*.112,.22,.091);
    ring(motor,rotor,.033,.003,s*.131,.22,.091);
    disc(motor,chrome,.011,.009,s*.132,.22,.091,'x',6);
    line(motor,chrome,.006,[s*.119,.204,.093],[s*.119,.107,.16]);
    cable(motor,trim,.011,[[s*.078,.087,.077],[s*.078,.136,.245],
      [s*.078,.339,.274],[s*.053,.36,.171]],true);
  }
  // Intake boot runs from the back of the fin stack into the air box.
  disc(motor,rotor,.051,.197,0,.221,.093);
  line(motor,black,.042,[0,.22,-.03],[0,.22,.298]);
  for(const z of [.048,.146,.227])ring(motor,chrome,.043,.004,0,.22,z,'z');
  box(motor,black,.19,.148,.193,0,.222,.321);
  flatten(motor);
  // Right-side header and long, low peashooter with a stepped outlet.
  cable(bike,chrome,.026,[[.048,.627,-.3],[.073,.583,-.407],[.118,.359,-.416],
    [.146,.211,-.339],[.172,.185,-.15],[.186,.193,.19],[.195,.205,.309]],true);
  const y=z=>.205+(z-.309)*.102;
  form(bike,chrome,[[.26,.025],[.34,.03],[.437,.049],[.51,.056],[.865,.056],
    [.953,.047],[1.011,.033],[1.064,.032]].map(([z,r])=>[z,r,r,y(z),.195]),1,false,36);
  for(const z of [.493,.868])ring(bike,chrome,.056,.004,.195,y(z),z,'z').rotation.x=-.102;
  ring(bike,chrome,.031,.003,.195,y(1.064),1.064,'z').rotation.x=-.102;
  disc(bike,ink,.03,.006,.195,y(1.064),1.064,'z').rotation.x=PI/2-.102;
  line(bike,trim,.015,[.19,.244,.562],[.132,.372,.472]);
}

// Separate, live speed and crank-speed needles over static printed faces.
function instruments(fork,{chrome,black,trim},{group,mesh,disc,ring,line,box,canvasMap,gold}){
  const red=new T.MeshBasicMaterial({color:0xe44521});
  function gauge(s){
    const rpm=s>0, limit=rpm?8:160;
    const angle=t=>2.32+4.78*t;
    const face=canvasMap(512,512,c=>{
      c.translate(256,256);
      c.fillStyle='#0f1918';c.fillRect(-256,-256,512,512);
      c.strokeStyle='#b58d58';c.lineWidth=4;c.beginPath();c.arc(0,0,243,0,tau);c.stroke();
      c.textAlign='center';c.textBaseline='middle';
      for(let i=0;i<=40;i++){
        const a=angle(i/40),x=cos(a),y=sin(a),r=i%5?208:186;
        c.strokeStyle=rpm&&i>=27?'#fa633c':'#fef2ce';c.lineWidth=i%5?3:9;
        c.beginPath();c.moveTo(x*r,y*r);c.lineTo(232*x,232*y);c.stroke();
        if(i%5===0){
          c.fillStyle=c.strokeStyle;c.font='bold 36px Arial';c.fillText(limit*i/40,151*x,151*y);
        }
      }
      c.fillStyle='#ffefcb';c.font='bold 39px Georgia';c.fillText('Benelli',0,-64);
      c.font='bold 28px Arial';c.fillText(rpm?'×1000 rpm':'km/h',0,86);
      c.fillStyle='#cfa564';c.font='italic 29px Georgia';c.fillText('Imperiale',0,154);
    });
    line(fork,trim,.019,[s*.102,.967,-.446],[s*.085,1.066,-.541]);
    const dial=group(fork,s*.085,1.085,-.514);
    dial.rotation.x=-.517;
    disc(dial,black,.075,.093,0,0,-.039,'z',40);
    disc(dial,chrome,.076,.024,0,0,.007,'z',48);
    ring(dial,chrome,.073,.005,0,0,.018,'z',48);
    ring(dial,trim,.067,.003,0,0,.019,'z',48);
    mesh(dial,new T.MeshBasicMaterial({map:face}),new T.CircleGeometry(.065,48),0,0,.02);
    const needle=group(dial,0,0,.0225);
    box(needle,red,.064,.003,.001,.019,0,0);
    disc(dial,gold,.008,.005,0,0,.024,'z');
    disc(dial,black,.005,.005,0,0,.025,'z');
    return value=>needle.rotation.z=-angle(Math.min(value/limit,1));
  }
  const speed=gauge(-1),rev=gauge(1);
  return (kph,rpm=900)=>{speed(kph);rev(rpm/1000)};
}

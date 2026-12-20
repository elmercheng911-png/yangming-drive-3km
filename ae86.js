// Original AE86 liftback. Coordinates in metres, nose towards -Z, right-hand drive.
import * as T from 'three';

const {cos,sin,PI,abs,sqrt,max,min}=Math;
const lerp=(a,b,t)=>a+(b-a)*t;

export function makeAE86(body,M,H,rearMaterial){
  const {group,mat,mesh,box,ell,cable,line,surface,pack,canvasMap}=H;
  const {black,trim,chrome,rubber,head,led,brake,reverse,ruby}=M;
  const white=mat(0xf4f1e7,.25,.246),amber=mat(0xf27a11,.21,.24);
  const tint=mat(0x15232d,.39,.108),iron=mat(0x4a4845,.69,.294);
  tint.envMapIntensity=1.48;
  const shell=group(body),canopy=group(body),cab=group(body);

  // Bevels pick up highlights on the bumpers, instrument housing and mouldings.
  function billet(g,m,w,h,d,r,x,y,z){
    const a=w/2-r,b=h/2-r;
    const p=new T.Shape();
    p.moveTo(-a,-b);p.lineTo(a,-b);p.lineTo(a,b);p.lineTo(-a,b);p.closePath();
    const geo=new T.ExtrudeGeometry(p,{depth:d-2*r,bevelThickness:r,bevelSize:r,bevelSegments:2});
    return mesh(g,m,geo.translate(0,0,-d/2+r),x,y,z);
  }
  function label(g,text,color,bg,x,y,z,w,h,front=false){
    const m=mat(0xffffff,.14,.41);
    m.map=canvasMap(512,96,(ctx,a,b)=>{
      ctx.fillStyle=bg;ctx.fillRect(0,0,a,b);
      ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='italic bold 76px Arial, sans-serif';
      ctx.fillText(text,a/2,b*.55,a*.94);
    });
    mesh(g,m,new T.PlaneGeometry(w,h),x,y,z).rotation.y=front?PI:0;
  }
  // One common eight-spoke rim with a polished deep lip and separate tyre profile.
  const prototype=new T.Group();
  const section=[[-.09,.165],[-.098,.226],[-.095,.268],[-.083,.292],[-.072,.296],
                 [.072,.296],[.083,.292],[.095,.268],[.098,.226],[.09,.165]];
  surface(prototype,rubber,48,section.length-1,(u,f,i,j)=>{
    const [x,r]=section[j];return [x,r*cos(2*PI*u),r*sin(2*PI*u)];
  });
  const disc=(m,r,x,d)=>mesh(prototype,m,new T.CylinderGeometry(r,r,d,40),x,0,0).rotation.z=PI/2;
  const ring=(m,r,x,t)=>mesh(prototype,m,new T.TorusGeometry(r,t,6,44),x,0,0).rotation.y=PI/2;
  disc(black,.18,-.026,.107);disc(iron,.13,.032,.006);
  ring(chrome,.177,.087,.008);ring(iron,.167,.062,.022);
  ring(black,.241,.097,.002);
  for(const x of [-.043,0,.043])ring(black,.295,x,.002);
  for(let i=0;i<8;i++){
    const a=PI*i/4;
    ell(prototype,trim,.019,.079,.024,.073,.095*cos(a),.095*sin(a)).rotation.x=a;
    if(i%2===0)ell(prototype,chrome,.009,.008,.008,.093,.035*cos(a),.035*sin(a));
  }
  disc(trim,.05,.074,.028);disc(chrome,.025,.09,.009);disc(ruby,.019,.097,.007);
  pack(prototype);
  const wheels=[];
  for(const z of [-1.2,1.2])for(const side of [-1,1]){
    const hub=group(body.parent,side*.695,.296,z),rim=prototype.clone();
    rim.scale.x=side;hub.add(rim);wheels.push({hub,rim,z,side,radius:.296});
  }

  // Belt line, crisp horizontal swage and wheel openings share the same stations.
  const belt=z=>.79+.021*z-.074*max(0,-.84-z);
  const width=z=>.806-.051*max(0,abs(z)-1.58)+.009*Math.exp(-(((abs(z)-1.2)/.33)**2));
  const edge=z=>{
    const d=abs(abs(z)-1.2);
    return d>.355?.17:d>.338?.17+(.355-d)*7.41:.296+sqrt(max(0,.338**2-d*d));
  };
  const rows=z=>{
    const w=width(z),y=belt(z),lo=edge(z);
    return [[w-.045,lo],[w-.022,max(lo,.215)],[w-.012,max(lo,.388)],
      [w+.002,max(lo,.415)],[w+.002,max(lo,.45)],[w-.007,max(lo,.464)],
      [w-.006,max(lo,.48)],[w,max(lo,.493)],[w,max(lo,.515)],[w-.009,max(lo,.528)],
      [w-.002,y-.055],[w-.009,y-.021],[w-.039,y]];
  };
  const outline=(s,z,j)=>{
    const [x,y]=rows(z)[j];return [x*s,y,z];
  };
  const deck=(u,z)=>[u*(width(z)-.039),belt(z)+.027*(1-u*u),z];
  for(const s of [-1,1]){
    for(const [lo,hi,m] of [[0,5,black],[5,6,white],[6,9,trim],[9,12,white]])
      surface(shell,m,240,hi-lo,(t,f,i,j)=>outline(s,4*t-2,lo+j));
    for(const ax of [-1.2,1.2]){
      const arch=Array.from({length:49},(_,i)=>{
        const z=ax-.338*cos(PI*i/48);
        return [s*(width(z)-.005),.296+.338*sin(PI*i/48),z];
      });
      surface(shell,black,48,1,(u,f,i)=>{
        const [x,y,z]=arch[i];return [x-s*.271*f,y,z];
      });
      cable(shell,black,.009,arch);
      surface(shell,black,48,1,(u,f,i)=>[s*.524,.181+f*(arch[i][1]-.181),arch[i][2]]);
    }
    for(const z of [-.752,.544]){
      cable(shell,black,.003,rows(z).slice(1).map(([x,y])=>[s*(x+.002),y,z]));
    }
    line(shell,trim,.011,[s*.79,.19,-.84],[s*.79,.19,.84]);
    billet(shell,black,.024,.041,.146,.008,s*.8,.722,.421);
    box(shell,trim,.012,.011,.115,s*.816,.726,.421);
    ell(shell,chrome,.006,.01,.01,s*.803,.67,.471);
    box(shell,amber,.011,.036,.105,s*.797,.601,-1.692);
    // Outer wing and hood shut lines.
    cable(shell,black,.003,Array.from({length:20},(_,i)=>deck(s*.802,-1.616+.78*i/19)));
  }
  for(const [a,b,inside] of [[-2,-.84,false],[-.84,1.81,true],[1.81,2,false]])
    for(const s of [-1,1])surface(shell,white,12,14,(u,t)=>deck(s*lerp(inside?.934:0,1,u),lerp(a,b,t)));
  for(const s of [-1,1])for(const [lo,hi,m] of [[0,6,black],[6,12,white]])surface(shell,m,20,hi-lo,(u,t,i,j)=>{
    const [x,y,z]=outline(1,2*s,lo+j),a=u*2-1;
    return [x*a,y+.027*(1-a*a)*(lo+j)/12,z];
  });
  box(shell,black,1.12,.183,3.87,0,.283,0);
  // Wraparound polyurethane bumpers, front chin lip and slatted grille.
  for(const s of [-1,1]){
    billet(shell,black,1.624,.201,.423,.047,0,.405,1.883*s);
    billet(shell,trim,1.637,.054,.424,.016,0,.469,1.893*s);
    billet(shell,black,1.534,.121,.339,.026,0,.257,1.862*s);
  }
  billet(shell,black,1.594,.063,.29,.017,0,.184,-1.938);
  billet(shell,trim,1.437,.135,.04,.014,0,.585,-2.015);
  box(shell,black,.885,.124,.028,0,.58,-2.033);
  for(let j=0;j<4;j++){
    box(shell,trim,.867,.006,.009,0,.544+j*.026,-2.049);
    box(shell,trim,.731,.008,.024,0,.227+j*.021,-2.034);
  }
  label(shell,'TRUENO','#eeede5','#18181b',0,.586,-2.056,.268,.052,true);
  for(const s of [-1,1]){
    const x=s*.576;
    billet(shell,amber,.242,.081,.039,.01,x,.591,-2.04);
    box(shell,chrome,.062,.063,.009,s*.498,.591,-2.063);
    billet(shell,black,.222,.092,.041,.012,s*.57,.386,-2.095);
    box(shell,amber,.191,.061,.017,s*.57,.386,-2.122);
    // Raised sealed-beam units with black bezels and body-coloured hinged lids.
    for(const side of [-1,1])surface(shell,trim,1,1,(u,t)=>
      [x+side*.142,.654+t*lerp(.193,.052,u),lerp(-1.948,-1.616,u)]);
    billet(shell,black,.288,.167,.058,.013,x,.747,-1.936);
    billet(shell,chrome,.245,.142,.03,.009,x,.752,-1.961);
    billet(shell,head,.222,.119,.026,.01,x,.752,-1.974);
    for(let j=-5;j<=5;j++)box(shell,chrome,.002,.107,.002,x+j*.018,.752,-1.988);
    billet(shell,white,.303,.029,.378,.008,x,.783,-1.79).rotation.x=.374;
    box(shell,black,.284,.022,.27,x,.708,-1.775).rotation.x=.3;
  }

  // The A-pillars transition to a shallow roof crown and long, sloping hatch.
  const roof=[[-.85,.766,.728],[-.798,.817,.718],[-.21,1.259,.626],
              [-.135,1.289,.615],[.02,1.306,.61],[.677,1.305,.614],
              [.807,1.288,.625],[.932,1.242,.642],[1.756,.868,.714],[1.846,.819,.731]];
  const top=(j,a)=>[a*roof[j][2],roof[j][1]+.037*(1-a*a),roof[j][0]];
  const strip=(g,m,i,j,w=1)=>surface(g,m,22,j-i,(u,t,n,k)=>top(i+k,w*(2*u-1)));
  strip(shell,white,0,1);strip(canopy,tint,1,3);strip(canopy,white,3,6);
  strip(canopy,black,6,7);strip(canopy,tint,7,8);strip(canopy,black,8,9);
  for(const s of [-1,1]){
    const side=(j,t)=>{
      const [x,y,z]=top(j,s);
      return [lerp((width(z)-.059)*s,x,t),lerp(belt(z)-.014,y,t),z];
    };
    for(const [i,j,m] of [[0,1,white],[1,6,tint],[8,9,white]])
      surface(canopy,m,j-i,3,(u,t,n)=>side(i+n,t));
    // Continue the quarter glass under the sloping hatch, leaving a narrow
    // painted C-pillar. Adjacent panels share vertices along the weather seal.
    const blend=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
    const quarter=(z,f)=>blend(side(7,f),side(8,f),z);
    const glassEdge=[side(6,1),side(7,.887),quarter(.69,.42)];
    const foot=[side(6,0),side(7,0),quarter(.69,0)];
    const ridge=[side(6,1),side(7,1),quarter(.69,1)];
    for(const [a,b,m] of [[foot,glassEdge,tint],[glassEdge,ridge,white]])
      surface(canopy,m,2,1,(u,t,i)=>blend(a[i],b[i],t));
    surface(canopy,white,1,1,(u,t)=>quarter(lerp(.69,1,u),t));
    const seal=[...glassEdge,...foot.slice().reverse()];
    for(let i=1;i<seal.length;i++)line(canopy,black,.019,seal[i-1],seal[i]);
    const span=(i,j,fn)=>Array.from({length:j-i+1},(_,n)=>fn(i+n));
    cable(canopy,black,.023,span(1,6,i=>side(i,1)));
    cable(canopy,white,.021,span(0,6,i=>top(i,s*.965)));
    cable(canopy,trim,.013,span(0,7,i=>side(i,0)));
    cable(canopy,white,.038,span(6,9,i=>top(i,s)));
    cable(canopy,black,.013,span(6,9,i=>top(i,s*.95)));
    line(canopy,black,.045,[s*.748,.786,.544],[s*.608,1.298,.571]);
    line(canopy,trim,.021,[s*.75,.779,-.571],[s*.688,.947,-.622]);
    line(shell,trim,.024,[s*.731,.796,-.67],[s*.887,.863,-.618]);
    billet(shell,black,.196,.112,.092,.023,s*.893,.887,-.626).rotation.y=-s*.16;
    billet(canopy,M.mirror,.161,.084,.012,.005,s*.893,.887,-.578).rotation.y=-s*.16;
  }
  for(let i=1;i<=9;i++){
    const t=i/10;
    cable(canopy,iron,.0019,Array.from({length:19},(_,j)=>{
      const a=(j-9)/9*.952,p=top(7,a),q=top(8,a);
      return p.map((x,k)=>lerp(x,q[k],t)+(k===1?.002:0));
    }));
  }
  line(canopy,trim,.014,[.08,.892,1.827],[-.218,1.016,1.558]);
  line(canopy,black,.011,[-.191,1.018,1.544],[-.202,1.034,1.53]);
  line(canopy,black,.012,[-.394,.951,1.676],[.041,1.127,1.333]);

  // Short ducktail, layered brake lenses, badge panel and single exhaust tip.
  for(const s of [-1,1])box(shell,white,.125,.074,.162,s*.562,.867,1.955);
  billet(shell,white,1.512,.067,.186,.021,0,.912,1.987).rotation.x=-.14;
  billet(shell,black,1.46,.017,.024,.005,0,.931,2.075);
  billet(shell,black,1.555,.205,.07,.021,0,.659,2.021);
  billet(shell,trim,.55,.137,.028,.009,0,.661,2.05);
  for(const s of [-1,1]){
    box(shell,ruby,.501,.158,.05,s*.516,.665,2.054);
    box(shell,led,.493,.049,.025,s*.516,.715,2.071);
    box(shell,amber,.153,.083,.021,s*.688,.636,2.074);
    box(shell,brake,.237,.083,.021,s*.485,.636,2.074);
    box(shell,reverse,.088,.083,.021,s*.315,.636,2.074);
    for(let i=0;i<3;i++)
      box(shell,ruby,.481,.002,.004,s*.516,.607+i*.027,2.085);
    box(shell,trim,.009,.157,.119,s*.779,.664,1.957);
    box(shell,ruby,.022,.133,.101,s*.783,.662,1.964);
    box(shell,amber,.021,.065,.076,s*.79,.629,1.952);
    ell(shell,chrome,.007,.007,.006,s*.238,.641,2.069);
  }
  label(shell,'TOYOTA','#f1f2f4','#16181b',-.123,.662,2.067,.177,.041);
  label(shell,'TRUENO','#f1f2f4','#16181b',.115,.662,2.067,.212,.041);
  label(shell,'GT APEX','#242627','#e7e5da',.535,.796,2.004,.185,.039);
  M.plate.map=canvasMap(512,240,(c,w,h)=>{
    c.fillStyle='#f5f3de';c.fillRect(0,0,w,h);c.strokeStyle='#889084';
    c.lineWidth=8;c.strokeRect(4,4,w-8,h-8);
    c.textAlign='center';c.fillStyle='#103e32';c.font='bold 51px sans-serif';
    c.fillText('陽明山   86',256,68);
    c.font='bold 160px Arial, sans-serif';c.fillText('19-86',256,211,440);
    for(const x of [50,462]){c.beginPath();c.arc(x,39,10,0,2*PI);c.fill()}
  });
  M.plate.emissiveMap=M.plate.map;
  billet(shell,black,.414,.212,.049,.014,0,.39,2.088);
  mesh(shell,M.plate,new T.PlaneGeometry(.371,.174),0,.388,2.116);
  line(shell,iron,.083,[-.511,.179,1.492],[-.511,.179,1.941]);
  line(shell,chrome,.047,[-.511,.181,1.938],[-.511,.173,2.163]);
  line(shell,black,.041,[-.511,.173,2.163],[-.511,.173,2.166]);
  mesh(shell,chrome,new T.TorusGeometry(.044,.004,7,32),-.511,.173,2.165);
  pack(shell);pack(canopy);

  // Narrow right-hand cockpit with individually recessed analogue instruments.
  const maroon=mat(0x572d2e,.04,.73),satin=mat(0x777170,.52,.31),dx=.336;
  billet(cab,trim,1.507,.165,.42,.036,0,.759,-.659);
  billet(cab,maroon,1.494,.16,.226,.024,0,.683,-.535);
  box(cab,black,1.455,.013,.023,0,.753,-.417);
  for(const s of [-1,1]){
    line(cab,trim,.053,[s*.729,.797,-.835],[s*.635,1.312,-.123]);
    line(cab,black,.017,[s*.682,.824,-.821],[s*.588,1.303,-.144]);
    for(let i=0;i<4;i++)
      box(cab,black,.397,.007,.009,s*.325,.841,-.805+i*.018);
    billet(cab,maroon,.13,.214,1,.021,s*.757,.683,-.281);
    billet(cab,trim,.12,.055,1,.016,s*.753,.801,-.281);
    box(cab,satin,.006,.008,.981,s*.689,.749,-.288);
  }
  billet(cab,black,.231,.242,.165,.017,-.03,.703,-.431);
  for(const [x,y,w] of [[.612,.787,.11],[-.084,.786,.093],[.024,.786,.093]]){
    billet(cab,trim,w+.009,.065,.136,.008,x,y,-.407);
    box(cab,black,w,.054,.013,x,y,-.335);
    for(let i=-2;i<=2;i++)box(cab,trim,w,.005,.012,x,y+.01*i,-.326);
    box(cab,satin,.028,.008,.009,x,.787,-.32);
  }
  billet(cab,trim,.203,.069,.077,.007,-.029,.707,-.377);
  box(cab,black,.13,.024,.011,-.029,.719,-.335);
  for(let i=-3;i<=3;i++)box(cab,black,.016,.012,.012,-.029+i*.018,.687,-.331);
  for(const s of [-1,1])line(cab,iron,.014,[-.029+s*.083,.702,-.338],[-.029+s*.083,.702,-.309]);
  billet(cab,trim,.468,.169,.271,.024,dx,.847,-.599);
  billet(cab,black,.432,.136,.045,.009,dx,.848,-.467);
  for(const s of [-1,1]){
    line(cab,black,.011,[dx,.789,-.381],[dx+s*.195,.807,-.388]);
    line(cab,trim,.016,[dx+s*.15,.801,-.388],[dx+s*.205,.807,-.388]);
  }
  function dials(c,w,h,kmh=0,rpm=920){
    c.fillStyle='#100f11';c.fillRect(0,0,w,h);
    c.textAlign='center';c.textBaseline='middle';
    function dial(x,y,r,max,steps,value,text){
      c.save();c.translate(x,y);c.scale(r/140,r/140);
      c.strokeStyle='#545150';c.lineWidth=4;
      c.beginPath();c.arc(0,0,137,0,2*PI);c.stroke();
      const angle=t=>2.235+4.955*t;
      for(let i=0;i<=steps*5;i++){
        let t=i/(steps*5),a=angle(t),big=i%5===0,l=big?104:117;
        c.lineWidth=big?5:2;c.strokeStyle=max===9&&t>=.83?'#fa582d':'#fcc98d';
        c.beginPath();c.moveTo(cos(a)*l,sin(a)*l);c.lineTo(cos(a)*127,sin(a)*127);c.stroke();
        if(big){
          c.font='bold 21px Arial';c.fillStyle=c.strokeStyle;
          c.fillText(Math.round(max*t),cos(a)*85,sin(a)*85);
        }
      }
      c.fillStyle='#ffc59a';c.font='bold 18px Arial';c.fillText(text,0,50);
      if(max===180){
        c.fillStyle='#392e24';c.fillRect(-40,69,80,28);
        c.fillStyle='#ffddae';c.font='bold 25px monospace';
        c.fillText(String(Math.abs(kmh)).padStart(3,'0'),0,84);
      }
      const a=angle(min(1,value/max));
      c.strokeStyle='#ff401b';c.lineWidth=7;
      c.beginPath();c.moveTo(-21*cos(a),-21*sin(a));c.lineTo(116*cos(a),116*sin(a));c.stroke();
      c.fillStyle='#695951';c.beginPath();c.arc(0,0,13,0,2*PI);c.fill();
      c.restore();
    }
    dial(343,156,145,180,9,abs(kmh),'km/h');
    dial(681,156,145,9,9,rpm/1000,'×1000 r/min');
    dial(97,141,88,1,2,.68,'FUEL');
    dial(927,141,88,1,2,.44,'TEMP');
    c.font='bold 21px monospace';c.fillStyle='#eead6c';
    c.fillText('AE86',97,258);c.fillText(kmh<0?'R':'D',927,258);
  }
  const cluster=canvasMap(1024,316,dials);
  mesh(cab,new T.MeshBasicMaterial({map:cluster}),new T.PlaneGeometry(.407,.1256),dx,.848,-.443);
  const shaft=group(cab,dx,.807,-.297),helm=group(shaft);
  shaft.rotation.x=-.312;
  mesh(helm,black,new T.TorusGeometry(.175,.018,12,64));
  mesh(helm,maroon,new T.TorusGeometry(.169,.002,6,64),0,0,.016);
  for(const a of [0,PI,PI*1.5]){
    const arm=box(helm,trim,.142,.047,.018,.098*cos(a),.098*sin(a),.005);
    arm.rotation.z=a;
    for(const r of [.092,.129])
      line(helm,black,.011,[r*cos(a),r*sin(a),.013],[r*cos(a),r*sin(a),.016]);
  }
  line(helm,black,.065,[0,0,-.074],[0,0,.022]);
  line(helm,trim,.042,[0,0,.021],[0,0,.031]);
  for(let i=0;i<6;i++){
    let a=PI*i/3;
    ell(helm,satin,.005,.005,.004,.052*cos(a),.052*sin(a),.023);
  }
  label(helm,'TOYOTA','#dcdcda','#151718',0,0,.032,.068,.018);
  // Mirror texture is already rendered looking backwards. Reverse its horizontal UV.
  line(cab,black,.01,[0,1.423,-.396],[0,1.305,-.414]);
  billet(cab,black,.236,.079,.031,.009,0,1.284,-.402).rotation.y=.17;
  for(const s of [-1,0,1]){
    const mirror=surface(cab,rearMaterial,20,8,(u,t)=>{
      const a=2*u-1,b=2*t-1;
      if(s===0)return [.003+.102*a,1.284+.029*b*(1-.08*a**8),-.3855-.0175*a];
      return [s*.885+.075*a,.887+.038*b*(1-.181*a**8),-.579+.0121*a*s];
    });
    const uv=mirror.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++){
      const u=1-uv.getX(i),t=uv.getY(i);
      if(s)uv.setXY(i,(s>0?0:.54)+.46*u,.13+.74*t);
      else uv.setX(i,u);
    }
  }
  pack(cab);pack(helm);
  const wipers=[-.034,.622].map(x=>{
    const pivot=group(body,x,.839,-.854);
    pivot.rotation.x=.902;
    const blade=group(pivot);
    line(blade,trim,.007,[0,0,0],[.054,.332,0]);
    line(blade,black,.009,[.055,.077,0],[.055,.631,0]);
    pack(blade);return blade;
  });
  let wipe=0,lastKmh,lastRpm;
  function update({view,speed,steer,dt,env,rpm:engineRpm}){
    canopy.visible=view===0;cab.visible=view===1;
    if(cab.visible){
      helm.rotation.z=-steer*4.71;
      const kmh=Math.round(speed*3.6);
      const rpm=Math.round((engineRpm??900)/50)*50;
      if(lastKmh!==kmh||lastRpm!==rpm){
        dials(cluster.image.getContext('2d'),1024,316,kmh,rpm);
        cluster.needsUpdate=true;lastKmh=kmh;lastRpm=rpm;
      }
    }
    if(env.rain>.06||wipe){
      wipe+=dt*(.61+.61*env.rain);
      if(wipe>1)wipe=env.rain>.06?wipe-1:0;
    }
    for(const a of wipers)a.rotation.z=1.504-.704*(1-cos(wipe*2*PI));
  }
  return {wheels,eye:[dx,1.133,.132],front:[0,1.026,-.958],eyePitch:-.129,frontPitch:-.123,update};
}

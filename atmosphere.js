// Adapted from the original game's sky.js. Use a depth-tested sky box and a
// single pass of rain, without the dynamic environment probe or shadow maps.
import * as T from 'three';
const smooth=T.MathUtils.smoothstep;

const skyFragment=`
varying vec3 vDir;
uniform sampler2D billow;
uniform vec3 solar, moon, horizon, sunTint, zenith;
uniform float cloud, mist, night, twilight, lunar;
uniform vec2 drift;
float hash(vec2 pt){
  vec3 p=fract(pt.xyx*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
void main(){
  vec3 dir=normalize(vDir);
  float alt=max(0.,dir.y);
  float mu=max(0.,dot(dir,solar)),sunD=length(dir-solar);
  float halo=exp(-sunD*3.4);
  vec3 col=mix(horizon,zenith,smoothstep(-.015,.46,alt));
  col+=sunTint*(.38*halo+.08*mu*mu)*(1.-cloud)*(1.-night);
  col+=vec3(1.,.28,.056)*twilight*(.08+.81*mu*mu*mu)*exp(-6.*alt);
  // Two scales of the old game's procedural, seamless cloud noise.
  vec2 coord=dir.xz/(alt+.095)*.076-drift*.000083;
  vec3 n=texture2D(billow,coord).rgb;
  float bill=n.g*.55+n.r*.24+texture2D(billow,coord*3.4-drift*.00008).b*.21;
  // Faint high-altitude wisps remain in fair weather.
  float cover=smoothstep(.54-cloud*.47,.81-cloud*.49,bill);
  cover=mix(cover,1.,cloud*cloud*.87)*smoothstep(.002,.09,alt);
  vec3 rim=sunTint*(.65+1.12*halo)*(1.-night);
  vec3 deck=mix(horizon*(1.25-.91*bill),rim,(1.-cloud)*(.47+.25*mu));
  deck+=rim*pow(mu,9.)*(1.-cloud)*.54;
  col=mix(col,deck,cover);
  float atten=(1.-cover*.88)*(1.-cloud*.83)*smoothstep(-.014,.046,solar.y);
  col+=sunTint*(.85*halo+3.*exp(-21.*sunD)+8.*exp(-58.*sunD)+
    24.*(1.-smoothstep(.008,.012,sunD)))*atten;
  if(night>.001){
    vec2 uv=vec2(atan(dir.x,dir.z),asin(clamp(dir.y,-1.,1.)))*204.;
    float k=hash(floor(uv));
    float star=smoothstep(.992,.99998,k)*(1.-smoothstep(.055,.39,length(fract(uv)-.5)));
    float d=length(moon-dir);
    vec3 nl=(dir-moon)/.013;
    vec3 norm=nl-moon*sqrt(max(.0,1.-dot(nl,nl)));
    float phase=smoothstep(-.055,.067,dot(norm,solar));
    vec3 light=vec3(.73,.84,1.)*((1.-smoothstep(.0118,.013,d))*(.033+phase*2.7)+lunar*.35*exp(-23.*d)+.84*star);
    col+=light*night*(1.-cover)*smoothstep(.005,.09,alt);
  }
  col=mix(col,horizon,mist*mist);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

function makeRain(uniforms){
  const geometry=new T.BufferGeometry();
  // A fixed random volume wraps around the camera in world coordinates.
  // Both endpoints move together in the vertex shader; no CPU particle loop.
  const seeds=new Float32Array(6000*6);
  for(let i=0;i<seeds.length;i+=6){
    for(let j=0;j<3;j++)seeds[i+j]=seeds[i+3+j]=Math.random();
  }
  geometry.setAttribute('position',new T.BufferAttribute(seeds,3));
  const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
    vertexShader:`
    uniform float rain,night,fall;
    uniform vec2 drift,wind;
    varying float alpha;
    void main(){
      vec3 box=vec3(30.,13.,30.);
      vec3 offset=vec3(drift.x*.29,-fall,drift.y*.29);
      vec3 d=(fract(position+(offset-cameraPosition)/box)-.5)*box;
      float r=length(d);
      float end=float(gl_VertexID%2);
      d+=vec3(.008*wind.x,-.22-.17*rain,.008*wind.y)*end;
      alpha=(.12+.23*rain)*smoothstep(1.4,4.,r)*(1.-smoothstep(9.,15.,r))*
        mix(1.,.61,night)*mix(.34,1.,end);
      gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+d,1.);
    }`,
    fragmentShader:`
    varying float alpha;
    void main(){
      gl_FragColor=vec4(.72,.84,1.,alpha);
      #include <colorspace_fragment>
    }`
  });
  const drops=new T.LineSegments(geometry,material);
  drops.frustumCulled=false;
  drops.renderOrder=4;
  return drops;
}

export async function makeAtmosphere(scene){
  const billow=await new T.TextureLoader().loadAsync('./assets/billow.png');
  billow.wrapS=billow.wrapT=T.RepeatWrapping;
  const C=T.Color;
  const params={
    billow,solar:new T.Vector3(),moon:new T.Vector3(),drift:new T.Vector2(),wind:new T.Vector2(),
    horizon:new C(),zenith:new C(),sunTint:new C(),exposureRGB:new C(),
    cloud:0,mist:0,night:0,twilight:0,lunar:0,rain:0,wet:0,fall:0,
    desaturate:0,beamPower:0,lampSpacing:0,carPosition:new T.Vector3(),carAxis:new T.Vector3()
  };
  const u=Object.fromEntries(Object.entries(params).map(([k,value])=>[k,{value}]));
  const sky=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    uniforms:u,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 vDir;
    void main(){
      vDir=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
    }`,fragmentShader:skyFragment
  }));
  sky.frustumCulled=false;
  sky.renderOrder=3;
  const drops=makeRain(u);
  const key=new T.DirectionalLight(),hemi=new T.HemisphereLight();
  scene.add(sky,drops,key,hemi);
  scene.fog=new T.FogExp2(0xc0d1e8,.003);
  const tmp=new C(),up=new T.Vector3(0,1,0);
  function update(dt,e,car,q){
    const {night,cloud,rain,wet,fog,sun,moon,lunar}=e;
    const clouds=smooth(cloud,.08,1);
    // Keep a trace of colour in the sky during nautical twilight in winter.
    const twilight=smooth(sun.y,-.27,-.09)*(1-smooth(sun.y,.025,.37))*(1-.86*clouds);
    const moonlight=Math.max(0,moon.y)*lunar*(1-cloud);
    const dim=1-.32*clouds-.26*rain;
    for(const k of ['night','cloud','rain','wet','lunar'])u[k].value=e[k];
    u.mist.value=fog;
    u.twilight.value=twilight;
    u.solar.value.copy(sun);
    u.moon.value.copy(moon);
    u.wind.value.set(e.windX,e.windZ);
    u.drift.value.x+=dt*e.windX;
    u.drift.value.y+=dt*e.windZ;
    u.fall.value=(u.fall.value+dt*(8+rain*6))%13;
    drops.visible=rain>.015;
    drops.geometry.setDrawRange(0,2*Math.floor([2100,3900,6000][q]*rain));

    const horizon=u.horizon.value.setRGB(.49,.667,.85)
      .lerp(tmp.setRGB(.48,.54,.61),clouds).multiplyScalar(1-.56*rain)
      .lerp(tmp.setRGB(.014,.028,.061),night)
      .lerp(tmp.setRGB(.94,.335,.155),twilight*(.84-.44*night));
    u.zenith.value.setRGB(.061,.273,.647).lerp(tmp.setRGB(.26,.31,.38),clouds)
      .multiplyScalar(1-.6*rain).lerp(tmp.setRGB(.002,.005,.019),night)
      .lerp(tmp.setRGB(.077,.102,.25),twilight*.65);
    car.reflectedSky.copy(horizon).lerp(tmp.setRGB(.118,.164,.242),night*.32);
    scene.fog.color.copy(horizon);
    scene.fog.density=(q===0?.00295:.00205)+.0018*night+.008*rain+.034*fog*fog;

    // Clear noon is the original unlit sRGB bake. Daylight fades to a cool
    // ambient floor, independent of the artificial beam in front of the car.
    const tint=u.exposureRGB.value.setRGB(1,1,1)
      .lerp(tmp.setRGB(.93,.968,1),clouds)
      .lerp(tmp.setRGB(1.17,.719,.47),twilight)
      .multiplyScalar(dim*(1-.15*wet)*(1-.34*twilight))
      .lerp(tmp.setRGB(.043,.068,.133).multiplyScalar(1-.23*rain+.48*moonlight),night);
    u.desaturate.value=.33*rain+.17*clouds+.17*night;
    u.carPosition.value.copy(car.group.position);
    u.carAxis.value.set(0,0,-1).applyQuaternion(car.group.quaternion).applyAxisAngle(up,-(car.beamSteer||0));
    u.lampSpacing.value=car.bike?0:.65;
    u.beamPower.value=e.lights?(.24+1.24*night+.21*rain)*(car.bike?.87:1):0;

    const ray=u.sunTint.value.setRGB(1,.93,.81).lerp(tmp.setRGB(1,.43,.17),twilight);
    key.position.copy(night>.94?moon:sun);
    key.color.copy(ray).lerp(tmp.setRGB(.48,.64,1),night);
    key.intensity=1.95*(1-.95*clouds)*smooth(sun.y,-.017,.19)+.45*night*moonlight;
    hemi.color.copy(tint);
    hemi.groundColor.setHex(0xc4bb9e).multiply(tint);
    hemi.intensity=1.85+.44*clouds+.62*night;
  }
  return {update,uniforms:u};
}

import * as T from 'three';

// All batches share the same climate and vehicle uniforms. Work in linear
// space after Three decodes the sRGB atlas, before output conversion and fog.
const header=`
varying vec3 surfaceWorld;
uniform vec3 exposureRGB, carPosition, carAxis, horizon;
uniform float desaturate, wet, beamPower, lampSpacing;
uniform sampler2D billow, sunDepth;
uniform float shadowTexel,shadowStrength;
uniform mat4 sunVP;
float sunlight(vec3 p){
  if(shadowStrength==0.)return 1.;
  vec3 uv=(sunVP*vec4(p,1.)).xyz*.5+.5;
  float margin=max(abs(uv.x-.5),abs(uv.y-.5));
  if(margin>=.5)return 1.;
  // Fractional coverage inside a sliding two-texel square avoids stair
  // steps at the edge of wheel, spoke and leaf shadows.
  vec2 px=uv.xy/shadowTexel;
  vec2 mid=(floor(px)+.5)*shadowTexel;
  vec2 f=fract(px);
  vec3 wx=vec3(1.-f.x,1.,f.x),wy=vec3(1.-f.y,1.,f.y);
  float shade=0.;
  for(int i=0;i<3;i++) for(int j=0;j<3;j++){
    vec2 tap=mid+(vec2(float(i),float(j))-1.)*shadowTexel;
    shade+=step(texture2D(sunDepth,tap).r,uv.z-.00025)*wx[i]*wy[j]*.25;
  }
  return 1.-shadowStrength*shade*(1.-smoothstep(.34,.5,margin));
}

// A pair of soft low beams in vehicle coordinates. A bike has a single
// central source. Pitch follows the suspension instead of the chase camera.
float headlight(vec3 p){
  vec3 rel=p-carPosition;
  float d=dot(rel,carAxis);
  vec2 axis=normalize(carAxis.xz);
  float x=abs(dot(rel.xz,vec2(axis.y,-axis.x)));
  float h=rel.y-d*carAxis.y;
  float width=1.15+.32*max(0.,d);
  float profile=abs(x-lampSpacing-.036*d)/width;
  float spread=(1.-smoothstep(.22,1.24,profile));
  float cutoff=1.-smoothstep(.68,1.65+.043*max(0.,d),h);
  float ground=smoothstep(-5.5,-.8,h);
  float near=1.+1.7*lampSpacing;
  float falloff=smoothstep(near-.45,near+1.7,d)*(1.-smoothstep(9.,53.,d));
  return spread*cutoff*ground*falloff/(1.+.0015*d*d);
}
`;
const lighting=`
  float luma=dot(outgoingLight,vec3(.2126,.7152,.0722));
  vec3 albedo=mix(outgoingLight,vec3(luma),desaturate);
  float beam=beamPower>0.?beamPower*headlight(surfaceWorld):0.;
  vec3 light=vec3(1.,.86,.63)*beam;
  #ifdef SIGN_FACE
    // Retroreflective sign film has a readable ambient floor. Preserve the
    // shape of masked sign faces and keep bright text from blowing out.
    outgoingLight=albedo*min(vec3(1.12),max(exposureRGB,vec3(.24,.28,.37))+light);
  #else
    outgoingLight=albedo*(exposureRGB*sunlight(surfaceWorld)+light);
  #endif
  #ifdef HILLSIDE
    // A second scale of world-space detail breaks up stretched atlas texels
    // on steep road cuts and prevents detail changes at tile boundaries.
    vec2 uv=surfaceWorld.xz+surfaceWorld.y*vec2(.41,-.63);
    vec3 macro=texture2D(billow,uv*.013).rgb;
    vec3 fine=texture2D(billow,uv*.072).rgb;
    float shade=.42+.48*macro.g+.39*fine.r+.36*fine.b;
    outgoingLight*=vec3(.81,.91,.81)*shade;
  #endif
  #ifdef ASPHALT
    vec3 gravel=texture2D(billow,surfaceWorld.xz*.48).rgb;
    float grain=dot(gravel,vec3(.3,.42,.28))-.41;
    outgoingLight*=.86+grain*.35;
    if(wet>.01){
      // Broken reflections from the same procedural noise as the clouds.
      // Use a grazing angle approximation; no extra scene or reflection pass.
      vec3 toEye=normalize(cameraPosition-surfaceWorld);
      vec3 ripple=texture2D(billow,surfaceWorld.xz*.045).rgb;
      float glaze=smoothstep(.36,.69,dot(ripple,vec3(.63,.27,.1)));
      float rim=1.-smoothstep(.05,.66,abs(toEye.y));
      float shine=wet*rim*(.06+.56*glaze*glaze);
      outgoingLight*=1.-.34*wet;
      outgoingLight+=shine*(horizon+light*.43);
      // The two rear light streaks contract to one on a motorcycle.
      vec2 delta=carPosition.xz-surfaceWorld.xz;
      vec2 axis=normalize(carAxis.xz);
      float back=dot(delta,axis)-(.99+1.65*lampSpacing);
      float lateral=abs(dot(delta,vec2(axis.y,-axis.x)))-lampSpacing;
      float streak=smoothstep(-.22,.52,back)*(1.-smoothstep(.54,3.,back))
        *(1.-smoothstep(.06,.33,abs(lateral+.13*(ripple.g-.5))));
      outgoingLight+=vec3(1.,.018,.004)*beamPower*wet*streak*(.009+.159*glaze*glaze);
    }
  #endif
  #include <opaque_fragment>
`;

export function prepareBaked(root,renderer,touch,uniforms){
  const cache=new Map();
  const anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),touch?2:8);
  root.traverse(node=>{
    if(!node.isMesh)return;
    const sign=node.material?.name==='Taiwan road signs';
    if(!sign&&!node.material?.name?.startsWith('BAKED_'))return;
    const original=node.material,{name,map}=original;
    if(!map||!node.geometry.attributes.uv)throw new Error('模型缺少烘焙貼圖');
    if(!cache.has(original)){
      map.colorSpace=T.SRGBColorSpace;
      map.anisotropy=anisotropy;
      const mat=new T.MeshBasicMaterial({name,map,side:T.DoubleSide,toneMapped:false});
      if(sign){
        mat.defines={SIGN_FACE:1};
        mat.side=original.side;
        mat.alphaTest=original.alphaTest;
      }
      if(name.endsWith('_paint')){
        mat.polygonOffset=true;
        mat.polygonOffsetFactor=-1;
        mat.polygonOffsetUnits=-1;
      }
      if(name.endsWith('_terrain'))mat.defines={HILLSIDE:1};
      if(name.endsWith('_road'))mat.defines={ASPHALT:1};
      mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,uniforms);
        shader.vertexShader='varying vec3 surfaceWorld;\n'+shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nsurfaceWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
        shader.fragmentShader=header+shader.fragmentShader.replace('#include <opaque_fragment>',lighting);
        // Blend the distant terrain into the same haze as the low-detail
        // ridges, in linear space before output conversion.
        if(mat.defines?.HILLSIDE)shader.fragmentShader=shader.fragmentShader
          .replace('#include <fog_fragment>','')
          .replace('#include <opaque_fragment>',`
            float dist=distance(surfaceWorld,cameraPosition);
            float weather=max(0.,fogDensity-.0021);
            float haze=mix(.0018*.0018*dist,.00134,smoothstep(220.,650.,dist));
            outgoingLight=mix(outgoingLight,horizon,1.-exp(-dist*(haze+weather)));
            #include <opaque_fragment>
          `);
      };
      cache.set(original,mat);
    }
    node.material=cache.get(original);
  });
  for(const original of cache.keys())original.dispose();
  return cache.size;
}

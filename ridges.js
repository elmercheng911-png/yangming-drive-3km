import * as T from 'three';

// Decimetres from the project's MOI elevation grid. Render at sky depth, so
// this coarse backdrop never intersects the baked road, bridges or shoulders.
export async function addRidges(scene,uniforms) {
  const r=await fetch(new URL('./assets/ridges.bin',import.meta.url));
  if(!r.ok)throw Error('無法讀取遠山資料');
  const heights=new Int16Array(await r.arrayBuffer()),n=241,span=42*(n-1);
  if(heights.length!==n*n)throw Error('遠山資料長度錯誤');
  const geo=new T.PlaneGeometry(span,span,n-1,n-1);
  geo.rotateX(-Math.PI/2);
  geo.translate(720,0,-240);
  for(let i=0;i<heights.length;i++)geo.attributes.position.setY(i,heights[i]*.1);
  geo.computeVertexNormals();
  const material=new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec3 p,n;
      void main(){
        p=position;n=normal;
        float d=distance(position.xz,cameraPosition.xz);
        // Drop the nearest cells beneath the cut terrain at the road.
        vec3 v=position-vec3(0.,5.+76.*(1.-smoothstep(45.,180.,d)),0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
        gl_Position.z=gl_Position.w*(.999973+min(d,4400.)*.000000006);
      }`,
    fragmentShader:`
      varying vec3 p,n;
      uniform vec3 horizon,exposureRGB,solar;
      uniform sampler2D billow;
      uniform float rain,mist,night;
      void main(){
        float d=distance(p,cameraPosition);
        float t=texture2D(billow,p.xz*.001).r;
        float slope=clamp(dot(normalize(n),solar),0.,1.);
        vec3 forest=mix(vec3(.037,.087,.062),vec3(.136,.172,.071),smoothstep(720.,960.,p.y+t*75.));
        vec3 col=forest*exposureRGB*(.58+.8*slope)*(.81+t*.46);
        float fog=1.-exp(-d*(.00134+.008*rain+.041*mist*mist+.0013*night));
        fog=mix(fog,1.,smoothstep(2100.,3400.,d));
        gl_FragColor=vec4(mix(col,horizon,fog),1.);
        #include <colorspace_fragment>
      }`
  });
  const hills=new T.Mesh(geo,material);
  hills.name='陽明山遠景';
  hills.frustumCulled=false;
  hills.renderOrder=3.5;
  scene.add(hills);
}

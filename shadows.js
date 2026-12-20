import * as T from 'three';

// Only nearby, dynamic geometry casts onto the lightmapped ground. The depth
// pass uses a separate layer, leaving the baked landscape and sky untouched.
export function sunShadows(renderer,scene,u) {
  const camera=new T.OrthographicCamera(-20,20,20,-20,1,100);
  camera.layers.set(1);
  const depth=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false});
  const focus=new T.Vector3(),dir=new T.Vector3();
  let target,vehicle;
  Object.assign(u,{
    sunDepth:{value:null},sunVP:{value:new T.Matrix4()},
    shadowStrength:{value:0},shadowTexel:{value:0}
  });
  return (car,env,q,garage)=>{
    const amount=T.MathUtils.smoothstep(env.sun.y,.075,.34)*(1-env.cloud**2);
    u.shadowStrength.value=q ? .55*amount : 0;
    if(!q||amount<.01){
      u.shadowStrength.value=0;
      return;
    }
    if(vehicle!==car.vehicle){
      car.group.traverse(o=>{
        if(o.isMesh&&!o.material.transparent)o.layers.enable(1);
      });
      vehicle=car.vehicle;
    }
    const radius=garage?7:20;
    if(radius!==camera.right){
      camera.left=camera.bottom=-radius;
      camera.right=camera.top=radius;
      camera.updateProjectionMatrix();
    }
    const size=q===2?2048:1280;
    if(target?.width!==size){
      target?.dispose();
      target=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size)});
      u.sunDepth.value=target.depthTexture;
      u.shadowTexel.value=1/size;
    }
    focus.copy(car.group.position).addScaledVector(u.carAxis.value,garage?0:7);
    dir.copy(env.sun);
    dir.y=Math.max(.33,dir.y);
    camera.position.copy(focus).addScaledVector(dir.normalize(),50);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    u.sunVP.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    renderer.setRenderTarget(target);
    scene.overrideMaterial=depth;
    renderer.render(scene,camera);
    scene.overrideMaterial=null;
    renderer.setRenderTarget(null);
  };
}

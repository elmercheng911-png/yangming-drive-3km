// Follow the same chainage and projection as the stream and suspension.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export function navigation(geo,car){
  const {route:pts,routeStep:step,length}=geo;
  const n=pts.length-1,limit=new Float32Array(n+1).fill(9.4);
  limit[n]=0;
  // Limit lateral acceleration through bends. Sample a few metres either
  // side to avoid braking at every tiny kink in the surveyed centreline.
  for(let i=n-1;i>0;i--){
    const span=Math.min(i,n-i,Math.round(3/step));
    const a=pts[i-span],b=pts[i],c=pts[i+span];
    const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-b[0],ez=c[2]-b[2];
    const u=Math.hypot(dx,dz),v=Math.hypot(ex,ez);
    const curvature=2*Math.abs(dx*ez-dz*ex)/(u*v*(u+v));
    limit[i]=Math.min(limit[i],Math.sqrt(3.6/Math.max(.001,curvature)));
  }
  for(let i=n-1;i>=0;i--)limit[i]=Math.min(limit[i],Math.sqrt(limit[i+1]**2+5*step));
  function drive(e){
    const {s}=geo.nearest(car.x,car.z);
    const remaining=length-s;
    if(remaining<.17)return {gas:0,brake:0,turn:0,hand:true};
    const aim=geo.at(s+3.25+.46*Math.max(0,car.speed));
    // Aim for the centre of the right lane even on unpainted stretches.
    const x=aim.x+1.52*Math.cos(aim.yaw)-car.x,z=aim.z+1.52*Math.sin(aim.yaw)-car.z;
    const turn=remaining<2?0:Math.atan(2*car.wheelbase*Math.sin(Math.atan2(x,-z)-car.yaw)/Math.max(2,Math.hypot(x,z)))/car.steerLimit;
    const i=Math.floor(s/step),fraction=s/step-i;
    const v=Math.sqrt(limit[i]**2*(1-fraction)+limit[i+1]**2*fraction);
    const target=Math.min(v,geo.cruiseSpeed(s,9.4))*(1-.14*e.wet);
    return {gas:clamp(.8*(target-car.speed)),brake:clamp(.45*(car.speed-target)),hand:false,turn:clamp(turn,-1,1)};
  }
  return {drive};
}

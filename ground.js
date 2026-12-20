// The road and DEM are independent indexed meshes, both in world metres.
// Each chunk owns its own bins and source buffers, so unloading it is O(1).
const cell = x => Math.floor(x / 4);
const key = (i,j) => i * 65536 + j;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));

async function surface(mesh, bounds, pause) {
  const {attributes, index} = mesh.geometry;
  const p = attributes.position.array, ix = index.array, bins = new Map();
  const [west,east,south,north] = bounds;
  for (let k = 0; k < ix.length; k += 3) {
    if (k && k % 49152 === 0 && pause) await pause();
    const a = ix[k]*3, b = ix[k+1]*3, c = ix[k+2]*3;
    const x0 = Math.max(west,cell(Math.min(p[a],p[b],p[c])));
    const x1 = Math.min(east,cell(Math.max(p[a],p[b],p[c])));
    if (x1 < x0) continue;
    const z0 = Math.max(south,cell(Math.min(p[a+2],p[b+2],p[c+2])));
    const z1 = Math.min(north,cell(Math.max(p[a+2],p[b+2],p[c+2])));
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const id = key(i,j);
      let bin = bins.get(id);
      if (!bin) bins.set(id,bin=[]);
      bin.push(k);
    }
  }
  return function intersect(id,x,z) {
    const bin = bins.get(id);
    if (!bin) return -Infinity;
    let y = -Infinity;
    for (const k of bin) {
      const a = ix[k]*3, b = ix[k+1]*3, c = ix[k+2]*3;
      const ux = p[b]-p[a], uz = p[b+2]-p[a+2];
      const vx = p[c]-p[a], vz = p[c+2]-p[a+2];
      const dx = x-p[a], dz = z-p[a+2], det = ux*vz-uz*vx;
      if (Math.abs(det) < 1e-10) continue;
      const u = (dx*vz-dz*vx)/det, v = (ux*dz-uz*dx)/det;
      if (u >= -1e-6 && v >= -1e-6 && u+v <= 1.000001)
        y = Math.max(y, p[a+1] + u*(p[b+1]-p[a+1]) + v*(p[c+1]-p[a+1]));
    }
    return y;
  };
}

export function makeGround(manifest) {
  const {route,routeStep,length,chunks} = manifest;
  const active = new Map();
  const xs = route.map(a=>a[0]), zs = route.map(a=>a[2]);
  // Includes the 25 m shoulder, chase camera and the bridge approach.
  const bounds = [Math.min(...xs)-80,Math.max(...xs)+80,Math.min(...zs)-80,Math.max(...zs)+80].map(cell);
  async function prepare(scene,pause) {
    const road = await surface(scene.getObjectByName('road'),bounds,pause);
    const land = await surface(scene.getObjectByName('terrain'),bounds,pause);
    return {road,land};
  }
  function query(layer,x,z) {
    const id = key(cell(x),cell(z));
    let y = -Infinity;
    for (const chunk of active.values()) y = Math.max(y,chunk[layer](id,x,z));
    return y;
  }
  function sample(x,z) {
    const road = query('road',x,z);
    if (Number.isFinite(road)) return {y:road,road:true};
    const y = query('land',x,z);
    return Number.isFinite(y) ? {y,road:false} : null;
  }

  // Manifest stationing includes grade. Keep this lookup independent of the
  // resident set, so a distant spawn always has a usable height and heading.
  function at(s) {
    s = clamp(s,0,length);
    const i = Math.min(route.length-2,Math.floor(s/routeStep)), t = s/routeStep-i;
    const a = route[i], b = route[i+1], dx = b[0]-a[0], dz = b[2]-a[2];
    const x = a[0]+dx*t, z = a[2]+dz*t;
    const road = query('road',x,z);
    const y = Number.isFinite(road) ? road : a[1]+(b[1]-a[1])*t;
    return {x,y,z,yaw:Math.atan2(dx,-dz),s};
  }
  // Bounds let us reject whole spans, even around parallel hairpins. Start
  // each search with the last match to keep the bound tight while driving.
  const spans = [];
  for (let start = 0; start < route.length-1; start += 48) {
    const end = Math.min(route.length-1,start+48);
    const x = xs.slice(start,end+1), z = zs.slice(start,end+1);
    spans.push({start,end,x0:Math.min(...x),x1:Math.max(...x),z0:Math.min(...z),z1:Math.max(...z)});
  }
  let previous = 0;
  function nearest(x,z) {
    let best = Infinity, s = 0, match = 0;
    for (let j = 0; j < spans.length; j++) {
      const index = (previous+j)%spans.length;
      const {start,end,x0,x1,z0,z1} = spans[index];
      if (Math.max(0,x0-x,x-x1)**2 + Math.max(0,z0-z,z-z1)**2 >= best) continue;
      for (let i = start; i < end; i++) {
        const dx = xs[i+1]-xs[i], dz = zs[i+1]-zs[i], u = x-xs[i], v = z-zs[i];
        const t = clamp((dx*u+dz*v)/(dx*dx+dz*dz),0,1);
        const d = (u-t*dx)**2 + (v-t*dz)**2;
        if (d < best) { best=d; s=(i+t)*routeStep; match=index; }
      }
    }
    previous = match;
    const point = at(s);
    point.distance = Math.sqrt(best);
    return point;
  }

  const indexAt = s => chunks.findIndex(c => s < c.s1 || c.index === chunks.length-1);
  // If a download stalls, allow space for the wheels on both sides of an
  // unloaded seam. Keep the last 250 m visible beyond the 3 km finish.
  function available(s,direction) {
    let i = indexAt(s);
    if (!active.has(i)) return 0;
    while (active.has(i+direction)) i += direction;
    if (direction > 0) return Math.max(0,chunks[i].s1-s-(i===chunks.length-1 ? 0 : 6));
    return Math.max(0,s-chunks[i].s0-(i===0 ? 0 : 6));
  }
  function cruiseSpeed(s,requested=9.4) {
    const remaining = available(s,1);
    const t = Math.min(1,remaining/(length-manifest.stop.approachStart));
    return remaining < .05 ? 0 : Math.max(0,requested)*Math.sqrt(t*(2-t));
  }
  function limitSpeed(x,z,yaw,speed) {
    if (!speed) return 0;
    const p = nearest(x,z);
    const remaining = available(p.s, speed*Math.cos(yaw-p.yaw) > 0 ? 1 : -1);
    if (remaining < .025) return 0;
    return Math.sign(speed)*Math.min(Math.abs(speed),Math.sqrt(9*remaining));
  }
  const ground = {length,route,routeStep,at,nearest,sample,cruiseSpeed,limitSpeed,
    paved:(x,z)=>Number.isFinite(query('road',x,z)),
    height:(x,z)=>sample(x,z)?.y ?? nearest(x,z).y};
  return {ground,indexAt,prepare,active};
}

import * as T from 'three';

// All six flora layers have world-space EXT_mesh_gpu_instancing matrices,
// Gemini photorealistic alpha-cutout PBR atlas + vertex-color AO, and face order
// graded from trunks/main limbs to layered foliage cards.
const cell = x => Math.floor(x/32);
const key = (x,z) => x*65536+z;
function prepare(scene) {
  const grid = new Map(), levels = [], originals = new Set();
  const srcMat = scene.children.find(n => n.isInstancedMesh && n.material?.map)?.material;
  const map = srcMat?.map || null;
  if (map) {
    map.anisotropy = 4;
    map.needsUpdate = true;
  }
  const material = map
    ? new T.MeshLambertMaterial({
        map,
        vertexColors: true,
        side: T.DoubleSide,
        alphaTest: 0.42,
        transparent: false,
        depthWrite: true,
      })
    : new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  material.color.setScalar(map ? 0.94 : 0.83);
  let total = 0;
  function level(mesh,fractions) {
    mesh.material = material;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.count = 0;
    const costs = fractions.map(f=>Math.ceil(mesh.geometry.index.count/3*f));
    const item = {mesh,costs};
    levels.push(item);
    return item;
  }
  for (const node of [...scene.children]) {
    const match = /^Flora_(\w+?)_\d+/i.exec(node.name);
    if (!match || !node.isInstancedMesh) throw new Error('植被模型格式不符');
    const species = match[1].toLowerCase(), g = node.geometry;
    const large = /tree|conifer|sapling|hillside/.test(species);
    const medium = /shrub|hummock|bamboo|fern/.test(species);
    const range = large ? 120 : medium ? 60 : species==='reed' ? 52 : 30;
    const margin = large ? 7 : medium ? 3 : 1.6;
    const n = g.index.count/3, count = node.count;
    const data = node.instanceMatrix.array.slice();
    originals.add(node.material);
    const near = level(node, map
      ? (n<1200 ? [.80,.95,1] : [.45,.75,1])
      : (n<600 ? [.54,.81,1] : n<2400 ? [.25,.5,1] : [.15,.38,1]));
    node.layers.enable(1); // only nearby foliage casts onto the baked ground
    const farGeometry = new T.BufferGeometry();
    for (const [name,attr] of Object.entries(g.attributes)) farGeometry.setAttribute(name,attr);
    farGeometry.setIndex(g.index);
    const distant = new T.InstancedMesh(farGeometry,material,count);
    distant.name = node.name+'_far';
    scene.add(distant);
    const far = level(distant, map
      ? (n<1200 ? [.60,.82,1] : [.30,.55,.85])
      : (n<600 ? [.14,.21,.42] : n<2400 ? [.13,.2,.32] :
         n<15000 ? [.078,.13,.23] : [.065,.1,.18]));
    total += count;
    for (let offset = 0; offset < data.length; offset += 16) {
      const x = data[offset+12], z = data[offset+14], id = key(cell(x),cell(z));
      const seed = Math.sin(x*127.1+z*311.7)*43758.5453;
      const radius = (.68+.32*(seed-Math.floor(seed)))*range;
      if (!grid.has(id)) grid.set(id,[]);
      grid.get(id).push({x,z,margin,near,far,data,offset,r2:radius*radius,rank:0});
    }
  }
  for (const original of originals) {
    if (original && original !== material) {
      if (original.map === map) original.map = null; // keep shared atlas alive on material
      original.dispose();
    }
  }
  return {grid,levels,total};
}

// Rank all visible instances together so a seam never doubles the budget.
export function makeFlora(scene) {
  const layers = new Map(), candidates = [];
  let oldX,oldZ,oldQuality,oldFov,oldAspect;
  const forward = new T.Vector3(), last = new T.Vector3();
  function update(x,z,quality,camera) {
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    if (quality===oldQuality && Math.abs(camera.fov-oldFov)<2 && camera.aspect===oldAspect &&
        (x-oldX)**2+(z-oldZ)**2 < 3.24 && forward.dot(last)>.996) return;
    const changed = quality!==oldQuality;
    oldX=x; oldZ=z; oldQuality=quality; oldFov=camera.fov; oldAspect=camera.aspect;
    last.copy(forward);
    const range = [.85,1.25,1.8][quality], radius = 120*range;
    const limit = [165000,520000,1450000][quality];
    const nearRadius = [.16,.22,.28][quality];
    const halfFov = Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect)+.18;
    const cos = Math.cos(halfFov), sin = Math.sin(halfFov);
    for (const {grid,levels} of layers.values()) {
      for (const {mesh,costs} of levels) {
        mesh.count = 0;
        if (changed) mesh.geometry.setDrawRange(0,costs[quality]*3);
      }
      for (let i=cell(x-radius); i<=cell(x+radius); i++) for (let j=cell(z-radius); j<=cell(z+radius); j++) {
        const bin = grid.get(key(i,j));
        if (!bin) continue;
        for (const plant of bin) {
          const d2 = (plant.x-x)**2+(plant.z-z)**2;
          if (d2 > range*range*plant.r2) continue;
          const dx = plant.x-camera.position.x, dz = plant.z-camera.position.z;
          const depth = dx*forward.x+dz*forward.z;
          const side = Math.abs(dx*forward.z-dz*forward.x);
          if (side*cos-depth*sin > plant.margin) continue;
          plant.rank = d2/plant.r2;
          candidates.push(plant);
        }
      }
    }
    candidates.sort((a,b)=>a.rank-b.rank);
    let used=0,count=0;
    for (const {rank,near,far,data,offset} of candidates) {
      const {costs,mesh} = rank > nearRadius**2 ? far : near;
      const cost = costs[quality];
      if (used+cost>limit) continue;
      mesh.instanceMatrix.array.set(data.subarray(offset,offset+16),mesh.count*16);
      mesh.count++; used+=cost; count++;
    }
    candidates.length = 0;
    for (const {levels} of layers.values()) for (const {mesh} of levels) {
      mesh.visible = mesh.count>0;
      if (mesh.visible) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
    update.stats.visible=count;
    update.stats.triangles=used;
  }
  update.stats = {total:0,prototypes:0,visible:0,triangles:0};
  update.add = root => {
    const layer = prepare(root);
    layers.set(root,layer);
    update.stats.total += layer.total;
    update.stats.prototypes += layer.levels.length/2;
    oldQuality = -1;
  };
  update.remove = root => {
    const layer = layers.get(root);
    if (!layer) return;
    update.stats.total -= layer.total;
    update.stats.prototypes -= layer.levels.length/2;
    layers.delete(root);
    oldQuality = -1;
  };
  if (scene) update.add(scene);
  return update;
}


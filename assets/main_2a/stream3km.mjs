import * as T from 'three';
import {makeGround} from '../../ground.js';
import {makeFlora} from '../../flora.js';
import {tileTriangles} from '../../terrain.js';

const filesOf = c => [c,c.flora,c.signs].filter(Boolean);
const pause = () => globalThis.scheduler?.yield?.() ?? new Promise(resolve=>setTimeout(resolve,0));
const nextFrame = () => new Promise(resolve=>requestAnimationFrame(resolve));

function disposeMap(map) {
  map.dispose();
  map.image?.close?.();
}

// The five sign files embed the same 2048² atlas. Keep a single full-resolution
// copy alive while any of their meshes are resident, including during jumps.
function shareSigns(group,atlas) {
  const material = group.getObjectByProperty('isMesh',true)?.material;
  if (!material?.defines?.SIGN_FACE) return;
  if (atlas.map) {
    disposeMap(material.map);
    material.map = atlas.map;
  } else atlas.map = material.map;
  atlas.users++;
}

// On phones the decoded full-size atlases and their mipmaps are expensive.
// Leave lane markings and sign text untouched. Resize before GPU upload.
async function compactTexture(material) {
  const {name,map} = material;
  if (!name.startsWith('BAKED_') || name.endsWith('_paint') ||
      typeof createImageBitmap!=='function') return;
  const image = map.image;
  const scale = name.endsWith('_road') ? .75 : .5;
  let smaller;
  try {
    smaller = await createImageBitmap(image,{
      resizeWidth:Math.round(image.width*scale),resizeHeight:Math.round(image.height*scale),
      resizeQuality:'high',colorSpaceConversion:'none',premultiplyAlpha:'none'
    });
  } catch { return; } // Older WebKit may not support ImageBitmap resizing.
  map.image = smaller;
  map.needsUpdate = true;
  image.close?.();
}

// Near/far foliage and terrain tiles share buffers. Retire each resource
// only once and explicitly close the bitmap backing each embedded texture.
function release(group,atlas) {
  const geometries = new Set(), materials = new Set(), maps = new Set();
  group.removeFromParent();
  group.traverse(node=>{
    if (node.isInstancedMesh) node.dispose();
    if (node.geometry) geometries.add(node.geometry);
    if (node.material) materials.add(node.material);
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) {
    for (const property of Object.values(m)) if (property?.isTexture) maps.add(property);
    m.dispose();
  }
  for (const map of maps) {
    if (map===atlas.map) {
      if (--atlas.users) continue;
      atlas.map = null;
    }
    disposeMap(map);
  }
  group.clear();
}

export async function loadStream(loader,root,progress,prepareBaked,{renderer,onError,compact=false}={}) {
  const url = new URL('manifest.json',import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error('台2甲路線 '+response.status);
  const manifest = await response.json(), {chunks} = manifest;
  const {ground,indexAt,active,prepare} = makeGround(manifest);
  const flora = makeFlora();
  const atlas = {map:null,users:0};
  const loaded = new Map(), pending = new Map();
  let current = 0, target = 0, standby = true, jumping = false, ticket = 0, retryAt = Infinity;

  function windowAt(index,initial=false) {
    return chunks.slice(Math.max(0,index-1),index+(initial?2:3));
  }
  function isReady(s) {
    return windowAt(indexAt(s),standby && s<.1).every(c=>loaded.has(c.index));
  }
  function evict(all=false) {
    let changed = false;
    for (const [i,{group,plants}] of loaded) {
      if (!all && Math.abs(i-current)<=2) continue;
      active.delete(i);
      flora.remove(plants);
      loaded.delete(i);
      release(group,atlas);
      changed = true;
    }
    if (changed) renderer?.renderLists.dispose();
  }

  async function load(chunk,report) {
    const {index} = chunk, group = new T.Group();
    group.name = 'chunk_'+String(index).padStart(2,'0');
    const files = filesOf(chunk);
    // A failed layer must not leak the other layers or leave half a seam live.
    const results = await Promise.allSettled(files.map(async file=>{
      const asset = await loader.loadAsync(new URL(file.file,url).href,
        report ? event=>report(file,event.loaded) : undefined);
      report?.(file,file.bytes);
      group.add(asset.scene);
      return asset.scene;
    }));
    const plants = results[1].value;
    try {
      const failed = results.find(r=>r.status==='rejected');
      if (failed) throw failed.reason;
      if (Math.abs(index-target)>2) { release(group,atlas); return; }
      const surface = results[0].value;
      if (!prepareBaked(group)) throw new Error(group.name+' 缺少烘焙材質');
      if (chunk.signs) shareSigns(results[2].value,atlas);
      const collision = await prepare(surface,pause);
      await tileTriangles(surface,pause);
      if (renderer) {
        // Warm a single atlas per frame while driving instead of uploading
        // an entire section on the first frame it enters the view.
        const materials = new Set();
        group.traverse(node=>{ if (node.material?.map) materials.add(node.material); });
        for (const material of materials) {
          if (compact) await compactTexture(material);
          if (!jumping) await nextFrame();
          renderer.initTexture(material.map);
        }
      }
      // A jump can overtake a previous prefetch. Never reattach stale scenery.
      if (Math.abs(index-target)>2) { release(group,atlas); return; }
      flora.add(plants);
      const tiles = surface.getObjectByName('terrain').children;
      loaded.set(index,{group,plants,tiles});
      active.set(index,collision);
      root.add(group);
    } catch (error) {
      flora.remove(plants);
      release(group,atlas);
      throw error;
    }
  }
  function request(chunk,report) {
    const {index} = chunk;
    if (loaded.has(index)) return Promise.resolve();
    if (!pending.has(index)) {
      pending.set(index,load(chunk,report).finally(()=>pending.delete(index)));
    }
    return pending.get(index);
  }

  async function ensureAt(s,notify,initial=false) {
    const token = ++ticket;
    jumping = true;
    target = indexAt(s);
    const needed = windowAt(target,initial).filter(c=>!loaded.has(c.index));
    const total = needed.flatMap(filesOf).reduce((sum,c)=>sum+c.bytes,0);
    const received = new Map();
    function report(file,count) {
      if (ticket!==token || !notify) return;
      received.set(file,Math.min(file.bytes,count));
      let done = 0;
      for (const bytes of received.values()) done += bytes;
      notify(.82*done/total,done===total ? '準備路面與植被' :
        '載入路段　'+(done/1e6).toFixed(1)+' / '+(total/1e6).toFixed(1)+' MB');
    }
    try {
      const results = await Promise.allSettled(needed.map(async c=>{
        await request(c,report);
        for (const file of filesOf(c)) report(file,file.bytes);
      }));
      if (ticket!==token) return;
      const failed = results.find(result=>result.status==='rejected');
      if (failed) {
        evict(initial);
        throw failed.reason;
      }
      current = target;
      standby = initial;
      retryAt = Infinity;
      evict();
      notify?.(.92,'路段就緒');
    } finally {
      if (ticket===token) { jumping=false; target=current; }
    }
  }

  function update(s) {
    if (jumping || (standby && s<.1)) return;
    const index = indexAt(s);
    if (!standby && index===current && performance.now()<retryAt) return;
    standby = false;
    current = target = index;
    retryAt = Infinity;
    evict();
    for (const c of windowAt(index)) {
      request(c).catch(error=>{
        if (Math.abs(c.index-current)>2 || jumping) return;
        retryAt = performance.now()+3500;
        onError?.(error);
      });
    }
  }
  const clip = new T.Matrix4(), frustum = new T.Frustum();
  function terrain(camera) {
    camera.updateWorldMatrix(true,false);
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for (const {tiles} of loaded.values()) {
      for (const tile of tiles) tile.visible = frustum.intersectsBox(tile.geometry.boundingBox);
    }
  }

  await ensureAt(0,progress,true);
  return {root,manifest,ground,flora,terrain,ensureAt,isReady,indexAt,update,
    get loaded(){return [...loaded.keys()].sort((a,b)=>a-b)},
    get pending(){return [...pending.keys()]},
    get current(){return current}};
}

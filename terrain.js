import * as T from 'three';

// Split just the draw indices into 128 m tiles. Bounds are per tile for
// both cameras. Positions, UVs and the original DEM collision data stay exact.
export async function tileTriangles(scene,pause) {
  const mesh = scene.getObjectByName('terrain');
  const src = mesh.geometry, pos = src.attributes.position.array, ix = src.index.array;
  const cells = new Map();
  for (let i = 0; i < ix.length; i += 3) {
    if (i && i % 49152 === 0 && pause) await pause();
    const a = ix[i]*3, b = ix[i+1]*3, c = ix[i+2]*3;
    const x = Math.floor((pos[a]+pos[b]+pos[c])/384);
    const z = Math.floor((pos[a+2]+pos[b+2]+pos[c+2])/384);
    const key = x*65536+z;
    if (!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(ix[i],ix[i+1],ix[i+2]);
  }
  const group = new T.Group(), point = new T.Vector3();
  group.name = 'terrain';
  let count = 0;
  for (const [key,indices] of cells) {
    if (count >= 49152 && pause) { await pause(); count=0; }
    count += indices.length;
    const g = new T.BufferGeometry();
    g.setAttribute('position',src.attributes.position);
    g.setAttribute('uv',src.attributes.uv);
    g.setIndex(indices);
    const bounds = new T.Box3();
    for (const i of indices) bounds.expandByPoint(point.fromArray(pos,i*3));
    g.boundingBox = bounds;
    g.boundingSphere = bounds.getBoundingSphere(new T.Sphere());
    const tile = new T.Mesh(g,mesh.material);
    tile.name = 'terrain_'+key;
    group.add(tile);
  }
  mesh.parent.add(group);
  mesh.removeFromParent();
  src.dispose();
}

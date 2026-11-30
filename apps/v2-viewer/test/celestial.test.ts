import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, ShaderMaterial, Scene, Vector3 } from 'three';
import { celestialUniforms, moonAngularRadius } from '../src/celestial.ts';
import { createMountainMist, mountainPockets } from '../src/mountain-mist.ts';
import { createTrunkMist } from '../src/trunk-mist.ts';
import { createTwilight, setupLighting } from '../src/lighting.ts';
import { liveDefaults, migrateVisualSettings, overlayQuery, validSettings } from '../src/live-settings.ts';

test('C1 visual settings migrate old revisions to their original look and reject incompatible changes', () => {
  const { celestial, rootMist, mountainMist, ...previous } = liveDefaults;
  assert.deepEqual(migrateVisualSettings(previous), liveDefaults);
  const on = { ...liveDefaults, profile: 'quality', environment: 'on', celestial: 'full',
    rootMist: 'enhanced', mountainMist: 'subtle' } as const;
  assert(validSettings(on));
  assert.equal(overlayQuery(on).get('celestial'), 'full');
  for (const change of [
    { celestial: 'new' }, { rootMist: 'dense' }, { mountainMist: null }, { profile: 'eco' },
    { environment: 'off' }, { fx: 'off' }, { look: 'legacy' }, { showStars: true },
  ]) assert.equal(validSettings({ ...on, ...change }), false);
});

test('world direction and radius stay fixed across phases and illuminated areas differ', () => {
  const phases = ['crescent', 'gibbous', 'full'] as const;
  const fractions = phases.map(phase => {
    const { moonDirection, moonRadius, moonLight } = celestialUniforms(phase);
    assert.equal(moonRadius.value, Math.tan(moonAngularRadius));
    assert.deepEqual(moonDirection.value.toArray(), celestialUniforms().moonDirection.value.toArray());
    assert(Math.abs(moonLight.value.length() - 1) < 1e-9);
    let lit = 0, total = 0;
    for (let y = -.995; y <= 1; y += .01) for (let x = -.995; x <= 1; x += .01) {
      if (x*x+y*y >= 1) continue;
      total++;
      if (moonLight.value.dot(new Vector3(x,y,Math.sqrt(1-x*x-y*y))) > 0) lit++;
    }
    return lit / total;
  });
  assert(Math.abs(fractions[0] - .206) < .005);
  assert(Math.abs(fractions[1] - .794) < .005);
  assert.equal(fractions[2], 1);
});

test('enhanced root mist keeps baseline points and gift fade with bounded low additions', () => {
  const tree = new Vector3(4, 0, 8);
  const old = createTrunkMist(tree,'quality',true);
  const enhanced = createTrunkMist(tree,'quality',true,true);
  const base = old.points.geometry.getAttribute('position');
  const added = enhanced.points.geometry.getAttribute('position');
  assert.equal(enhanced.count - old.count, 12);
  assert.deepEqual(added.array.slice(0,base.array.length),base.array);
  const layers = enhanced.points.geometry.getAttribute('rootLayer');
  assert.deepEqual(Array.from(layers.array.slice(old.count)),[1,1,1,1,1,1,2,2,2,2,2,2]);
  for (let i = old.count; i < enhanced.count; i++) {
    const radius = Math.hypot(added.getX(i),added.getZ(i));
    assert(layers.getX(i) === 1 ? radius >= 2.6 && radius <= 3 : radius >= 4.49 && radius <= 4.83);
    assert(added.getY(i) >= .36 && added.getY(i) < .9);
  }
  enhanced.update(42,true);
  assert.equal(enhanced.points.material.uniforms.giftFade.value,.52);
  assert.equal(enhanced.points.material.depthWrite,false);
  old.dispose();
  enhanced.dispose();
});

test('mountain mist placement follows named world geometry with deterministic seed and bounded disposal', () => {
  const terrain = new Group();
  terrain.position.set(5, 2, 6);
  const geom = new BoxGeometry(31, 11, 19);
  const material = new MeshBasicMaterial();
  for (const [name,x,z] of [['Middle_hills',-75,-108],['Far_ridges',-44,-166],
    ['Middle_hills',48,-109],['Far_ridges',105,-177]] as const) {
    const mesh = new Mesh(geom,material);
    mesh.name = name;
    mesh.position.set(x,4,z);
    terrain.add(mesh);
  }
  const tree = terrain.position.clone();
  const a = mountainPockets(terrain,tree,9), repeat = mountainPockets(terrain,tree,9);
  assert.deepEqual(a,repeat);
  assert.notDeepEqual(a.pockets,mountainPockets(terrain,tree,71).pockets);
  assert.equal(a.pockets.length,4);
  assert(a.pockets.every(p => p.width <= 28 && p.height <= 4.5 &&
    p.anchor.y > a.bounds[p.layer]!.min.y && p.anchor.y + p.height / 2 < a.bounds[p.layer]!.max.y));
  assert.equal(createMountainMist(new Group(),tree,9),undefined);
  const mist = createMountainMist(terrain,tree,9)!;
  assert.equal(mist.mesh.geometry.index?.count,24);
  assert.equal(mist.mesh.material.depthWrite,false);
  const scene = new Scene();
  scene.add(mist.mesh);
  let disposed = 0;
  mist.mesh.geometry.addEventListener('dispose', () => disposed++);
  mist.mesh.material.addEventListener('dispose', () => disposed++);
  mist.dispose();
  assert.equal(mist.mesh.parent,null);
  assert.equal(disposed,2);
  geom.dispose();
  material.dispose();
});

test('celestial replaces neither fog nor sky draw and keeps legacy shader disabled by default', () => {
  const scene = new Scene();
  const rig = setupLighting(scene,'quality',false);
  const base = createTwilight(scene,rig);
  base.update([0,0,1]);
  const density = rig.fog!.density;
  const old = scene.getObjectByName('Twilight sky') as Mesh;
  assert(old.material instanceof ShaderMaterial);
  assert(!('CELESTIAL_SKY' in old.material.defines));
  base.dispose();
  const candidate = createTwilight(scene,rig,'full');
  candidate.update([0,0,1]);
  const sky = scene.getObjectByName('Twilight sky') as Mesh;
  assert.equal(sky.renderOrder,100);
  assert.equal((sky.material as { depthWrite: boolean }).depthWrite,false);
  assert.equal(rig.fog!.density,density);
  candidate.dispose();
  assert.equal(scene.getObjectByName('Twilight sky'),undefined);
});

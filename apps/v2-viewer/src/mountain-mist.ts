import { Box3, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, Raycaster, ShaderMaterial, Vector3, type Object3D } from 'three';

export function mountainPockets(terrain: Object3D, tree: Vector3, seed: number) {
  terrain.updateWorldMatrix(true, true);
  const layers = { Middle_hills: [] as Box3[], Far_ridges: [] as Box3[] };
  const ridgeMeshes: Mesh[] = [];
  terrain.traverse(node => {
    if (!(node instanceof Mesh)) return;
    for (const [prefix, boxes] of Object.entries(layers)) {
      if (!node.name.startsWith(prefix)) continue;
      const box = new Box3().setFromObject(node);
      if (!box.isEmpty() && [...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite)) {
        boxes.push(box);
        ridgeMeshes.push(node);
      }
    }
  });
  const bounds = Object.fromEntries(Object.entries(layers).map(([name, boxes]) =>
    [name, boxes.length ? boxes.reduce((box, other) => box.union(other), new Box3()) : null]));
  let state = seed >>> 0;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  }
  const ray = new Raycaster(undefined, undefined, 38, 285);
  const pockets = ([
    ['Middle_hills', -.72], ['Far_ridges', -.29], ['Middle_hills', .38], ['Far_ridges', .76],
  ] as const).flatMap(([layer, bearing]) => {
    const candidates = layers[layer].map(box => {
      const center = box.getCenter(new Vector3()).sub(tree);
      const distance = Math.hypot(center.x, center.z);
      return { box, center, distance, delta: Math.abs(Math.atan2(center.x, -center.z) - bearing) };
    }).filter(({ distance, center, delta }) => distance > 40 && distance < 260 && center.z < -14 && delta < .55)
      .sort((a,b) => a.delta-b.delta);
    if (!candidates.length) return [];
    const { box, center, distance } = candidates[Math.floor(random() * Math.min(2,candidates.length))];
    const size = box.getSize(new Vector3());
    // Cast toward the lower ridge shoulder at the sampled height. The first
    // actual terrain face is authoritative where adjacent ridges overlap.
    const direction = new Vector3(center.x / distance, 0, center.z / distance);
    const origin = tree.clone();
    origin.y = box.min.y + size.y * (.40 + random() * .10);
    ray.set(origin,direction);
    const hit = ray.intersectObjects(ridgeMeshes,false)[0];
    if (!hit) return [];
    const anchor = hit.point.clone().addScaledVector(direction,-5);
    const support: keyof typeof layers = hit.object.name.startsWith('Middle_hills') ? 'Middle_hills' : 'Far_ridges';
    return [{ layer: support, anchor, width: Math.min(28, Math.max(9, size.x * (.70 + random() * .2))),
      height: Math.min(4.5, size.y * .30), phase: random() * Math.PI * 2 }];
  });
  return { pockets, bounds };
}

export function createMountainMist(terrain: Object3D, tree: Vector3, seed: number) {
  const { pockets, bounds } = mountainPockets(terrain, tree, seed);
  if (pockets.length < 2) return undefined;
  const position: number[] = [], uv: number[] = [], drift: number[] = [], phases: number[] = [], indices: number[] = [];
  for (const { anchor, width, height, phase } of pockets) {
    const side = new Vector3(tree.z-anchor.z, 0, anchor.x-tree.x).normalize();
    const start = position.length / 3;
    for (const [x,y] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
      const vertex = anchor.clone().addScaledVector(side, x * width / 2);
      vertex.y += y * height / 2;
      position.push(...vertex.toArray());
      uv.push(x,y);
      drift.push(side.x,side.z);
      phases.push(phase);
    }
    indices.push(start,start+1,start+2,start+2,start+1,start+3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setAttribute('drift',new Float32BufferAttribute(drift,2));
  geometry.setAttribute('phase',new Float32BufferAttribute(phases,1));
  geometry.setIndex(indices);
  const elapsed = { value: 0 };
  const material = new ShaderMaterial({
    uniforms: { elapsed }, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    vertexShader: `
      attribute vec2 drift;
      attribute float phase;
      uniform float elapsed;
      varying vec2 mistUv;
      varying float offset;
      void main() {
        mistUv = uv;
        offset = phase;
        float sway = sin(elapsed*.055 + phase) * 1.35;
        vec3 p = position + vec3(drift.x*sway,.22*cos(elapsed*.044+phase),drift.y*sway);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }
    `,
    fragmentShader: `
      uniform float elapsed;
      varying vec2 mistUv;
      varying float offset;
      void main() {
        float envelope = 1.0 - smoothstep(.09,1.0,length(mistUv));
        float wisp = .67 + .33*sin(mistUv.x*5.0 + mistUv.y*4.0 + offset + elapsed*.095);
        float alpha = .25 * envelope * envelope * wisp;
        if (alpha < .003) discard;
        gl_FragColor = vec4(.48,.46,.63,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new Mesh(geometry,material);
  mesh.name = 'C1 mountain valley mist';
  mesh.renderOrder = 99;
  mesh.frustumCulled = false;
  return {
    mesh,
    report: { pockets: pockets.map(({anchor,...rest}) => ({ anchor: anchor.toArray(), ...rest })), bounds },
    update(seconds: number) { elapsed.value = seconds; },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}

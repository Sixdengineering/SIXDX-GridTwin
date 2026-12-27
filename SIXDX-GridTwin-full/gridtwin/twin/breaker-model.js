/* Surfaces for the grey breaker and bus coupler structure ("cb" in equipment-models.js).
   Its second mesh part is only the nine insulator posts, so that part is replaced by turned porcelain insulators
   (three units each, with metal flanges). The first part is split into galvanised steel, concrete footings and
   aluminium fittings. Everything stays in the model's own units (1 unit = 2.5 cm, y up), so the instance
   matrices of the original are used unchanged.
   skinBreaker(positions, index, isInsulators) -> [[geometry, material], ...] */
(function () {
  const UNIT = .025;
  let M = null;

  function materials() {
    let seed = 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const surface = (base, dirt, light, streaks, grain) => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
      g.fillStyle = base; g.fillRect(0, 0, 256, 256);
      const blot = (col, n, r, a) => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * rnd(); g.beginPath(); g.arc(rnd() * 256, rnd() * 256, r * (.3 + rnd()), 0, 7); g.fill(); } };
      blot(dirt, 90, 18, .28); blot(light, 110, 13, .3); blot(dirt, 1600 * grain, 1.5, .55); blot(light, 1100 * grain, 1.2, .45);
      for (let i = 0; i < streaks; i++) { g.globalAlpha = .08 + rnd() * .16; g.fillStyle = dirt; g.fillRect(rnd() * 256, rnd() * 150, 1 + rnd() * 3, 40 + rnd() * 110); }
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
    };
    const mat = (map, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map, side: THREE.DoubleSide }, o)); m.userData.lin = 1; return m; };
    return {
      steel: mat(surface('#c3c8c9', '#8d9394', '#e4e8e8', 8, 1), { metalness: .32, roughness: .5, flatShading: true }),
      conc: mat(surface('#bdb8ae', '#77716a', '#d9d5cc', 10, 1.4), { metalness: 0, roughness: .95, flatShading: true }),
      alu: mat(surface('#b6b9b8', '#7d8182', '#d8dad8', 3, .5), { metalness: .65, roughness: .38, flatShading: true }),
      porc: mat(surface('#5b2b1b', '#35150c', '#78402a', 7, .3), { metalness: .05, roughness: .16 }),
      flange: mat(surface('#a9aca8', '#6c6e68', '#cbcdc8', 4, .6), { metalness: .6, roughness: .42 }),
    };
  }

  // texture coordinates laid on each triangle from whichever side it faces most (about 1.2 m per repeat)
  function boxUV(pos) {
    const uv = new Float32Array(pos.length / 3 * 2), k = UNIT / 1.2;
    for (let t = 0; t < pos.length; t += 9) {
      const ax = pos[t + 3] - pos[t], ay = pos[t + 4] - pos[t + 1], az = pos[t + 5] - pos[t + 2];
      const bx = pos[t + 6] - pos[t], by = pos[t + 7] - pos[t + 1], bz = pos[t + 8] - pos[t + 2];
      const n = [Math.abs(ay * bz - az * by), Math.abs(az * bx - ax * bz), Math.abs(ax * by - ay * bx)];
      const axis = n.indexOf(Math.max(...n)), u = axis === 0 ? 2 : 0, v = axis === 1 ? 2 : 1;
      for (let i = 0; i < 3; i++) { uv[(t / 9 * 3 + i) * 2] = pos[t + i * 3 + u] * k; uv[(t / 9 * 3 + i) * 2 + 1] = pos[t + i * 3 + v] * k; }
    }
    return uv;
  }

  // the structure: each separate piece of the mesh goes to a material according to how high it sits
  function structure(pos, index) {
    const n = pos.length / 3, parent = Array.from({ length: n }, (_, i) => i), seen = new Map();
    const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    const join = (a, b) => { parent[find(a)] = find(b); };
    for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((a) => Math.round(pos[i * 3 + a] * 4)).join(); if (seen.has(k)) join(i, seen.get(k)); else seen.set(k, i); }
    for (let i = 0; i < index.length; i += 3) { join(index[i], index[i + 1]); join(index[i], index[i + 2]); }
    const low = new Map(), high = new Map();
    for (let i = 0; i < n; i++) { const r = find(i), y = pos[i * 3 + 1]; low.set(r, Math.min(y, low.has(r) ? low.get(r) : y)); high.set(r, Math.max(y, high.has(r) ? high.get(r) : y)); }
    const lists = { steel: [], conc: [], alu: [] };
    for (let i = 0; i < index.length; i += 3) {
      const r = find(index[i]), list = high.get(r) < 74 ? lists.conc : low.get(r) > 284 ? lists.alu : lists.steel;
      for (let k = 0; k < 3; k++) { const v = index[i + k] * 3; list.push(pos[v], pos[v + 1], pos[v + 2]); }
    }
    return Object.entries(lists).filter(([, l]) => l.length).map(([name, list]) => {
      const p = new Float32Array(list), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(boxUV(p), 2)); g.computeVertexNormals();
      return [g, M[name]];
    });
  }

  // join turned pieces into one mesh; triangle order is reversed because the instances are mirrored
  function join(list) {
    const out = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const data = new Float32Array(list.reduce((s, g) => s + g.attributes[name].array.length, 0));
      let at = 0; for (const g of list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
      for (let t = 0; t < data.length; t += 3 * size) for (let k = 0; k < size; k++) { const swap = data[t + size + k]; data[t + size + k] = data[t + 2 * size + k]; data[t + 2 * size + k] = swap; }
      out.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    return out;
  }

  function insulators(pos) {
    const posts = []; // one for each group of vertices standing over the same spot
    for (let i = 0; i < pos.length; i += 3) {
      let p = posts.find((q) => Math.abs(q.x - pos[i]) < 20 && Math.abs(q.z - pos[i + 2]) < 20);
      if (!p) posts.push(p = { x: pos[i], z: pos[i + 2], x0: pos[i], x1: pos[i], z0: pos[i + 2], z1: pos[i + 2], y0: pos[i + 1], y1: pos[i + 1] });
      p.x0 = Math.min(p.x0, pos[i]); p.x1 = Math.max(p.x1, pos[i]); p.z0 = Math.min(p.z0, pos[i + 2]); p.z1 = Math.max(p.z1, pos[i + 2]);
      p.y0 = Math.min(p.y0, pos[i + 1]); p.y1 = Math.max(p.y1, pos[i + 1]);
    }
    const V = (r, y) => new THREE.Vector2(r, y), porcelain = [], metal = [];
    const lathe = (list, points, x, y, z, seg) => { const g = new THREE.LatheGeometry(points, seg).toNonIndexed(); g.translate(x, y, z); list.push(g); };
    const flange = (x, y, z, h) => lathe(metal, [V(0, 0), V(4.6, 0), V(4.6, h * .25), V(5.6, h * .25), V(5.6, h * .75), V(4.6, h * .75), V(4.6, h), V(0, h)], x, y, z, 20);
    for (const p of posts) {
      const x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2, base = p.y0 - 1, top = p.y1 + 5, joint = 3.2, unit = (top - base - 4 * joint) / 3;
      let y = base;
      for (let s = 0; s < 3; s++) {
        flange(x, y, z, joint); y += joint;
        const sheds = 8, step = unit / sheds, profile = [V(0, 0), V(3.6, 0)];
        for (let i = 0; i < sheds; i++) { // long and short sheds in turn, each sloping down to shed rain
          const r = i % 2 ? 5.6 : 6.8, a = i * step;
          profile.push(V(3.3, a + step * .12), V(r, a + step * .3), V(r, a + step * .46), V(3.3, a + step * .82));
        }
        profile.push(V(3.6, unit), V(0, unit));
        lathe(porcelain, profile, x, y, z, 18); y += unit;
      }
      flange(x, y, z, joint);
    }
    return [[join(porcelain), M.porc], [join(metal), M.flange]];
  }

  window.yardSurfaces = () => M || (M = materials()); // the arrester model uses the same ones
  window.skinBreaker = (pos, index, isInsulators) => { M = M || materials(); return isInsulators ? insulators(pos) : structure(pos, index); };
})();

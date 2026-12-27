/* Surface textures for two equipment models: the CT set on its access platform ("isulator02") and the
   bus post insulators on lattice towers ("post_insulator"). Each arrives as one grey mesh. It is split into its separate pieces, each piece is recognised
   from its size and position, and every kind gets its own material. Shapes are not changed.
   texturePlatformSet(positions, index, instanceMatrix, type) -> [[geometry, material], ...] (model space) */
(function () {
  let shared = null;

  function materials() {
    let seed = 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const canvas = draw => {
      const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d'));
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
    };
    const weather = (g, base, dirt, light, streaks, speck) => {
      g.fillStyle = base; g.fillRect(0, 0, 256, 256);
      const blot = (col, n, r, a) => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * rnd(); g.beginPath(); g.arc(rnd() * 256, rnd() * 256, r * (.3 + rnd()), 0, 7); g.fill(); } };
      blot(dirt, 110, 20, .3); blot(light, 90, 16, .28); blot(dirt, 2000 * speck, 1.6 * speck, .65 * speck); blot(light, 1200 * speck, 1.2 * speck, .5 * speck);
      for (let i = 0; i < streaks; i++) { g.globalAlpha = .1 + rnd() * .2; g.fillStyle = dirt; g.fillRect(rnd() * 256, rnd() * 140, 1 + rnd() * 3, 40 + rnd() * 120); }
      g.globalAlpha = 1;
    };
    const mat = (map, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map, roughness: .6, metalness: .3, side: THREE.DoubleSide, flatShading: true }, o)); m.userData.lin = 1; return m; };
    const worn = (base, dirt, light, streaks, o, speck = 1) => mat(canvas(g => weather(g, base, dirt, light, streaks, speck)), o);
    const flat = (color, o) => mat(null, Object.assign({ color: new THREE.Color(color).convertSRGBToLinear() }, o));
    // chequered floor plate: short raised bars, alternating direction
    const chequer = canvas(g => {
      weather(g, '#77786f', '#4d463a', '#999a92', 0, .6);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        g.save(); g.translate(i * 32 + 16, j * 32 + 16); g.rotate((i + j) % 2 ? Math.PI / 4 : -Math.PI / 4);
        g.fillStyle = '#3f3f39'; g.fillRect(-11, -1, 24, 7); g.fillStyle = '#b9bab1'; g.fillRect(-12, -4, 24, 5); g.restore();
      }
    });
    return {
      porcelain: flat('#4a281c', { roughness: .18, metalness: .05 }),
      steel: worn('#9da19a', '#66665c', '#c3c8c2', 6, { metalness: .45 }),
      beam: worn('#817b70', '#4f3b29', '#a8a294', 14, { metalness: .4 }),
      cast: worn('#8f8877', '#514a3c', '#bab3a2', 6, { metalness: .5, roughness: .45 }),
      paint: worn('#a9bcaf', '#7f8b80', '#bfd0c4', 5, { metalness: .15, roughness: .55 }, .3),
      concrete: worn('#bdb7ad', '#6d665e', '#dcd7cd', 12, { metalness: 0, roughness: .95 }),
      deck: mat(chequer, { metalness: .45, roughness: .55 }),
      bolt: flat('#3c3b37', { metalness: .5 }),
      phase: ['#d9a514', '#2f8a55', '#a8282e'].map(c => flat(c, { metalness: .15, roughness: .45 }))
    };
  }

  const TILE = { deck: .6, concrete: 1.2 }; // metres covered by one texture repeat

  window.texturePlatformSet = function (pos, index, matrix, type) {
    const post = type === 'post_insulator';
    const M = shared || (shared = materials()), count = pos.length / 3, P = new Float32Array(pos.length);
    // same axes and scale as in the yard, without the placement
    for (let v = 0; v < count; v++) for (let r = 0; r < 3; r++) P[v * 3 + r] = matrix[r * 4] * pos[v * 3] + matrix[r * 4 + 1] * pos[v * 3 + 1] + matrix[r * 4 + 2] * pos[v * 3 + 2];
    // connected pieces: corners at the same point belong together
    const first = new Map(), par = new Int32Array(count), find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    const id = new Int32Array(count);
    for (let v = 0; v < count; v++) { par[v] = v; const k = P[v * 3].toFixed(3) + ',' + P[v * 3 + 1].toFixed(3) + ',' + P[v * 3 + 2].toFixed(3); if (!first.has(k)) first.set(k, v); id[v] = first.get(k); }
    for (let k = 0; k < index.length; k += 3) { const a = find(id[index[k]]); par[find(id[index[k + 1]])] = a; par[find(id[index[k + 2]])] = a; }
    const pieces = new Map();
    for (let k = 0; k < index.length; k += 3) {
      const root = find(id[index[k]]); let c = pieces.get(root);
      if (!c) pieces.set(root, c = { tris: [], mn: [1e9, 1e9, 1e9], mx: [-1e9, -1e9, -1e9] });
      c.tris.push(k);
      for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) { const q = P[index[k + j] * 3 + a]; c.mn[a] = Math.min(c.mn[a], q); c.mx[a] = Math.max(c.mx[a], q); }
    }
    for (const c of pieces.values()) { c.size = c.mx.map((v, a) => v - c.mn[a]); c.mid = c.mx.map((v, a) => (v + c.mn[a]) / 2); }
    // the three phase collars, in order along x, carry the phase colour
    const isCollar = post // the flange under each insulator
      ? c => c.size[0] > .2 && c.size[0] < .27 && c.size[1] > .1 && c.size[1] < .2 && c.mid[1] > 3.9 && c.mid[1] < 4.4
      : c => c.size[0] > .38 && c.size[0] < .46 && c.size[1] > .2 && c.size[1] < .3 && c.mid[1] > 2.4;
    const collars = [...pieces.values()].filter(isCollar).sort((a, b) => a.mid[0] - b.mid[0]);

    const kind = c => {
      const [sx, sy, sz] = c.size, y = c.mid[1], largest = Math.max(sx, sy, sz);
      if (c.tris.length > 500) return 'porcelain';
      if (isCollar(c)) return 'phase' + collars.indexOf(c) % 3;
      if (post) {
        if (sx > 2 && sz > 2 && sy > .3) return 'concrete';
        if (y > 5.8) return 'cast';
        if (sx > 3.5) return 'beam';
        return largest < .15 ? 'bolt' : 'steel';
      }
      if (y < -2.4 && sx > .8 && sy > .3) return 'concrete';
      if (y < -2.2 && largest < .3) return 'bolt';
      if (sx > 3 && sz > 3 && sy < .2) return 'deck';
      if (sx > .9 && sy > 1 && sz > .6) return 'paint';
      if (sx > 5) return 'beam';
      if (y > 1.1) return 'cast';
      return 'steel';
    };

    const out = new Map();
    for (const c of pieces.values()) {
      const k = kind(c); if (!out.has(k)) out.set(k, { p: [], uv: [] });
      const o = out.get(k), tile = TILE[k] || 1;
      for (const t of c.tris) {
        const v = [index[t], index[t + 1], index[t + 2]], A = v.map(i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
        const e = A[1].map((q, a) => q - A[0][a]), f = A[2].map((q, a) => q - A[0][a]);
        const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]].map(Math.abs);
        const [u, w] = n[0] >= n[1] && n[0] >= n[2] ? [2, 1] : n[1] >= n[2] ? [0, 2] : [0, 1]; // project along the face normal
        v.forEach((i, j) => { o.p.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); o.uv.push(A[j][u] / tile, A[j][w] / tile); });
      }
    }
    return [...out].map(([k, o]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); g.computeVertexNormals();
      return [g, k.startsWith('phase') ? M.phase[+k.slice(5)] : M[k]];
    });
  };
})();

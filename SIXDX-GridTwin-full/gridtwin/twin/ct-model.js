/* Live-tank unit on a lattice stand, modelled on a site photo: drum-shaped head with a domed cap and grading
   loops, tall black porcelain, terminal box and lifting bracket, braced angle-iron base with marshalling box.
   Three phases side by side (along x); the primary conductor runs along z.
   buildCT({xs, z, top, reach}) -> {group, box, units}
   xs: phase centres, z: middle of the unit (world coords), top: height of the primary terminals,
   reach: distance from the middle to where the conductors are attached. */
(function () {
let shared = null;

function materials() {
  // weathered surface: base colour with blotches, grain and a few run-off streaks
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const weathered = (base, dirt, light, streaks) => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    const blot = (col, n, r, a) => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * rnd(); g.beginPath(); g.arc(rnd() * 256, rnd() * 256, r * (.3 + rnd()), 0, 7); g.fill(); } };
    blot(dirt, 130, 20, .35); blot(light, 90, 16, .25); blot(dirt, 2200, 1.6, .7); blot(light, 1200, 1.2, .5);
    for (let i = 0; i < streaks; i++) { g.globalAlpha = .12 + rnd() * .25; g.fillStyle = dirt; g.fillRect(rnd() * 256, rnd() * 140, 1 + rnd() * 4, 40 + rnd() * 120); }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  };
  const mat = (map, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map, roughness: .65, metalness: .35 }, o)); m.userData.lin = 1; return m; };
  const flat = (color, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(color).convertSRGBToLinear(), roughness: .5, metalness: .4 }, o)); m.userData.lin = 1; return m; };
  const head = mat(weathered('#938779', '#5a5046', '#b4a794', 7), { roughness: .55, metalness: .4 }),
    steel = mat(weathered('#6b675f', '#45403a', '#88837a', 0), { roughness: .7, metalness: .45 }),
    dark = mat(weathered('#47443f', '#26231f', '#66615a', 0), { roughness: .6, metalness: .45 }),
    buff = mat(weathered('#a8925f', '#5c4a2c', '#d0bd8c', 14), { roughness: .5 }),
    beige = mat(weathered('#c6b99f', '#6e614c', '#e6dcc4', 16), { roughness: .6, metalness: .15 }),
    grey = mat(weathered('#85857a', '#48463c', '#a9a99c', 18), { roughness: .65, metalness: .2 }),
    conc = mat(weathered('#b9b4a8', '#6d675b', '#dcd8cd', 6), { roughness: .95, metalness: 0 }),
    porc = flat(0x232226, { roughness: .24, metalness: .08 }), black = flat(0x151515, { roughness: .6, metalness: .2 }),
    glass = flat(0xf2f0e6, { roughness: .15, metalness: 0 });
  return { head, steel, dark, buff, beige, grey, conc, porc, black, glass };
}

function mergePhase(group, meshes, phase) {
  const by = new Map();
  for (const o of meshes) {
    o.updateMatrix();
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrix);
    if (!by.has(o.material)) by.set(o.material, []);
    by.get(o.material).push(g); group.remove(o);
  }
  for (const [material, list] of by) {
    const out = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const data = new Float32Array(list.reduce((n, g) => n + g.attributes.position.count * size, 0)); let at = 0;
      for (const g of list) { if (g.attributes[name]) data.set(g.attributes[name].array, at); at += g.attributes.position.count * size; }
      out.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    const m = new THREE.Mesh(out, material); m.castShadow = m.receiveShadow = true; m.userData.phase = phase; group.add(m);
  }
}

window.buildCT = function ({ xs, z, top, reach }) {
  const group = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z), up = V(0, 1, 0);
  const { head, steel, dark, buff, beige, grey, conc, porc, black, glass } = shared || (shared = materials());

  const GB = new THREE.BoxGeometry(1, 1, 1), GC = new THREE.CylinderGeometry(1, 1, 1, 24);
  const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; group.add(o); return o; };
  const box = (m, x, y, z, sx, sy, sz) => { const o = add(GB, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o; };
  const disc = (m, x, y, z, r, h, axis) => { const o = add(GC, m); o.position.set(x, y, z); o.scale.set(r, h, r); if (axis === 'x') o.rotation.z = Math.PI / 2; if (axis === 'z') o.rotation.x = Math.PI / 2; return o; };
  const bar = (m, a, b, w) => { const o = add(GB, m), d = b.clone().sub(a), L = d.length(); o.scale.set(w, L, w); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(up, d.normalize()); return o; };
  const tube = (m, pts, r, n) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n || 30, r, 12, false), m);
  const ring = (m, x, y, z, R, r, axis) => { const o = add(new THREE.TorusGeometry(R, r, 10, 36), m); o.position.set(x, y, z); if (axis === 'x') o.rotation.y = Math.PI / 2; if (axis === 'y') o.rotation.x = Math.PI / 2; return o; };

  // porcelain: many fine, closely spaced sheds, very slightly tapered
  const P0 = 3.16, P1 = top - .5, sheds = 34, step = (P1 - P0) / sheds, profile = [new THREE.Vector2(0, 0), new THREE.Vector2(.14, 0)];
  for (let i = 0; i < sheds; i++) {
    const y = i * step, k = 1 - .1 * i / sheds, r = (i % 2 ? .185 : .2) * k, c = .135 * k;
    profile.push(new THREE.Vector2(c, y + step * .15), new THREE.Vector2(r, y + step * .45), new THREE.Vector2(r, y + step * .6), new THREE.Vector2(c, y + step * .85));
  }
  profile.push(new THREE.Vector2(.12, P1 - P0), new THREE.Vector2(0, P1 - P0));
  const shedGeo = new THREE.LatheGeometry(profile, 28);

  // lifting bracket: a curved plate with a hole
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(.3, 0); s.lineTo(.3, .12); s.quadraticCurveTo(.26, .3, .1, .3); s.quadraticCurveTo(0, .28, 0, .18); s.lineTo(0, 0);
  const hole = new THREE.Path(); hole.absarc(.1, .19, .045, 0, Math.PI * 2, true); s.holes.push(hole);
  const bracketGeo = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: false });

  const units = [];
  xs.forEach((x, p) => {
    const first = group.children.length;
    // footing and lattice base: four angle legs, alternating diagonals, a few ties
    box(conc, x, .12, z, 1.0, .24, 1.0);
    const Y0 = .24, Y1 = 2.72, leg = (sx, sz, y) => { const w = .37 - .06 * (y - Y0) / (Y1 - Y0); return V(x + sx * w, y, z + sz * w); };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bar(steel, leg(sx, sz, Y0), leg(sx, sz, Y1), .09); box(dark, x + sx * .37, Y0 + .02, z + sz * .37, .16, .04, .16); }
    const faces = [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]], levels = [Y0 + .1, 1.0, 1.85, Y1 - .04];
    faces.forEach(([a, b]) => {
      for (let i = 0; i + 1 < levels.length; i++) { const [from, to] = i % 2 ? [b, a] : [a, b]; bar(steel, leg(...from, levels[i]), leg(...to, levels[i + 1]), .065); }
      for (const y of [levels[0], levels[2]]) bar(steel, leg(...a, y), leg(...b, y), .058);
    });
    bar(steel, V(x, Y0, z), V(x, Y1, z), .12); // central member that carries the cable
    // platform of channels
    for (const sz of [-.35, .35]) box(dark, x, 2.8, z + sz, .8, .15, .08);
    for (const sx of [-.35, .35]) box(dark, x + sx, 2.8, z, .08, .15, .76);
    box(dark, x, 2.9, z, .66, .05, .66);
    // base housing under the porcelain, with bolts
    box(dark, x, 3.0, z, .42, .18, .42); disc(dark, x, 3.12, z, .235, .08);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; disc(steel, x + Math.cos(a) * .2, 3.17, z + Math.sin(a) * .2, .018, .03); }
    // lifting bracket on one side, terminal box with its plate on the other
    const br = add(bracketGeo, dark); br.position.set(x - .14, 2.92, z + .025); br.scale.x = -1.25; br.material = dark;
    box(beige, x + .42, 3.08, z, .3, .3, .34); box(dark, x + .27, 3.08, z, .05, .34, .38);
    box(glass, x + .575, 3.1, z, .012, .14, .22); box(dark, x + .42, 3.245, z, .34, .03, .38);
    // corrugated cable conduit down to the marshalling box
    const path = new THREE.CatmullRomCurve3([V(x + .42, 2.93, z), V(x + .4, 2.55, z + .02), V(x + .14, 2.25, z + .09), V(x + .1, 1.6, z + .1), V(x + .1, 1.25, z + .12)]);
    add(new THREE.TubeGeometry(path, 60, .035, 10, false), black);
    for (let i = 0; i <= 44; i++) { const t = i / 44, o = add(new THREE.TorusGeometry(.038, .009, 6, 14), black); o.position.copy(path.getPoint(t)); o.quaternion.setFromUnitVectors(V(0, 0, 1), path.getTangent(t)); }
    // marshalling box inside the base
    box(grey, x, .93, z + .2, .46, .64, .34); box(grey, x, 1.27, z + .2, .52, .04, .4);
    box(dark, x, .93, z + .372, .012, .58, .006); disc(dark, x + .05, .95, z + .385, .02, .05, 'z');
    // porcelain and the buff neck collar under the head
    add(shedGeo, porc).position.set(x, P0, z);
    disc(dark, x, P1 + .025, z, .16, .05); disc(buff, x, P1 + .13, z, .14, .17);
    // head: drum on the conductor axis, seam flange, face rims and terminal bosses
    disc(head, x, top, z, .33, .46, 'z');
    for (const s2 of [-1, 1]) {
      ring(head, x, top, z + s2 * .23, .3, .032);
      disc(head, x, top, z + s2 * .25, .19, .05, 'z');
      disc(dark, x, top, z + s2 * .29, .11, .05, 'z'); disc(dark, x, top, z + s2 * .33, .085, .05, 'z');
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; disc(dark, x + Math.cos(a) * .15, top + Math.sin(a) * .15, z + s2 * .28, .014, .025, 'z'); }
    }
    box(dark, x, top, z, .69, .022, .4); box(beige, x + .13, top - .17, z + .262, .11, .06, .008);
    // cap with its lip and oval sight glass
    disc(head, x, top + .34, z, .2, .06); disc(head, x, top + .52, z, .185, .32);
    const dome = add(new THREE.SphereGeometry(.185, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), head); dome.position.set(x, top + .68, z); dome.scale.y = .22;
    const eye = add(new THREE.SphereGeometry(.05, 16, 12), glass); eye.position.set(x + .178, top + .54, z); eye.scale.set(.3, 1.5, .8);
    // thick dark primary conductors with their grading loops; one side rises as it leaves
    for (const s2 of [-1, 1]) {
      const at = (d, dy) => V(x, top + dy, z + s2 * d);
      tube(dark, s2 > 0 ? [at(.3, 0), at(.55, .01), at(reach - .14, .05), at(reach, 0)] : [at(.3, 0), at(reach, 0)], .055);
      const loop = ring(dark, x, top, z + s2 * .5, .2, .03, 'x'); loop.scale.x = .62;
      box(dark, x, top, z + s2 * .5, .1, .13, .09); disc(dark, x, top, z + s2 * reach, .075, .1, 'z');
    }
    mergePhase(group, group.children.slice(first), p); // one phase can still be selected on its own
    units.push(new THREE.Box3(V(x - .6, 0, z - reach - .05), V(x + .65, top + .75, z + reach + .05)));
  });

  const bounds = units.reduce((b, u) => b.union(u), new THREE.Box3());
  return { group, box: bounds, units };
};
})();

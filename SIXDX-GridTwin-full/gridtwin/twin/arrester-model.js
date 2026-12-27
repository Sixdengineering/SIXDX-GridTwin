/* Surge arrester on its lattice post: concrete footing, four angle legs with bracing, insulating base, two porcelain
   units with sheds and flanges, grading ring, line terminal, and a surge counter with its earth lead.
   One unit standing at the origin, in metres; the terminal is at 6.36 m, where the conductors already end.
   buildArrester() -> [[geometry, material], ...], to be drawn once per phase with instancing. */
(function () {
  window.buildArrester = function () {
    const S = window.yardSurfaces(), lists = new Map(), UP = new THREE.Vector3(0, 1, 0), V = (x, y, z) => new THREE.Vector3(x, y, z);
    const flat = (hex, rough, metal) => { const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).convertSRGBToLinear(), roughness: rough, metalness: metal }); m.userData.lin = m.userData.tri = 1; return m; };
    const dark = flat(0x17181a, .55, .2), white = flat(0xeeeeea, .4, 0), green = flat(0x3f9a3a, .5, .1);
    const put = (m, g) => { if (g.index) g = g.toNonIndexed(); if (!lists.has(m)) lists.set(m, []); lists.get(m).push(g); };
    const box = (m, x, y, z, sx, sy, sz) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); put(m, g); };
    const cyl = (m, x, y, z, r, h, seg) => { const g = new THREE.CylinderGeometry(r, r, h, seg || 20); g.translate(x, y, z); put(m, g); };
    const along = (g, a, b) => {
      const d = b.clone().sub(a);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())));
      const c = a.clone().add(b).multiplyScalar(.5); g.translate(c.x, c.y, c.z); return g;
    };
    const brace = (a, b, w) => put(S.steel, along(new THREE.BoxGeometry(w, a.distanceTo(b), .014), a, b));
    const rod = (m, a, b, r) => put(m, along(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10), a, b));
    const tube = (m, pts, r) => put(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 8, false));

    /* footing and post */
    box(S.conc, 0, .16, 0, .95, .32, .95); box(S.conc, 0, .34, 0, .84, .04, .84);
    const E = .27;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * E, z = sz * E;
      box(S.steel, x, .375, z, .2, .03, .2);
      for (const d of [-.065, .065]) cyl(S.flange, x + d, .41, z - d, .018, .05, 8);
      box(S.steel, x - sx * .035, 1.835, z, .09, 2.93, .012); box(S.steel, x, 1.835, z - sz * .035, .012, 2.93, .09); // angle section
    }
    const levels = [.55, 1.45, 2.35, 3.22];
    for (let f = 0; f < 4; f++) {
      const turn = new THREE.Matrix4().makeRotationY(f * Math.PI / 2), at = (x, y) => V(x, y, E).applyMatrix4(turn);
      for (const y of levels) brace(at(-E, y), at(E, y), .055);
      for (let i = 1; i < levels.length; i++) brace(at(i % 2 ? -E : E, levels[i - 1]), at(i % 2 ? E : -E, levels[i]), .048);
    }
    box(S.steel, 0, 3.32, 0, .74, .06, .74);
    for (const z of [-E, E]) box(S.steel, 0, 3.26, z, .7, .07, .06);

    /* insulating base */
    const lathe = (m, points, x, y, z, seg) => { const g = new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), seg); g.translate(x, y, z); put(m, g); };
    for (const x of [-.14, .14]) for (const z of [-.14, .14]) lathe(S.porc, [[0, 0], [.04, 0], [.07, .04], [.045, .08], [.07, .12], [.04, .16], [0, .16]], x, 3.35, z, 12);
    cyl(S.flange, 0, 3.54, 0, .24, .05);

    /* two porcelain units between bolted flanges */
    const flange = (y, h, r) => {
      cyl(S.flange, 0, y + h / 2, 0, r * .82, h);
      for (const dy of [.012, h - .012]) cyl(S.flange, 0, y + dy, 0, r, .024);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; cyl(dark, Math.cos(a) * r * .88, y + h - .012, Math.sin(a) * r * .88, .012, .045, 6); }
    };
    const porcelain = (y, len) => {
      const n = 12, step = len / n, pts = [[0, 0], [.125, 0]];
      for (let i = 0; i < n; i++) { const r = i % 2 ? .205 : .245, a = i * step; pts.push([.115, a + step * .12], [r, a + step * .3], [r, a + step * .46], [.115, a + step * .84]); }
      pts.push([.125, len], [0, len]);
      lathe(S.porc, pts, 0, y, 0, 22);
    };
    flange(3.56, .11, .19); porcelain(3.67, 1.11); flange(4.78, .12, .185); porcelain(4.9, 1.1); flange(6.0, .1, .19);

    /* cap, line terminal and grading ring */
    lathe(S.flange, [[0, 0], [.14, 0], [.13, .04], [.09, .08], [0, .095]], 0, 6.1, 0, 22);
    cyl(S.flange, 0, 6.25, 0, .035, .15); box(S.flange, 0, 6.34, 0, .1, .055, .24);
    for (const z of [-.07, .07]) for (const x of [-.03, .03]) cyl(dark, x, 6.375, z, .011, .02, 6);
    const ring = new THREE.TorusGeometry(.46, .032, 10, 40); ring.rotateX(Math.PI / 2); ring.translate(0, 5.76, 0); put(S.flange, ring);
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + .5; rod(S.flange, V(Math.cos(a) * .15, 6.05, Math.sin(a) * .15), V(Math.cos(a) * .46, 5.77, Math.sin(a) * .46), .014); }

    /* surge counter, its lead from the base and the earth connection to the ground */
    const F = E + .09;
    box(S.steel, 0, 1.45, E + .012, .62, .07, .016); box(S.flange, 0, 1.45, F, .24, .3, .12);
    const face = (m, r, y, z) => { const g = new THREE.CylinderGeometry(r, r, .012, 24); g.rotateX(Math.PI / 2); g.translate(0, y, z); put(m, g); };
    face(dark, .085, 1.48, F + .063); face(white, .07, 1.48, F + .069); rod(dark, V(0, 1.46, F + .078), V(.035, 1.52, F + .078), .004);
    box(dark, 0, 1.345, F + .064, .1, .035, .008);
    tube(dark, [V(.16, 3.54, .16), V(.12, 3.3, F + .04), V(.04, 2.6, F - .03), V(0, 1.9, F - .02), V(0, 1.6, F)], .018);
    tube(dark, [V(0, 1.3, F), V(-.03, 1.1, F - .02), V(-E + .03, .8, E + .03), V(-E, .4, E + .05), V(-E - .1, .34, .45), V(-.5, .02, .52)], .018);
    box(green, E, .95, E + .012, .045, 1.1, .008);

    /* warning plate */
    const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d');
    g.fillStyle = '#f2c511'; g.fillRect(0, 0, 320, 200); g.strokeStyle = '#141414'; g.lineWidth = 9; g.strokeRect(8, 8, 304, 184);
    g.fillStyle = '#141414'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 54px Arial'; g.fillText('⚡ DANGER', 160, 66);
    g.font = '700 33px Arial'; g.fillText('SURGE ARRESTER', 160, 138);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    const sign = new THREE.MeshStandardMaterial({ map: t, roughness: .55, metalness: 0 }); sign.userData.lin = 1;
    const plate = new THREE.PlaneGeometry(.44, .275); plate.translate(0, 2.35, E + .05); put(sign, plate);

    /* one mesh per material */
    return [...lists].map(([m, list]) => {
      const out = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const data = new Float32Array(list.reduce((n, q) => n + q.attributes[name].array.length, 0));
        let at = 0; for (const q of list) { data.set(q.attributes[name].array, at); at += q.attributes[name].array.length; }
        out.setAttribute(name, new THREE.BufferAttribute(data, size));
      }
      if (m === S.steel || m === S.conc) { // lay the texture by real size, not once per part
        const p = out.attributes.position, nr = out.attributes.normal, uv = out.attributes.uv;
        for (let i = 0; i < p.count; i++) {
          const ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)), az = Math.abs(nr.getZ(i));
          uv.setXY(i, (ax >= ay && ax >= az ? p.getZ(i) : p.getX(i)) / 1.2, (ay > ax && ay > az ? p.getZ(i) : p.getY(i)) / 1.2);
        }
      }
      return [out, m];
    });
  };
})();

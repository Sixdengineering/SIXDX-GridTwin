/* Motor-operated double-break isolator, modelled on the 245 kV unit filmed on site.
   Three phases side by side (along x); each phase is a steel beam along the line (z) with two fixed
   posts carrying the phase colour and a rotating middle post with the contact arm. A motor drive box
   with its door hangs on the first leg. Faces of the box interior and door plate are cut from the video.
   buildIsolator({xs, z, top, label}) -> {group, box, door, doorAt}
   xs: phase centres, z: middle of the beam (world coords), top: height of the line terminals. */
(function () {
  let shared = null; // materials and textures are made once and used by every position

  function materials() {
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // weathered surface: base colour with blotches, grain and a few run-off streaks
    const weathered = (base, dirt, light, streaks, speck = 1) => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
      g.fillStyle = base; g.fillRect(0, 0, 256, 256);
      const blot = (col, n, r, a) => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * rnd(); g.beginPath(); g.arc(rnd() * 256, rnd() * 256, r * (.3 + rnd()), 0, 7); g.fill(); } };
      blot(dirt, 110, 20, .3); blot(light, 90, 16, .28); blot(dirt, 2000 * speck, 1.6 * speck, .65 * speck); blot(light, 1200 * speck, 1.2 * speck, .5 * speck);
      for (let i = 0; i < streaks; i++) { g.globalAlpha = .1 + rnd() * .2; g.fillStyle = dirt; g.fillRect(rnd() * 256, rnd() * 140, 1 + rnd() * 3, 40 + rnd() * 120); }
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
    };
    const tex = (map, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map, roughness: .6, metalness: .35 }, o)); m.userData.lin = 1; return m; };
    const flat = (color, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(color).convertSRGBToLinear(), roughness: .5, metalness: .3 }, o)); m.userData.lin = 1; return m; };
    const photo = file => { const t = new THREE.TextureLoader().load('textures/' + file); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return tex(t, { roughness: .75, metalness: .05 }); };
    return {
      steel: tex(weathered('#9da19a', '#66665c', '#c3c8c2', 6), { metalness: .5 }),
      beam: tex(weathered('#77736a', '#4a382a', '#a19c90', 14), { metalness: .45 }),
      alu: tex(weathered('#8d8277', '#4d3f33', '#b4aa9d', 4), { metalness: .6, roughness: .45 }),
      cap: tex(weathered('#8f8877', '#514a3c', '#bab3a2', 6), { metalness: .55, roughness: .45 }),
      boxm: tex(weathered('#a9bcaf', '#7f8b80', '#bfd0c4', 5, .3), { metalness: .15, roughness: .55 }),
      conc: tex(weathered('#cbc5bd', '#77706a', '#e8e4dd', 12), { roughness: .95, metalness: 0 }),
      porc: flat(0x1d1a19, { roughness: .2, metalness: .05 }),
      dark: flat(0x3c3b37, { metalness: .5 }), black: flat(0x161616, { roughness: .6 }), grey: flat(0x8b9096), motor: flat(0x9db0aa),
      green: flat(0x7bbf3a, { metalness: .1 }), yellow: flat(0xd9b514, { metalness: .1 }), red: flat(0xc0262a, { metalness: .1 }),
      blue: flat(0x2b86c8, { metalness: .1 }), lime: flat(0x2fb873, { metalness: .1 }), pink: flat(0xd5245f, { metalness: .1 }),
      white: flat(0xe4e2da, { metalness: 0 }), chrome: flat(0xc9ccce, { metalness: .8, roughness: .3 }),
      band: [flat(0xd9a514), flat(0x2f8a55), flat(0xa8282e)], // phase colours as painted on site
      inside: photo('drive-box-inside.jpg'), plate: photo('drive-box-plate.jpg')
    };
  }

  // one mesh per material: a structure has hundreds of parts and there are several in the yard
  function merge(parent) {
    const by = new Map();
    for (const o of parent.children.slice()) {
      if (!o.isMesh) continue;
      o.updateMatrix();
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrix);
      if (!by.has(o.material)) by.set(o.material, []);
      by.get(o.material).push(g); parent.remove(o);
    }
    for (const [material, list] of by) {
      const out = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const data = new Float32Array(list.reduce((n, g) => n + g.attributes.position.count * size, 0)); let at = 0;
        for (const g of list) { if (g.attributes[name]) data.set(g.attributes[name].array, at); at += g.attributes.position.count * size; }
        out.setAttribute(name, new THREE.BufferAttribute(data, size));
      }
      const m = new THREE.Mesh(out, material); m.castShadow = m.receiveShadow = true; parent.add(m);
    }
  }

  window.buildIsolator = function ({ xs, z, top, label }) {
    const M = shared || (shared = materials());
    const { steel, beam, alu, cap, boxm, conc, porc, dark, black, grey, green } = M;
    const group = new THREE.Group();
    const GB = new THREE.BoxGeometry(1, 1, 1), GC = new THREE.CylinderGeometry(1, 1, 1, 16), up = new THREE.Vector3(0, 1, 0), V = (x, y, z) => new THREE.Vector3(x, y, z);
    const add = (geo, m, parent) => { const o = new THREE.Mesh(geo, m); (parent || group).add(o); return o; };
    const box = (m, x, y, z, sx, sy, sz, parent) => { const o = add(GB, m, parent); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o; };
    const disc = (m, x, y, z, r, h, axis, parent) => { const o = add(GC, m, parent); o.position.set(x, y, z); o.scale.set(r, h, r); if (axis === 'x') o.rotation.z = Math.PI / 2; if (axis === 'z') o.rotation.x = Math.PI / 2; return o; };
    const rod = (m, a, b, r, parent) => { const o = add(GC, m, parent), d = b.clone().sub(a), L = d.length(); o.scale.set(r, L, r); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(up, d.normalize()); return o; };
    const brace = (a, b, w) => { const o = add(GB, steel), d = b.clone().sub(a), L = d.length(); o.scale.set(w, L, w); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(up, d.normalize()); };
    const tube = (m, pts, r, n, parent) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n || 24, r, 8, false), m, parent);
    const ring = (m, x, y, z, R, r, axis) => { const o = add(new THREE.TorusGeometry(R, r, 8, 24), m); o.position.set(x, y, z); if (axis === 'x') o.rotation.y = Math.PI / 2; if (axis === 'y') o.rotation.x = Math.PI / 2; return o; };

    // one insulator unit with its sheds, turned on a lathe
    const POST = 2.3, unit = (POST - .42) / 2;
    const profile = [new THREE.Vector2(0, 0), new THREE.Vector2(.095, 0)], sheds = 15, step = unit / sheds;
    for (let i = 0; i < sheds; i++) {
      const r = i % 2 ? .165 : .185, y = i * step;
      profile.push(new THREE.Vector2(.092, y + step * .15), new THREE.Vector2(r, y + step * .42), new THREE.Vector2(r, y + step * .58), new THREE.Vector2(.092, y + step * .7));
    }
    profile.push(new THREE.Vector2(.095, unit), new THREE.Vector2(0, unit));
    const shedGeo = new THREE.LatheGeometry(profile, 20);

    const beamTop = top - POST, half = 1.6, legZ = 1.45, braceTop = beamTop - .42, braceMid = 1.25, rodY = beamTop - .27;

    xs.forEach((x, p) => {
      // base beam: two channels with flanges, rows of bolts and cross plates
      for (const s of [-1, 1]) {
        const cx = x + s * .17;
        box(beam, cx, beamTop - .1, z, .045, .2, half * 2 + .55);
        for (const dy of [-.2, 0]) box(beam, cx + s * .025, beamTop + dy, z, .09, .022, half * 2 + .55);
        for (let k = -8; k <= 8; k++) disc(dark, cx + s * .028, beamTop - .1, z + k * .22, .018, .02, 'x');
      }
      for (const dz of [-half, -half / 2, 0, half / 2, half]) box(beam, x, beamTop - .02, z + dz, .42, .04, .22);
      for (const s of [-1, 0, 1]) {
        const pz = z + s * half, fixed = s !== 0;
        box(cap, x, beamTop + .05, pz, .38, .06, .38);
        for (const a of [-.14, .14]) for (const b of [-.14, .14]) disc(dark, x + a, beamTop + .095, pz + b, .022, .035);
        disc(cap, x, beamTop + .14, pz, .14, .12); ring(cap, x, beamTop + .19, pz, .12, .022, 'y');
        let y = beamTop + .2;
        add(shedGeo, porc).position.set(x, y, pz); y += unit;
        // fluted collar between the two units: phase colour on the fixed posts
        const c = fixed ? M.band[p % 3] : cap;
        disc(c, x, y + .05, pz, .135, .1); disc(c, x, y + .01, pz, .175, .025); disc(c, x, y + .09, pz, .175, .025);
        for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; box(c, x + Math.cos(a) * .148, y + .05, pz + Math.sin(a) * .148, .03, .075, .03).rotation.y = -a; }
        y += .1;
        add(shedGeo, porc).position.set(x, y, pz); y += unit;
        disc(cap, x, y + .05, pz, .13, .1); disc(cap, x, y + .11, pz, .18, .05); ring(cap, x, y + .11, pz, .17, .028, 'y');
        // terminal head with its bolted clamp plate
        box(cap, x, top - .03, pz, .18, .14, fixed ? .3 : .2);
        for (const sx of [-.095, .095]) for (const dy of [-.035, .035]) for (const dz of [-.06, .06]) disc(dark, x + sx, top - .03 + dy, pz + dz, .014, .02, 'x');
      }
      // contact arm across the three tops, with its corona discs
      rod(dark, V(x, top, z - half), V(x, top, z + half), .035);
      for (const dz of [-half * .5, half * .5]) { ring(cap, x, top, z + dz, .15, .03, 'z'); disc(cap, x, top, z + dz, .14, .02, 'z'); disc(dark, x, top, z + dz, .06, .09, 'z'); }
      for (const dx of [-.2, .2]) { ring(cap, x + dx, top - .06, z + half - .14, .13, .03, 'x'); disc(cap, x + dx, top - .06, z + half - .14, .12, .025, 'x'); }
      rod(dark, V(x - .2, top - .06, z + half - .14), V(x + .2, top - .06, z + half - .14), .025);
      // connecting tubes: straight on one side, with a dip on the other; conductors start at their ends
      for (const s of [-1, 1]) {
        const at = (d, dy) => V(x, top + dy, z + s * (half + d));
        tube(alu, s > 0 ? [at(0, 0), at(.8, 0)] : [at(0, 0), at(.18, 0), at(.42, -.2), at(.8, 0)], .06);
        disc(cap, x, top, z + s * (half + .8), .085, .14, 'z'); box(cap, x, top, z + s * (half + .16), .14, .1, .08);
      }
      // rotating bearing, flange and crank under the middle post
      disc(dark, x, beamTop - .2, z, .12, .2); disc(cap, x, beamTop - .12, z, .17, .03);
      box(beam, x + .16, rodY, z, .42, .05, .09); disc(dark, x + .34, rodY, z, .035, .12);

      // two legs per phase on white-washed concrete footings, with base plates, bolts and gussets
      for (const s of [-1, 1]) {
        const lz = z + s * legZ;
        box(conc, x, .2, lz, .66, .4, .66); box(conc, x, .42, lz, .58, .04, .58);
        box(dark, x, .46, lz, .36, .04, .36);
        for (const a of [-.13, .13]) for (const b of [-.13, .13]) disc(dark, x + a, .5, lz + b, .022, .07);
        box(steel, x, (.44 + beamTop - .2) / 2, lz, .15, beamTop - .2 - .44, .15);
        for (const y of [.6, braceMid, braceTop]) { box(steel, x, y, lz + s * .082, .3, .2, .014); for (const a of [-.09, .09]) disc(dark, x + a, y, lz + s * .095, .016, .016, 'z'); }
        box(steel, x, beamTop - .2, lz, .3, .02, .3);
      }
      for (const y of [braceMid, braceTop]) box(steel, x, y, z, .08, .09, legZ * 2);
      // small green phase tag
      box(green, x + .3, braceTop + .2, z - legZ - .06, .2, .16, .015);
    });

    const x0 = xs[0], x1 = xs[xs.length - 1];
    // long members and diagonals on the two long faces
    for (const s of [-1, 1]) {
      const zz = z + s * legZ;
      for (const y of [braceMid, braceTop]) box(steel, (x0 + x1) / 2, y, zz, x1 - x0 + .3, .1, .08);
      for (let i = 1; i < xs.length; i++) {
        const a = xs[i - 1], b = xs[i], m = (a + b) / 2;
        brace(V(a, braceMid, zz), V(b, braceTop, zz), .07); brace(V(b, braceMid, zz), V(a, braceTop, zz), .07);
        brace(V(a, .55, zz), V(m, braceMid, zz), .065); brace(V(b, .55, zz), V(m, braceMid, zz), .065);
        box(steel, m, braceMid, zz + s * .05, .24, .18, .014); box(steel, m, (braceMid + braceTop) / 2, zz + s * .05, .16, .14, .014);
      }
    }
    for (const x of [x0, x1]) { brace(V(x, braceMid, z - legZ), V(x, braceTop, z + legZ), .065); brace(V(x, braceMid, z + legZ), V(x, braceTop, z - legZ), .065); brace(V(x, .55, z - legZ), V(x, braceMid, z), .06); brace(V(x, .55, z + legZ), V(x, braceMid, z), .06); }

    // operating rods that gang the three phases together, with their clevis joints
    rod(steel, V(x0 - .7, rodY, z), V(x1 + .7, rodY, z), .035);
    rod(steel, V(x0 - .5, rodY, z + .34), V(x1 + .2, rodY, z + .34), .025);
    for (const x of xs) {
      rod(steel, V(x + .34, rodY, z), V(x + .34, rodY, z + .34), .022);
      for (const dz of [0, .34]) { box(beam, x + .34, rodY, z + dz, .12, .07, .08); disc(dark, x + .34, rodY, z + dz, .02, .13); }
      box(beam, x, rodY, z + .34, .1, .12, .06);
    }

    /* ---- motor drive box on the outer face of the first leg ---- */
    const bx = x0 - .46, bz = z + legZ, W = .86, H = .94, D = .46, by = 1.0 + H / 2, front = bx - D / 2;
    // vertical drive pipe with its flanged coupling
    rod(boxm, V(bx, by + H / 2, bz), V(bx, beamTop - .3, bz), .055);
    disc(boxm, bx, by + H / 2 + .04, bz, .12, .07); disc(boxm, bx, by + H / 2 + .17, bz, .095, .1);
    box(boxm, bx, by + H / 2 + .25, bz, .16, .14, .2);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; disc(dark, bx + Math.cos(a) * .09, by + H / 2 + .085, bz + Math.sin(a) * .09, .014, .03); }
    rod(steel, V(bx, beamTop - .3, bz), V(x0, rodY, z), .03);
    // steps and brackets between the box and its leg
    for (let i = 0; i < 6; i++) { const y = 1.05 + i * .34; box(steel, x0 - .15, y, bz, .28, .05, .12); box(steel, x0 - .15, y - .035, bz - .055, .28, .02, .012); }
    // cabinet shell
    box(boxm, bx + D / 2 - .015, by, bz, .03, H, W);
    for (const dz of [-W / 2, W / 2]) box(boxm, bx, by, bz + dz, D, H, .03);
    for (const dy of [-H / 2, H / 2]) box(boxm, bx, by + dy, bz, D + .02, .04, W + .04);
    for (const dy of [-.22, .22]) box(grey, front + .03, by + dy, bz + W / 2 + .035, .05, .06, .06); // catches

    // inside: the filmed interior as a backdrop, with the main parts standing out of it
    const Z = u => bz - W / 2 + u * W, Y = v => by + H / 2 - v * H; // picture coordinates -> box
    const face = (geo, u0, v0, u1, v1, x) => { // a face showing that part of the picture, looking out of the box
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), 1 - v1 + uv.getY(i) * (v1 - v0));
      const o = add(geo, M.inside); o.position.set(x, Y((v0 + v1) / 2), Z((u0 + u1) / 2)); o.rotation.y = -Math.PI / 2; return o;
    };
    const slab = (u0, v0, u1, v1, x, depth, side) => { // raised block with the picture on its front
      const w = (u1 - u0) * W, h = (v1 - v0) * H;
      face(new THREE.PlaneGeometry(w, h), u0, v0, u1, v1, x);
      box(side, x + depth / 2 + .002, Y((v0 + v1) / 2), Z((u0 + u1) / 2), depth, h - .004, w - .004);
    };
    const knob = (u, v, r, x, depth, side) => { // round part: coloured body, picture on the cap
      disc(side, x + depth / 2 + .002, Y(v), Z(u), r * W, depth, 'x');
      face(new THREE.CircleGeometry(r * W, 24), u - r, v - r * W / H, u + r, v + r * W / H, x);
    };
    face(new THREE.PlaneGeometry(W - .03, H - .03), .015, .015, .985, .985, bx + .09);
    slab(.07, .495, .945, .915, bx - .05, .12, grey);                    // switch panel
    slab(.395, .575, .685, .73, bx - .11, .06, M.white);                 // circuit breakers on their rail
    [[.53, M.blue], [.596, M.red], [.662, M.lime], [.728, black]].forEach(([u, m]) => knob(u, .853, .024, bx - .09, .04, m));
    knob(.417, .855, .033, bx - .11, .06, M.red); slab(.376, .82, .458, .888, bx - .065, .015, M.yellow); // selector
    knob(.838, .608, .032, bx - .12, .07, M.pink);                       // interlock cap
    knob(.838, .655, .03, bx - .09, .04, M.chrome); rod(M.chrome, V(bx - .1, Y(.655), Z(.838)), V(bx - .16, Y(.715), Z(.872)), .012);
    knob(.183, .628, .056, bx - .11, .06, M.chrome);                     // socket with its cap
    for (const [u, v] of [[.9, .76], [.895, .867]]) knob(u, v, .018, bx - .085, .035, black);
    slab(.195, .12, .25, .345, bx + .02, .07, M.white); slab(.175, .37, .25, .465, bx + .02, .07, M.white); // terminal strips
    slab(.29, .435, .55, .49, bx + .01, .08, grey);
    // motor, its terminal box and the gear it drives
    const my = Y(.248);
    disc(M.motor, bx - .02, my, Z(.73), .1, .25 * W, 'z'); disc(M.motor, bx - .02, my, Z(.875), .094, .06 * W, 'z'); disc(M.motor, bx - .02, my, Z(.575), .085, .05 * W, 'z');
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; box(M.motor, bx - .02 + Math.cos(a) * .104, my + Math.sin(a) * .104, Z(.74), .016, .016, .2 * W); }
    slab(.615, .185, .765, .325, bx - .145, .04, M.motor);
    disc(dark, bx - .02, my, Z(.53), .028, .08 * W, 'z'); disc(dark, bx - .02, my, Z(.478), .125, .03, 'z');
    for (let i = 0; i < 40; i++) { const a = i * Math.PI / 20; box(dark, bx - .02 + Math.cos(a) * .13, my + Math.sin(a) * .13, Z(.478), .012, .012, .032); }
    // coiled earthing lead and loose wires
    const coil = (from, to, turns, r) => { const pts = []; for (let i = 0; i <= turns * 8; i++) { const t = i / (turns * 8), a = i * Math.PI / 4, c = from.clone().lerp(to, t); c.x += Math.cos(a) * r; c.y += Math.sin(a) * r; pts.push(c); } tube(M.yellow, pts, .006, turns * 16); };
    coil(V(front + .04, Y(.42), Z(.015)), V(bx - .09, Y(.56), Z(.085)), 14, .016);
    tube(M.red, [V(bx, Y(.16), Z(.06)), V(bx - .05, Y(.23), Z(.03)), V(bx - .02, Y(.17), Z(.1))], .007);
    tube(black, [V(bx - .07, Y(.79), Z(.53)), V(bx - .14, Y(.83), Z(.3)), V(bx - .12, Y(.96), Z(.18)), V(bx - .05, Y(.99), Z(.2))], .009);

    // below the box: two green stays, the cable pipe and the cables going up into the box
    for (const s of [-1, 1]) box(green, bx - .05, (by - H / 2) / 2, bz + s * (W / 2 - .07), .03, by - H / 2, .06);
    disc(conc, bx + .06, .3, bz, .085, .6); disc(dark, bx + .06, .61, bz, .06, .02);
    for (let i = 0; i < 5; i++) tube(black, [V(bx + .06 + (i - 2) * .012, .6, bz + (i - 2) * .02), V(bx + (i - 2) * .02, .82, bz + (i - 2) * .06), V(bx + (i - 2) * .02, by - H / 2, bz + (i - 2) * .08)], .012);
    // yellow-green earthing strips down the legs into the ground
    for (const x of [x0, x1]) { box(green, x + .082, .95, z + legZ, .012, 1.05, .05); box(green, x + .21, .24, z + legZ, .012, .52, .05).rotation.z = .55; }

    /* ---- door, hinged on one side, with the yellow bay plate outside and the circuit plate inside ---- */
    const door = new THREE.Group(); door.position.set(front, by, bz - W / 2); group.add(door);
    box(boxm, -.012, 0, W / 2, .03, H, W, door);
    for (const dy of [-H / 2 + .02, H / 2 - .02]) box(boxm, .012, dy, W / 2, .03, .03, W, door);
    box(boxm, .012, 0, W - .015, .03, H, .03, door);
    for (const dy of [-.33, 0, .33]) { disc(grey, .005, dy, 0, .022, .12, 'y', door); box(grey, .01, dy, .045, .02, .09, .07, door); }
    for (const dy of [-.02, -.18]) disc(M.chrome, -.04, dy, W - .08, .035, .05, 'x', door);
    const c = document.createElement('canvas'); c.width = 384; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#f2c511'; g.fillRect(0, 0, 384, 256); g.strokeStyle = '#111'; g.lineWidth = 8; g.strokeRect(6, 6, 372, 244);
    g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 66px Arial';
    label.forEach((s, i) => g.fillText(s, 192, 84 + i * 90, 350));
    g.globalAlpha = .5; g.fillStyle = '#9db0aa'; for (let i = 0; i < 60; i++) g.fillRect((i * 97) % 372 + 6, (i * 53) % 236 + 6, 2 + i % 7, 2 + i % 4); // chipped paint
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    const yellowPlate = new THREE.MeshStandardMaterial({ map: t, roughness: .6, metalness: 0 }); yellowPlate.userData.lin = 1;
    const plate = (m, w, h, px, py, pz, ry) => { const o = add(new THREE.PlaneGeometry(w, h), m, door); o.position.set(px, py, pz); o.rotation.y = ry; };
    plate(yellowPlate, .5, .33, -.03, .24, W / 2, -Math.PI / 2);
    box(grey, -.035, -.02, W / 2, .012, .09, .16, door); // small window under the bay plate
    plate(M.plate, .6, .5, .006, .15, W / 2, Math.PI / 2);
    disc(M.lime, .012, .1, W - .1, .035, .01, 'x', door); for (let i = 0; i < 3; i++) box(M.white, .019, .112 - i * .013, W - .1, .004, .004, .045 - i * .012, door);

    merge(door); merge(group);
    const bounds = new THREE.Box3(V(x0 - 1, 0, z - half - .35), V(x1 + .8, top + .25, z + half + .35));
    return { group, box: bounds, door, doorAt: V(bx, by, bz) };
  };
})();

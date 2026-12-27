/* Cable room under the panel hall: a walk-in space modelled on site photographs - white columns and a glossy floor,
   perforated galvanised trays in tiers on black hangers, ribbed power cables on low stands and ramps, riser racks
   under the switchboards, red fire pipes, lights and signs. It is its own scene, so the yard is not affected.
   Positions use the yard's plan coordinates: x east, y up from the cable room floor, z north.
   buildCableRoom(renderer, colors) -> { scene, camera, enter(), leave(), update(dt, load), move } */
(function () {
  const X0 = -21.96, X1 = -5.09, Z0 = 16.04, Z1 = 76.12, H = 5.6, EYE = 2.3;
  const AT = (x, y, z) => new THREE.Vector3(x, y, -z);
  const UP = new THREE.Vector3(0, 1, 0);

  window.buildCableRoom = function (renderer, colors) {
    const scene = new THREE.Scene(), room = new THREE.Group(), aniso = renderer.capabilities.getMaxAnisotropy();
    scene.background = new THREE.Color(0x101214);
    scene.add(room);

    /* ---------- pictures drawn here ---------- */
    const picture = (w, h, draw, repeat) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = aniso;
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    };
    const holes = picture(128, 128, (g) => {
      g.fillStyle = '#c3c7c9'; g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(90,96,100,${Math.random() * .12})`; g.fillRect(Math.random() * 128, Math.random() * 128, 3, 3); }
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; // fully opaque, so the holes are cut right through
      for (let r = 0; r < 4; r++) for (let k = -1; k < 4; k++) { g.beginPath(); g.ellipse(k * 32 + 16 + (r % 2) * 16, r * 32 + 16, 11, 6, 0, 0, 7); g.fill(); }
    }, true);
    const ribs = picture(64, 8, (g) => {
      const fade = g.createLinearGradient(0, 0, 64, 0);
      fade.addColorStop(0, '#1b1b1d'); fade.addColorStop(.5, '#4a4a4e'); fade.addColorStop(1, '#1b1b1d');
      g.fillStyle = fade; g.fillRect(0, 0, 64, 8);
    }, true);

    /* ---------- materials ---------- */
    const mat = (hex, rough, metal, extra) => new THREE.MeshStandardMaterial(Object.assign(
      { color: new THREE.Color(hex).convertSRGBToLinear(), roughness: rough, metalness: metal || 0 }, extra || {}));
    const M = {
      wall: mat(0xd4d7d6, .85), ceiling: mat(0xc6c9c8, .9), column: mat(0xdde0df, .6),
      steel: mat(0x1c1d20, .45, .35), galv: mat(0x9ea5a9, .42, .6),
      tray: mat(0xc4c9cb, .45, .5, { map: holes, alphaTest: .5, side: THREE.DoubleSide }),
      cable: mat(0xffffff, .42, .15, { map: ribs, bumpMap: ribs, bumpScale: .02 }),
      lead: mat(0x1a1a1c, .5, .1), pipe: mat(0x9e1f18, .35, .25), grey: mat(0x9aa0a3, .55, .3),
      lamp: mat(0x111111, .4, 0, { emissive: 0xffffff, emissiveIntensity: 1.5 }),
      sky: mat(0x111111, .4, 0, { emissive: new THREE.Color(.62, .74, .92), emissiveIntensity: 1 }),
      yellow: mat(0xf0c419, .6), black: mat(0x0d0d0e, .7), red: mat(0xb3261e, .35, .2), green: mat(0x1f8a4c, .5),
    };

    /* ---------- shapes: everything of one material is joined into one mesh ---------- */
    const parts = new Map();
    const put = (m, geo) => { const g = geo.index ? geo.toNonIndexed() : geo; if (!parts.has(m)) parts.set(m, []); parts.get(m).push(g); };
    const box = (m, x, y, z, sx, sy, sz) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, -z); put(m, g); };
    const along = (geo, a, b) => {
      const d = b.clone().sub(a);
      geo.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())));
      const c = a.clone().add(b).multiplyScalar(.5); geo.translate(c.x, c.y, c.z); return geo;
    };
    const bar = (m, a, b, s) => put(m, along(new THREE.BoxGeometry(s, a.distanceTo(b), s), a, b));
    const rod = (m, a, b, r) => put(m, along(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10), a, b));
    const ball = (m, p, r) => { const g = new THREE.SphereGeometry(r, 10, 8); g.translate(p.x, p.y, p.z); put(m, g); };
    const flows = [];
    // a ribbed cable through the given [x,y,z] points; with `flow` it also carries moving current dots
    const cable = (pts, r, flow, m) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => AT(p[0], p[1], p[2]))), len = curve.getLength();
      const geo = new THREE.TubeGeometry(curve, Math.max(8, Math.round(len * 4)), r, 10, false), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / .14);
      put(m || M.cable, geo);
      if (flow) flows.push({ curve, len, r, e: flow[0], kv: flow[1] });
    };
    const sign = (x, y, z, turn, w, h, draw) => {
      const t = picture(Math.round(w * 320), Math.round(h * 320), draw);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(0xffffff, .6, 0, { map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .12, side: THREE.DoubleSide }));
      mesh.position.copy(AT(x, y, z)); mesh.rotation.y = turn; room.add(mesh);
    };
    const words = (lines, bg, ink, edge) => (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = edge; g.lineWidth = h * .04; g.strokeRect(h * .05, h * .05, w - h * .1, h - h * .1);
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach((s, i) => { g.font = `600 ${Math.min(h * .72 / lines.length, w * 1.5 / Math.max(s.length, 6))}px Arial`; g.fillText(s, w / 2, h * (i + .5) / lines.length * .82 + h * .09); });
    };
    const caution = (title, lines) => (g, w, h) => {
      g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, w, h); g.fillStyle = '#c62f27'; g.fillRect(h * .05, h * .05, w - h * .1, h * .28);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = `700 ${h * .19}px Arial`; g.fillText('⚠ ' + title, w / 2, h * .2);
      g.fillStyle = '#17181a'; g.font = `700 ${Math.min(h * .15, w * .11)}px Arial`; lines.forEach((s, i) => g.fillText(s, w / 2, h * (.48 + i * .18)));
    };
    const danger = (kv) => (g, w, h) => {
      g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, w, h); g.fillStyle = '#f5c518';
      g.beginPath(); g.moveTo(w / 2, h * .07); g.lineTo(w * .78, h * .46); g.lineTo(w * .22, h * .46); g.closePath(); g.fill();
      g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * .27}px Arial`; g.fillText('⚡', w / 2, h * .32);
      g.font = `700 ${h * .15}px Arial`; g.fillText(kv, w / 2, h * .62); g.fillText('LIVE CABLE', w / 2, h * .82);
    };

    /* ---------- shell: walls, ceiling, beams, windows, door ---------- */
    const W = X1 - X0, L = Z1 - Z0, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
    box(M.wall, X0 - .1, H / 2, cz, .2, H, L); box(M.wall, X1 + .1, H / 2, cz, .2, H, L);
    box(M.wall, cx, H / 2, Z0 - .1, W, H, .2); box(M.wall, cx, H / 2, Z1 + .1, W, H, .2);
    box(M.ceiling, cx, H + .1, cz, W, .2, L);
    const COLX = [-17.2, -10.2], COLZ = [22, 30, 38, 46, 54, 62, 70], AISLE = -13.7;
    for (const z of COLZ) { box(M.ceiling, cx, H - .22, z, W, .44, .45); for (const x of COLX) box(M.column, x, H / 2, z, .65, H, .65); }
    for (const x of COLX) box(M.ceiling, x, H - .17, cz, .4, .34, L);
    for (let z = 26; z < 70; z += 8) for (const x of [AISLE, -7.4, -19.6]) {
      box(M.grey, x, H - .07, z, .42, .1, 2.3); box(M.lamp, x, H - .15, z, .22, .06, 2.15);
    }
    for (let z = 26; z < 72; z += 8) { // high windows along the east wall
      box(M.sky, X1 - .02, 4.55, z, .04, .75, 2.6);
      for (const dz of [-1.32, 0, 1.32]) box(M.grey, X1 - .06, 4.55, z + dz, .06, .85, .07);
      for (const dy of [-.42, .42]) box(M.grey, X1 - .06, 4.55 + dy, z, .06, .07, 2.7);
    }
    box(M.grey, AISLE, 1.45, Z1 - .04, 1.9, 2.9, .06); box(M.steel, AISLE, 1.4, Z1 - .09, 1.6, 2.75, .05);
    sign(AISLE, 3.25, Z1 - .14, 0, 1.1, .4, words(['EXIT ➜'], '#1f8a4c', '#ffffff', '#ffffff'));

    /* ---------- cable trays in tiers on black hangers ---------- */
    const trayZ = (x, y, za, zb, w) => {
      const len = zb - za, g = new THREE.PlaneGeometry(w, len), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / .42, uv.getY(i) * len / .42);
      g.rotateX(-Math.PI / 2); g.translate(x, y, -(za + zb) / 2); put(M.tray, g);
      for (const s of [-1, 1]) {
        box(M.galv, x + s * w / 2, y + .07, (za + zb) / 2, .05, .15, len);
        for (let z = za + 3; z < zb; z += 6) box(M.grey, x + s * (w / 2 + .03), y + .07, z, .02, .11, .34);
      }
      for (let z = za + .6; z < zb; z += 3) box(M.steel, x, y - .06, z, w + .42, .1, .09);
    };
    const trayX = (y, z, xa, xb, w) => {
      const len = xb - xa, g = new THREE.PlaneGeometry(len, w), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / .42, uv.getY(i) * w / .42);
      g.rotateX(-Math.PI / 2); g.translate((xa + xb) / 2, y, -z); put(M.tray, g);
      for (const s of [-1, 1]) box(M.galv, (xa + xb) / 2, y + .07, z + s * w / 2, len, .15, .05);
      for (let x = xa + .5; x < xb; x += 2.6) box(M.steel, x, y - .06, z, .09, .1, w + .42);
    };
    const bands = [[-8.1, 1.4, [4.85, 4.1, 3.35]], [-19, 1.4, [4.85, 4.1, 3.35]], [-12.2, 1.15, [4.9, 4.3]]];
    for (const [x, w, tiers] of bands) {
      for (const y of tiers) trayZ(x, y, 18, 73, w);
      for (let z = 18.6; z < 73; z += 3) for (const s of [-1, 1]) {
        const px = x + s * (w / 2 + .17);
        box(M.steel, px, (H + tiers[tiers.length - 1] - .2) / 2, z, .1, H - tiers[tiers.length - 1] + .2, .1);
      }
      for (const [i, y] of tiers.entries()) for (const [n, dx] of [-.36, -.12, .14, .38].entries()) // small cables lying in the trays
        if ((n + i) % 3 !== 2) cable([[x + dx, y + .05, 18.2], [x + dx * .8, y + .05, 34], [x + dx, y + .05, 52], [x + dx * .9, y + .05, 72.8]], .035, null, M.lead);
    }
    for (const z of [34.2, 58.2]) { trayX(4.55, z, X0 + 1, X1 - 1, 1.1); trayX(3.85, z + .1, X0 + 1, -9.2, .9); }

    /* ---------- red fire pipes ---------- */
    const pipe = (pts, r) => pts.slice(1).forEach((p, i) => { rod(M.pipe, AT(...pts[i]), AT(...p), r); ball(M.pipe, AT(...p), r * 1.35); });
    for (const [x, y] of [[-15.9, 3.12], [-11.2, 3.18]]) {
      pipe([[x, y, Z0 + .2], [x, y, Z1 - .2]], .065);
      for (let z = 24; z < 74; z += 6) { pipe([[x, y, z], [x, y + .75, z]], .038); ball(M.galv, AT(x, y + .85, z), .06); rod(M.grey, AT(x, y, z + 3), AT(x, H, z + 3), .012); }
    }
    for (const z of [26, 42.5, 66]) {
      pipe([[X0 + .2, 2.98, z], [X1 - .2, 2.98, z]], .075);
      pipe([[-7, 2.98, z], [-7, 3.9, z], [-6.2, 3.9, z], [-6.2, H, z]], .05);
    }
    for (const x of [AISLE - .8, -20.4]) for (let z = 20; z < 74; z += 9) rod(M.grey, AT(x, H - .05, z), AT(x, H - .05, z + 9), .025); // conduits on the ceiling

    /* ---------- cable stands, floor runs and the ramps at the south end ---------- */
    const stand = (x, z, w, h) => {
      for (const s of [-1, 1]) { box(M.steel, x + s * w / 2, h / 2, z, .09, h, .09); box(M.grey, x + s * w / 2, .012, z, .24, .024, .24); }
      box(M.steel, x, h, z, w + .09, .09, .09);
    };
    const run = (x, sway, flowId, kv, tail) => {
      [-.3, 0, .3].forEach((dx, i) => {
        const pts = [[x + dx, 5.15, 16.3], [x + dx, 4.3, 19.5], [x + dx, 2.3, 24.5], [x + dx, .72, 29.5], [x + dx, .56, 33]];
        for (let z = 40; z <= 62; z += 7) pts.push([x + dx + sway * Math.sin((z - 33) / 9), .56, z]);
        pts.push(...tail.map((p) => [p[0] + dx * .8, p[1], p[2] + dx * .5]));
        cable(pts, .1, i === 1 ? [flowId, kv] : null);
      });
      for (let z = 33.5; z < 66; z += 3.4) stand(x + sway * Math.sin((z - 33) / 9), z, 1.05, .42);
      // sloped black ladder under the ramp
      for (const dx of [-.55, .55]) bar(M.steel, AT(x + dx, .42, 31.5), AT(x + dx, 4.75, 17.3), .1);
      for (let i = 0; i <= 6; i++) {
        const z = 31.5 - i * 2.2, y = .42 + (31.5 - z) / 14.2 * 4.33;
        box(M.steel, x, y - .05, z, 1.2, .08, .08);
        for (const dx of [-.55, .55]) box(M.steel, x + dx, y / 2, z, .09, y, .09);
      }
    };
    run(-15.45, .35, 'T2-LV', '33', [[-15.2, .56, 68], [-16.4, .9, 71], [-17.6, 3.2, 72.6], [-18.4, 4.9, 73.2]]);
    run(-12.0, -.28, 'T2-LV', '33', [[-11.6, .56, 67], [-10.2, .75, 68.6], [-8.8, 2.4, 68.9], [-8.3, 4.95, 69]]);
    sign(-15.45, 2.1, 29.3, Math.PI, .75, .95, danger('33 kV'));
    sign(-12, 2.1, 29.3, Math.PI, .75, .95, danger('33 kV'));
    sign(-14.6, .42, 36, Math.PI, .5, .62, danger('33 kV'));

    /* ---------- riser racks under the switchboards ---------- */
    // side: +1 east wall (33 kV boards above), -1 west wall (11 kV board above); cables drop, sweep and run along z
    const riser = (side, z, label, flowId, kv, count, r) => {
      const xr = side > 0 ? -7.55 : -19.65, face = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      for (const dz of [0, 2.1, 4.2]) { box(M.steel, xr, H / 2, z + dz, .15, H, .15); box(M.grey, xr, .012, z + dz, .32, .024, .32); }
      for (const y of [2.55, 3.05]) box(M.steel, xr - side * .1, y, z + 2.1, .08, .15, 4.3);
      for (const y of [.36, 1.55]) box(M.steel, xr + side * .3, y, z + 2.1, .5, .08, 4.3);
      const tg = new THREE.PlaneGeometry(.55, 3.9), uv = tg.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.3, uv.getY(i) * 9);
      tg.rotateX(-Math.PI / 2); tg.translate(xr + side * .3, .42, -(z + 2.05)); put(M.tray, tg);
      for (const dy of [.42, .6]) box(M.galv, xr + side * .55, dy, z + 2.05, .04, .06, 3.9);
      for (let i = 0; i < count; i++) {
        const x = xr + side * (.18 + (i % 2) * .2), t = i / Math.max(1, count - 1), dz = 2.55 + t * 1.35, low = .5 + (i % 3) * .07;
        cable([[x, H, z + dz], [x, 3.3, z + dz], [x, 1.55 - t * .25, z + dz - .05], [x, low + .22, z + dz - .65], [x, low, z + dz - 1.4], [x, low, z + .05]], r, i === 0 ? [flowId, kv] : null);
        for (const y of [2.55, 3.05]) box(M.galv, x, y, z + dz, r * 2.5, .07, r * 2.5);
        box(i % 3 === 0 ? M.red : i % 3 === 1 ? M.yellow : M.sky, x, 3.55, z + dz, r * 2.3, .12, r * 2.3);
      }
      sign(xr - side * .19, 2.62, z + 1.15, face, 1.25, .8, words(label, '#43337e', '#ffffff', '#ffffff'));
    };
    [[39.3, ['33 kV O/G', 'T3 Source'], 'T3-HV'], [44, ['33 kV O/G', 'T4 Source'], 'T4-HV'], [48.7, ['33 kV GIS-1', 'Outgoing'], 'T3-HV'],
      [53.4, ['33 kV GIS-2', 'I/C'], 'T2-LV'], [58.1, ['33 kV I/C', 'from T2'], 'T2-LV'], [62.8, ['33 kV GIS-2', 'Bus section'], 'T2-LV']]
      .forEach(([z, label, e]) => riser(1, z, label, e, '33', 6, .065));
    [[41.5, ['11 kV I/C', 'from T3'], 'Q1'], [47.5, ['11 kV O/G', 'Feeder Q1'], 'Q1'], [53.5, ['11 kV O/G', 'Feeder Q2'], 'Q2'], [59.5, ['11 kV O/G', 'Feeder Q3'], 'Q3']]
      .forEach(([z, label, e]) => riser(-1, z, label, e, '11', 5, .055));
    sign(-7.66, 1.95, 52.4, -Math.PI / 2, 1, .7, caution('CAUTION', ['LOW OVERHEAD', 'CLEARANCE']));
    const tape = picture(512, 40, (g) => {
      g.fillStyle = '#f3f3f1'; g.fillRect(0, 0, 512, 40); g.fillStyle = '#c62f27'; g.font = '700 26px Arial'; g.textBaseline = 'middle';
      for (let x = 8; x < 512; x += 128) g.fillText('DANGER //', x, 21);
    });
    for (const y of [.85, 1.15, 1.45]) for (let z = 40; z < 45; z += 2.4) sign(-19.28, y - (z % 4.8 > 2 ? .06 : 0), z + 1.1, Math.PI / 2, 2.4, .1, (g, w, h) => g.drawImage(tape.image, 0, 0, w, h));

    /* ---------- on the columns and floor ---------- */
    const floorTape = picture(64, 16, (g) => { g.fillStyle = '#f0c419'; g.fillRect(0, 0, 64, 16); g.fillStyle = '#141414'; for (let x = -16; x < 64; x += 32) { g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 16, 0); g.lineTo(x + 32, 0); g.lineTo(x + 16, 16); g.fill(); } }, true);
    const tapeMat = mat(0xffffff, .6, 0, { map: floorTape });
    for (const z of [38, 54, 70]) for (const x of COLX) for (const s of [-1, 1]) {
      for (const [w, d, px, pz] of [[1.5, .1, x, z + s * .72], [.1, 1.5, x + s * .72, z]]) {
        const g = new THREE.BoxGeometry(w, .008, d), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 4);
        g.translate(px, .006, -pz); put(tapeMat, g);
      }
    }
    const board = (g, w, h) => {
      g.fillStyle = '#1c2452'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 ${w * .11}px Arial`; g.fillText('SAFETY FIRST', w / 2, h * .17);
      g.font = `${w * .065}px Arial`; g.fillText('Wear PPE • No smoking', w / 2, h * .3);
      g.strokeStyle = '#fff'; g.lineWidth = w * .012;
      for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(w * (.2 + k * .2), h * (.52 + r * .24), w * .07, 0, 7); g.stroke(); }
    };
    sign(-10.2, 2.1, 62.34, Math.PI, .55, .75, board); sign(-17.2, 2.1, 54.34, Math.PI, .55, .75, board);
    // fire extinguishers: rounded red cylinder on a black foot, brass valve with gauge, two levers, hose and nozzle.
    // Built facing north; on the viewer's left is +x.
    const gloss = mat(0xb3100d, .22, .15), plastic = mat(0x141416, .34, .1), brass = mat(0xc49a45, .3, .8), chrome = mat(0xc9cdd0, .28, .75), dial = mat(0xf4f4ef, .5);
    const label = picture(256, 512, (g, w, h) => {
      g.fillStyle = '#9c1512'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#17171a'; g.fillRect(14, 18, w - 28, 66); g.textAlign = 'center'; g.fillStyle = '#fff';
      g.font = '700 25px Arial'; g.fillText('FIRE EXTINGUISHER', w / 2, 50); g.font = '17px Arial'; g.fillText('ABC DRY POWDER  6 kg', w / 2, 74);
      g.textAlign = 'left'; g.font = '700 17px Arial';
      ['1  PULL THE PIN', '2  AIM AT THE BASE', '3  SQUEEZE HANDLE', '4  SWEEP SIDE TO SIDE'].forEach((t, i) => g.fillText(t, 20, 124 + i * 32));
      ['A', 'B', 'C'].forEach((t, i) => { const x = 22 + i * 76; g.fillStyle = '#f4f4ef'; g.fillRect(x, 252, 60, 60); g.fillStyle = '#17171a'; g.font = '700 38px Arial'; g.fillText(t, x + 17, 296); });
      g.fillStyle = '#f0c419'; g.fillRect(14, 334, w - 28, 34); g.fillStyle = '#17171a'; g.font = '700 16px Arial'; g.fillText('SAFE ON LIVE EQUIPMENT', 24, 357);
      g.fillStyle = '#f3d9d8'; for (let y = 392; y < 486; y += 13) g.fillRect(20, y, 150 + (y * 7) % 66, 4);
    });
    const labelMat = mat(0xffffff, .32, .05, { map: label });
    const extinguisher = (x, z) => {
      const add = (m, geo, px, py, pz) => { geo.translate(x + px, py, -z + pz); put(m, geo); };
      const cyl = (m, r1, r2, h, px, py, pz) => add(m, new THREE.CylinderGeometry(r1, r2, h, 24), px, py, pz);
      const link = (m, a, b, w, t) => { // a flat lever from a to b, in the x-y plane
        const g = new THREE.BoxGeometry(Math.hypot(b[0] - a[0], b[1] - a[1]), t, w); g.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0]));
        add(m, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
      };
      add(gloss, new THREE.LatheGeometry([[0, .03], [.14, .03], [.15, .06], [.15, .85], [.143, .905], [.118, .955], [.082, .99], [.046, 1.008], [0, 1.01]].map((p) => new THREE.Vector2(p[0], p[1])), 32), 0, 0, 0);
      cyl(plastic, .157, .157, .2, 0, .1, 0); // foot
      cyl(chrome, .05, .05, .025, 0, 1.015, 0); cyl(brass, .036, .044, .085, 0, 1.065, 0); cyl(brass, .024, .024, .05, 0, 1.12, 0);
      const ring = new THREE.CylinderGeometry(.04, .04, .032, 24); ring.rotateX(Math.PI / 2); add(brass, ring, 0, 1.062, -.052);
      const face = new THREE.CircleGeometry(.032, 24); face.rotateY(Math.PI); add(dial, face, 0, 1.062, -.069);
      add(M.green, new THREE.BoxGeometry(.024, .008, .002), -.004, 1.078, -.07); add(plastic, new THREE.BoxGeometry(.004, .028, .002), 0, 1.07, -.0705);
      link(gloss, [-.01, 1.11], [-.2, 1.085], .045, .022); link(plastic, [-.015, 1.098], [-.12, 1.083], .038, .014); // carry handle
      link(chrome, [.02, 1.14], [-.09, 1.175], .04, .016); link(chrome, [-.085, 1.173], [-.215, 1.215], .04, .016); // squeeze lever
      add(M.yellow, new THREE.TorusGeometry(.022, .006, 8, 18), .045, 1.135, -.05); // safety pin
      const hose = new THREE.CatmullRomCurve3([[.035, 1.06, 0], [.14, 1.11, 0], [.25, 1.07, -.01], [.31, .86, -.02], [.285, .56, -.03], [.225, .37, -.025], [.205, .29, -.02]].map((p) => new THREE.Vector3(x + p[0], p[1], -z + p[2])));
      put(plastic, new THREE.TubeGeometry(hose, 60, .021, 12, false));
      cyl(brass, .027, .027, .07, .205, .265, -.02); cyl(plastic, .03, .045, .11, .205, .175, -.02); // nozzle
      add(plastic, new THREE.BoxGeometry(.1, .09, .07), .18, .16, -.01); // hose clip on the foot
      const wrap = new THREE.CylinderGeometry(.1515, .1515, .56, 24, 1, true, Math.PI - .95, 1.9); add(labelMat, wrap, 0, .53, 0);
    };
    for (const [x, z] of [[-10.2, 70], [-17.2, 46]]) {
      extinguisher(x, z + .52);
      sign(x, 1.55, z + .34, Math.PI, .34, .34, words(['FIRE'], '#c62f27', '#ffffff', '#ffffff'));
    }
    box(M.grey, -10.2, 1.55, 54.4, .42, .5, .16); rod(M.red, AT(-10.2, 1.55, 54.49), AT(-10.2, 1.55, 54.56), .12); rod(M.lead, AT(-10.2, 1.8, 54.36), AT(-10.2, H, 54.36), .03);

    /* ---------- join, floor, reflections, lights ---------- */
    for (const [m, list] of parts) {
      const geo = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const all = new Float32Array(list.reduce((n, g) => n + g.attributes.position.count * size, 0));
        let at = 0; for (const g of list) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
        geo.setAttribute(name, new THREE.BufferAttribute(all, size));
      }
      room.add(new THREE.Mesh(geo, m));
    }
    scene.add(new THREE.HemisphereLight(0xffffff, 0x80858a, .42));
    for (const [x, z] of [[AISLE, 24], [AISLE, 42], [AISLE, 58], [AISLE, 72], [-7, 50], [-19.5, 50]]) {
      const lamp = new THREE.PointLight(0xf4f7ff, .34, 24, 1.6); lamp.position.copy(AT(x, 3.0, z)); scene.add(lamp);
    }
    // surroundings for the reflections on steel, cables and floor: the room itself, seen from its middle
    const pm = new THREE.PMREMGenerator(renderer);
    scene.position.set(-AISLE, -EYE, (Z0 + Z1) / 2); scene.updateMatrixWorld(true);
    scene.environment = pm.fromScene(scene, .03, .1, 100).texture; pm.dispose();
    scene.position.set(0, 0, 0);
    // a mirrored copy under a see-through floor gives the glossy painted look
    const mirror = room.clone(); mirror.scale.y = -1; scene.add(mirror);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, L), mat(0xaab1b0, .2, 0, { transparent: true, opacity: .86 }));
    floor.rotation.x = -Math.PI / 2; floor.position.copy(AT(cx, 0, cz)); scene.add(floor);

    /* ---------- current dots ---------- */
    let count = 0; for (const f of flows) { f.n = Math.max(2, Math.round(f.len / 1.5)); f.at = count; count += f.n; f.ph = Math.random(); }
    const dotPos = new Float32Array(count * 3), dotCol = new Float32Array(count * 3), dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3)); dotGeo.setAttribute('color', new THREE.BufferAttribute(dotCol, 3));
    const glow = picture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#ffffff'); r.addColorStop(.4, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    const dots = new THREE.Points(dotGeo, new THREE.PointsMaterial({ size: .2, map: glow, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
    dots.frustumCulled = false; scene.add(dots);
    const tone = new THREE.Color(), spot = new THREE.Vector3();

    /* ---------- walking ---------- */
    const camera = new THREE.PerspectiveCamera(68, 1, .1, 200), move = { fwd: 0, side: 0, turn: 0 }, keys = {};
    camera.rotation.order = 'YXZ';
    let yaw = Math.PI, pitch = -.04, drag = null, on = false;
    const canvas = renderer.domElement;
    const step = (fwd, side) => {
      const p = camera.position;
      p.x += -Math.sin(yaw) * fwd + Math.cos(yaw) * side;
      p.z += -Math.cos(yaw) * fwd - Math.sin(yaw) * side;
      p.x = Math.min(X1 - .9, Math.max(X0 + .9, p.x)); p.z = Math.min(-Z0 - .8, Math.max(-Z1 + .8, p.z));
      for (const x of COLX) for (const z of COLZ) { // keep out of the columns
        const dx = p.x - x, dz = p.z + z, m = .62;
        if (Math.abs(dx) < m && Math.abs(dz) < m) { if (Math.abs(dx) > Math.abs(dz)) p.x = x + Math.sign(dx || 1) * m; else p.z = -z + Math.sign(dz || 1) * m; }
      }
    };
    const KEY = { KeyW: ['fwd', 1], ArrowUp: ['fwd', 1], KeyS: ['fwd', -1], ArrowDown: ['fwd', -1], KeyA: ['side', -1], KeyD: ['side', 1], ArrowLeft: ['turn', 1], ArrowRight: ['turn', -1] };
    addEventListener('keydown', (e) => { if (on && KEY[e.code] && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { keys[e.code] = 1; e.preventDefault(); } });
    addEventListener('keyup', (e) => { delete keys[e.code]; });
    addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
    canvas.addEventListener('pointerdown', (e) => { if (on) { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); } });
    canvas.addEventListener('pointermove', (e) => {
      if (!on || !drag) return;
      yaw += (e.clientX - drag[0]) * .0042; pitch = Math.max(-1.1, Math.min(1.1, pitch + (e.clientY - drag[1]) * .0042));
      drag = [e.clientX, e.clientY];
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { drag = null; });
    canvas.addEventListener('wheel', (e) => { if (on) { e.preventDefault(); step(e.deltaY < 0 ? 1.1 : -1.1, 0); } }, { passive: false });

    return {
      scene, camera, move,
      enter() { on = true; camera.position.copy(AT(AISLE, EYE, 72.5)); yaw = Math.PI; pitch = -.04; },
      leave() { on = false; drag = null; move.fwd = move.side = move.turn = 0; for (const k in keys) delete keys[k]; },
      // load(element) -> loading of that circuit, or -1 when it is dead
      update(dt, flowDt, load) {
        const go = { fwd: move.fwd, side: move.side, turn: move.turn };
        for (const k in keys) go[KEY[k][0]] += KEY[k][1];
        yaw += go.turn * dt * 1.7;
        step(go.fwd * dt * 5, go.side * dt * 4);
        camera.rotation.set(pitch, yaw, 0);
        const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
        if (camera.aspect !== aspect) { camera.aspect = aspect; camera.fov = aspect < 1 ? 82 : 68; camera.updateProjectionMatrix(); }
        for (const f of flows) {
          const k = load(f.e); if (k >= 0) f.ph = (f.ph + flowDt * (1.4 + 5 * k) / f.len) % 1;
          tone.set(k >= 0 ? colors[f.kv] : '#000000').convertSRGBToLinear();
          for (let i = 0; i < f.n; i++) {
            f.curve.getPointAt((i / f.n + f.ph) % 1, spot);
            const o = (f.at + i) * 3;
            dotPos[o] = spot.x; dotPos[o + 1] = k >= 0 ? spot.y + f.r + .03 : -999; dotPos[o + 2] = spot.z;
            dotCol[o] = tone.r; dotCol[o + 1] = tone.g; dotCol[o + 2] = tone.b;
          }
        }
        dotGeo.attributes.position.needsUpdate = dotGeo.attributes.color.needsUpdate = true;
      },
    };
  };
})();

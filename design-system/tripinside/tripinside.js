/**
 * TripInside Mark — adopted from globetrotter/public/favicon.svg.
 * Object: a rounded atlas plinth supporting a hovering teardrop map-pin portal,
 * an interior geodesic route arc with start dot, and a destination beacon puck.
 * Moving the pointer sweeps focus along the origin -> arc -> beacon path,
 * lifting the chosen element while keeping hit-testing on the fixed ground plane.
 */
const {
  Cam, clamp, facing, fit, open, poly, prism, proj, ringAt, rrect, run, hull, seg,
  spring, stepS, unproj, disposer, flatDot, mk, place, pointer, put, reflect, register, solid,
} = HL;

const HALF = 44, TILE_R = 20, TILE_H = 8, PIN_R = 21, ARC_PTS = 18;
const ORIG_XY = [-14, 10], BEAC_XY = [16, -15];

function pinRing(steps) {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2, base = Math.sin(a) * PIN_R;
    return {
      u: Math.cos(a) * PIN_R,
      v: base > 0 ? base * 1.18 + Math.pow(base / PIN_R, 2) * 10 : base * 0.92,
      nu: Math.cos(a), nv: Math.sin(a),
    };
  });
}

function discRing(cx, cy, r, steps) {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return { u: cx + Math.cos(a) * r, v: cy + Math.sin(a) * r, nu: Math.cos(a), nv: Math.sin(a) };
  });
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let liftMax = value;

  // Fitted to the most extreme lift pose so nothing leaves 400 x 320 at slider=1
  const C = Cam(45, 0.5, 2.38);
  fit(C, [
    [-HALF, -HALF, 0], [HALF, HALF, 0],
    [-HALF, HALF, 0], [HALF, -HALF, 0],
    [0, 0, TILE_H + 56],
  ], 200, 178);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);

  // 1. Reflection & base rounded app-icon plinth
  const baseOuter = rrect(-HALF, -HALF, HALF, HALF, TILE_R, 10);
  const baseInner = rrect(-HALF + 2.4, -HALF + 2.4, HALF - 2.4, HALF - 2.4, TILE_R - 2.4, 10);
  reflect(svg, g, P, front, baseOuter, 0, 12);

  const plinth = solid(g);
  put(plinth, prism(P, front, baseOuter, baseInner, 0, TILE_H));

  // Subtle recessed inner guide track on plinth top
  const guideDot = flatDot(g, C, 2.2, "dot off");
  place(guideDot, P(ORIG_XY[0], ORIG_XY[1], TILE_H + 0.1));
  const destGuideDot = flatDot(g, C, 2.2, "dot off");
  place(destGuideDot, P(BEAC_XY[0], BEAC_XY[1], TILE_H + 0.1));

  // Dashed vertical drop lines behind elevated solids (rule 06: honesty)
  const dropOrig = mk("path", { class: "nf dash lo" }, g);
  const dropBeac = mk("path", { class: "nf dash lo" }, g);

  // 2. Elevated teardrop map-pin portal slab
  const pinOuter = pinRing(28);
  const pinInner = pinOuter.map((q) => ({ u: q.u * 0.78, v: q.v * 0.78, nu: q.nu, nv: q.nv }));
  const pinSolid = solid(g);

  // Sweeping geodesic route arc carved on top of the pin face
  const arcPath = mk("path", { class: "nf" }, g);
  const arcSub = mk("path", { class: "nf lo" }, g);
  const startDot = mk("circle", { r: 2.6, class: "dot m" }, g);

  // 3. Elevated destination beacon puck (rest highlight starts here, rule 04/05)
  const beacOuter = discRing(BEAC_XY[0], BEAC_XY[1], 8.2, 20);
  const beacInner = discRing(BEAC_XY[0], BEAC_XY[1], 6.0, 20);
  const beacSolid = solid(g);
  const beacCore = mk("circle", { r: 2.2, class: "dot" }, g);

  // Springs (continuous clock, k 100 / c 18 / m 1)
  const pinZ = spring(14);
  const beacZ = spring(26);
  const arcProg = spring(1);

  let zone = "rest";
  let lastDraw = "";

  function draw() {
    const pz = pinZ.x;
    const bz = beacZ.x;
    const key = `${pz.toFixed(2)}:${bz.toFixed(2)}:${arcProg.x.toFixed(2)}`;
    if (key === lastDraw) return;
    lastDraw = key;

    // Teardrop portal slab
    const pSil = poly(hull(ringAt(P, pinOuter, pz).concat(ringAt(P, pinOuter, pz + 4.5))));
    const pCr = open(ringAt(P, run(pinInner, front), pz + 4.5));
    put(pinSolid, { sil: pSil, crease: pCr });

    // Route arc points across the top face of the portal
    const zTop = pz + 4.7;
    const pts = [];
    const subPts = [];
    for (let i = 0; i <= ARC_PTS; i++) {
      const t = i / ARC_PTS;
      const u = (1 - t) * (1 - t) * ORIG_XY[0] + 2 * (1 - t) * t * -3 + t * t * BEAC_XY[0];
      const v = (1 - t) * (1 - t) * ORIG_XY[1] + 2 * (1 - t) * t * -14 + t * t * BEAC_XY[1];
      pts.push(P(u, v, zTop + Math.sin(t * Math.PI) * (arcProg.x * 5)));
      subPts.push(P(u + 4.5, v + 5.5, zTop));
    }
    arcPath.setAttribute("d", open(pts));
    arcSub.setAttribute("d", open(subPts));
    place(startDot, P(ORIG_XY[0], ORIG_XY[1], zTop));

    // Drop guides (behind beacon puck)
    dropOrig.setAttribute("d", seg(P(ORIG_XY[0], ORIG_XY[1], TILE_H), P(ORIG_XY[0], ORIG_XY[1], pz)));
    dropBeac.setAttribute("d", seg(P(BEAC_XY[0], BEAC_XY[1], TILE_H), P(BEAC_XY[0], BEAC_XY[1], bz)));

    // Destination beacon puck
    put(beacSolid, prism(P, front, beacOuter, beacInner, bz, bz + 5.5));
    place(beacCore, P(BEAC_XY[0], BEAC_XY[1], bz + 5.6));
  }

  function applyZone(next) {
    if (next === zone) return;
    zone = next;
    if (next === "origin") { pinZ.t = 14 + liftMax * 0.45; beacZ.t = 24; arcProg.t = 0.6; }
    else if (next === "arc") { pinZ.t = 14 + liftMax * 0.8; beacZ.t = 26 + liftMax * 0.45; arcProg.t = 1.6; }
    else if (next === "beacon") { pinZ.t = 16; beacZ.t = 26 + liftMax; arcProg.t = 1.15; }
    else { pinZ.t = 14; beacZ.t = 26; arcProg.t = 1; }

    // Rule 04: one bright stroke highlight at a time
    plinth.sil.classList.toggle("hi", false);
    pinSolid.sil.classList.toggle("hi", next === "origin" || next === "arc");
    arcPath.classList.toggle("hi", next === "arc");
    beacSolid.sil.classList.toggle("hi", next === "beacon" || next === "rest");
    startDot.classList.toggle("m", next !== "origin");
    beacCore.classList.toggle("off", next !== "beacon" && next !== "rest");

    read.textContent = next;
    B.wake();
  }

  // Register frame loop before initial highlight call
  const B = register(stage, (dt) => {
    const m1 = stepS(pinZ, dt);
    const m2 = stepS(beacZ, dt);
    const m3 = stepS(arcProg, dt);
    draw();
    return m1 || m2 || m3;
  });
  bag.add(B.unregister);

  // Initial rest draw & highlight
  beacSolid.sil.classList.add("hi");
  read.textContent = "rest";
  draw();

  // Rule 01: Hit-test on fixed ground plane z=0
  function hit(p) {
    const [wx, wy] = unproj(C, p[0], p[1], 0);
    if (Math.abs(wx) > HALF + 8 || Math.abs(wy) > HALF + 8) return "rest";
    const dBeac = Math.hypot(wx - BEAC_XY[0], wy - BEAC_XY[1]);
    const dOrig = Math.hypot(wx - ORIG_XY[0], wy - ORIG_XY[1]);
    if (dBeac < 20) return "beacon";
    if (dOrig < 19) return "origin";
    return "arc";
  }

  bag.add(pointer(stage, {
    move: (p) => applyZone(hit(p)),
    leave: () => applyZone("rest"),
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { liftMax = clamp(v, 4, 34); if (zone !== "rest") applyZone(zone); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "tripinside",
  means: "Rounded atlas plinth, hovering map-pin portal, geodesic arc, and destination beacon puck answering the pointer.",
  rules: [1, 3, 4, 5, 6, 8, 9, 10],
  range: [6, 18, 28],
  tour: [[180, 178], [202, 146], [234, 126], null],
  mount,
});

/**
 * Compass — a rounded isometric compass bezel with 12 bearing dots and a
 * floating double-ended needle. Moving the pointer rotates the needle toward
 * the bearing on the fixed ground plane and lifts the hub; leaving returns
 * gently to a composed rest bearing of 032 deg.
 */
const {
  Cam, clamp, facing, fit, open, poly, prism, proj, ringAt, run, hull, seg,
  spring, stepS, unproj, disposer, flatDot, mk, place, pointer, put, reflect, register, solid,
} = HL;

const R_OUT = 42, R_IN = 35, BASE_H = 10, NEEDLE_L = 29, NEEDLE_W = 5.2, REST_ANG = -0.98;

function discRing(r, steps) {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return { u: Math.cos(a) * r, v: Math.sin(a) * r, nu: Math.cos(a), nv: Math.sin(a) };
  });
}

function compassLabel(rad) {
  let deg = Math.round(((rad * 180) / Math.PI + 90 + 360) % 360);
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const d = dirs[Math.round(deg / 45) % 8];
  return `${String(deg).padStart(3, "0")}° ${d}`;
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let liftMax = value;

  const C = Cam(45, 0.5, 3.05);
  fit(C, [
    [-R_OUT, -R_OUT, 0], [R_OUT, R_OUT, 0],
    [-R_OUT, R_OUT, 0], [R_OUT, -R_OUT, 0],
    [0, 0, BASE_H + 30],
  ], 200, 178);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);
  const outer = discRing(R_OUT, 36);
  const inner = discRing(R_IN, 36);
  const well = discRing(R_IN - 2.6, 36);

  reflect(svg, g, P, front, outer, 0, 11);

  // Outer bezel solid + recessed inner dial ring
  const bezel = solid(g);
  put(bezel, prism(P, front, outer, inner, 0, BASE_H));
  mk("path", { d: poly(ringAt(P, well, BASE_H + 0.1)), class: "nf lo" }, g);

  // 12 bearing dots round the dial (cardinals slightly brighter)
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const isCard = i % 3 === 0;
    const dot = flatDot(g, C, isCard ? 1.9 : 1.2, isCard ? "dot m" : "dot off");
    place(dot, P(Math.cos(a) * (R_IN - 6), Math.sin(a) * (R_IN - 6), BASE_H + 0.2));
    return dot;
  });

  // Fixed north notch mark (rule 05: tells the eye where to start at rest)
  const northTick = mk("path", {
    d: seg(P(0, -(R_IN - 2), BASE_H + 0.25), P(0, -(R_IN - 9.5), BASE_H + 0.25)),
    class: "nf lo",
  }, g);

  // Dashed drop line under floating hub
  const drop = mk("path", { class: "nf dash lo" }, g);

  // Pivoting compass needle (south dim half + north bright half)
  const southBlade = mk("path", { class: "lo" }, g);
  const northBlade = mk("path", { class: "sil hi" }, g);
  const hubRing = discRing(4.2, 16);
  const hubInner = discRing(2.6, 16);
  const hub = solid(g);
  const hubPin = mk("circle", { r: 1.5, class: "dot" }, g);

  const ang = spring(REST_ANG, { k: 100, c: 18, m: 1 });
  const nz = spring(6);
  let active = false;
  let lastDraw = "";

  function draw() {
    const a = ang.x, z = BASE_H + nz.x;
    const key = `${a.toFixed(3)}:${z.toFixed(2)}`;
    if (key === lastDraw) return;
    lastDraw = key;

    const ca = Math.cos(a), sa = Math.sin(a);
    const nx = -sa, ny = ca;

    const nTip = P(ca * NEEDLE_L, sa * NEEDLE_L, z + 1.2);
    const sTip = P(-ca * NEEDLE_L, -sa * NEEDLE_L, z + 1.2);
    const left = P(nx * NEEDLE_W, ny * NEEDLE_W, z);
    const right = P(-nx * NEEDLE_W, -ny * NEEDLE_W, z);

    southBlade.setAttribute("d", poly([left, sTip, right]));
    northBlade.setAttribute("d", poly([left, nTip, right]));
    drop.setAttribute("d", seg(P(0, 0, BASE_H), P(0, 0, z)));

    put(hub, prism(P, front, hubRing, hubInner, z - 1.2, z + 2.8));
    place(hubPin, P(0, 0, z + 2.9));
  }

  const B = register(stage, (dt) => {
    const m1 = stepS(ang, dt);
    const m2 = stepS(nz, dt);
    draw();
    return m1 || m2;
  });
  bag.add(B.unregister);

  // Shortest-path angle delta so needle never spins 350 degrees the long way
  function steerTo(target) {
    let diff = ((target - ang.x + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    ang.t = ang.x + diff;
  }

  function update(p) {
    const [wx, wy] = unproj(C, p[0], p[1], 0);
    const dist = Math.hypot(wx, wy);
    if (dist > R_OUT + 22) { leave(); return; }
    const target = Math.atan2(wy, wx);
    active = true;
    steerTo(target);
    nz.t = 6 + clamp(1 - dist / (R_OUT + 10), 0.25, 1) * liftMax;
    northBlade.classList.add("hi");
    northTick.classList.toggle("hi", Math.abs(Math.atan2(Math.sin(target + Math.PI / 2), Math.cos(target + Math.PI / 2))) < 0.22);
    read.textContent = compassLabel(target);
    B.wake();
  }

  function leave() {
    if (!active) return;
    active = false;
    steerTo(REST_ANG);
    nz.t = 6;
    northTick.classList.remove("hi");
    read.textContent = "rest";
    B.wake();
  }

  // Initial rest draw (keeps north needle bright as rule 05 start mark)
  read.textContent = "rest";
  draw();

  bag.add(pointer(stage, { move: update, leave }));
  bag.add(() => { ticks.length = 0; svg.replaceChildren(); });

  return {
    set: (v) => { liftMax = clamp(v, 4, 24); if (active) B.wake(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "compass",
  means: "Rounded isometric compass bezel with twelve bearing dots and a floating needle tracking pointer azimuth.",
  rules: [1, 3, 4, 5, 6, 8, 9, 10],
  range: [4, 12, 20],
  tour: [[262, 168], [202, 118], [134, 186], null],
  mount,
});

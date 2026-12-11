"use strict";

function boot() {
  const canvas = document.getElementById("court");
  const ctx = canvas.getContext("2d");

  const el = {
    hud: document.getElementById("hud"),
    message: document.getElementById("message"),
    hudCourt: document.getElementById("hudCourt"),
    hudMene: document.getElementById("hudMene"),
    name0: document.getElementById("name0"),
    name1: document.getElementById("name1"),
    score0: document.getElementById("score0"),
    score1: document.getElementById("score1"),
    dots0: document.getElementById("dots0"),
    dots1: document.getElementById("dots1"),
    btnPointer: document.getElementById("btnPointer"),
    btnTirer: document.getElementById("btnTirer"),
    gauge: document.getElementById("gauge"),
    gaugeFill: document.getElementById("gaugeFill"),
    gaugeLabel: document.getElementById("gaugeLabel"),
    menu: document.getElementById("menu"),
    meneEnd: document.getElementById("meneEnd"),
    meneTitle: document.getElementById("meneTitle"),
    meneDetail: document.getElementById("meneDetail"),
    btnNext: document.getElementById("btnNext"),
    gameOver: document.getElementById("gameOver"),
    goTitle: document.getElementById("goTitle"),
    btnReplay: document.getElementById("btnReplay"),
    btnMenu: document.getElementById("btnMenu"),
    terrainCards: document.getElementById("terrainCards"),
    modeButtons: Array.from(document.querySelectorAll("[data-mode]")),
    btnPlay: document.getElementById("btnPlay")
  };

  const game = {
    screen: "menu",
    mode: "solo",
    courtIdx: 0,
    def: COURTS[0],
    height: makeHeight(COURTS[0]),
    texture: null,
    scale: 60,
    ox: 0,
    oy: 0,
    scores: [0, 0],
    meneNo: 1,
    teams: null,
    jackTeam: 0,
    throwTeam: 0,
    lastTeam: 0,
    phase: "menu",
    boules: [],
    jack: null,
    throwKind: "pointer",
    charging: false,
    chargeStart: 0,
    lastDir: { x: 1, y: 0 },
    mouse: { cx: 0, cy: 0, wx: 5, wy: 2, inside: false },
    ai: null,
    acc: 0,
    moveT: 0,
    settleT: 0
  };

  function computeView() {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const padX = 34;
    const padTop = 108;
    const padBot = 96;
    game.scale = Math.max(24, Math.min((w - 2 * padX) / COURT_L, (h - padTop - padBot) / COURT_W));
    game.ox = (w - COURT_L * game.scale) / 2;
    game.oy = padTop + (h - padTop - padBot - COURT_W * game.scale) / 2;
  }

  const sx = (x) => game.ox + x * game.scale;
  const sy = (y) => game.oy + y * game.scale;

  function buildTexture() {
    const w = Math.max(320, Math.min(2200, Math.round(COURT_L * game.scale)));
    const s = w / COURT_L;
    const h = Math.max(96, Math.round(COURT_W * s));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const cx = c.getContext("2d");
    const img = cx.createImageData(w, h);
    const data = img.data;
    const col = game.def.colors;
    let hmin = 1e9;
    let hmax = -1e9;
    const hs = new Float32Array(w * h);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const v = game.height.h(px / s, py / s);
        hs[py * w + px] = v;
        if (v < hmin) hmin = v;
        if (v > hmax) hmax = v;
      }
    }
    const span = Math.max(1e-6, hmax - hmin);
    const shade = (col.shade / 100) * span;
    const mid = (hmax + hmin) / 2;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const i = py * w + px;
        const f = 1 - (hs[i] - mid) / shade;
        const k = i * 4;
        data[k] = Math.max(0, Math.min(255, col.base[0] * f));
        data[k + 1] = Math.max(0, Math.min(255, col.base[1] * f));
        data[k + 2] = Math.max(0, Math.min(255, col.base[2] * f));
        data[k + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    const rng = mulberry32(game.def.seed);
    if (col.speckCount) {
      cx.fillStyle = `rgb(${col.speck[0]},${col.speck[1]},${col.speck[2]})`;
      for (let i = 0; i < col.speckCount; i++) {
        const px = rng() * w;
        const py = rng() * h;
        cx.globalAlpha = 0.25 + rng() * 0.4;
        cx.fillRect(px, py, 1 + rng() * 1.6, 1 + rng() * 1.6);
      }
      cx.globalAlpha = 1;
    }
    if (game.def.decor === "tiles") {
      cx.strokeStyle = "rgba(92,82,68,0.4)";
      cx.lineWidth = 1;
      const step = 0.75 * s;
      for (let gx = step; gx < w; gx += step) {
        cx.beginPath();
        cx.moveTo(gx, 0);
        cx.lineTo(gx, h);
        cx.stroke();
      }
      for (let gy = step; gy < h; gy += step) {
        cx.beginPath();
        cx.moveTo(0, gy);
        cx.lineTo(w, gy);
        cx.stroke();
      }
    } else if (game.def.decor === "grass") {
      cx.strokeStyle = "rgba(74,102,46,0.55)";
      cx.lineWidth = 1;
      for (let i = 0; i < 2600; i++) {
        const px = rng() * w;
        const py = rng() * h;
        const a = rng() * Math.PI;
        const l = 3 + rng() * 5;
        cx.beginPath();
        cx.moveTo(px, py);
        cx.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
        cx.stroke();
      }
    } else if (game.def.decor === "needles") {
      cx.lineWidth = 1.4;
      for (let i = 0; i < 3200; i++) {
        const px = rng() * w;
        const py = rng() * h;
        const a = -0.5 + rng() * 1.0;
        const l = 8 + rng() * 9;
        const g = 90 + Math.floor(rng() * 60);
        cx.strokeStyle = `rgba(${g + 40},${g},${Math.floor(g * 0.5)},0.35)`;
        cx.beginPath();
        cx.moveTo(px, py);
        cx.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
        cx.stroke();
      }
    }
    game.texture = c;
  }

  function makeTeams(mode) {
    if (mode === "solo") {
      return [
        { name: "Vous", players: [{ name: "Vous", boules: 3 }], pi: 0 },
        { name: "L'IA", players: [{ name: "IA", boules: 3 }], pi: 0 }
      ];
    }
    return [
      {
        name: "Équipe 1",
        players: [
          { name: "Joueur 1", boules: 3 },
          { name: "Joueur 2", boules: 3 }
        ],
        pi: 0
      },
      {
        name: "Équipe 2",
        players: [
          { name: "Joueur 3", boules: 3 },
          { name: "Joueur 4", boules: 3 }
        ],
        pi: 0
      }
    ];
  }

  const isAiTurn = () => game.mode === "solo" && game.throwTeam === 1;

  function bodies() {
    return [game.jack, ...game.boules];
  }

  function startGame() {
    game.def = COURTS[game.courtIdx];
    game.height = makeHeight(game.def);
    game.teams = makeTeams(game.mode);
    game.scores = [0, 0];
    game.meneNo = 1;
    game.jackTeam = 0;
    game.throwKind = "pointer";
    computeView();
    buildTexture();
    game.screen = "game";
    el.hud.classList.remove("hidden");
    el.message.classList.remove("hidden");
    el.menu.classList.add("hidden");
    el.gameOver.classList.add("hidden");
    el.meneEnd.classList.add("hidden");
    setKind("pointer");
    startMene();
  }

  function startMene() {
    game.boules = [];
    game.jack = {
      isJack: true,
      r: JACK_R,
      mass: 0.35,
      x: CIRCLE.x,
      y: CIRCLE.y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      air: false,
      rest: true,
      dead: true,
      out: false,
      keep: 1,
      cap: game.def.rollCap,
      bounces: 0,
      team: -1
    };
    for (const t of game.teams) {
      t.pi = 0;
      for (const p of t.players) p.boules = 3;
    }
    game.throwTeam = game.jackTeam;
    game.ai = null;
    game.charging = false;
    game.phase = "jackAim";
    maybeAI();
  }

  function setKind(kind) {
    game.throwKind = kind;
    el.btnPointer.classList.toggle("active", kind === "pointer");
    el.btnTirer.classList.toggle("active", kind === "tirer");
  }

  function launch(kind, power, dir, isJack) {
    let b;
    if (isJack) {
      b = game.jack;
      b.dead = false;
      Object.assign(b, makeBody(kind, power, dir, game.def));
      b.isJack = true;
      b.r = JACK_R;
      b.mass = 0.35;
    } else {
      b = makeBody(kind, power, dir, game.def);
      b.isJack = false;
      b.team = game.throwTeam;
      b.r = BOULE_R;
      b.mass = 1;
      game.boules.push(b);
      const t = game.teams[game.throwTeam];
      const pl = t.players[t.pi];
      pl.boules--;
      let n = t.players.length;
      while (n-- > 0) {
        t.pi = (t.pi + 1) % t.players.length;
        if (t.players[t.pi].boules > 0) break;
      }
    }
    game.lastTeam = game.throwTeam;
    game.phase = isJack ? "jackMoving" : "moving";
    game.moveT = 0;
    game.settleT = 0;
    game.acc = 0;
  }

  function aimDirTo(target, noise) {
    const dx = target.x - CIRCLE.x;
    const dy = target.y - CIRCLE.y;
    const a = Math.atan2(dy, dx) + (Math.random() * 2 - 1) * (noise || 0);
    return { x: Math.cos(a), y: Math.sin(a) };
  }

  function humanDir() {
    const dx = game.mouse.wx - CIRCLE.x;
    const dy = game.mouse.wy - CIRCLE.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.25) return game.lastDir;
    game.lastDir = { x: dx / d, y: dy / d };
    return game.lastDir;
  }

  function chargePower() {
    return Math.min(1, (performance.now() - game.chargeStart) / CHARGE_MS);
  }

  function maybeAI() {
    if (!isAiTurn()) return;
    if (game.phase !== "aim" && game.phase !== "jackAim") return;
    game.ai = { state: "think", t: 0, plan: null };
  }

  function gauss() {
    return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  }

  function aiPlan() {
    if (game.phase === "jackAim") {
      const target = { x: 5.5 + Math.random() * 6, y: 0.8 + Math.random() * 2.4 };
      const d = Math.hypot(target.x - CIRCLE.x, target.y - CIRCLE.y);
      return { kind: "pointer", power: solvePower("pointer", d, game.def), dir: aimDirTo(target, 0.012) };
    }
    const jack = game.jack;
    const best = [null, null];
    for (const b of game.boules) {
      if (b.dead) continue;
      const d = Math.hypot(b.x - jack.x, b.y - jack.y);
      if (!best[b.team] || d < best[b.team].d) best[b.team] = { d, b };
    }
    const counts = game.teams.map((t) => t.players.reduce((s, p) => s + p.boules, 0));
    const opBest = best[0];
    const myBest = best[1];
    if (opBest && opBest.d < 0.55 && (!myBest || opBest.d < myBest.d - 0.02) && counts[1] > 0 && Math.random() < 0.5) {
      const tb = opBest.b;
      const dB = Math.hypot(tb.x - CIRCLE.x, tb.y - CIRCLE.y);
      const land = Math.max(THROW_KINDS.tirer.minLand, dB - 0.3);
      const power = Math.min(1, Math.max(0, (land - THROW_KINDS.tirer.minLand) / THROW_KINDS.tirer.addLand));
      return { kind: "tirer", power, dir: aimDirTo({ x: tb.x, y: tb.y }, 0.014) };
    }
    const target = { x: jack.x + gauss() * 0.34, y: jack.y + gauss() * 0.3 };
    const d = Math.hypot(target.x - CIRCLE.x, target.y - CIRCLE.y);
    const total = Math.max(1, d + gauss() * 0.18);
    return { kind: "pointer", power: solvePower("pointer", total, game.def), dir: aimDirTo(target, 0.011) };
  }

  function updateAI(dt) {
    const a = game.ai;
    if (!a) return;
    a.t += dt;
    if (a.state === "think" && a.t > 0.9) {
      a.plan = aiPlan();
      a.state = "charge";
      a.t = 0;
    } else if (a.state === "charge" && a.t > 0.9) {
      const p = a.plan;
      const jackPhase = game.phase === "jackAim";
      game.ai = null;
      if (jackPhase) setKind("pointer");
      launch(p.kind, p.power, p.dir, jackPhase);
    }
  }

  function pointingInfo() {
    if (!game.jack || game.jack.dead || game.jack.out) return null;
    let best = null;
    let bd = 1e9;
    for (const b of game.boules) {
      if (b.dead) continue;
      const d = Math.hypot(b.x - game.jack.x, b.y - game.jack.y);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best ? { team: best.team, d: bd } : null;
  }

  function resolve() {
    if (game.phase === "jackMoving") {
      const j = game.jack;
      if (
        j.dead ||
        j.x < JACK_ZONE.xMin ||
        j.x > JACK_ZONE.xMax ||
        j.y < JACK_ZONE.yMin ||
        j.y > JACK_ZONE.yMax
      ) {
        j.dead = true;
        j.rest = true;
        game.phase = "jackAim";
        maybeAI();
        return;
      }
      game.phase = "aim";
      maybeAI();
      return;
    }
    if (game.jack.out) {
      meneNulle("Le cochonnet est sorti du terrain.");
      return;
    }
    const counts = game.teams.map((t) => t.players.reduce((s, p) => s + p.boules, 0));
    if (counts[0] === 0 && counts[1] === 0) {
      endMene();
      return;
    }
    const pi = pointingInfo();
    const pt = pi ? pi.team : -1;
    let next;
    if (pt === -1) next = 1 - game.lastTeam;
    else next = 1 - pt;
    if (counts[next] === 0) {
      next = pt === -1 ? 1 - next : pt;
      if (counts[next] === 0) {
        endMene();
        return;
      }
    }
    game.throwTeam = next;
    game.phase = "aim";
    maybeAI();
  }

  function meneNulle(msg) {
    showMeneEnd("Mène nulle", msg + " Aucun point marqué, on rejoue.");
    game.phase = "meneEnd";
  }

  function endMene() {
    const res = computeMeneResult(game.boules, game.jack);
    if (res.nulle) {
      showMeneEnd("Mène nulle", "Aucune boule valable : aucun point marqué, on rejoue.");
      game.phase = "meneEnd";
      return;
    }
    game.scores[res.winner] += res.points[res.winner];
    game.jackTeam = res.winner;
    const pts = res.points[res.winner];
    if (game.scores[0] >= WIN_SCORE || game.scores[1] >= WIN_SCORE) {
      const w = game.scores[0] >= WIN_SCORE ? 0 : 1;
      game.phase = "over";
      el.goTitle.textContent = `${game.teams[w].name} ${w === 0 ? "gagnez" : "gagne"} ${game.scores[w]} à ${game.scores[1 - w]} !`;
      el.gameOver.classList.remove("hidden");
      return;
    }
    showMeneEnd(
      `${game.teams[res.winner].name} marquent ${pts} point${pts > 1 ? "s" : ""}`,
      `Score : ${game.teams[0].name} ${game.scores[0]} — ${game.scores[1]} ${game.teams[1].name}. Prochaine mène engagée par ${game.teams[game.jackTeam].name}.`
    );
    game.phase = "meneEnd";
  }

  function showMeneEnd(title, detail) {
    el.meneTitle.textContent = title;
    el.meneDetail.textContent = detail;
    el.meneEnd.classList.remove("hidden");
  }

  function update(dt) {
    if (game.ai) updateAI(dt);
    if (game.phase === "moving" || game.phase === "jackMoving") {
      game.moveT += dt;
      game.acc += dt;
      let n = 0;
      while (game.acc >= DT && n < 12) {
        stepBodies(bodies(), game.def, Math.random, impactSound);
        game.acc -= DT;
        n++;
      }
      const settled = bodies().every((b) => b.dead || (!b.air && b.rest));
      if (settled) {
        game.settleT += dt;
        if (game.settleT > 0.3) resolve();
      } else {
        game.settleT = 0;
        if (game.moveT > 12) {
          for (const b of bodies()) {
            if (!b.dead) {
              b.air = false;
              b.vx = 0;
              b.vy = 0;
              b.rest = true;
            }
          }
          resolve();
        }
      }
    }
  }

  let actx = null;
  function impactSound(v) {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = "triangle";
      o.frequency.value = 150 + Math.random() * 90;
      const vol = Math.min(0.22, 0.015 + v * 0.012);
      g.gain.setValueAtTime(vol, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.09);
      o.connect(g);
      g.connect(actx.destination);
      o.start();
      o.stop(actx.currentTime + 0.1);
    } catch (e) {
      actx = null;
    }
  }

  function drawBall(b, px, py, r) {
    const st = b.isJack ? JACK_STYLE : TEAM_STYLES[b.team];
    const grad = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.15, px, py, r);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.25, st.main);
    grad.addColorStop(1, st.dark);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    if (!b.isJack) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = st.stripe;
      ctx.lineWidth = Math.max(1, r * 0.22);
      ctx.beginPath();
      ctx.moveTo(px - r, py - r * 0.35);
      ctx.lineTo(px + r, py - r * 0.35);
      ctx.moveTo(px - r, py + r * 0.35);
      ctx.lineTo(px + r, py + r * 0.35);
      ctx.stroke();
      ctx.restore();
    }
  }

  function draw() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.fillStyle = "#233820";
    ctx.fillRect(0, 0, w, h);
    if (game.screen !== "game" || !game.texture) return;
    const cw = COURT_L * game.scale;
    const ch = COURT_W * game.scale;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 18;
    ctx.drawImage(game.texture, game.ox, game.oy, cw, ch);
    ctx.restore();
    const wood = game.def.wood;
    ctx.strokeStyle = `rgb(${wood[0]},${wood[1]},${wood[2]})`;
    ctx.lineWidth = 8;
    ctx.strokeRect(game.ox - 4, game.oy - 4, cw + 8, ch + 8);

    if (game.phase === "jackAim") {
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(
        sx(JACK_ZONE.xMin),
        sy(JACK_ZONE.yMin),
        (JACK_ZONE.xMax - JACK_ZONE.xMin) * game.scale,
        (JACK_ZONE.yMax - JACK_ZONE.yMin) * game.scale
      );
      ctx.setLineDash([]);
    }

    ctx.beginPath();
    ctx.arc(sx(CIRCLE.x), sy(CIRCLE.y), 0.26 * game.scale, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(170,40,40,0.18)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(170,40,40,0.8)";
    ctx.stroke();

    const aimable = (game.phase === "aim" || game.phase === "jackAim") && !game.ai;
    if (aimable && game.mouse.inside) {
      const dir = humanDir();
      const charging = game.charging;
      const power = charging ? chargePower() : 0;
      const kind = game.phase === "jackAim" ? "pointer" : game.throwKind;
      const pv = previewStop(kind, charging ? power : 0.45, game.def);
      const stopX = CIRCLE.x + dir.x * (pv.land + pv.roll);
      const stopY = CIRCLE.y + dir.y * (pv.land + pv.roll);
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = charging ? "rgba(255,235,120,0.9)" : "rgba(255,255,255,0.4)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx(CIRCLE.x), sy(CIRCLE.y));
      ctx.lineTo(sx(stopX), sy(stopY));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(sx(stopX), sy(stopY), 0.22 * game.scale, 0, Math.PI * 2);
      ctx.strokeStyle = charging ? "rgba(255,235,120,0.95)" : "rgba(255,255,255,0.5)";
      ctx.stroke();
    }

    const bs = bodies().filter((b) => !b.dead);
    for (const b of bs) {
      const rad = Math.max(b.isJack ? 4 : 5.5, (b.isJack ? JACK_R : BOULE_R) * game.scale);
      const px = sx(b.x);
      const py = sy(b.y);
      ctx.beginPath();
      ctx.ellipse(px + rad * 0.4, py + rad * 0.55, rad * 0.95, rad * 0.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fill();
    }
    const pi = game.phase === "aim" || game.phase === "moving" ? pointingInfo() : null;
    for (const b of bs) {
      const rad = Math.max(b.isJack ? 4 : 5.5, (b.isJack ? JACK_R : BOULE_R) * game.scale);
      const px = sx(b.x);
      const py = sy(b.y) - b.z * game.scale * 0.8;
      drawBall(b, px, py, rad);
      if (pi && !b.isJack && b.team === pi.team && Math.hypot(b.x - game.jack.x, b.y - game.jack.y) === pi.d) {
        ctx.beginPath();
        ctx.arc(px, py, rad + 3, 0, Math.PI * 2);
        ctx.strokeStyle = "#7bd37b";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function fmtM(v) {
    return v.toFixed(1).replace(".", ",");
  }

  function updateHud() {
    if (game.screen !== "game") {
      el.gauge.classList.add("hidden");
      return;
    }
    el.hudCourt.textContent = game.def.name;
    el.hudMene.textContent = "Mène " + game.meneNo;
    el.name0.textContent = game.teams[0].name;
    el.name1.textContent = game.teams[1].name;
    el.score0.textContent = game.scores[0];
    el.score1.textContent = game.scores[1];
    const c0 = game.teams[0].players.reduce((s, p) => s + p.boules, 0);
    const c1 = game.teams[1].players.reduce((s, p) => s + p.boules, 0);
    el.dots0.textContent = "●".repeat(c0);
    el.dots1.textContent = "●".repeat(c1);

    let power = 0;
    let showGauge = false;
    let label = "";
    if (game.charging) {
      power = chargePower();
      showGauge = true;
      const kind = game.phase === "jackAim" ? "pointer" : game.throwKind;
      const pv = previewStop(kind, power, game.def);
      label = "≈ " + fmtM(pv.land + pv.roll) + " m";
    } else if (game.ai && game.ai.state === "charge" && game.ai.plan) {
      power = (game.ai.t / 0.9) * game.ai.plan.power;
      showGauge = true;
    }
    el.gauge.classList.toggle("hidden", !showGauge);
    if (showGauge) {
      el.gaugeFill.style.width = (power * 100).toFixed(1) + "%";
      el.gaugeLabel.textContent = label;
    }

    let msg = "";
    const t = game.teams[game.throwTeam];
    const pl = t.players[t.pi];
    const pi = pointingInfo();
    const ptInfo = pi && !game.jack.dead ? ` — ${game.teams[pi.team].name} tient le point à ${Math.round(pi.d * 100)} cm` : "";
    if (game.phase === "jackAim") {
      msg = isAiTurn() ? "L'IA engage le cochonnet…" : `${pl.name} (${t.name}) : visez et maintenez le clic pour lancer le cochonnet`;
    } else if (game.phase === "aim") {
      msg = isAiTurn()
        ? "L'IA réfléchit…"
        : `${pl.name} (${t.name}) : ${game.throwKind === "pointer" ? "pointez" : "tirez"} — maintenez le clic pour charger${ptInfo}`;
    } else if (game.phase === "moving" || game.phase === "jackMoving") {
      msg = "Ça roule…";
    }
    el.message.textContent = msg;
    el.message.classList.toggle("ai", isAiTurn());
  }

  function beginCharge() {
    if (game.screen !== "game" || game.charging) return;
    if (game.phase !== "aim" && game.phase !== "jackAim") return;
    if (isAiTurn()) return;
    game.charging = true;
    game.chargeStart = performance.now();
  }

  function releaseCharge() {
    if (!game.charging) return;
    game.charging = false;
    const power = chargePower();
    const dir = humanDir();
    if (game.phase === "jackAim") launch("pointer", power, dir, true);
    else launch(game.throwKind, power, dir, false);
  }

  window.addEventListener("resize", () => {
    computeView();
    if (game.screen === "game") buildTexture();
  });
  window.addEventListener("mousemove", (e) => {
    game.mouse.cx = e.clientX;
    game.mouse.cy = e.clientY;
    game.mouse.wx = (e.clientX - game.ox) / game.scale;
    game.mouse.wy = (e.clientY - game.oy) / game.scale;
    game.mouse.inside = true;
  });
  window.addEventListener("mouseout", (e) => {
    if (!e.relatedTarget) game.mouse.inside = false;
  });
  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 2) {
      if (game.phase === "aim") setKind(game.throwKind === "pointer" ? "tirer" : "pointer");
      return;
    }
    if (e.button !== 0) return;
    beginCharge();
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) releaseCharge();
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  el.btnPointer.addEventListener("click", () => setKind("pointer"));
  el.btnTirer.addEventListener("click", () => setKind("tirer"));

  for (const b of el.modeButtons) {
    b.addEventListener("click", () => {
      game.mode = b.dataset.mode;
      for (const o of el.modeButtons) o.classList.toggle("active", o === b);
    });
  }

  const cards = COURTS.map((c, i) => {
    const d = document.createElement("button");
    d.className = "card" + (i === 0 ? " active" : "");
    d.innerHTML =
      `<strong>${c.name}</strong>` +
      `<span class="meta">Pente : ${c.pente}</span>` +
      `<span class="meta">Surface : ${c.surface}</span>` +
      `<span class="desc">${c.desc}</span>`;
    d.addEventListener("click", () => {
      game.courtIdx = i;
      for (const o of cards) o.classList.toggle("active", o === d);
    });
    el.terrainCards.appendChild(d);
    return d;
  });

  el.btnPlay.addEventListener("click", startGame);
  el.btnNext.addEventListener("click", () => {
    el.meneEnd.classList.add("hidden");
    game.meneNo++;
    startMene();
  });
  el.btnReplay.addEventListener("click", () => {
    el.gameOver.classList.add("hidden");
    startGame();
  });
  el.btnMenu.addEventListener("click", () => {
    el.gameOver.classList.add("hidden");
    el.hud.classList.add("hidden");
    el.message.classList.add("hidden");
    el.gauge.classList.add("hidden");
    game.screen = "menu";
    el.menu.classList.remove("hidden");
  });

  computeView();

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (game.screen === "game") update(dt);
    draw();
    updateHud();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (typeof document !== "undefined" && document.getElementById("court")) {
  boot();
}

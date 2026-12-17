(() => {
  const canvas = document.getElementById("gameCanvas");
  if (!canvas) {
    console.error("Canvas element #gameCanvas not found.");
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    console.error("2D rendering context unavailable.");
    return;
  }

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const GROUND_Y = 390;
  const CONSOLE_Y = 396;
  const CONSOLE_H = HEIGHT - CONSOLE_Y;

  const MOTOR_ACTIVE_THRESHOLD_V = 2.0;

  function createNode(id, defaultPos = 0.5) {
    return {
      id,
      position: defaultPos,
      targetPosition: defaultPos,
      voltageIn: 12.0,
      voltageA: +(12.0 * (1 - defaultPos)).toFixed(1),
      voltageB: +(12.0 * defaultPos).toFixed(1),
      percentA: Math.round((1 - defaultPos) * 100),
      percentB: Math.round(defaultPos * 100),
      isDragging: false,
      isHovered: false,
      moveFeedback: 0,
    };
  }

  // Interface & multi-node potentiometer state
  const uiState = {
    nodes: [createNode(1, 0.5), createNode(2, 0.35)],
    activeNodeIndex: 0,
    get potentiometer() {
      return this.nodes[this.activeNodeIndex];
    },
    pressurePsi: 32,
    pressureState: "SAFE",
    cycleTime: 0,
    eruptionCycleActive: false,
    level: 1,
    levelName: "CALM BASIN",
    unlockedLevel: 1,
    showMainMenu: true,
    showLevelSelect: false,
    isPaused: false,
    levelComplete: false,
    energy: 100,
    maxEnergy: 100,
    energyDrainRate: 0,
    motorA: { active: true, voltage: 6.0, percent: 50, load: 0.5, angle: 0 },
    motorB: { active: true, voltage: 6.0, percent: 50, load: 0.5, angle: 0 },
    objective: {
      targetA: 8.4,
      targetB: 3.6,
      tolerance: 0.4,
      completed: false,
      completedCount: 0,
      totalObjectives: 3,
      completeTimer: 0,
    },
    tutorial: {
      step: 0, // 0..3, 4 = done
      timer: 0,
      movedSlider: false,
    },
    statusText: "SYSTEM READY • MOTORS A & B ACTIVE",
  };

  // Track geometry for hit-testing (updated during drawPotentiometerPanel)
  const potTrackBounds = { x: 0, y: 0, w: 0, h: 0 };

  function syncMotorsFromPotentiometer() {
    const pot = uiState.potentiometer;
    uiState.motorA.voltage = pot.voltageA;
    uiState.motorA.percent = pot.percentA;
    uiState.motorA.load = pot.voltageA / pot.voltageIn;
    uiState.motorA.active = pot.voltageA >= MOTOR_ACTIVE_THRESHOLD_V;

    uiState.motorB.voltage = pot.voltageB;
    uiState.motorB.percent = pot.percentB;
    uiState.motorB.load = pot.voltageB / pot.voltageIn;
    uiState.motorB.active = pot.voltageB >= MOTOR_ACTIVE_THRESHOLD_V;

    if (uiState.motorA.active && uiState.motorB.active) {
      uiState.statusText = "SYSTEM READY • MOTORS A & B ACTIVE";
    } else if (uiState.motorA.active) {
      uiState.statusText = "MOTOR A ACTIVE • MOTOR B INACTIVE";
    } else if (uiState.motorB.active) {
      uiState.statusText = "MOTOR B ACTIVE • MOTOR A INACTIVE";
    } else {
      uiState.statusText = "MOTORS IDLE • LOW VOLTAGE";
    }
  }

  function updatePotentiometer(newPos, immediate = false) {
    if (!Number.isFinite(newPos)) return;

    const clamped = Math.max(0, Math.min(1, newPos));
    const pot = uiState.potentiometer;
    if (Math.abs(clamped - pot.targetPosition) > 0.0001) {
      pot.moveFeedback = 1.0;
      uiState.tutorial.movedSlider = true;
    }
    pot.targetPosition = clamped;
    if (immediate) {
      pot.position = clamped;
    }

    // Voltage division: Motor A from slider position, Motor B from remaining voltage
    const rawA = Math.round(pot.voltageIn * (1 - pot.position) * 10) / 10;
    pot.voltageA = Math.max(0, Math.min(pot.voltageIn, rawA));
    pot.voltageB = Math.round((pot.voltageIn - pot.voltageA) * 10) / 10;

    pot.percentA = Math.round((pot.voltageA / pot.voltageIn) * 100);
    pot.percentB = 100 - pot.percentA;

    syncMotorsFromPotentiometer();
  }

  function getCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  function isNearTrack(x, y) {
    return (
      x >= potTrackBounds.x - 14 &&
      x <= potTrackBounds.x + potTrackBounds.w + 14 &&
      y >= potTrackBounds.y - 20 &&
      y <= potTrackBounds.y + potTrackBounds.h + 20
    );
  }

  function setPositionFromX(x) {
    if (potTrackBounds.w <= 0) return;
    const ratio = (x - potTrackBounds.x) / potTrackBounds.w;
    updatePotentiometer(ratio);
  }

  canvas.addEventListener("pointerdown", (e) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    if (isNearTrack(pos.x, pos.y)) {
      uiState.potentiometer.isDragging = true;
      canvas.setPointerCapture(e.pointerId);
      setPositionFromX(pos.x);
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    uiState.potentiometer.isHovered = isNearTrack(pos.x, pos.y);
    canvas.style.cursor =
      uiState.potentiometer.isDragging || uiState.potentiometer.isHovered ? "ew-resize" : "default";

    if (uiState.potentiometer.isDragging) {
      setPositionFromX(pos.x);
    }
  });

  function endDrag(e) {
    if (uiState.potentiometer.isDragging) {
      uiState.potentiometer.isDragging = false;
      if (e && e.pointerId !== undefined && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    }
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  window.addEventListener("blur", () => endDrag());

  const keysPressed = {
    left: false,
    right: false,
    probeUp: false,
    probeDown: false,
    probeLeft: false,
    probeRight: false,
  };

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === " ") {
      e.preventDefault();
    }
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      keysPressed.left = true;
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      keysPressed.right = true;
    } else if (e.key === "i" || e.key === "I") {
      keysPressed.probeUp = true;
    } else if (e.key === "k" || e.key === "K") {
      keysPressed.probeDown = true;
    } else if (e.key === "j" || e.key === "J") {
      keysPressed.probeLeft = true;
    } else if (e.key === "l" || e.key === "L") {
      keysPressed.probeRight = true;
    } else if (uiState.showMainMenu && (e.key === "Enter" || e.key === " ")) {
      uiState.showMainMenu = false;
    } else if ((e.key === "p" || e.key === "P" || e.key === "Escape") && !uiState.showMainMenu && !uiState.showLevelSelect && !uiState.levelComplete) {
      uiState.isPaused = !uiState.isPaused;
    } else if (e.key === "m" || e.key === "M") {
      uiState.showMainMenu = false;
      uiState.showLevelSelect = !uiState.showLevelSelect;
    } else if ((e.key === "r" || e.key === "R") && uiState.levelComplete) {
      loadLevel(uiState.level);
    } else if ((e.key === "n" || e.key === "N") && uiState.levelComplete && uiState.level < 5) {
      loadLevel(uiState.level + 1);
    } else if (e.key === "Tab") {
      e.preventDefault();
      uiState.activeNodeIndex = (uiState.activeNodeIndex + 1) % uiState.nodes.length;
      syncMotorsFromPotentiometer();
    } else if (e.key === "v" || e.key === "V") {
      if (uiState.level >= 4 && uiState.energy >= 15 && !uiState.levelComplete) {
        uiState.energy = Math.max(0, uiState.energy - 15);
        uiState.pressurePsi = Math.max(0, uiState.pressurePsi - 14);
        uiState.statusText = "RELEASE VALVE OPENED • -14 PSI";
      }
    } else if (["1", "2", "3", "4", "5"].includes(e.key)) {
      loadLevel(Number(e.key));
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      keysPressed.left = false;
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      keysPressed.right = false;
    } else if (e.key === "i" || e.key === "I") {
      keysPressed.probeUp = false;
    } else if (e.key === "k" || e.key === "K") {
      keysPressed.probeDown = false;
    } else if (e.key === "j" || e.key === "J") {
      keysPressed.probeLeft = false;
    } else if (e.key === "l" || e.key === "L") {
      keysPressed.probeRight = false;
    }
  });

  window.addEventListener("blur", () => {
    keysPressed.left = false;
    keysPressed.right = false;
    keysPressed.probeUp = false;
    keysPressed.probeDown = false;
    keysPressed.probeLeft = false;
    keysPressed.probeRight = false;
    endDrag();
  });

  // Steam particle state for gentle ambient motion
  const steamParticles = Array.from({ length: 28 }, (_, i) => ({
    geyserIndex: i % 3,
    xOffset: (Math.random() - 0.5) * 18,
    yOffset: Math.random() * 140,
    radius: 8 + Math.random() * 14,
    speed: 0.35 + Math.random() * 0.45,
    alpha: 0.15 + Math.random() * 0.25,
  }));

  const geysers = [
    { x: 185, y: GROUND_Y + 4, width: 64, height: 34, poolColor: "#38bdf8", active: true, eruption: 0 },
    { x: 480, y: GROUND_Y + 2, width: 82, height: 42, poolColor: "#22d3ee", active: true, eruption: 0 },
    { x: 785, y: GROUND_Y + 6, width: 68, height: 36, poolColor: "#38bdf8", active: true, eruption: 0 },
  ];

  // Geothermal field probe & obstacle colliders (AABB)
  const probe = {
    x: 110,
    y: GROUND_Y - 26,
    w: 28,
    h: 22,
    speed: 3.0,
    blocked: false,
    hitFlash: 0,
  };

  const obstacles = [
    // Rocks
    { x: 28, y: GROUND_Y - 28, w: 54, h: 28, hitTimer: 0 },
    { x: 263, y: GROUND_Y - 22, w: 44, h: 22, hitTimer: 0 },
    { x: 364, y: GROUND_Y - 26, w: 52, h: 26, hitTimer: 0 },
    { x: 596, y: GROUND_Y - 25, w: 48, h: 25, hitTimer: 0 },
    { x: 685, y: GROUND_Y - 21, w: 40, h: 21, hitTimer: 0 },
    { x: 876, y: GROUND_Y - 30, w: 58, h: 30, hitTimer: 0 },
    // Geyser cones
    ...geysers.map((g) => ({
      x: g.x - g.width * 0.42,
      y: g.y - g.height,
      w: g.width * 0.84,
      h: g.height,
      hitTimer: 0,
    })),
  ];

  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function updateProbe() {
    let dx = 0;
    let dy = 0;
    if (keysPressed.probeLeft) dx -= probe.speed;
    if (keysPressed.probeRight) dx += probe.speed;
    if (keysPressed.probeUp) dy -= probe.speed;
    if (keysPressed.probeDown) dy += probe.speed;

    probe.blocked = false;
    if (probe.hitFlash > 0) probe.hitFlash = Math.max(0, probe.hitFlash - 0.06);
    obstacles.forEach((o) => {
      if (o.hitTimer > 0) o.hitTimer = Math.max(0, o.hitTimer - 0.06);
    });

    if (dx !== 0) {
      const prevX = probe.x;
      probe.x = Math.max(8, Math.min(WIDTH - probe.w - 8, probe.x + dx));
      const allColliders = [
        ...obstacles,
        ...geysers
          .filter((g) => g.active && g.eruption > 0.25)
          .map((g) => ({ x: g.x - 18, y: g.y - g.height - 70, w: 36, h: 70 })),
      ];
      for (const obs of allColliders) {
        if (rectsOverlap(probe, obs)) {
          probe.x = prevX;
          probe.blocked = true;
          probe.hitFlash = 1.0;
          if (obs.hitTimer !== undefined) obs.hitTimer = 1.0;
          break;
        }
      }
    }

    if (dy !== 0) {
      const prevY = probe.y;
      probe.y = Math.max(95, Math.min(GROUND_Y - probe.h, probe.y + dy));
      for (const obs of obstacles) {
        if (rectsOverlap(probe, obs)) {
          probe.y = prevY;
          probe.blocked = true;
          probe.hitFlash = 1.0;
          obs.hitTimer = 1.0;
          break;
        }
      }
    }
  }

  function drawProbe() {
    ctx.save();
    // Collision feedback outline
    if (probe.hitFlash > 0.05) {
      ctx.strokeStyle = `rgba(239, 68, 68, ${probe.hitFlash.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(probe.x - 3, probe.y - 3, probe.w + 6, probe.h + 6);
    }

    // Probe body
    ctx.fillStyle = probe.blocked ? "#fca5a5" : "#38bdf8";
    ctx.beginPath();
    ctx.roundRect(probe.x, probe.y, probe.w, probe.h, 5);
    ctx.fill();

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Probe sensor visor
    ctx.fillStyle = "#e0f2fe";
    ctx.fillRect(probe.x + 6, probe.y + 5, probe.w - 12, 6);

    if (probe.blocked) {
      ctx.fillStyle = "#ef4444";
      ctx.font = "700 9px monospace";
      ctx.textAlign = "center";
      ctx.fillText("BLOCKED", probe.x + probe.w / 2, probe.y - 8);
    }
    ctx.restore();
  }

  const LEVELS = {
    1: {
      name: "CALM BASIN",
      startPsi: 32,
      buildup: 0.025,
      tolerance: 0.4,
      totalObjectives: 3,
      targetA: 8.4,
      sky: ["#121c2b", "#1f3247", "#334e5e"],
      glow: ["rgba(56, 189, 248, 0.18)", "rgba(251, 146, 60, 0.08)"],
      ventCount: 3,
      poolColor: "#38bdf8",
    },
    2: {
      name: "THERMAL RIDGE",
      startPsi: 45,
      buildup: 0.042,
      tolerance: 0.25,
      totalObjectives: 3,
      targetA: 9.0,
      sky: ["#1f121b", "#3b1f2b", "#593038"],
      glow: ["rgba(251, 146, 60, 0.25)", "rgba(239, 68, 68, 0.12)"],
      ventCount: 5,
      poolColor: "#fb923c",
    },
    3: {
      name: "VOLCANIC PRESSURE ZONE",
      startPsi: 50,
      buildup: 0.052,
      tolerance: 0.25,
      totalObjectives: 4,
      targetA: 7.5,
      sky: ["#1a0d0d", "#3d1515", "#61211b"],
      glow: ["rgba(239, 68, 68, 0.30)", "rgba(245, 158, 11, 0.14)"],
      ventCount: 5,
      poolColor: "#ef4444",
    },
    4: {
      name: "INDUSTRIAL STEAM NETWORK",
      startPsi: 55,
      buildup: 0.06,
      tolerance: 0.2,
      totalObjectives: 4,
      targetA: 9.6,
      sky: ["#0f172a", "#1e293b", "#334155"],
      glow: ["rgba(34, 211, 238, 0.24)", "rgba(245, 158, 11, 0.12)"],
      ventCount: 5,
      poolColor: "#22d3ee",
    },
    5: {
      name: "ULTIMATE GEYSER CHALLENGE",
      startPsi: 60,
      buildup: 0.07,
      tolerance: 0.15,
      totalObjectives: 5,
      targetA: 10.2,
      sky: ["#09090b", "#2e1065", "#4c1d95"],
      glow: ["rgba(244, 63, 94, 0.30)", "rgba(168, 85, 247, 0.18)"],
      ventCount: 5,
      poolColor: "#f43f5e",
    },
  };

  function loadLevel(lvl) {
    const cfg = LEVELS[lvl];
    if (!cfg || lvl > uiState.unlockedLevel) return;

    uiState.level = lvl;
    uiState.levelName = cfg.name;
    uiState.showLevelSelect = false;
    uiState.levelComplete = false;
    uiState.eruptionCycleActive = false;
    uiState.energy = 100;
    uiState.pressurePsi = cfg.startPsi;
    uiState.objective.completedCount = 0;
    uiState.objective.totalObjectives = cfg.totalObjectives;
    uiState.objective.tolerance = cfg.tolerance;
    uiState.objective.targetA = cfg.targetA;
    uiState.objective.targetB = +(uiState.potentiometer.voltageIn - cfg.targetA).toFixed(1);
    uiState.objective.timeLeft = lvl >= 3 ? 25 : 0;
    if (lvl > 1) uiState.tutorial.step = 4;

    // 5 potentiometer stations for Level 5, 3 for Levels 3-4, 2 for Levels 1-2
    uiState.activeNodeIndex = 0;
    uiState.nodes =
      lvl === 5
        ? [
            createNode(1, 0.5),
            createNode(2, 0.35),
            createNode(3, 0.65),
            createNode(4, 0.25),
            createNode(5, 0.75),
          ]
        : lvl >= 3
        ? [createNode(1, 0.5), createNode(2, 0.35), createNode(3, 0.65)]
        : [createNode(1, 0.5), createNode(2, 0.35)];

    updatePotentiometer(0.5, true);
    probe.x = 110;
    probe.y = GROUND_Y - 26;

    geysers.length = 0;
    if (cfg.ventCount === 3) {
      geysers.push(
        { x: 185, y: GROUND_Y + 4, width: 64, height: 34, poolColor: cfg.poolColor, active: true, eruption: 0 },
        { x: 480, y: GROUND_Y + 2, width: 82, height: 42, poolColor: cfg.poolColor, active: true, eruption: 0 },
        { x: 785, y: GROUND_Y + 6, width: 68, height: 36, poolColor: cfg.poolColor, active: true, eruption: 0 }
      );
    } else {
      geysers.push(
        { x: 135, y: GROUND_Y + 4, width: 58, height: 32, poolColor: cfg.poolColor, active: true, eruption: 0 },
        { x: 310, y: GROUND_Y + 3, width: 68, height: 38, poolColor: cfg.poolColor, active: true, eruption: 0 },
        { x: 480, y: GROUND_Y + 2, width: 82, height: 42, poolColor: cfg.poolColor, active: true, eruption: 0 },
        { x: 650, y: GROUND_Y + 4, width: 66, height: 36, poolColor: cfg.poolColor, active: true, eruption: 0 },
        { x: 825, y: GROUND_Y + 6, width: 64, height: 34, poolColor: cfg.poolColor, active: true, eruption: 0 }
      );
    }
  }

  function drawSkyAndAtmosphere() {
    const cfg = LEVELS[uiState.level] || LEVELS[1];
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, cfg.sky[0]);
    sky.addColorStop(0.55, cfg.sky[1]);
    sky.addColorStop(1, cfg.sky[2]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, GROUND_Y + 10);

    const glow = ctx.createRadialGradient(WIDTH / 2, GROUND_Y, 40, WIDTH / 2, GROUND_Y, 460);
    glow.addColorStop(0, cfg.glow[0]);
    glow.addColorStop(0.5, cfg.glow[1]);
    glow.addColorStop(1, "rgba(18, 28, 43, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, GROUND_Y + 10);
  }

  function drawDistantRidges() {
    ctx.fillStyle = "#192838";
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(0, 275);
    ctx.lineTo(130, 215);
    ctx.lineTo(260, 255);
    ctx.lineTo(410, 190);
    ctx.lineTo(560, 245);
    ctx.lineTo(710, 200);
    ctx.lineTo(850, 240);
    ctx.lineTo(WIDTH, 210);
    ctx.lineTo(WIDTH, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#223446";
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(0, 315);
    ctx.lineTo(110, 290);
    ctx.lineTo(210, 325);
    ctx.lineTo(350, 275);
    ctx.lineTo(490, 320);
    ctx.lineTo(640, 285);
    ctx.lineTo(770, 320);
    ctx.lineTo(900, 280);
    ctx.lineTo(WIDTH, 305);
    ctx.lineTo(WIDTH, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  function drawGroundAndPlatforms() {
    ctx.fillStyle = "#4b6273";
    ctx.fillRect(0, GROUND_Y, WIDTH, 6);

    const platforms = [
      { x: 65, y: 325, w: 150, h: 20 },
      { x: 300, y: 290, w: 140, h: 18 },
      { x: 545, y: 305, w: 155, h: 18 },
      { x: 750, y: 330, w: 145, h: 20 },
    ];

    platforms.forEach((p) => {
      ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
      ctx.fillRect(p.x + 4, p.y + 6, p.w, p.h);

      ctx.fillStyle = "#334352";
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 6);
      ctx.fill();

      ctx.fillStyle = "#647d91";
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, 6, [6, 6, 0, 0]);
      ctx.fill();
    });
  }

  function drawRock(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    ctx.fillStyle = "#2b3a47";
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(-18, -22);
    ctx.lineTo(2, -28);
    ctx.lineTo(22, -16);
    ctx.lineTo(28, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#455a6b";
    ctx.beginPath();
    ctx.moveTo(-18, -22);
    ctx.lineTo(2, -28);
    ctx.lineTo(6, -12);
    ctx.lineTo(-10, -8);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawRocks() {
    drawRock(55, GROUND_Y + 2, 1.05);
    drawRock(285, GROUND_Y + 2, 0.8);
    drawRock(390, GROUND_Y + 2, 0.95);
    drawRock(620, GROUND_Y + 2, 0.9);
    drawRock(705, GROUND_Y + 2, 0.75);
    drawRock(905, GROUND_Y + 2, 1.1);
  }

  function drawGeysers() {
    geysers.forEach((g) => {
      if (g.active) {
        const glowRadius = 46 + g.eruption * 22;
        const poolGlow = ctx.createRadialGradient(g.x, g.y - g.height + 4, 4, g.x, g.y - g.height + 4, glowRadius);
        poolGlow.addColorStop(0, g.eruption > 0.2 ? "rgba(248, 113, 113, 0.55)" : "rgba(56, 189, 248, 0.45)");
        poolGlow.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.fillStyle = poolGlow;
        ctx.beginPath();
        ctx.arc(g.x, g.y - g.height + 4, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = "#3a4b59";
      ctx.beginPath();
      ctx.moveTo(g.x - g.width / 2, g.y);
      ctx.lineTo(g.x - g.width * 0.24, g.y - g.height);
      ctx.lineTo(g.x + g.width * 0.24, g.y - g.height);
      ctx.lineTo(g.x + g.width / 2, g.y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#6c8496";
      ctx.beginPath();
      ctx.ellipse(g.x, g.y - g.height, g.width * 0.25, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Active vs inactive vent pool
      ctx.fillStyle = g.active ? (g.eruption > 0.2 ? "#fb923c" : g.poolColor) : "#334155";
      ctx.beginPath();
      ctx.ellipse(g.x, g.y - g.height, g.width * 0.16, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Basic eruption jet effect when erupting
      if (g.active && g.eruption > 0.05) {
        const jetH = 55 + g.eruption * 110;
        const jetGrad = ctx.createLinearGradient(g.x, g.y - g.height, g.x, g.y - g.height - jetH);
        jetGrad.addColorStop(0, "rgba(186, 230, 253, 0.85)");
        jetGrad.addColorStop(1, "rgba(224, 242, 254, 0)");
        ctx.fillStyle = jetGrad;
        ctx.beginPath();
        ctx.moveTo(g.x - 6, g.y - g.height);
        ctx.lineTo(g.x - 14 - g.eruption * 8, g.y - g.height - jetH);
        ctx.lineTo(g.x + 14 + g.eruption * 8, g.y - g.height - jetH);
        ctx.lineTo(g.x + 6, g.y - g.height);
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  function drawSteam() {
    const pressureFactor = 0.6 + (uiState.pressurePsi / 100) * 1.4;
    const maxHeight = 120 + (uiState.pressurePsi / 100) * 90;

    steamParticles.forEach((p) => {
      const g = geysers[p.geyserIndex];
      if (!g.active) return;

      const progress = p.yOffset / maxHeight;
      const alpha = p.alpha * (1 - progress) * (0.8 + g.eruption * 0.5);

      ctx.fillStyle = `rgba(224, 242, 254, ${Math.max(0, Math.min(0.65, alpha)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(
        g.x + p.xOffset + Math.sin(p.yOffset * 0.04) * 6,
        g.y - g.height - 8 - p.yOffset,
        p.radius * (0.7 + progress * 0.9),
        0,
        Math.PI * 2
      );
      ctx.fill();

      p.yOffset += p.speed * pressureFactor * (1 + g.eruption * 0.9);
      if (p.yOffset > maxHeight) {
        p.yOffset = 0;
        p.xOffset = (Math.random() - 0.5) * 18;
      }
    });
  }

  function drawTitle() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "rgba(13, 19, 26, 0.55)";
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 240, 20, 480, 68, 10);
    ctx.fill();

    ctx.strokeStyle = "rgba(125, 211, 252, 0.28)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#e0f2fe";
    ctx.font = "800 28px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("GEYSER POTENTIOMETER", WIDTH / 2, 45);

    ctx.fillStyle = "#7dd3fc";
    ctx.font = "600 12px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(`LEVEL ${uiState.level}  •  ${uiState.levelName}`, WIDTH / 2, 71);

    // Beginner-friendly tutorial hint
    ctx.fillStyle = "rgba(13, 19, 26, 0.55)";
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 210, 94, 420, 22, 6);
    ctx.fill();

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 11px system-ui, sans-serif";
    ctx.fillText("Drag slider or press ← / → to match Target A & B voltages", WIDTH / 2, 105);

    ctx.restore();
  }

  function drawResourceHUD() {
    const hudX = 18;
    const hudY = 18;
    const hudW = 210;
    const hudH = 56;

    ctx.save();
    ctx.fillStyle = "rgba(13, 19, 26, 0.72)";
    ctx.beginPath();
    ctx.roundRect(hudX, hudY, hudW, hudH, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(125, 211, 252, 0.25)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const energyPct = Math.round((uiState.energy / uiState.maxEnergy) * 100);
    const energyColor = energyPct > 50 ? "#34d399" : energyPct > 20 ? "#f59e0b" : "#ef4444";

    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 10px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("ELECTRICAL ENERGY", hudX + 10, hudY + 8);

    ctx.fillStyle = energyColor;
    ctx.font = "700 12px monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${energyPct}%`, hudX + hudW - 10, hudY + 7);

    // Energy bar
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(hudX + 10, hudY + 25, hudW - 20, 8, 4);
    ctx.fill();

    ctx.fillStyle = energyColor;
    ctx.beginPath();
    ctx.roundRect(hudX + 10, hudY + 25, (hudW - 20) * (uiState.energy / uiState.maxEnergy), 8, 4);
    ctx.fill();

    // Net draw / status
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 9px monospace";
    ctx.textAlign = "left";
    const netText = uiState.energyDrainRate >= 0
      ? `NET: +${uiState.energyDrainRate.toFixed(2)}/s`
      : `NET: ${uiState.energyDrainRate.toFixed(2)}/s`;
    ctx.fillText(netText, hudX + 10, hudY + 39);

    ctx.textAlign = "right";
    ctx.fillStyle = "#7dd3fc";
    ctx.fillText(`PSI: ${Math.round(uiState.pressurePsi)}/100`, hudX + hudW - 10, hudY + 39);
    ctx.restore();
  }

  function drawObjectiveHUD() {
    const obj = uiState.objective;
    const hudW = 210;
    const hudH = 56;
    const hudX = WIDTH - hudW - 18;
    const hudY = 18;

    const metA = Math.abs(uiState.motorA.voltage - obj.targetA) <= obj.tolerance;
    const metB = Math.abs(uiState.motorB.voltage - obj.targetB) <= obj.tolerance;

    ctx.save();
    ctx.fillStyle = obj.completed ? "rgba(20, 83, 45, 0.85)" : "rgba(13, 19, 26, 0.72)";
    ctx.beginPath();
    ctx.roundRect(hudX, hudY, hudW, hudH, 8);
    ctx.fill();
    ctx.strokeStyle = obj.completed ? "#4ade80" : "rgba(125, 211, 252, 0.25)";
    ctx.lineWidth = obj.completed ? 1.5 : 1;
    ctx.stroke();

    ctx.fillStyle = obj.completed ? "#4ade80" : "#94a3b8";
    ctx.font = "700 10px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(
      obj.completed ? "OBJECTIVE COMPLETE!" : `OBJECTIVE #${obj.completedCount + 1}`,
      hudX + 10,
      hudY + 8
    );

    ctx.fillStyle = "#7dd3fc";
    ctx.font = "700 10px monospace";
    ctx.textAlign = "right";
    const timeTag = uiState.level >= 3 ? ` • ${Math.ceil(obj.timeLeft || 0)}s` : "";
    ctx.fillText(`DONE: ${obj.completedCount}/${obj.totalObjectives}${timeTag}`, hudX + hudW - 10, hudY + 8);

    // Target A
    ctx.fillStyle = metA ? "#4ade80" : "#38bdf8";
    ctx.font = "700 12px monospace";
    ctx.textAlign = "left";
    ctx.fillText(`A: ${obj.targetA.toFixed(1)}V ${metA ? "✓" : ""}`, hudX + 10, hudY + 28);

    // Target B
    ctx.fillStyle = metB ? "#4ade80" : "#34d399";
    ctx.textAlign = "right";
    ctx.fillText(`B: ${obj.targetB.toFixed(1)}V ${metB ? "✓" : ""}`, hudX + hudW - 10, hudY + 28);

    ctx.restore();
  }

  function drawPanelCard(x, y, w, h, title) {
    ctx.fillStyle = "#16212e";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();

    ctx.strokeStyle = "#2d4359";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 11px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(title, x + 12, y + 9);
  }

  function drawPotentiometerPanel(x, y, w, h) {
    drawPanelCard(x, y, w, h, `POTENTIOMETER • NODE ${uiState.activeNodeIndex + 1}`);

    // Node station switcher pills (N1 / N2)
    uiState.nodes.forEach((node, idx) => {
      const pillW = 46;
      const pillX = x + w - 12 - (uiState.nodes.length - idx) * (pillW + 4);
      const pillY = y + 6;
      const isSelected = idx === uiState.activeNodeIndex;

      ctx.fillStyle = isSelected ? "rgba(56, 189, 248, 0.25)" : "rgba(30, 41, 59, 0.7)";
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, 16, 4);
      ctx.fill();

      ctx.strokeStyle = isSelected ? "#38bdf8" : "#334155";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = isSelected ? "#e0f2fe" : "#94a3b8";
      ctx.font = "700 9px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`N${node.id}:${node.voltageA.toFixed(0)}V`, pillX + pillW / 2, pillY + 8);
    });

    const pot = uiState.potentiometer;
    const trackX = x + 18;
    const trackW = w - 36;
    const trackY = y + 48;
    const trackH = 12;

    // Store bounds for pointer hit-testing
    potTrackBounds.x = trackX;
    potTrackBounds.y = trackY;
    potTrackBounds.w = trackW;
    potTrackBounds.h = trackH;

    // Terminal labels (plus dual-node markers in Level 2)
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 9px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("TAP A", trackX, trackY - 14);
    if (uiState.level === 2) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#fb923c";
      ctx.fillText("NODE 1", trackX + trackW * 0.25, trackY - 14);
      ctx.fillText("NODE 2", trackX + trackW * 0.75, trackY - 14);
    }
    ctx.fillStyle = "#94a3b8";
    ctx.textAlign = "right";
    ctx.fillText("TAP B", trackX + trackW, trackY - 14);

    // Track base
    ctx.fillStyle = "#0e151f";
    ctx.beginPath();
    ctx.roundRect(trackX, trackY, trackW, trackH, 6);
    ctx.fill();
    ctx.strokeStyle = "#2b4054";
    ctx.lineWidth = 1;
    ctx.stroke();

    const wiperX = trackX + trackW * pot.position;

    // Left (Tap A) & Right (Tap B) voltage distribution bars along the track
    ctx.fillStyle = "rgba(56, 189, 248, 0.55)";
    ctx.beginPath();
    ctx.roundRect(trackX + 2, trackY + 2, Math.max(0, wiperX - trackX - 2), trackH - 4, 4);
    ctx.fill();

    ctx.fillStyle = "rgba(52, 211, 153, 0.55)";
    ctx.beginPath();
    ctx.roundRect(wiperX, trackY + 2, Math.max(0, trackX + trackW - wiperX - 2), trackH - 4, 4);
    ctx.fill();

    // Tick marks along track
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      const tx = trackX + (trackW * i) / 10;
      ctx.beginPath();
      ctx.moveTo(tx, trackY + trackH + 3);
      ctx.lineTo(tx, trackY + trackH + (i % 5 === 0 ? 8 : 5));
      ctx.stroke();
    }

    // Visual feedback glow when dragging, hovered, or recently moved
    const feedbackStrength = pot.isDragging ? 1 : Math.max(pot.moveFeedback, pot.isHovered ? 0.45 : 0);
    if (feedbackStrength > 0.02) {
      const glow = ctx.createRadialGradient(wiperX, trackY + trackH / 2, 2, wiperX, trackY + trackH / 2, 22);
      glow.addColorStop(0, `rgba(125, 211, 252, ${(0.55 * feedbackStrength).toFixed(3)})`);
      glow.addColorStop(1, "rgba(125, 211, 252, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(wiperX, trackY + trackH / 2, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Movable wiper contact
    ctx.fillStyle = pot.isDragging ? "#e0f2fe" : "#cbd5e1";
    ctx.beginPath();
    ctx.roundRect(wiperX - 7, trackY - 5, 14, trackH + 10, 4);
    ctx.fill();
    ctx.strokeStyle = pot.isDragging ? "#38bdf8" : "#475569";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Wiper center contact line
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wiperX, trackY - 1);
    ctx.lineTo(wiperX, trackY + trackH + 1);
    ctx.stroke();

    // Voltage distribution readouts (ready for Motor A & Motor B)
    const boxY = y + 78;
    const boxW = (w - 36) / 2;
    const boxes = [
      {
        label: `TAP A (${pot.percentA}%)`,
        value: `${pot.voltageA.toFixed(1)} V`,
        bx: x + 14,
        color: "#38bdf8",
      },
      {
        label: `TAP B (${pot.percentB}%)`,
        value: `${pot.voltageB.toFixed(1)} V`,
        bx: x + 22 + boxW,
        color: "#34d399",
      },
    ];

    boxes.forEach((b) => {
      ctx.fillStyle = "#0e151f";
      ctx.beginPath();
      ctx.roundRect(b.bx, boxY, boxW, 34, 6);
      ctx.fill();
      ctx.strokeStyle = "#243547";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#64748b";
      ctx.font = "700 8px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(b.label, b.bx + 7, boxY + 6);

      ctx.fillStyle = b.color;
      ctx.font = "700 13px monospace";
      ctx.textAlign = "right";
      ctx.fillText(b.value, b.bx + boxW - 7, boxY + 15);
    });
  }

  function drawPressureAndStatusPanel(x, y, w, h) {
    drawPanelCard(x, y, w, h, "CENTRAL PRESSURE GAUGE");

    const pState = uiState.pressureState || "SAFE";
    const stateColor =
      pState === "CRITICAL" ? "#ef4444" : pState === "WARNING" ? "#f59e0b" : "#34d399";

    // Zone badge in top-right of panel
    ctx.fillStyle =
      pState === "CRITICAL"
        ? "rgba(239, 68, 68, 0.2)"
        : pState === "WARNING"
        ? "rgba(245, 158, 11, 0.2)"
        : "rgba(34, 197, 94, 0.16)";
    ctx.beginPath();
    ctx.roundRect(x + w - 76, y + 6, 64, 16, 4);
    ctx.fill();

    ctx.fillStyle = stateColor;
    ctx.font = "700 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pState, x + w - 44, y + 14);

    const cx = x + w / 2;
    const cy = y + 76;
    const r = 42;
    const startA = Math.PI * 0.85;
    const endA = Math.PI * 2.15;

    // Zone arcs: Green (safe), Amber (warning), Red (critical)
    const zones = [
      { from: 0, to: 0.6, color: "#22c55e" },
      { from: 0.6, to: 0.82, color: "#f59e0b" },
      { from: 0.82, to: 1.0, color: "#ef4444" },
    ];

    ctx.lineWidth = 7;
    ctx.lineCap = "butt";
    zones.forEach((z) => {
      ctx.strokeStyle = z.color;
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        r,
        startA + (endA - startA) * z.from,
        startA + (endA - startA) * z.to
      );
      ctx.stroke();
    });

    // Needle
    const ratio = Math.max(0, Math.min(1, uiState.pressurePsi / 100));
    const needleA = startA + (endA - startA) * ratio;
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needleA) * (r - 6), cy + Math.sin(needleA) * (r - 6));
    ctx.stroke();

    ctx.fillStyle = "#94a3b8";
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // PSI readout
    ctx.fillStyle = stateColor;
    ctx.font = "700 13px monospace";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(uiState.pressurePsi)} PSI`, cx, cy + 16);

    // Game status display bar at bottom of center panel
    ctx.fillStyle = "#0e151f";
    ctx.beginPath();
    ctx.roundRect(x + 12, y + h - 28, w - 24, 20, 4);
    ctx.fill();

    ctx.fillStyle = stateColor;
    ctx.font = "700 10px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(uiState.statusText, cx, y + h - 18);
  }

  function drawMotorRow(x, y, w, label, motor, accentColor) {
    ctx.fillStyle = "#0e151f";
    ctx.beginPath();
    ctx.roundRect(x, y, w, 40, 6);
    ctx.fill();
    ctx.strokeStyle = motor.active ? "#2d4a63" : "#1e293b";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Animated rotor icon
    const rotorX = x + 18;
    const rotorY = y + 20;
    const rotorR = 10;
    ctx.save();
    ctx.translate(rotorX, rotorY);
    ctx.rotate(motor.angle);
    ctx.strokeStyle = motor.active ? accentColor : "#475569";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, rotorR, 0, Math.PI * 2);
    ctx.moveTo(-rotorR + 2, 0);
    ctx.lineTo(rotorR - 2, 0);
    ctx.moveTo(0, -rotorR + 2);
    ctx.lineTo(0, rotorR - 2);
    ctx.stroke();
    ctx.restore();

    // Label
    ctx.fillStyle = motor.active ? "#e2e8f0" : "#64748b";
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + 36, y + 13);

    // Active / Inactive status badge
    ctx.fillStyle = motor.active ? "rgba(34, 197, 94, 0.16)" : "rgba(100, 116, 139, 0.16)";
    ctx.beginPath();
    ctx.roundRect(x + 98, y + 6, 58, 15, 4);
    ctx.fill();

    ctx.fillStyle = motor.active ? "#4ade80" : "#94a3b8";
    ctx.font = "700 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(motor.active ? "ACTIVE" : "INACTIVE", x + 127, y + 13.5);

    // Individual voltage readout
    ctx.fillStyle = motor.active ? accentColor : "#64748b";
    ctx.font = "700 12px monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${motor.voltage.toFixed(1)} V`, x + w - 10, y + 13);

    // Load bar
    const barX = x + 36;
    const barY = y + 27;
    const barW = w - 46;
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(barX, barY, barW, 6);
    ctx.fillStyle = motor.active ? accentColor : "#475569";
    ctx.fillRect(barX, barY, barW * motor.load, 6);
  }

  function drawMotorsPanel(x, y, w, h) {
    drawPanelCard(x, y, w, h, "MOTOR SYSTEMS (A & B)");
    drawMotorRow(x + 12, y + 32, w - 24, "MOTOR A", uiState.motorA, "#38bdf8");
    drawMotorRow(x + 12, y + 78, w - 24, "MOTOR B", uiState.motorB, "#34d399");
  }

  function drawControlStation() {
    // Console background
    const consoleGrad = ctx.createLinearGradient(0, CONSOLE_Y, 0, HEIGHT);
    consoleGrad.addColorStop(0, "#1c2836");
    consoleGrad.addColorStop(1, "#0f1720");
    ctx.fillStyle = consoleGrad;
    ctx.fillRect(0, CONSOLE_Y, WIDTH, CONSOLE_H);

    // Top metallic trim
    ctx.fillStyle = "#3b5268";
    ctx.fillRect(0, CONSOLE_Y, WIDTH, 3);

    const pad = 16;
    const panelY = CONSOLE_Y + 12;
    const panelH = CONSOLE_H - 22;
    const panelW = (WIDTH - pad * 4) / 3;

    drawPotentiometerPanel(pad, panelY, panelW, panelH);
    drawPressureAndStatusPanel(pad * 2 + panelW, panelY, panelW, panelH);
    drawMotorsPanel(pad * 3 + panelW * 2, panelY, panelW, panelH);
  }

  const PRESSURE_WARNING_PSI = 60;
  const PRESSURE_CRITICAL_PSI = 82;

  function updateResources() {
    const hasPower = uiState.energy > 0.5;
    if (!hasPower) {
      uiState.motorA.active = false;
      uiState.motorB.active = false;
    } else {
      uiState.motorA.active = uiState.potentiometer.voltageA >= MOTOR_ACTIVE_THRESHOLD_V;
      uiState.motorB.active = uiState.potentiometer.voltageB >= MOTOR_ACTIVE_THRESHOLD_V;
    }

    const motorDraw =
      (uiState.motorA.active ? uiState.motorA.load * 0.04 : 0) +
      (uiState.motorB.active ? uiState.motorB.load * 0.04 : 0);
    const passiveRecharge = 0.025;
    const netPerFrame = passiveRecharge - motorDraw;

    uiState.energyDrainRate = netPerFrame * 60;
    uiState.energy = Math.max(0, Math.min(uiState.maxEnergy, uiState.energy + netPerFrame));
  }

  function updatePressure() {
    updateResources();
    // Rapidly changing pressure cycles in Level 5
    uiState.cycleTime += uiState.level === 5 ? 0.032 : 0.015;

    // Geothermal wave + level buildup + random fluctuations (Level 3+) vs motor venting relief
    const wave = Math.sin(uiState.cycleTime) * 0.025;
    const fluctuation = uiState.level >= 3 ? (Math.random() - 0.48) * 0.06 : 0;
    const baseBuildup = (LEVELS[uiState.level] || LEVELS[1]).buildup;
    const relief =
      (uiState.motorA.active ? uiState.motorA.load * 0.035 : 0) +
      (uiState.motorB.active ? uiState.motorB.load * 0.035 : 0);

    if (uiState.pressurePsi >= PRESSURE_CRITICAL_PSI) {
      uiState.eruptionCycleActive = true;
    } else if (uiState.eruptionCycleActive && uiState.pressurePsi <= 52) {
      uiState.eruptionCycleActive = false;
    }

    const eruptionVent = uiState.eruptionCycleActive ? -0.11 : 0;
    uiState.pressurePsi = Math.max(
      0,
      Math.min(100, uiState.pressurePsi + baseBuildup + wave + fluctuation - relief + eruptionVent)
    );

    const psi = uiState.pressurePsi;
    if (uiState.eruptionCycleActive || psi >= PRESSURE_CRITICAL_PSI) {
      uiState.pressureState = "CRITICAL";
      uiState.statusText = "ERUPTION CYCLE ACTIVE • ROUTES BLOCKED!";
    } else if (psi >= PRESSURE_WARNING_PSI) {
      uiState.pressureState = "WARNING";
      uiState.statusText = "WARNING: PRESSURE APPROACHING REDLINE";
    } else {
      uiState.pressureState = "SAFE";
      if (uiState.motorA.active && uiState.motorB.active) {
        uiState.statusText = "SYSTEM READY • MOTORS A & B ACTIVE";
      } else if (uiState.motorA.active) {
        uiState.statusText = "MOTOR A ACTIVE • MOTOR B INACTIVE";
      } else if (uiState.motorB.active) {
        uiState.statusText = "MOTOR B ACTIVE • MOTOR A INACTIVE";
      } else {
        uiState.statusText = "MOTORS IDLE • LOW VOLTAGE";
      }
    }
  }

  function updateVents() {
    const isWarning = uiState.pressurePsi >= PRESSURE_WARNING_PSI;
    const isErupting = uiState.eruptionCycleActive || uiState.pressurePsi >= PRESSURE_CRITICAL_PSI;

    geysers[0].active = uiState.motorA.active || isWarning || isErupting;
    geysers[1].active = true;
    geysers[2].active = uiState.motorB.active || isWarning || isErupting;
    if (geysers[3]) geysers[3].active = uiState.motorA.active || isWarning || isErupting;
    if (geysers[4]) geysers[4].active = uiState.motorB.active || isWarning || isErupting;

    const targetEruption = isErupting ? 0.75 + 0.25 * Math.sin(performance.now() * 0.01) : 0;
    geysers.forEach((g) => {
      g.eruption += (targetEruption - g.eruption) * 0.08;
    });
  }

  function checkObjective() {
    if (uiState.levelComplete) return;

    const obj = uiState.objective;
    const safePressure = !uiState.eruptionCycleActive && uiState.pressurePsi < PRESSURE_CRITICAL_PSI;
    const bothActive = uiState.motorA.active && uiState.motorB.active;
    const metA = Math.abs(uiState.motorA.voltage - obj.targetA) <= obj.tolerance;
    const metB = Math.abs(uiState.motorB.voltage - obj.targetB) <= obj.tolerance;

    if (uiState.level >= 3 && obj.timeLeft > 0) {
      obj.timeLeft = Math.max(0, obj.timeLeft - 1 / 60);
      if (obj.timeLeft === 0) {
        uiState.pressurePsi = Math.min(100, uiState.pressurePsi + 6);
        obj.timeLeft = 25;
      }
    }

    if (safePressure && bothActive && metA && metB) {
      obj.completed = true;
      obj.completeTimer += 1;
      if (obj.completeTimer >= 60) {
        obj.completedCount += 1;
        obj.completed = false;
        obj.completeTimer = 0;

        if (obj.completedCount >= obj.totalObjectives) {
          uiState.levelComplete = true;
          if (uiState.level < 5) {
            uiState.unlockedLevel = Math.max(uiState.unlockedLevel, uiState.level + 1);
          }
          uiState.statusText = `LEVEL ${uiState.level} COMPLETE • PRESS M FOR LEVELS`;
        } else {
          // Generate next beginner-friendly target pair (between 2.5V and 9.5V)
          const nextA = +(2.5 + Math.random() * 7.0).toFixed(1);
          obj.targetA = nextA;
          obj.targetB = +(uiState.potentiometer.voltageIn - nextA).toFixed(1);
          if (uiState.level >= 3) obj.timeLeft = 25;
        }
      }
    } else {
      obj.completed = false;
      obj.completeTimer = 0;
    }
  }

  function drawLevelCompleteOverlay() {
    if (!uiState.levelComplete) return;

    ctx.save();
    ctx.fillStyle = "rgba(10, 16, 24, 0.78)";
    ctx.fillRect(0, 0, WIDTH, CONSOLE_Y);

    ctx.fillStyle = "#16212e";
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 210, 130, 420, 150, 12);
    ctx.fill();
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = uiState.level === 5 ? "#facc15" : "#4ade80";
    ctx.font = "800 26px system-ui, sans-serif";
    ctx.fillText(
      uiState.level === 5 ? "ULTIMATE VICTORY!" : `LEVEL ${uiState.level} COMPLETE!`,
      WIDTH / 2,
      175
    );

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 14px system-ui, sans-serif";
    ctx.fillText(
      uiState.level === 5
        ? "All 5 geothermal basins stabilized!"
        : `All ${uiState.objective.totalObjectives} geothermal voltage objectives achieved.`,
      WIDTH / 2,
      212
    );

    ctx.fillStyle = "#7dd3fc";
    ctx.font = "700 13px monospace";
    const prompt = uiState.level < 5
      ? `Press [N] for Level ${uiState.level + 1}  •  [M] Levels  •  [R] Replay`
      : "ALL 5 LEVELS COMPLETE!  •  [M] Levels  •  [R] Replay";
    ctx.fillText(prompt, WIDTH / 2, 248);
    ctx.restore();
  }

  function drawLevelSelectOverlay() {
    if (!uiState.showLevelSelect) return;

    ctx.save();
    ctx.fillStyle = "rgba(10, 16, 24, 0.86)";
    ctx.fillRect(0, 0, WIDTH, CONSOLE_Y);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e0f2fe";
    ctx.font = "800 24px system-ui, sans-serif";
    ctx.fillText("SELECT GEOTHERMAL BASIN (1–5)", WIDTH / 2, 48);

    const cardW = 166;
    const cardH = 220;
    const gap = 14;
    const startX = (WIDTH - (cardW * 5 + gap * 4)) / 2;
    const cardY = 92;

    for (let i = 1; i <= 5; i++) {
      const cfg = LEVELS[i];
      const unlocked = i <= uiState.unlockedLevel;
      const isCurrent = i === uiState.level;
      const cx = startX + (i - 1) * (cardW + gap);

      ctx.fillStyle = unlocked ? "#16212e" : "#0f172a";
      ctx.beginPath();
      ctx.roundRect(cx, cardY, cardW, cardH, 10);
      ctx.fill();

      ctx.strokeStyle = isCurrent ? "#38bdf8" : unlocked ? "#334155" : "#1e293b";
      ctx.lineWidth = isCurrent ? 2 : 1;
      ctx.stroke();

      ctx.fillStyle = unlocked ? cfg.poolColor : "#475569";
      ctx.font = "800 22px system-ui, sans-serif";
      ctx.fillText(`LVL ${i}`, cx + cardW / 2, cardY + 34);

      ctx.fillStyle = unlocked ? "#e2e8f0" : "#64748b";
      ctx.font = "700 11px system-ui, sans-serif";
      ctx.fillText(cfg.name, cx + cardW / 2, cardY + 72);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "500 10px monospace";
      ctx.fillText(`OBJ: ${cfg.totalObjectives}  •  ±${cfg.tolerance}V`, cx + cardW / 2, cardY + 115);

      ctx.fillStyle = unlocked ? "#4ade80" : "#ef4444";
      ctx.font = "700 12px monospace";
      ctx.fillText(unlocked ? `PRESS [${i}]` : "LOCKED", cx + cardW / 2, cardY + 175);
    }

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillText("Press [1–5] to start an unlocked level or [M] to close", WIDTH / 2, 348);
    ctx.restore();
  }

  const TUTORIAL_STEPS = [
    "STEP 1/4 • POTENTIOMETER: Splits 12.0V between Motor A & Motor B. Move the slider to begin.",
    "STEP 2/4 • WIPER CONTACT: Drag the wiper along the track or press ← / → (A / D).",
    "STEP 3/4 • VOLTAGE DIVISION: Left boosts Motor A; Right boosts Motor B.",
    "STEP 4/4 • PRESSURE: Active motors vent steam to keep PSI safe. Match Target A & B!",
  ];

  function updateTutorial() {
    const tut = uiState.tutorial;
    if (tut.step >= TUTORIAL_STEPS.length || uiState.levelComplete) return;

    tut.timer += 1;
    if (tut.step === 0 && tut.movedSlider) {
      tut.step = 1;
      tut.timer = 0;
      tut.movedSlider = false;
    } else if (tut.step === 1 && (tut.movedSlider || tut.timer > 180)) {
      tut.step = 2;
      tut.timer = 0;
      tut.movedSlider = false;
    } else if (tut.step === 2 && tut.timer > 180) {
      tut.step = 3;
      tut.timer = 0;
    } else if (tut.step === 3 && uiState.objective.completedCount >= 1) {
      tut.step = 4;
    }
  }

  function drawTutorialBanner() {
    const tut = uiState.tutorial;
    if (tut.step >= TUTORIAL_STEPS.length || uiState.levelComplete) return;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 290, 94, 580, 26, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#e0f2fe";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(TUTORIAL_STEPS[tut.step], WIDTH / 2, 107);
    ctx.restore();
  }

  function drawIndustrialPipelines() {
    if (uiState.level < 4) return;

    ctx.save();
    // Main horizontal steam pipeline
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(40, GROUND_Y - 82);
    ctx.lineTo(WIDTH - 40, GROUND_Y - 82);
    ctx.stroke();

    // Inner pressure flow indicator
    const flowColor = uiState.pressureState === "CRITICAL" ? "#ef4444" : "#22d3ee";
    ctx.strokeStyle = flowColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, GROUND_Y - 82);
    ctx.lineTo(WIDTH - 40, GROUND_Y - 82);
    ctx.stroke();

    // Pressure release valve badge
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 70, GROUND_Y - 96, 140, 26, 6);
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#e0f2fe";
    ctx.font = "700 10px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("[V] RELEASE VALVE", WIDTH / 2, GROUND_Y - 83);

    // Moving steam hazard
    const hazardX = WIDTH / 2 + Math.sin(performance.now() * 0.0018) * 320;
    const hazardY = GROUND_Y - 48;
    ctx.fillStyle = "rgba(226, 232, 240, 0.35)";
    ctx.beginPath();
    ctx.arc(hazardX, hazardY, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMainMenuOverlay() {
    if (!uiState.showMainMenu) return;

    ctx.save();
    ctx.fillStyle = "rgba(10, 16, 24, 0.88)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#7dd3fc";
    ctx.font = "800 40px system-ui, sans-serif";
    ctx.fillText("G1310: GEYSER POTENTIOMETER", WIDTH / 2, HEIGHT / 2 - 70);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 16px system-ui, sans-serif";
    ctx.fillText("Balance voltage, manage geothermal pressure, and stabilize all 5 basins.", WIDTH / 2, HEIGHT / 2 - 20);

    ctx.fillStyle = "#4ade80";
    ctx.font = "700 16px monospace";
    ctx.fillText("Press [ENTER] or [SPACE] to Start", WIDTH / 2, HEIGHT / 2 + 40);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 13px monospace";
    ctx.fillText("Press [M] for Level Select  •  [P] Pause  •  [Tab] Switch Node", WIDTH / 2, HEIGHT / 2 + 80);
    ctx.restore();
  }

  function drawPauseOverlay() {
    if (!uiState.isPaused) return;

    ctx.save();
    ctx.fillStyle = "rgba(10, 16, 24, 0.72)";
    ctx.fillRect(0, 0, WIDTH, CONSOLE_Y);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#facc15";
    ctx.font = "800 32px system-ui, sans-serif";
    ctx.fillText("PAUSED", WIDTH / 2, 175);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 14px monospace";
    ctx.fillText("Press [P] or [ESC] to Resume", WIDTH / 2, 215);
    ctx.restore();
  }

  function render() {
    if (!uiState.showMainMenu && !uiState.showLevelSelect && !uiState.isPaused) {
      updatePressure();
      updateVents();
      checkObjective();
      updateProbe();
      updateTutorial();
    }

    const pot = uiState.potentiometer;
    const keySpeed = 0.015;
    if (keysPressed.left && !keysPressed.right) {
      updatePotentiometer(pot.targetPosition - keySpeed);
    } else if (keysPressed.right && !keysPressed.left) {
      updatePotentiometer(pot.targetPosition + keySpeed);
    }

    if (Math.abs(pot.targetPosition - pot.position) > 0.0005) {
      pot.position += (pot.targetPosition - pot.position) * 0.28;
      updatePotentiometer(pot.targetPosition);
    } else if (pot.position !== pot.targetPosition) {
      pot.position = pot.targetPosition;
      updatePotentiometer(pot.targetPosition, true);
    }

    if (pot.moveFeedback > 0) {
      pot.moveFeedback = Math.max(0, pot.moveFeedback - 0.04);
    }

    if (uiState.motorA.active) {
      uiState.motorA.angle += 0.02 + uiState.motorA.load * 0.14;
    }
    if (uiState.motorB.active) {
      uiState.motorB.angle += 0.02 + uiState.motorB.load * 0.14;
    }

    drawSkyAndAtmosphere();
    drawDistantRidges();
    drawGroundAndPlatforms();
    drawRocks();
    drawIndustrialPipelines();
    drawGeysers();
    drawProbe();
    drawSteam();
    drawTitle();
    drawTutorialBanner();
    drawResourceHUD();
    drawObjectiveHUD();
    drawLevelCompleteOverlay();
    drawLevelSelectOverlay();
    drawPauseOverlay();
    drawControlStation();
    drawMainMenuOverlay();

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();

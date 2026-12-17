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
  const GROUND_Y = 420;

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
    { x: 185, y: GROUND_Y + 6, width: 64, height: 34, poolColor: "#38bdf8" },
    { x: 480, y: GROUND_Y + 2, width: 82, height: 42, poolColor: "#22d3ee" },
    { x: 785, y: GROUND_Y + 8, width: 68, height: 36, poolColor: "#38bdf8" },
  ];

  function drawSkyAndAtmosphere() {
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, "#121c2b");
    sky.addColorStop(0.55, "#1f3247");
    sky.addColorStop(1, "#334e5e");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle geothermal horizon glow
    const glow = ctx.createRadialGradient(WIDTH / 2, GROUND_Y, 40, WIDTH / 2, GROUND_Y, 460);
    glow.addColorStop(0, "rgba(56, 189, 248, 0.18)");
    glow.addColorStop(0.5, "rgba(251, 146, 60, 0.08)");
    glow.addColorStop(1, "rgba(18, 28, 43, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, GROUND_Y + 40);
  }

  function drawDistantRidges() {
    // Far volcanic ridge
    ctx.fillStyle = "#192838";
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(0, 295);
    ctx.lineTo(130, 235);
    ctx.lineTo(260, 275);
    ctx.lineTo(410, 210);
    ctx.lineTo(560, 265);
    ctx.lineTo(710, 220);
    ctx.lineTo(850, 260);
    ctx.lineTo(WIDTH, 230);
    ctx.lineTo(WIDTH, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Midground basalt cliffs
    ctx.fillStyle = "#223446";
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(0, 335);
    ctx.lineTo(110, 310);
    ctx.lineTo(210, 345);
    ctx.lineTo(350, 295);
    ctx.lineTo(490, 340);
    ctx.lineTo(640, 305);
    ctx.lineTo(770, 340);
    ctx.lineTo(900, 300);
    ctx.lineTo(WIDTH, 325);
    ctx.lineTo(WIDTH, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  function drawGroundAndPlatforms() {
    // Main basin floor
    const groundGrad = ctx.createLinearGradient(0, GROUND_Y, 0, HEIGHT);
    groundGrad.addColorStop(0, "#2b3945");
    groundGrad.addColorStop(0.25, "#1f2933");
    groundGrad.addColorStop(1, "#111820");
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, GROUND_Y, WIDTH, HEIGHT - GROUND_Y);

    // Top mineral crust highlight
    ctx.fillStyle = "#4b6273";
    ctx.fillRect(0, GROUND_Y, WIDTH, 6);

    // Elevated rock platforms
    const platforms = [
      { x: 65, y: 345, w: 150, h: 22 },
      { x: 300, y: 310, w: 140, h: 20 },
      { x: 545, y: 325, w: 155, h: 20 },
      { x: 750, y: 350, w: 145, h: 22 },
    ];

    platforms.forEach((p) => {
      // Platform shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
      ctx.fillRect(p.x + 4, p.y + 6, p.w, p.h);

      // Platform body
      ctx.fillStyle = "#334352";
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 6);
      ctx.fill();

      // Platform top rim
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

    // Rock highlight facet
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
    drawRock(55, GROUND_Y + 2, 1.1);
    drawRock(285, GROUND_Y + 4, 0.85);
    drawRock(390, GROUND_Y + 3, 1.0);
    drawRock(620, GROUND_Y + 4, 0.95);
    drawRock(705, GROUND_Y + 2, 0.75);
    drawRock(905, GROUND_Y + 4, 1.15);
  }

  function drawGeysers() {
    geysers.forEach((g) => {
      // Mineral pool glow
      const poolGlow = ctx.createRadialGradient(g.x, g.y - g.height + 4, 4, g.x, g.y - g.height + 4, 48);
      poolGlow.addColorStop(0, "rgba(56, 189, 248, 0.45)");
      poolGlow.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = poolGlow;
      ctx.beginPath();
      ctx.arc(g.x, g.y - g.height + 4, 48, 0, Math.PI * 2);
      ctx.fill();

      // Geyser cone
      ctx.fillStyle = "#3a4b59";
      ctx.beginPath();
      ctx.moveTo(g.x - g.width / 2, g.y);
      ctx.lineTo(g.x - g.width * 0.24, g.y - g.height);
      ctx.lineTo(g.x + g.width * 0.24, g.y - g.height);
      ctx.lineTo(g.x + g.width / 2, g.y);
      ctx.closePath();
      ctx.fill();

      // Mineral crust rim
      ctx.fillStyle = "#6c8496";
      ctx.beginPath();
      ctx.ellipse(g.x, g.y - g.height, g.width * 0.25, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hot water vent
      ctx.fillStyle = g.poolColor;
      ctx.beginPath();
      ctx.ellipse(g.x, g.y - g.height, g.width * 0.16, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawSteam() {
    steamParticles.forEach((p) => {
      const g = geysers[p.geyserIndex];
      const progress = p.yOffset / 150;
      const alpha = p.alpha * (1 - progress);

      ctx.fillStyle = `rgba(224, 242, 254, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(
        g.x + p.xOffset + Math.sin(p.yOffset * 0.04) * 6,
        g.y - g.height - 8 - p.yOffset,
        p.radius * (0.7 + progress * 0.8),
        0,
        Math.PI * 2
      );
      ctx.fill();

      p.yOffset += p.speed;
      if (p.yOffset > 150) {
        p.yOffset = 0;
        p.xOffset = (Math.random() - 0.5) * 18;
      }
    });
  }

  function drawTitle() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Subtle title backdrop
    ctx.fillStyle = "rgba(13, 19, 26, 0.55)";
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 270, 34, 540, 86, 12);
    ctx.fill();

    ctx.strokeStyle = "rgba(125, 211, 252, 0.28)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Main title
    ctx.fillStyle = "#e0f2fe";
    ctx.font = "800 36px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("GEYSER POTENTIOMETER", WIDTH / 2, 66);

    // Subtitle
    ctx.fillStyle = "#7dd3fc";
    ctx.font = "600 14px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("G1310  •  GEOTHERMAL BASIN", WIDTH / 2, 98);

    ctx.restore();
  }

  function render() {
    drawSkyAndAtmosphere();
    drawDistantRidges();
    drawGroundAndPlatforms();
    drawRocks();
    drawGeysers();
    drawSteam();
    drawTitle();

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();

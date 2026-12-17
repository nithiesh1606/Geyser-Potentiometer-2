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

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, "#101a26");
    gradient.addColorStop(1, "#192b3d");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle technical grid
    ctx.strokeStyle = "rgba(110, 175, 225, 0.08)";
    ctx.lineWidth = 1;
    const gridSize = 40;

    for (let x = gridSize; x < WIDTH; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }

    for (let y = gridSize; y < HEIGHT; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }
  }

  function drawInitialScreen() {
    drawBackground();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Title
    ctx.fillStyle = "#7dd3fc";
    ctx.font = "700 44px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("G1310: GEYSER POTENTIOMETER", WIDTH / 2, HEIGHT / 2 - 48);

    // Subtitle
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 20px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("Phase 1 – Project Setup Ready", WIDTH / 2, HEIGHT / 2 + 8);

    // Status badge
    ctx.fillStyle = "#94a3b8";
    ctx.font = "400 15px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("HTML5 Canvas initialized. Gameplay implementation pending.", WIDTH / 2, HEIGHT / 2 + 52);
  }

  drawInitialScreen();
})();

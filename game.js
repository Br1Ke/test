(function () {
  "use strict";

  const COLS = 10;
  const ROWS = 20;
  const BLOCK = 30;

  const SHAPES = {
    I: { color: "#00d4ff", matrix: [[1, 1, 1, 1]] },
    O: { color: "#ffd93d", matrix: [[1, 1], [1, 1]] },
    T: { color: "#b565ff", matrix: [[0, 1, 0], [1, 1, 1]] },
    S: { color: "#6bcb77", matrix: [[0, 1, 1], [1, 1, 0]] },
    Z: { color: "#ff6b6b", matrix: [[1, 1, 0], [0, 1, 1]] },
    J: { color: "#4d96ff", matrix: [[1, 0, 0], [1, 1, 1]] },
    L: { color: "#ff9f43", matrix: [[0, 0, 1], [1, 1, 1]] },
  };

  const PIECE_KEYS = Object.keys(SHAPES);

  const boardCanvas = document.getElementById("board");
  const nextCanvas = document.getElementById("next");
  const ctx = boardCanvas.getContext("2d");
  const nextCtx = nextCanvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const levelEl = document.getElementById("level");
  const linesEl = document.getElementById("lines");
  const overlay = document.getElementById("overlay");
  const overlayText = document.getElementById("overlay-text");

  let grid = createGrid();
  let piece = null;
  let nextPiece = null;
  let score = 0;
  let lines = 0;
  let level = 1;
  let dropInterval = 1000;
  let lastDrop = 0;
  let animId = null;
  let state = "idle"; // idle | playing | paused | gameover

  function createGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function randomPiece() {
    const key = PIECE_KEYS[(Math.random() * PIECE_KEYS.length) | 0];
    const { color, matrix } = SHAPES[key];
    return {
      key,
      color,
      matrix: matrix.map((row) => row.slice()),
      x: Math.floor((COLS - matrix[0].length) / 2),
      y: 0,
    };
  }

  function rotateMatrix(matrix) {
    const rows = matrix.length;
    const cols = matrix[0].length;
    const rotated = Array.from({ length: cols }, () => Array(rows).fill(0));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        rotated[c][rows - 1 - r] = matrix[r][c];
      }
    }
    return rotated;
  }

  function collides(p, offsetX = 0, offsetY = 0, matrix = p.matrix) {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const nx = p.x + c + offsetX;
        const ny = p.y + r + offsetY;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && grid[ny][nx]) return true;
      }
    }
    return false;
  }

  function mergePiece() {
    for (let r = 0; r < piece.matrix.length; r++) {
      for (let c = 0; c < piece.matrix[r].length; c++) {
        if (!piece.matrix[r][c]) continue;
        const y = piece.y + r;
        const x = piece.x + c;
        if (y >= 0) grid[y][x] = piece.color;
      }
    }
  }

  function clearLines() {
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (grid[r].every((cell) => cell)) {
        grid.splice(r, 1);
        grid.unshift(Array(COLS).fill(null));
        cleared++;
        r++;
      }
    }
    if (cleared > 0) {
      const points = [0, 100, 300, 500, 800][cleared] * level;
      score += points;
      lines += cleared;
      level = Math.floor(lines / 10) + 1;
      dropInterval = Math.max(100, 1000 - (level - 1) * 80);
      updateHUD();
    }
  }

  function spawnPiece() {
    piece = nextPiece || randomPiece();
    nextPiece = randomPiece();
    if (collides(piece, 0, 0)) {
      state = "gameover";
      showOverlay("游戏结束\n按 Enter 再来一局");
    }
    drawNext();
  }

  function lockAndContinue() {
    mergePiece();
    clearLines();
    spawnPiece();
  }

  function move(dx) {
    if (!piece || state !== "playing") return;
    if (!collides(piece, dx, 0)) piece.x += dx;
  }

  function rotate() {
    if (!piece || state !== "playing") return;
    const rotated = rotateMatrix(piece.matrix);
    const kicks = [0, -1, 1, -2, 2];
    for (const kick of kicks) {
      if (!collides(piece, kick, 0, rotated)) {
        piece.matrix = rotated;
        piece.x += kick;
        return;
      }
    }
  }

  function softDrop() {
    if (!piece || state !== "playing") return;
    if (!collides(piece, 0, 1)) {
      piece.y++;
      score += 1;
      updateHUD();
    } else {
      lockAndContinue();
    }
  }

  function hardDrop() {
    if (!piece || state !== "playing") return;
    while (!collides(piece, 0, 1)) {
      piece.y++;
      score += 2;
    }
    lockAndContinue();
    updateHUD();
  }

  function updateHUD() {
    scoreEl.textContent = String(score);
    levelEl.textContent = String(level);
    linesEl.textContent = String(lines);
  }

  function showOverlay(text) {
    overlayText.textContent = text;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function drawBlock(context, x, y, color, size) {
    const pad = 1;
    context.fillStyle = color;
    context.fillRect(x * size + pad, y * size + pad, size - pad * 2, size - pad * 2);
    context.fillStyle = "rgba(255,255,255,0.25)";
    context.fillRect(x * size + pad, y * size + pad, size - pad * 2, 3);
    context.fillStyle = "rgba(0,0,0,0.2)";
    context.fillRect(x * size + pad, y * size + size - pad - 3, size - pad * 2, 3);
  }

  function drawGrid() {
    ctx.fillStyle = "#0a0e14";
    ctx.fillRect(0, 0, boardCanvas.width, boardCanvas.height);

    ctx.strokeStyle = "#1a2230";
    ctx.lineWidth = 1;
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * BLOCK, 0);
      ctx.lineTo(c * BLOCK, ROWS * BLOCK);
      ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * BLOCK);
      ctx.lineTo(COLS * BLOCK, r * BLOCK);
      ctx.stroke();
    }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c]) drawBlock(ctx, c, r, grid[r][c], BLOCK);
      }
    }

    if (piece && state !== "idle") {
      for (let r = 0; r < piece.matrix.length; r++) {
        for (let c = 0; c < piece.matrix[r].length; c++) {
          if (piece.matrix[r][c]) {
            drawBlock(ctx, piece.x + c, piece.y + r, piece.color, BLOCK);
          }
        }
      }
    }
  }

  function drawNext() {
    nextCtx.fillStyle = "#0a0e14";
    nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (!nextPiece) return;
    const size = 24;
    const w = nextPiece.matrix[0].length;
    const h = nextPiece.matrix.length;
    const ox = ((nextCanvas.width / size - w) / 2) | 0;
    const oy = ((nextCanvas.height / size - h) / 2) | 0;
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        if (nextPiece.matrix[r][c]) {
          drawBlock(nextCtx, ox + c, oy + r, nextPiece.color, size);
        }
      }
    }
  }

  function tick(now) {
    if (state === "playing") {
      if (now - lastDrop >= dropInterval) {
        lastDrop = now;
        if (piece && !collides(piece, 0, 1)) {
          piece.y++;
        } else if (piece) {
          lockAndContinue();
        }
      }
      drawGrid();
    }
    animId = requestAnimationFrame(tick);
  }

  function startGame() {
    cancelAnimationFrame(animId);
    grid = createGrid();
    score = 0;
    lines = 0;
    level = 1;
    dropInterval = 1000;
    lastDrop = performance.now();
    nextPiece = randomPiece();
    piece = null;
    updateHUD();
    hideOverlay();
    state = "playing";
    spawnPiece();
    animId = requestAnimationFrame(tick);
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      showOverlay("已暂停\n按 P 继续");
    } else if (state === "paused") {
      state = "playing";
      hideOverlay();
      lastDrop = performance.now();
    }
  }

  document.addEventListener("keydown", (e) => {
    if (e.code === "Enter") {
      if (state === "idle" || state === "gameover") startGame();
      return;
    }
    if (e.code === "KeyP") {
      if (state === "playing" || state === "paused") togglePause();
      return;
    }
    if (state !== "playing") return;

    switch (e.code) {
      case "ArrowLeft":
        e.preventDefault();
        move(-1);
        drawGrid();
        break;
      case "ArrowRight":
        e.preventDefault();
        move(1);
        drawGrid();
        break;
      case "ArrowUp":
        e.preventDefault();
        rotate();
        drawGrid();
        break;
      case "ArrowDown":
        e.preventDefault();
        softDrop();
        drawGrid();
        break;
      case "Space":
        e.preventDefault();
        hardDrop();
        drawGrid();
        break;
      default:
        break;
    }
  });

  showOverlay("按 Enter 开始");
  drawGrid();
  drawNext();
})();

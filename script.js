const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const ui = {
  blueScore: document.getElementById('blueScore'),
  redScore: document.getElementById('redScore'),
  time: document.getElementById('matchTime'),
  list: document.getElementById('playerList'),
  goal: document.getElementById('goalMessage'),
  goalLabel: document.getElementById('goalLabel'),
  goalDetail: document.getElementById('goalDetail'),
  join: document.getElementById('joinPanel'),
  name: document.getElementById('nameInput'),
};

let width = 0;
let height = 0;
let dpr = 1;
let started = false;
let blueScore = 0;
let redScore = 0;
let matchSeconds = 120;
let lastTime = performance.now();
let goalLock = 0;

const keys = {};
const pointer = { active: false, x: 0, y: 0 };

const ball = { x: 0, y: 0, vx: 0, vy: 0, r: 17 };
const player = { x: 0, y: 0, vx: 0, vy: 0, r: 24, team: 'blue', name: 'Player', angle: 0, cooldown: 0, dash: 0 };
let bots = [];

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!started) resetPositions();
}

function resetPositions() {
  ball.x = width / 2;
  ball.y = height / 2;
  ball.vx = ball.vy = 0;
  player.x = width * .28;
  player.y = height * .52;
  player.vx = player.vy = 0;
  bots = [
    makeBot(width * .72, height * .34, 'red', 'Rex'),
    makeBot(width * .74, height * .66, 'red', 'Nova'),
    makeBot(width * .62, height * .50, 'red', 'Bolt'),
    makeBot(width * .15, height * .32, 'blue', 'Ace'),
    makeBot(width * .16, height * .68, 'blue', 'Sam'),
    makeBot(width * .38, height * .30, 'blue', 'Luna'),
  ];
}

function makeBot(x, y, team, name) {
  return { x, y, vx: 0, vy: 0, r: 22, team, name, angle: 0, cooldown: Math.random() * 1, dash: 0 };
}

function getField() {
  const padX = Math.max(55, width * .06);
  const padY = Math.max(82, height * .12);
  return { left: padX, right: width - padX, top: padY, bottom: height - padY };
}

function update(dt) {
  if (!started) return;
  matchSeconds = Math.max(0, matchSeconds - dt);
  if (matchSeconds === 0) {
    redScore = blueScore = 0;
    matchSeconds = 120;
  }

  player.cooldown = Math.max(0, player.cooldown - dt);
  player.dash = Math.max(0, player.dash - dt);

  let dx = 0, dy = 0;
  if (keys.ArrowLeft || keys.KeyA) dx -= 1;
  if (keys.ArrowRight || keys.KeyD) dx += 1;
  if (keys.ArrowUp || keys.KeyW) dy -= 1;
  if (keys.ArrowDown || keys.KeyS) dy += 1;
  if (pointer.active) {
    const px = pointer.x - player.x;
    const py = pointer.y - player.y;
    if (Math.hypot(px, py) > 18) { dx = px; dy = py; }
  }
  const length = Math.hypot(dx, dy);
  if (length > 0) {
    dx /= length;
    dy /= length;
    const speed = player.dash > 0 ? 390 : 230;
    player.vx += (dx * speed - player.vx) * Math.min(1, dt * 9);
    player.vy += (dy * speed - player.vy) * Math.min(1, dt * 9);
  } else {
    player.vx *= Math.pow(.04, dt);
    player.vy *= Math.pow(.04, dt);
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  if (length > 0) player.angle = Math.atan2(dy, dx);

  const field = getField();
  constrainPlayer(player, field);

  bots.forEach((bot, i) => {
    bot.cooldown = Math.max(0, bot.cooldown - dt);
    const target = i < 3 ? ball : ball;
    let bx = target.x - bot.x;
    let by = target.y - bot.y;
    let bl = Math.hypot(bx, by) || 1;
    const defendShift = bot.team === 'red' ? -Math.min(70, (field.right - ball.x) * .12) : Math.min(70, (ball.x - field.left) * .12);
    bx = bx / bl * 150 + defendShift;
    by = by / bl * 150;
    bot.vx += (bx - bot.vx) * Math.min(1, dt * 2.4);
    bot.vy += (by - bot.vy) * Math.min(1, dt * 2.4);
    bot.x += bot.vx * dt;
    bot.y += bot.vy * dt;
    bot.angle = Math.atan2(by, bx);
    constrainPlayer(bot, field);
  });

  resolvePlayerBall(player);
  bots.forEach(bot => resolvePlayerBall(bot));
  separatePlayers();

  ball.vx *= Math.pow(.985, dt * 60);
  ball.vy *= Math.pow(.985, dt * 60);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  constrainBall(field);
  updateLeaderboard();
}

function constrainPlayer(p, field) {
  p.x = Math.max(field.left + p.r, Math.min(field.right - p.r, p.x));
  p.y = Math.max(field.top + p.r, Math.min(field.bottom - p.r, p.y));
}

function resolvePlayerBall(p) {
  let dx = ball.x - p.x;
  let dy = ball.y - p.y;
  let dist = Math.hypot(dx, dy);
  const minDist = ball.r + p.r - 3;
  if (dist > 0 && dist < minDist) {
    dx /= dist; dy /= dist;
    const overlap = minDist - dist;
    ball.x += dx * overlap;
    ball.y += dy * overlap;
    const push = p.team === 'blue' && p === player ? 430 : 290;
    ball.vx = dx * push + p.vx * .55;
    ball.vy = dy * push + p.vy * .55;
  }
}

function separatePlayers() {
  const all = [player, ...bots];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      let dx = b.x - a.x, dy = b.y - a.y;
      let dist = Math.hypot(dx, dy) || 1;
      const min = a.r + b.r - 5;
      if (dist < min) {
        dx /= dist; dy /= dist;
        const push = (min - dist) * .5;
        a.x -= dx * push; a.y -= dy * push;
        b.x += dx * push; b.y += dy * push;
      }
    }
  }
}

function constrainBall(field) {
  if (goalLock) return;
  const goalTop = height * .5 - 72;
  const goalBottom = height * .5 + 72;
  if (ball.x - ball.r < field.left && ball.y > goalTop && ball.y < goalBottom) {
    score('red');
  } else if (ball.x + ball.r > field.right && ball.y > goalTop && ball.y < goalBottom) {
    score('blue');
  } else {
    if (ball.x - ball.r < field.left) { ball.x = field.left + ball.r; ball.vx = Math.abs(ball.vx) * .72; }
    if (ball.x + ball.r > field.right) { ball.x = field.right - ball.r; ball.vx = -Math.abs(ball.vx) * .72; }
  }
  if (ball.y - ball.r < field.top) { ball.y = field.top + ball.r; ball.vy = Math.abs(ball.vy) * .72; }
  if (ball.y + ball.r > field.bottom) { ball.y = field.bottom - ball.r; ball.vy = -Math.abs(ball.vy) * .72; }
}

function score(team) {
  if (goalLock) return;
  goalLock = 1;
  if (team === 'blue') blueScore++; else redScore++;
  ui.blueScore.textContent = blueScore;
  ui.redScore.textContent = redScore;
  ui.goalDetail.textContent = team === 'blue' ? 'BLUE TEAM SCORES' : 'RED TEAM SCORES';
  ui.goal.classList.remove('show');
  void ui.goal.offsetWidth;
  ui.goal.classList.add('show');
  setTimeout(() => {
    ball.x = width / 2; ball.y = height / 2; ball.vx = ball.vy = 0;
    player.x = width * .28; player.y = height * .52;
    bots.forEach((bot, i) => {
      bot.x = bot.team === 'red' ? width * (.62 + (i % 3) * .06) : width * (.15 + (i % 3) * .06);
      bot.y = height * (.34 + (i % 3) * .16);
    });
    goalLock = 0;
  }, 900);
}

function kick() {
  if (!started || player.cooldown > 0) return;
  player.cooldown = .36;
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 72) {
    const len = dist || 1;
    ball.vx = dx / len * 620 + player.vx * .25;
    ball.vy = dy / len * 620 + player.vy * .25;
  }
  player.dash = .16;
}

function dash() {
  if (!started) return;
  let dx = player.vx, dy = player.vy;
  const len = Math.hypot(dx, dy);
  if (len > 5) { player.vx = dx / len * 390; player.vy = dy / len * 390; }
  player.dash = .24;
}

function draw() {
  ctx.clearRect(0, 0, width, height);
  drawBackground();
  drawField();
  drawShadow(ball.x, ball.y, 18);
  drawBall();
  const all = [player, ...bots];
  all.sort((a, b) => a.y - b.y).forEach(p => {
    drawShadow(p.x, p.y, p.r);
    drawPlayer(p);
  });

  const field = getField();
  ctx.fillStyle = 'rgba(16,33,58,.12)';
  ctx.beginPath();
  ctx.ellipse(field.left - 10, height / 2, 14, 78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(field.right + 10, height / 2, 14, 78, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBackground() {
  ctx.fillStyle = '#aee0ef';
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = .10;
  ctx.fillStyle = '#fff';
  for (let y = 0; y < height; y += 58) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(width*.28, y-25, width*.62, y+25, width, y-8);
    ctx.lineTo(width, y+8);
    ctx.bezierCurveTo(width*.62, y+41, width*.28, y-9, 0, y+16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawField() {
  const f = getField();
  ctx.fillStyle = '#62c88c';
  ctx.fillRect(f.left, f.top, f.right - f.left, f.bottom - f.top);

  const stripeW = (f.right - f.left) / 12;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#67ce92' : '#5fc58a';
    ctx.fillRect(f.left + i * stripeW, f.top, stripeW + 1, f.bottom - f.top);
  }

  ctx.strokeStyle = 'rgba(255,255,255,.82)';
  ctx.lineWidth = 4;
  ctx.strokeRect(f.left, f.top, f.right - f.left, f.bottom - f.top);
  ctx.beginPath();
  ctx.moveTo(width / 2, f.top);
  ctx.lineTo(width / 2, f.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, Math.min(72, width * .07), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 5, 0, Math.PI * 2);
  ctx.fill();

  const boxW = Math.min(110, width * .12);
  const boxH = 150;
  ctx.strokeRect(f.left, height/2 - boxH/2, boxW, boxH);
  ctx.strokeRect(f.right - boxW, height/2 - boxH/2, boxW, boxH);

  drawGoal(f.left, false);
  drawGoal(f.right, true);

  ctx.globalAlpha = .10;
  ctx.fillStyle = '#0d6d43';
  for (let y = f.top + 25; y < f.bottom; y += 38) {
    ctx.beginPath();
    ctx.arc(f.left + 30, y, 2, 0, Math.PI*2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGoal(x, right) {
  const top = height / 2 - 72;
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.strokeStyle = 'rgba(255,255,255,.82)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.rect(right ? x : x - 46, top, 46, 144);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.globalAlpha = .45;
  for (let yy = top + 12; yy < top + 144; yy += 12) {
    ctx.beginPath();
    ctx.moveTo(right ? x : x - 46, yy);
    ctx.lineTo(right ? x + 46 : x, yy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawShadow(x, y, r) {
  ctx.fillStyle = 'rgba(16,33,58,.16)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * .72, r * .82, r * .28, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(p) {
  const isPlayer = p === player;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);

  ctx.fillStyle = p.team === 'blue' ? '#168fe7' : '#ec5a62';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = p.team === 'blue' ? '#43b9ff' : '#ff7e82';
  ctx.beginPath();
  ctx.arc(-4, -7, p.r * .58, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(-p.angle);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(0, -5, p.r * .27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.team === 'blue' ? '#168fe7' : '#ec5a62';
  ctx.font = '900 11px Inter';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.team === 'blue' ? 'B' : 'R', 0, -5);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.font = '800 11px Inter';
  ctx.fillStyle = 'rgba(16,33,58,.86)';
  ctx.fillText(p.name, p.x, p.y - p.r - 10);
  if (isPlayer) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 7 + Math.sin(performance.now()/150)*2, 0, Math.PI*2);
    ctx.stroke();
  }
}

function drawBall() {
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#1b2d42';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, ball.r, 0, Math.PI*2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#26384d';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 - Math.PI/2;
    const x = Math.cos(a) * 6;
    const y = Math.sin(a) * 6;
    i ? ctx.lineTo(x,y) : ctx.moveTo(x,y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

let leaderboardTick = 0;
function updateLeaderboard() {
  leaderboardTick++;
  if (leaderboardTick % 12) return;
  const rows = [
    { name: 'Rex', team: 'red', score: 18 },
    { name: 'Nova', team: 'red', score: 15 },
    { name: player.name, team: 'blue', score: blueScore * 5 + 12 },
    { name: 'Bolt', team: 'red', score: 10 },
    { name: 'Ace', team: 'blue', score: 8 },
  ];
  rows.sort((a,b) => b.score - a.score);
  ui.list.innerHTML = rows.map((row, i) => `
    <div class="player-row">
      <span class="rank">${i + 1}</span>
      <span><i class="player-dot" style="background:${row.team === 'blue' ? '#31a6ff' : '#ff5a61'}"></i>${row.name}</span>
      <strong>${row.score}</strong>
    </div>
  `).join('');
}

function loop(now) {
  const dt = Math.min(.033, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  const minutes = Math.floor(matchSeconds / 60).toString().padStart(2, '0');
  const seconds = Math.floor(matchSeconds % 60).toString().padStart(2, '0');
  ui.time.textContent = `${minutes}:${seconds}`;
  requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); kick(); }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
canvas.addEventListener('pointerdown', e => {
  pointer.active = true;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
});
canvas.addEventListener('pointermove', e => {
  if (pointer.active) { pointer.x = e.clientX; pointer.y = e.clientY; }
});
window.addEventListener('pointerup', () => { pointer.active = false; });
document.getElementById('kickButton').addEventListener('pointerdown', e => { e.prevent(); kick(); });
document.getElementById('playButton').addEventListener('click', startGame);
ui.name.addEventListener('keydown', e => { if (e.key === 'Enter') startGame(); });

function startGame() {
  player.name = ui.name.value.trim() || 'Player';
  ui.join.classList.add('hidden');
  started = true;
  resize();
  ui.name.blur();
}

document.getElementById('soundButton').addEventListener('click', e => {
  e.currentTarget.style.opacity = e.currentTarget.style.opacity === '.45' ? '1' : '.45';
});

resize();
updateLeaderboard();
requestAnimationFrame(loop);

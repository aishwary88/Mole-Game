// --- Core Elements ---
const screens = {
  menu: document.getElementById('main-menu'),
  game: document.getElementById('game-screen'),
  over: document.getElementById('game-over-screen')
};

const ui = {
  score: document.getElementById('score'),
  time: document.getElementById('time'),
  timePanel: document.getElementById('time-panel'),
  timeLabelText: document.getElementById('time-label-text'),
  combo: document.getElementById('combo-display'),
  powerup: document.getElementById('powerup-status'),
  holes: Array.from(document.querySelectorAll('.hole')),
  particleLayer: document.getElementById('particle-layer'),
  hammerLayer: document.getElementById('hammer-layer'),
  freezeLayer: document.getElementById('freeze-flash-layer'),
  bonusAlert: document.getElementById('bonus-alert'),
  statsGrid: document.getElementById('stats-grid-container')
};

// --- State Management ---
const state = {
  mode: 'time', 
  difficulty: 'medium',
  theme: 'light',
  isPlaying: false,
  isBonusRound: false,
  score: 0,
  timeLeft: 30,
  combo: 0,
  maxCombo: 1,
  multiplier: 1,
  hits: 0,
  misses: 0,
  lastHitTime: 0,
  activePowerups: { freeze: 0 },
  intervals: { gameLoop: null }
};

const CONSTANTS = {
  difficultyMap: {
    easy:   { baseSpawn: 1200, baseStay: 1000, maxMoles: 2 },
    medium: { baseSpawn: 800,  baseStay: 750,  maxMoles: 3 },
    hard:   { baseSpawn: 500,  baseStay: 500,  maxMoles: 5 },
    bonus:  { baseSpawn: 300,  baseStay: 400,  maxMoles: 6 } 
  },
  moleTypes: [
    { type: 'standard', weight: 70, points: 1 },
    { type: 'golden', weight: 10, points: 5 },
    { type: 'bomb', weight: 15, points: -3 },
    { type: 'freeze', weight: 5, points: 1 }
  ]
};

// --- Audio Manager ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
const AudioSys = {
  playTone: (freq, type, duration, vol=0.1) => {
    if(audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  },
  hitGood: () => AudioSys.playTone(800, 'sine', 0.1, 0.2),
  hitGold: () => {
    AudioSys.playTone(1000, 'square', 0.1, 0.2);
    setTimeout(() => AudioSys.playTone(1500, 'square', 0.1, 0.2), 100);
  },
  hitBad: () => AudioSys.playTone(150, 'sawtooth', 0.3, 0.3),
  hitFreeze: () => AudioSys.playTone(1200, 'sine', 0.4, 0.1),
  miss: () => AudioSys.playTone(300, 'sine', 0.1, 0.1),
  tick: () => AudioSys.playTone(600, 'square', 0.05, 0.05),
  bonus: () => {
    AudioSys.playTone(600, 'sine', 0.2, 0.2);
    setTimeout(() => AudioSys.playTone(800, 'sine', 0.2, 0.2), 200);
    setTimeout(() => AudioSys.playTone(1200, 'sine', 0.4, 0.2), 400);
  },
  gameOver: () => {
    AudioSys.playTone(400, 'sawtooth', 0.5, 0.2);
    setTimeout(() => AudioSys.playTone(300, 'sawtooth', 0.8, 0.2), 250);
  }
};

// --- Unlocks UI ---
function updateMenuUnlocks() {
  const unlocked = JSON.parse(localStorage.getItem('mole_unlocked') || '[]');
  const forestBtn = document.getElementById('theme-forest');
  const neonBtn = document.getElementById('theme-neon');
  if (unlocked.includes('forest')) { forestBtn.classList.remove('locked'); forestBtn.textContent = '🌳 Forest'; } 
  else { forestBtn.classList.add('locked'); if(state.theme === 'forest') state.theme = 'light'; }
  if (unlocked.includes('neon')) { neonBtn.classList.remove('locked'); neonBtn.textContent = '⚡ Neon'; } 
  else { neonBtn.classList.add('locked'); if(state.theme === 'neon') state.theme = 'light'; }
}
updateMenuUnlocks(); 

// --- Particle / Juice System ---
function spawnParticles(x, y, colorCode) {
  const colors = {
    golden: ['#f1c40f', '#f39c12', '#fff'],
    bomb: ['#e74c3c', '#c0392b', '#000'],
    freeze: ['#74b9ff', '#0984e3', '#fff'],
    standard: ['#fff', '#ccc', '#999']
  };
  const pals = colors[colorCode] || colors.standard;
  for(let i=0; i<8; i++) {
    const p = document.createElement('div');
    p.classList.add('particle');
    p.style.backgroundColor = pals[Math.floor(Math.random() * pals.length)];
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    ui.particleLayer.appendChild(p);
    const vx = (Math.random() - 0.5) * 100;
    const vy = (Math.random() - 0.5) * 100 - 50;
    p.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${vx}px, ${vy}px) scale(0)`, opacity: 0 }
    ], { duration: 400 + Math.random()*200, easing: 'ease-out' }).onfinish = () => p.remove();
  }
}

function fireConfetti() {
  const colors = ['#fbc531', '#e1b12c', '#4cd137', '#44bd32', '#0097e6', '#00a8ff', '#9c88ff', '#e84118'];
  for(let i=0; i<60; i++) {
    const p = document.createElement('div');
    p.classList.add('confetti');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    p.style.animationDelay = (Math.random() * 2) + 's';
    p.style.animationDuration = (2 + Math.random() * 2) + 's';
    ui.particleLayer.appendChild(p);
    setTimeout(() => p.remove(), 5000);
  }
}

function spawnFloatText(x, y, text, styleClass) {
  const f = document.createElement('div');
  f.className = `float-text ${styleClass}`;
  f.textContent = text;
  f.style.left = (x - 20) + 'px';
  f.style.top = (y - 20) + 'px';
  ui.particleLayer.appendChild(f);
  setTimeout(() => f.remove(), 800);
}

function screenShake() {
  document.body.classList.remove('shake');
  void document.body.offsetWidth;
  document.body.classList.add('shake');
  setTimeout(() => document.body.classList.remove('shake'), 300);
  if (navigator.vibrate) navigator.vibrate(200);
}

function powerupFlash() {
  ui.freezeLayer.classList.remove('flash-active');
  void ui.freezeLayer.offsetWidth;
  ui.freezeLayer.classList.add('flash-active');
}

function createShockwave(x, y) {
  const sw = document.createElement('div');
  sw.className = 'shockwave';
  sw.style.left = x + 'px';
  sw.style.top = y + 'px';
  ui.particleLayer.appendChild(sw);
  setTimeout(() => sw.remove(), 400);
}

// --- Hammer LERP & Motion System ---
const hammerDOM = document.createElement('div');
hammerDOM.className = 'hammer-tool';
ui.hammerLayer.appendChild(hammerDOM);

let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;
let hammerX = mouseX;
let hammerY = mouseY;
let isMouseDown = false;
let trailTimer = 0;

window.addEventListener('mousemove', e => {
  if(!state.isPlaying) return;
  mouseX = e.clientX;
  mouseY = e.clientY;
});
window.addEventListener('mousedown', (e) => {
  if(!state.isPlaying) return;
  hammerDOM.classList.add('active');
  isMouseDown = true;
  createShockwave(e.clientX, e.clientY);
});
window.addEventListener('mouseup', () => {
  hammerDOM.classList.remove('active');
  isMouseDown = false;
});

function spawnTrail(x, y) {
  const t = document.createElement('div');
  t.className = 'hammer-trail';
  t.style.left = x + 'px';
  t.style.top = y + 'px';
  if(isMouseDown) t.style.transform = "translate(-30%, -60%) rotate(55deg) scale(0.9)";
  ui.hammerLayer.appendChild(t);
  setTimeout(() => t.remove(), 200);
}

// --- Game Logic ---
function getWeightedRandomType() {
  if (state.isBonusRound) return { type: 'standard', weight: 100, points: 2 }; 
  const total = CONSTANTS.moleTypes.reduce((acc, t) => acc + t.weight, 0);
  let r = Math.random() * total;
  for(const t of CONSTANTS.moleTypes) {
    if(r < t.weight) return t; r -= t.weight;
  }
  return CONSTANTS.moleTypes[0];
}

function spawnMole() {
  if (!state.isPlaying || Date.now() < state.activePowerups.freeze) return;
  const diffParams = state.isBonusRound ? CONSTANTS.difficultyMap.bonus : CONSTANTS.difficultyMap[state.difficulty];
  const activeMoles = ui.holes.filter(h => h.classList.contains('up')).length;
  if (activeMoles >= diffParams.maxMoles) return;

  const emptyHoles = ui.holes.filter(h => !h.classList.contains('up'));
  if(emptyHoles.length === 0) return;

  const hole = emptyHoles[Math.floor(Math.random() * emptyHoles.length)];
  const moleData = getWeightedRandomType();
  const moleEl = hole.querySelector('.mole');
  
  moleEl.className = `mole mole-${moleData.type}`;
  hole.dataset.type = moleData.type;
  hole.dataset.points = moleData.points;
  hole.classList.add('up');
  hole.classList.remove('hit', 'hole-miss');

  const speedFactor = Math.max(0.4, 1 - (state.score / 200));
  const stayTime = (diffParams.baseStay * speedFactor) + (Math.random() * 300);

  hole.hideTimeout = setTimeout(() => {
    if (hole.classList.contains('up') && !hole.classList.contains('hit')) {
      hole.classList.remove('up');
      if(moleData.type !== 'bomb') {
         state.misses++;
         resetCombo();
         AudioSys.miss();
         hole.classList.add('hole-miss');
         setTimeout(() => hole.classList.remove('hole-miss'), 300);
         if(state.mode === 'survival' && !state.isBonusRound) decreaseLife();
      }
    }
  }, stayTime);
}

function decreaseLife() {
  state.timeLeft--;
  ui.time.textContent = state.timeLeft;
  if(state.timeLeft <= 0) endGame();
}

function processHit(hole, event) {
  if (!state.isPlaying || !hole.classList.contains('up') || hole.classList.contains('hit')) return;
  clearTimeout(hole.hideTimeout);
  hole.classList.add('hit');
  
  const type = hole.dataset.type;
  let pts = parseInt(hole.dataset.points, 10);
  const rect = hole.getBoundingClientRect();
  const cx = rect.left + rect.width/2;
  const cy = rect.top + rect.height/2;
  const x = event && event.clientX ? event.clientX : cx;
  const y = event && event.clientY ? event.clientY : cy;

  // Precision Bonus
  const dist = Math.sqrt(Math.pow(x - cx, 2) + Math.pow(y - cy, 2));
  let isPrecision = false;
  if(dist < 20 && type !== 'bomb') { // hit dead center
    pts += 1; // bonus point
    isPrecision = true;
    spawnFloatText(x, y - 40, 'PERFECT!', 'float-precision');
  }

  state.hits++;
  if (type === 'bomb') {
    state.score += pts; 
    resetCombo();
    screenShake();
    AudioSys.hitBad();
    spawnFloatText(x, y, pts, 'float-bad');
    spawnParticles(x, y, 'bomb');
    if(state.mode === 'survival' && !state.isBonusRound) decreaseLife();
  } else {
    handleCombo();
    const finalPts = pts * state.multiplier;
    state.score += finalPts;
    
    if (type === 'golden') {
      AudioSys.hitGold();
      spawnFloatText(x, y, `+${finalPts}`, 'float-gold');
      spawnParticles(x, y, 'golden');
      if (navigator.vibrate) navigator.vibrate([30, 50, 30]);
    } else if (type === 'freeze') {
      AudioSys.hitFreeze();
      spawnFloatText(x, y, 'FREEZE!', 'float-freeze');
      spawnParticles(x, y, 'freeze');
      powerupFlash();
      triggerFreeze(3000); 
    } else {
      AudioSys.hitGood();
      spawnFloatText(x, y, `+${finalPts}`, 'float-good');
      spawnParticles(x, y, 'standard');
    }
  }

  if(state.score < 0) state.score = 0;
  ui.score.textContent = state.score;
  setTimeout(() => { hole.classList.remove('up', 'hit'); }, 300);
}

function handleCombo() {
  const now = Date.now();
  if (now - state.lastHitTime < 2000) {
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    if (state.combo >= 15) { state.multiplier = 4; ui.combo.classList.add('combo-glow-max'); hammerDOM.className = 'hammer-tool hammer-glow-3'; }
    else if (state.combo >= 10) { state.multiplier = 3; ui.combo.classList.remove('combo-glow-max'); hammerDOM.className = 'hammer-tool hammer-glow-2'; }
    else if (state.combo >= 5) { state.multiplier = 2; ui.combo.classList.remove('combo-glow-max'); hammerDOM.className = 'hammer-tool hammer-glow-1'; }
  } else {
    resetCombo();
  }
  state.lastHitTime = now;
  
  if (state.multiplier > 1) {
    ui.combo.textContent = `x${state.multiplier}`;
    ui.combo.classList.remove('combo-hidden', 'combo-active');
    void ui.combo.offsetWidth;
    ui.combo.classList.add('combo-active');
  }
}

function resetCombo() {
  state.combo = 0;
  state.multiplier = 1;
  ui.combo.classList.add('combo-hidden');
  ui.combo.classList.remove('combo-glow-max');
  hammerDOM.className = 'hammer-tool';
}

function triggerFreeze(ms) {
  state.activePowerups.freeze = Date.now() + ms;
  ui.powerup.textContent = '❄️ FROZEN ❄️';
  setTimeout(() => { ui.powerup.textContent = ''; }, ms);
}

function startBonusRound() {
  state.isBonusRound = true;
  state.timeLeft = 5; 
  ui.time.textContent = state.timeLeft;
  ui.powerup.textContent = '🔥 2X POINTS 🔥';
  AudioSys.bonus();
  ui.bonusAlert.classList.remove('hidden');
  document.body.classList.add('shake');
  
  setTimeout(() => {
    ui.bonusAlert.classList.add('hidden');
    document.body.classList.remove('shake');
    lastTick = 0; 
  }, 1500);
}

// --- Game Loop ---
let lastTick = 0;
let timeAccumulator = 0;

function gameTick(timestamp) {
  if (!state.isPlaying) return;
  if (!lastTick) lastTick = timestamp;
  const delta = timestamp - lastTick;
  lastTick = timestamp;

  // LERP Hammer
  hammerX += (mouseX - hammerX) * 0.4;
  hammerY += (mouseY - hammerY) * 0.4;
  hammerDOM.style.left = hammerX + 'px';
  hammerDOM.style.top = hammerY + 'px';

  // Spawn trails if moving fast
  const speed = Math.sqrt(Math.pow(mouseX - hammerX, 2) + Math.pow(mouseY - hammerY, 2));
  if (speed > 15) {
     trailTimer += delta;
     if (trailTimer > 30) { spawnTrail(hammerX, hammerY); trailTimer = 0; }
  }

  if (!ui.bonusAlert.classList.contains('hidden')) {
     state.intervals.gameLoop = requestAnimationFrame(gameTick); return;
  }

  if (state.mode === 'time' && state.timeLeft <= 5 && state.timeLeft > 0 && !state.isBonusRound) {
    ui.time.classList.add('time-urgent');
    ui.timePanel.classList.add('time-urgent');
    document.getElementById('game-container-inner').classList.add('screen-redden');
  } else {
    ui.time.classList.remove('time-urgent');
    ui.timePanel.classList.remove('time-urgent');
    document.getElementById('game-container-inner').classList.remove('screen-redden');
  }

  if (Date.now() > state.activePowerups.freeze) {
    timeAccumulator += delta;
    const diffParams = state.isBonusRound ? CONSTANTS.difficultyMap.bonus : CONSTANTS.difficultyMap[state.difficulty];
    const spawnRate = Math.max(200, diffParams.baseSpawn - (state.score)); 
    
    if (Math.random() < delta / spawnRate) spawnMole();
    
    if (timeAccumulator > 1000) {
      timeAccumulator = 0;
      if (state.mode === 'time' || state.isBonusRound) {
        state.timeLeft--;
        ui.time.textContent = state.timeLeft;
        if(state.timeLeft <= 3 && state.timeLeft > 0) AudioSys.tick();
        if (state.timeLeft <= 0) {
           if (!state.isBonusRound && state.mode === 'time' && state.score >= 30) startBonusRound();
           else endGame();
        }
      }
    }
  }

  if (state.isPlaying) state.intervals.gameLoop = requestAnimationFrame(gameTick);
}

// --- Menus ---
function bindSettings(groupId, prop) {
  const btns = document.querySelectorAll(`#${groupId} .sel-btn`);
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      if(btn.classList.contains('locked')) return; 
      btns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state[prop] = btn.dataset.val;
      if(prop === 'theme') document.body.dataset.theme = state.theme;
    });
  });
}
bindSettings('mode-select', 'mode');
bindSettings('diff-select', 'difficulty');
bindSettings('theme-select', 'theme');

function switchScreen(id) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  setTimeout(() => screens[id].classList.add('active'), 300);
}

function initGame() {
  state.isPlaying = true; state.isBonusRound = false; state.score = 0; state.combo = 0; state.maxCombo = 1;
  state.hits = 0; state.misses = 0; state.multiplier = 1; lastTick = 0; timeAccumulator = 0;
  
  if(audioCtx.state === 'suspended') audioCtx.resume();

  ui.score.textContent = '0';
  ui.combo.classList.add('combo-hidden');
  ui.powerup.textContent = '';
  ui.bonusAlert.classList.add('hidden');
  ui.statsGrid.classList.remove('stats-ready');
  resetCombo();
  
  document.body.classList.add('playing');
  hammerDOM.style.display = 'block';
  mouseX = window.innerWidth/2; mouseY = window.innerHeight/2;
  hammerX = mouseX; hammerY = mouseY;
  
  if (state.mode === 'survival') { state.timeLeft = 5; ui.timeLabelText.textContent = 'Lives'; } 
  else { state.timeLeft = 30; ui.timeLabelText.textContent = 'Time'; }
  ui.time.textContent = state.timeLeft;

  ui.holes.forEach(h => { h.classList.remove('up', 'hit', 'hole-miss'); clearTimeout(h.hideTimeout); });
  switchScreen('game');
  state.intervals.gameLoop = requestAnimationFrame(gameTick);
}

function animateScoreCount(target) {
  const el = document.getElementById('final-score-anim');
  let current = 0;
  const step = Math.max(1, Math.floor(target / 40)); 
  function update() {
    current += step;
    if (current >= target) el.textContent = target;
    else { el.textContent = current; requestAnimationFrame(update); }
  }
  requestAnimationFrame(update);
}

function endGame() {
  state.isPlaying = false;
  cancelAnimationFrame(state.intervals.gameLoop);
  document.body.classList.remove('playing');
  hammerDOM.style.display = 'none';
  
  ui.time.classList.remove('time-urgent');
  ui.timePanel.classList.remove('time-urgent');
  document.getElementById('game-container-inner').classList.remove('screen-redden');
  
  const key = `moleScore_${state.mode}_${state.difficulty}`;
  const best = parseInt(localStorage.getItem(key) || 0);
  
  if (state.score > best) {
    localStorage.setItem(key, state.score);
    AudioSys.hitGold();
    document.getElementById('highscore-badge').classList.remove('hidden');
    fireConfetti();
  } else {
    AudioSys.gameOver();
    document.getElementById('highscore-badge').classList.add('hidden');
  }

  const acc = state.hits + state.misses > 0 ? Math.round((state.hits / (state.hits + state.misses)) * 100) : 0;
    
  let unlockedStr = JSON.parse(localStorage.getItem('mole_unlocked') || '[]');
  let newlyUnlocked = '';
  if (state.score >= 40 && !unlockedStr.includes('forest')) { unlockedStr.push('forest'); newlyUnlocked = '🌳 Forest Theme Unlocked!'; }
  if (state.score >= 80 && !unlockedStr.includes('neon')) { unlockedStr.push('neon'); newlyUnlocked = '⚡ Neon Theme Unlocked!'; }
  localStorage.setItem('mole_unlocked', JSON.stringify(unlockedStr));
  updateMenuUnlocks();

  document.getElementById('final-highscore').textContent = Math.max(best, state.score);
  document.getElementById('final-accuracy').textContent = acc + '%';
  document.getElementById('final-hits').textContent = `${state.hits}/${state.misses}`;
  document.getElementById('final-combo').textContent = `x${state.maxCombo}`;
  
  let rankStr = "Beginner 😅"; let feedback = "Keep practicing! Faster clicks needed.";
  if (state.score >= 20) { rankStr = "Amateur 😐"; feedback = "Not bad, but you can do better!"; }
  if (state.score >= 40) { rankStr = "Pro 😎"; feedback = "Great job! Insane reflexes!"; }
  if (state.score >= 80) { rankStr = "Mole Hunter 🔥"; feedback = "Absolutely flawless execution."; }
  
  document.getElementById('performance-rank').textContent = rankStr;
  document.getElementById('smart-feedback').textContent = feedback;

  const unlockToast = document.getElementById('unlock-toast');
  if (newlyUnlocked) { unlockToast.textContent = `🎉 UNLOCKED: ${newlyUnlocked}`; unlockToast.classList.remove('hidden'); } 
  else unlockToast.classList.add('hidden');

  switchScreen('over');
  setTimeout(() => ui.statsGrid.classList.add('stats-ready'), 500);
  animateScoreCount(state.score);
}

document.getElementById('menu-highscore').textContent = parseInt(localStorage.getItem('moleScore_time_medium') || 0);
document.getElementById('startGameBtn').addEventListener('click', initGame);
document.getElementById('playAgainBtn').addEventListener('click', initGame);
document.getElementById('homeBtn').addEventListener('click', () => {
    const k = `moleScore_${state.mode}_${state.difficulty}`;
    document.getElementById('menu-highscore').textContent = localStorage.getItem(k) || 0;
    switchScreen('menu');
});

ui.holes.forEach(hole => { hole.addEventListener('mousedown', e => processHit(hole, e)); });

document.addEventListener('keydown', e => {
  if (!state.isPlaying) return;
  const map = {
    '1':'hole1','2':'hole2','3':'hole3','4':'hole4',
    'q':'hole5','w':'hole6','e':'hole7','r':'hole8',
    'a':'hole9','s':'hole10','d':'hole11','f':'hole12'
  };
  const hId = map[e.key.toLowerCase()];
  if(hId) {
    const h = document.getElementById(hId);
    if(h) {
      const rect = h.getBoundingClientRect();
      const hx = rect.left + rect.width/2;
      const hy = rect.top + rect.height/2;
      hammerX = hx; hammerY = hy; // snap to hole
      hammerDOM.style.left = hx + 'px';
      hammerDOM.style.top = hy + 'px';
      hammerDOM.classList.add('active');
      createShockwave(hx, hy);
      setTimeout(()=>hammerDOM.classList.remove('active'), 50);
      processHit(h, null);
    }
  }
});

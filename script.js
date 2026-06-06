/* ============================================================
   MATH ADVENTURE FOR KIDS — script.js
   Complete game logic: question generation, scoring,
   timer, rewards, sounds, localStorage high scores.
   ============================================================ */

// ============================================================
// SECTION 1: GAME CONFIGURATION
// All tunable values live here so they're easy to find.
// ============================================================

/** How many questions per game session */
const TOTAL_QUESTIONS = 10;

/** Points awarded for each correct answer */
const POINTS_PER_CORRECT = 10;

/** After this many consecutive correct answers → celebration! */
const STREAK_FOR_CELEBRATION = 5;

/** Timer duration (seconds) per difficulty */
const TIMER_SECONDS = { easy: 15, medium: 10, hard: 7 };

/** Number ranges used to generate questions, keyed by difficulty then operation */
const RANGES = {
  easy:   { add: [1,10],  sub: [1,10],  mul: [1,5],   div: [1,5]  },
  medium: { add: [5,20],  sub: [5,20],  mul: [2,9],   div: [2,9]  },
  hard:   { add: [10,50], sub: [10,50], mul: [5,12],  div: [5,12] },
};

/** Encouraging messages shown after a correct answer */
const CORRECT_MESSAGES = [
  "Great Job! 🎉", "Awesome! 🌟", "You're a Math Star! ⭐",
  "Brilliant! 🧠", "Nailed it! 💪", "Super! 🚀",
  "Excellent! 🎊", "Woo-hoo! 🎈", "Fantastic! 🦄",
];

/** Messages after a wrong answer */
const WRONG_MESSAGES = [
  "Not quite — try the next one! 💪",
  "Almost! Keep going! 🌈",
  "You can do it! 💡",
  "Oops! Don't give up! 🚀",
];

/** End-screen performance messages keyed by accuracy tier */
const END_MESSAGES = {
  perfect:  "🌟 PERFECT SCORE! You are a Mathematics Genius! 🌟",
  great:    "🎉 Amazing performance! You're a real Math Star!",
  good:     "👏 Great effort! A bit more practice and you'll be unstoppable!",
  ok:       "😊 Good start! Keep practising — you'll get better every day!",
  low:      "💪 Don't give up! Maths is a superpower worth learning!",
};

// Rank medals for scoreboard
const MEDALS = ["🥇","🥈","🥉","🏅","🏅","🏅","🏅","🏅","🏅","🏅"];

// Operation labels / badges
const OP_LABELS = { 1:"Addition ➕", 2:"Subtraction ➖", 3:"Multiplication ✖️", 4:"Division ➗" };


// ============================================================
// SECTION 2: GAME STATE
// Variables that change as the player progresses.
// ============================================================

let currentScreen    = 'homeScreen';  // which screen is visible
let currentLevel     = 1;             // 1=add 2=sub 3=mul 4=div
let currentDifficulty = 'easy';       // easy | medium | hard

let score            = 0;
let questionIndex    = 0;             // how many questions asked so far
let correctCount     = 0;
let wrongCount       = 0;
let streak           = 0;             // consecutive correct answers
let answered         = false;         // blocks double-clicks

let currentQuestion  = null;          // { text, answer }

let timerInterval    = null;          // setInterval handle
let timeLeft         = 10;            // seconds remaining

let soundEnabled     = true;          // toggled by mute button
let audioCtx         = null;          // Web Audio API context (lazy init)


// ============================================================
// SECTION 3: SCREEN NAVIGATION
// ============================================================

/**
 * Show a screen by id, hiding all others.
 * Adds the 'active' class to trigger the CSS transition.
 */
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  currentScreen = id;

  // Special init for certain screens
  if (id === 'scoreBoardScreen') renderScoreboard();
}


// ============================================================
// SECTION 4: DIFFICULTY SELECTION
// ============================================================

/**
 * Called when player clicks Easy / Medium / Hard.
 * Updates active styling and saves the choice.
 */
function selectDifficulty(diff, btn) {
  currentDifficulty = diff;
  document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}


// ============================================================
// SECTION 5: GAME START / RESTART
// ============================================================

/**
 * Start a fresh game for the given level (1–4).
 */
function startGame(level) {
  currentLevel   = level;
  score          = 0;
  questionIndex  = 0;
  correctCount   = 0;
  wrongCount     = 0;
  streak         = 0;
  answered       = false;

  // Update HUD immediately so stale data isn't shown
  updateHUD();
  renderStars();

  showScreen('gameScreen');
  nextQuestion();
}

/** Restart with the same level and difficulty */
function restartGame() {
  startGame(currentLevel);
}


// ============================================================
// SECTION 6: QUESTION GENERATION
// ============================================================

/**
 * Generate a math question object based on level and difficulty.
 * Returns { text: "3 + 4 = ?", answer: 7 }
 */
function generateQuestion(level, difficulty) {
  const range = RANGES[difficulty];
  let a, b, answer, text;

  const rnd = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

  if (level === 1) {
    // Addition
    [a, b] = [rnd(...range.add), rnd(...range.add)];
    answer = a + b;
    text = `${a} + ${b} = ?`;

  } else if (level === 2) {
    // Subtraction — ensure result ≥ 0 so no negatives for young kids
    a = rnd(...range.sub);
    b = rnd(0, a);
    answer = a - b;
    text = `${a} − ${b} = ?`;

  } else if (level === 3) {
    // Multiplication
    [a, b] = [rnd(...range.mul), rnd(...range.mul)];
    answer = a * b;
    text = `${a} × ${b} = ?`;

  } else {
    // Division — generate b and answer first so it divides cleanly
    b      = rnd(...range.div);
    answer = rnd(...range.div);
    a      = b * answer;         // a ÷ b = answer (always whole number)
    text   = `${a} ÷ ${b} = ?`;
  }

  return { text, answer };
}

/**
 * Generate 4 multiple-choice options (one correct, three plausible wrong).
 * Wrong answers are within ±5 of the correct answer to stay plausible.
 */
function generateChoices(correct) {
  const options = new Set([correct]);

  // Try nearby offsets first for plausible distractors
  const offsets = [-4,-3,-2,-1,1,2,3,4,5,-5,6,-6,7,-7,8,-8];
  shuffleArray(offsets);

  for (const off of offsets) {
    if (options.size >= 4) break;
    const candidate = correct + off;
    if (candidate >= 0) options.add(candidate);    // no negatives shown to kids
  }

  // Fallback: if we still need more, use random nearby
  while (options.size < 4) {
    const candidate = correct + Math.floor(Math.random() * 16) - 8;
    if (candidate >= 0) options.add(candidate);
  }

  return shuffleArray([...options].slice(0, 4));
}

/** Fisher-Yates shuffle — randomises an array in place and returns it */
function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}


// ============================================================
// SECTION 7: QUESTION DISPLAY
// ============================================================

/**
 * Load and display the next question.
 * If all questions have been asked, go to the end screen.
 */
function nextQuestion() {
  if (questionIndex >= TOTAL_QUESTIONS) {
    endGame();
    return;
  }

  answered = false;
  questionIndex++;

  // Generate question + choices
  currentQuestion = generateQuestion(currentLevel, currentDifficulty);
  const choices   = generateChoices(currentQuestion.answer);

  // Update question card
  document.getElementById('opBadge').textContent = OP_LABELS[currentLevel];
  document.getElementById('questionText').textContent = currentQuestion.text;
  // Re-trigger the CSS animation by cloning the node
  const card = document.getElementById('questionCard');
  card.classList.remove('anim'); void card.offsetWidth; card.classList.add('anim');

  // Render choice buttons
  const grid = document.getElementById('choicesGrid');
  grid.innerHTML = '';
  choices.forEach((value, idx) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.textContent = value;
    btn.setAttribute('aria-label', `Answer: ${value}`);
    btn.onclick = () => handleAnswer(btn, value, choices);
    grid.appendChild(btn);
  });

  // Clear feedback
  const fb = document.getElementById('feedbackMsg');
  fb.textContent = '';
  fb.className = 'feedback-msg';

  // Update HUD
  updateHUD();
  renderStars();

  // Start countdown timer
  startTimer();
}


// ============================================================
// SECTION 8: ANSWER HANDLING
// ============================================================

/**
 * Called when a choice button is clicked.
 * Evaluates correctness, updates score/streak, plays sound.
 */
function handleAnswer(btn, value, choices) {
  if (answered) return;   // prevent double-click
  answered = true;
  stopTimer();

  const isCorrect = (value === currentQuestion.answer);
  const allBtns   = document.querySelectorAll('.choice-btn');

  // Highlight correct answer in all cases (so kids learn on wrong picks)
  allBtns.forEach(b => {
    b.disabled = true;
    if (Number(b.textContent) === currentQuestion.answer) b.classList.add('correct');
  });

  if (isCorrect) {
    btn.classList.add('correct');
    score += POINTS_PER_CORRECT;
    correctCount++;
    streak++;

    playSound('correct');
    showFeedback(randomFrom(CORRECT_MESSAGES), 'good');

    // Every STREAK_FOR_CELEBRATION consecutive correct → celebration
    if (streak > 0 && streak % STREAK_FOR_CELEBRATION === 0) {
      showCelebration();
    }
  } else {
    btn.classList.add('wrong');
    wrongCount++;
    streak = 0;

    playSound('wrong');
    showFeedback(randomFrom(WRONG_MESSAGES), 'bad');
  }

  updateHUD();
  renderStars();

  // Move to the next question after a short pause
  setTimeout(nextQuestion, 1500);
}

/**
 * Display a feedback message below the choices.
 * @param {string} msg  - The message text
 * @param {string} type - 'good' or 'bad' (controls CSS class)
 */
function showFeedback(msg, type) {
  const el = document.getElementById('feedbackMsg');
  el.textContent   = msg;
  el.className     = `feedback-msg ${type}`;
}


// ============================================================
// SECTION 9: TIMER
// ============================================================

/** Start the countdown timer for the current question. */
function startTimer() {
  stopTimer();
  timeLeft = TIMER_SECONDS[currentDifficulty];
  updateTimerDisplay();

  timerInterval = setInterval(() => {
    timeLeft--;
    updateTimerDisplay();

    if (timeLeft <= 0) {
      stopTimer();
      handleTimeUp();
    }
  }, 1000);
}

/** Stop / clear the running timer. */
function stopTimer() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
}

/**
 * Update the visual timer: number display + SVG ring stroke offset.
 * The ring circumference is 2π×18 ≈ 113.  We subtract proportionally.
 */
function updateTimerDisplay() {
  const maxTime  = TIMER_SECONDS[currentDifficulty];
  const fraction = timeLeft / maxTime;                     // 1→0
  const circ     = 113;

  document.getElementById('timerDisplay').textContent = timeLeft;
  document.getElementById('timerCircle').style.strokeDashoffset = circ * (1 - fraction);

  // Flash red when almost out of time
  const timerEl = document.getElementById('timerDisplay');
  timerEl.style.color = timeLeft <= 3 ? '#ef4444' : '#ffffff';
}

/** Called when the timer reaches zero. */
function handleTimeUp() {
  if (answered) return;
  answered = true;

  // Show the correct answer
  document.querySelectorAll('.choice-btn').forEach(btn => {
    btn.disabled = true;
    if (Number(btn.textContent) === currentQuestion.answer) btn.classList.add('correct');
  });

  streak = 0;
  wrongCount++;
  playSound('wrong');
  showFeedback("⏰ Time's up! The answer was " + currentQuestion.answer, 'bad');
  updateHUD();
  renderStars();

  setTimeout(nextQuestion, 1800);
}


// ============================================================
// SECTION 10: HUD & VISUAL STATE
// ============================================================

/** Refresh score, question counter, and progress bar. */
function updateHUD() {
  document.getElementById('scoreDisplay').textContent = score;
  document.getElementById('qCounter').textContent     = `${questionIndex}/${TOTAL_QUESTIONS}`;

  const pct = (questionIndex / TOTAL_QUESTIONS) * 100;
  document.getElementById('progressBar').style.width  = pct + '%';
  document.getElementById('progressBar').closest('[role="progressbar"]')
    ?.setAttribute('aria-valuenow', Math.round(pct));
}

/**
 * Render the star streak indicators (up to 5 stars shown).
 * Earned stars glow; future stars are dimmed.
 */
function renderStars() {
  const row = document.getElementById('starsRow');
  row.innerHTML = '';
  const maxStars = 5;
  const earned   = Math.min(streak, maxStars);

  for (let i = 0; i < maxStars; i++) {
    const star = document.createElement('span');
    star.className  = 'star-icon' + (i < earned ? ' earned' : '');
    star.textContent = '⭐';
    row.appendChild(star);
  }
}


// ============================================================
// SECTION 11: CELEBRATION OVERLAY (every 5 correct in a row)
// ============================================================

/**
 * Shows a full-screen celebration for ~2 seconds.
 * Also launches confetti.
 */
function showCelebration() {
  const overlay = document.createElement('div');
  overlay.className = 'celebration-overlay';
  overlay.innerHTML = `
    <div class="celebration-text">🎉 AMAZING! 🎉</div>
    <div class="celebration-sub">5 in a row — You're a Math Star!</div>
  `;
  document.body.appendChild(overlay);
  launchConfetti(80);

  setTimeout(() => {
    overlay.style.opacity = '0';
    overlay.style.transition = 'opacity 0.5s';
    setTimeout(() => overlay.remove(), 500);
  }, 2000);
}


// ============================================================
// SECTION 12: CONFETTI
// ============================================================

/**
 * Spawn confetti pieces in random colors.
 * @param {number} count - number of pieces
 */
function launchConfetti(count = 40) {
  const container = document.getElementById('confettiContainer');
  const COLORS = ['#fbbf24','#f97316','#ec4899','#6366f1','#06b6d4','#10b981','#a3e635','#f87171'];

  for (let i = 0; i < count; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';

    const x    = Math.random() * 100;          // % from left
    const dur  = 1200 + Math.random() * 1500;  // fall duration ms
    const del  = Math.random() * 600;          // stagger start
    const size = 7 + Math.random() * 9;        // px
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];

    piece.style.cssText = `
      left: ${x}%; top: -20px;
      width: ${size}px; height: ${size}px;
      background: ${color};
      border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
      animation: confettiFall ${dur}ms ${del}ms linear forwards;
    `;
    container.appendChild(piece);
    // Remove after animation to keep DOM clean
    setTimeout(() => piece.remove(), dur + del + 100);
  }
}


// ============================================================
// SECTION 13: GAME OVER / END SCREEN
// ============================================================

/** Called when all questions have been answered. */
function endGame() {
  stopTimer();

  const accuracy = TOTAL_QUESTIONS > 0
    ? Math.round((correctCount / TOTAL_QUESTIONS) * 100)
    : 0;

  // Determine performance tier
  let perfMsg;
  if (accuracy === 100)      perfMsg = END_MESSAGES.perfect;
  else if (accuracy >= 80)   perfMsg = END_MESSAGES.great;
  else if (accuracy >= 60)   perfMsg = END_MESSAGES.good;
  else if (accuracy >= 40)   perfMsg = END_MESSAGES.ok;
  else                       perfMsg = END_MESSAGES.low;

  // Trophy changes based on score
  const trophy = accuracy === 100 ? '🏆' : accuracy >= 70 ? '🥇' : accuracy >= 50 ? '🥈' : '🌟';

  // Populate end screen elements
  document.getElementById('endTrophy').textContent    = trophy;
  document.getElementById('endTitle').textContent     = accuracy >= 80 ? 'Brilliant!' : accuracy >= 50 ? 'Well Done!' : 'Keep Practising!';
  document.getElementById('endMsg').textContent       = perfMsg;
  document.getElementById('endScore').textContent     = score;
  document.getElementById('endCorrect').textContent   = correctCount;
  document.getElementById('endWrong').textContent     = wrongCount;
  document.getElementById('endAccuracy').textContent  = accuracy + '%';

  // Save to local storage scoreboard
  saveScore(score, currentLevel, currentDifficulty, accuracy);

  showScreen('endScreen');
  launchConfetti(accuracy >= 70 ? 60 : 20);
  if (accuracy >= 70) playSound('celebrate');
}


// ============================================================
// SECTION 14: LOCAL STORAGE — HIGH SCORES
// ============================================================

const STORAGE_KEY = 'mathAdventureScores';

/** Save a score entry to localStorage. Keeps top 10. */
function saveScore(pts, level, diff, accuracy) {
  const scores = loadScores();
  const levelName = ['','Addition','Subtraction','Multiplication','Division'][level];
  scores.push({
    pts, levelName, diff,
    accuracy,
    date: new Date().toLocaleDateString(),
  });
  // Sort descending by points, keep top 10
  scores.sort((a, b) => b.pts - a.pts);
  const top10 = scores.slice(0, 10);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(top10));
  } catch(e) {
    console.warn('Could not save to localStorage:', e);
  }
}

/** Load scores from localStorage. Returns [] if none. */
function loadScores() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch(e) { return []; }
}

/** Render score entries into the scoreboard screen. */
function renderScoreboard() {
  const scores = loadScores();
  const list   = document.getElementById('scoreboardList');
  list.innerHTML = '';

  if (scores.length === 0) {
    list.innerHTML = '<div class="no-scores">No scores yet!<br />Play a game to see your scores here 🎮</div>';
    return;
  }

  scores.forEach((entry, idx) => {
    const el = document.createElement('div');
    el.className = 'score-entry';
    el.innerHTML = `
      <span class="score-rank">${MEDALS[idx] || '🏅'}</span>
      <div class="score-info">
        <div class="score-name">${entry.levelName} — ${capitalize(entry.diff)}</div>
        <div class="score-meta">${entry.date} &nbsp;·&nbsp; Accuracy: ${entry.accuracy}%</div>
      </div>
      <span class="score-pts">${entry.pts}</span>
    `;
    list.appendChild(el);
  });
}

/** Clear all saved scores after user confirmation. */
function clearScores() {
  if (confirm('Clear all saved scores? This cannot be undone.')) {
    localStorage.removeItem(STORAGE_KEY);
    renderScoreboard();
  }
}


// ============================================================
// SECTION 15: SOUND ENGINE (Web Audio API)
// ============================================================

/**
 * Lazily create the AudioContext on first use.
 * (Browsers require user interaction before creating AudioContext.)
 */
function getAudioCtx() {
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch(e) {
      console.warn('Web Audio not supported');
    }
  }
  return audioCtx;
}

/**
 * Play a synthesised sound effect using Web Audio API.
 * No external files needed — works offline!
 *
 * @param {'correct'|'wrong'|'celebrate'|'tick'} type
 */
function playSound(type) {
  if (!soundEnabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  // Resume context if suspended (autoplay policy)
  if (ctx.state === 'suspended') ctx.resume();

  const now = ctx.currentTime;

  if (type === 'correct') {
    // Short upward chime: C5 → E5 → G5
    [[523, 0], [659, 0.12], [784, 0.24]].forEach(([freq, offset]) => {
      tone(ctx, freq, now + offset, 0.18, 'sine', 0.3);
    });

  } else if (type === 'wrong') {
    // Low buzz
    tone(ctx, 180, now, 0.3, 'sawtooth', 0.25);
    tone(ctx, 140, now + 0.15, 0.25, 'sawtooth', 0.2);

  } else if (type === 'celebrate') {
    // Happy fanfare
    const notes = [523,659,784,1047,784,1047,1175];
    notes.forEach((freq, i) => tone(ctx, freq, now + i*0.1, 0.15, 'sine', 0.3));

  } else if (type === 'tick') {
    tone(ctx, 800, now, 0.05, 'square', 0.1);
  }
}

/**
 * Helper — play a single tone via Web Audio API.
 * @param {AudioContext} ctx
 * @param {number} frequency - Hz
 * @param {number} startTime - ctx.currentTime offset
 * @param {number} duration  - seconds
 * @param {OscillatorType} type - 'sine'|'square'|'sawtooth'|'triangle'
 * @param {number} gain - 0–1 volume
 */
function tone(ctx, frequency, startTime, duration, type, gain) {
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.connect(vol);
  vol.connect(ctx.destination);

  osc.type      = type;
  osc.frequency.setValueAtTime(frequency, startTime);

  vol.gain.setValueAtTime(gain, startTime);
  // Fade out at end to avoid clicks
  vol.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.05);
}

// ---- Mute button ----
document.getElementById('muteBtn').addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  document.getElementById('muteBtn').textContent = soundEnabled ? '🔊' : '🔇';
  // Play a tiny test tone so user knows sound is on
  if (soundEnabled) playSound('tick');
});


// ============================================================
// SECTION 16: UTILITIES
// ============================================================

/** Pick a random item from an array */
function randomFrom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

/** Capitalise first letter of a string */
function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }


// ============================================================
// SECTION 17: KEYBOARD SUPPORT
// ============================================================

/**
 * Allow keyboard shortcuts during gameplay:
 * 1, 2, 3, 4 → click the corresponding answer button.
 */
document.addEventListener('keydown', (e) => {
  if (currentScreen !== 'gameScreen') return;
  const keys = { '1': 0, '2': 1, '3': 2, '4': 3 };
  if (keys[e.key] !== undefined) {
    const btns = document.querySelectorAll('.choice-btn');
    if (btns[keys[e.key]] && !btns[keys[e.key]].disabled) {
      btns[keys[e.key]].click();
    }
  }
});


// ============================================================
// SECTION 18: INITIALISATION
// ============================================================

/**
 * Run on page load — ensure home screen is active
 * and any stale state is cleared.
 */
(function init() {
  showScreen('homeScreen');
  console.log('%c🚀 Math Adventure for Kids loaded!', 'color:#fbbf24;font-size:16px;font-weight:bold;');
})();

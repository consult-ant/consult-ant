// Every Last Crumb: a daily path puzzle in a popup. Walk the ant over every square of cake once.
// A square numbered k must be stepped on exactly when k of the squares touching it have been walked.
// Opened by daily-button.js. Levels come from tools/every_last_crumb/make-levels.mjs.
import { LEVELS } from './levels.js';
import { read, stats, today, write } from './store.js';

const CELL = 100, EDGE = 16; // board units

const dialog = document.createElement('dialog');
dialog.className = 'crumb';
dialog.setAttribute('aria-labelledby', 'crumb-title');
dialog.innerHTML = `
  <div class="crumb__top">
    <h2 id="crumb-title">Every Last Crumb</h2>
    <button type="button" class="crumb__close" data-do="close" aria-label="Close the game"><span aria-hidden="true">×</span></button>
    <p class="crumb__meta" data-el="meta"></p>
    <p class="crumb__rule" data-view="play">Walk the ant over every square once. Step on a 2 exactly when 2 of the squares touching it have been walked.</p>
  </div>
  <div data-view="play">
    <div class="crumb__cloth">
      <svg class="crumb__board" data-el="board" tabindex="0" role="application" aria-label="Puzzle board. Drag, tap or use the arrow keys to walk the ant."><g data-el="cake"></g><g class="crumb__ant" data-el="ant"></g></svg>
    </div>
    <div class="crumb__foot">
      <p class="crumb__message" data-el="message" role="status"></p>
      <div class="crumb__keys" data-el="playing">
        <button type="button" data-do="undo">Undo</button><button type="button" data-do="hint">Hint</button><button type="button" data-do="restart">Restart</button><button type="button" data-do="rules">Rules</button>
      </div>
      <div class="crumb__keys" data-el="finished">
        <button type="button" class="is-main" data-do="stats">View your stats</button><button type="button" data-do="today" data-el="newLevel">Play today’s level</button>
      </div>
    </div>
  </div>
  <div class="crumb__panel" data-view="stats">
    <h3>Your stats</h3>
    <dl class="crumb__figures" data-el="figures"></dl>
    <ol class="crumb__week" data-el="week" aria-label="Your last seven days"></ol>
    <p data-el="next"></p>
    <div class="crumb__keys"><button type="button" class="is-main" data-do="copy">Copy result</button><button type="button" data-do="board">See the board</button></div>
    <textarea class="crumb__share" data-el="share" rows="3" readonly hidden aria-label="Your result"></textarea>
  </div>
  <div class="crumb__panel" data-view="rules">
    <h3>When to step on a 2</h3>
    <ol class="crumb__examples" data-el="examples"></ol>
    <p>Only squares sharing a side count, and the one you came from is included. Cover the whole cake to finish. Drag back along the trail to change your mind.</p>
    <p>There’s a new level every day, getting harder from Monday to Sunday.</p>
    <button type="button" class="is-main" data-do="board">Got it</button>
    <p class="crumb__version">Version v1.0</p>
  </div>`;

const el = {}, action = {};
dialog.querySelectorAll('[data-el]').forEach(node => { el[node.dataset.el] = node; });
dialog.querySelectorAll('[data-do]').forEach(node => { action[node.dataset.do] = node; });

let day, level, path, past, hints, secs, won, note, view = 'play', angle = 0, onClose = null;

/* Rules */

function parse(text) {
  const [size, squares, clues] = text.split('|');
  return { size: Number(size), solution: squares.match(/../g).map(code => parseInt(code, 36)), clues: [...clues] };
}

function neighbours({ size, clues }, i) {
  return [i - size, i + size, i % size ? i - 1 : -1, i % size < size - 1 ? i + 1 : -1]
    .filter(j => j >= 0 && j < size * size && clues[j] !== '#');
}

// The state of each numbered square: idle, ready (step on it now), right, early or late.
function judge(level, path) {
  const order = new Map(path.map((square, i) => [square, i])), head = path.at(-1), result = new Map();
  level.clues.forEach((clue, i) => {
    if (!/\d/.test(clue)) return;
    const need = Number(clue), near = neighbours(level, i), mine = order.get(i);
    const count = near.filter(j => order.has(j) && (mine === undefined || order.get(j) < mine)).length;
    let state = 'idle';
    if (mine !== undefined) state = count === need ? 'right' : 'early';
    else if (count > need || (count === need && !near.includes(head))) state = 'late';
    else if (count === need) state = 'ready';
    result.set(i, { need, count, state });
  });
  return result;
}

/* Drawing */

const centre = ({ size }, i) => [EDGE + (i % size + .5) * CELL, EDGE + (Math.floor(i / size) + .5) * CELL];

function drawCake(level, path) {
  const { size, clues, solution } = level, width = size * CELL + 2 * EDGE;
  const walked = new Map(path.map((square, i) => [square, i]));
  let svg = `<rect width="${width}" height="${width}" rx="24" fill="var(--marzipan)"/>`;
  clues.forEach((clue, i) => {
    const [x, y] = centre(level, i);
    if (clue === '#') {
      svg += `<rect x="${x - 50}" y="${y - 50}" width="100" height="100" fill="#fff"/><path d="M${x - 50} ${y - 50}h100v13h-87v87h-13z" fill="#00000026"/>` +
        `<circle cx="${x + 4}" cy="${y + 12}" r="6" fill="var(--yellow-walked)"/><circle cx="${x + 22}" cy="${y - 6}" r="4" fill="var(--pink-walked)"/><circle cx="${x - 14}" cy="${y + 26}" r="4" fill="var(--pink-walked)"/>`;
      return;
    }
    const colour = (Math.floor(i / size) + i % size) % 2 ? 'yellow' : 'pink';
    svg += `<rect class="crumb__square" style="--i:${walked.get(i) ?? 0}" x="${x - 50}" y="${y - 50}" width="100.5" height="100.5" fill="var(--${colour}${walked.has(i) ? '-walked' : ''})"/>`;
  });
  const [startX, startY] = centre(level, solution[0]);
  svg += `<ellipse cx="${startX}" cy="${startY}" rx="34" ry="31" fill="#8a4a22"/><ellipse cx="${startX}" cy="${startY + 3}" rx="21" ry="18" fill="var(--ant)"/>`;
  if (path.length > 1) {
    const points = path.map(i => centre(level, i).join()).join(' ');
    svg += `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="${points}" stroke="var(--jam)" stroke-width="26"/><polyline points="${points}" stroke="#ff8ba6" stroke-width="5" stroke-dasharray="1 17"/></g>`;
  }
  for (const [i, { need, count, state }] of judge(level, path)) {
    const [x, y] = centre(level, i), wrong = state === 'early' || state === 'late', jam = state === 'right' || state === 'ready';
    svg += `<g class="crumb__clue${state === 'ready' ? ' is-ready' : ''}"><circle cx="${x}" cy="${y}" r="33" fill="var(--${wrong ? 'ant' : 'icing'})"${state === 'ready' ? ' stroke="var(--jam)" stroke-width="9"' : ''}/>` +
      `<text class="crumb__number" x="${x}" y="${y + 10}" font-size="42" fill="${wrong ? '#fff' : jam ? 'var(--jam)' : 'var(--ant)'}">${need}</text>`;
    for (let dot = 0; dot < need; dot++) {
      svg += `<circle cx="${x + (dot - (need - 1) / 2) * 13}" cy="${y + 22}" r="4.6" fill="${wrong ? '#fff' : dot < count ? 'var(--jam)' : '#d9cdc2'}"/>`;
    }
    svg += '</g>';
  }
  return svg;
}

const ANT = '<g stroke="var(--ant)" stroke-width="4.5" stroke-linecap="round" fill="none"><path d="M-3-4-20-16-30-12M-3 0-24 2-32 10M-3 5-19 18-22 30M3-4 20-16 30-12M3 0 24 2 32 10M3 5 19 18 22 30M-4-28-10-40-18-43M4-28 10-40 18-43"/></g><g fill="var(--ant)"><ellipse cy="23" rx="13" ry="18"/><ellipse cy="0" rx="8" ry="10"/><ellipse cy="-20" rx="10.5" ry="11"/></g><g fill="#fff"><ellipse cx="-4" cy="17" rx="3" ry="6" opacity=".45"/><circle cx="-5.5" cy="-24" r="2.6"/><circle cx="5.5" cy="-24" r="2.6"/></g>';

function facing({ size }, path) {
  if (path.length < 2) return 0;
  const step = path.at(-1) - path.at(-2);
  return step === -size ? 0 : step === 1 ? 90 : step === size ? 180 : 270;
}

/* Words */

const clock = total => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const hintText = () => (hints ? plural(hints, 'hint') : 'no hints');
const dateOf = n => new Date(2026, 11, 28 + n);

function message() {
  if (won) return `Every last crumb found in ${clock(secs)}, ${hintText()}.`;
  const states = [...judge(level, path).values()], find = state => states.filter(clue => clue.state === state);
  const [early] = find('early'), [late] = find('late'), ready = find('ready');
  if (early) return `Too soon for that ${early.need}: only ${early.count} walked beside it. Drag back.`;
  if (late) return `Too late for the ${late.need}: it had to be stepped on straight away. Drag back.`;
  if (ready.length > 1) return 'Two squares need you next, and you can only pick one. Drag back.';
  if (ready.length) return `The ${ready[0].need} is ready. It has to be your next step.`;
  if (note) return note;
  const left = level.solution.length - path.length;
  if (left && !neighbours(level, path.at(-1)).some(j => !path.includes(j))) return 'Dead end. Drag back along the trail.';
  return path.length < 2 ? 'Drag from the ant to begin.' : `${plural(left, 'square')} to go`;
}

function untilTomorrow() {
  if (today() !== day) return 'A new level is ready.';
  const now = new Date(), midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const minutes = Math.max(1, Math.ceil((midnight - now) / 6e4));
  return `Next level in ${Math.floor(minutes / 60)}h ${minutes % 60}m.`;
}

/* Screens */

function drawMeta() {
  const weekday = dateOf(day).toLocaleDateString('en-GB', { weekday: 'long' });
  el.meta.textContent = `No. ${day + 1}, ${weekday} · ${clock(secs)}`;
}

function drawBoard() {
  const width = level.size * CELL + 2 * EDGE, [x, y] = centre(level, path.at(-1));
  angle += ((facing(level, path) - angle) % 360 + 540) % 360 - 180; // turn the short way round
  el.board.setAttribute('viewBox', `0 0 ${width} ${width}`);
  el.board.classList.toggle('is-won', won);
  el.cake.innerHTML = drawCake(level, path);
  el.ant.style.transform = `translate(${x}px, ${y}px) rotate(${angle}deg)`;
  el.message.textContent = message();
  el.playing.hidden = won;
  el.finished.hidden = !won;
  el.newLevel.hidden = today() === day;
  action.undo.disabled = !past.length;
  action.restart.disabled = path.length < 2;
  drawMeta();
}

const CRUMB = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M11 21l6 6 12-14" fill="none" stroke="var(--ant)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function drawStats() {
  const s = stats();
  el.figures.innerHTML = [
    ['is-hero', s.streak, s.streak === 1 ? 'day in your current streak' : 'days in your current streak'],
    ['', s.best, 'longest streak'], ['', s.solved, s.solved === 1 ? 'level solved' : 'levels solved'],
    ['', clock(s.average), 'average time'], ['', s.unaided, 'solved without hints'],
  ].map(([name, figure, label]) => `<div class="${name}"><dt>${label}</dt><dd class="crumb__figure">${figure}</dd></div>`).join('');
  el.week.innerHTML = Array.from({ length: 7 }, (_, i) => {
    const n = today() - 6 + i, date = dateOf(n), solved = s.days.has(n);
    return `<li class="${solved ? 'is-solved' : ''}${i === 6 ? ' is-today' : ''}" aria-label="${date.toLocaleDateString('en-GB', { weekday: 'long' })}: ${solved ? 'solved' : 'not solved'}"><span>${solved ? CRUMB : ''}</span>${date.toLocaleDateString('en-GB', { weekday: 'short' })}</li>`;
  }).join('');
  el.next.textContent = untilTomorrow();
  drawMeta();
}

function show(name) {
  view = name;
  dialog.querySelectorAll('[data-view]').forEach(node => { node.hidden = node.dataset.view !== name; });
  el.share.hidden = true;
  action.copy.textContent = 'Copy result';
  if (name === 'stats') drawStats(); else drawBoard();
  dialog.scrollTop = 0;
}

/* Play */

const save = () => write(day, won ? { secs, hints, won } : { path, secs, hints, won });

function loadToday() {
  day = today();
  level = parse(LEVELS[day % LEVELS.length]);
  const saved = read()[day] ?? {};
  won = Boolean(saved.won);
  path = won ? level.solution.slice() : saved.path?.length ? saved.path.slice() : [level.solution[0]];
  secs = saved.secs ?? 0;
  hints = saved.hints ?? 0;
  past = [];
  note = '';
}

function changed() {
  if (path.length === level.solution.length && [...judge(level, path).values()].every(clue => clue.state === 'right')) won = true;
  save();
  drawBoard();
  if (won) dialog.querySelector('[data-el="finished"] button').focus({ preventScroll: true });
}

// One step towards a square: back along the trail, or on to a fresh square.
function stepTowards(target) {
  const { size } = level, head = path.at(-1);
  const across = target % size - head % size, down = Math.floor(target / size) - Math.floor(head / size);
  const options = [];
  if (across) options.push(head + Math.sign(across));
  if (down) options.push(head + Math.sign(down) * size);
  if (Math.abs(down) > Math.abs(across)) options.reverse();
  if (options.includes(path.at(-2))) { path.pop(); return true; }
  const next = options.find(j => neighbours(level, head).includes(j) && !path.includes(j));
  if (next === undefined) return false;
  path.push(next);
  return true;
}

function walkTo(target) {
  let moved = false;
  for (let i = 0; i < 14 && stepTowards(target); i++) moved = true;
  if (moved) { note = ''; changed(); }
}

function remember(before) {
  if (!won && before.join() !== path.join()) { past.push(before); action.undo.disabled = false; }
}

function squareAt(event) {
  const box = el.board.getBoundingClientRect(), scale = (level.size * CELL + 2 * EDGE) / box.width;
  const x = Math.floor(((event.clientX - box.left) * scale - EDGE) / CELL), y = Math.floor(((event.clientY - box.top) * scale - EDGE) / CELL);
  return x < 0 || y < 0 || x >= level.size || y >= level.size ? -1 : y * level.size + x;
}

let dragFrom = null;
el.board.addEventListener('pointerdown', event => {
  if (won || event.button) return;
  const square = squareAt(event);
  if (square < 0 || level.clues[square] === '#') return;
  dragFrom = path.slice();
  el.board.setPointerCapture(event.pointerId);
  const index = path.indexOf(square);
  if (index < 0) walkTo(square);
  else if (index < path.length - 1) { path.length = index + 1; note = ''; changed(); }
});
el.board.addEventListener('pointermove', event => {
  if (!dragFrom || won) return;
  const square = squareAt(event);
  if (square >= 0 && square !== path.at(-1)) walkTo(square);
});
for (const type of ['pointerup', 'pointercancel']) {
  el.board.addEventListener(type, () => { if (dragFrom) remember(dragFrom); dragFrom = null; });
}
el.board.addEventListener('keydown', event => {
  if (won) return;
  if (event.key === 'Backspace') { event.preventDefault(); action.undo.click(); return; }
  const { size } = level, head = path.at(-1);
  const target = { ArrowUp: head - size, ArrowDown: head + size, ArrowLeft: head % size ? head - 1 : -1, ArrowRight: head % size < size - 1 ? head + 1 : -1 }[event.key];
  if (target === undefined) return;
  event.preventDefault();
  if (target < 0 || target >= size * size) return;
  const before = path.slice();
  walkTo(target);
  remember(before);
});

async function copyResult() {
  const text = `Every Last Crumb No. ${day + 1}\nSolved in ${clock(secs)}, ${hintText()}\n${location.origin}${location.pathname}`;
  try {
    await navigator.clipboard.writeText(text);
    action.copy.textContent = 'Copied';
  } catch { // no clipboard access: show the text to copy by hand
    el.share.hidden = false;
    el.share.value = text;
    el.share.select();
  }
}

const actions = {
  close: () => dialog.close(),
  rules: () => show('rules'),
  stats: () => show('stats'),
  board: () => show('play'),
  today: () => { loadToday(); show('play'); },
  copy: copyResult,
  undo: () => { if (past.length) { path = past.pop(); note = ''; changed(); } },
  restart: () => { const before = path.slice(); path = [level.solution[0]]; note = ''; remember(before); changed(); },
  hint: () => {
    const before = path.slice();
    let good = 0;
    while (good < path.length && path[good] === level.solution[good]) good++;
    note = good < path.length ? 'That trail went wrong, so here is the right step from where it did.' : 'One step on.';
    path = level.solution.slice(0, good + 1);
    hints++;
    remember(before);
    changed();
  },
};
dialog.addEventListener('click', event => {
  const button = event.target.closest('[data-do]');
  if (button) actions[button.dataset.do]();
});
// Close on a press outside the box, but not when a drag on the board ends out there.
dialog.addEventListener('pointerdown', event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
});
dialog.addEventListener('close', () => { dragFrom = null; if (!won && path.length > 1) save(); onClose?.(); });

setInterval(() => {
  if (!dialog.open || document.hidden) return;
  if (view === 'play' && !won && path.length > 1) {
    secs++;
    drawMeta();
    if (secs % 5 === 0) save();
  } else if (view === 'stats') el.next.textContent = untilTomorrow();
  if (won) el.newLevel.hidden = today() === day;
}, 1000);

/* Set-up */

el.ant.innerHTML = ANT;
el.examples.innerHTML = [
  [[0, 1], '<b>Not yet.</b> One of its neighbours has been walked. The dots keep count.'],
  [[0, 3, 6, 7], '<b>Now.</b> Two are walked, so the 2 must be your next step.'],
  [[0, 3, 6, 7, 8, 5], '<b>Too late.</b> A third was walked first, so go back.'],
].map(([trail, text]) => {
  const example = { size: 3, solution: [0], clues: [...'....2....'] }, [x, y] = centre(example, trail.at(-1));
  return `<li><svg viewBox="0 0 332 332" aria-hidden="true">${drawCake(example, trail)}<g transform="translate(${x} ${y}) rotate(${facing(example, trail)})">${ANT}</g></svg><span>${text}</span></li>`;
}).join('');

function addStylesheet(href) {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = resolve;
    link.onerror = reject;
    document.head.append(link);
  });
}
// The game can wait for its own styles, but not for its fonts.
addStylesheet('https://fonts.googleapis.com/css2?family=Lilita+One&family=Nunito:wght@500;700;800&display=swap').catch(() => {});
await addStylesheet(new URL('game.css', import.meta.url).href);
document.body.append(dialog);

// Cloudflare Web Analytics only counts page views, so each opening loads a small hidden page
// that carries the beacon. It shows in the reports as popup-opened.html.
let counter = null;
function countOpening() {
  counter?.remove();
  counter = document.createElement('iframe');
  counter.hidden = true;
  counter.src = new URL('popup-opened.html', import.meta.url).href;
  document.body.append(counter);
}

export async function open(options = {}) {
  if (dialog.open) return;
  onClose = options.onClose ?? null;
  loadToday();
  show(won ? 'stats' : 'play');
  dialog.showModal();
  countOpening();
  if (!won) el.board.focus({ preventScroll: true });
}

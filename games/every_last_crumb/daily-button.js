// The front page's daily game button. It says what there is to do today, and loads the game
// itself only when someone opens it.
import { read, stats, today } from './store.js';

const button = document.querySelector('[data-daily-game]');
const note = document.querySelector('[data-daily-game-note]');
const intro = note.textContent;

function refresh() {
  const day = today(), entry = read()[day], { streak } = stats();
  button.textContent = entry?.won ? 'View your stats' : entry?.path?.length > 1 ? 'Finish today’s level' : 'Play today’s level';
  note.textContent = entry?.won
    ? `Today’s level solved. ${streak > 1 ? `You’re on a ${streak}-day streak.` : 'Come back tomorrow for the next one.'}`
    : streak ? `Keep your ${streak}-day streak going.` : intro;
}

let loading = null;
const load = () => (loading ??= import('./game.js').catch(error => { loading = null; throw error; }));

button.addEventListener('pointerenter', () => load().catch(() => {}), { once: true });
button.addEventListener('click', async () => {
  button.setAttribute('aria-busy', 'true');
  try {
    const game = await load();
    await game.open({ onClose: refresh });
  } catch {
    note.textContent = 'The game didn’t load. Check your connection and try again.';
  } finally {
    button.removeAttribute('aria-busy');
  }
});

// A tab left open overnight, or restored with the browser's back button, shows the right day.
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
addEventListener('pageshow', refresh);
refresh();

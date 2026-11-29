// ui.js — the HUD: toolbar, challenge tabs, Tremor Meter, budget bar and the
// result panel. Builds its own DOM inside #hud; main.js wires the handlers.
import { PARTS, CHALLENGES } from './config.js';

const TOOL_DEFS = [
  { id: 'wood', label: 'Wood $5', key: '1' },
  { id: 'steel', label: 'Steel $12', key: '2' },
  { id: 'wheel', label: 'Wheel $20', key: '3' },
  { id: 'stone', label: 'Stone $8', key: '4' },
  { id: 'tnt', label: 'TNT $15', key: '5' },
  { id: 'rope', label: 'Rope $3', key: '6' },
  { id: 'eraser', label: 'Eraser', key: '7' },
];

const ACTION_DEFS = [
  { id: 'truck', label: '▶ Run truck (T)' },
  { id: 'ball', label: '◉ Wrecking ball (G)' },
  { id: 'quake', label: '≋ Earthquake (Q)' },
  { id: 'wind', label: '≫ Wind gust (W)' },
  { id: 'tnt', label: '✹ Detonate TNT (X)' },
  { id: 'showcase', label: '★ Showcase smash (D)' },
  { id: 'reset', label: '↺ Reset yard (R)' },
];

export function createUI(handlers) {
  const hud = document.getElementById('hud');

  const title = document.createElement('div');
  title.id = 'title';
  title.innerHTML = '<b>GIRDER YARD</b><span>Build it. Test it. Smash it.</span>';
  hud.appendChild(title);

  const tabs = document.createElement('div');
  tabs.id = 'tabs';
  for (const c of Object.values(CHALLENGES)) {
    const b = document.createElement('button');
    b.className = 'tab';
    b.dataset.challenge = c.id;
    b.textContent = c.title;
    b.title = c.goal;
    b.addEventListener('click', () => handlers.onChallenge(c.id));
    tabs.appendChild(b);
  }
  hud.appendChild(tabs);

  const tremor = document.createElement('div');
  tremor.id = 'tremor';
  tremor.innerHTML = '<label>TREMOR METER <b id="tremor-pct">0%</b></label><div class="meter"><div class="fill"></div></div><small>Full meter = automatic quake</small>';
  hud.appendChild(tremor);

  const toolbar = document.createElement('div');
  toolbar.id = 'toolbar';
  for (const t of TOOL_DEFS) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = t.id;
    b.innerHTML = `<span class="swatch ${t.id}"></span>${t.label}<kbd>${t.key}</kbd>`;
    b.addEventListener('click', () => handlers.onTool(t.id));
    toolbar.appendChild(b);
  }
  // V3: the action buttons used to live in this vertical toolbar, but
  // with the presets + quake row added the column grew past the viewport
  // and the bottom rows hid behind the status panel — the v3 playtest
  // caught the preset/quake buttons as unclickable. Actions now live in
  // their own horizontal bar along the bottom; the left column keeps the
  // tools, presets and quake level, and fits.
  const actionbar = document.createElement('div');
  actionbar.id = 'actionbar';
  for (const a of ACTION_DEFS) {
    const b = document.createElement('button');
    b.className = 'action';
    b.dataset.action = a.id;
    b.textContent = a.label;
    b.addEventListener('click', () => handlers.onAction(a.id));
    actionbar.appendChild(b);
  }
  hud.appendChild(actionbar);
  const presets = document.createElement('div');
  presets.className = 'presets';
  presets.innerHTML = '<label>Showcase presets</label>';
  for (const [id, label] of [['tower', 'Demo Tower'], ['bridge', 'Demo Bridge']]) {
    const b = document.createElement('button');
    b.className = 'preset';
    b.textContent = label;
    b.addEventListener('click', () => handlers.onPreset(id));
    presets.appendChild(b);
  }
  toolbar.appendChild(presets);
  // V3: quake level picker — the tower challenge is judged at level 3,
  // and the v2 game had no way to choose a level at all.
  const quakeRow = document.createElement('div');
  quakeRow.className = 'quakerow';
  quakeRow.innerHTML = '<label>Quake level</label>';
  for (const lv of [1, 2, 3]) {
    const b = document.createElement('button');
    b.className = 'quake-level';
    b.dataset.level = String(lv);
    b.textContent = String(lv);
    b.addEventListener('click', () => handlers.onQuakeLevel(lv));
    quakeRow.appendChild(b);
  }
  toolbar.appendChild(quakeRow);
  hud.appendChild(toolbar);

  const status = document.createElement('div');
  status.id = 'status';
  status.innerHTML = `
    <div class="row"><span>Budget</span><b id="st-budget"></b></div>
    <div class="bar"><div id="st-budgetfill"></div></div>
    <div class="row"><span>Parts</span><b id="st-parts"></b></div>
    <div class="row"><span>Span</span><b id="st-span"></b></div>
    <div class="row"><span>Height</span><b id="st-height"></b></div>
    <div class="goal" id="st-goal"></div>`;
  hud.appendChild(status);

  const backdrop = document.createElement('div');
  backdrop.id = 'result-backdrop';
  backdrop.className = 'hidden';
  backdrop.addEventListener('click', () => showResult(null));
  hud.appendChild(backdrop);

  const result = document.createElement('div');
  result.id = 'result';
  result.className = 'hidden';
  hud.appendChild(result);

  // V3: one-line transient messages (invalid drag, tremor warning, quake
  // verdicts) — the v2 game said nothing when things went wrong.
  const toast = document.createElement('div');
  toast.id = 'toast';
  toast.className = 'hidden';
  hud.appendChild(toast);
  let toastTimer = null;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), 2600);
  }

  const help = document.createElement('div');
  help.id = 'help';
  help.innerHTML = 'Drag from a glowing joint to build a beam — the far end becomes a new joint · Drag empty space to orbit · Scroll to zoom · 0 toggles orbit<br>Keys: 1–7 tools · T truck · G ball · Q quake · W wind · X TNT · D smash · R reset · Esc closes panels';
  hud.appendChild(help);

  let currentTool = 'wood';
  let currentChallenge = 'bridge';

  function setTool(id) {
    currentTool = id;
    toolbar.querySelectorAll('.tool').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === id);
    });
  }
  function setChallenge(id) {
    currentChallenge = id;
    tabs.querySelectorAll('.tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.challenge === id);
    });
    const goal = document.getElementById('st-goal');
    if (goal) goal.textContent = CHALLENGES[id].goal;
  }
  setTool('wood');
  setChallenge('bridge');

  // V3: the result panel is closable — ✕ button, click on the backdrop,
  // or Escape. The v2 panel had no close at all and blocked the screen
  // until Reset.
  function showResult(r) {
    if (!r) {
      result.classList.add('hidden');
      backdrop.classList.add('hidden');
      return;
    }
    const stars = r.points >= 1100 ? '★★★' : r.points >= 900 ? '★★' : '★';
    result.innerHTML = '<button id="result-close" title="Close (Esc)">✕</button>' +
      `<div class="stars">${stars}</div><h2>${r.title}</h2>` +
      r.lines.map((l) => `<div>${l}</div>`).join('');
    result.querySelector('#result-close').addEventListener('click', () => showResult(null));
    result.classList.remove('hidden');
    backdrop.classList.remove('hidden');
  }

  return {
    get tool() { return currentTool; },
    get challenge() { return currentChallenge; },
    setTool,
    setChallenge,
    showResult,
    toast: showToast,
    setQuakeLevel(level) {
      quakeRow.querySelectorAll('.quake-level').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.level) === level);
      });
    },
    update(state) {
      const spent = state.spent;
      const budget = state.budget;
      document.getElementById('st-budget').textContent = `$${spent} / $${budget}`;
      document.getElementById('st-budgetfill').style.width = `${Math.min(100, (spent / budget) * 100)}%`;
      document.getElementById('st-budgetfill').style.background = spent > budget ? '#c1121f' : '#f2c200';
      document.getElementById('st-parts').textContent = `${state.parts}`;
      document.getElementById('st-span').textContent = `${Math.round(state.span)}%`;
      document.getElementById('st-height').textContent = `${state.height.toFixed(1)} m`;
      const fill = tremor.querySelector('.fill');
      fill.style.width = `${state.tremor}%`;
      fill.style.background = state.tremor > 80
        ? 'linear-gradient(90deg,#f2c200,#c1121f)'
        : 'linear-gradient(90deg,#7CFC00,#f2c200)';
      tremor.classList.toggle('danger', state.tremor > 80);
      const pct = document.getElementById('tremor-pct');
      if (pct) pct.textContent = `${Math.round(state.tremor)}%`;
    },
  };
}

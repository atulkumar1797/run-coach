{
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = window.PLAN;
const KEY = 'runcoach.v1';
const RACE = '2027-02-28';

// ?sim=20 runs the clock 20× faster with fake GPS, for testing at home.
const SIM = +new URLSearchParams(location.search).get('sim') || 0;
const simT0 = Date.now();
const now = () => (SIM ? simT0 + (Date.now() - simT0) * SIM : Date.now());

/* ---------- dates & formatting ---------- */
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const nice = (s, opt = { weekday: 'short', day: 'numeric', month: 'short' }) => parse(s).toLocaleDateString('en-GB', opt);
const clock = (sec) => {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};
const pace = (secPerKm) => (secPerKm && isFinite(secPerKm) ? `${Math.floor(secPerKm / 60)}:${String(Math.round(secPerKm % 60)).padStart(2, '0')}`.replace(/:60$/, ':59') : '–');
const paceWords = (s) => { const m = Math.floor(s / 60), r = Math.round(s % 60); return r ? `${m} ${r}` : `${m} minutes`; };
const parsePace = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t).trim()); return m ? +m[1] * 60 + +m[2] : null; };
const parseDur = (t) => { const p = String(t).trim().split(':').map(Number); if (p.some(isNaN) || !p.length) return null; return p.reduce((a, b) => a * 60 + b, 0); };

/* ---------- state ---------- */
const DEF = { done: {}, skipped: {}, hold: false, runs: [], strength: {}, settings: { easyLo: 555, easyHi: 585, fast: 530, voice: true, paceCalls: true } };
let S;
try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = structuredClone(DEF); }
S.settings = Object.assign({}, DEF.settings, S.settings);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const allRuns = () => [...window.HISTORY, ...S.runs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

const nextWorkout = () => P.list.find((w) => !S.done[w.id] && !S.skipped[w.id]);
const totalSec = (w) => w.segs.reduce((a, s) => a + s.sec, 0);
const estKm = (w) => w.runMin * 60 / ((S.settings.easyLo + S.settings.easyHi) / 2);

/* ---------- header ---------- */
function header() {
  const d = daysBetween(today(), RACE);
  const doneN = P.list.filter((w) => S.done[w.id]).length;
  const best = allRuns().filter((r) => r.dist >= 4.9 && r.dist <= 5.2 && r.dur).sort((a, b) => a.dur / a.dist - b.dur / b.dist)[0];
  $('#count').innerHTML = `
    <div><b>${d > 0 ? d : d === 0 ? 'Today' : 'Done'}</b><span>${d > 0 ? 'days to race' : ''}</span></div>
    <div><b>${doneN}/${P.list.length}</b><span>plan workouts done</span></div>
    ${best ? `<div><b>${clock(best.dur)}</b><span>best 5K</span></div>` : ''}`;
}

/* ---------- Today ---------- */
function barHTML(segs) {
  const t = segs.reduce((a, s) => a + Math.min(s.sec, 6000), 0);
  return `<div class="bar" aria-hidden="true">${segs.map((s) => `<i class="${s.k}" style="width:${(Math.min(s.sec, 6000) / t) * 100}%"></i>`).join('')}</div>
  <div class="legend"><span><b style="background:var(--red)"></b>Run</span><span><b style="background:var(--walk)"></b>Walk</span><span><b style="background:var(--line)"></b>Warm-up / cool-down</span></div>`;
}

function renderToday() {
  const t = today();
  const runs = allRuns();
  const ranYesterday = runs.some((r) => r.date === P.addDays(t, -1));
  const ranToday = runs.some((r) => r.date === t);
  let w = nextWorkout();
  const holding = S.hold;
  const shown = holding ? P.recovery() : w;
  let when = '';
  if (shown && shown.date) {
    const gap = daysBetween(t, shown.date);
    when = gap === 0 ? 'Today' : gap === 1 ? 'Tomorrow' : gap > 1 ? nice(shown.date) : `Planned for ${nice(shown.date)}`;
  }
  const behind = shown && shown.date && daysBetween(shown.date, t) >= 3;
  const dow = parse(t).getDay(); // 1 Mon, 3 Wed
  const strengthDay = dow === 1 || dow === 3 || dow === 5;
  const sDone = S.strength[t] || [];

  let html = '';
  if (shown) {
    html += `<section class="card">
      <p class="kick">${holding ? 'Knee check' : `Week ${shown.week} · ${esc(when)}`}</p>
      <h2>${esc(shown.title)}</h2>
      <p class="mut" style="margin:6px 0 0">${esc(shown.desc)}</p>
      ${barHTML(shown.segs)}
      <div class="facts">
        <div><b>${shown.race ? '10 km' : clock(totalSec(shown))}</b><span>${shown.race ? 'distance' : 'total time'}</span></div>
        <div><b>${shown.race ? '~1:35' : shown.runMin + ' min'}</b><span>${shown.race ? 'at easy pace' : 'running'}</span></div>
        <div><b>${shown.race ? pace(S.settings.easyLo) : '~' + estKm(shown).toFixed(1) + ' km'}</b><span>${shown.race ? 'start pace' : 'at easy pace'}</span></div>
      </div>
      ${holding ? `<p class="note bad">You logged knee pain last time, so this run is replaced with a short run/walk. Only run if stairs and a shallow squat are pain-free. Finish it with “Knee fine” and the plan carries on.</p>` : ''}
      ${!holding && ranToday ? `<p class="note good">You already ran today. Nice work. This one is for next time.</p>` : ''}
      ${!holding && !ranToday && ranYesterday ? `<p class="note">You ran yesterday. Your knee does better with a rest day between runs, so do strength today if you can.</p>` : ''}
      ${!holding && behind ? `<p class="note">This was planned for ${esc(nice(shown.date))}. Do it now, or skip it to get back on schedule. Don't squeeze two runs into back-to-back days.</p>` : ''}
      ${shown.focus && !holding ? `<p class="small mut">This week: ${esc(shown.focus)}. Easy pace means ${pace(S.settings.easyLo)}–${pace(S.settings.easyHi)} per km: slow enough to talk.</p>` : ''}
      <div class="row" style="margin-top:14px">
        <button class="btn red" data-start="${holding ? 'recovery' : shown.id}">Start workout</button>
        ${holding ? '' : `<button class="btn ghost" data-skip="${shown.id}">Skip</button>`}
      </div>
    </section>`;
  } else {
    html += `<section class="card"><h2>Plan complete</h2><p>Every workout of the 10K plan is done or skipped. Next stop on the roadmap: base building to 15 km.</p></section>`;
  }

  html += `<section class="card">
    <h3>Before every run: knee prep</h3>
    <p class="small mut" style="margin-top:0">Your journal showed the knee stays happy when you do this first.</p>
    <ul class="check">
      <li><label>Backward walking</label><span>2–3 min</span></li>
      <li><label>Bodyweight squats, knees over toes</label><span>15</span></li>
      <li><label>Quad sets</label><span>10 each leg</span></li>
    </ul>
  </section>`;

  html += `<section class="card">
    <p class="kick">${strengthDay ? 'Strength day' : 'Strength (Mon, Wed, Fri)'}</p>
    <h3>Knee-strong routine · 15 min</h3>
    <ul class="check">${P.strength.map(([n, r], i) => `<li><input type="checkbox" id="s${i}" data-str="${i}" ${sDone.includes(i) ? 'checked' : ''}><label for="s${i}">${esc(n)}</label><span>${esc(r)}</span></li>`).join('')}</ul>
  </section>`;

  html += `<section class="card"><div class="row">
    <button class="btn ghost" data-start="free">Free run</button>
    <button class="btn ghost" data-add="1">Add a run</button></div>
    <p class="small mut" style="margin-bottom:0">Ran with only your watch or Strava? Use “Add a run” so the plan knows.</p></section>`;
  $('#v-today').innerHTML = html;
}

/* ---------- Plan ---------- */
function renderPlan() {
  const nx = nextWorkout();
  const byWeek = {};
  P.list.forEach((w) => (byWeek[w.week] ||= []).push(w));
  const tag = (w) => S.done[w.id] ? '<span class="tag done">Done</span>' : S.skipped[w.id] ? '<span class="tag skip">Skipped</span>' : nx && nx.id === w.id ? '<span class="tag next">Next</span>' : '';
  $('#v-plan').innerHTML = `
  <section class="card"><h3>The road to a marathon</h3><div class="road">${P.roadmap.map((r) => `<div><span><b>${esc(r.what)}</b><span class="small mut">${esc(r.when)} · ${esc(r.note)}</span></span></div>`).join('')}</div></section>
  <section class="card"><h3>10K plan · 11 weeks + race</h3>
  <p class="small mut" style="margin-top:0">3 runs a week, long run on Sunday. Runs are timed, not measured in km, so your knee sets the pace. Every 3–4 weeks is an easier week.</p>
  ${Object.entries(byWeek).map(([n, ws]) => `<div class="week"><h3>${n === '12' ? 'Race week' : 'Week ' + n}${ws[0].easyWeek ? ' · easier' : ''}</h3><p class="small mut" style="margin:0 0 4px">${esc(ws[0].focus)}</p>
    ${ws.map((w) => `<div class="wo"><span class="d">${esc(nice(w.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span><span>${esc(w.title)}<br><span class="small mut">${esc(w.desc)}</span></span>${tag(w)}</div>`).join('')}</div>`).join('')}
  </section>`;
}

/* ---------- Runs log ---------- */
function renderLog() {
  const runs = allRuns();
  const withPace = runs.filter((r) => r.dist && r.dur && r.dist >= 1.5).slice(0, 14).reverse();
  const paces = withPace.map((r) => r.dur / r.dist);
  const slow = Math.max(...paces, 600), fast = Math.min(...paces, 480);
  const yearKm = runs.filter((r) => r.date.startsWith(today().slice(0, 4))).reduce((a, r) => a + (r.dist || 0), 0);
  const month = today().slice(0, 7);
  const monthRuns = runs.filter((r) => r.date.startsWith(month)).length;
  $('#v-log').innerHTML = `
  <section class="card">
    <h3>Your pace is getting faster</h3>
    <div class="facts"><div><b>${runs.length}</b><span>runs logged</span></div><div><b>${yearKm.toFixed(0)} km</b><span>this year</span></div><div><b>${monthRuns}</b><span>runs this month</span></div></div>
    <p class="small mut" style="margin:0 0 8px">Pace per km, oldest at the top. Shorter bar = faster.</p>
    ${withPace.map((r, i) => `<div class="prow"><span class="small">${esc(nice(r.date, { day: 'numeric', month: 'short' }))}${r.approx ? '*' : ''}</span><span class="t ${paces[i] > 570 ? 'slow' : ''}" style="width:${25 + ((paces[i] - fast + 20) / (slow - fast + 20)) * 75}%"></span><b class="small">${pace(paces[i])}</b></div>`).join('')}
    <p class="small mut">* approximate date from the journal</p>
  </section>
  <section class="card"><div class="row"><button class="btn red" data-add="1">Add a run</button></div></section>
  <section class="card"><h3>All runs</h3>
  ${runs.map((r) => `<div class="lrow"><span><b>${esc(nice(r.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}</b>${r.approx ? ' <span class="small mut">(approx.)</span>' : ''}<br><span class="small">${esc(r.title || 'Run')}</span></span>
    <span class="r">${r.dist ? r.dist.toFixed(2) + ' km' : ''}<br><span class="small mut">${r.dur ? clock(r.dur) : ''}${r.dist && r.dur ? ' · ' + pace(r.dur / r.dist) + '/km' : ''}</span></span>
    ${r.note || r.knee != null ? `<span class="s">${r.knee != null ? ['Knee fine', 'Knee a little sore', 'Knee pain'][r.knee] + (r.note ? ' · ' : '') : ''}${esc(r.note || '')}${r.src === 'app' || r.src === 'manual' ? ` · <button class="tag" data-del="${esc(r.id)}" style="border:0">Delete</button>` : ''}</span>` : r.src !== 'journal' ? `<span class="s"><button class="tag" data-del="${esc(r.id)}" style="border:0">Delete</button></span>` : ''}
  </div>`).join('')}
  </section>`;
}

/* ---------- Settings ---------- */
function renderSet() {
  const st = S.settings;
  $('#v-set').innerHTML = `
  <section class="card"><h3>Pace</h3>
    <div class="grid2">
      <label class="f">Easy pace from<input id="eLo" inputmode="numeric" value="${pace(st.easyLo)}"></label>
      <label class="f">Easy pace to<input id="eHi" inputmode="numeric" value="${pace(st.easyHi)}"></label>
    </div>
    <label class="f">Warn me if I run faster than<input id="eFast" inputmode="numeric" value="${pace(st.fast)}"></label>
    <p class="small mut" style="margin-top:0">Format min:sec per km, like 9:15. Your recent easy runs were 9:19–9:45, and your 5K best was 8:59.</p>
  </section>
  <section class="card"><h3>Voice</h3>
    <ul class="check">
      <li><input type="checkbox" id="vOn" ${st.voice ? 'checked' : ''}><label for="vOn">Speak run / walk changes</label></li>
      <li><input type="checkbox" id="pOn" ${st.paceCalls ? 'checked' : ''}><label for="pOn">Speak pace every km and when too fast</label></li>
    </ul>
    <div class="row" style="margin-top:10px"><button class="btn ghost" id="vTest">Test voice</button><button class="btn" id="sSave">Save settings</button></div>
  </section>
  <section class="card"><h3>Backup</h3>
    <p class="small mut" style="margin-top:0">Your runs are stored on this phone only. Copy a backup now and then, and paste it into Notes.</p>
    <div class="row"><button class="btn ghost" id="bCopy">Copy backup</button><button class="btn ghost" id="bShow">Restore</button></div>
    <div id="bBox" class="hide" style="margin-top:12px"><label class="f">Paste a backup<textarea id="bText" rows="5"></textarea></label><button class="btn" id="bLoad">Restore this backup</button></div>
    <p id="bMsg" class="small"></p>
  </section>
  <section class="card"><h3>Running with the phone</h3>
    <p class="small" style="margin:0">Keep this app open with the screen on while you run. The app keeps the screen awake, but if you lock it, GPS and voice stop until you unlock. Earphones work well for the voice.</p>
  </section>`;
}

/* ---------- views ---------- */
const views = { today: renderToday, plan: renderPlan, log: renderLog, set: renderSet };
let view = 'today';
function show(v) {
  view = v;
  for (const k in views) $('#v-' + k).classList.toggle('hide', k !== v);
  document.querySelectorAll('nav.tabs button').forEach((b) => b.dataset.v === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  header();
  views[v]();
  scrollTo(0, 0);
}

/* ---------- voice & beeps ---------- */
let actx;
function unlockAudio() {
  try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch {}
}
function beep(f = 880, ms = 160, n = 1) {
  if (!actx) return;
  for (let i = 0; i < n; i++) {
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * (ms / 1000 + 0.08);
    o.frequency.value = f; o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    o.start(t); o.stop(t + ms / 1000 + 0.02);
  }
}
let voice;
function pickVoice() {
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => v.lang === 'en-IN') || vs.find((v) => v.lang.startsWith('en-GB')) || vs.find((v) => v.lang.startsWith('en'));
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
/* ---------- on-screen cue, vibration, pocket mode (styles added here so only this file changes) ---------- */
{
  const st = document.createElement('style');
  st.textContent = `#rCue{margin-top:14px;padding:14px 16px;border-radius:16px;background:rgba(0,0,0,.28);font-size:26px;font-weight:850;line-height:1.2;min-height:62px;transition:opacity .4s}
#rCue:empty{opacity:0}
#run .ctrl{grid-template-columns:1fr 1fr 1fr}
#rPocket{background:rgba(0,0,0,.28);color:#fff}
#pocket{position:fixed;inset:0;z-index:30;background:#000;color:#777;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;padding:24px;font-weight:700;user-select:none;-webkit-user-select:none}
#pocket .pc{font-size:30px;color:#bbb;line-height:1.2;max-width:90%}
#pocket .pt{font-size:56px;color:#999;font-variant-numeric:tabular-nums}
#hapWrap{position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none}`;
  document.head.appendChild(st);
  const cue = document.createElement('div'); cue.id = 'rCue'; cue.setAttribute('aria-live', 'assertive');
  $('#rNext').after(cue);
  const pb = document.createElement('button'); pb.id = 'rPocket'; pb.textContent = 'Pocket mode';
  $('#run .ctrl').prepend(pb);
  const pk = document.createElement('div'); pk.id = 'pocket'; pk.className = 'hide';
  pk.innerHTML = '<div class="pt" id="pkT"></div><div class="pc" id="pkC"></div><div class="small">Double-tap to show the screen</div>';
  document.body.appendChild(pk);
  // iPhone has no vibration API for websites. Tapping an iOS 18 "switch" toggle gives a small haptic tick: we use that.
  const hw = document.createElement('div'); hw.id = 'hapWrap';
  hw.innerHTML = '<input type="checkbox" switch id="hapSw"><label for="hapSw" id="hapLb">.</label>';
  document.body.appendChild(hw);
  pb.onclick = () => { pk.classList.remove('hide'); };
  let lastTap = 0;
  pk.addEventListener('click', () => { const t = Date.now(); if (t - lastTap < 450) pk.classList.add('hide'); lastTap = t; });
}
let cueTimer;
function showCue(text) {
  const c = $('#rCue'); if (!c) return;
  c.textContent = text; $('#pkC').textContent = text;
  clearTimeout(cueTimer);
  cueTimer = setTimeout(() => { c.textContent = ''; $('#pkC').textContent = ''; }, 12000);
}
function buzz(long) {
  try {
    if (navigator.vibrate) { navigator.vibrate(long ? [300, 120, 300] : 200); return; }
    const lb = $('#hapLb'); lb.click(); if (long) setTimeout(() => lb.click(), 180);
  } catch {}
}

function say(text, force) {
  if (R && !R.ended) { showCue(text); buzz(/^(Run|Walk|Stride|Last|Workout)/.test(text)); }
  if ((!S.settings.voice && !force) || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.rate = 1; u.volume = 1;
  speechSynthesis.speak(u);
}

/* ---------- workout engine ---------- */
let R = null; // current run
let wake = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => (wake = null)); } } catch {}
}
document.addEventListener('visibilitychange', () => { if (R && !document.hidden) { keepAwake(); tick(); } });

const segWord = { warm: 'Warm-up walk', run: 'Run', walk: 'Walk', stride: 'Stride', cool: 'Cool-down walk' };
const minutesWords = (sec) => sec >= 60 ? `${Math.round(sec / 60)} minute${Math.round(sec / 60) === 1 ? '' : 's'}` : `${sec} seconds`;

function startWorkout(id) {
  const w = id === 'recovery' ? P.recovery() : id === 'free' ? P.freeRun() : P.list.find((x) => x.id === id);
  if (!w) return;
  unlockAudio();
  say(w.type === 'free' ? 'Free run. Go when you are ready.' : `Starting ${w.title}. ${w.segs[0].k === 'warm' ? 'Begin with a 5 minute warm-up walk. Do your knee prep first.' : ''}`, true);
  const starts = []; let acc = 0;
  w.segs.forEach((s) => { starts.push(acc); acc += s.sec; });
  R = { w, starts, total: acc, t0: now(), paused: 0, pauseAt: null, seg: 0, cued: {}, dist: 0, pts: [], last: null, kmMarks: [], lastKmT: 0, lastWarn: 0, half: false, ended: false, gpsOK: false };
  $('#run').classList.remove('hide');
  $('#rTitle').textContent = w.title;
  $('#rTotal').textContent = w.type === 'free' ? '' : 'of ' + clock(acc);
  $('#rBar').innerHTML = w.type === 'free' ? '' : w.segs.map((s) => `<i style="flex:${s.sec} 1 0"></i>`).join('');
  $('#rPause').textContent = 'Pause';
  keepAwake();
  startGPS();
  R.timer = setInterval(tick, 250);
  tick();
}

const elapsed = () => ((R.pauseAt ?? now()) - R.t0 - R.paused) / 1000;

function tick() {
  if (!R || R.ended) return;
  if (SIM && !R.pauseAt) simGPS();
  const e = elapsed();
  const w = R.w;
  let i = R.starts.findIndex((st, k) => e < st + w.segs[k].sec);
  if (i === -1) { finish(true); return; }
  const seg = w.segs[i];
  const left = R.starts[i] + seg.sec - e;
  if (i !== R.seg || !R.cued['start' + i]) {
    R.seg = i; R.cued['start' + i] = true;
    if (e > 1) {
      beep(seg.k === 'run' || seg.k === 'stride' ? 1046 : 660, 180, 2);
      const nxt = w.segs[i + 1];
      if (seg.k === 'run' && w.type !== 'free') say(`Run now. ${minutesWords(seg.sec)}. Easy pace.`);
      else if (seg.k === 'stride') say('Stride. 20 seconds, quick and relaxed.');
      else if (seg.k === 'walk') say(`Walk. ${minutesWords(seg.sec)}.`);
      else if (seg.k === 'cool') say('Last part. 5 minute cool-down walk. Great work.');
      void nxt;
    }
  }
  if (w.type !== 'free' && seg.sec >= 120 && left <= 30.5 && left > 29 && !R.cued['30-' + i]) { R.cued['30-' + i] = true; say(seg.k === 'run' ? '30 seconds, then walk.' : '30 seconds, then run.'); }
  if (left <= 3.2 && left > 0 && !R.cued[`c${i}-${Math.ceil(left)}`] && w.type !== 'free') { R.cued[`c${i}-${Math.ceil(left)}`] = true; beep(520, 90); }
  if (w.type !== 'free' && !R.half && e >= R.total / 2 && R.total > 900) { R.half = true; say('Halfway done.'); }

  // screen
  const run = $('#run');
  run.className = seg.k;
  $('#rSeg').textContent = seg.k === 'run' && w.race ? 'Race' : segWord[seg.k];
  $('#rLeft').textContent = w.type === 'free' ? clock(e) : clock(left);
  const nxt = w.segs[i + 1];
  $('#rNext').textContent = w.type === 'free' ? 'Tap End when you finish' : nxt ? `Next: ${segWord[nxt.k]} ${minutesWords(nxt.sec)}` : 'Last part';
  $('#rElapsed').textContent = clock(e);
  $('#pkT').textContent = `${$('#rSeg').textContent} ${$('#rLeft').textContent}`;
  [...$('#rBar').children].forEach((b, k) => b.classList.toggle('on', k <= i));
  $('#rDist').textContent = (R.dist / 1000).toFixed(2);
  const cur = rollingPace();
  $('#rPace').textContent = pace(cur);
  $('#rAvg').textContent = R.dist > 100 ? pace(e / (R.dist / 1000)) : '–';
  const tooFast = cur && cur < S.settings.fast && (seg.k === 'run');
  $('#rPaceBox').classList.toggle('fast', !!tooFast);
  if (tooFast && S.settings.paceCalls && e - R.lastWarn > 90 && e - R.starts[i] > 45) {
    R.lastWarn = e;
    say(`Easy. You are at ${paceWords(cur)}. Slow down to about ${paceWords((S.settings.easyLo + S.settings.easyHi) / 2)}.`);
  }
  if (w.race && R.dist >= 10000 && !R.cued.ten) { R.cued.ten = true; say('Ten kilometres! You did it!'); finish(true); }
}

/* ---------- GPS ---------- */
function startGPS() {
  if (SIM) { $('#rGps').textContent = 'GPS: simulated'; return; }
  if (!('geolocation' in navigator)) { $('#rGps').textContent = 'No GPS on this device'; return; }
  R.watch = navigator.geolocation.watchPosition(onPos, (err) => {
    $('#rGps').textContent = err.code === 1 ? 'Location blocked: allow it in Settings' : 'Searching for GPS…';
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
}
const hav = (a, b) => {
  const R6 = 6371000, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R6 * Math.asin(Math.sqrt(x));
};
function onPos(p) {
  if (!R || R.ended) return;
  const acc = p.coords.accuracy;
  $('#rGps').textContent = acc <= 25 ? 'GPS good' : `GPS weak (±${Math.round(acc)} m)`;
  if (acc > 35 || R.pauseAt) { if (R.pauseAt) R.last = null; return; }
  addPoint({ t: elapsed(), lat: p.coords.latitude, lon: p.coords.longitude });
}
function addPoint(pt) {
  if (R.last) {
    const d = hav(R.last, pt), dt = pt.t - R.last.t;
    if (dt <= 0) return;
    if (d / dt > 7) return; // faster than 25 km/h: a GPS jump
    if (d < 3) return; // jitter while standing
    R.dist += d;
  }
  R.last = pt;
  R.pts.push({ t: pt.t, d: R.dist });
  if (R.pts.length > 600) R.pts.splice(0, R.pts.length - 600);
  const km = Math.floor(R.dist / 1000);
  if (km > R.kmMarks.length) {
    const split = pt.t - R.lastKmT; R.lastKmT = pt.t; R.kmMarks.push(split);
    $('#rKm').textContent = pace(split);
    if (S.settings.paceCalls) say(`${km} kilometre${km > 1 ? 's' : ''}. That kilometre took ${paceWords(split)}.`);
  }
}
function rollingPace() {
  const p = R.pts; if (p.length < 2) return null;
  const end = p[p.length - 1];
  if (elapsed() - end.t > 15) return null;
  let j = p.length - 1;
  while (j > 0 && end.t - p[j - 1].t <= 45) j--;
  const d = end.d - p[j].d, t = end.t - p[j].t;
  return d > 25 && t > 8 ? t / (d / 1000) : null;
}
// fake GPS for ?sim=N
function simGPS() {
  const e = elapsed();
  const seg = R.w.segs[R.seg];
  const spk = seg.k === 'run' ? 560 : seg.k === 'stride' ? 420 : 660; // sec per km
  if (!R.simLast) R.simLast = { t: e, lat: 30.9686, lon: 76.5266 };
  const dt = e - R.simLast.t; if (dt < 1) return;
  const m = (1000 / spk) * dt;
  const pt = { t: e, lat: R.simLast.lat + m / 111320, lon: R.simLast.lon };
  R.simLast = pt; addPoint(pt);
}

/* ---------- pause / end ---------- */
$('#rPause').onclick = () => {
  if (!R) return;
  unlockAudio();
  if (R.pauseAt) { R.paused += now() - R.pauseAt; R.pauseAt = null; $('#rPause').textContent = 'Pause'; say('Resumed.'); }
  else { R.pauseAt = now(); $('#rPause').textContent = 'Resume'; say('Paused.'); }
  tick();
};
$('#rEnd').onclick = () => {
  if (!R) return;
  if ($('#rEnd').dataset.sure) { delete $('#rEnd').dataset.sure; $('#rEnd').textContent = 'End'; finish(false); }
  else { $('#rEnd').dataset.sure = 1; $('#rEnd').textContent = 'Tap again to end'; setTimeout(() => { delete $('#rEnd').dataset.sure; $('#rEnd').textContent = 'End'; }, 3000); }
};

function finish(complete) {
  if (!R || R.ended) return;
  R.ended = true;
  clearInterval(R.timer);
  if (R.watch != null) navigator.geolocation.clearWatch(R.watch);
  try { wake && wake.release(); } catch {}
  wake = null;
  const e = Math.min(elapsed(), R.total);
  const km = R.dist / 1000;
  if (complete) { beep(880, 200, 3); say(`Workout complete. ${km >= 0.1 ? km.toFixed(2) + ' kilometres.' : ''} How is your knee?`); }
  R.result = { dur: Math.round(e), dist: km >= 0.05 ? +km.toFixed(2) : null, complete, splits: R.kmMarks };
  $('#run').classList.add('hide');
  $('#pocket').classList.add('hide');
  showDone();
}

function showDone(manual) {
  const r = manual ? null : R.result;
  const w = manual ? null : R.w;
  let knee = null;
  $('#doneIn').innerHTML = `
    <p class="kick">${manual ? 'Add a run' : r.complete ? 'Workout complete' : 'Ended early'}</p>
    <h2 style="font-size:34px">${manual ? 'Log a run' : esc(w.title)}</h2>
    ${manual ? `<section class="card">
      <label class="f">Date<input type="date" id="mDate" value="${today()}" max="${today()}"></label>
      <div class="grid2"><label class="f">Distance (km)<input id="mDist" inputmode="decimal" placeholder="5.02"></label>
      <label class="f">Time (h:mm:ss or mm:ss)<input id="mDur" inputmode="numeric" placeholder="45:11"></label></div>
      <label class="f">Counts as plan workout<select id="mPlan"><option value="">No, extra run</option>${P.list.filter((x) => !S.done[x.id]).slice(0, 6).map((x) => `<option value="${x.id}">${esc(nice(x.date))}: ${esc(x.title)}</option>`).join('')}</select></label>
    </section>` : `<section class="card"><div class="facts">
      <div><b>${clock(r.dur)}</b><span>time</span></div>
      <div><b>${r.dist != null ? r.dist.toFixed(2) : '–'}</b><span>km</span></div>
      <div><b>${r.dist ? pace(r.dur / r.dist) : '–'}</b><span>avg /km</span></div></div>
      ${r.splits.length ? `<p class="small mut" style="margin:0">Km splits: ${r.splits.map(pace).join(' · ')}</p>` : ''}
      ${r.dist == null ? `<p class="small mut">No GPS distance. You can type it from your watch below.</p><label class="f">Distance (km)<input id="fixDist" inputmode="decimal"></label>` : ''}
    </section>`}
    <section class="card"><h3>How is your knee?</h3>
      <div class="knee"><button data-k="0">Fine</button><button data-k="1">A little sore</button><button data-k="2">Pain</button></div>
      <p id="kMsg" class="small"></p>
      <label class="f">Notes<textarea id="dNote" rows="3" placeholder="Weather, how it felt, shoes…"></textarea></label>
    </section>
    <div class="row"><button class="btn red" id="dSave">Save run</button><button class="btn ghost" id="dDrop">${manual ? 'Cancel' : 'Discard'}</button></div>`;
  $('#done').classList.remove('hide');
  $('#done').scrollTop = 0;
  const msgs = [
    ['good', 'Great. The plan carries on as normal.'],
    ['', 'Ice for 15 minutes and stretch quads and calves. Next run, stop if it turns into pain.'],
    ['bad', 'Rest for 2 days and ice it. Your next run becomes a short knee-safe run/walk, and the plan pauses until the knee is fine. If pain lasts more than a week, see a physio.'],
  ];
  document.querySelectorAll('.knee button').forEach((b) => (b.onclick = () => {
    knee = +b.dataset.k;
    document.querySelectorAll('.knee button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    $('#kMsg').className = 'small note ' + msgs[knee][0];
    $('#kMsg').textContent = msgs[knee][1];
  }));
  $('#dDrop').onclick = () => { $('#done').classList.add('hide'); R = null; show(view); };
  $('#dSave').onclick = () => {
    let run;
    if (manual) {
      const dist = parseFloat($('#mDist').value), dur = parseDur($('#mDur').value);
      if (!(dist > 0) && !(dur > 0)) { $('#kMsg').className = 'small note bad'; $('#kMsg').textContent = 'Add a distance or a time.'; return; }
      const planId = $('#mPlan').value;
      run = { id: 'm' + Date.now(), date: $('#mDate').value || today(), dur: dur || null, dist: dist > 0 ? dist : null, src: 'manual', title: planId ? P.list.find((x) => x.id === planId).title : 'Run' };
      if (planId) { S.done[planId] = run.id; run.plan = planId; }
    } else {
      const fix = $('#fixDist') && parseFloat($('#fixDist').value);
      run = { id: 'a' + Date.now(), date: today(), dur: r.dur, dist: fix > 0 ? fix : r.dist, splits: r.splits, src: 'app', title: w.title, plan: w.id };
      if (P.list.some((x) => x.id === w.id) && (r.complete || r.dur > totalSec(w) * 0.6)) S.done[w.id] = run.id;
      if (w.id === 'recovery' && knee === 0) S.hold = false;
    }
    run.knee = knee; run.note = $('#dNote').value.trim();
    if (knee === 2) S.hold = true;
    S.runs.push(run); save();
    $('#done').classList.add('hide'); R = null;
    show(manual ? 'log' : 'today');
  };
}

/* ---------- events ---------- */
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button,input');
  if (!b) return;
  if (b.dataset.v) show(b.dataset.v);
  else if (b.dataset.start) startWorkout(b.dataset.start);
  else if (b.dataset.skip) {
    if (b.dataset.sure) { S.skipped[b.dataset.skip] = true; save(); show('today'); }
    else { b.dataset.sure = 1; b.textContent = 'Tap again to skip'; }
  }
  else if (b.dataset.add) showDone(true);
  else if (b.dataset.del) {
    if (b.dataset.sure) {
      const r = S.runs.find((x) => x.id === b.dataset.del);
      if (r && r.plan && S.done[r.plan] === r.id) delete S.done[r.plan];
      S.runs = S.runs.filter((x) => x.id !== b.dataset.del); save(); show('log');
    } else { b.dataset.sure = 1; b.textContent = 'Tap to confirm'; }
  }
  else if (b.dataset.str != null) {
    const t = today(), i = +b.dataset.str, arr = S.strength[t] || [];
    S.strength[t] = b.checked ? [...new Set([...arr, i])] : arr.filter((x) => x !== i); save();
  }
  else if (b.id === 'vTest') { unlockAudio(); beep(); say('Run now. 10 minutes. Easy pace.', true); }
  else if (b.id === 'sSave') {
    const lo = parsePace($('#eLo').value), hi = parsePace($('#eHi').value), f = parsePace($('#eFast').value);
    if (lo && hi && f && lo <= hi) {
      Object.assign(S.settings, { easyLo: lo, easyHi: hi, fast: f, voice: $('#vOn').checked, paceCalls: $('#pOn').checked }); save();
      b.textContent = 'Saved';
    } else b.textContent = 'Check the paces';
    setTimeout(() => (b.textContent = 'Save settings'), 1800);
  }
  else if (b.id === 'bCopy') {
    const txt = JSON.stringify(S);
    navigator.clipboard.writeText(txt).then(() => ($('#bMsg').textContent = 'Backup copied. Paste it into Notes.'), () => { $('#bBox').classList.remove('hide'); $('#bText').value = txt; $('#bMsg').textContent = 'Select the text above and copy it.'; });
  }
  else if (b.id === 'bShow') $('#bBox').classList.toggle('hide');
  else if (b.id === 'bLoad') {
    try { const d = JSON.parse($('#bText').value); if (!d.runs) throw 0; S = Object.assign({}, DEF, d); S.settings = Object.assign({}, DEF.settings, d.settings); save(); $('#bMsg').textContent = 'Backup restored.'; header(); }
    catch { $('#bMsg').textContent = 'That doesn’t look like a backup.'; }
  }
});

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
show('today');
}

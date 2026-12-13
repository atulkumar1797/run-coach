// Training plan: Chandigarh 10K, Sunday 28 Feb 2027.
// 3 runs a week (Sun long, Tue easy, Thu easy) + strength on Mon & Wed.
// Long run grows ~10% a week, with an easier week every 3–4 weeks (knee first).
window.PLAN = (() => {
  const START = '2026-12-13'; // Sunday, week 1 day 1
  // W(reps, runMin, walkMin): reps × (run, walk). walk 0 = continuous.
  const W = (reps, run, walk = 1) => ({ reps, run, walk });
  const weeks = [
    { focus: 'Same as your 5-to-10K app, week 1', long: W(4, 10), tue: W(3, 10), thu: W(3, 10) },
    { focus: 'Long run grows to 50 min', long: W(5, 10), tue: W(1, 30, 0), thu: W(3, 10) },
    { focus: 'Longer run blocks', long: W(3, 18), tue: W(1, 35, 0), thu: W(1, 30, 0) },
    { focus: 'One hour on your feet', long: W(3, 20), tue: W(1, 35, 0), thu: W(1, 35, 0) },
    { focus: 'Easier week: let the knee catch up', long: W(1, 40, 0), tue: W(1, 30, 0), thu: W(1, 30, 0), easy: true },
    { focus: 'Two long blocks', long: W(2, 33), tue: W(1, 40, 0), thu: W(1, 35, 0), strides: true },
    { focus: 'Building to 72 min', long: W(2, 36), tue: W(1, 40, 0), thu: W(1, 35, 0), strides: true },
    { focus: 'Easier week', long: W(1, 50, 0), tue: W(1, 35, 0), thu: W(1, 30, 0), strides: true, easy: true },
    { focus: '80 minutes', long: W(2, 40), tue: W(1, 40, 0), thu: W(1, 35, 0), strides: true },
    { focus: 'Peak: about 10 km at easy pace', long: W(3, 30), tue: W(1, 40, 0), thu: W(1, 35, 0), strides: true },
    { focus: 'Taper: fresh legs for race day', long: W(1, 60, 0), tue: W(1, 30, 0), thu: W(1, 20, 0), strides: true, easy: true },
  ];

  const addDays = (iso, n) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d + n);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  };

  // Turn a W() into timed segments (seconds).
  function segments(w, strides) {
    const s = [{ k: 'warm', sec: 300, label: 'Warm-up walk' }];
    for (let i = 0; i < w.reps; i++) {
      s.push({ k: 'run', sec: w.run * 60, label: 'Run' });
      if (w.walk && i < w.reps - 1) s.push({ k: 'walk', sec: w.walk * 60, label: 'Walk' });
    }
    if (strides) {
      for (let i = 0; i < 4; i++) {
        s.push({ k: 'walk', sec: 60, label: 'Walk' });
        s.push({ k: 'stride', sec: 20, label: 'Stride' });
      }
    }
    s.push({ k: 'cool', sec: 300, label: 'Cool-down walk' });
    return s;
  }

  const describe = (w) => w.walk ? `${w.reps} × ${w.run} min run, ${w.walk} min walk` : `${w.run} min easy run, non-stop`;

  const list = [];
  weeks.forEach((wk, i) => {
    const ws = addDays(START, i * 7);
    const add = (type, day, w, title) => {
      const strides = type === 'thu' && wk.strides;
      list.push({
        id: `w${i + 1}-${type}`, week: i + 1, date: addDays(ws, day), type, title,
        desc: describe(w) + (strides ? ' + 4 strides' : ''),
        runMin: w.reps * w.run, segs: segments(w, strides), focus: wk.focus, easyWeek: !!wk.easy,
      });
    };
    add('long', 0, wk.long, 'Long run');
    add('tue', 2, wk.tue, 'Easy run');
    add('thu', 4, wk.thu, wk.strides ? 'Easy run + strides' : 'Easy run');
  });
  list.push({
    id: 'race', week: 12, date: '2027-02-28', type: 'race', title: 'Chandigarh 10K',
    desc: 'Race day. Start slower than you want, finish strong.', runMin: 95, race: true, focus: 'Race day',
    segs: [{ k: 'warm', sec: 300, label: 'Warm-up walk' }, { k: 'run', sec: 7200, label: 'Race' }],
  });

  const recovery = () => ({
    id: 'recovery', type: 'recovery', title: 'Knee-safe run', desc: '5 × 2 min run, 1 min walk',
    runMin: 10, segs: segments(W(5, 2), false), focus: 'Easy return after knee pain',
  });
  const freeRun = () => ({
    id: 'free', type: 'free', title: 'Free run', desc: 'No plan, just run. Stop when you want.',
    runMin: 0, segs: [{ k: 'run', sec: 4 * 3600, label: 'Run' }], focus: '',
  });

  const strength = [
    ['Backward walking', '2 min'],
    ['Quad sets (squeeze thigh, knee flat)', '10 each leg'],
    ['Single-leg glute bridge', '2 × 10 each leg'],
    ['Controlled step-downs (low step)', '2 × 10 each leg'],
    ['Clamshells', '2 × 12 each leg'],
    ['Wall sit (45–60°)', '3 × 30 s'],
    ['Calf raises', '2 × 15'],
    ['Pushups (in sets)', '50 total'],
    ['Plank', '1 min'],
  ];

  const roadmap = [
    { when: 'Feb 2027', what: 'Chandigarh 10K', note: 'This plan' },
    { when: 'Mar–Sep 2027', what: 'Base to 15 km', note: 'Long runs in the cool mornings' },
    { when: 'Oct–Nov 2027', what: 'Half marathon', note: '21.1 km' },
    { when: 'Dec 2027–Feb 2028', what: 'Full marathon', note: '42.2 km, winter race season' },
  ];

  return { START, list, recovery, freeRun, strength, roadmap, addDays };
})();

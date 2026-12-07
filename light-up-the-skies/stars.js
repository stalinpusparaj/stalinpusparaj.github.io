// Wish a Star (Public Wishes): fans send a firework wish to a public figure, most of all on their birthday, and the
// sky counts them ("12,340 fireworks for … today"). A curated list only (STARS below, names as commonly written, no
// photos, no party names or symbols), listed A–Z, never in an order of our choosing. A star's wish is an ordinary
// Public Wish (wishes.js: the occasion's own preset line, never free text) whose To is the star's name, plus one count:
// Firestore star_days/<yyyymmdd> {c: {<star id>: n}, last: <star id>}, raised by exactly one, with a marker
// star_days/<yyyymmdd>/fans/<uid>_<star id> so a phone counts once per star per day (firebase/firestore.rules).
// One read of that day document gives every star's count and both boards.
// Remote switches (RTDB wish_cfg, read on open): pol === false hides the leaders (e.g. during elections, the Model
// Code of Conduct), board === false hides the "most celebrated" boards, hide {<star id>: true} takes one name off at once
// (a removal request, a correction pending). Missing: everything shown.
(function (root) {
  'use strict';
  // cat: film | sport | music | icon | leader. b: the birthday they celebrate, MM-DD. role: what they are known for
  // (leaders: the office, never the party). Filled from a sourced, twice-checked list (2 Dec 2026).
  const STARS = [
    // Film
    { id: "shah-rukh-khan", name: "Shah Rukh Khan", to: "Shah Rukh Khan", cat: 'film', b: '11-02', role: "Hindi films" },
    { id: "amitabh-bachchan", name: "Amitabh Bachchan", to: "Amitabh Bachchan", cat: 'film', b: '10-11', role: "Hindi films" },
    { id: "aamir-khan", name: "Aamir Khan", to: "Aamir Khan", cat: 'film', b: '03-14', role: "Hindi films" },
    { id: "deepika-padukone", name: "Deepika Padukone", to: "Deepika Padukone", cat: 'film', b: '01-05', role: "Hindi films" },
    { id: "alia-bhatt", name: "Alia Bhatt", to: "Alia Bhatt", cat: 'film', b: '03-15', role: "Hindi films" },
    { id: "ranbir-kapoor", name: "Ranbir Kapoor", to: "Ranbir Kapoor", cat: 'film', b: '09-28', role: "Hindi films" },
    { id: "hrithik-roshan", name: "Hrithik Roshan", to: "Hrithik Roshan", cat: 'film', b: '01-10', role: "Hindi films" },
    { id: "akshay-kumar", name: "Akshay Kumar", to: "Akshay Kumar", cat: 'film', b: '09-09', role: "Hindi films" },
    { id: "priyanka-chopra", name: "Priyanka Chopra", to: "Priyanka Chopra", cat: 'film', b: '07-18', role: "Hindi films" },
    { id: "rajinikanth", name: "Rajinikanth", to: "Rajinikanth", cat: 'film', b: '12-12', role: "Tamil films" },
    { id: "ajith-kumar", name: "Ajith Kumar", to: "Ajith Kumar", cat: 'film', b: '05-01', role: "Tamil films" },
    { id: "suriya", name: "Suriya", to: "Suriya", cat: 'film', b: '07-23', role: "Tamil films" },
    { id: "nayanthara", name: "Nayanthara", to: "Nayanthara", cat: 'film', b: '11-18', role: "Tamil films" },
    { id: "dhanush", name: "Dhanush", to: "Dhanush", cat: 'film', b: '07-28', role: "Tamil films" },
    { id: "sivakarthikeyan", name: "Sivakarthikeyan", to: "Sivakarthikeyan", cat: 'film', b: '02-17', role: "Tamil films" },
    { id: "chiranjeevi", name: "Chiranjeevi", to: "Chiranjeevi", cat: 'film', b: '08-22', role: "Telugu films" },
    { id: "prabhas", name: "Prabhas", to: "Prabhas", cat: 'film', b: '10-23', role: "Telugu films" },
    { id: "allu-arjun", name: "Allu Arjun", to: "Allu Arjun", cat: 'film', b: '04-08', role: "Telugu films" },
    { id: "mahesh-babu", name: "Mahesh Babu", to: "Mahesh Babu", cat: 'film', b: '08-09', role: "Telugu films" },
    { id: "jr-ntr", name: "Jr NTR", to: "Jr NTR", cat: 'film', b: '05-20', role: "Telugu films" },
    { id: "ram-charan", name: "Ram Charan", to: "Ram Charan", cat: 'film', b: '03-27', role: "Telugu films" },
    { id: "mohanlal", name: "Mohanlal", to: "Mohanlal", cat: 'film', b: '05-21', role: "Malayalam films" },
    { id: "mammootty", name: "Mammootty", to: "Mammootty", cat: 'film', b: '09-07', role: "Malayalam films" },
    { id: "yash", name: "Yash", to: "Yash", cat: 'film', b: '01-08', role: "Kannada films" },
    { id: "kichcha-sudeep", name: "Kichcha Sudeep", to: "Kichcha Sudeep", cat: 'film', b: '09-02', role: "Kannada films" },
    { id: "prosenjit-chatterjee", name: "Prosenjit Chatterjee", to: "Prosenjit", cat: 'film', b: '09-30', role: "Bengali films" },
    // Sport
    { id: "ms-dhoni", name: "MS Dhoni", to: "MS Dhoni", cat: 'sport', b: '07-07', role: "Cricket" },
    { id: "virat-kohli", name: "Virat Kohli", to: "Virat Kohli", cat: 'sport', b: '11-05', role: "Cricket" },
    { id: "rohit-sharma", name: "Rohit Sharma", to: "Rohit Sharma", cat: 'sport', b: '04-30', role: "Cricket" },
    { id: "sachin-tendulkar", name: "Sachin Tendulkar", to: "Sachin Tendulkar", cat: 'sport', b: '04-24', role: "Cricket" },
    { id: "jasprit-bumrah", name: "Jasprit Bumrah", to: "Jasprit Bumrah", cat: 'sport', b: '12-06', role: "Cricket" },
    { id: "smriti-mandhana", name: "Smriti Mandhana", to: "Smriti Mandhana", cat: 'sport', b: '07-18', role: "Cricket" },
    { id: "shubman-gill", name: "Shubman Gill", to: "Shubman Gill", cat: 'sport', b: '09-08', role: "Cricket" },
    { id: "hardik-pandya", name: "Hardik Pandya", to: "Hardik Pandya", cat: 'sport', b: '10-11', role: "Cricket" },
    { id: "neeraj-chopra", name: "Neeraj Chopra", to: "Neeraj Chopra", cat: 'sport', b: '12-24', role: "Javelin" },
    { id: "pv-sindhu", name: "PV Sindhu", to: "PV Sindhu", cat: 'sport', b: '07-05', role: "Badminton" },
    { id: "sunil-chhetri", name: "Sunil Chhetri", to: "Sunil Chhetri", cat: 'sport', b: '08-03', role: "Football" },
    { id: "mary-kom", name: "Mary Kom", to: "Mary Kom", cat: 'sport', b: '03-01', role: "Boxing" },
    { id: "d-gukesh", name: "D Gukesh", to: "D Gukesh", cat: 'sport', b: '05-29', role: "Chess" },
    // Music
    { id: "a-r-rahman", name: "A R Rahman", to: "A R Rahman", cat: 'music', b: '01-06', role: "Music composer" },
    { id: "ilaiyaraaja", name: "Ilaiyaraaja", to: "Ilaiyaraaja", cat: 'music', b: '06-02', role: "Music composer" },
    { id: "anirudh-ravichander", name: "Anirudh Ravichander", to: "Anirudh", cat: 'music', b: '10-16', role: "Music composer" },
    { id: "arijit-singh", name: "Arijit Singh", to: "Arijit Singh", cat: 'music', b: '04-25', role: "Playback singer" },
    { id: "shreya-ghoshal", name: "Shreya Ghoshal", to: "Shreya Ghoshal", cat: 'music', b: '03-12', role: "Playback singer" },
    { id: "sonu-nigam", name: "Sonu Nigam", to: "Sonu Nigam", cat: 'music', b: '07-30', role: "Playback singer" },
    { id: "diljit-dosanjh", name: "Diljit Dosanjh", to: "Diljit Dosanjh", cat: 'music', b: '01-06', role: "Singer and actor" },
    // Icons
    { id: "sudha-murty", name: "Sudha Murty", to: "Sudha Murty", cat: 'icon', b: '08-19', role: "Author and philanthropist" },
    // Leaders: the office they hold or held, never the party. Balanced across the national and state parties.
    { id: "droupadi-murmu", name: "Droupadi Murmu", to: "Droupadi Murmu", cat: 'leader', b: '06-20', role: "President of India" },
    { id: "c-p-radhakrishnan", name: "C. P. Radhakrishnan", to: "CP Radhakrishnan", cat: 'leader', b: '05-04', role: "Vice President of India" },
    { id: "narendra-modi", name: "Narendra Modi", to: "Narendra Modi", cat: 'leader', b: '09-17', role: "Prime Minister of India" },
    { id: "rahul-gandhi", name: "Rahul Gandhi", to: "Rahul Gandhi", cat: 'leader', b: '06-19', role: "Leader of Opposition, {0}", ra: "Lok Sabha" },
    { id: "mallikarjun-kharge", name: "Mallikarjun Kharge", to: "Mallikarjun Kharge", cat: 'leader', b: '07-21', role: "Leader of Opposition, {0}", ra: "Rajya Sabha" },
    { id: "yogi-adityanath", name: "Yogi Adityanath", to: "Yogi Adityanath", cat: 'leader', b: '06-05', role: "Chief Minister of {0}", ra: "Uttar Pradesh" },
    { id: "vijay", name: "Vijay", to: "Vijay", cat: 'leader', b: '06-22', role: "Chief Minister of {0}", ra: "Tamil Nadu" },
    { id: "d-k-shivakumar", name: "D K Shivakumar", to: "D K Shivakumar", cat: 'leader', b: '05-15', role: "Chief Minister of {0}", ra: "Karnataka" },
    { id: "devendra-fadnavis", name: "Devendra Fadnavis", to: "Devendra Fadnavis", cat: 'leader', b: '07-22', role: "Chief Minister of {0}", ra: "Maharashtra" },
    { id: "revanth-reddy", name: "Revanth Reddy", to: "Revanth Reddy", cat: 'leader', b: '11-08', role: "Chief Minister of {0}", ra: "Telangana" },
    { id: "n-chandrababu-naidu", name: "N Chandrababu Naidu", to: "Chandrababu Naidu", cat: 'leader', b: '04-20', role: "Chief Minister of {0}", ra: "Andhra Pradesh" },
    { id: "v-d-satheesan", name: "V D Satheesan", to: "V D Satheesan", cat: 'leader', b: '05-31', role: "Chief Minister of {0}", ra: "Kerala" },
    { id: "suvendu-adhikari", name: "Suvendu Adhikari", to: "Suvendu Adhikari", cat: 'leader', b: '12-15', role: "Chief Minister of {0}", ra: "West Bengal" },
    { id: "samrat-choudhary", name: "Samrat Choudhary", to: "Samrat Choudhary", cat: 'leader', b: '11-16', role: "Chief Minister of {0}", ra: "Bihar" },
    { id: "bhagwant-mann", name: "Bhagwant Mann", to: "Bhagwant Mann", cat: 'leader', b: '10-17', role: "Chief Minister of {0}", ra: "Punjab" },
    { id: "himanta-biswa-sarma", name: "Himanta Biswa Sarma", to: "Himanta Sarma", cat: 'leader', b: '02-01', role: "Chief Minister of {0}", ra: "Assam" },
    { id: "hemant-soren", name: "Hemant Soren", to: "Hemant Soren", cat: 'leader', b: '08-10', role: "Chief Minister of {0}", ra: "Jharkhand" },
    { id: "omar-abdullah", name: "Omar Abdullah", to: "Omar Abdullah", cat: 'leader', b: '03-10', role: "Chief Minister of {0}", ra: "Jammu and Kashmir" },
    { id: "eknath-shinde", name: "Eknath Shinde", to: "Eknath Shinde", cat: 'leader', b: '02-09', role: "Deputy Chief Minister of {0}", ra: "Maharashtra" },
    { id: "sunetra-pawar", name: "Sunetra Pawar", to: "Sunetra Pawar", cat: 'leader', b: '10-18', role: "Deputy Chief Minister of {0}", ra: "Maharashtra" },
    { id: "pawan-kalyan", name: "Pawan Kalyan", to: "Pawan Kalyan", cat: 'leader', b: '09-02', role: "Deputy Chief Minister of {0}", ra: "Andhra Pradesh" },
    { id: "tejashwi-yadav", name: "Tejashwi Yadav", to: "Tejashwi Yadav", cat: 'leader', b: '11-09', role: "Leader of Opposition, {0}", ra: "Bihar" },
    { id: "naveen-patnaik", name: "Naveen Patnaik", to: "Naveen Patnaik", cat: 'leader', b: '10-16', role: "Leader of Opposition, {0}", ra: "Odisha" },
    { id: "pinarayi-vijayan", name: "Pinarayi Vijayan", to: "Pinarayi Vijayan", cat: 'leader', b: '05-24', role: "Leader of Opposition, {0}", ra: "Kerala" },
    { id: "m-k-stalin", name: "M K Stalin", to: "M K Stalin", cat: 'leader', b: '03-01', role: "Former Chief Minister of {0}", ra: "Tamil Nadu" },
    { id: "edappadi-k-palaniswami", name: "Edappadi K Palaniswami", to: "Palaniswami", cat: 'leader', b: '05-12', role: "Former Chief Minister of {0}", ra: "Tamil Nadu" },
    { id: "mamata-banerjee", name: "Mamata Banerjee", to: "Mamata Banerjee", cat: 'leader', b: '01-05', role: "Former Chief Minister of {0}", ra: "West Bengal" },
    { id: "akhilesh-yadav", name: "Akhilesh Yadav", to: "Akhilesh Yadav", cat: 'leader', b: '07-01', role: "Former Chief Minister of {0}", ra: "Uttar Pradesh" },
    { id: "mayawati", name: "Mayawati", to: "Mayawati", cat: 'leader', b: '01-15', role: "Former Chief Minister of {0}", ra: "Uttar Pradesh" },
    { id: "arvind-kejriwal", name: "Arvind Kejriwal", to: "Arvind Kejriwal", cat: 'leader', b: '08-16', role: "Former Chief Minister of {0}", ra: "Delhi" },
    { id: "nitish-kumar", name: "Nitish Kumar", to: "Nitish Kumar", cat: 'leader', b: '03-01', role: "Former Chief Minister of {0}", ra: "Bihar" },
    { id: "uddhav-thackeray", name: "Uddhav Thackeray", to: "Uddhav Thackeray", cat: 'leader', b: '07-27', role: "Former Chief Minister of {0}", ra: "Maharashtra" },
    { id: "y-s-jagan-mohan-reddy", name: "Y S Jagan Mohan Reddy", to: "Jagan Mohan Reddy", cat: 'leader', b: '12-21', role: "Former Chief Minister of {0}", ra: "Andhra Pradesh" },
    { id: "k-chandrashekar-rao", name: "K Chandrashekar Rao", to: "KCR", cat: 'leader', b: '02-17', role: "Former Chief Minister of {0}", ra: "Telangana" },
    { id: "sharad-pawar", name: "Sharad Pawar", to: "Sharad Pawar", cat: 'leader', b: '12-12', role: "Member of Parliament" },
    { id: "kamal-haasan", name: "Kamal Haasan", to: "Kamal Haasan", cat: 'leader', b: '11-07', role: "Member of Parliament and actor" },
    { id: "vinesh-phogat", name: "Vinesh Phogat", to: "Vinesh Phogat", cat: 'leader', b: '08-25', role: "Olympic wrestler and MLA" },
  ];
  const CATS = ['film', 'sport', 'music', 'icon', 'leader'];
  const idOk = (id) => /^[a-z0-9-]{2,30}$/.test(id);
  let cfg = { pol: true, board: true, hide: {} }, cfgKnown = false; // cfgKnown: the switches were read, now or on an earlier visit (not just the defaults)
  const shown = (s) => !(cfg.hide && cfg.hide[s.id]) && (cfg.pol !== false || s.cat !== 'leader');
  const byId = () => new Map(STARS.filter(shown).map((s) => [s.id, s]));
  const pad = (n) => String(n).padStart(2, '0');
  const mmdd = (d = new Date()) => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const day = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  // The list as it may be shown now: leaders only while the switch allows them; A–Z by name.
  function all() { return STARS.filter(shown).sort((a, b) => a.name.localeCompare(b.name)); }
  // Birthdays today, then in the coming days (for "coming up"): [{ star, inDays }].
  function birthdays(within = 0, d = new Date()) {
    const out = [];
    for (let k = 0; k <= within; k++) { const x = new Date(d); x.setDate(d.getDate() + k); const m = mmdd(x); for (const s of all()) if (s.b === m) out.push({ star: s, inDays: k }); }
    return out;
  }
  // A star's role in the player's language: a pattern ("Chief Minister of {0}") and its place, each translated.
  const roleText = (s, t = (x) => x) => (s && s.role ? t(s.role).replace('{0}', s.ra ? t(s.ra) : '') : '');
  function search(q, t) {
    const n = String(q || '').trim().toLowerCase();
    return n ? all().filter((s) => s.name.toLowerCase().includes(n) || s.to.toLowerCase().includes(n) || roleText(s).toLowerCase().includes(n) || (t && roleText(s, t).toLowerCase().includes(n))) : all();
  }
  // ----- Counts: one read of today's document -----
  const COUNT_KEY = 'luts:stars:counts', MINE_KEY = 'luts:stars:mine';
  let counts = {}, countsDay = 0, countsAt = 0, loading = null;
  function cached() { try { const c = JSON.parse(localStorage.getItem(COUNT_KEY) || 'null'); if (c && c.d === day() && c.c && typeof c.c === 'object') { counts = c.c; countsDay = c.d; } } catch (e) { /* none */ } }
  async function loadCounts(fresh) {
    if (!fresh && countsDay === day() && Date.now() - countsAt < 120e3) return counts; // (fresh for two minutes)
    const fb = root.LUTSFirebase;
    if (!fb || !fb.on) { cached(); return counts; }
    try {
      const res = await fetch(`${fb.docs}/star_days/${day()}`, { cache: 'no-store' });
      if (res.status === 404) { counts = {}; countsDay = day(); countsAt = Date.now(); return counts; }
      if (!res.ok) throw new Error('read ' + res.status);
      const doc = await res.json(), m = doc.fields && doc.fields.c && doc.fields.c.mapValue && doc.fields.c.mapValue.fields, out = {};
      for (const [k, v] of Object.entries(m || {})) if (idOk(k)) out[k] = +(v.integerValue || 0);
      counts = out; countsDay = day(); countsAt = Date.now();
      try { localStorage.setItem(COUNT_KEY, JSON.stringify({ d: countsDay, c: counts })); } catch (e) { /* not kept */ }
    } catch (e) { cached(); }
    return counts;
  }
  const load = (fresh) => (loading = loading || loadCounts(fresh).finally(() => { loading = null; }));
  const count = (id) => counts[id] || 0;
  // The boards: the most celebrated today among stars (film, sport, music, icons) and among leaders; only who has wishes.
  function board(kind, n = 5) {
    if (cfg.board === false) return [];
    const ids = byId(), rows = [];
    for (const [id, c] of Object.entries(counts)) {
      const s = ids.get(id);
      if (!s || !c || (kind === 'leader' ? s.cat !== 'leader' : s.cat === 'leader')) continue; // (hidden names and switched-off leaders are not in byId)
      rows.push({ star: s, n: c });
    }
    return rows.sort((a, b) => b.n - a.n || a.star.name.localeCompare(b.star.name)).slice(0, n);
  }
  // ----- Counting a wish: the marker and the +1 in one commit -----
  const mine = () => { try { const v = JSON.parse(localStorage.getItem(MINE_KEY) || '{}'); return v && v.d === day() && Array.isArray(v.ids) ? v.ids : []; } catch (e) { return []; } };
  const wishedToday = (id) => mine().includes(id);
  // bump(id) -> 'ok' | 'already' (counted for them today from this account) | 'busy' (the day's document was too
  // busy: try again) | 'offline'. Only a count that went through, or the rules' refusal of a second one, is remembered.
  const STATUS = async (res) => { try { const j = await res.clone().json(); return (j && j.error && j.error.status) || ''; } catch (e) { return ''; } };
  // Wish a Star is India's (its list is India's stars and leaders): outside India nothing is ever counted.
  const india = () => !root.LUTSCountry || root.LUTSCountry.india();
  async function bump(id) {
    if (!idOk(id) || !byId().has(id) || !india()) return 'offline';
    if (wishedToday(id)) return 'already';
    const fb = root.LUTSFirebase;
    if (!fb || !fb.on) return 'offline';
    try {
      const tok = await fb.token(), uid = fb.uid(), d = day(), base = fb.docs.replace(/^https:\/\/firestore\.googleapis\.com\/v1\//, '');
      const body = { writes: [
        { update: { name: `${base}/star_days/${d}/fans/${uid}_${id}`, fields: { at: { timestampValue: new Date().toISOString() } } }, currentDocument: { exists: false } },
        { update: { name: `${base}/star_days/${d}`, fields: { last: { stringValue: id } } }, updateMask: { fieldPaths: ['last'] },
          updateTransforms: [{ fieldPath: `c.\`${id}\``, increment: { integerValue: '1' } }] }] };
      let res = null, status = '';
      for (let tries = 0; tries < 6; tries++) { // a big birthday: many phones write the same day document at once
        res = await fetch(`${fb.docs}:commit`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` }, body: JSON.stringify(body) });
        if (res.ok) break;
        status = await STATUS(res);
        if (!['ABORTED', 'UNAVAILABLE', 'RESOURCE_EXHAUSTED'].includes(status) && ![409, 429, 503].includes(res.status)) break;
        if (tries < 5) await new Promise((r) => setTimeout(r, Math.min(2000, 250 * 2 ** tries) * (0.6 + Math.random() * 0.8))); // (about 6 s at most)
      }
      if (!res.ok) {
        if (res.status === 403 || status === 'PERMISSION_DENIED') { remember(id); return 'already'; } // (the rules refuse a second count)
        if (res.status === 409 || res.status === 429 || res.status === 503) return 'busy';
        return 'offline';
      }
      remember(id); counts[id] = count(id) + 1;
      try { localStorage.setItem(COUNT_KEY, JSON.stringify({ d: day(), c: counts })); } catch (e) { /* not kept */ }
      return 'ok';
    } catch (e) { return 'offline'; }
  }
  function remember(id) { try { localStorage.setItem(MINE_KEY, JSON.stringify({ d: day(), ids: [...new Set([...mine(), id])] })); } catch (e) { /* not kept */ } }
  // The remote switches (RTDB wish_cfg {pol, board}); read once per open, the last value kept for offline.
  const CFG_KEY = 'luts:stars:cfg';
  async function loadCfg(rtdb) {
    try { const c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); if (c && typeof c === 'object') { cfg = { ...cfg, ...c }; cfgKnown = true; } } catch (e) { /* none */ }
    if (!rtdb) return cfg;
    try {
      const res = await fetch(`${rtdb}/wish_cfg.json`, { cache: 'no-store' });
      if (res.ok) {
        const v = await res.json(), hide = {};
        if (v && v.hide && typeof v.hide === 'object') for (const [k, on] of Object.entries(v.hide)) if (on === true && idOk(k)) hide[k] = true;
        cfg = { pol: !v || v.pol !== false, board: !v || v.board !== false, hide }; cfgKnown = true;
        localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
      }
    } catch (e) { /* keep the last */ }
    return cfg;
  }
  const settings = () => ({ ...cfg, hide: { ...(cfg.hide || {}) } });
  // A name the switches hide now (one taken off the list, or a leader while leaders are off): a shared wish's link
  // shows nothing of a wish for them (game.js openWishLink). While the switches could not be read at all (a slow or
  // failed read on a browser that never had them), every name on the list counts as hidden: the defaults hide no one,
  // and a name the owner switched off must not show because a request was slow.
  const hides = (name) => { const n = String(name || '').trim().toLowerCase(); return !!n && STARS.some((s) => (!cfgKnown || !shown(s)) && (s.to.toLowerCase() === n || s.name.toLowerCase() === n)); };
  root.LUTSStars = { STARS, CATS, india, roleText, all, birthdays, search, load, count, board, bump, wishedToday, loadCfg, settings, hides, day, mmdd, get: (id) => byId().get(id) || null };
})(typeof window !== 'undefined' ? window : globalThis);

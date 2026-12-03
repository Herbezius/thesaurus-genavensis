/* Thesaurus Genavensis — jeu élève (chasse au trésor + malédictions entre groupes) */
(() => {
const { QUIZ, SPHINX, CURSES, PROTECTIONS, BOONS, SCENES, FINALE, OBJETS, PRECIS } = window.TG;
const scene = id => SCENES.find(x => x.id === id);
const ZONES = ['cour', '113', '114', '115', '0203', 'etage'];
const N = 8, DUR = 300, H1 = 90, H2 = 180, H3 = 270, LOCK = 15, SYNC_MS = 3000;
const KEY = 'thesaurus-netlify-v1';
const STOP = new Set(['le','la','les','l','un','une','des','de','du','d','au','aux','sa','son','ses','par','en','avec','et','c','est','il','elle','tient','a','sur','dans']);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true } catch (e) { return v === undefined ? null : false } }
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
const quiz = id => QUIZ.find(q => q.id === id);

let S = ls(KEY) || { screen: 'join' };
let B = { groups: [], meta: null, ok: true };
const PH = {}, VID = {};
const save = () => ls(KEY, S);

function loadPhotos() { for (let i = 0; i <= N; i++) { const p = ls(KEY + '-ph-' + i); if (p) PH[i] = p } }
loadPhotos();

/* ---------- réseau ---------- */
async function api(route, body) {
  const r = await fetch('/api/' + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let data = {}; try { data = await r.json() } catch (e) {}
  if (!r.ok) { const err = new Error(data.error || 'Erreur réseau'); err.status = r.status; throw err }
  return data;
}
const ident = () => ({ code: S.code, gid: S.gid, token: S.token });
let syncing = false;
async function sync() {
  if (!S.gid || syncing) return; syncing = true;
  try {
    const st = cur();
    const res = await api('sync', { ...ident(), since: S.since || '', state: {
      idx: S.i, found: S.found, sesterces: S.sesterces, gloire: S.gloire || 0, status: S.screen === 'end' ? 'end' : S.screen,
      qStart: S.screen === 'q' && st ? st.t0 : null, done: S.screen === 'end', protections: S.prot, log: S.log.slice(-40),
      qid: st ? st.id : 0, pending: Object.keys(S.pending || {}), final: S.fin || null, busy: busyCount(), recap: (S.qs || []).map(x => ({ id: x.id, pts: x.pts, bonus: x.bonus || 0, err: nErr(x), via: x.via || null, el: x.elapsed == null ? null : x.elapsed, ariane: !!x.ariane })), abandon: S.arianeOld || [] } });
    const wasStarted = !!(B.meta && B.meta.started !== false), known = !!B.meta;
    B = { ...res, ok: true, skew: res.now - Date.now() };
    if (wasStarted !== res.meta.started && S.screen === 'ready') { if (known && res.meta.started) { buzz([200, 100, 200]); toast('C\'est parti ! La chasse est ouverte.') } render() }
    for (const c of res.inbox) { if (S.applied.includes(c.id)) continue; S.applied.push(c.id); if (!S.since || c.id > S.since) S.since = c.id; incoming(c) }
    for (const a of res.adj) { if (S.adjApplied.includes(a.id)) continue; S.adjApplied.push(a.id); const unit = a.kind === 'gloire' ? 'gloire' : 'sesterces'; if (unit === 'gloire') S.gloire = Math.max(0, (S.gloire || 0) + a.amount); else S.sesterces = Math.max(0, S.sesterces + a.amount); addLog('adj', `${a.amount > 0 ? '+' : ''}${a.amount} ${unit} : ${a.reason}`); toast(`${a.amount > 0 ? '+' : ''}${a.amount} ${unit} — ${a.reason}`) }
    save();
  } catch (e) {
    B.ok = false;
    if (e.status === 403 || e.status === 404) { B.gone = e.message }
  } finally { syncing = false; drawBoard(); if (!$('#temple').hidden) drawTemple(true); drawRank() }
}
setInterval(sync, SYNC_MS);

/* ---------- vidéos ---------- */
async function probe(url) { if (!url || url in VID) return; VID[url] = null; try { const r = await fetch(url, { method: 'HEAD' }); VID[url] = r.ok && /video/.test(r.headers.get('content-type') || 'video') } catch (e) { VID[url] = false } }
QUIZ.forEach(q => probe(q.video)); Object.values(CURSES).forEach(c => probe(c.video)); SCENES.forEach(x => probe(x.video));

/* ---------- correction des réponses libres ---------- */
function toks(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’'`-]/g, ' ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(t => t && !STOP.has(t)).map(t => t.length > 3 && /[sx]$/.test(t) && !/^[ivxlc]+$/.test(t) ? t.slice(0, -1) : t) }
function lev(a, b) { const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n] }
function near(a, b) { if (a === b) return true; if (/^\d+$/.test(a) || /^\d+$/.test(b) || /^[ivxlc]+$/.test(b)) return false; const L = Math.max(a.length, b.length); return L >= 7 ? lev(a, b) <= 2 : L >= 4 ? lev(a, b) <= 1 : false }
function precise(input, q) {
  if (!q.top) return false; const t = toks(input);
  return q.top.some(set => set.every(w0 => { const w = toks(w0)[0] || w0; return t.some(x => x === w || (!q.topExact && w.length >= 6 && lev(x, w) <= 1)) }));
}
function check(input, q) {
  const t = toks(input); if (!t.length) return false;
  const accT = q.acc.map(toks), accWords = new Set(accT.flat());
  const bad = new Set(q.fausses.flatMap(toks).filter(w => !accWords.has(w)));
  if (t.some(w => [...bad].some(b => near(w, b)))) return false;
  if (t.length > 3) return false;
  if (accT.some(a => a.join(' ') === t.join(' '))) return true;
  return accT.filter(a => a.length === 1).some(a => t.some(w => near(w, a[0])));
}

/* ---------- partie ---------- */
const cur = () => S.qs && S.qs[S.i];
const elapsed = () => Math.min(DUR, (Date.now() - cur().t0) / 1000);
const cap = el => el < H1 ? 10 : el < H2 ? 8 : el < H3 ? 6 : 2;
const nErr = st => st.wrong.length + st.qwrong.length;
function addLog(kind, text) { S.log.push({ t: Date.now(), kind, text }); if (S.log.length > 150) S.log.shift() }

async function join(code, name, players) {
  const res = await api('game/join', { code, name, players });
  B = { groups: [], meta: res.meta, ok: true };
  for (let i = 0; i <= N; i++) { ls(KEY + '-ph-' + i, null); delete PH[i] }
  const start = Math.floor(Math.random() * ZONES.length), order = ZONES.slice(start).concat(ZONES.slice(0, start));
  // Règle d'équité : chaque groupe reçoit exactement une énigme dans les étages (Beaux-Arts, salles 4xx), les autres en bas.
  const pool = QUIZ.filter(q => q.id !== FINALE.qid && !q.off), up = shuffle(pool.filter(isUp)), down = shuffle(pool.filter(q => !isUp(q)));
  const pick = (up.length ? [up[0], ...down.slice(0, N - 1)] : down.slice(0, N)).sort((a, b) => order.indexOf(a.zone) - order.indexOf(b.zone));
  S = { screen: 'ready', code: res.code, gid: res.gid, token: res.token, name, players, i: 0, sesterces: 10, gloire: 0, found: 0,
    prot: { egide: 0, miroir: 0 }, pending: {}, since: '', applied: [], adjApplied: [], log: [], queue: [],
    qs: pick.map(q => ({ id: q.id, opts: shuffle([q.bonne, ...q.fausses]), wrong: [], qwrong: [], pts: null, t0: null, lockUntil: 0, elapsed: null, nophoto: false, via: null, fx: {} })) };
  save(); render(); sync();
}
function begin() {
  if (!B.meta || B.meta.started === false) return;
  if (S.i === 0 && !S.rulesSeen) { S.queue = S.queue || []; if (!S.queue.some(x => x.kind === 'rules')) S.queue.unshift({ kind: 'rules', step: 0 }); save(); showOverlay(); return }
  const st = cur(); st.t0 = Date.now();
  const by = n => typeof S.pending[n] === 'string' ? S.pending[n] : '';
  st.fx = { dedaleUntil: S.pending.dedale ? Date.now() + 60000 : 0, noSalle: !!S.pending.brouillard, noJoker: !!S.pending.tantale, apollon: !!S.pending.apollon, by: { dedale: by('dedale'), brouillard: by('brouillard'), tantale: by('tantale') } };
  S.pending = {}; S.screen = 'q'; save(); render(); sync();
}
function win(via) {
  const st = cur(), el = elapsed(); st.pts = Math.max(1, cap(el) - 2 * nErr(st)); st.elapsed = Math.round(el); st.via = via;
  st.bonus = st.precis ? PRECIS : 0;
  S.sesterces += st.pts + st.bonus; S.gloire = (S.gloire || 0) + st.pts + st.bonus; S.found++; S.screen = 'res'; buzz([60, 40, 60]); save(); render(); sync();
}
function fail() { const st = cur(); if (st.pts !== null) return; st.pts = 0; st.elapsed = DUR; S.screen = 'res'; buzz([300, 100, 300]); save(); render(); sync() }
function miss() { cur().lockUntil = Date.now() + LOCK * 1000; buzz([200]); save(); updateQ(true) }
function submitFree() {
  const st = cur(), q = quiz(st.id), inp = $('#ans'); if (!inp || Date.now() < st.lockUntil) return;
  const v = inp.value.trim(); if (!v) return; if (elapsed() >= DUR) return fail();
  if (check(v, q)) { st.precis = precise(v, q); st.answer = v.slice(0, 60); return win('libre') }
  st.wrong.push(v.slice(0, 40)); inp.value = ''; miss();
}
function pickOpt(o) { const st = cur(), q = quiz(st.id); if (Date.now() < st.lockUntil) return; if (elapsed() >= DUR) return fail(); if (o === q.bonne) return win('joker'); st.qwrong.push(o); miss() }
function next() { S.i++; if (S.i >= N) { S.screen = 'final'; S.fin = S.fin || { step: 0, answers: [], score: 0, text: '', sent: false } } else S.screen = 'ready'; save(); render(); sync() }
function buzz(p) { try { navigator.vibrate && navigator.vibrate(p) } catch (e) {} }
function role(i) { const p = S.players.filter(Boolean), r = ['lit l\'énigme', 'tient le téléphone et tape la réponse', 'guette les cartels', 'surveille le chrono et le Temple']; return p.map((n, k) => `<b>${esc(n)}</b> ${r[(k + i) % p.length] || ''}`).join(' · ') }
let toastT;
function toast(msg, curse) { const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (curse ? ' c' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 4500) }

/* ---------- malédictions reçues ---------- */
function incoming(c) {
  if (c.type === 'note') { addLog('note', c.text); toast(c.text, true); return }
  if (c.kind === 'boon') { applyBoon(c); return }
  const nom = (c.zeus ? 'Foudre de Zeus : ' : '') + (CURSES[c.type]?.nom || c.type);
  const from = c.zeus ? 'envoyée par Zeus en personne' : c.reflected ? `renvoyée par le Miroir de ${c.fromName}` : `lancée par ${c.fromName}`;
  if (S.screen === 'end') { addLog('recv', `${nom} (${from}) — sans effet, chasse terminée`); return }
  if (c.zeus) { splash({ zeus: true, type: c.type, reason: c.reason, scene: c.scene }); addLog('recv', `${nom} (${from})${c.reason ? ' — motif : ' + c.reason : ''}`); toast(`Zeus vous foudroie ! ${CURSES[c.type].nom}.${c.reason ? ' Motif : ' + c.reason + '.' : ''}`, true); applyCurse(c.type, 'Zeus', c.reason, c.scene); return }
  if (S.prot.egide) {
    S.prot.egide = 0; addLog('blocked', `${nom} ${from} : bloquée par l'Égide`);
    splash({ shield: 'egide', from: c.fromName, type: c.type, msg: c.msg });
    api('curse', { ...ident(), type: 'note', target: c.from, text: `${S.name} a bloqué votre ${nom} avec l'Égide d'Athéna.` }).catch(() => {});
    return;
  }
  if (S.prot.miroir && !c.reflected) {
    S.prot.miroir = 0; addLog('reflect', `${nom} de ${c.fromName} renvoyée par le Miroir`);
    splash({ shield: 'miroir', from: c.fromName, type: c.type, msg: c.msg });
    api('curse', { ...ident(), type: c.type, target: c.from, reflect: true }).catch(() => {});
    return;
  }
  addLog('recv', `${nom} (${from})${c.msg ? ' — « ' + c.msg + ' »' : ''}`);
  splash({ from: c.fromName, type: c.type, msg: c.msg, reflected: c.reflected });
  applyCurse(c.type, c.fromName);
}
const RULES = [{ t: 'QUELQUES RAPPELS' }, { t: 'ON NE COURT PAS', i: 'run' }, { t: 'ON NE CRIE PAS', i: 'shout' }, { t: 'ON NE MANGE PAS', i: 'eat' },
  { t: 'ON NE SE BOUSCULE PAS', i: 'push' }, { t: 'ON NE MET PAS LE SON DU TÉLÉPHONE', i: 'sound' }, { t: 'ON NE TOUCHE PAS AUX ŒUVRES', i: 'touch' }];
function ruleIcon(k) {
  const fig = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-34" r="8"/>`;
  const art = {
    run: `${fig(100, 108)}<path d="M2 -24 L-6 4 L10 22 L4 44 M-6 4 L-22 20 L-30 40 M0 -20 L18 -6 L30 -14 M0 -20 L-18 -10 L-28 -20" stroke="#1d1d1d" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g><path d="M42 84 h20 M36 100 h22 M44 116 h16" stroke="#1d1d1d" stroke-width="5" stroke-linecap="round"/>`,
    shout: `<circle cx="80" cy="92" r="26" fill="#1d1d1d"/><path d="M80 118 v34 M80 128 l-18 18 M80 128 l18 18" stroke="#1d1d1d" stroke-width="8" stroke-linecap="round"/><ellipse cx="92" cy="98" rx="8" ry="10" fill="#fff"/><path d="M118 74 l16 -10 M122 92 h20 M118 110 l16 10" stroke="#1d1d1d" stroke-width="6" stroke-linecap="round"/>`,
    eat: `<path d="M64 76 Q100 60 136 76 L128 92 Q100 82 72 92 Z" fill="#1d1d1d"/><rect x="70" y="96" width="60" height="8" rx="4" fill="#1d1d1d"/><path d="M68 110 Q100 128 132 110 L126 124 Q100 136 74 124 Z" fill="#1d1d1d"/><circle cx="86" cy="70" r="2.5" fill="#fff"/><circle cx="104" cy="66" r="2.5" fill="#fff"/><circle cx="118" cy="72" r="2.5" fill="#fff"/>`,
    push: `${fig(78, 112)}<path d="M0 -24 L-2 12 L-10 44 M-2 12 L8 44 M0 -18 L24 -10" stroke="#1d1d1d" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>${fig(128, 112)}<path d="M-2 -24 L4 12 L-6 44 M4 12 L14 44 M-2 -18 L-20 -6" stroke="#1d1d1d" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g><path d="M100 78 l4 -8 M108 84 l8 -4" stroke="#1d1d1d" stroke-width="4" stroke-linecap="round"/>`,
    sound: `<rect x="72" y="58" width="56" height="94" rx="10" fill="#1d1d1d"/><rect x="78" y="68" width="44" height="66" rx="3" fill="#fff"/><circle cx="100" cy="143" r="4" fill="#fff"/><path d="M88 108 h6 l8 -8 v24 l-8 -8 h-6 z" fill="#1d1d1d"/><path d="M106 104 q6 8 0 16 M111 99 q11 13 0 26" stroke="#1d1d1d" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    touch: `<rect x="96" y="54" width="44" height="58" rx="2" fill="none" stroke="#1d1d1d" stroke-width="6"/><path d="M104 102 l10 -16 l8 10 l6 -8 l8 14 z" fill="#1d1d1d"/><path d="M58 150 L58 104 Q58 96 66 96 Q74 96 74 104 L74 120 L74 92 Q74 84 82 84 Q90 84 90 92 L90 120 L90 98 Q90 90 98 90 Q106 90 106 98 L106 124 L106 110 Q106 104 112 104 Q118 104 118 110 L118 136 Q118 156 98 160 L74 160 Q58 158 58 150 Z" fill="#1d1d1d"/>`,
  };
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="92" fill="#fff"/>${art[k]}<circle cx="100" cy="100" r="84" fill="none" stroke="#d2232a" stroke-width="16"/><path d="M41 41 L159 159" stroke="#d2232a" stroke-width="16"/></svg>`;
}
const TANTALE_S = 30, SPHINX_INTRO = 5000;
const SPHINX_SVG = `<div class="sc-bg" style="background:radial-gradient(circle at 50% 30%,#f7d58a,#c9893a 45%,#5a2f1a 100%)"></div>
<svg class="sc-svg" viewBox="0 0 200 300" aria-hidden="true">
  <circle cx="150" cy="60" r="22" fill="#fff2c4" opacity=".85"/>
  <path d="M0 214 L40 170 L80 214 Z" fill="#b5763a" opacity=".6"/><path d="M150 214 L178 182 L206 214 Z" fill="#b5763a" opacity=".5"/>
  <rect x="0" y="212" width="200" height="88" fill="#d9a35c"/><path d="M0 232 q50 -8 100 0 t100 0" stroke="#c48a45" stroke-width="2" fill="none"/>
  <g class="sx-wingL"><path d="M86 150 Q30 90 18 120 Q40 120 44 134 Q24 140 32 156 Q56 146 86 166 Z" fill="#e8b830" stroke="#a87a10" stroke-width="2"/>
    <path d="M40 126 Q60 140 82 154 M38 146 Q60 152 82 162" stroke="#a87a10" stroke-width="1.5" fill="none"/></g>
  <g class="sx-wingR"><path d="M114 150 Q170 90 182 120 Q160 120 156 134 Q176 140 168 156 Q144 146 114 166 Z" fill="#e8b830" stroke="#a87a10" stroke-width="2"/>
    <path d="M160 126 Q140 140 118 154 M162 146 Q140 152 118 162" stroke="#a87a10" stroke-width="1.5" fill="none"/></g>
  <path d="M56 214 Q52 176 80 164 L124 164 Q150 170 150 214 Z" fill="#c98a3c" stroke="#7a4a1a" stroke-width="2.5"/><path d="M70 196 Q92 186 112 192 M120 182 Q134 190 140 204" stroke="#9a6224" stroke-width="2" fill="none"/>
  <path class="sx-tail" d="M150 206 Q176 200 172 176 Q170 166 178 160" stroke="#b97c34" stroke-width="5" fill="none" stroke-linecap="round"/>
  <path d="M46 216 h34 v-10 q-17 -8 -34 0 z M118 216 h34 v-10 q-17 -8 -34 0 z" fill="#b97a30" stroke="#7a4a1a" stroke-width="2"/><path d="M52 214 v-5 M58 214 v-6 M64 214 v-6 M124 214 v-5 M130 214 v-6 M136 214 v-6" stroke="#7a4a1a" stroke-width="1.5"/>
  <path d="M82 166 L82 136 Q100 124 118 136 L118 166 Z" fill="#f2c9a5"/>
  <path d="M78 104 Q76 136 84 150 L116 150 Q124 136 122 104 Z" fill="#1f3a8a"/><path d="M82 108 h36 M81 118 h38 M81 128 h38 M82 138 h36" stroke="#e8b830" stroke-width="3"/>
  <circle cx="100" cy="104" r="20" fill="#f2c9a5"/>
  <path d="M78 98 Q100 70 122 98 L122 104 L78 104 Z" fill="#1f3a8a"/><path d="M80 92 h40" stroke="#e8b830" stroke-width="3"/><circle cx="100" cy="82" r="4" fill="#e8b830"/>
  <g class="sx-eyes"><ellipse cx="92" cy="106" rx="3.2" ry="2.4" fill="#2a1a10"/><ellipse cx="108" cy="106" rx="3.2" ry="2.4" fill="#2a1a10"/><circle cx="92" cy="106" r="1" fill="#ffe27a"/><circle cx="108" cy="106" r="1" fill="#ffe27a"/></g>
  <path d="M86 101 l9 2 M114 101 l-9 2" stroke="#2a1a10" stroke-width="2" stroke-linecap="round"/>
  <path class="sx-mouth" d="M94 116 Q100 119 106 116" stroke="#8a3a3a" stroke-width="2" fill="none" stroke-linecap="round"/>
  <text class="sx-q" x="100" y="58" text-anchor="middle" font-family="Marcellus, Georgia, serif" font-size="44" fill="#fff" stroke="#5a2f1a" stroke-width="2" paint-order="stroke">?</text>
</svg>`;
const SVG_EGIDE = `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" fill="#e8b830" stroke="#a87a10" stroke-width="6"/><circle cx="100" cy="100" r="74" fill="#f3d27a" stroke="#a87a10" stroke-width="3"/>
  ${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, x = 100 + Math.cos(a) * 83, y = 100 + Math.sin(a) * 83; return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="#a87a10"/>` }).join('')}
  ${Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5; return `<path d="M${(100 + Math.cos(a) * 30).toFixed(1)} ${(100 + Math.sin(a) * 30).toFixed(1)} q${(Math.cos(a + .6) * 18).toFixed(1)} ${(Math.sin(a + .6) * 18).toFixed(1)} ${(Math.cos(a) * 28).toFixed(1)} ${(Math.sin(a) * 28).toFixed(1)}" stroke="#4f9a4a" stroke-width="5" fill="none" stroke-linecap="round"/>` }).join('')}
  <circle cx="100" cy="100" r="28" fill="#f2c9a5" stroke="#a87a10" stroke-width="2"/><circle cx="91" cy="96" r="3.5" fill="#222"/><circle cx="109" cy="96" r="3.5" fill="#222"/><path d="M90 110 q10 -6 20 0" stroke="#7a3a3a" stroke-width="2.5" fill="none"/></svg>`;
const SVG_MIROIR = `<svg viewBox="0 0 200 200"><ellipse cx="100" cy="96" rx="62" ry="78" fill="#c9d6e0" stroke="#a87a10" stroke-width="8"/><ellipse cx="100" cy="96" rx="52" ry="68" fill="url(#mg)"/>
  <defs><linearGradient id="mg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#bcd3e6"/><stop offset="1" stop-color="#7fa0bd"/></linearGradient></defs>
  <path d="M70 50 L84 40 M66 70 L96 46" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".9"/><rect x="92" y="172" width="16" height="26" rx="4" fill="#a87a10"/></svg>`;
function splash(o) { S.queue = S.queue || []; S.queue.push({ kind: 'splash', ...o, dur: o.zeus ? 4500 : 4000 }); buzz(o.zeus ? [500, 80, 200, 80, 500] : [200, 80, 200]); save() }
function applyBoon(c) {
  const who = c.zeus ? 'Zeus' : c.fromName, st = cur(), inQ = S.screen === 'q' && st && st.t0;
  let msg;
  if (c.type === 'don5' || c.type === 'don10') { const n = c.type === 'don5' ? 5 : 10; S.sesterces += n; msg = `${who} vous offre ${n} sesterces !` }
  else if (c.type === 'egide' || c.type === 'miroir') {
    const p = PROTECTIONS[c.type];
    if (S.prot[c.type]) { S.sesterces += p.prix; msg = `${who} vous offre ${p.nom}. Vous l'aviez déjà : elle est convertie en ${p.prix} sesterces.` }
    else { S.prot[c.type] = 1; msg = `${who} vous offre ${p.nom} !` }
  } else if (c.type === 'apollon') {
    if (inQ) { st.fx.apollon = true; msg = `${who} vous accorde la Faveur d'Apollon : la salle de votre énigme est révélée !` }
    else { S.pending.apollon = true; msg = `${who} vous accorde la Faveur d'Apollon pour votre prochaine énigme.` }
  } else return;
  if (c.reason) msg += ` Motif : ${c.reason}.`;
  addLog('boon', msg); toast(msg); buzz([60, 40, 60]); save();
  if (S.screen === 'q') updateQ(true); else if (S.screen !== 'end') render();
}
function pickScene() {
  const pool = SCENES.filter(x => x.id !== 'meduse'), seen = S.seenScenes || [];
  const fresh = pool.filter(x => !seen.includes(x.id)), list = fresh.length ? fresh : pool;
  return list[Math.floor(Math.random() * list.length)].id;
}
function applyCurse(type, fromName, reason, sceneId) {
  const st = cur(), inQ = S.screen === 'q' && st && st.t0;
  const nom = CURSES[type].nom;
  if (type === 'pandore') {
    const r = Math.random();
    let result;
    if (r < 0.15) { S.sesterces += 8; result = { gift: 'Un trésor ! +8 sesterces.' } }
    else if (r < 0.3) { if (!S.prot.egide) { S.prot.egide = 1; result = { gift: 'Un cadeau des dieux : vous recevez une Égide d\'Athéna !' } } else { S.sesterces += 8; result = { gift: 'Un trésor ! +8 sesterces.' } } }
    else result = { curse: shuffle(['meduse', 'colere', 'sphinx', 'dedale', 'brouillard', 'tantale'])[0] };
    S.queue.push({ kind: 'pandore', from: fromName, result, reason });
    if (result.gift) addLog('gift', 'Boîte de Pandore : ' + result.gift);
    save(); showOverlay(); return;
  }
  if (type === 'meduse' || type === 'colere') {
    const id = type === 'meduse' ? 'meduse' : (sceneId && scene(sceneId) ? sceneId : pickScene());
    S.seenScenes = (S.seenScenes || []).concat(id).slice(-20);
    S.queue.push({ kind: 'scene', scene: id, from: fromName, reason, phase: 'play' }); save(); showOverlay(); return;
  }
  if (type === 'sphinx') {
    const item = { kind: type, from: fromName, reason };
    if (type === 'sphinx') { const sq = SPHINX[Math.floor(Math.random() * SPHINX.length)]; item.q = SPHINX.indexOf(sq); item.opts = shuffle([sq.ok, ...sq.bad]); item.wrong = []; item.lockUntil = 0 }
    S.queue.push(item); save(); showOverlay(); return;
  }
  if (S.screen === 'final' && ['dedale', 'brouillard'].includes(type)) { addLog('recv', `${nom} (${fromName}) — sans effet pendant l'épreuve finale`); save(); return }
  const mark = () => { st.fx.by = { ...(st.fx.by || {}), [type]: fromName } }, later = () => { S.pending[type] = fromName || 'un groupe' };
  if (type === 'dedale') { if (inQ) { st.fx.dedaleUntil = Date.now() + 60000; mark() } else later() }
  if (type === 'brouillard') { if (inQ && elapsed() < H1) { st.fx.noSalle = true; mark() } else later() }
  if (type === 'tantale') { S.queue.push({ kind: 'tantale', from: fromName, reason, dur: TANTALE_S * 1000 }); save(); showOverlay(); buzz([100, 50, 100]); return }
  toast(`${nom} ! Lancée par ${fromName}. ${CURSES[type].court}${inQ ? '' : ' à la prochaine énigme'}.${reason ? ' Motif : ' + reason + '.' : ''}`, true);
  buzz([100, 50, 100, 50, 100]); save(); if (S.screen === 'q') updateQ(true); else render();
}

/* ---------- superpositions (Méduse, Sphinx, Pandore) ---------- */
function showOverlay() {
  const ov = $('#ov'), it = (S.queue || [])[0];
  if (!it) { ov.hidden = true; ov.innerHTML = ''; return }
  ov.hidden = false;
  if (it.kind === 'rules') {
    const P = RULES[it.step], last = it.step === RULES.length - 1;
    ov.innerHTML = `<div class="overlay rules-ov" id="rulesov" role="button" tabindex="0" aria-label="Panneau suivant">
      <div class="rule-card${it.step === 0 ? ' intro' : ''}" style="--i:${it.step}">
        ${it.step === 0 ? `<div class="rule-big">${P.t}</div><div class="rule-sub">avant d'entrer dans les salles</div>` : `<div class="rule-top">DANS UN MUSÉE,</div>
        <div class="rule-ico">${ruleIcon(P.i)}</div><div class="rule-big">${P.t}</div>`}
      </div>
      <div class="rule-foot"><div class="rule-dots">${RULES.map((_, k) => `<i class="${k === it.step ? 'on' : ''}"></i>`).join('')}</div>${last ? 'Touchez pour commencer la chasse' : 'Touchez pour continuer'}</div></div>`;
    const go = () => { if (S.queue[0] !== it) return; if (!last) { it.step++; save(); showOverlay(); return } S.queue.shift(); S.rulesSeen = true; save(); showOverlay(); begin() };
    $('#rulesov').onclick = go; $('#rulesov').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') go() };
    return;
  }
  if (it.kind === 'tantale') {
    if (!it.started) { it.started = Date.now(); save() }
    ov.innerHTML = `<div class="overlay tantale-ov"><div class="ov">
      <h2>Supplice de Tantale</h2><p>${it.from === 'Zeus' ? 'Zeus vous condamne' : `${esc(it.from)} vous condamne`} au supplice de Tantale : attrapez le bouton « Continuer »… s'il se laisse faire.${it.reason ? ` <span style="color:#ffd27a">Motif : ${esc(it.reason)}</span>` : ''}</p>
      <svg class="tant-svg" viewBox="0 0 200 120" aria-hidden="true">
        <rect x="0" y="78" width="200" height="42" fill="#2f6f9a"/><path d="M0 80 q10 -5 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" stroke="#9fd0f0" stroke-width="2" fill="none" class="tant-wave"/>
        <path d="M150 0 Q140 30 118 44" stroke="#5a3a22" stroke-width="4" fill="none"/>
        <g class="tant-branch"><path d="M118 44 q-8 6 -16 4" stroke="#5a3a22" stroke-width="3" fill="none"/><circle cx="100" cy="52" r="7" fill="#c8261f"/><circle cx="110" cy="56" r="6" fill="#e8761f"/><path d="M104 40 q8 -6 14 0 q-8 4 -14 0" fill="#4f9a4a"/></g>
        <g><rect x="68" y="66" width="22" height="24" rx="8" fill="#e0b08a"/><circle cx="79" cy="56" r="11" fill="#e0b08a"/><path d="M69 52 q10 -12 20 0" fill="#6b4a2a"/><circle cx="83" cy="55" r="1.4" fill="#222"/><path d="M80 62 q3 2 6 -1" stroke="#7a3a3a" stroke-width="1.4" fill="none"/>
          <path class="tant-arm" d="M88 72 Q96 62 98 56" stroke="#e0b08a" stroke-width="6" fill="none" stroke-linecap="round"/></g>
      </svg>
      <p class="small" style="color:#d9c8e6;margin:0">Tantale, puni par les dieux, avait faim et soif pour l'éternité : les fruits s'éloignaient dès qu'il tendait la main, l'eau baissait dès qu'il se penchait pour boire.</p>
      <div class="tant-zone" id="tzone"><button class="btn gold" id="tbtnc">Continuer</button></div>
      <p class="small" style="margin:0;color:#d9c8e6">Votre chrono continue. <b id="tcd" style="color:#ffd27a"></b></p>
    </div></div>`;
    const z = $('#tzone'), b = $('#tbtnc'), cursed = () => Date.now() - it.started < it.dur;
    const flee = () => { if (!cursed()) return; const W = z.clientWidth - b.offsetWidth, H = z.clientHeight - b.offsetHeight; b.style.left = Math.round(Math.random() * W) + 'px'; b.style.top = Math.round(Math.random() * H) + 'px'; b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop') };
    b.style.left = Math.round((z.clientWidth - b.offsetWidth) / 2) + 'px'; b.style.top = Math.round((z.clientHeight - b.offsetHeight) / 2) + 'px';
    ['pointerenter', 'pointerdown', 'touchstart'].forEach(ev => b.addEventListener(ev, e => { if (cursed()) { e.preventDefault(); flee() } }, { passive: false }));
    z.addEventListener('pointermove', e => { if (!cursed()) return; const r = b.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); if (Math.hypot(dx, dy) < 80) flee() });
    b.onclick = e => { if (cursed()) { e.preventDefault(); flee(); return } if (S.queue[0] !== it) return; S.queue.shift(); addLog('recv', 'Supplice de Tantale terminé : bouton attrapé !'); save(); showOverlay(); if (S.screen === 'q') updateQ(true) };
    return;
  }
  if (it.kind === 'splash') {
    if (!it.shown) { it.shown = Date.now(); save() }
    const C = CURSES[it.type] || {}, sc = it.scene && scene(it.scene);
    const what = sc ? sc.nom : C.nom || 'une malédiction';
    if (it.shield) {
      const eg = it.shield === 'egide';
      ov.innerHTML = `<div class="overlay splash shield ${eg ? 'egide' : 'miroir'}" id="splash">
        <div class="sh-art" aria-hidden="true">${eg ? SVG_EGIDE : SVG_MIROIR}</div>
        <div class="sp-in"><div class="sp-k">${eg ? 'Votre Égide vous protège !' : 'Votre Miroir s\'active !'}</div>
        <div class="sp-t">${esc(what)}</div>
        <div class="sp-m">${eg ? `lancée par ${esc(it.from)}… se brise sur le bouclier d'Athéna. Aucun effet !` : `lancée par ${esc(it.from)}… le Miroir de Persée la renvoie à ${esc(it.from)} !`}</div>
        ${it.msg ? `<div class="bubble">« ${esc(it.msg)} »<span>— ${esc(it.from)}, raté !</span></div>` : ''}
        <div class="sp-note">Votre protection est maintenant épuisée.</div></div></div>`;
      return;
    }
    ov.innerHTML = it.zeus ? `<div class="overlay splash zeus" id="splash"><div class="bolt" aria-hidden="true"><svg viewBox="0 0 100 200"><path d="M62 0 L22 104 L48 104 L30 200 L82 80 L54 80 L74 0 Z"/></svg></div>
        <div class="sp-in"><div class="sp-k">Zeus vous foudroie !</div><div class="sp-t">${esc(what)}</div>${it.reason ? `<div class="sp-m">Motif : ${esc(it.reason)}</div>` : ''}</div></div>`
      : `<div class="overlay splash" id="splash"><div class="sp-in"><div class="sp-k">${it.reflected ? `Le Miroir de ${esc(it.from)} vous renvoie votre sort !` : `${esc(it.from)} vous envoie…`}</div>
        <div class="sp-t">${esc(what)}</div>${it.msg ? `<div class="bubble">« ${esc(it.msg)} »<span>— ${esc(it.from)}</span></div>` : ''}</div></div>`;
    return;
  }
  if (it.kind === 'scene') {
    const sc = scene(it.scene) || SCENES[0];
    if (!it.started) { it.started = Date.now(); save(); buzz([400, 100, 400]) }
    const el = (Date.now() - it.started) / 1000, hasV0 = VID[sc.video], k = hasV0 ? 1 : window.TGScenes.k(sc), total = hasV0 ? sc.dur : window.TGScenes.total(sc);
    if (it.phase === 'play' && el >= total) { it.phase = 'fact'; save() }
    if (it.phase === 'play') {
      const hasV = VID[sc.video];
      ov.innerHTML = `<div class="overlay"><div class="ov">
        <h2>${esc(sc.nom)}</h2><p>${it.from === 'Zeus' ? 'Zeus en personne vous retient !' : `Envoyé par ${esc(it.from)}.`}${it.reason ? ` <span style="color:#ffd27a">Motif : ${esc(it.reason)}</span>` : ''}</p>
        ${sc.obole && !it.paid && el < sc.payAt ? `<button class="btn gold" id="scpay" ${S.sesterces < sc.obole ? 'disabled' : ''}>Payer l'obole : ${sc.obole} sesterces pour traverser tout de suite</button><p class="small" id="scpoor" style="color:#ffb4ab;margin:0" hidden></p>` : ''}
        ${hasV ? `<video class="sc-video" id="scv" src="${sc.video}" autoplay muted playsinline></video>` : window.TGScenes.html(sc.id, el * k)}
        <div class="sc-cap" id="sccap" aria-live="polite"></div>
        <div class="sc-meta"><span>${sc.obole ? 'Payez ou attendez : votre chrono continue.' : 'Impossible de passer : votre chrono continue.'}</span><span class="cd" id="ovcd"></span></div>
        ${hasV ? '<button class="btn ghost sm" id="scsound" style="color:#f0c9e6;border-color:#f0c9e6">Activer le son (écouteurs)</button>' : ''}
      </div></div>`;
      if (it.paid) { const r = $('#ov .sc'); if (r) r.classList.add('paid') }
      window.TGScenes.slow($('#ov .sc'), k);
      const pay = $('#scpay'); if (pay) pay.onclick = () => { const now = (Date.now() - it.started) / 1000; if (it.paid || S.sesterces < sc.obole || now >= sc.payAt) return;
        S.sesterces -= sc.obole; it.paid = true; it.started = Date.now() - sc.payAt * 1000 / k; addLog('spend', `Obole payée à Charon : −${sc.obole} sesterces`); save(); sync(); showOverlay() };
      const v = $('#scv'); if (v) { try { v.currentTime = Math.min(el, sc.dur - .5) } catch (e) {} }
      const sb = $('#scsound'); if (sb) sb.onclick = () => { v.muted = false; v.play().catch(() => {}); sb.hidden = true };
      tickScene(it, sc);
    } else {
      const f = sc.flash, opts = it.opts || (it.opts = shuffle([f.ok, ...f.bad]));
      ov.innerHTML = `<div class="overlay"><div class="ov">
        <h2>${esc(sc.nom)}</h2>
        <div class="fact"><h3>Le savais-tu ?</h3><p>${esc(sc.fact)}</p>${sc.voir ? `<p class="voir">À voir au musée : ${esc(sc.voir)}.</p>` : ''}</div>
        <div class="fact"><h3>Question flash</h3><p>${esc(f.q)}</p><p class="small" style="color:#d9c8e6">Bonne réponse du premier coup : +2 gloire et +2 sesterces.</p>
          <div class="opts">${opts.map((o, k) => `<button class="opt${o === f.ok ? ' good' : ''}" data-k="${k}" ${it.answer != null ? 'disabled' : ''} ${it.answer != null && o === f.ok ? 'style="border-color:#6cc58f;background:#173326"' : ''}>${esc(o)}</button>`).join('')}</div>
          ${it.answer != null ? `<p style="color:${it.answer ? '#6cc58f' : '#ffb4ab'}">${it.answer ? 'Bravo ! +2 gloire et +2 sesterces.' : `Raté : c'était « ${esc(f.ok)} ».`}</p>` : ''}</div>
        <button class="btn gold" id="scdone" ${it.answer == null ? 'disabled' : ''}>Reprendre la chasse</button>
      </div></div>`;
      ov.querySelector('.opts').onclick = e => { const b = e.target.closest('.opt'); if (!b || it.answer != null) return; const ok = opts[+b.dataset.k] === f.ok; it.answer = ok; if (ok) { S.sesterces += 2; S.gloire = (S.gloire || 0) + 2; addLog('boon', `Question flash réussie (${sc.nom}) : +2 gloire et +2 sesterces`) } save(); showOverlay() };
      $('#scdone').onclick = () => { S.queue.shift(); save(); render(); showOverlay() };
    }
  } else if (it.kind === 'sphinx') {
    const sq = SPHINX[it.q], v = CURSES.sphinx.video;
    if (!it.started) { it.started = Date.now(); save() }
    if (Date.now() - it.started < SPHINX_INTRO) {
      ov.innerHTML = `<div class="overlay sphinx-ov"><div class="ov">
        <div class="sc sphinx-sc"><div class="sc-cam">${SPHINX_SVG}</div><div class="sc-vig"></div></div>
        <div class="sc-cap cap-in">« Halte, voyageurs ! Nul ne passe sans répondre à mon énigme. »</div>
        <p style="margin:6px 0 0">${it.from === 'Zeus' ? 'Zeus' : esc(it.from)} vous envoie le Sphinx.</p></div></div>`;
      it.intro = true; return;
    }
    it.intro = false;
    ov.innerHTML = `<div class="overlay"><div class="ov"><h2>Énigme du Sphinx</h2><p>${esc(it.from)} a envoyé le Sphinx. Répondez juste pour passer !</p>${it.reason ? `<p style="color:#ffd27a">Motif : ${esc(it.reason)}</p>` : ''}
      ${VID[v] ? `<video src="${v}" autoplay muted playsinline loop style="max-height:30vh"></video>` : ''}
      <p style="font-size:20px">${esc(sq.q)}</p>
      <div class="opts">${it.opts.map((o, k) => `<button class="opt" data-k="${k}" ${it.wrong.includes(o) ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>
      <p class="lock" id="ovlock" hidden></p></div></div>`;
    ov.querySelector('.opts').onclick = e => { const b = e.target.closest('.opt'); if (!b || b.disabled || Date.now() < it.lockUntil) return; const o = it.opts[+b.dataset.k];
      if (o === sq.ok) { addLog('recv', 'Sphinx vaincu'); S.queue.shift(); save(); toast('Bonne réponse : le Sphinx vous laisse passer.'); showOverlay(); return }
      it.wrong.push(o); it.lockUntil = Date.now() + 10000; buzz([200]); save(); showOverlay() };
  } else if (it.kind === 'pandore') {
    if (!it.opened) { it.opened = Date.now(); save() }
    const v = CURSES.pandore.video, reveal = Date.now() - it.opened > 3500;
    const r = it.result, txt = r.gift ? r.gift : `Il en sort… ${CURSES[r.curse].nom} !`;
    ov.innerHTML = `<div class="overlay"><div class="ov"><h2>Boîte de Pandore</h2><p>${esc(it.from)} vous a envoyé une boîte mystérieuse…</p>${it.reason ? `<p style="color:#ffd27a">Motif : ${esc(it.reason)}</p>` : ''}
      ${VID[v] ? `<video src="${v}" autoplay muted playsinline style="max-height:40vh"></video>` : ''}
      ${reveal ? `<p style="font-size:22px">${esc(txt)}</p><button class="btn gold" id="ovok">Continuer</button>` : `<div class="cd">…</div>`}</div></div>`;
    if (reveal) $('#ovok').onclick = () => { if (S.queue[0] !== it) return; S.queue.shift(); save(); showOverlay(); if (r.curse) applyCurse(r.curse, it.from + ' (Pandore)', it.reason, null, true); else render() };
  }
}
function tickOverlay() {
  const it = S.queue && S.queue[0]; if (!it) return;
  if (it.kind === 'tantale') { const rem = Math.ceil((it.dur - (Date.now() - it.started)) / 1000), cd = $('#tcd'); if (cd) cd.textContent = rem > 0 ? `Le bouton s'enfuit encore ${rem} s` : 'Vous pouvez l\'attraper !'; if (rem <= 0) { const b = $('#tbtnc'); if (b && !b.classList.contains('caught')) { b.classList.add('caught'); b.textContent = 'Continuer, enfin !' } } }
  if (it.kind === 'splash') { if (!it.shown) showOverlay(); else if (Date.now() - it.shown > it.dur) { S.queue.shift(); save(); showOverlay(); if (S.screen === 'q') updateQ(true) } return }
  if ($('#ov').hidden) showOverlay();
  if (it.kind === 'scene' && it.phase === 'play') { const sc = scene(it.scene) || SCENES[0]; if ((Date.now() - it.started) / 1000 >= (VID[sc.video] ? sc.dur : window.TGScenes.total(sc))) { it.phase = 'fact'; save(); showOverlay() } else tickScene(it, sc) }
  if (it.kind === 'sphinx' && it.intro && Date.now() - it.started >= SPHINX_INTRO) { showOverlay(); return }
  if (it.kind === 'sphinx') { const l = $('#ovlock'), rem = Math.ceil((it.lockUntil - Date.now()) / 1000); if (l) { l.hidden = rem <= 0; l.textContent = `Faux ! Le Sphinx vous bloque encore ${rem} s.` } }
  if (it.kind === 'pandore' && !$('#ovok') && Date.now() - it.opened > 3500) showOverlay();
}

function tickScene(it, sc) {
  const real = (Date.now() - it.started) / 1000, hv = VID[sc.video], k = hv ? 1 : window.TGScenes.k(sc), total = hv ? sc.dur : window.TGScenes.total(sc), el = real * k, cap = $('#sccap'), cd = $('#ovcd');
  if (cd) cd.textContent = Math.max(0, Math.ceil(total - real)) + ' s';
  if (cap) { let t = ''; for (const [s, txt] of sc.captions) if (el >= s) t = txt; if (it.paid && sc.paidCaption) t = sc.paidCaption; if (cap.textContent !== t) { cap.textContent = t; cap.classList.remove('cap-in'); void cap.offsetWidth; cap.classList.add('cap-in') } }
  window.TGScenes.slow(document.querySelector('#ov .sc'), k);
  const pay = $('#scpay'); if (pay) { if (el >= sc.payAt) { pay.remove(); const n = $('#scpoor'); if (n) n.remove() } else { const poor = S.sesterces < sc.obole; pay.disabled = poor; const n = $('#scpoor'); if (n) { n.hidden = !poor; n.textContent = `Il vous faut ${sc.obole} sesterces : vous n'en avez que ${S.sesterces}. Sinon, vous attendrez.` } } }
  window.TGScenes.tick(sc.id, el, document.querySelector('#ov .sc'));
}

/* ---------- épreuve finale commune ---------- */
function finalHtml() {
  const F = FINALE, f = S.fin, head = `<div class="top"><span class="pill v">Épreuve finale</span><span class="pill">${S.gloire || 0} gloire</span><span class="pill">${S.sesterces} S</span></div><div id="boardwrap">${boardHtml()}</div>`;
  if (f.step === 0) return `${head}
<section class="card">
 <div class="eyebrow">9e trésor · commun à tous les groupes</div>
 <h2>${esc(F.titre)}</h2><p class="muted">${esc(F.artiste)} · Les Beaux-Arts, à l'étage</p>
 <p>${esc(F.intro)}</p>
 <p class="hint">${esc(F.regarder)}</p>
 <p class="small muted">Pendant l'épreuve finale, aucune malédiction ne peut vous atteindre.</p>
</section>
<button class="btn gold" id="fgo">Nous sommes devant le tableau</button>`;
  if (f.step >= 1 && f.step <= F.mcq.length) {
    const i = f.step - 1, m = F.mcq[i], opts = (f.opts = f.opts || [])[i] || (f.opts[i] = shuffle([m.ok, ...m.also, ...m.bad])), a = f.answers[i];
    const base = m.final ? F.ptsFinal : F.ptsQcm, kind = a == null ? null : a === m.ok ? 'best' : m.also.includes(a) ? 'also' : 'bad';
    const style = o => a == null ? '' : o === m.ok ? 'style="border-color:var(--verd);background:rgba(108,197,143,.15);opacity:1"' : o === a && kind === 'also' ? 'style="border-color:var(--gold);background:rgba(224,180,86,.15);opacity:1"' : o === a ? 'style="border-color:var(--curse);opacity:1"' : '';
    return `${head}
<section class="card fin">
 <div class="eyebrow">${m.final ? 'Question finale' : `Comprendre · question ${f.step} sur ${F.mcq.length - 1}`}</div>
 <p style="font-size:19px;font-weight:600">${esc(m.q)}</p>
 <p class="small" style="color:var(--gold)">★ Plusieurs réponses peuvent être justes : la plus précise rapporte un bonus.</p>
 <div class="opts">${opts.map((o, k) => `<button class="opt" data-f="${k}" ${a != null ? 'disabled' : ''} ${style(o)}>${esc(o)}</button>`).join('')}</div>
 ${kind === 'best' ? `<p style="font-weight:700;color:var(--verd)">★ La réponse la plus précise : +${base + PRECIS} gloire (dont ${PRECIS} de bonus) et +${PRECIS} sesterces.</p>` : ''}
 ${kind === 'also' ? `<p style="font-weight:700;color:var(--gold)">Juste, mais il y avait plus précis : « ${esc(m.ok)} ». +${base} gloire.</p>` : ''}
 ${kind === 'bad' ? `<p style="font-weight:700;color:var(--curse)">Pas tout à fait. La meilleure réponse : « ${esc(m.ok)} ».</p>` : ''}
 ${a != null ? `<p>${esc(m.expl)}</p>` : ''}
</section>
${a != null ? `<button class="btn${f.step === F.mcq.length ? ' gold' : ''}" id="fnext">${f.step < F.mcq.length - 1 ? 'Question suivante' : f.step === F.mcq.length - 1 ? 'Question finale' : 'Terminer l\'épreuve'}</button>` : ''}`;
  }
  const nOk = f.answers.filter((a, i) => a === F.mcq[i].ok || F.mcq[i].also.includes(a)).length, nStar = f.answers.filter((a, i) => a === F.mcq[i].ok).length;
  return `${head}
<section class="card">
 <div class="eyebrow">Épreuve finale accomplie</div>
 <h2>Le chant continue</h2>
 <p>Vous avez répondu juste à ${nOk} question${nOk > 1 ? 's' : ''} sur ${F.mcq.length}, dont ${nStar} avec la réponse la plus précise ★. Vous gagnez le 9e trésor !</p>
 <p class="small muted">Gloire gagnée pendant la finale : +${f.score}.</p>
</section>
<button class="btn" id="fend">Voir le classement</button>`;
}
function bindFinal() {
  const F = FINALE, f = S.fin, go = (fn) => () => { fn(); save(); render(); sync() };
  const ph = $('#fphoto'); if (ph) ph.onclick = takePhoto;
  const np = $('#fnoph'); if (np) np.onclick = () => { if (!np.dataset.c) { np.dataset.c = '1'; np.textContent = 'Confirmer : continuer sans photo (signalé à l\'enseignant·e)'; return } f.nophoto = true; save(); render() };
  const g = $('#fgo'); if (g) g.onclick = go(() => { f.step = 1 });
  document.querySelectorAll('[data-f]').forEach(b => b.onclick = go(() => {
    const i = f.step - 1, m = F.mcq[i]; if (f.answers[i] != null) return; const o = f.opts[i][+b.dataset.f]; f.answers[i] = o;
    const base = m.final ? F.ptsFinal : F.ptsQcm;
    if (o === m.ok) { f.score += base + PRECIS; S.gloire = (S.gloire || 0) + base + PRECIS; S.sesterces += PRECIS }
    else if (m.also.includes(o)) { f.score += base; S.gloire = (S.gloire || 0) + base }
  }));
  const n = $('#fnext'); if (n) n.onclick = go(() => { if (f.step === F.mcq.length && !f.sent) { f.sent = true; S.found++; addLog('boon', `Épreuve finale accomplie : +${f.score} gloire et 9e trésor`) } f.step++ });
  const e = $('#fend'); if (e) e.onclick = go(() => { S.screen = 'end' });
}

/* ---------- Temple ---------- */
let T = { sel: null, target: null, msg: '' };
function openTemple(target) { T = { sel: null, target: typeof target === 'string' ? target : null, msg: '', arianeConfirm: false }; closeRank(); $('#temple').hidden = false; drawTemple() }
/* ---------- classement ---------- */
function progress(g) { const tot = (g.total || N) + 1; return g.done || g.status === 'end' ? 100 : Math.round(100 * Math.min(tot, (g.idx || 0) + (g.status === 'res' ? 1 : 0)) / tot) }
function openRank() { $('#rank').hidden = false; drawRank() }
function closeRank() { const r = $('#rank'); if (r) { r.hidden = true; r.innerHTML = '' } }
function drawRank() {
  const el = $('#rank'); if (!el || el.hidden) return;
  const gs = (B.groups || []).slice().sort((a, b) => (b.gloire || 0) - (a.gloire || 0) || progress(b) - progress(a));
  const where = g => g.done || g.status === 'end' ? 'Chasse terminée' : g.status === 'final' ? 'Épreuve finale' : `Énigme ${Math.min((g.idx || 0) + 1, g.total || N)} sur ${g.total || N}`;
  el.innerHTML = `<div class="overlay" style="background:rgba(10,14,13,.88);color:inherit"><div class="ov" style="text-align:left"><section class="card">
    <div class="top"><h2>Classement</h2><button class="btn ghost sm" id="rclose">Fermer</button></div>
    <p class="small muted">Classé à la gloire. La barre montre l'avancement dans la chasse, finale comprise.</p>
    <ol class="rank">${gs.map((g, i) => { const me = g.gid === S.gid, why = me ? '' : curseBlock(g), pct = progress(g);
      return `<li class="${me ? 'me' : ''}"><span class="pos">${i + 1}</span><div class="who"><b>${esc(g.name)}${me ? ' (vous)' : ''}</b>
        <span class="small muted">${where(g)} · ${g.gloire || 0} gloire · ${g.sesterces} S${me && g.protections && g.protections.egide ? ' · Égide' : ''}${me && g.protections && g.protections.miroir ? ' · Miroir' : ''}</span>
        <span class="bar"><i style="width:${pct}%"></i></span><span class="small">${pct} %${why ? ` · ${why}` : ''}</span></div>
        ${me ? '' : `<button class="btn curse sm" data-rt="${g.gid}" ${why || (B.meta && B.meta.cursesOn === false) ? 'disabled' : ''}>Maudire</button>`}</li>` }).join('')}</ol></section></div></div>`;
  $('#rclose').onclick = closeRank;
  el.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => openTemple(b.dataset.rt));
}
function closeTemple() { $('#temple').hidden = true; $('#temple').innerHTML = '' }
function arianeWhy() {
  const o = OBJETS.ariane, used = S.ariane || 0, st = cur();
  if (S.screen !== 'q' || !st || !st.t0) return 'Utilisable seulement pendant une énigme.';
  if (used >= o.max) return `Déjà utilisé ${o.max} fois : le fil est épuisé.`;
  if (st.pts !== null) return 'Énigme déjà résolue.';
  if (!pickAriane()) return 'Plus aucune autre énigme disponible.';
  if (!arianeFree() && S.sesterces < o.prix) return `Il vous faut ${o.prix} sesterces.`;
  return '';
}
function arianeFree() { return (S.ariane || 0) === 0 }
function arianeHtml() {
  const o = OBJETS.ariane, why = arianeWhy(), left = o.max - (S.ariane || 0);
  return `<div class="eyebrow">Objets</div>
    <div class="shop"><button class="item" id="ariane" ${why ? 'disabled' : ''} ${T.arianeConfirm && !why ? 'aria-pressed="true"' : ''}>
     <span class="n">${esc(o.nom)} <span class="small muted">(${left} restant${left > 1 ? 's' : ''})</span></span><span class="p">${arianeFree() ? 'offert' : o.prix + ' S'}</span>
     <span class="d">${T.arianeConfirm && !why ? '<b>Touchez encore pour confirmer :</b> votre énigme actuelle sera abandonnée.' : esc(why || o.desc)}</span></button></div>`;
}
const isUp = q => q.zone === 'etage';
// Les élèves ne connaissent pas les numéros de salle : on décrit ce qu'il y a dans chaque espace.
const LIEUX = {
  cour: 'La cour : les grosses pierres romaines gravées en latin (autels, borne, inscriptions)',
  '113': 'La salle de la Grèce : vases peints, amphores et sculptures en marbre',
  '114': 'La salle des petits trésors : vitrines de bagues, scarabées et coupes',
  '115': "La salle de Rome : grandes statues, tombeaux sculptés, bronzes et objets en verre",
  '0203': "La petite salle de Genève antique : un dieu gaulois et un plat d'argent",
  etage: 'Les Beaux-Arts, à l\'étage : tableaux et sculptures inspirés des mythes',
};
const lieu = q => LIEUX[q.zone] || q.salle;
function pickAriane() {
  const used = new Set((S.qs || []).map(x => x.id).concat(S.arianeOld || [], [FINALE.qid])), here = quiz(cur().id);
  const pool = QUIZ.filter(q => !used.has(q.id) && !q.off); if (!pool.length) return null;
  const same = pool.filter(q => q.zone === here.zone), floor = pool.filter(q => isUp(q) === isUp(here));
  return shuffle(same.length ? same : floor.length ? floor : pool)[0];
}
function useAriane() {
  const o = OBJETS.ariane; if (arianeWhy()) { T.arianeConfirm = false; drawTemple(); return }
  const old = cur(), oq = quiz(old.id), q = pickAriane();
  const free = arianeFree(); if (!free) S.sesterces -= o.prix; S.ariane = (S.ariane || 0) + 1; S.arianeOld = (S.arianeOld || []).concat(old.id);
  S.qs[S.i] = { id: q.id, opts: shuffle([q.bonne, ...q.fausses]), wrong: [], qwrong: [], pts: null, t0: Date.now(), lockUntil: 0, elapsed: null, nophoto: false, via: null, fx: old.fx || {}, ariane: true };
  delete PH[S.i]; ls(KEY + '-ph-' + S.i, null);
  addLog('spend', `Fil d'Ariane : « ${oq.titre} » abandonnée pour une nouvelle énigme (${free ? 'fil offert' : `−${o.prix} sesterces`})`);
  T.arianeConfirm = false; save(); closeTemple(); toast('Le fil d\'Ariane vous guide : voici une nouvelle énigme. Le chrono repart à zéro.'); render(); sync();
}
function busyCount() {
  const q = (S.queue || []).filter(x => ['scene', 'sphinx', 'pandore', 'tantale'].includes(x.kind)).length, st = cur();
  const live = st && st.fx && st.fx.dedaleUntil > Date.now() ? 1 : 0, later = Object.keys(S.pending || {}).filter(k => ['dedale', 'brouillard'].includes(k)).length;
  return q + live + later;
}
function curseBlock(g) {
  const now = Date.now() + (B.skew || 0), sec = t => { const n = Math.ceil((t - now) / 1000); return n >= 60 ? `${Math.floor(n / 60)} min ${String(n % 60).padStart(2, '0')}` : `${n} s` };
  if (g.done) return 'fini'; if (g.status === 'final') return 'épreuve finale';
  if (S.lt === g.gid) return 'maudit en dernier';
  if ((g.busy || 0) >= 2) return 'subit déjà 2 malédictions';
  if (g.graceUntil && g.graceUntil > now) return 'libre dans ' + sec(g.graceUntil);
  return '';
}
function drawTemple(soft) {
  const el = $('#temple'); if (el.hidden) return;
  if (soft && el.querySelector(':focus')) return;
  const meta = B.meta || { cursesOn: true, disabled: [] };
  const others = (B.groups || []).filter(g => g.gid !== S.gid);
  const allowed = k => meta.cursesOn && !meta.disabled.includes(k);
  el.innerHTML = `<div class="overlay" style="background:rgba(10,14,13,.88);color:inherit"><div class="ov" style="text-align:left">
   <section class="card">
    <div class="top"><h2>Le Temple</h2><span class="pill">${S.sesterces} sesterces</span></div>
    ${meta.cursesOn ? '' : '<p class="err">Les malédictions sont suspendues par votre enseignant·e.</p>'}
    ${meta.disabled.includes('ariane') ? '' : arianeHtml()}
    <div class="eyebrow">Malédictions</div>
    <div class="shop">${Object.entries(CURSES).filter(([k]) => !meta.disabled.includes(k)).map(([k, c]) => `
      <button class="item" data-c="${k}" aria-pressed="${T.sel === k}" ${!allowed(k) || c.prix > S.sesterces ? 'disabled' : ''}>
       <span class="n">${esc(c.nom)}</span><span class="p">${c.prix} S</span><span class="d">${esc(c.desc)}</span></button>`).join('')}</div>
    ${T.sel && !T.sel.startsWith('b:') ? `<div class="eyebrow">Cible</div>
     <div class="targets">${others.length ? others.map(g => { const why = curseBlock(g); return `<button data-t="${g.gid}" aria-pressed="${T.target === g.gid}" ${why ? 'disabled' : ''}>${esc(g.name)}${why ? ` <span class="small">(${why})</span>` : ''}</button>` }).join('') : '<p class="muted small">Aucun autre groupe pour l\'instant.</p>'}</div>
     <label class="small" for="cword" style="display:block;margin:10px 0 4px">Un mot pour vos victimes (facultatif, visible aussi par l'enseignant·e)</label>
     <input type="text" id="cword" maxlength="60" autocomplete="off" placeholder="Ex. : Bon courage dans le labyrinthe !" value="${esc(T.word || '')}" style="width:100%;font:inherit;padding:10px;border-radius:10px;border:1px solid var(--line,#ccc);margin-bottom:10px">
     <button class="btn curse" id="cast" ${T.target ? '' : 'disabled'}>Lancer ${esc(CURSES[T.sel].nom)}</button>` : ''}
    ${T.msg ? `<p class="err">${esc(T.msg)}</p>` : ''}
    ${meta.boonsOn !== false ? `<div class="eyebrow">Bienfaits pour un autre groupe</div>
    <div class="shop">${Object.entries(BOONS).map(([k, c]) => `
      <button class="item" data-b="${k}" aria-pressed="${T.sel === 'b:' + k}" ${c.prix > S.sesterces ? 'disabled' : ''}>
       <span class="n">${esc(c.nom)}</span><span class="p">${c.prix} S</span><span class="d">${esc(c.desc)}</span></button>`).join('')}</div>` : ''}
    ${T.sel && T.sel.startsWith('b:') ? `<div class="eyebrow">Groupe à aider</div>
     <div class="targets">${others.length ? others.map(g => `<button data-t="${g.gid}" aria-pressed="${T.target === g.gid}" ${g.done ? 'disabled' : ''}>${esc(g.name)}${g.done ? ' (fini)' : ''}</button>`).join('') : '<p class="muted small">Aucun autre groupe pour l\'instant.</p>'}</div>
     <button class="btn" id="give" ${T.target ? '' : 'disabled'}>Offrir : ${esc(BOONS[T.sel.slice(2)].nom)}</button>` : ''}
    <div class="eyebrow">Protections</div>
    <div class="shop">${Object.entries(PROTECTIONS).filter(([k]) => k !== 'miroir' || !meta.disabled.includes('miroir')).map(([k, p]) => `
      <button class="item" data-p="${k}" ${S.prot[k] || p.prix > S.sesterces ? 'disabled' : ''}>
       <span class="n">${esc(p.nom)}${S.prot[k] ? ' · active' : ''}</span><span class="p">${p.prix} S</span><span class="d">${esc(p.desc)}</span></button>`).join('')}</div>
    <button class="btn ghost" id="tclose">Retour à la chasse</button>
   </section></div></div>`;
  el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { T.sel = b.dataset.c; T.msg = ''; drawTemple() });
  const ar = $('#ariane'); if (ar) ar.onclick = () => { if (!T.arianeConfirm) { T.arianeConfirm = true; drawTemple(); return } useAriane() };
  el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { T.sel = 'b:' + b.dataset.b; T.msg = ''; drawTemple() });
  const give = $('#give'); if (give) give.onclick = async () => {
    const k = T.sel.slice(2), c = BOONS[k]; if (S.sesterces < c.prix) return; give.disabled = true; give.textContent = 'Envoi…';
    try {
      await api('boon', { ...ident(), type: k, target: T.target });
      const tn = (B.groups.find(g => g.gid === T.target) || {}).name || '?';
      S.sesterces -= c.prix; addLog('gave', `${c.nom} offerte à ${tn}`); save();
      closeTemple(); toast(`${c.nom} offerte à ${tn}.`); render(); sync();
    } catch (e) { T.msg = e.message; drawTemple() }
  };
  el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { T.target = b.dataset.t; T.msg = ''; drawTemple() });
  el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const p = PROTECTIONS[b.dataset.p]; if (S.prot[b.dataset.p] || S.sesterces < p.prix) return; S.sesterces -= p.prix; S.prot[b.dataset.p] = 1; addLog('buy', `Achat : ${p.nom}`); save(); toast(`${p.nom} active.`); drawTemple(); drawBoard(); sync() });
  const cw = $('#cword'); if (cw) cw.oninput = () => { T.word = cw.value };
  const cast = $('#cast'); if (cast) cast.onclick = async () => {
    const c = CURSES[T.sel]; if (S.sesterces < c.prix) return; cast.disabled = true; cast.textContent = 'Envoi…';
    try {
      await api('curse', { ...ident(), type: T.sel, target: T.target, msg: (T.word || '').trim() });
      const tn = (B.groups.find(g => g.gid === T.target) || {}).name || '?';
      S.sesterces -= c.prix; S.lt = T.target; addLog('sent', `${c.nom} lancée sur ${tn}`); save();
      closeTemple(); toast(`${c.nom} lancée sur ${tn} !`, true); render(); sync();
    } catch (e) { T.msg = e.message; drawTemple() }
  };
  $('#tclose').onclick = closeTemple;
}

/* ---------- photo ---------- */
function takePhoto() { const c = $('#cam'); c.value = ''; c.click() }
$('#cam').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; if (!f || !['q', 'final'].includes(S.screen)) return; const slot = S.screen === 'final' ? N : S.i;
  const url = URL.createObjectURL(f), img = new Image();
  img.onload = () => { const M = 640, r = Math.min(1, M / Math.max(img.width, img.height)), cv = document.createElement('canvas'); cv.width = Math.round(img.width * r); cv.height = Math.round(img.height * r); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); const d = cv.toDataURL('image/jpeg', .6); URL.revokeObjectURL(url); PH[slot] = d; if (slot === N) S.fin.photo = true; else cur().nophoto = false; ls(KEY + '-ph-' + slot, d); save(); render() };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Photo illisible, recommencez.') };
  img.src = url;
});
function noPhoto(b) { if (!b.dataset.c) { b.dataset.c = '1'; b.textContent = 'Confirmer : continuer sans photo (signalé à l\'enseignant·e)'; return } cur().nophoto = true; save(); render() }
const hasProof = () => true; // la photo n'est plus demandée

/* ---------- bandeau ---------- */
function boardHtml() {
  const gs = (B.groups || []).slice().sort((a, b) => (b.gloire || 0) - (a.gloire || 0) || b.found - a.found);
  return `<div class="board" id="board">${gs.map(g => `<div class="chip ${g.gid === S.gid ? 'me' : ''} ${g.online || g.gid === S.gid ? '' : 'off'}">
    <b>${esc(g.name)}${g.gid === S.gid ? ' (vous)' : ''}</b>
    <span class="st">${g.done ? 'Terminé' : `Énigme ${Math.min(g.idx + 1, g.total)}/${g.total}`} · ${g.found} trésor${g.found > 1 ? 's' : ''}</span>
    <span class="st">${g.gloire || 0} gloire · ${g.sesterces} S${g.online || g.gid === S.gid ? '' : ' · hors ligne'}</span>
    ${g.gid === S.gid && g.protections && (g.protections.egide || g.protections.miroir) ? `<span class="sh">${[g.protections.egide ? 'Égide' : '', g.protections.miroir ? 'Miroir' : ''].filter(Boolean).join(' · ')}</span>` : ''}
  </div>`).join('')}</div>${B.ok ? '' : '<p class="net">Réseau perdu : le jeu continue, synchronisation dès le retour du réseau.</p>'}`;
}
function drawBoard() { const el = $('#boardwrap'); if (el) el.innerHTML = boardHtml(); const tb = $('#tbtn'); if (tb) tb.textContent = `Temple · ${S.sesterces} S`; const gl = $('#glo'); if (gl) gl.textContent = `${S.gloire || 0} gloire` }
const topBar = () => `<div class="top"><span class="pill v">Énigme ${Math.min(S.i + 1, N)} / ${N}</span><span class="pill" id="glo">${S.gloire || 0} gloire</span><button class="btn ghost sm" id="rbtn">Classement</button><button class="btn curse sm" id="tbtn">Temple · ${S.sesterces} S</button></div><div id="boardwrap">${boardHtml()}</div>
${S.prot.egide || S.prot.miroir ? `<div class="prot">${S.prot.egide ? '<span class="badge">Égide d\'Athéna active</span>' : ''}${S.prot.miroir ? '<span class="badge">Miroir de Persée actif</span>' : ''}</div>` : ''}
${Object.keys(S.pending || {}).filter(k => CURSES[k]).length ? `<p class="small" style="color:var(--curse)">Malédiction en attente pour la prochaine énigme : ${Object.keys(S.pending).filter(k => CURSES[k]).map(k => CURSES[k].nom).join(', ')}</p>` : ''}
${S.pending && S.pending.apollon ? '<p class="small" style="color:var(--verd)">Faveur d\'Apollon en attente : la salle de votre prochaine énigme sera révélée d\'emblée.</p>' : ''}`;

/* ---------- écrans ---------- */
function render() {
  const a = $('#app'); lastLv = null; lastDed = null;
  if (B.gone && S.gid) { a.innerHTML = `<section class="card"><h2>Partie fermée</h2><p>${esc(B.gone)}</p><button class="btn ghost" id="leave">Revenir à l'accueil</button></section>`; $('#leave').onclick = () => { S = { screen: 'join' }; B = { groups: [], ok: true }; save(); render() }; return }
  a.innerHTML = S.screen === 'join' ? joinHtml() : S.screen === 'ready' ? readyHtml() : S.screen === 'q' ? qHtml() : S.screen === 'res' ? resHtml() : S.screen === 'final' ? finalHtml() : endHtml();
  bind(); if (S.screen === 'final') bindFinal(); if (S.screen === 'q') updateQ(true);
  window.scrollTo({ top: 0 });
}
function joinHtml() {
  const pre = new URLSearchParams(location.search).get('code') || '';
  return `<header style="display:grid;gap:6px;padding:4px 0">
 <div class="eyebrow">Musée d'art et d'histoire · Genève</div>
 <h1>Thesaurus Genavensis</h1>
 <p class="muted">Chasse au trésor et guerre des malédictions. Huit objets à retrouver, des sesterces à dépenser au Temple pour ralentir les autres groupes.</p>
</header>
<section class="card">
 <h2>Rejoindre la partie</h2>
 <label for="code">Code de la partie<input type="text" id="code" maxlength="8" value="${esc(pre)}" autocomplete="off" autocapitalize="characters" style="font-family:var(--mono);text-transform:uppercase;letter-spacing:.15em"></label>
 <label for="g">Nom du groupe<input type="text" id="g" maxlength="30" placeholder="Ex. : Legio XIII Gemina" autocomplete="off"></label>
 <label for="p1">Joueur 1<input type="text" id="p1" maxlength="20" autocomplete="off"></label>
 <label for="p2">Joueur 2<input type="text" id="p2" maxlength="20" autocomplete="off"></label>
 <label for="p3">Joueur 3 (facultatif)<input type="text" id="p3" maxlength="20" autocomplete="off"></label>
 <label for="p4">Joueur 4 (facultatif)<input type="text" id="p4" maxlength="20" autocomplete="off"></label>
 <button class="btn" id="go" disabled>Entrer dans la partie</button>
 <p class="err" id="jerr" hidden></p>
</section>
<section class="card">
 <h2>Règles</h2>
 <ul class="rules">
  <li><b>But :</b> gagner le plus de <b>gloire</b>. La gloire fait le classement et ne se dépense jamais. Les <b>sesterces</b>, eux, sont votre monnaie pour le Temple.</li>
  <li>Chaque énigme (un texte ou une vidéo) désigne une œuvre. Trouvez-la, puis répondez à la question : la réponse se voit, se lit ou se compte devant l'œuvre.</li>
  <li>Les indices arrivent avec le temps : la salle à 1:30, une description de l'œuvre à 3:00, et à 4:30 un <b>joker</b> à choix multiples, en dernier recours (il rapporte peu).</li>
  <li><b>5 minutes</b> par énigme. Indices à 1 min 30 (la salle) et à 3 min (l'objet). Joker à choix multiples à 4 min 30.</li>
  <li>Chaque objet trouvé rapporte autant de gloire que de sesterces : 10 sans indice, puis 8, 6 ou 2. Chaque erreur fait perdre 2 et bloque 15 secondes.</li>
  <li>★ Quand une énigme l'indique, une réponse <b>très précise</b> (le mot exact, le nom latin, les deux noms…) rapporte un bonus de 2 gloire et 2 sesterces.</li>
  <li>Au <b>Temple</b>, dépensez vos sesterces en malédictions contre les autres groupes, en protections, en bienfaits pour aider un groupe allié, ou en <b>Fil d'Ariane</b> pour changer d'énigme si elle vous paraît impossible. Chaque groupe reçoit un premier fil gratuit ; le second coûte 10 sesterces.</li>
  <li>Les protections achetées au Temple sont <b>secrètes</b> : personne ne sait qui en possède une… jusqu'à ce qu'une malédiction s'y brise.</li>
  <li><b>Zeus</b> (votre enseignant·e) surveille tout depuis l'Olympe : sa foudre ignore toutes les protections.</li>
  <li>Pas de pitié : un groupe peut être maudit à tout moment… mais on ne maudit pas deux fois de suite le même groupe, un groupe qui vient d'ouvrir une énigme est épargné quelques secondes, et un groupe qui subit déjà 2 malédictions ne peut plus en recevoir avant de s'en sortir. Le Temple indique qui est libre.</li>
  <li>Après la 8e énigme, tous les groupes se retrouvent devant la même œuvre pour l'<b>épreuve finale</b> : observer, comprendre, puis une dernière question sur toute la visite. Sans malédictions.</li>
  <li>Au musée : on marche, on parle bas, on ne touche à rien. Zeus peut retirer de la gloire à ceux qui courent ou crient.</li>
 </ul>
</section>`;
}
function pendingHtml() {
  const P = S.pending || {}, w = k => typeof P[k] === 'string' ? ` (lancé par ${esc(P[k])})` : '', out = [];
  if (P.dedale) out.push(`<b>Labyrinthe de Dédale${w('dedale')}</b> : les mots de votre prochaine énigme seront mélangés pendant 60 s.`);
  if (P.brouillard) out.push(`<b>Brouillard des Enfers${w('brouillard')}</b> : pas d'indice « Lieu » à votre prochaine énigme.`);
  if (P.tantale) out.push(`<b>Supplice de Tantale${w('tantale')}</b> : pas de joker à votre prochaine énigme.`);
  if (P.apollon) out.push(`<b style="color:var(--verd)">Faveur d'Apollon</b> : la salle de votre prochaine énigme sera révélée dès le début.`);
  return out.length ? `<div class="hint ${P.apollon && out.length === 1 ? '' : 'cursed'}"><div class="eyebrow" style="margin:0 0 4px">Ce qui vous attend</div>${out.join('<br>')}</div>` : '';
}
function readyHtml() {
  const started = !!(B.meta && B.meta.started !== false), first = S.i === 0;
  return `${topBar()}
<section class="card">
 <div class="eyebrow">${esc(S.name)}</div>
 <h2>${first ? 'Prêts pour l\'aventure ?' : `Prêts pour l'énigme ${S.i + 1} ?`}</h2>
 ${started ? `<p>Le chronomètre de 5 minutes démarre dès que vous appuyez.${first ? '' : ' Passez au Temple avant, si vous voulez.'}</p>` : `<p><b>En attente du départ.</b> Votre enseignant·e va lancer la partie : le bouton s'activera tout seul.</p>`}
 ${pendingHtml()}
 <p class="who">${role(S.i)}</p>
 <button class="btn" id="begin" ${started ? '' : 'disabled'}>${first ? 'Démarrer l\'aventure' : 'Révéler l\'énigme'}</button>
</section>` }
function curseBanner(st) {
  const by = k => st.fx.by && st.fx.by[k] ? ` (lancé par ${esc(st.fx.by[k])})` : '', el = elapsed(), out = [];
  if (st.fx.dedaleUntil > Date.now()) out.push(`<b>Labyrinthe de Dédale${by('dedale')}</b><br>Les mots de votre énigme sont mélangés exprès : ce n'est pas un bug ! Ils se remettent en ordre dans <span id="dedcd2"></span> s.`);
  if (st.fx.noSalle && !st.fx.apollon) out.push(`<b>Brouillard des Enfers${by('brouillard')}</b><br>Vous ne recevrez pas l'indice « Lieu » à 1:30 : cherchez la salle sans aide.`);
  if (st.fx.noJoker && el < DUR) out.push(`<b>Supplice de Tantale${by('tantale')}</b><br>Pas de joker à 4:30 pour cette énigme : il faudra taper la réponse.`);
  return out.length ? `<div class="hint cursed" style="margin-bottom:10px"><div class="eyebrow" style="color:var(--curse);margin:0 0 4px">Vous êtes maudits !</div>${out.join('<hr style="border:0;border-top:1px dashed currentColor;opacity:.4;margin:6px 0">')}</div>` : '';
}
function enigmeText(st, q) {
  if (st.fx.dedaleUntil > Date.now()) return `<p class="enigme maze">« ${esc(shuffle(q.enigme.split(' ')).join(' '))} »</p>`;
  return `<p class="enigme">« ${esc(q.enigme)} »</p>`;
}
function qHtml() {
  const st = cur(), q = quiz(st.id), ph = PH[S.i], hasVid = q.video && VID[q.video];
  return `${topBar()}
<section class="card">
 <div class="timer">
  <div class="ring" aria-hidden="true"><svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="42"/><circle class="prog" id="prog" cx="50" cy="50" r="42" stroke-dasharray="263.9" stroke-dashoffset="0"/>${[H1, H2, H3].map(t => { const a = t / DUR * 2 * Math.PI; return `<line class="tick" x1="${50 + 36 * Math.cos(a)}" y1="${50 + 36 * Math.sin(a)}" x2="${50 + 48 * Math.cos(a)}" y2="${50 + 48 * Math.sin(a)}"/>` }).join('')}</svg><div class="t" id="clock">5:00</div></div>
  <div class="steps" id="steps"></div>
 </div>
 <div id="curses">${curseBanner(st)}</div>
 <div id="enig">${hasVid ? (st.fx.dedaleUntil > Date.now() ? `<p class="hint cursed"><b>Labyrinthe de Dédale</b><br>La vidéo est perdue dans le labyrinthe pendant encore <span id="dedcd"></span> s.</p>` : `<video class="vid" id="qvid" src="${q.video}" autoplay muted playsinline></video><p class="enigme">Quelle œuvre du musée montre la suite de cette vidéo ?</p><button class="link" id="replay">Revoir la vidéo</button>`) : enigmeText(st, q)}</div>
 <div id="hints" style="display:grid;gap:8px"></div>
</section>
${hasProof() ? `
<section class="card">
 <p class="small muted">Trouvez l'œuvre, puis répondez devant elle :</p>
 <h2>${esc(q.question)}</h2>
 <div class="answer"><input type="text" id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Votre réponse" placeholder="Votre réponse"><button class="btn" id="send">Valider</button></div>
 <p class="fmt">Réponse attendue : ${esc(q.format)}.${q.top ? ` <span style="color:var(--gold)">★ Bonus si votre réponse est très précise.</span>` : ''}</p>
 <p class="tries" id="tries"></p>
 <p class="lock" id="lock" hidden></p>
 <div class="joker" id="joker" hidden>
  <p><b style="color:var(--gold)">Joker</b> · choisissez parmi ces réponses (rapporte 2)</p>
  <div class="opts" id="opts">${st.opts.map((o, k) => `<button class="opt" data-k="${k}">${esc(o)}</button>`).join('')}</div>
 </div>
</section>` : `
<section class="card">
 <h2><span class="stepno">1</span>Trouvez l'œuvre et photographiez-la</h2>
 <p class="muted small">Sans flash, l'œuvre bien visible, personne sur la photo. La question s'affichera ensuite.</p>
 <button class="btn gold" id="shoot">Prendre la photo</button>
 <button class="link" id="nophoto">Photo impossible ?</button>
</section>`}`;
}
let lastLv = null, lastDed = null;
function updateQ(force) {
  if (S.screen !== 'q') return;
  const st = cur(), q = quiz(st.id), el = elapsed();
  if (el >= DUR) { fail(); return }
  const left = Math.ceil(DUR - el), clock = $('#clock'); if (!clock) return;
  clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const p = $('#prog'); p.setAttribute('stroke-dashoffset', String(263.9 * el / DUR)); p.classList.toggle('late', el >= H3);
  const lv = el >= H3 ? 3 : el >= H2 ? 2 : el >= H1 ? 1 : 0;
  const ded = st.fx.dedaleUntil > Date.now();
  if (ded) { const r = Math.ceil((st.fx.dedaleUntil - Date.now()) / 1000); const d = $('#dedcd'); if (d) d.textContent = r; const d2 = $('#dedcd2'); if (d2) d2.textContent = r }
  if (lastDed !== null && lastDed !== ded) { lastDed = ded; render(); return }
  lastDed = ded;
  if (lastLv !== lv || force) {
    if (lastLv !== null && lv > lastLv) buzz([80]); lastLv = lv;
    const hasVid = q.video && VID[q.video];
    const h = [];
    if (st.fx.apollon) h.push(`<p class="hint"><b>Faveur d'Apollon · Lieu</b><br>${esc(lieu(q))}</p>`);
    else if (lv >= 1) h.push(st.fx.noSalle ? `<p class="hint cursed"><b>Brouillard des Enfers</b><br>L'indice de salle a disparu dans la brume.</p>` : `<p class="hint"><b>Indice 1 · Lieu</b><br>${esc(lieu(q))}</p>`);
    if (lv >= 1 && hasVid && !ded) h.push(`<p class="hint"><b>Indice · L'énigme</b><br>« ${esc(q.enigme)} »</p>`);
    if (lv >= 2) h.push(`<p class="hint"><b>Indice 2 · L'œuvre</b><br>${esc(q.indice)}</p>`);
    if (lv >= 3 && st.fx.noJoker) h.push(`<p class="hint cursed"><b>Supplice de Tantale</b><br>Le joker est hors d'atteinte : tapez votre réponse.</p>`);
    $('#hints').innerHTML = h.join(''); const cb = $('#curses'); if (cb) cb.innerHTML = curseBanner(st);
    const j = $('#joker'); if (j) j.hidden = lv < 3 || st.fx.noJoker;
    document.querySelectorAll('.opt').forEach(b => { b.disabled = st.qwrong.includes(st.opts[+b.dataset.k]) });
    const tr = $('#tries'); if (tr) tr.textContent = st.wrong.length ? `Refusé : ${st.wrong.map(w => '« ' + w + ' »').join(', ')}` : '';
  }
  const pts = Math.max(1, cap(el) - 2 * nErr(st));
  $('#steps').innerHTML = [['0:00', 'Énigme', 0, ded], [st.fx.apollon ? 'Apollon' : '1:30', 'Lieu', st.fx.apollon ? 0 : H1, st.fx.noSalle && !st.fx.apollon], ['3:00', 'Œuvre', H2, false], ['4:30', 'Joker', H3, st.fx.noJoker]].map(([t, l, v, x]) => `<span class="${el >= v ? 'on' : ''} ${x ? 'x' : ''}"><i></i>${t} · ${l}</span>`).join('') + `<span class="stake">En jeu : ${pts} sesterces</span>`;
  const lk = $('#lock'), rem = Math.ceil((st.lockUntil - Date.now()) / 1000), locked = rem > 0;
  if (lk) { lk.hidden = !locked; if (locked) lk.textContent = `Mauvaise réponse ! Attendez ${rem} s avant de réessayer.` }
  const sd = $('#send'); if (sd) sd.disabled = locked;
  document.querySelectorAll('.opt').forEach(b => b.style.pointerEvents = locked ? 'none' : '');
}
function resHtml() {
  const st = cur(), q = quiz(st.id), ok = st.pts > 0, ph = PH[S.i];
  return `${topBar()}
<section class="verdict ${ok ? 'ok' : 'ko'}">
 <div class="big">${ok ? `Trésor trouvé · +${st.pts} gloire et +${st.pts} sesterces` : 'Temps écoulé'}</div>
 <p>${ok ? `En ${Math.floor(st.elapsed / 60)} min ${String(st.elapsed % 60).padStart(2, '0')} s${st.via === 'joker' ? ', grâce au joker' : ''}${nErr(st) ? `, après ${nErr(st)} erreur${nErr(st) > 1 ? 's' : ''}` : ''}.` : 'L\'œuvre vous a échappé cette fois.'}</p>
 <p><b>Réponse :</b> ${esc(q.bonne)}</p>
 ${ok && st.precis ? `<p style="font-weight:700;color:var(--verd)">★ Réponse précise : +${PRECIS} gloire et +${PRECIS} sesterces de bonus !</p>` : ''}
 ${ok && !st.precis && q.top ? `<p class="small muted">Bonus de précision manqué : il fallait répondre ${esc(q.topLabel)}.</p>` : ''}
</section>
<section class="card">
 ${ph ? `<img class="photo" src="${ph}" alt="Votre photo de l'œuvre">` : ''}
 <div class="eyebrow">${esc(lieu(q))}</div>
 <h2>${esc(q.titre)}</h2>
 <p>${esc(q.expl)}</p>
 <a href="${esc(q.url)}" target="_blank" rel="noopener" class="link">Fiche du musée ↗</a>
</section>
<button class="btn" id="next">${S.i + 1 < N ? 'Énigme suivante' : 'Terminer la chasse'}</button>`;
}
function endHtml() {
  const gs = (B.groups || []).slice().sort((a, b) => (b.gloire || 0) - (a.gloire || 0) || b.found - a.found);
  const rank = gs.findIndex(g => g.gid === S.gid) + 1;
  const gave = S.log.filter(l => l.kind === 'gave').length;
  const sent = S.log.filter(l => l.kind === 'sent').length, recv = S.log.filter(l => ['recv', 'blocked', 'reflect'].includes(l.kind)).length;
  return `
<section class="card">
 <div class="eyebrow">${esc(S.name)}</div>
 <div class="big-n">${S.found}<span style="font-size:22px"> trésor${S.found > 1 ? 's' : ''} sur ${N + 1}</span></div>
 <p><b>${S.gloire || 0}</b> gloire · <b>${S.sesterces}</b> sesterces en poche · ${sent} malédiction${sent > 1 ? 's' : ''} lancée${sent > 1 ? 's' : ''} · ${recv} reçue${recv > 1 ? 's' : ''} · ${gave} bienfait${gave > 1 ? 's' : ''} offert${gave > 1 ? 's' : ''}</p>
 ${rank ? `<div class="titre">${rank === 1 ? 'Imperator' : rank === 2 ? 'Legatus' : rank === 3 ? 'Centurio' : 'Miles'}</div><p class="muted">${rank}${rank === 1 ? 'er' : 'e'} sur ${gs.length} groupes pour l'instant.</p>` : ''}
</section>
<section class="card"><h2>Classement</h2><div class="scroll"><table><thead><tr><th>#</th><th>Groupe</th><th class="n">Gloire</th><th class="n">Trésors</th></tr></thead><tbody>
 ${gs.map((g, i) => `<tr${g.gid === S.gid ? ' style="font-weight:700"' : ''}><td>${i + 1}</td><td>${esc(g.name)}${g.done ? '' : ' <span class="muted small">(en cours)</span>'}</td><td class="n"><b>${g.gloire || 0}</b></td><td class="n">${g.found}</td></tr>`).join('')}
 </tbody></table></div></section>
<section class="card"><h2>Votre butin</h2>
 <div class="loot">${S.qs.map((st, i) => { const q = quiz(st.id); return `<figure><figcaption><span>${esc(q.titre)}</span><b>${st.pts ? '+' + (st.pts + (st.bonus || 0)) + (st.bonus ? ' ★' : '') : '—'}</b></figcaption></figure>` }).join('')}${S.fin && S.fin.sent ? `<figure><figcaption><span>Finale : ${esc(FINALE.titre)}</span><b>+${S.fin.score}</b></figcaption></figure>` : ''}</div>
</section>
<section class="card"><h2>Chronique des malédictions et bienfaits</h2>
 ${S.log.length ? `<div class="feed">${S.log.slice().reverse().map(l => `<div><span class="muted small">${new Date(l.t).toLocaleTimeString('fr-CH', { hour: '2-digit', minute: '2-digit' })}</span> ${esc(l.text)}</div>`).join('')}</div>` : '<p class="muted">Aucune malédiction. Une chasse bien paisible !</p>'}
</section>
<button class="btn ghost" id="reset">Quitter cette partie</button>`;
}
function bind() {
  const go = $('#go');
  if (go) {
    const upd = () => { go.disabled = !($('#code').value.trim() && $('#g').value.trim() && $('#p1').value.trim() && $('#p2').value.trim()) };
    ['code', 'g', 'p1', 'p2', 'p3', 'p4'].forEach(i => $('#' + i).addEventListener('input', upd)); upd();
    go.onclick = async () => { go.disabled = true; go.textContent = 'Connexion…'; const e = $('#jerr');
      try { await join($('#code').value.trim().toUpperCase(), $('#g').value.trim(), [$('#p1').value.trim(), $('#p2').value.trim(), $('#p3').value.trim(), $('#p4').value.trim()].filter(Boolean)) }
      catch (err) { e.hidden = false; e.textContent = err.message; go.disabled = false; go.textContent = 'Entrer dans la partie' } };
  }
  const on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f };
  on('tbtn', openTemple); on('rbtn', openRank); on('begin', begin); on('shoot', takePhoto); on('retake', takePhoto); on('send', submitFree); on('next', next);
  on('replay', () => { const v = $('#qvid'); if (v) { v.currentTime = 0; v.play() } });
  const np = $('#nophoto'); if (np) np.onclick = () => noPhoto(np);
  const ans = $('#ans'); if (ans) ans.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitFree() } });
  const opts = $('#opts'); if (opts) opts.addEventListener('click', e => { const b = e.target.closest('.opt'); if (b && !b.disabled) pickOpt(cur().opts[+b.dataset.k]) });
  const rs = $('#reset'); if (rs) rs.onclick = () => { if (!rs.dataset.c) { rs.dataset.c = '1'; rs.textContent = 'Confirmer : quitter et effacer cette partie'; return } for (let i = 0; i < N; i++) ls(KEY + '-ph-' + i, null); S = { screen: 'join' }; B = { groups: [], ok: true }; save(); render() };
  const v = $('#qvid'); if (v) v.addEventListener('ended', () => v.classList.add('mini'));
}

setInterval(() => { if (S.screen === 'q') updateQ(false); tickOverlay() }, 500);
setInterval(() => { const it = S.queue && S.queue[0]; if (it && it.kind === 'scene' && it.phase === 'play' && !$('#ov').hidden) tickScene(it, scene(it.scene) || SCENES[0]) }, 100);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); if (S.screen === 'q') updateQ(true) } });
render(); showOverlay(); sync();
})();

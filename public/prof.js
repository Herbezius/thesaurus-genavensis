/* Thesaurus Genavensis — tableau de bord enseignant */
(() => {
const { QUIZ, CURSES, BOONS, PROTECTIONS, SCENES, FINALE } = window.TG;
const ZSEL = {}, ZMOT = {};
const MOTIFS_MAL = ['On ne court pas au musée', 'On ne crie pas', 'On ne dérange pas les autres visiteurs', 'On ne touche pas les œuvres', 'On reste groupés', 'Téléphone utilisé hors du jeu'];
const MOTIFS_BIEN = ['Bravo pour votre calme', 'Belle entraide', 'Excellente observation', 'Groupe exemplaire'];
const mmss = ms => { const t = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` };
const ZONES = ['cour', '113', '114', '115', '0203', 'etage'];
const ZLAB = { cour: 'Cour lapidaire (107-109)', '113': 'Salle 113', '114': 'Salle 114', '115': 'Salle 115', '0203': 'Salle 0203 (niveau inférieur)', etage: 'Étages · Beaux-Arts (salles 4xx)' };
const PKEY = 'thesaurus-prof-v1', RKEY = 'thesaurus-reperage-v2';
const STOP = new Set(['le','la','les','l','un','une','des','de','du','d','au','aux','sa','son','ses','par','en','avec','et','c','est','il','elle','tient','a','sur','dans']);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true } catch (e) { return v === undefined ? null : false } }
async function api(route, body) {
  const r = await fetch('/api/' + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let d = {}; try { d = await r.json() } catch (e) {}
  if (!r.ok) { const e = new Error(d.error || 'Erreur réseau'); e.status = r.status; throw e } return d;
}
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 4000) }
const hm = t => new Date(t).toLocaleTimeString('fr-CH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

let P = ls(PKEY), BD = null, TAB = 'live', err = '';
const auth = () => ({ code: P.code, profToken: P.profToken });
const joinUrl = () => `${location.origin}/?code=${P.code}`;

/* ---- correction (même logique que le jeu) ---- */
function toks(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’'`-]/g, ' ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(t => t && !STOP.has(t)).map(t => t.length > 3 && /[sx]$/.test(t) && !/^[ivxlc]+$/.test(t) ? t.slice(0, -1) : t) }
function lev(a, b) { const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n] }
function near(a, b) { if (a === b) return true; if (/^\d+$/.test(a) || /^\d+$/.test(b) || /^[ivxlc]+$/.test(b)) return false; const L = Math.max(a.length, b.length); return L >= 7 ? lev(a, b) <= 2 : L >= 4 ? lev(a, b) <= 1 : false }
function check(input, q) { const t = toks(input); if (!t.length) return false; const accT = q.acc.map(toks), accWords = new Set(accT.flat()); const bad = new Set(q.fausses.flatMap(toks).filter(w => !accWords.has(w))); if (t.some(w => [...bad].some(b => near(w, b)))) return false; if (t.length > 3) return false; if (accT.some(a => a.join(' ') === t.join(' '))) return true; return accT.filter(a => a.length === 1).some(a => t.some(w => near(w, a[0]))) }

/* ---- écrans ---- */
function render() {
  const a = $('#app');
  if (!P) { a.innerHTML = loginHtml(); bindLogin(); return }
  a.innerHTML = `
<header class="top"><div><div class="eyebrow">Espace enseignant</div><h1>Thesaurus Genavensis</h1></div>
 <div class="tabs" role="group" aria-label="Rubriques">${[['live', 'Olympe'], ['bilan', 'Bilan'], ['rep', 'Repérage'], ['sol', 'Solutions']].map(([k, l]) => `<button data-t="${k}" aria-pressed="${TAB === k}">${l}</button>`).join('')}<a class="btn ghost" href="apercu.html" target="_blank" rel="noopener" style="text-decoration:none">Scènes de la Colère ↗</a></div></header>
<div id="tab"></div>`;
  a.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { TAB = b.dataset.t; render() });
  if (TAB === 'live') drawLive(); else if (TAB === 'bilan') { drawBilan(); poll() } else if (TAB === 'rep') drawRep(); else drawSol();
}
function loginHtml() { return `
<header><div class="eyebrow">Espace enseignant</div><h1>Thesaurus Genavensis</h1></header>
<section class="card" style="max-width:520px">
 <h2>Nouvelle partie</h2>
 <label for="pw">Mot de passe enseignant<input type="password" id="pw" autocomplete="current-password"></label>
 <button class="btn" id="create">Créer la partie</button>
 <p class="err" id="lerr" hidden></p>
 <p class="small muted">Un code de partie est créé. Les groupes (2 à 4 joueurs) le tapent sur leur téléphone (ou scannent le QR code) pour rejoindre la chasse.</p>
</section>
<section class="card" style="max-width:520px">
 <h2>Reprendre une partie</h2>
 <p class="small muted">Sur un autre appareil : saisissez le code de la partie et la clé enseignant affichée sous le QR code.</p>
 <label for="rc">Code de la partie<input type="text" id="rc" style="font-family:var(--mono);text-transform:uppercase"></label>
 <label for="rk">Clé enseignant<input type="text" id="rk" style="font-family:var(--mono)"></label>
 <button class="btn ghost" id="resume">Reprendre</button>
</section>
${(() => { const h = hist(), ks = Object.keys(h).sort((a, b) => h[b].saved - h[a].saved); return ks.length ? `<section class="card" style="max-width:520px"><h2>Bilans des parties précédentes</h2>
 <p class="small muted">Enregistrés sur cet appareil, même après l'effacement de la partie sur le serveur.</p>
 <ul class="hist">${ks.map(k => { const d = h[k].data, gs = d.groups || []; return `<li><button class="link" data-bil="${esc(k)}">Partie ${esc(k)}</button> <span class="small muted">${dateFr((d.meta && d.meta.created) || h[k].saved)} · ${gs.length} groupe${gs.length > 1 ? 's' : ''}</span></li>` }).join('')}</ul></section>` : '' })()}` }
function bindLogin() {
  document.querySelectorAll('[data-bil]').forEach(b => b.onclick = () => showSaved(b.dataset.bil));
  const go = async () => { const e = $('#lerr'); try { const r = await api('game/create', { password: $('#pw').value }); P = { code: r.code, profToken: r.profToken }; ls(PKEY, P); render(); poll() } catch (x) { e.hidden = false; e.textContent = x.message } };
  $('#create').onclick = go; $('#pw').addEventListener('keydown', e => { if (e.key === 'Enter') go() });
  $('#resume').onclick = async () => { P = { code: $('#rc').value.trim().toUpperCase(), profToken: $('#rk').value.trim() }; try { BD = await api('prof/board', auth()); ls(PKEY, P); render() } catch (x) { P = null; toast(x.message) } };
}

function drawLive() {
  const t = $('#tab');
  t.innerHTML = `
<div class="grid2">
 <section class="card">
  <div class="eyebrow">Code de la partie</div>
  <div class="code">${esc(P.code)}</div>
  <div class="row"><div class="qr" id="qr"></div><div style="display:grid;gap:6px;min-width:0"><p class="small">Les élèves ouvrent :</p><p style="font-family:var(--mono);font-size:14px;overflow-wrap:anywhere">${esc(joinUrl())}</p><button class="btn ghost sm" id="copy">Copier le lien</button></div></div>
  <p class="small muted">Clé enseignant (pour reprendre sur un autre appareil) : <span style="font-family:var(--mono)">${esc(P.profToken)}</span></p>
 </section>
 <section class="card" id="settings"></section>
</div>
<section class="card" id="startbox"></section>
<section style="display:grid;gap:10px"><div class="top"><h2>L'Olympe · vue de Zeus</h2><span class="small muted" id="upd"></span></div>
 <p class="small muted">Chaque carte montre où en est le groupe. Le menu de Zeus envoie une malédiction (elle ignore les protections et les règles), un bienfait, de la gloire (qui compte pour le classement) ou des sesterces (la monnaie du Temple).</p>
 <div class="olympe" id="groups"><p class="muted">Chargement…</p></div></section>
<section class="card" id="finbox"></section>
<section class="card"><h2>Malédictions et bienfaits en direct</h2><div class="feed" id="feed"></div></section>
<section class="card"><h2>Fin de partie</h2>
 <p class="small muted">Efface toutes les données de la partie (groupes, scores, malédictions). Les téléphones des élèves affichent alors « partie fermée ». Sans action de votre part, tout est effacé automatiquement après 48 heures.</p>
 <button class="btn ghost" id="end">Terminer et effacer la partie</button></section>`;
  try { new QRCode($('#qr'), { text: joinUrl(), width: 132, height: 132 }) } catch (e) { $('#qr').hidden = true }
  $('#copy').onclick = () => { navigator.clipboard.writeText(joinUrl()).then(() => toast('Lien copié.'), () => toast('Copie impossible : recopiez le lien.')) };
  $('#end').onclick = async e => { const b = e.currentTarget; if (!b.dataset.c) { b.dataset.c = '1'; b.textContent = 'Confirmer : tout effacer maintenant'; return } try { await api('prof/end', auth()) } catch (x) {} ls(PKEY, null); P = null; BD = null; render() };
  fillLive();
}
function fillLive() {
  if (TAB !== 'live' || !P || !$('#groups')) return;
  if (!BD) return;
  $('#upd').textContent = 'Mis à jour à ' + hm(BD.now);
  const m = BD.meta;
  const sb = $('#startbox');
  sb.innerHTML = m.started ? `<div class="top"><h2>Partie lancée</h2><span class="pill v">depuis ${mmss(BD.now - (m.startedAt || BD.now))}</span></div>`
    : `<h2>Départ</h2><p>${BD.groups.length} groupe${BD.groups.length > 1 ? 's' : ''} connecté${BD.groups.length > 1 ? 's' : ''}. Les élèves voient « Démarrer l'aventure » grisé tant que vous n'avez pas donné le départ.</p><button class="btn gold" id="start" ${BD.groups.length ? '' : 'disabled'}>Donner le départ</button>`;
  const stb = $('#start'); if (stb) stb.onclick = async () => { stb.disabled = true; try { const r = await api('prof/start', auth()); BD.meta = r.meta; toast('Départ donné !'); fillLive() } catch (x) { toast(x.message); stb.disabled = false } };
  const st = $('#settings');
  if (!st.contains(document.activeElement)) {
    st.innerHTML = `<h2>Réglages</h2>
   <label class="switch"><input type="checkbox" id="con" ${m.cursesOn ? 'checked' : ''}> Malédictions entre groupes</label>
   <label class="switch"><input type="checkbox" id="bon" ${m.boonsOn ? 'checked' : ''}> Bienfaits entre groupes</label>
   <p class="small muted">Désactiver certaines malédictions, le Miroir ou le Fil d'Ariane :</p>
   <div style="display:grid;gap:6px">${[...Object.entries(CURSES).map(([k, c]) => [k, c.nom]), ['miroir', 'Miroir de Persée (protection)'], ['ariane', 'Fil d\'Ariane (changer d\'énigme)']].map(([k, n]) => `<label class="switch"><input type="checkbox" data-d="${k}" ${m.disabled.includes(k) ? '' : 'checked'}> ${esc(n)}</label>`).join('')}</div>`;
    $('#con').onchange = e => setSettings({ cursesOn: e.target.checked });
    $('#bon').onchange = e => setSettings({ boonsOn: e.target.checked });
    st.querySelectorAll('[data-d]').forEach(c => c.onchange = () => setSettings({ disabled: [...st.querySelectorAll('[data-d]')].filter(x => !x.checked).map(x => x.dataset.d) }));
  }
  const gs = BD.groups.slice().sort((a, b) => (b.gloire || 0) - (a.gloire || 0) || b.found - a.found);
  const box = $('#groups');
  if (!box.contains(document.activeElement)) {
    const zeusOpts = `<option value="">Action de Zeus…</option>
      <optgroup label="Foudre (malédiction)">${Object.entries(CURSES).map(([k, c]) => `<option value="curse:${k}">${esc(c.nom)}${k === 'colere' ? ' (au hasard)' : ''}</option>`).join('')}</optgroup>
      <optgroup label="Colère des dieux : scène précise">${SCENES.filter(x => x.id !== 'meduse').map(x => `<option value="scene:${x.id}">${esc(x.nom)}</option>`).join('')}</optgroup>
      <optgroup label="Bienfait">${['don5', 'don10', 'egide', 'apollon'].map(k => `<option value="boon:${k}">${esc(BOONS[k].nom)}</option>`).join('')}<option value="boon:miroir">${esc(PROTECTIONS.miroir.nom)}</option></optgroup>
      <optgroup label="Gloire (classement)">${[5, 10, -5, -10].map(n => `<option value="glo:${n}">${n > 0 ? '+' : '−'}${Math.abs(n)} gloire</option>`).join('')}</optgroup><optgroup label="Sesterces (monnaie du Temple)">${[5, 10, -5, -10].map(n => `<option value="adj:${n}">${n > 0 ? '+' : '−'}${Math.abs(n)} sesterces</option>`).join('')}</optgroup>`;
    const motifOpts = `<option value="">Sans motif</option><optgroup label="Rappel à l'ordre">${MOTIFS_MAL.map(m => `<option>${esc(m)}</option>`).join('')}</optgroup><optgroup label="Félicitations">${MOTIFS_BIEN.map(m => `<option>${esc(m)}</option>`).join('')}</optgroup>`;
    const label = { ready: 'Entre deux énigmes', q: 'En recherche', res: 'Vient de répondre', final: 'Épreuve finale (salle 408)', end: 'Terminé' };
    box.innerHTML = gs.length ? gs.map((g, i) => { const q = QUIZ.find(x => x.id === g.qid);
      const prot = [g.protections.egide ? 'Égide' : '', g.protections.miroir ? 'Miroir' : ''].filter(Boolean).join(' · ');
      const pend = (g.pending || []).map(k => CURSES[k] ? CURSES[k].nom : k === 'apollon' ? 'Faveur d\'Apollon' : k).join(', ');
      return `<article class="gcard ${g.online || g.done ? '' : 'off'} ${g.done ? 'done' : ''}">
       <div class="hd"><b>${i + 1}. ${esc(g.name)}</b><span class="dot ${g.online || g.done ? '' : 'off'}" title="${g.online ? 'en ligne' : 'hors ligne'}"></span></div>
       <div class="small muted">${g.players.map(esc).join(', ')}${g.online || g.done ? '' : ' · <span class="err">hors ligne</span>'}</div>
       <div class="stats"><span><b>${g.gloire || 0}</b> gloire</span><span><b>${g.found}</b> trésors</span><span><b>${g.sesterces}</b> S</span><span>${g.done ? 'Fini' : g.status === 'final' ? '<b>Finale</b>' : `Énigme <b>${Math.min(g.idx + 1, g.total)}</b>/${g.total}`}</span></div>
       ${g.done ? '' : `<div class="now">${label[g.status] || ''}${q ? ` · <b>${esc(q.titre)}</b> <span class="muted small">(${esc(q.salle)})</span>` : ''}${g.status === 'q' && g.qStart ? ` · depuis <span class="w">${mmss(BD.now - g.qStart)}</span>` : ''}</div>`}
       ${prot ? `<div class="small">Protégé : ${prot}</div>` : ''}${g.immUntil && g.immUntil > BD.now ? `<div class="small muted">Immunité divine encore ${mmss(g.immUntil - BD.now)}</div>` : ''}${pend ? `<div class="small" style="color:var(--curse)">En attente : ${esc(pend)}</div>` : ''}
       <div class="zeus"><select data-z="${g.gid}" aria-label="Action de Zeus pour ${esc(g.name)}">${zeusOpts}</select></div>
       <div class="zeus"><select data-m="${g.gid}" aria-label="Motif pour ${esc(g.name)}">${motifOpts}</select><button class="btn sm" data-zgo="${g.gid}">Envoyer</button></div>
       ${g.log && g.log.length ? `<details><summary class="small">Journal du groupe</summary><div class="small">${g.log.slice().reverse().map(l => `<div>${hm(l.t)} · ${esc(l.text)}</div>`).join('')}</div></details>` : ''}
      </article>` }).join('') : '<p class="muted">Aucun groupe pour l\'instant. Donnez le code aux élèves.</p>';
    box.querySelectorAll('[data-z]').forEach(sel => { if (ZSEL[sel.dataset.z]) sel.value = ZSEL[sel.dataset.z]; sel.onchange = () => { ZSEL[sel.dataset.z] = sel.value } });
    box.querySelectorAll('[data-m]').forEach(sel => { if (ZMOT[sel.dataset.m]) sel.value = ZMOT[sel.dataset.m]; sel.onchange = () => { ZMOT[sel.dataset.m] = sel.value } });
    box.querySelectorAll('[data-zgo]').forEach(btn => btn.onclick = () => zeus(btn.dataset.zgo, box.querySelector(`[data-z="${btn.dataset.zgo}"]`).value, box.querySelector(`[data-m="${btn.dataset.zgo}"]`).value));
  }
  const nomOf = c => c.type === 'note' ? esc(c.text) : c.kind === 'boon' ? '<span style="color:var(--verd)">' + esc((BOONS[c.type] || PROTECTIONS[c.type] || {}).nom || c.type) + '</span>' : esc(CURSES[c.type]?.nom || c.type) + (c.scene ? ' : ' + esc((SCENES.find(x => x.id === c.scene) || {}).nom || c.scene) : '') + (c.reflected ? ' <span class="small" style="color:var(--curse)">(renvoyée par le Miroir)</span>' : '');
  const fb = $('#finbox'); if (fb && !fb.contains(document.activeElement)) { const fin = BD.groups.filter(g => g.final && (g.final.sent || g.status === 'final'));
    fb.innerHTML = `<h2>Épreuve finale : ${esc(FINALE.titre)}</h2><p class="small muted">${esc(FINALE.salle)} · tous les groupes s'y retrouvent après leur 8e énigme : 4 questions sur le tableau, puis une question finale sur toute la visite (6 choix chacune ; la réponse la plus précise rapporte un bonus ★). Quand tout le monde a fini, reprenez la question finale ensemble devant le tableau.</p>` +
      (fin.length ? fin.map(g => `<div class="rep"><div><b>${esc(g.name)}</b> <span class="muted small">${g.final.sent ? `terminé · +${g.final.score} gloire` : `en cours (question ${Math.max(0, g.final.step)}/${FINALE.mcq.length})`}</span></div></div>`).join('') : '<p class="muted small">Aucun groupe n\'a encore atteint la finale.</p>') }
  $('#feed').innerHTML = BD.curses.length ? BD.curses.map(c => `<div><span class="muted small">${hm(c.ts)}</span> <b>${c.zeus ? 'Zeus' : esc(c.fromName)}</b> → <b>${esc(c.toName)}</b> : ${nomOf(c)}${c.reason ? ` <span class="small muted">(${esc(c.reason)})</span>` : ''}${c.msg ? ` <span class="small">« ${esc(c.msg)} »</span>` : ''}</div>`).join('') : '<p class="muted">Rien pour l\'instant.</p>';
}
async function zeus(gid, v, motif) {
  if (!v) { toast('Choisissez d\'abord une action.'); return }
  const [kind, type] = v.split(':'); const g = BD.groups.find(x => x.gid === gid);
  try {
    if (kind === 'adj' || kind === 'glo') await api('prof/adjust', { ...auth(), gid, kind: kind === 'glo' ? 'gloire' : 'sesterces', amount: +type, reason: (+type < 0 ? 'Colère de Zeus' : 'Générosité de Zeus') + (motif ? ' : ' + motif : '') });
    else if (kind === 'scene') await api('prof/zeus', { ...auth(), gid, kind: 'curse', type: 'colere', scene: type, reason: motif });
    else await api('prof/zeus', { ...auth(), gid, kind, type, reason: motif });
    toast(`Zeus a frappé : ${g ? g.name : ''}.`); ZSEL[gid] = ''; ZMOT[gid] = ''; poll();
  } catch (x) { toast(x.message) }
}
async function setSettings(b) { try { const r = await api('prof/settings', { ...auth(), ...b }); BD.meta = r.meta; toast('Réglages enregistrés.') } catch (x) { toast(x.message) } }
/* ---------- bilan enseignant ---------- */
const HKEY = 'thesaurus-prof-bilans-v1';
const hist = () => ls(HKEY) || {};
function keepBilan(code, data) { // copie locale de chaque partie, consultable même après effacement du serveur
  if (!code || !data) return; const h = hist(); h[code] = { saved: Date.now(), data }; const keys = Object.keys(h).sort((a, b) => h[b].saved - h[a].saved);
  keys.slice(25).forEach(k => delete h[k]); try { ls(HKEY, h) } catch { delete h[keys[keys.length - 1]]; try { ls(HKEY, h) } catch { } }
}
const msec = s => s == null ? '—' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const dateFr = t => t ? new Date(t).toLocaleString('fr-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const cName = c => c.kind === 'boon' ? ((BOONS[c.type] || PROTECTIONS[c.type] || {}).nom || c.type) : (CURSES[c.type]?.nom || c.type) + (c.scene ? ' : ' + ((SCENES.find(x => x.id === c.scene) || {}).nom || c.scene) : '');
function bilanStats(D) {
  const cs = (D.curses || []).filter(c => c.type !== 'note');
  return D.groups.map(g => {
    const R = (g.recap || []).filter(r => r.pts !== null && r.pts !== undefined), ok = R.filter(r => r.pts > 0), times = ok.map(r => r.el).filter(x => x != null);
    const sent = cs.filter(c => !c.zeus && c.from === g.gid && c.kind !== 'boon'), recv = cs.filter(c => c.to === g.gid && c.kind !== 'boon');
    const bGive = cs.filter(c => c.kind === 'boon' && c.from === g.gid), bGet = cs.filter(c => c.kind === 'boon' && c.to === g.gid);
    const zeusC = cs.filter(c => c.zeus && c.to === g.gid), zeusA = (D.adj || []).filter(a => a.gid === g.gid);
    const log = g.log || [], blocked = log.filter(l => /Égide|Miroir/.test(l.text) && l.kind === 'recv').length;
    return { g, R, ok, sent, recv, bGive, bGet, zeusC, zeusA, blocked,
      avg: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null,
      stars: R.filter(r => r.bonus).length, jokers: R.filter(r => r.via === 'joker').length, fails: R.filter(r => r.pts === 0).length,
      errs: R.reduce((a, r) => a + (r.err || 0), 0), ariane: (g.abandon || []).length,
      finale: g.final && g.final.sent ? g.final.score : null };
  }).sort((a, b) => (b.g.gloire || 0) - (a.g.gloire || 0) || b.g.found - a.g.found);
}
function bilanHtml(D, code, savedAt) {
  const S = bilanStats(D), q = id => QUIZ.find(x => x.id === id) || { titre: '?', salle: '' };
  const allC = (D.curses || []).filter(c => c.type !== 'note');
  const head = `<section class="card bilan-head"><div class="top"><h2>Bilan de la partie ${esc(code)}</h2><span class="no-print"><button class="btn ghost sm" id="bprint">Imprimer / PDF</button> <button class="btn ghost sm" id="bcsv">Télécharger (tableur)</button></span></div>
    <p class="small muted">${D.meta && D.meta.created ? 'Partie créée le ' + dateFr(D.meta.created) + '. ' : ''}${savedAt ? 'Copie enregistrée sur cet appareil le ' + dateFr(savedAt) + '.' : 'Données en direct, mises à jour toutes les 3 secondes.'}
    ${S.length} groupes · ${allC.filter(c => !c.zeus && c.kind !== 'boon').length} malédictions lancées entre groupes · ${allC.filter(c => c.kind === 'boon').length} bienfaits · ${allC.filter(c => c.zeus).length + (D.adj || []).length} interventions de Zeus.</p></section>`;
  const table = `<section class="card"><h3>Vue d'ensemble</h3><div class="tblwrap"><table class="btab"><thead><tr><th>#</th><th>Groupe</th><th>Gloire</th><th>Trésors</th><th>Ratées</th><th>Temps moyen</th><th>Erreurs</th><th>Joker</th><th>★ Précis</th><th>Fil d'Ariane</th><th>Malédictions lancées / reçues</th><th>Bienfaits donnés / reçus</th><th>Zeus</th><th>Finale</th><th>S restants</th></tr></thead><tbody>
    ${S.map((x, i) => `<tr><td>${i + 1}</td><td><b>${esc(x.g.name)}</b><br><span class="small muted">${esc((x.g.players || []).join(', '))}</span></td><td><b>${x.g.gloire || 0}</b></td><td>${x.g.found}</td><td>${x.fails}</td><td>${msec(x.avg)}</td><td>${x.errs}</td><td>${x.jokers}</td><td>${x.stars}</td><td>${x.ariane}</td><td>${x.sent.length} / ${x.recv.length}</td><td>${x.bGive.length} / ${x.bGet.length}</td><td>${x.zeusC.length + x.zeusA.length}</td><td>${x.finale == null ? '—' : '+' + x.finale}</td><td>${x.g.sesterces}</td></tr>`).join('')}
    </tbody></table></div><p class="small muted">Temps moyen : sur les énigmes réussies (5 min au maximum). ★ Précis : réponses qui ont décroché le bonus de précision. Zeus : malédictions et ajustements de gloire ou de sesterces.</p></section>`;
  const cards = S.map((x, i) => {
    const zeusLines = [...x.zeusC.map(c => ({ t: c.ts, txt: `Malédiction : ${cName(c)}${c.reason ? ` — motif : ${c.reason}` : ''}` })), ...x.zeusA.map(a => ({ t: a.ts || a.id, txt: `${a.amount > 0 ? '+' : ''}${a.amount} ${a.kind === 'gloire' ? 'gloire' : 'sesterces'} — ${a.reason || ''}` }))].sort((a, b) => (a.t > b.t ? 1 : -1));
    const msgs = x.sent.filter(c => c.msg);
    return `<section class="card bilan-g"><div class="top"><h3>${i + 1}. ${esc(x.g.name)}</h3><span class="small muted">${esc((x.g.players || []).join(', '))}</span></div>
      <table class="btab small"><thead><tr><th>N°</th><th>Œuvre</th><th>Résultat</th><th>Temps</th><th>Erreurs</th><th>Gloire</th></tr></thead><tbody>
      ${x.g.recap && x.g.recap.length ? x.g.recap.map((r, k) => { const o = q(r.id); return `<tr><td>${k + 1}</td><td>${esc(o.titre)}<br><span class="muted">${esc(o.salle)}${r.ariane ? ' · reçue par le Fil d\'Ariane' : ''}</span></td><td>${r.pts == null ? '<span class="muted">pas faite</span>' : r.pts === 0 ? '<b style="color:var(--curse)">ratée</b>' : r.via === 'joker' ? 'trouvée au joker' : 'trouvée'}</td><td>${msec(r.el)}</td><td>${r.err || 0}</td><td>${r.pts ? `+${r.pts + (r.bonus || 0)}${r.bonus ? ' ★' : ''}` : '—'}</td></tr>` }).join('') : '<tr><td colspan="6" class="muted">Pas encore de données (le groupe n\'a pas synchronisé depuis la mise à jour).</td></tr>'}
      ${x.finale != null ? `<tr><td>9</td><td>Épreuve finale : ${esc(FINALE.titre)}</td><td>terminée</td><td>—</td><td>—</td><td>+${x.finale}</td></tr>` : ''}
      </tbody></table>
      ${(x.g.abandon || []).length ? `<p class="small"><b>Énigmes abandonnées avec le Fil d'Ariane :</b> ${x.g.abandon.map(id => esc(q(id).titre)).join(', ')}</p>` : ''}
      <div class="bcols">
        <div><b class="small">Malédictions lancées (${x.sent.length})</b>${x.sent.length ? `<ul class="small">${x.sent.slice().reverse().map(c => `<li>${hm(c.ts)} · ${esc(cName(c))} → ${esc(c.toName)}${c.msg ? ` <i>« ${esc(c.msg)} »</i>` : ''}</li>`).join('')}</ul>` : '<p class="small muted">Aucune.</p>'}</div>
        <div><b class="small">Malédictions reçues (${x.recv.length}${x.blocked ? `, dont ${x.blocked} arrêtée${x.blocked > 1 ? 's' : ''} par une protection` : ''})</b>${x.recv.length ? `<ul class="small">${x.recv.slice().reverse().map(c => `<li>${hm(c.ts)} · ${esc(cName(c))} de ${c.zeus ? 'Zeus' : esc(c.fromName)}${c.reflected ? ' (renvoyée par un Miroir)' : ''}</li>`).join('')}</ul>` : '<p class="small muted">Aucune.</p>'}</div>
        <div><b class="small">Bienfaits</b>${x.bGive.length + x.bGet.length ? `<ul class="small">${x.bGive.slice().reverse().map(c => `<li>donné : ${esc(cName(c))} → ${esc(c.toName)}</li>`).join('')}${x.bGet.slice().reverse().map(c => `<li>reçu : ${esc(cName(c))} de ${esc(c.fromName)}</li>`).join('')}</ul>` : '<p class="small muted">Aucun.</p>'}</div>
        <div><b class="small">Zeus</b>${zeusLines.length ? `<ul class="small">${zeusLines.map(z => `<li>${esc(z.txt)}</li>`).join('')}</ul>` : '<p class="small muted">Aucune intervention.</p>'}</div>
      </div>
      ${msgs.length ? `<p class="small"><b>Messages envoyés avec leurs malédictions :</b> ${msgs.map(c => `« ${esc(c.msg)} »`).join(' · ')}</p>` : ''}
      <details class="no-print"><summary class="small">Journal complet du groupe</summary><ul class="small">${(x.g.log || []).map(l => `<li>${hm(l.t)} · ${esc(l.text)}</li>`).join('')}</ul></details>
    </section>`;
  }).join('');
  return head + table + cards;
}
function bilanCsv(D, code) {
  const S = bilanStats(D), q = id => QUIZ.find(x => x.id === id) || { titre: '?' }, cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Partie', 'Rang', 'Groupe', 'Joueurs', 'Gloire', 'Trésors', 'Ratées', 'Temps moyen', 'Erreurs', 'Joker', 'Précis', "Fil d'Ariane", 'Malédictions lancées', 'Malédictions reçues', 'Bienfaits donnés', 'Bienfaits reçus', 'Interventions de Zeus', 'Finale', 'Sesterces restants']];
  S.forEach((x, i) => rows.push([code, i + 1, x.g.name, (x.g.players || []).join(', '), x.g.gloire || 0, x.g.found, x.fails, msec(x.avg), x.errs, x.jokers, x.stars, x.ariane, x.sent.length, x.recv.length, x.bGive.length, x.bGet.length, x.zeusC.length + x.zeusA.length, x.finale ?? '', x.g.sesterces]));
  rows.push([]); rows.push(['Partie', 'Groupe', 'N°', 'Œuvre', 'Résultat', 'Temps', 'Erreurs', 'Gloire', 'Bonus précision', "Fil d'Ariane"]);
  S.forEach(x => (x.g.recap || []).forEach((r, k) => rows.push([code, x.g.name, k + 1, q(r.id).titre, r.pts == null ? 'pas faite' : r.pts === 0 ? 'ratée' : r.via === 'joker' ? 'joker' : 'trouvée', msec(r.el), r.err || 0, r.pts ? r.pts + (r.bonus || 0) : 0, r.bonus ? 'oui' : '', r.ariane ? 'oui' : ''])));
  rows.push([]); rows.push(['Partie', 'Heure', 'De', 'À', 'Malédiction ou bienfait', 'Message', 'Motif de Zeus']);
  (D.curses || []).filter(c => c.type !== 'note').slice().reverse().forEach(c => rows.push([code, hm(c.ts), c.zeus ? 'Zeus' : c.fromName, c.toName, cName(c), c.msg || '', c.reason || '']));
  const blob = new Blob(['﻿' + rows.map(r => r.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `bilan-thesaurus-${code}.csv`; document.body.appendChild(a); a.click(); a.remove();
}
function bindBilan(D, code) {
  const p = $('#bprint'); if (p) p.onclick = () => window.print();
  const c = $('#bcsv'); if (c) c.onclick = () => bilanCsv(D, code);
}
async function drawBilan() {
  const t = $('#tab'); if (!t) return;
  if (!BD) { t.innerHTML = '<section class="card"><p class="muted">Chargement…</p></section>'; return }
  const open = t.querySelector('details[open]') ? [...t.querySelectorAll('details')].map(d => d.open) : null;
  t.innerHTML = bilanHtml(BD, P.code); bindBilan(BD, P.code);
  if (open) t.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true });
}
function showSaved(code) {
  const h = hist()[code]; if (!h) return;
  const a = $('#app'); a.innerHTML = `<header class="no-print"><div class="eyebrow">Espace enseignant · bilan enregistré</div><h1>Thesaurus Genavensis</h1><button class="btn ghost sm" id="bback">← Retour</button></header><div id="tab"></div>`;
  $('#tab').innerHTML = bilanHtml(h.data, code, h.saved); bindBilan(h.data, code); $('#bback').onclick = () => render(); window.scrollTo(0, 0);
}

async function poll() {
  if (!P || !['live', 'bilan'].includes(TAB)) return;
  try { BD = await api('prof/board', { ...auth(), full: true }); keepBilan(P.code, BD); if (TAB === 'live') fillLive(); else drawBilan() }
  catch (x) { if (x.status === 404 || x.status === 403) { toast('Partie introuvable : elle a peut-être été effacée.'); ls(PKEY, null); P = null; render() } }
}
setInterval(poll, 3000);

/* ---- repérage ---- */
let REP = ls(RKEY) || {};
function drawRep() {
  const v = Object.values(REP), ok = v.filter(x => x.s === 'ok').length, ko = v.filter(x => x.s === 'ko').length, gone = v.filter(x => x.s === 'gone').length;
  $('#tab').innerHTML = `<section class="card"><h2>Mode repérage</h2>
   <p class="small muted">Passez devant chaque œuvre, testez une réponse comme un élève, puis marquez la question. Les notes restent sur cet appareil. À la fin, copiez le rapport et collez-le dans la conversation avec Claude.</p>
   <p class="small"><b>${ok}</b> validées · <b>${ko}</b> à corriger · <b>${gone}</b> introuvables · <b>${QUIZ.length - ok - ko - gone}</b> à voir</p>
   <button class="btn gold" id="copyrep">Copier le rapport</button><textarea id="reptxt" hidden readonly></textarea></section>
  ${ZONES.map(z => `<section class="card"><div class="zone">${esc(ZLAB[z])}</div>${QUIZ.filter(q => q.zone === z && q.id !== FINALE.qid).map(q => { const r = REP[q.id] || {}; return `
   <div class="rep" data-id="${q.id}"><div><b>${esc(q.titre)}</b> <span class="muted small">inv. ${esc(q.inv)}${q.video ? ' · énigme vidéo n° ' + q.video.match(/\d+/)[0] : ''}</span></div>
    <div class="small">${esc(q.question)}</div><div class="acc">Accepté : ${q.acc.map(esc).join(' · ')} — joker : ${esc(q.bonne)}</div>
    <input type="text" class="tst" placeholder="Tester une réponse" autocomplete="off"><span class="test small"></span>
    <div class="status">${[['ok', 'Validée'], ['ko', 'À corriger'], ['gone', 'Introuvable']].map(([s, l]) => `<button data-s="${s}" aria-pressed="${r.s === s}">${l}</button>`).join('')}</div>
    <textarea class="note" placeholder="Note : vraie réponse, détail, emplacement…">${esc(r.n || '')}</textarea></div>` }).join('')}</section>`).join('')}`;
  document.querySelectorAll('.rep').forEach(box => { const id = box.dataset.id, q = QUIZ.find(x => x.id === +id);
    box.querySelector('.tst').oninput = e => { const o = box.querySelector('.test'); if (!e.target.value.trim()) { o.textContent = ''; return } const y = check(e.target.value, q); o.textContent = y ? ' acceptée' : ' refusée'; o.className = 'test small ' + (y ? 'y' : 'n') };
    box.querySelectorAll('.status button').forEach(b => b.onclick = () => { REP[id] = REP[id] || {}; REP[id].s = REP[id].s === b.dataset.s ? null : b.dataset.s; ls(RKEY, REP); box.querySelectorAll('.status button').forEach(x => x.setAttribute('aria-pressed', x.dataset.s === REP[id].s)) });
    box.querySelector('.note').onchange = e => { REP[id] = REP[id] || {}; REP[id].n = e.target.value.trim(); ls(RKEY, REP) }; });
  $('#copyrep').onclick = () => { const L = ['Repérage Thesaurus Genavensis — ' + new Date().toLocaleDateString('fr-CH')];
    ZONES.forEach(z => QUIZ.filter(q => q.zone === z && q.id !== FINALE.qid).forEach(q => { const r = REP[q.id]; if (!r || (!r.s && !r.n)) return; L.push(`[${{ ok: 'OK', ko: 'À CORRIGER', gone: 'INTROUVABLE' }[r.s] || 'NOTE'}] #${q.id} ${q.titre} (inv. ${q.inv}, ${q.salle})${r.n ? ' — ' + r.n : ''}`) }));
    const vus = new Set(Object.keys(REP).filter(k => REP[k].s)), rest = QUIZ.filter(q => !vus.has(String(q.id))); if (rest.length) L.push('Non vérifiées : ' + rest.map(q => '#' + q.id).join(', '));
    const txt = L.join('\n'), ta = $('#reptxt');
    navigator.clipboard.writeText(txt).then(() => toast('Rapport copié.'), () => { ta.hidden = false; ta.value = txt; ta.style.minHeight = '160px'; ta.select(); toast('Copiez le texte sélectionné.') }) };
}
function drawSol() {
  $('#tab').innerHTML = `<section class="card"><div class="zone">Épreuve finale · ${esc(FINALE.salle)}</div><div class="rep"><div><b>${esc(FINALE.titre)}</b> <span class="muted small">${esc(FINALE.artiste)} · inv. ${esc(FINALE.inv)}</span></div>
    ${FINALE.mcq.map((m, i) => `<p class="small" style="margin:.4em 0 0"><b>${i + 1}.</b> ${esc(m.q)}<br>→ <b>${esc(m.ok)}</b>. ${esc(m.expl)}</p>`).join('')}
    <p class="small muted" style="margin:.4em 0 0">Chaque question vaut ${FINALE.ptsQcm} gloire (la finale ${FINALE.ptsFinal}) ; la réponse la plus précise ajoute ${window.TG.PRECIS} gloire et ${window.TG.PRECIS} sesterces. Réponses acceptables mais moins précises : ${FINALE.mcq.map((m, i) => `${i + 1}. ${m.also.map(esc).join(' / ')}`).join(' · ')}.</p></div></section>` + ZONES.map(z => `<section class="card"><div class="zone">${esc(ZLAB[z])}</div>${QUIZ.filter(q => q.zone === z && q.id !== FINALE.qid).map(q => `<div class="rep"${q.off ? ' style="opacity:.5"' : ''}><div><b>${esc(q.titre)}</b> <span class="muted small">inv. ${esc(q.inv)}${q.off ? (q.draft ? ' · à valider, pas encore dans le tirage' : ' · retirée du tirage') : ''}</span></div><div class="small">${esc(q.question)} → <b>${esc(q.bonne)}</b>${q.top ? ` <span class="muted">(bonus ★ : ${esc(q.topLabel)})</span>` : ''}</div></div>`).join('')}</section>`).join('');
}
render(); if (P) poll();
})();

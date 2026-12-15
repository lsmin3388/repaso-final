/* Repaso 기말 — 교재 연습문제·족보 문제를 원문 그대로 푸는 앱. 콘텐츠는 data/bundle.js (window.REPASO_DATA).
   기록·설정은 localStorage 에만. 화면: #/ (코스) → #/s/<set> (경로) → #/s/<set>/<node> (레슨) */
'use strict';
(() => {
const SETS = (window.REPASO_DATA && window.REPASO_DATA.sets) || [];
const SET = Object.fromEntries(SETS.map(s => [s.id, s]));

/* ---------- utils ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const escBr = s => esc(s).replace(/\n/g, '<br>');
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
let toastT;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

/* ---------- text & grading ---------- */
const stripAcc = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
function norm(s, strict = O.accent){
  const x = String(s).toLowerCase().normalize('NFC').replace(/[¿¡?!.,;:…"'«»()–—\-]/g, ' ').replace(/\s+/g, ' ').trim();
  return strict ? x : stripAcc(x).replace(/ñ/g, 'n');
}
const alts = slot => Array.isArray(slot) ? slot : [slot];
const BL = '___';
const isBlank = it => it.q.includes(BL);
const fillBlanks = it => it.q.split(BL).map((p, i, arr) => i < arr.length - 1 ? p + alts(it.a[i])[0] : p).join('');

/* ---------- options & progress ---------- */
const K = { opts: 'repaso-final.v1.opts', prog: 'repaso-final.v1.progress' };
const DEF = { len: 10, accent: false, sound: true, speak: true, theme: 'auto', goal: 20, order: 'book' };
const O = Object.assign({}, DEF, lsGet(K.opts, {}));
const saveOpts = () => lsSet(K.opts, O);
const P = Object.assign({ items: {}, days: {}, xp: 0 }, lsGet(K.prog, {}));
const saveProg = () => lsSet(K.prog, P);
const setStats = id => (P.items[id] = P.items[id] || {});

function applyTheme(){ if (O.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = O.theme; }
applyTheme();

function streak(){
  let n = 0; const d = new Date();
  if (!P.days[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (P.days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
const todayXp = () => P.days[dayKey()] || 0;

/* ---------- per-set derived data ---------- */
function prep(set){
  if (set._p) return set._p;
  const item = new Map(set.items.map(it => [it.id, it]));
  const group = new Map(set.groups.map(g => [g.id, g]));
  const sections = [];
  const nodes = set.groups.map(g => {
    const its = set.items.filter(it => it.group === g.id);
    const stars = its.filter(it => it.star).length;
    return { id: 'g-' + g.id, title: g.name, sub: `${its.length}문제${stars ? ` · ⭐${stars}` : ''}`, icon: 'chat', group: g, book: true, items: its.map(it => it.id) };
  }).filter(n => n.items.length);
  nodes.forEach(n => { // 연속된 같은 unit 을 한 구역으로
    const t = n.group.unit || '문제 풀기', last = sections[sections.length - 1];
    if (last && last.title === t) last.nodes.push(n); else sections.push({ title: t, nodes: [n] });
  });
  const all = set.items.map(it => it.id);
  const star = set.items.filter(it => it.star).map(it => it.id);
  const rev = [];
  if (star.length && star.length < all.length) rev.push({ id: 'star', title: '⭐ 족보 적중 문항', sub: `시험에 나온 ${star.length}문제`, icon: 'star', items: star });
  rev.push({ id: 'all', title: '전체 섞어 풀기', sub: '약한 문제 위주로', icon: 'star', items: all });
  rev.push({ id: 'miss', title: '틀린 문제', sub: '아직 못 외운 것만', icon: 'target', items: null });
  sections.push({ title: '복습', nodes: rev });
  const nodeById = new Map(sections.flatMap(s => s.nodes).map(n => [n.id, n]));
  return set._p = { item, group, sections, nodeById, all };
}
const mastered = r => r && r.s >= 2;
function missedKeys(set){ const st = setStats(set.id); return prep(set).all.filter(k => st[k] && st[k].w > 0 && !mastered(st[k])); }
function nodeKeys(set, node){ return node.id === 'miss' ? missedKeys(set) : node.items; }
function nodeProgress(set, node){
  const st = setStats(set.id); const keys = nodeKeys(set, node);
  if (!keys.length) return { pct: node.id === 'miss' ? 100 : 0, seen: false, n: 0 };
  const m = keys.filter(k => mastered(st[k])).length;
  return { pct: Math.round(m / keys.length * 100), seen: keys.some(k => st[k]), n: keys.length };
}
function setProgress(set){ const st = setStats(set.id); const all = prep(set).all; return { m: all.filter(k => mastered(st[k])).length, n: all.length }; }

/* ---------- lesson generation ---------- */
function weight(r){
  if (!r) return 2;
  let x = 1 + r.w * 1.2 - r.r * 0.25;
  if (r.s === 0 && r.w > 0) x += 1;
  if (mastered(r)) x *= 0.4;
  return Math.max(0.2, x);
}
function sample(keys, n, wf){
  const out = []; let pool = keys.slice();
  while (out.length < n && pool.length) {
    const w = pool.map(wf); let x = Math.random() * w.reduce((a, b) => a + b, 0), i = 0;
    for (; i < pool.length - 1; i++) { x -= w[i]; if (x <= 0) break; }
    out.push(pool[i]); pool.splice(i, 1);
  }
  return out;
}
function makeLesson(set, node){
  const keys = nodeKeys(set, node);
  if (!keys.length) return null;
  const st = setStats(set.id);
  // 문제 번호 노드: 한 문제(번호)의 소문항 전체를 푼다. 복습 노드: 약한 문제 위주로 O.len 개
  const picks = node.book ? (O.order === 'book' ? keys.slice() : shuffle(keys)) : sample(keys, Math.min(O.len, keys.length), k => weight(st[k]));
  return {
    setId: set.id, nodeId: node.id, queue: picks.map(key => ({ key })),
    i: 0, ok: 0, bad: 0, combo: 0, best: 0, retried: new Set(), missed: [], start: Date.now(), q: null, done: false,
  };
}

/* ---------- question ---------- */
function buildQ(set, spec){
  const it = prep(set).item.get(spec.key);
  const q = { ...spec, item: it, group: prep(set).group.get(it.group), blank: isBlank(it), answered: false };
  q.values = it.a.map(() => ''); q.results = it.a.map(() => null);
  return q;
}
/* ---------- hint (set.hints: true 인 세트만) ----------
   작성형: 정답 단어를 섞은 타일을 눌러 문장을 만든다. 빈칸형·한 단어 답: 오답 보기를 섞어 고른다 */
const words = s => s.replace(/[¿¡?!.,;:…"«»()]/g, ' ').split(/\s+/).filter(Boolean);
function distractors(set, it, n){
  const ok = new Set(it.a.flatMap(alts).map(a => norm(a, false))), seen = new Set(), out = [];
  const same = set.items.filter(x => x.group === it.group), rest = set.items.filter(x => x.group !== it.group && isBlank(x) === isBlank(it));
  for (const x of [...shuffle(same), ...shuffle(rest)]) for (const slot of x.a) {
    const a = alts(slot)[0], k = norm(a, false);
    if (out.length >= n) return out;
    if (ok.has(k) || seen.has(k) || words(a).length > 3) continue;
    seen.add(k); out.push(words(a).join(' '));
  }
  return out;
}
function openHint(set, q){
  const tiles = ts => shuffle(ts).map((t, k) => ({ t, k }));
  if (!q.pools) {
    const it = q.item;
    if (q.blank) q.pools = [tiles([...it.a.map(s => alts(s)[0]), ...distractors(set, it, 3)])];
    else q.pools = it.a.map(s => { const w = words(alts(s)[0]); return tiles(w.length > 1 ? w : [...w, ...distractors(set, it, 3)]); });
  }
  q.placed = q.item.a.map(() => q.blank ? null : []);
  q.values = q.item.a.map(() => '');
  q.hint = q.hinted = true;
}
function tapTile(q, pi, k){
  const t = q.pools[pi].find(x => x.k === k).t;
  if (q.blank) {
    const at = q.placed.indexOf(k);
    if (at >= 0) { q.placed[at] = null; q.values[at] = ''; return; }
    let i = q.values.findIndex(v => !v.trim()); if (i < 0) i = q.values.length - 1;
    q.placed[i] = k; q.values[i] = t;
  } else {
    const pl = q.placed[pi], at = pl.indexOf(k);
    if (at >= 0) pl.splice(at, 1); else pl.push(k);
    q.values[pi] = pl.map(x => q.pools[pi].find(y => y.k === x).t).join(' ');
  }
  if (O.speak) speak(t);
}
const tileBtn = (pi, x, cls = '') => `<button class="tile es ${cls}" data-act="tile" data-p="${pi}" data-k="${x.k}">${esc(x.t)}</button>`;
const hintBtn = (set, q) => !set.hints || q.answered ? '' : q.hint
  ? `<button class="hint-btn on" data-act="hint-off">직접 쓰기</button>`
  : `<button class="hint-btn" data-act="hint">💡 힌트 · 단어 눌러서 ${q.blank ? '채우기' : '만들기'}</button>`;

const canCheck = q => q && !q.answered && q.values.some(v => v.trim());
// 작성형 오답: 가장 가까운 정답과 단어별로 비교 → [{t:'same'|'add'|'del', w}] (add = 빠뜨린 말, del = 잘못 쓴 말)
function diffWords(mine, ans){
  const a = words(mine), b = words(ans), n = a.length, m = b.length, eq = (i, j) => norm(a[i]) === norm(b[j]);
  const D = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) D[i][j] = eq(i, j) ? D[i + 1][j + 1] + 1 : Math.max(D[i + 1][j], D[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && eq(i, j)) { out.push({ t: 'same', w: b[j] }); i++; j++; }
    else if (i < n && (j >= m || D[i + 1][j] >= D[i][j + 1])) out.push({ t: 'del', w: a[i++] });
    else out.push({ t: 'add', w: b[j++] });
  }
  return { ops: out, same: D[0][0], cost: n + m - 2 * D[0][0], n, m };
}
function diffHtml(q){
  if (q.blank || q.ok || q.skipped) return '';
  const A = q.item.a, hit = v => A.findIndex(slot => alts(slot).some(a => norm(a) === norm(v)));
  const done = new Set(q.values.filter((v, i) => q.results[i]).map(hit));
  return q.values.map((v, i) => {
    if (q.results[i]) return '';
    const label = A.length > 1 ? `답 ${i + 1}: ` : '';
    if (!v.trim()) return `<p>${label}아직 쓰지 않았어요.</p>`;
    if (A.length > 1 && done.has(hit(v))) return `<p>${label}같은 답을 두 번 썼어요. 다른 표현도 써야 해요.</p>`;
    const d = A.flatMap((slot, k) => done.has(k) ? [] : alts(slot)).map(a => diffWords(v, a)).sort((x, y) => x.cost - y.cost)[0];
    if (!d || d.same * 2 < d.m) return ''; // 절반도 안 맞으면 비교가 오히려 헷갈린다
    const key = w => norm(w), adds = [], dels = [], subs = [];
    for (let k = 0; k < d.ops.length;) { // 붙어 있는 del·add 묶음 = 고칠 말
      if (d.ops[k].t === 'same') { k++; continue; }
      const de = [], ad = [];
      for (; k < d.ops.length && d.ops[k].t !== 'same'; k++) (d.ops[k].t === 'del' ? de : ad).push(d.ops[k].w);
      if (de.length && ad.length) subs.push([de.join(' '), ad.join(' ')]); else if (ad.length) adds.push(ad.join(' ')); else dels.push(de.join(' '));
    }
    const bag = t => d.ops.filter(o => o.t === t).map(o => key(o.w)).sort().join(' ');
    const msg = bag('add') === bag('del') ? ['단어는 다 맞았고 순서만 달라요.'] : [
      adds.length && `빠진 말: <b>${adds.map(esc).join(', ')}</b>`, dels.length && `빼야 할 말: <b>${dels.map(esc).join(', ')}</b>`,
      subs.length && `고칠 말: <b>${subs.map(([x, y]) => `${esc(x)} → ${esc(y)}`).join(', ')}</b>`].filter(Boolean);
    return `<p>${label}${msg.join(' · ')}</p><p class="es dline">${d.ops.map(o => o.t === 'same' ? esc(o.w) : o.t === 'add' ? `<ins>${esc(o.w)}</ins>` : `<del>${esc(o.w)}</del>`).join(' ')}</p>`;
  }).join('');
}
// 정답이지만 악센트가 빠진 답이 있으면 알려 준다 (시험에서는 감점)
const accentMissed = q => q.ok && !q.skipped && !q.overridden && q.values.some(v => !q.item.a.flatMap(alts).some(a => norm(a, true) === norm(v, true)));
function grade(q){
  const A = q.item.a;
  if (q.blank) {
    q.results = A.map((slot, i) => alts(slot).some(a => norm(a) === norm(q.values[i] || '')));
  } else {
    // 작성형: 입력 순서와 상관없이 각 칸이 서로 다른 정답 칸 하나와 맞으면 정답
    const used = new Set();
    q.results = q.values.map(v => {
      const nv = norm(v);
      const j = A.findIndex((slot, k) => !used.has(k) && alts(slot).some(a => norm(a) === nv));
      if (j < 0 || !nv) return false;
      used.add(j); return true;
    });
  }
  return q.results.every(Boolean);
}

/* ---------- sound & speech ---------- */
let actx;
function beep(ok){
  if (!O.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = ok ? [[660, 0], [880, 0.09]] : [[220, 0], [180, 0.12]];
    notes.forEach(([f, t]) => {
      const o = actx.createOscillator(), g = actx.createGain(), s = actx.currentTime + t;
      o.type = ok ? 'sine' : 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.18, s + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.18);
      o.connect(g).connect(actx.destination); o.start(s); o.stop(s + 0.2);
    });
  } catch {}
}
let esVoice = null;
function loadVoice(){
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  esVoice = vs.find(v => /^es[-_]ES/i.test(v.lang)) || vs.find(v => /^es/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { loadVoice(); speechSynthesis.addEventListener?.('voiceschanged', loadVoice); }
function speak(text){
  if (!('speechSynthesis' in window) || !text) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = esVoice ? esVoice.lang : 'es-ES'; if (esVoice) u.voice = esVoice; u.rate = 0.9;
    speechSynthesis.speak(u);
  } catch {}
}
const canSpeak = 'speechSynthesis' in window;
const answerSpeech = it => isBlank(it) ? fillBlanks(it) : it.a.map(s => alts(s)[0]).join(' ');

/* ---------- icons & mascot ---------- */
const ICONS = {
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  back: '<path d="M15 18 9 12l6-6"/>',
  fire: '<path fill="currentColor" stroke="none" d="M12 2c1.2 3.6 5.5 5.6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1.1-4.1 2.3-5.2.3 1.8 1 2.9 2.2 3.4C10.6 8 11 5 12 2z"/>',
  bolt: '<path fill="currentColor" stroke="none" d="M13.5 2 4 14h7l-1.5 8L19 10h-7z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  speaker: '<path fill="currentColor" stroke="none" d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.3A8.4 8.4 0 1 1 21 11.5z"/>',
  star: '<path fill="currentColor" stroke="none" d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  check: '<path d="M5 12.5 10 17.5 19 7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
const ic = (n, s = 24, sw = 2.6) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
function mascot(mood = 'happy', cls = 'mascot'){
  const rays = Array.from({ length: 8 }, (_, i) => `<rect x="46" y="4" width="8" height="16" rx="4" fill="#FF9600" transform="rotate(${i * 45} 50 50)"/>`).join('');
  const mouth = mood === 'sad' ? '<path d="M40 66q10-7 20 0" stroke="#7A4A00" stroke-width="4" fill="none" stroke-linecap="round"/>'
    : '<path d="M38 60q12 12 24 0" stroke="#7A4A00" stroke-width="4" fill="#fff" stroke-linecap="round" stroke-linejoin="round"/>';
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><g class="bob">${rays}
    <circle cx="50" cy="52" r="31" fill="#FFC800"/><path d="M19 52a31 31 0 0 0 62 0 31 26 0 0 1-62 0z" fill="#E5A400" opacity=".55"/>
    <ellipse cx="39" cy="46" rx="6" ry="7.5" fill="#fff"/><ellipse cx="61" cy="46" rx="6" ry="7.5" fill="#fff"/>
    <circle cx="40" cy="47.5" r="3.6" fill="#3C3C3C"/><circle cx="62" cy="47.5" r="3.6" fill="#3C3C3C"/>
    <circle cx="31" cy="58" r="4" fill="#FF86D0" opacity=".6"/><circle cx="69" cy="58" r="4" fill="#FF86D0" opacity=".6"/>${mouth}</g></svg>`;
}

/* ---------- routing ---------- */
let L = null;      // 진행 중인 레슨
let sheet = null;  // 열린 시트
function parse(){
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent).filter(Boolean);
  if (parts[0] === 's' && SET[parts[1]]) return { view: parts[2] ? 'lesson' : 'path', set: SET[parts[1]], nodeId: parts[2] };
  return { view: 'home' };
}
const go = h => { if (location.hash !== h) location.hash = h; else render(); };
window.addEventListener('hashchange', () => { sheet = null; render(); window.scrollTo(0, 0); });

/* ---------- render ---------- */
function render(){
  const r = parse();
  if (r.view === 'lesson') {
    const node = prep(r.set).nodeById.get(r.nodeId);
    if (!node) return go('#/s/' + r.set.id);
    if (!L || L.setId !== r.set.id || L.nodeId !== node.id) {
      L = makeLesson(r.set, node);
      if (!L) { toast('지금은 풀 문제가 없어요'); return go('#/s/' + r.set.id); }
    }
    renderLesson(r.set);
  } else {
    L = null;
    if (r.view === 'path') renderPath(r.set); else renderHome();
  }
  renderSheet();
}

function topStats(){
  const s = streak();
  return `<span class="stat fire ${s ? '' : 'off'}" title="연속 학습일">${ic('fire', 22)}${s}</span>
    <span class="stat xp" title="총 XP">${ic('bolt', 22)}${P.xp}</span>
    <button class="icon-btn" data-act="settings" aria-label="설정">${ic('gear', 22, 2.2)}</button>`;
}

function renderHome(){
  const tx = todayXp(), goalPct = Math.min(100, Math.round(tx / O.goal * 100));
  const greet = tx >= O.goal ? '오늘 목표 달성! ¡Muy bien!' : tx ? '좋아요, 조금만 더 풀어볼까요?' : '교재 문제 그대로, 오늘도 한 세트!';
  $('#app').innerHTML = `
  <header class="top"><div class="top-in">
    <a class="brand" href="#/"><span class="logo">¡R</span>Repaso <small class="brand-sub">기말</small></a><span class="spacer"></span>${topStats()}
  </div></header>
  <main class="wrap">
    <section class="hello">${mascot()}<div style="flex:1;min-width:0">
      <h1>¡Hola!</h1><p>${greet}</p>
      <div class="goal" role="progressbar" aria-valuenow="${tx}" aria-valuemax="${O.goal}" aria-label="오늘 목표"><i style="width:${goalPct}%"></i></div>
      <p style="margin-top:4px;font-size:.8rem;font-weight:700">오늘 ${tx} / ${O.goal} XP</p>
    </div></section>
    <h2 class="h2">코스</h2>
    ${SETS.length ? `<div class="courses">${SETS.map(courseCard).join('')}</div>`
      : `<div class="empty">아직 문제 세트가 없어요.<br><small>data/sets 에 JSON 을 추가하고 <code>node scripts/build.js</code> 를 실행하세요.</small></div>`}
  </main>`;
}
function courseCard(set){
  const { m, n } = setProgress(set);
  const stars = set.items.filter(it => it.star).length;
  return `<a class="course" href="#/s/${encodeURIComponent(set.id)}" data-color="${esc(set.color)}">
    <span class="ic" aria-hidden="true">${esc(set.icon || '📘')}</span>
    <span class="meta"><h3>${esc(set.title)}</h3>
      <p>${esc(set.description)}</p>
      <span class="bar"><i style="width:${n ? m / n * 100 : 0}%"></i></span>
      <span class="nums">${m} / ${n} 익힘 · 문제 ${set.items.length}${stars ? ` · ⭐ 족보 ${stars}` : ''}</span></span>
  </a>`;
}

function renderPath(set){
  const p = prep(set); let k = 0;
  const xs = [0, 44, 66, 44, 0, -44, -66, -44];
  const rec = p.sections.flatMap(s => s.nodes).find(n => n.id !== 'miss' && nodeProgress(set, n).pct < 100);
  $('#app').innerHTML = `
  <header class="top"><div class="top-in">
    <a class="back" href="#/" aria-label="코스 목록">${ic('back', 24, 3)}</a>
    <span class="top-title">${esc(set.icon)} ${esc(set.title)}</span><span class="spacer"></span>${topStats()}
  </div></header>
  <main class="wrap" data-color="${esc(set.color)}">
    ${p.sections.map((sec, si) => `
      <div class="unit"><small>유닛 ${si + 1}</small><b>${esc(sec.title)}</b></div>
      <div class="path">${sec.nodes.map(node => {
        const pr = nodeProgress(set, node); const x = xs[k++ % xs.length];
        const done = pr.pct >= 100 && pr.n > 0;
        const cur = rec && rec.id === node.id;
        const cls = done ? 'done' : pr.seen || cur ? '' : 'fresh';
        const icon = done ? 'check' : node.icon;
        const sub = node.id === 'miss' ? (pr.n ? `${pr.n}개 남음` : '없음') : node.sub;
        return `<div class="node-wrap ${done ? 'done' : ''}" style="--x:${x}px">
          <div style="position:relative">${cur ? '<span class="start-tip">시작</span>' : ''}<button class="node ${cls}" data-act="node" data-id="${esc(node.id)}" aria-label="${esc(node.title)} — ${pr.pct}% 익힘">${ic(icon, 32, 3)}</button>
          ${pr.seen && !done ? `<span class="ring" style="--p:${pr.pct}"></span>` : ''}</div>
          <div class="node-label">${esc(node.title)}<small>${esc(sub)}${pr.seen && node.id !== 'miss' ? ` · ${pr.pct}%` : ''}</small></div>
        </div>`;
      }).join('')}</div>`).join('')}
  </main>`;
}

/* ---------- sheets ---------- */
function renderSheet(){
  const old = $('.scrim'); if (old) old.remove();
  if (!sheet) return;
  let h = '';
  if (sheet.kind === 'node') {
    const set = SET[sheet.setId], node = prep(set).nodeById.get(sheet.nodeId), pr = nodeProgress(set, node);
    const keys = nodeKeys(set, node);
    const count = node.book ? keys.length : Math.min(O.len, keys.length);
    const g = node.group;
    h = `<div class="sheet" data-color="${esc(set.color)}" role="dialog" aria-modal="true" aria-labelledby="shT">
      <h2 id="shT">${esc(node.title)}</h2>
      <p>${keys.length ? `${pr.n}개 중 ${pr.pct}% 익힘 · 이번에 ${count}문제` : '지금은 복습할 문제가 없어요. 잘하고 있어요!'}</p>
      ${g && g.inst ? `<div class="tipbox"><b>문제</b>${escBr(g.inst)}</div>` : ''}
      ${g && g.tip ? `<div class="tipbox"><b>핵심 정리</b>${escBr(g.tip)}</div>` : ''}
      <div class="actions">
        ${keys.length ? `<button class="btn set wide" data-act="start">풀기 시작</button>` : ''}
        <button class="btn plain wide" data-act="close-sheet">닫기</button>
      </div></div>`;
  } else if (sheet.kind === 'quit') {
    h = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="shT" style="text-align:center">
      ${mascot('sad')}<h2 id="shT">벌써 그만두나요?</h2><p>지금 그만두면 이번 레슨의 XP를 받지 못해요. 푼 문제 기록은 남아요.</p>
      <div class="actions"><button class="btn blue wide" data-act="close-sheet">계속 풀기</button><button class="btn plain danger wide" data-act="quit">그만두기</button></div></div>`;
  } else if (sheet.kind === 'settings') {
    const seg = (key, vals) => `<div class="segs">${vals.map(([v, l]) => `<button class="seg" data-act="opt" data-k="${key}" data-v="${v}" aria-pressed="${O[key] === v}">${l}</button>`).join('')}</div>`;
    const sw = (key, label, sub) => `<label class="switch"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" data-opt="${key}" ${O[key] ? 'checked' : ''}></label>`;
    h = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="shT">
      <h2 id="shT">설정</h2>
      <div class="opt-group"><h3>문제 번호 노드 순서</h3>${seg('order', [['book', '책 순서'], ['shuffle', '섞기']])}</div>
      <div class="opt-group"><h3>복습 레슨 길이</h3>${seg('len', [[5, '5문제'], [10, '10문제'], [15, '15문제'], [20, '20문제']])}</div>
      <div class="opt-group"><h3>하루 목표</h3>${seg('goal', [[10, '10 XP'], [20, '20 XP'], [30, '30 XP'], [50, '50 XP']])}</div>
      <div class="opt-group">
        ${sw('accent', '악센트까지 정확히 채점', '켜면 시험처럼 강세 빠지면 오답 (sé ≠ se)')}
        ${sw('sound', '효과음')}
        ${canSpeak ? sw('speak', '정답 발음 자동 재생', '기기에 스페인어 음성이 있어야 해요') : ''}
      </div>
      <div class="opt-group"><h3>화면</h3>${seg('theme', [['auto', '시스템'], ['light', '라이트'], ['dark', '다크']])}</div>
      <div class="actions"><button class="btn blue wide" data-act="close-sheet">완료</button>
        <button class="btn plain danger wide" data-act="reset">학습 기록 모두 지우기</button></div>
    </div>`;
  }
  const el = document.createElement('div');
  el.className = 'scrim'; el.innerHTML = h;
  document.body.appendChild(el);
  const f = el.querySelector('.btn'); if (f) f.focus({ preventScroll: true });
}

/* ---------- lesson view ---------- */
const PRAISE = ['훌륭해요!', '정확해요!', '좋아요!', '완벽해요!', '¡Muy bien!', '¡Perfecto!'];
const INPUT_ATTR = 'autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" lang="es"';
function renderLesson(set){
  if (L.done) return renderResult(set);
  if (!L.q) L.q = buildQ(set, L.queue[L.i]);
  const q = L.q, it = q.item, g = q.group;
  const pct = Math.round(L.i / L.queue.length * 100);
  let body;

  if (q.blank) {
    const parts = it.q.split(BL);
    const html = parts.map((p, i) => {
      if (i === parts.length - 1) return escBr(p);
      const slot = alts(it.a[i]);
      let b;
      if (q.answered) {
        const v = (q.values[i] || '').trim();
        b = q.results[i] ? `<span class="r-ok">${esc(v)}</span>` : `<span class="r-bad">${v ? `<s>${esc(v)}</s>` : ''}${esc(slot[0])}</span>`;
      } else {
        const w = Math.max(5, ...slot.map(s => s.length)) + 2;
        b = `<input data-bi="${i}" value="${esc(q.values[i])}" style="width:${Math.min(w, 22)}ch" ${INPUT_ATTR} aria-label="빈칸 ${i + 1}">`;
      }
      return escBr(p) + b;
    }).join('');
    body = `<p class="sent es exq" lang="es">${html}</p>${q.answered ? '' : q.hint
      ? `<div class="pool hint" aria-label="보기">${q.pools[0].map(x => tileBtn(0, x, q.placed.includes(x.k) ? 'used' : '')).join('')}</div>` : accentBar()}`;
  } else {
    const n = it.a.length;
    body = `<div class="qbox ${/[가-힣]/.test(it.q) ? '' : 'es'}">${escBr(it.q)}</div>
      ${n > 1 ? `<p class="need">답 ${n}개를 모두 쓰세요 (순서 상관없음)</p>` : ''}
      ${q.hint && !q.answered ? q.pools.map((pool, i) => `${n > 1 ? `<p class="slot-label">답 ${i + 1}</p>` : ''}
        <div class="zone hint" aria-label="만든 문장">${q.placed[i].map(k => tileBtn(i, pool.find(x => x.k === k))).join('')}</div>
        <div class="pool hint" aria-label="단어">${pool.map(x => tileBtn(i, x, q.placed[i].includes(x.k) ? 'used' : '')).join('')}</div>`).join('')
      : q.values.map((v, i) => `<input class="typed ${q.answered ? (q.results[i] ? 'ok' : 'bad') : ''}" data-wi="${i}" value="${esc(v)}" ${q.answered ? 'disabled' : ''} placeholder="${n > 1 ? `답 ${i + 1}` : '스페인어로 쓰세요'}" ${INPUT_ATTR} aria-label="답 ${i + 1}">`).join('')}
      ${q.answered || q.hint ? '' : accentBar()}`;
  }

  const showCombo = L.combo >= 3 && !q.answered;
  $('#app').innerHTML = `<div class="lesson" data-color="${esc(set.color)}">
    <div class="l-top">
      <button class="icon-btn" data-act="ask-quit" aria-label="레슨 그만두기">${ic('close', 26, 3)}</button>
      <div class="prog" role="progressbar" aria-valuenow="${pct}" aria-valuemax="100" aria-label="진행률"><i style="width:${pct}%"></i></div>
      <span class="combo">${L.combo >= 2 ? `${ic('fire', 18)} ${L.combo}` : ''}</span>
    </div>
    <main class="l-body" id="lbody">
      ${showCombo ? `<p class="combo-pop">${L.combo}연속 정답!</p>` : ''}
      <div class="qmeta"><span class="chip">${esc(g.name)}${it.no ? ` · ${esc(it.no)}` : ''}</span>${it.star ? `<span class="chip star">⭐ 족보 ${esc(it.star)}</span>` : it.src ? `<span class="chip">${esc(it.src)}</span>` : ''}${L.queue[L.i].retry ? `<span class="chip retry">${ic('target', 14)} 다시 도전</span>` : ''}</div>
      <h1 class="q-title inst">${escBr(it.inst || g.inst || '')}</h1>
      ${body}
      ${hintBtn(set, q)}
    </main>
    ${footer(set, q)}
  </div>`;
  if (!q.answered) {
    const first = document.querySelector('.sent input, .typed');
    if (first && window.matchMedia('(hover:hover)').matches) first.focus({ preventScroll: true });
  } else {
    const nb = $('#nextBtn'); if (nb) nb.focus({ preventScroll: true });
  }
}
function accentBar(){
  return `<div class="accents" aria-label="특수 문자">${['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'].map(c => `<button type="button" data-act="acc" data-c="${c}" tabindex="-1">${c}</button>`).join('')}</div>`;
}
function answerHtml(it){
  if (isBlank(it)) {
    const full = fillBlanks(it);
    const more = it.a.map((s, i) => alts(s).length > 1 ? `빈칸 ${i + 1}: ${alts(s).join(' = ')}` : '').filter(Boolean);
    return `<p class="ans es">${sayBtn(full)}${escBr(full)}</p>${more.length ? `<p class="alt">${esc(more.join(' · '))}</p>` : ''}`;
  }
  return it.a.map(s => { const a = alts(s);
    return `<p class="ans es">${sayBtn(a[0])}${esc(a[0])}</p>${a.length > 1 ? `<p class="alt">= ${a.slice(1).map(esc).join('<br>= ')}</p>` : ''}`; }).join('');
}
function footer(set, q){
  if (!q.answered) {
    return `<footer class="l-foot"><div class="foot-in">
      <button class="btn ghost foot-skip" data-act="skip">정답 보기</button>
      <button class="btn" id="checkBtn" data-act="check" ${canCheck(q) ? '' : 'disabled'}>확인</button>
    </div></footer>`;
  }
  const it = q.item, g = q.group;
  return `<footer class="l-foot ${q.ok ? 'ok' : 'bad'}" role="alert"><div class="foot-in">
    <div class="fb"><span class="badge">${ic(q.ok ? 'check' : 'close', 34, 3.4)}</span><div style="min-width:0">
      <h3>${q.ok ? esc(q.praise) : '정답:'}</h3>
      ${answerHtml(it)}
      ${(x => x ? `<div class="diff">${x}</div>` : '')(diffHtml(q))}
      ${accentMissed(q) ? '<p class="ko note">✏️ 정답 처리했지만 악센트가 빠졌어요. 시험에선 감점이니 위 철자를 확인하세요.</p>' : ''}
      ${it.ko ? `<p class="ko">${escBr(it.ko)}</p>` : ''}
      ${it.note ? `<p class="ko note">💡 ${escBr(it.note)}</p>` : ''}
      ${it.tip ? `<p class="tip"><b>풀이</b>${escBr(it.tip)}</p>` // 문항별 풀이가 있는 세트에서는 묶음 공통 해설을 오답 화면에 쓰지 않는다
        : !q.ok && g.tip && !set.items.some(x => x.tip) ? `<p class="tip"><b>${esc(g.name)}</b>${escBr(g.tip)}</p>` : ''}
      ${!q.ok && !q.skipped ? `<button class="linkbtn" data-act="override">내 답도 맞아요 → 정답 처리</button>` : ''}
    </div></div>
    <button class="btn ${q.ok ? '' : 'red'}" id="nextBtn" data-act="next">계속</button>
  </div></footer>`;
}
const sayBtn = t => canSpeak ? `<button class="say sm" data-act="say" data-t="${esc(t)}" aria-label="발음 듣기">${ic('speaker', 16, 2.4)}</button>` : '';

// 힌트로 맞히면 연속 정답은 1까지만 — '익힘'(2연속)은 힌트 없이 맞혀야 된다
const nextStreak = (s, hinted) => hinted ? Math.max(s || 0, 1) : (s || 0) + 1;
function record(set, key, ok, hinted){
  const st = setStats(set.id), r = st[key] || { r: 0, w: 0, s: 0 };
  if (ok) { r.r++; r.s = nextStreak(r.s, hinted); } else { r.w++; r.s = 0; }
  r.t = Date.now(); st[key] = r; saveProg();
}
function submit(set, skipped){
  const q = L.q; if (!q || q.answered) return;
  if (!skipped && !canCheck(q)) return;
  q.ok = skipped ? false : grade(q);
  if (skipped) { q.skipped = true; q.results = q.item.a.map(() => false); }
  q.answered = true; q.praise = pickOne(PRAISE);
  record(set, q.key, q.ok, q.hinted);
  if (q.ok) { L.ok++; L.combo++; L.best = Math.max(L.best, L.combo); }
  else {
    L.bad++; L.combo = 0;
    if (!L.missed.includes(q.key)) L.missed.push(q.key);
    if (!L.retried.has(q.key)) { L.retried.add(q.key); L.queue.push({ key: q.key, retry: true }); }
  }
  beep(q.ok);
  if (O.speak) speak(answerSpeech(q.item));
  renderLesson(set);
  if (!q.ok) { const b = $('#lbody'); b && b.classList.add('shake'); }
}
function override(set){
  // 채점이 놓친 정답(다른 표현)을 스스로 정답 처리: 방금 기록한 오답을 되돌린다
  const q = L.q; if (!q || !q.answered || q.ok) return;
  const st = setStats(set.id), r = st[q.key];
  if (r) { r.w = Math.max(0, r.w - 1); r.r++; r.s = nextStreak(r.s, q.hinted); saveProg(); }
  q.ok = q.overridden = true; L.bad--; L.ok++; L.combo++; L.best = Math.max(L.best, L.combo);
  L.missed = L.missed.filter(k => k !== q.key);
  const qi = L.queue.findIndex((x, i) => i > L.i && x.key === q.key && x.retry);
  if (qi > 0) { L.queue.splice(qi, 1); L.retried.delete(q.key); }
  renderLesson(set);
}
function next(set){
  L.i++; L.q = null;
  if (L.i >= L.queue.length) finish(set);
  renderLesson(set); window.scrollTo(0, 0);
}
function finish(set){
  L.done = true; L.time = Math.round((Date.now() - L.start) / 1000);
  const perfect = L.bad === 0;
  L.xp = L.ok + 5 + (perfect ? 5 : 0);
  P.xp += L.xp; const d = dayKey(); P.days[d] = (P.days[d] || 0) + L.xp; saveProg();
}
function renderResult(set){
  const acc = Math.round(L.ok / Math.max(1, L.ok + L.bad) * 100);
  const mm = Math.floor(L.time / 60), ss = String(L.time % 60).padStart(2, '0');
  const perfect = L.bad === 0;
  const missed = L.missed.map(k => prep(set).item.get(k)).filter(Boolean);
  $('#app').innerHTML = `<div class="result" data-color="${esc(set.color)}">
    ${mascot()}
    <h1>${perfect ? '완벽해요!' : '레슨 완료!'}</h1>
    <p>${perfect ? '하나도 틀리지 않았어요. ¡Increíble!' : `최고 ${L.best}연속 정답 · 틀린 ${missed.length}개는 '틀린 문제'에 모여요`}</p>
    <div class="cards">
      <div class="sc xp"><small>총 XP</small><b>${ic('bolt', 20)}${L.xp}</b></div>
      <div class="sc acc"><small>정확도</small><b>${ic('target', 20)}${acc}%</b></div>
      <div class="sc time"><small>시간</small><b>${ic('clock', 20)}${mm}:${ss}</b></div>
    </div>
    ${missed.length ? `<div class="review"><h3>다시 볼 것</h3><ul>${missed.map(it => `<li><span class="ko">${escBr(it.q)}</span><span class="es">${esc(isBlank(it) ? fillBlanks(it) : it.a.map(s => alts(s)[0]).join('  ·  '))}</span></li>`).join('')}</ul></div>` : ''}
  </div>
  <footer class="l-foot"><div class="foot-in" style="justify-content:flex-end">
    <button class="btn ghost foot-skip" data-act="again">한 번 더</button>
    <button class="btn" id="nextBtn" data-act="leave">계속</button>
  </div></footer>`;
  const nb = $('#nextBtn'); if (nb) nb.focus({ preventScroll: true });
  confetti();
}
function confetti(){
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti';
  const cols = ['#58CC02', '#1CB0F6', '#FFC800', '#FF4B4B', '#CE82FF', '#FF9600'];
  box.innerHTML = Array.from({ length: 70 }, () => `<i style="left:${Math.random() * 100}%;background:${pickOne(cols)};animation-duration:${1.8 + Math.random() * 1.6}s;animation-delay:${Math.random() * 0.5}s;transform:rotate(${Math.random() * 360}deg)"></i>`).join('');
  document.body.appendChild(box); setTimeout(() => box.remove(), 4200);
}

/* ---------- events ---------- */
let lastInput = null;
document.addEventListener('focusin', e => { if (e.target.matches('.sent input, .typed')) lastInput = e.target; });
document.addEventListener('pointerdown', e => { if (e.target.closest('[data-act="acc"]')) e.preventDefault(); });
const curSet = () => parse().set;
const refreshCheck = () => { const b = $('#checkBtn'); if (b && L && L.q) b.disabled = !canCheck(L.q); };

document.addEventListener('input', e => {
  const t = e.target; if (!L || !L.q) return;
  if (t.dataset.bi != null) L.q.values[+t.dataset.bi] = t.value;
  if (t.dataset.wi != null) L.q.values[+t.dataset.wi] = t.value;
  refreshCheck();
});
document.addEventListener('change', e => {
  const k = e.target.dataset.opt; if (!k) return;
  O[k] = e.target.checked; saveOpts();
});

document.addEventListener('keydown', e => {
  if (e.isComposing) return;
  if (e.key === 'Escape' && sheet) { sheet = null; renderSheet(); return; }
  if (sheet || !L) return;
  const set = curSet(); if (!set) return;
  const q = L.q;
  if (e.key === 'Enter') {
    if (L.done) { e.preventDefault(); go('#/s/' + set.id); return; }
    if (!q) return;
    if (e.target.tagName === 'BUTTON' && e.target.id !== 'checkBtn' && e.target.id !== 'nextBtn') return; // 버튼 자체 클릭에 맡김
    e.preventDefault();
    if (q.answered) { next(set); return; }
    // 입력칸이 여러 개면 Enter 로 다음 빈 칸으로, 마지막 칸에서 확인
    const ins = [...document.querySelectorAll('.sent input, .typed')];
    const i = ins.indexOf(e.target);
    if (i >= 0 && i < ins.length - 1 && !ins[i + 1].value.trim()) { ins[i + 1].focus(); return; }
    submit(set);
  }
});

document.addEventListener('click', e => {
  if (e.target.classList.contains('scrim')) { sheet = null; renderSheet(); return; }
  const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT') return;
  const act = b.dataset.act, set = curSet();
  switch (act) {
    case 'settings': sheet = { kind: 'settings' }; renderSheet(); break;
    case 'close-sheet': sheet = null; renderSheet(); break;
    case 'opt': {
      const v = b.dataset.v; O[b.dataset.k] = isNaN(+v) ? v : +v; saveOpts();
      if (b.dataset.k === 'theme') applyTheme();
      render(); break;
    }
    case 'reset':
      if (b.dataset.armed) { P.items = {}; P.days = {}; P.xp = 0; saveProg(); sheet = null; render(); toast('학습 기록을 지웠어요'); }
      else { b.dataset.armed = '1'; b.textContent = '한 번 더 누르면 모두 지워져요'; }
      break;
    case 'node': sheet = { kind: 'node', setId: set.id, nodeId: b.dataset.id }; renderSheet(); break;
    case 'start': { const s = sheet; sheet = null; L = null; go(`#/s/${encodeURIComponent(s.setId)}/${encodeURIComponent(s.nodeId)}`); break; }
    case 'ask-quit': if (L && (L.i > 0 || (L.q && L.q.answered))) { sheet = { kind: 'quit' }; renderSheet(); } else go('#/s/' + set.id); break;
    case 'quit': sheet = null; go('#/s/' + set.id); break;
    case 'say': speak(b.dataset.t); break;
    case 'check': submit(set); break;
    case 'skip': submit(set, true); break;
    case 'hint': if (L && L.q && !L.q.answered) { openHint(set, L.q); renderLesson(set); } break;
    case 'hint-off': if (L && L.q && !L.q.answered) { L.q.hint = false; renderLesson(set); } break;
    case 'tile': if (L && L.q && !L.q.answered) { tapTile(L.q, +b.dataset.p, +b.dataset.k); renderLesson(set); } break;
    case 'override': override(set); break;
    case 'next': next(set); break;
    case 'leave': go('#/s/' + set.id); break;
    case 'again': { const nid = L.nodeId; L = null; const node = prep(set).nodeById.get(nid); L = makeLesson(set, node); if (!L) go('#/s/' + set.id); else render(); window.scrollTo(0, 0); break; }
    case 'acc': {
      const inp = lastInput && document.body.contains(lastInput) ? lastInput : document.querySelector('.sent input, .typed');
      if (!inp || inp.disabled) break;
      const s = inp.selectionStart ?? inp.value.length, en = inp.selectionEnd ?? s;
      inp.value = inp.value.slice(0, s) + b.dataset.c + inp.value.slice(en);
      inp.setSelectionRange(s + 1, s + 1); inp.focus();
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      break;
    }
  }
});

render();
})();

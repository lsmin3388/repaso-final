#!/usr/bin/env node
// data/sets/*.json 을 검사하고 data/bundle.js 로 묶습니다. 스키마는 SCHEMA.md
//   node scripts/build.js          검사 + bundle.js 생성
//   node scripts/build.js --check  검사만
// 오류가 하나라도 있으면 exit 1 — bundle.js 는 갱신되지 않습니다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SETS_DIR = path.join(ROOT, 'data', 'sets');
const OUT = path.join(ROOT, 'data', 'bundle.js');
const args = new Set(process.argv.slice(2));
const COLORS = ['green', 'blue', 'purple', 'orange', 'red', 'teal', 'pink', 'gold'];
const ID_RE = /^[a-z0-9][a-z0-9-]*$/, ITEM_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const errors = [], warnings = [];
const err = (f, m) => errors.push(`${f}: ${m}`), warn = (f, m) => warnings.push(`${f}: ${m}`);
const isStr = v => typeof v === 'string' && v.trim() !== '';
const BL = '___';

function validate(file, d){
  const f = path.basename(file), id = path.basename(file, '.json');
  if (!ID_RE.test(id)) err(f, `파일 이름은 소문자·숫자·하이픈만: "${id}"`);
  if (!d || typeof d !== 'object' || Array.isArray(d)) { err(f, '최상위는 객체'); return null; }
  const known = ['title', 'description', 'icon', 'color', 'order', 'hints', 'groups', 'items'];
  for (const k of Object.keys(d)) if (!known.includes(k)) warn(f, `알 수 없는 필드 "${k}" (무시됨)`);
  if (!isStr(d.title)) err(f, 'title 이 필요해요');
  if (d.color != null && !COLORS.includes(d.color)) err(f, `color 는 ${COLORS.join('|')}`);
  if (d.order != null && typeof d.order !== 'number') err(f, 'order 는 숫자');
  const groups = Array.isArray(d.groups) ? d.groups : (err(f, 'groups 배열이 필요해요'), []);
  const items = Array.isArray(d.items) ? d.items : (err(f, 'items 배열이 필요해요'), []);
  const gids = new Set();
  groups.forEach((g, i) => {
    const w = `groups[${i}]`;
    if (!isStr(g.id) || !ITEM_RE.test(g.id)) err(f, `${w}: id 형식`); else if (gids.has(g.id)) err(f, `${w}: id "${g.id}" 중복`); else gids.add(g.id);
    if (!isStr(g.name)) err(f, `${w}: name 이 필요해요`);
    if (!isStr(g.inst)) warn(f, `${w}: inst(지시문)가 없어요`);
    if (!isStr(g.tip)) warn(f, `${w}: tip 이 없어요`);
  });
  const ids = new Set(), seenQ = new Map();
  items.forEach((it, i) => {
    const w = `items[${i}]${it && it.id ? ` (${it.id})` : ''}`;
    if (!isStr(it.id) || !ITEM_RE.test(it.id)) err(f, `${w}: id 형식`); else if (ids.has(it.id)) err(f, `${w}: id 중복`); else ids.add(it.id);
    if (!gids.has(it.group)) err(f, `${w}: group "${it.group}" 이 groups 에 없어요`);
    if (!isStr(it.q)) { err(f, `${w}: q 가 필요해요`); return; }
    if (!Array.isArray(it.a) || !it.a.length) { err(f, `${w}: a 는 비어 있지 않은 배열`); return; }
    it.a.forEach((slot, k) => {
      const al = Array.isArray(slot) ? slot : [slot];
      if (!al.length || !al.every(isStr)) err(f, `${w}: a[${k}] 는 문자열 또는 문자열 배열`);
      al.forEach(s => { if (isStr(s) && s.includes('/')) err(f, `${w}: 정답에 "/" 금지 — 대안은 배열로 ("${s}")`); });
    });
    const nb = it.q.split(BL).length - 1;
    if (nb && nb !== it.a.length) err(f, `${w}: 빈칸 ${nb}개인데 정답 ${it.a.length}개`);
    if (!nb && it.a.length > 3) warn(f, `${w}: 입력칸이 ${it.a.length}개 — 맞나요?`);
    if (/_{4,}/.test(it.q)) warn(f, `${w}: 밑줄 4개 이상 — 빈칸은 ___ 로 통일`);
    for (const k of ['ko', 'star', 'src', 'inst', 'tip', 'note', 'no']) if (it[k] != null && typeof it[k] !== 'string') err(f, `${w}: ${k} 는 문자열`);
    const key = it.group + '|' + it.q;
    if (seenQ.has(key)) warn(f, `${w}: ${seenQ.get(key)} 와 같은 문제`); else seenQ.set(key, w);
  });
  for (const g of gids) if (!items.some(it => it.group === g)) warn(f, `group "${g}" 에 문제가 없어요`);
  return { id, title: d.title, description: d.description || '', icon: d.icon || '', color: d.color || 'green', order: d.order ?? 100, hints: !!d.hints, groups, items };
}

if (!fs.existsSync(SETS_DIR)) { console.error('data/sets 폴더가 없어요'); process.exit(1); }
const sets = [];
for (const n of fs.readdirSync(SETS_DIR).filter(n => n.endsWith('.json') && !n.startsWith('_')).sort()) {
  let d; try { d = JSON.parse(fs.readFileSync(path.join(SETS_DIR, n), 'utf8')); } catch (e) { err(n, 'JSON 파싱 실패 — ' + e.message); continue; }
  const s = validate(path.join(SETS_DIR, n), d); if (s) sets.push(s);
}
sets.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
for (const m of warnings) console.log('⚠︎ ' + m);
for (const m of errors) console.log('✖ ' + m);
if (errors.length) { console.log(`\n오류 ${errors.length}개 — bundle.js 를 만들지 않았어요.`); process.exit(1); }
const summary = sets.map(s => `${s.id}(${s.groups.length}묶음 ${s.items.length}문제, ⭐${s.items.filter(i => i.star).length})`).join(', ');
if (args.has('--check')) { console.log(`✓ 검사 통과: ${summary}`); process.exit(0); }
fs.writeFileSync(OUT, '// 자동 생성 파일 — 직접 고치지 마세요. data/sets/*.json 수정 후 `node scripts/build.js`\n' +
  'window.REPASO_DATA = ' + JSON.stringify({ sets }) + ';\n');
console.log(`✓ data/bundle.js 생성: ${summary}`);

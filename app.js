'use strict';
const { TEMPO, AGE, CTX, CTXG, EXAM, TONE, MMTG, RFG, SHEETS, SH_T, LABEL, SIDE, analyze, mnum, MMT_WEAK } = NLX;
const S = {};
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SIDE2 = { R: '右', L: '左', B: '両', BR: '両（右＞左）', BL: '両（左＞右）' };

/* ---------- 入力UI ---------- */
const seg = (name, opts, cls = '') => `<div class="seg ${cls}">${opts.map(([v, l, n]) =>
  `<label><input type="radio" name="${name}" value="${v}"${v === '' ? ' checked' : ''}><span>${l}${n ? `<small>${n}</small>` : ''}</span></label>`).join('')}</div>`;
const txt = (label, note) => `<span class="txt">${label}${note ? `<small>${note}</small>` : ''}</span>`;
const chk = (id, label, note) =>
  `<label class="chk"><input type="checkbox" data-id="${id}"><span class="box"></span>${txt(label, note)}</label>`;
const lat = (id, label, note) =>
  `<div class="lrow" data-id="${id}"><div class="lmain">${txt(label, note)}<span class="lr">${['R', 'L', 'B'].map(s => `<button type="button" data-v="${s}">${s === 'R' ? '右' : s === 'L' ? '左' : '両'}</button>`).join('')}</span></div>
  <div class="ldom">左右差：${[['B', 'なし'], ['BR', '右＞左'], ['BL', '左＞右']].map(([v, l]) => `<button type="button" data-d="${v}">${l}</button>`).join('')}</div></div>`;
const gsel = (id, sd, opts) => `<label class="gs"><em>${sd === 'R' ? '右' : '左'}</em><select data-id="${id}" data-s="${sd}"><option value="">－</option>${opts.map(o => `<option value="${o}">${o}</option>`).join('')}</select></label>`;
const grade = (id, label, note, opts) => `<div class="grow" data-id="${id}">${txt(label, note)}<span class="gg">${gsel(id, 'R', opts)}${gsel(id, 'L', opts)}</span></div>`;
const grade1 = (id, label, note, opts) => `<div class="grow" data-id="${id}">${txt(label, note)}<span class="gg"><label class="gs"><em>左右なし</em><select data-id="${id}" data-s=""><option value="">－</option>${opts.map(o => `<option value="${o}">${o}</option>`).join('')}</select></label></span></div>`;
const numIn = (id, sd, unit) => `<label class="ni">${sd ? `<em>${sd === 'R' ? '右' : '左'}</em>` : ''}<input type="text" inputmode="decimal" data-num="${id}" data-s="${sd}" placeholder="－"><i>${unit}</i></label>`;
const numRow = (id, label, note, o) => `<div class="nrow" data-id="${id}">${txt(label, note)}<span class="gg">${o.lr ? numIn(id, 'R', o.unit) + numIn(id, 'L', o.unit) : numIn(id, '', o.unit)}</span></div>`;
const memo = (id, label) => `<div class="mrow"><textarea data-memo="${id}" rows="2" placeholder="${label}"></textarea></div>`;
const shell = (id, label, note) => `<details class="shd"><summary>${txt(label, note)}<span class="shres" id="shres"></span></summary>
  <table class="sht"><thead><tr><th></th><th>収縮期</th><th>拡張期</th><th>脈拍</th></tr></thead><tbody>${SH_T.map(([t, l]) =>
    `<tr><th>${l}</th>${['s', 'd', 'h'].map(k => `<td><input type="text" inputmode="numeric" data-num="sh_${t}_${k}" data-s="" placeholder="－"></td>`).join('')}</tr>`).join('')}</tbody></table>
  <p class="hint">判定：立位3分以内に収縮期≥20 または 拡張期≥10 mmHg 低下で陽性。陽性時は ΔHR/ΔSBP <0.5 で神経原性を示唆。</p></details>`;
const tone = (id, label) => `<div class="trow">${txt(label)}${seg(id, TONE, 'sm')}</div>`;
const item = ([k, id, l, n, o]) => k === 'c' ? chk(id, l, n) : k === 'l' ? lat(id, l, n) : k === 'm' ? grade(id, l, n, MMTG) : k === 'm1' ? grade1(id, l, n, MMTG)
  : k === 'r' ? grade(id, l, '', RFG) : k === 't' ? tone(id, l) : k === 'n' ? numRow(id, l, n, o) : k === 'x' ? memo(id, l) : k === 'sh' ? shell(id, l, n) : `<div class="qlabel">${l}</div>${seg(id, n)}`;

function htmlHx() {
  return `<div class="band in">✎ 入力：問診</div>
  <div class="group"><h3>発症様式・経過</h3>${seg('tempo', TEMPO)}</div>
  <div class="group"><h3>年齢</h3>${seg('age', AGE)}</div>
  ${CTXG.map(([t, items]) => `<div class="group"><h3>${t}</h3>${items.map(([id, l, n]) => chk('c_' + id, l, n)).join('')}</div>`).join('')}
  <div class="btns"><button class="btn" data-go="hi">高次脳機能へ ▶</button></div>`;
}
const GROUPS = Object.fromEntries(EXAM.map(e => [e[0], e]));
function htmlSheet(i) {
  const [key, name, secs] = SHEETS[i];
  const next = SHEETS[i + 1];
  const jump = secs.length > 1 ? `<div class="jump">${secs.map(k => `<a href="#g_${k}">${GROUPS[k][1]}</a>`).join('')}</div>` : '';
  const body = secs.map(k => {
    const [, t, blocks] = GROUPS[k];
    return `<div class="group" id="g_${k}"><h3>${t}<span class="cnt" data-cnt="${k}"></span></h3>${blocks.map(([sub, items]) =>
      `${sub ? `<div class="subh3">${sub}</div>` : ''}${items.map(item).join('')}`).join('')}</div>`;
  }).join('');
  const help = key === 'mot' ? '<p class="hint">MMT・腱反射は左右ごとに段階を選択（未選択＝未評価・正常）。MMT 4 以下を低下、腱反射は −・± を低下、+++ 以上を亢進として判定します。</p>'
    : '<p class="hint">異常所見のみ入力。右・左・両はタップで選択（再タップで解除）。「両」では左右差も選べます。</p>';
  return `<div class="band in">✎ 入力：${name}</div>${help}${jump}${body}
  <div class="btns"><button class="btn" data-go="${next ? next[0] : 'res'}">${next ? next[1] + 'へ' : '結果を見る'} ▶</button></div>`;
}

/* ---------- 結果 ---------- */
function ddxList(dd) {
  const li = d => `<li class="${d.mismatch ? 'mm' : ''}">${d.red ? '<span class="red" title="見逃し注意">⚠</span>' : ''}${esc(d.name)}${d.tags.length ? `<small>${d.tags.map(t => `<i class="${t === '発症様式✕' ? 'x' : ''}">${esc(t)}</i>`).join('')}</small>` : ''}${d.note ? `<small class="nt">${esc(d.note)}</small>` : ''}</li>`;
  const top = dd.slice(0, 5), rest = dd.slice(5);
  return `<ol class="dd">${top.map(li).join('')}</ol>${rest.length ? `<details><summary>その他の候補（${rest.length}）</summary><ol class="dd" start="6">${rest.map(li).join('')}</ol></details>` : ''}`;
}
function htmlRes(R) {
  const n = Object.keys(S).filter(k => S[k] && !['tempo', 'age'].includes(k) && !k.startsWith('c_')).length;
  let h = `<div class="band res">◎ 結果：推定される病巣と主な鑑別</div>`;
  if (!n) return h + `<div class="result"><p class="empty">診察所見を入力すると、病巣の候補と鑑別疾患が表示されます。</p></div>`;
  if (!R.levels.length) return h + `<div class="result"><p class="empty">入力された所見だけでは病巣を絞り込めません。所見を追加してください。</p></div>` + (R.hints.length ? `<div class="result hints"><h2>所見パターンの解釈</h2><ul>${R.hints.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : '');
  if (!S.tempo) h += `<p class="hint warn">発症様式を入力すると、鑑別疾患の順位が絞り込まれます。</p>`;
  if (R.mf) h += `<div class="result mf"><h2>⚑ 単一病巣で説明しにくい（多巣性の可能性）</h2><p class="small">複数の部位の徴候がそろっています。多巣性・びまん性に病変をきたす疾患を考えます。</p>${ddxList(R.mfDdx)}</div>`;
  if (R.hints.length) h += `<div class="result hints"><h2>所見パターンの解釈</h2><ul>${R.hints.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
  h += R.levels.map((l, i) => `<div class="result lv">
    <div class="lvh"><span class="rk">${i + 1}</span><b>${esc(l.name)}</b>${l.side ? `<span class="sd">${SIDE[l.side]}${l.dom ? `・${SIDE[l.dom]}優位` : ''}</span>` : ''}<span class="cf ${l.conf[1]}">確度 ${l.conf[0]}</span></div>
    <ul class="why">${l.why.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    ${l.sub.length ? `<ul class="subh">${l.sub.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${l.neg.length ? `<ul class="neg">${l.neg.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    <div class="ddh">主な鑑別疾患</div>${ddxList(l.dd)}</div>`).join('');
  h += `<div class="btns"><button class="btn" id="copy">結果をコピー</button><button class="btn sub" id="reset">すべてクリア</button></div>`;
  h += `<div class="band set">⚙ 使い方・注意</div><div class="notes">
    <ul><li>病巣は所見ごとの経験的な重み付けで並べています（確度は相対的な目安）。</li>
    <li>側は病巣の側です（症状の側ではありません）。「両側・右優位」は両側病変のうち右側の病巣がより強いことを示します。</li>
    <li>MMT は 5- 以下、腱反射は − ・± を低下、+++ 以上（または左右差のある ++）を亢進として扱います。</li>
    <li>鑑別疾患は病巣ごとの代表疾患を、発症様式（一致＋3／不一致−3）・年齢・背景で並べ替えています。⚠は見逃すと重大な疾患です。</li>
    <li>主な参考：Blumenfeld『Neuroanatomy through Clinical Cases』、Brazis『Localization in Clinical Neurology』、DeJong『The Neurologic Examination』。</li></ul></div>`;
  return h;
}
function textOut(R) {
  const L = [];
  const hx = [];
  if (S.tempo) hx.push('発症：' + TEMPO.find(t => t[0] === S.tempo)[1]);
  if (S.age) hx.push('年齢：' + AGE.find(t => t[0] === S.age)[1]);
  CTXG.forEach(([t, items]) => { const c = items.filter(([id]) => S['c_' + id]).map(x => x[1]); if (c.length) hx.push(`${t}：` + c.join('、')); });
  L.push('【問診】' + (hx.join('／') || 'なし'));
  const tl = { lo: '減弱', sp: '痙縮', rg: '固縮', pt: 'パラトニア' };
  SHEETS.forEach(([, name, secs]) => {
    const f = [];
    secs.forEach(k => GROUPS[k][2].forEach(([, items]) => items.forEach(([kd, id, l, n]) => {
      const val = S[id];
      if (!val && kd !== 'sh') return;
      if (kd === 'c') f.push(LABEL[id]);
      else if (kd === 'l') f.push(`${LABEL[id]}（${SIDE2[val]}）`);
      else if (kd === 't') f.push(`筋トーヌス${l}：${tl[val]}`);
      else if (kd === 's') f.push(`${l}：${n.find(o => o[0] === val)[1]}`);
      else if (kd === 'm1') f.push(`MMT ${l} ${val}`);
      else if (kd === 'x') f.push(`［${l.replace('：自由記述', '')}メモ］${val.trim()}`);
      else if (kd === 'n') f.push(`${l} ${typeof val === 'object' ? ['R', 'L'].filter(x => val[x]).map(x => (x === 'R' ? '右' : '左') + val[x]).join(' ') : val}${(GROUPS[k][2].flatMap(b => b[1]).find(it => it[1] === id)[4] || {}).unit || ''}`);
      else if (kd === 'sh') { const v = SH_T.map(([t, tl]) => { const s = S['sh_' + t + '_s'], d = S['sh_' + t + '_d'], h = S['sh_' + t + '_h']; return s || d || h ? `${tl} ${s || '－'}/${d || '－'} HR${h || '－'}` : ''; }).filter(Boolean); if (v.length) f.push('シェロング試験：' + v.join('、')); }
      else f.push(`${kd === 'm' ? 'MMT ' : ''}${l}${kd === 'r' ? '反射' : ''} ${['R', 'L'].filter(x => val[x] !== undefined).map(x => (x === 'R' ? '右' : '左') + val[x]).join(' ')}`);
    })));
    if (f.length) L.push(`【${name}】` + f.join('、'));
  });
  L.push('【推定病巣】');
  R.levels.forEach((l, i) => L.push(`${i + 1}. ${l.name}${l.side ? `（${SIDE[l.side]}${l.dom ? '・' + SIDE[l.dom] + '優位' : ''}）` : ''} 確度${l.conf[0]}：${l.dd.slice(0, 4).map(d => d.name).join('、')}`));
  if (R.hints.length) L.push('【解釈】' + R.hints.join('／'));
  if (R.mf) L.push('※多巣性の可能性：' + R.mfDdx.slice(0, 4).map(d => d.name).join('、'));
  return L.join('\n');
}

/* ---------- 制御 ---------- */
const inputs = document.getElementById('inputs');
inputs.insertAdjacentHTML('beforeend', `<section id="p-hx" class="panel">${htmlHx()}</section>` + SHEETS.map((s, i) => `<section id="p-${s[0]}" class="panel">${htmlSheet(i)}</section>`).join(''));
const P = Object.fromEntries([...document.querySelectorAll('.panel')].map(el => [el.id.slice(2), el]));
const mini = document.getElementById('mini');
const tabs = [...document.querySelectorAll('#tabs button')];

function render() {
  const R = analyze(S);
  P.res.innerHTML = htmlRes(R);
  const top = R.levels[0];
  mini.innerHTML = top ? `推定病巣：${esc(top.name)}${top.side ? `（${SIDE[top.side]}${top.dom ? '・' + SIDE[top.dom] + '優位' : ''}）` : ''}${R.levels.length > 1 ? ` ほか${R.levels.length - 1}` : ''}${R.mf ? ' <span class="warn">⚑多巣性?</span>' : ''} ▶` : '所見を入力すると推定病巣を表示 ▶';
  tabs.find(b => b.dataset.tab === 'res').textContent = top ? `結果${R.levels.length}` : '結果';
  const filled = id => { const v = S[id]; return v && (typeof v !== 'object' || Object.keys(v).length); };
  EXAM.forEach(([k, , blocks]) => {
    const c = blocks.reduce((a, [, items]) => a + items.filter(([, id]) => filled(id)).length, 0);
    const el = document.querySelector(`[data-cnt="${k}"]`);
    if (el) el.textContent = c ? `${c}` : '';
  });
  SHEETS.forEach(([k, , secs]) => {
    const c = secs.reduce((a, g) => a + GROUPS[g][2].reduce((b, [, items]) => b + items.filter(([, id]) => filled(id)).length, 0), 0);
    const t = tabs.find(b => b.dataset.tab === k);
    t.classList.toggle('has', c > 0);
  });
  const hxN = CTX.filter(([id]) => S['c_' + id]).length + (S.tempo ? 1 : 0) + (S.age ? 1 : 0);
  tabs.find(b => b.dataset.tab === 'hx').classList.toggle('has', hxN > 0);
  const sr = document.getElementById('shres');
  if (sr) { const x = R.schellong; sr.textContent = !x ? '' : x.pos ? '陽性' : x.delayed ? '遅発性低下' : x.pots ? '頻脈のみ' : (x.dS !== null ? '陰性' : ''); sr.className = 'shres ' + (x && (x.pos || x.delayed || x.pots) ? 'pos' : 'neg'); }
  window.__R = R;
}
function show(k) {
  tabs.forEach(b => b.classList.toggle('active', b.dataset.tab === k));
  Object.entries(P).forEach(([key, el]) => el.classList.toggle('active', key === k));
  document.body.dataset.tab = k;
  const t = tabs.find(b => b.dataset.tab === k);
  if (t && t.scrollIntoView) t.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  window.scrollTo(0, 0);
}
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 1600);
}
function paintLat(row) {
  const v = S[row.dataset.id];
  const base = v ? (v[0] === 'B' ? 'B' : v) : null;
  row.querySelectorAll('.lr button').forEach(x => x.classList.toggle('on', base === x.dataset.v));
  row.querySelectorAll('.ldom button').forEach(x => x.classList.toggle('on', v === x.dataset.d));
  row.classList.toggle('on', !!v);
  row.classList.toggle('bi', base === 'B');
}

document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.memo) { if (t.value.trim()) S[t.dataset.memo] = t.value; else delete S[t.dataset.memo]; render(); }
  else if (t.dataset.num) {
    const id = t.dataset.num, v = t.value.trim();
    if (!t.dataset.s) { if (v) S[id] = v; else delete S[id]; }
    else { const o = Object.assign({}, S[id] || {}); if (v) o[t.dataset.s] = v; else delete o[t.dataset.s]; if (Object.keys(o).length) S[id] = o; else delete S[id]; }
    render();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.num || t.dataset.memo) return;
  if (t.type === 'checkbox' && t.dataset.id) { if (t.checked) S[t.dataset.id] = true; else delete S[t.dataset.id]; }
  else if (t.type === 'radio') { if (t.value) S[t.name] = t.value; else delete S[t.name]; }
  else if (t.tagName === 'SELECT') {
    const id = t.dataset.id;
    if (!t.dataset.s) { if (t.value === '') delete S[id]; else S[id] = t.value; }
    else {
      const o = Object.assign({}, S[id] || {});
      if (t.value === '') delete o[t.dataset.s]; else o[t.dataset.s] = t.value;
      if (Object.keys(o).length) S[id] = o; else delete S[id];
    }
    const row = t.closest('.grow');
    const kind = id.startsWith('m_') ? 'm' : 'r';
    row.querySelectorAll('select').forEach(sl => {
      const v = sl.value;
      sl.className = !v ? '' : kind === 'm' ? (mnum(v) <= MMT_WEAK ? 'ab' : 'ok') : (['-', '±'].includes(v) ? 'lo' : ['+++', '++++'].includes(v) ? 'ab' : 'ok');
    });
    row.classList.toggle('on', !!S[id] && [...row.querySelectorAll('select')].some(sl => sl.className === 'ab' || sl.className === 'lo'));
  }
  render();
});
document.addEventListener('click', e => {
  const b = e.target.closest('.lr button');
  if (b) {
    const row = b.closest('.lrow'), id = row.dataset.id, v = b.dataset.v, cur = S[id];
    const curBase = cur ? (cur[0] === 'B' ? 'B' : cur) : null;
    if (curBase === v) delete S[id]; else S[id] = v;
    paintLat(row); render(); return;
  }
  const d = e.target.closest('.ldom button');
  if (d) { const row = d.closest('.lrow'); S[row.dataset.id] = d.dataset.d; paintLat(row); render(); return; }
  const go = e.target.closest('[data-go]');
  if (go) { show(go.dataset.go); return; }
  if (e.target.closest('#mini')) { show('res'); return; }
  if (e.target.id === 'copy') {
    const txt = textOut(window.__R);
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('コピーしました'), () => { prompt('コピーしてください', txt); });
  }
  if (e.target.id === 'reset') {
    if (!confirm('入力をすべてクリアしますか？')) return;
    Object.keys(S).forEach(k => delete S[k]);
    document.querySelectorAll('input').forEach(i => { i.checked = i.type === 'radio' && i.value === '' && !['tempo', 'age'].includes(i.name); });
    document.querySelectorAll('select').forEach(sl => { sl.value = ''; sl.className = ''; });
    document.querySelectorAll('[data-num], textarea').forEach(x => { x.value = ''; });
    document.querySelectorAll('.lrow').forEach(paintLat);
    document.querySelectorAll('.grow').forEach(r => r.classList.remove('on'));
    render(); show('hx');
  }
  const a = e.target.closest('.jump a');
  if (a) { e.preventDefault(); const g = document.querySelector(a.getAttribute('href')); window.scrollTo({ top: g.getBoundingClientRect().top + window.scrollY - 140, behavior: 'smooth' }); }
});
tabs.forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
render(); show('hx');

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

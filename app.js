'use strict';
const { TEMPO, AGE, CTX, EXAM, TONE, LABEL, KIND, SIDE, analyze } = NLX;
const S = {};
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- 入力UI ---------- */
const seg = (name, opts, cls = '') => `<div class="seg ${cls}">${opts.map(([v, l, n]) =>
  `<label><input type="radio" name="${name}" value="${v}"${v === '' ? ' checked' : ''}><span>${l}${n ? `<small>${n}</small>` : ''}</span></label>`).join('')}</div>`;
const txt = (label, note) => `<span class="txt">${label}${note ? `<small>${note}</small>` : ''}</span>`;
const chk = (id, label, note) =>
  `<label class="chk"><input type="checkbox" data-id="${id}"><span class="box"></span>${txt(label, note)}</label>`;
const lat = (id, label, note) =>
  `<div class="lrow" data-id="${id}">${txt(label, note)}<span class="lr">${['R', 'L', 'B'].map(s => `<button type="button" data-v="${s}">${s === 'R' ? '右' : s === 'L' ? '左' : '両'}</button>`).join('')}</span></div>`;
const refl = (id, label) =>
  `<div class="rrow" data-id="${id}">${txt(label)}<span class="rr">${['R', 'L'].map(sd => `<span class="rs"><em>${sd === 'R' ? '右' : '左'}</em><button type="button" data-s="${sd}" data-v="lo">↓</button><button type="button" data-s="${sd}" data-v="hi">↑</button></span>`).join('')}</span></div>`;
const tone = (id, label) => `<div class="trow">${txt(label)}${seg(id, TONE, 'sm')}</div>`;
const item = ([k, id, l, n]) => k === 'c' ? chk(id, l, n) : k === 'l' ? lat(id, l, n) : k === 'r' ? refl(id, l) : k === 't' ? tone(id, l) : `<div class="qlabel">${l}</div>${seg(id, n)}`;

function htmlHx() {
  return `<div class="band in">✎ 入力：問診</div>
  <div class="group"><h3>発症様式・経過</h3>${seg('tempo', TEMPO)}</div>
  <div class="group"><h3>年齢</h3>${seg('age', AGE)}</div>
  <div class="group"><h3>随伴症状・背景</h3>${CTX.map(([id, l, n]) => chk('c_' + id, l, n)).join('')}</div>
  <div class="btns"><button class="btn" data-go="ex">診察所見へ ▶</button></div>`;
}
function htmlEx() {
  const jump = `<div class="jump">${EXAM.map(([k, t]) => `<a href="#g_${k}">${t}</a>`).join('')}</div>`;
  const groups = EXAM.map(([k, t, blocks]) =>
    `<div class="group" id="g_${k}"><h3>${t}<span class="cnt" data-cnt="${k}"></span></h3>${blocks.map(([sub, items]) =>
      `${sub ? `<div class="subh3">${sub}</div>` : ''}${items.map(item).join('')}`).join('')}</div>`).join('');
  return `<div class="band in">✎ 入力：診察所見（異常所見のみ入力）</div>
  <p class="hint">右・左・両はタップで選択（再タップで解除）。腱反射は左右ごとに ↓低下・消失／↑亢進。トーヌスは異常時のみ選択。</p>${jump}${groups}
  <div class="btns"><button class="btn" data-go="res">結果を見る ▶</button></div>`;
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
    <div class="lvh"><span class="rk">${i + 1}</span><b>${esc(l.name)}</b>${l.side ? `<span class="sd">${SIDE[l.side]}</span>` : ''}<span class="cf ${l.conf[1]}">確度 ${l.conf[0]}</span></div>
    <ul class="why">${l.why.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    ${l.sub.length ? `<ul class="subh">${l.sub.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${l.neg.length ? `<ul class="neg">${l.neg.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    <div class="ddh">主な鑑別疾患</div>${ddxList(l.dd)}</div>`).join('');
  h += `<div class="btns"><button class="btn" id="copy">結果をコピー</button><button class="btn sub" id="reset">すべてクリア</button></div>`;
  h += `<div class="band set">⚙ 使い方・注意</div><div class="notes">
    <ul><li>病巣は所見ごとの経験的な重み付けで並べています（確度は相対的な目安）。</li>
    <li>鑑別疾患は病巣ごとの代表疾患を、発症様式（一致＋3／不一致−3）・年齢・背景で並べ替えています。⚠は見逃すと重大な疾患です。</li>
    <li>主な参考：Blumenfeld『Neuroanatomy through Clinical Cases』、Brazis『Localization in Clinical Neurology』、DeJong『The Neurologic Examination』。</li></ul></div>`;
  return h;
}
function textOut(R) {
  const L = [];
  const hx = [];
  if (S.tempo) hx.push('発症：' + TEMPO.find(t => t[0] === S.tempo)[1]);
  if (S.age) hx.push('年齢：' + AGE.find(t => t[0] === S.age)[1]);
  const c = CTX.filter(([id]) => S['c_' + id]).map(x => x[1]);
  if (c.length) hx.push('背景：' + c.join('、'));
  L.push('【問診】' + (hx.join('／') || 'なし'));
  const f = [];
  const tl = { lo: '減弱', sp: '痙縮', rg: '固縮' };
  EXAM.forEach(([, , blocks]) => blocks.forEach(([, items]) => items.forEach(([k, id, l, n]) => {
    const val = S[id];
    if (!val) return;
    if (k === 'c') f.push(LABEL[id]);
    else if (k === 'l') f.push(`${LABEL[id]}（${SIDE[val]}）`);
    else if (k === 't') f.push(`筋トーヌス${l}：${tl[val]}`);
    else if (k === 's') f.push(`${l}：${n.find(o => o[0] === val)[1]}`);
    else if (k === 'r') f.push(`${l}反射 ${['R', 'L'].filter(x => val[x]).map(x => (x === 'R' ? '右' : '左') + (val[x] === 'hi' ? '↑' : '↓')).join(' ')}`);
  })));
  L.push('【所見】' + f.join('、'));
  L.push('【推定病巣】');
  R.levels.forEach((l, i) => L.push(`${i + 1}. ${l.name}${l.side ? `（${SIDE[l.side]}）` : ''} 確度${l.conf[0]}：${l.dd.slice(0, 4).map(d => d.name).join('、')}`));
  if (R.hints.length) L.push('【解釈】' + R.hints.join('／'));
  if (R.mf) L.push('※多巣性の可能性：' + R.mfDdx.slice(0, 4).map(d => d.name).join('、'));
  return L.join('\n');
}

/* ---------- 制御 ---------- */
const P = { hx: document.getElementById('p-hx'), ex: document.getElementById('p-ex'), res: document.getElementById('p-res') };
P.hx.innerHTML = htmlHx();
P.ex.innerHTML = htmlEx();
const mini = document.getElementById('mini');
const tabs = [...document.querySelectorAll('#tabs button')];
let cur = 'hx';

function render() {
  const R = analyze(S);
  P.res.innerHTML = htmlRes(R);
  const top = R.levels[0];
  mini.innerHTML = top ? `推定病巣：${esc(top.name)}${top.side ? `（${SIDE[top.side]}）` : ''}${R.levels.length > 1 ? ` ほか${R.levels.length - 1}` : ''}${R.mf ? ' <span class="warn">⚑多巣性?</span>' : ''} ▶` : '所見を入力すると推定病巣を表示 ▶';
  tabs.find(b => b.dataset.tab === 'res').textContent = top ? `結果（${R.levels.length}）` : '結果';
  EXAM.forEach(([k, , blocks]) => {
    const c = blocks.reduce((a, [, items]) => a + items.filter(([, id]) => S[id] && (typeof S[id] !== 'object' || Object.keys(S[id]).length)).length, 0);
    const el = document.querySelector(`[data-cnt="${k}"]`);
    if (el) el.textContent = c ? `${c}` : '';
  });
  window.__R = R;
}
function show(k) {
  cur = k;
  tabs.forEach(b => b.classList.toggle('active', b.dataset.tab === k));
  Object.entries(P).forEach(([key, el]) => el.classList.toggle('active', key === k));
  document.body.dataset.tab = k;
  window.scrollTo(0, 0);
}
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 1600);
}

document.addEventListener('change', e => {
  const t = e.target;
  if (t.type === 'checkbox' && t.dataset.id) { if (t.checked) S[t.dataset.id] = true; else delete S[t.dataset.id]; }
  if (t.type === 'radio') { if (t.value) S[t.name] = t.value; else delete S[t.name]; }
  render();
});
document.addEventListener('click', e => {
  const b = e.target.closest('.lrow button');
  if (b) {
    const row = b.closest('.lrow'), id = row.dataset.id, v = b.dataset.v;
    if (S[id] === v) delete S[id]; else S[id] = v;
    row.querySelectorAll('button').forEach(x => x.classList.toggle('on', S[id] === x.dataset.v));
    row.classList.toggle('on', !!S[id]);
    render();
    return;
  }
  const rb = e.target.closest('.rrow button');
  if (rb) {
    const row = rb.closest('.rrow'), id = row.dataset.id, sd = rb.dataset.s, v = rb.dataset.v;
    const o = Object.assign({}, S[id] || {});
    if (o[sd] === v) delete o[sd]; else o[sd] = v;
    if (Object.keys(o).length) S[id] = o; else delete S[id];
    row.querySelectorAll('button').forEach(x => x.classList.toggle('on', (S[id] || {})[x.dataset.s] === x.dataset.v));
    row.classList.toggle('on', !!S[id]);
    render();
    return;
  }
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
    document.querySelectorAll('.lrow, .lrow button, .rrow, .rrow button').forEach(x => x.classList.remove('on'));
    render(); show('hx');
  }
  const a = e.target.closest('.jump a');
  if (a) { e.preventDefault(); const g = document.querySelector(a.getAttribute('href')); window.scrollTo({ top: g.getBoundingClientRect().top + window.scrollY - 140, behavior: 'smooth' }); }
});
tabs.forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
render(); show('hx');

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

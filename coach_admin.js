'use strict';
/* 니짐내짐 코치 관리(플랫폼 관리자만) — ① 마음 건강 알림 ② 코치 신고함 ③ 코치 하네스(읽기 전용)
   하네스 칸은 코치 서버가 읽는 coach_harness/ 파일을 그대로 받아 보여 준다(같은 원본 · 파일이 바뀌면 새로고침에 바로 반영).
   로그인 열쇠는 이 탭(sessionStorage)에만 — 창을 닫으면 사라짐. */
const API = (() => {
  try { const q = new URLSearchParams(location.search).get('api'); if (q && /^http:\/\/localhost:\d{2,5}$/.test(q)) sessionStorage.setItem('nj_api', q); const s = sessionStorage.getItem('nj_api'); if (s) return s; } catch {}
  return 'https://coach-relay-staging.up.railway.app';
})();
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const okImg = p => typeof p === 'string' && /^assets\/[\w/.-]+\.(png|jpe?g|webp)$/.test(p);
const A = { tok: sessionStorage.getItem('nj_coach_admin_tok') || '', tab: (location.hash.slice(1) || 'mood'), hx: null, alerts: null, reports: null, err: '', q: '', grp: '', sec: 'rules' };
const when = (iso, sec) => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}) }); };
function toast(t) { const el = $('caToast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 2200); }

async function api(path, opt = {}) {
  const r = await fetch(API + path, { ...opt, headers: { ...(opt.headers || {}), ...(A.tok ? { Authorization: 'Bearer ' + A.tok } : {}), ...(opt.json ? { 'Content-Type': 'application/json' } : {}) }, body: opt.json ? JSON.stringify(opt.json) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { A.tok = ''; sessionStorage.removeItem('nj_coach_admin_tok'); }
  if (!r.ok) { const e = new Error(j.why || String(r.status)); e.status = r.status; throw e; }
  return j;
}
async function load(force) {
  A.err = '';
  try {
    if (A.tab === 'mood' && (force || !A.alerts)) A.alerts = (await api('/admin/v1/alerts')).alerts;
    if (A.tab === 'report' && (force || !A.reports)) A.reports = (await api('/admin/v1/reports')).reports;
    if (A.tab === 'harness' && (force || !A.hx)) A.hx = await api('/admin/v1/harness');
  } catch (e) { A.err = e.status === 403 ? '플랫폼 관리자만 볼 수 있어요' : e.status === 401 ? '' : '불러오지 못했어요 · 잠시 뒤 다시 눌러 주세요'; }
  draw();
}

/* ===== 로그인 ===== */
function loginHTML() {
  return `<div class="ca-login"><div class="ca-lbox"><b class="ca-logo">니짐내짐 코치 관리</b><small>플랫폼 관리자 전용 · 시험판</small>
    <label class="ca-field"><span>아이디</span><input id="caId" autocomplete="username" maxlength="40"></label>
    <label class="ca-field"><span>비밀번호</span><input id="caPw" type="password" autocomplete="current-password" maxlength="80"></label>
    ${A.err ? `<p class="ca-err">${esc(A.err)}</p>` : ''}
    <button class="ca-btn" data-act="login" id="caLogin">들어가기</button></div></div>`;
}
async function login() {
  const id = $('caId').value.trim(), pw = $('caPw').value; if (!id || !pw) return;
  try { const j = await api('/v1/login', { method: 'POST', json: { id, pw } }); A.tok = j.token; sessionStorage.setItem('nj_coach_admin_tok', j.token); A.err = ''; load(true); }
  catch (e) { A.err = e.message === 'locked' ? '여러 번 틀려서 잠시 잠겼어요 · 15분 뒤 다시 해 주세요' : '아이디나 비밀번호가 맞지 않아요'; draw(); }
}

/* ===== ① 마음 건강 알림 ===== */
const LV = { risk: ['위험', 'red'], caution: ['주의', 'amber'] };
const A_ST = ['새 알림', '확인함', '조치함', '오판'];
function moodHTML() {
  const L = A.alerts || [];
  return `<div class="ca-head"><h1>마음 건강 알림</h1><p>코치 대화에서 우울·위험 신호가 보이면 여기에만 쌓여요. 회원 화면에는 알림이 갔다는 표시가 없어요. 같은 사람·같은 날은 1건으로 묶어요.</p></div>
  ${L.length ? L.map(a => `<article class="ca-card" id="al_${esc(a.id)}"><div class="ca-row"><span class="ca-lv ${LV[a.level] ? LV[a.level][1] : ''}">${esc(LV[a.level] ? LV[a.level][0] : a.level)}</span><b>${esc(a.who)}</b><small>${esc(when(a.at))} · 이날 ${esc(a.count)}번 잡힘</small></div>
    <div class="ca-why">${(a.why || []).map(w => `<span>${esc(w)}</span>`).join('')}</div>
    <div class="ca-ex">${(a.excerpt || []).map(m => `<p class="${m.who === '회원' ? 'me' : ''}"><i>${esc(m.who)}</i>${esc(m.text)}</p>`).join('')}</div>
    <div class="ca-st"><small>처리 상태</small><div class="ca-seg">${A_ST.map(s => `<button class="${a.status === s ? 'on' : ''}" data-act="st" data-k="alerts" data-id="${esc(a.id)}" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>
    ${a.level === 'risk' ? '<p class="ca-note">위험 단계 — 회원에게는 대화 안에서 109(자살예방 상담전화) 안내가 이미 나갔어요.</p>' : ''}</article>`).join('') : '<div class="ca-empty">아직 알림이 없어요</div>'}`;
}
/* ===== ② 코치 신고함 ===== */
function reportHTML() {
  const L = A.reports || [], st = A.hx ? A.hx.files.report.statuses : ['받음', '확인함', '고침', '문제없음'];
  return `<div class="ca-head"><h1>코치 신고함</h1><p>회원이 코치 답을 길게 눌러(또는 «⋯» 메뉴에서) 보낸 신고예요. 신고한 답과 앞뒤 대화만 담겨요.</p></div>
  ${L.length ? L.map(r => `<article class="ca-card" id="rp_${esc(r.id)}"><div class="ca-row"><span class="ca-lv">${esc(r.reasonLabel)}</span><b>${esc(r.who)}</b><small>${esc(when(r.at))} · 말투 ${esc(r.tone)}</small></div>
    ${r.picked ? `<div class="ca-q"><small>신고한 답</small><p>${esc(r.answer)}</p></div>` : '<div class="ca-q"><small>신고한 답</small><p class="muted">답을 고르지 않고 보낸 신고</p></div>'}
    ${r.note ? `<div class="ca-q"><small>회원이 적은 말</small><p>${esc(r.note)}</p></div>` : ''}
    <div class="ca-ex">${(r.context || []).map(m => `<p class="${m.who === '회원' ? 'me' : ''}${m.picked ? ' pick' : ''}"><i>${esc(m.who)}</i>${esc(m.text)}${m.photo ? ' <em>(사진)</em>' : ''}</p>`).join('')}</div>
    ${(r.memo || []).length ? `<div class="ca-why"><small>그때 코치 메모</small>${r.memo.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
    <div class="ca-st"><small>처리 상태</small><div class="ca-seg">${st.map(s => `<button class="${r.status === s ? 'on' : ''}" data-act="st" data-k="reports" data-id="${esc(r.id)}" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div></div></article>`).join('') : '<div class="ca-empty">아직 신고가 없어요</div>'}`;
}
/* ===== ③ 코치 하네스 (읽기 전용) ===== */
const SECS = [['rules', '대화 규칙'], ['answers', '예상 질문 → 답'], ['pics', '그림 묶음'], ['words', '낱말 규칙'], ['limits', '한도'], ['history', '바뀐 이력']];
const hit = (...s) => !A.q || s.join(' ').toLowerCase().includes(A.q.toLowerCase());
function pictures(f) {
  const out = [];
  for (const [k, v] of Object.entries(f.media_map)) {
    if (k === 'new_ex') continue;
    (v.images || []).forEach(i => out.push({ k, path: i.path, caption: i.caption }));
    Object.entries(v.variants || {}).forEach(([vk, i]) => out.push({ k: `${k} · ${vk}`, path: i.path, caption: i.caption }));
  }
  return out.filter((x, i, a) => a.findIndex(y => y.path === x.path) === i);
}
function harnessHTML() {
  const H = A.hx; if (!H) return '<div class="ca-empty">불러오는 중…</div>';
  const f = H.files, C = H.counts, pics = pictures(f);
  const kb = Object.entries(f.kb_answers), groups = [...new Set(kb.map(([, v]) => v.group))];
  const sec = {
    rules: () => f.rules.sections.map(s => `<section class="ca-blk"><h3>${esc(s.title)}</h3><ul>${s.items.filter(t => hit(t, s.title)).map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>`).join('')
      + `<section class="ca-blk"><h3>말투 2단계</h3><ul>${Object.values(f.tone.modes).map(m => `<li><b>${esc(m.label)}</b> — ${esc((m.ban ? '안 쓰는 말: ' + m.ban.join(', ') : '') + (m.allow ? '되는 것: ' + m.allow.join(', ') : ''))}</li>`).join('')}<li><b>바닥 금지(스파르타에서도)</b> — ${esc(f.tone.floor.join(' · '))}</li></ul></section>`
      + `<section class="ca-blk"><h3>AI 지시문 (${Object.keys(H.prompts).length}개)</h3>${Object.entries(H.prompts).map(([k, v]) => `<details><summary>${esc(k)}</summary><pre>${esc(v)}</pre></details>`).join('')}</section>`,
    answers: () => {
      const list = kb.filter(([k, v]) => (!A.grp || v.group === A.grp) && hit(k, v.name, v.answer, (v.examples || []).join(' ')));
      const local = Object.entries(f.local_answers.fixed).concat(Object.entries(f.local_answers.talk)).filter(([k, v]) => !A.grp && hit(k, [].concat(v).join(' ')));
      return `<div class="ca-filter"><div class="ca-chips"><button class="${A.grp ? '' : 'on'}" data-act="grp" data-v="">전체 ${kb.length}</button>${groups.map(g => `<button class="${A.grp === g ? 'on' : ''}" data-act="grp" data-v="${esc(g)}">${esc(g)} ${kb.filter(([, v]) => v.group === g).length}</button>`).join('')}</div></div>
        <p class="ca-count" id="caAnsCount">답 갈래 ${list.length}개 보임 / 전체 ${C.answerKinds}개</p>
        ${list.map(([k, v]) => { const m = f.media_map[k]; const im = m && m.images ? m.images[0] : m && m.variants ? Object.values(m.variants)[0] : null;
          return `<article class="ca-ans"><div class="ca-row"><span class="ca-lv">${esc(v.group)}</span><b>${esc(v.name)}</b><code>${esc(k)}</code></div>
          <div class="ca-exq">${(v.examples || []).map(x => `<span>«${esc(x)}»</span>`).join('')}</div><p>${esc(v.answer)}</p>
          ${im && okImg(im.path) ? `<figure><img src="${esc(im.path)}" alt="" loading="lazy"><figcaption>${esc(im.caption || '')}</figcaption></figure>` : m && m.type === 'ex_art' ? '<small class="muted">그 운동의 시작·끝 그림 + 요령 한 줄이 붙어요</small>' : ''}</article>`; }).join('')}
        ${local.length ? `<h3 class="ca-sub">안전 안내·잡담(정해 둔 답)</h3>${local.map(([k, v]) => `<article class="ca-ans"><div class="ca-row"><code>${esc(k)}</code></div><p>${esc([].concat(v).join(' '))}</p></article>`).join('')}` : ''}`;
    },
    pics: () => `<p class="ca-count" id="caPicCount">그림 ${pics.length}장 · 운동 그림(시작·끝) ${C.exTips}종 요령</p><div class="ca-pics">${pics.filter(x => hit(x.k, x.caption)).map(x => `<figure>${okImg(x.path) ? `<img src="${esc(x.path)}" alt="" loading="lazy">` : ''}<figcaption><code>${esc(x.k)}</code>${esc(x.caption || '')}</figcaption></figure>`).join('')}</div>
      <h3 class="ca-sub">운동 요령 한 줄 (${Object.keys(f.ex_tips).length}개)</h3><div class="ca-tips">${Object.entries(f.ex_tips).filter(([k, v]) => hit(k, v)).map(([k, v]) => `<p><code>${esc(k)}</code>${esc(v)}</p>`).join('')}</div>`,
    words: () => `<p class="ca-count">낱말 규칙 ${C.wordRules}개 · 위에서부터 처음 맞는 규칙으로 갈래를 정해요</p><table class="ca-tb"><thead><tr><th>#</th><th>갈래</th><th>답 만드는 곳</th><th>낱말(정규식)</th></tr></thead><tbody>${f.words.rules.map((r, i) => hit(r.kind, r.re || '', (r.all || []).join(' ')) ? `<tr><td>${i + 1}</td><td><code>${esc(r.kind)}</code></td><td>${esc({ local: '앱(기록)', server: '코치 서버', fixed: '정해 둔 안내' }[r.where] || r.where)}</td><td><code class="re">${esc(r.re || (r.all || []).join('  +  '))}</code></td></tr>` : '').join('')}</tbody></table>
      <p class="ca-count">동네 이름 ${f.words.areas.length}개: ${esc(f.words.areas.join(', '))}</p>`,
    limits: () => `<table class="ca-tb"><thead><tr><th>항목</th><th>값</th><th>설명</th></tr></thead><tbody>${Object.entries(f.limits).filter(([k]) => !k.startsWith('_')).filter(([k, v]) => hit(k, v.label, v.note || '')).map(([k, v]) => `<tr><td>${esc(v.label)}</td><td><b>${esc(v.value)}</b></td><td>${esc(v.note || '')}</td></tr>`).join('')}</tbody></table>`,
    history: () => `<p class="ca-count">하네스 파일이 바뀔 때마다 자동으로 적혀요 (최근 ${H.history.length}개)</p>${H.history.map(h => `<article class="ca-hist"><div class="ca-row"><b>판 ${esc(h.version)}</b><small>${esc(when(h.at))}</small></div><ul>${(h.changes || []).map(c => `<li><code>${esc(c.file)}</code>${(c.items || []).map(it => `<div class="ca-diff"><b>${esc(it.op || '')} ${esc(it.k || '')}</b>${it.from != null ? `<s>${esc(String(it.from).slice(0, 200))}</s>` : ''}${it.to != null ? `<ins>${esc(String(it.to).slice(0, 200))}</ins>` : ''}</div>`).join('')}</li>`).join('')}</ul></article>`).join('') || '<div class="ca-empty">아직 바뀐 적이 없어요</div>'}`,
  };
  return `<div class="ca-head"><h1>코치 하네스</h1><p>코치가 쓰는 규칙·답·그림을 한눈에 보는 곳이에요. 코치 서버가 읽는 파일과 같은 원본이라, 파일이 바뀌면 새로고침만 하면 여기도 바뀌어요. 이 화면에서는 고칠 수 없어요(읽기 전용).</p>
    <div class="ca-meta" id="caMeta"><span>판 <b id="caVer">${esc(H.version)}</b></span><span>마지막 갱신 <b id="caUpd">${esc(when(H.updatedAt, true))}</b></span><span>답 갈래 <b id="caNAns">${C.answerKinds}</b></span><span>그림 <b id="caNPic">${pics.length}</b></span><span>낱말 규칙 <b>${C.wordRules}</b></span><span>규칙 문장 <b>${C.ruleItems}</b></span><span>앱 답 문장 <b>${C.localLines}</b></span><button class="ca-btn sm ghost" data-act="reload" id="caReload">새로고침</button></div></div>
    <nav class="ca-secs">${SECS.map(([k, l]) => `<button class="${A.sec === k ? 'on' : ''}" data-act="sec" data-v="${k}">${l}</button>`).join('')}</nav>
    <label class="ca-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="caQ" value="${esc(A.q)}" placeholder="찾기 — 낱말·답·갈래 이름" autocomplete="off" aria-label="찾기"></label>
    <div class="ca-body" id="caBody">${sec[A.sec]()}</div>`;
}

function draw() {
  if (!A.tok) { $('app').innerHTML = loginHTML(); return; }
  const T = [['mood', '마음 건강 알림'], ['report', '코치 신고함'], ['harness', '코치 하네스']];
  $('app').innerHTML = `<div class="ca"><aside class="ca-side"><b class="ca-logo">니짐내짐<small>코치 관리 · 시험판</small></b>${T.map(([k, l]) => `<a href="#${k}" class="${A.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${l}</a>`).join('')}<button class="ca-out" data-act="logout">나가기</button></aside>
    <main class="ca-main">${A.err ? `<div class="ca-empty err" id="caErr">${esc(A.err)}</div>` : A.tab === 'mood' ? moodHTML() : A.tab === 'report' ? reportHTML() : harnessHTML()}</main></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, v = b.dataset.v;
  if (a === 'login') return login();
  if (a === 'logout') { A.tok = ''; sessionStorage.removeItem('nj_coach_admin_tok'); A.hx = A.alerts = A.reports = null; return draw(); }
  if (a === 'tab') { e.preventDefault(); A.tab = v; history.replaceState(null, '', '#' + v); return load(); }
  if (a === 'sec') { A.sec = v; return draw(); }
  if (a === 'grp') { A.grp = v; return draw(); }
  if (a === 'reload') { A.hx = null; return load(true); }
  if (a === 'st') api(`/admin/v1/${b.dataset.k}/${encodeURIComponent(b.dataset.id)}`, { method: 'POST', json: { status: v } }).then(() => { toast(`«${v}»로 바꿨어요`); A[b.dataset.k === 'alerts' ? 'alerts' : 'reports'] = null; load(true); }, () => toast('못 바꿨어요'));
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.target.id === 'caPw' || e.target.id === 'caId')) login(); });
document.addEventListener('input', e => { if (e.target.id !== 'caQ') return; A.q = e.target.value; const body = $('caBody'); if (!body) return; const pos = e.target.selectionStart; draw(); const q = $('caQ'); q.focus(); q.setSelectionRange(pos, pos); });
if (A.tok) load(); else draw();

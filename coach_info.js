'use strict';
/* v1.24 코치 «내 정보»: 첫 대화로 성별·나이·키·몸무게 받기 · 내 정보 화면 · 그 정보로 계산(기준표는 coach_config.js)
   몸무게는 기존 S.bodyweight(무게 확인)와 같은 칸. 모르는 값은 null — 계산에 지어 넣지 않는다 */
const CC = COACH_CFG;
const ensureMe = () => { S.me = Object.assign({ sex: null, age: null, height: null, goal: null, asked: false, ob: null, noFood: [] }, S.me || {}); if (!Array.isArray(S.me.noFood)) S.me.noFood = []; };
const me = () => { ensureMe(); return { sex: S.me.sex, age: S.me.age, height: S.me.height, w: S.bodyweight || null }; };
const SEX_LABEL = { m: '남자', f: '여자', n: '선택 안 함' };
const ageBand = age => age == null ? 'unknown' : (CC.AGE_BANDS.find(([a, b]) => age >= a && age < b) || [0, 0, 'f60'])[2];
const GOAL_KEYS = ['cut', 'bulk', 'fit', 'keep'];
const goalLabel = k => (HX && HX.local.onboarding.goals || {})[k] || null;
const meSummary = (p = me()) => [p.sex ? SEX_LABEL[p.sex] : null, p.age ? `${p.age}살` : null, p.height ? `${+p.height.toFixed(1)}cm` : null, p.w ? kg(p.w) : null, S.me && S.me.goal ? goalLabel(S.me.goal) : null].filter(Boolean).join(' · ');
const kg2 = w => `${+w.toFixed(2)}kg`;   // 1.25kg 처럼 둘째 자리까지
const roundTo = (v, st, how = Math.round) => +(how(v / st + 1e-9) * st).toFixed(2);

/* ⑥ 처음 무게 범위 — 몸무게 없거나 기준표에 없는 운동이면 null(기존 «편한 무게로» 유지) */
function startRange(exId, p = me()) {
  const t = CC.BEGIN_1RM[exId], e = EX[exId]; if (!t || !e || !p.w) return null;
  const r1 = p.w * (p.sex === 'm' ? t.m : t.f) * CC.START_AGE_K[ageBand(p.age)], st = e.step || 2.5, mn = CC.MIN_W[exId] || st;
  let lo = Math.max(mn, roundTo(r1 * CC.START_PCT[0], st)), hi = Math.max(mn, roundTo(r1 * CC.START_PCT[1], st));
  if (hi < lo) hi = lo;
  return { lo, hi, bar: CC.BAR_IDS.includes(exId) && lo === mn && hi === mn };
}
const rangeTxt = r => r.lo === r.hi ? kg(r.lo) : `${+r.lo.toFixed(1)}~${kg(r.hi)}`;

/* ⑦ 올리는 폭 — 성별·몸무게 둘 다 모르면 null(기존 «10% 안쪽» 유지) */
function incOf(exId, p = me()) {
  if (!p.sex && !p.w) return null;
  const e = EX[exId], low = e && CC.LOWER_PARTS.includes(e.part);
  const big = p.sex === 'm' && p.w >= CC.INC_BIG.minW && (p.age == null || p.age < CC.INC_BIG.maxAge);
  return CC.INC[low ? 'lower' : 'upper'][big ? 'big' : 'small'];
}
const incPair = (p = me()) => { if (!p.sex && !p.w) return null; const big = p.sex === 'm' && p.w >= CC.INC_BIG.minW && (p.age == null || p.age < CC.INC_BIG.maxAge); return { up: CC.INC.upper[big ? 'big' : 'small'], low: CC.INC.lower[big ? 'big' : 'small'] }; };
/* 다음 무게·몸무게 대비 문장은 coach_core.js(하네스 문장) */

/* ⑨ 같은 부위 쉬는 시간 — 나이 모르면 null */
const restHours = (p = me()) => p.age == null ? null : CC.REST_H[ageBand(p.age)];
const needWarmup = (p = me()) => p.age != null && p.age >= CC.WARMUP_FROM;

/* ⑩ 유산소 kcal 대략치 — 몸무게 없으면 null */
function kcalOf(it, p = me()) {
  if (!p.w || !it.min) return null;
  /* v1.66: 속도·경사·파워·계단 수를 적은 기록은 경험치와 같은 식(engine.js cardioMET)으로 MET 를 구한다.
     칼로리는 보상이 아니라 어림값이라 경험치용 하한(1.0배)·상한(2.4배)은 안 씌우고, 자전거는 고정 70kg 대신 내 몸무게로 계산 */
  const m2 = it.iv ? cardioMET(it, p.w) : null;
  if (m2 != null) return Math.round(m2 * p.w * it.min / 60 / 10) * 10;
  let met = CC.MET[it.ex]; if (met == null) return null;
  if (it.km && ['treadmill', 'run'].includes(it.ex)) { const kmh = it.km / (it.min / 60); met = [...CC.MET_BY_KMH].reverse().find(([v]) => kmh >= v)[1]; }
  else met *= CC.MET_K[it.level || 'normal'] || 1;
  return Math.round(met * p.w * it.min / 60 / 10) * 10;
}

/* ③ «알려 주면 더 정확히» 안내 — 항목마다 대화 1번만(대화 지우기 전까지) */
function hintOnce(key) { const c = S.coach; c.hinted = c.hinted || {}; if (c.hinted[key]) return null; c.hinted[key] = 1; return T('hint.' + key); }

/* ===== 첫 대화(coachAgree 바로 뒤) ===== */
/* 질문 문장은 하네스 onboarding — 하네스를 받은 뒤에 꺼낸다 */
const OB_META = [{ k: 'sex' }, { k: 'age', unit: '살', ph: '예: 32', mode: 'numeric' }, { k: 'height', unit: 'cm', ph: '예: 168.5', mode: 'decimal' }, { k: 'weight', unit: 'kg', ph: '예: 62.5', mode: 'decimal' }, { k: 'goal' }];
const OB_Q = { get length() { return OB_META.length; } };
OB_META.forEach((m, i) => Object.defineProperty(OB_Q, i, { get: () => ({ ...m, q: TOB('q.' + m.k) }) }));
const LATER_T = () => TOB('later');
function obStart() {
  ensureMe();
  S.me.ob = { step: 0, skips: 0, log: [
    { who: 'bot', lines: TOB('intro1') },
    { who: 'bot', lines: TOB('intro2') },
    { who: 'bot', lines: OB_Q[0].q, small: LATER_T() },
  ] };
}
/* 값 검사 — 맞으면 {v}, 아니면 캐릭터 말 */
function checkVal(k, raw) {
  const t = String(raw).trim().replace(/\s/g, '').replace(',', '.').replace(/(kg|cm|살|세)$/i, '');   // harness-ok: 입력값에서 단위 떼기
  const [lo, hi] = CC.RANGE[k], nm = { age: '나이', height: '키', weight: '몸무게' }[k], u = { age: '살', height: 'cm', weight: 'kg' }[k];   // harness-ok: 칸 이름(나이·키·몸무게)
  if (!t) return { msg: TOB('check.empty', { nm }) };
  if (k === 'age' ? !/^\d{1,3}$/.test(t) : !/^\d{1,3}(\.\d)?$/.test(t)) return { msg: k === 'age' ? TOB('check.ageNum') : TOB('check.num', { ex: k === 'height' ? '168.5' : '62.5' }) };
  const v = +t;
  if (v < lo || v > hi) return { msg: TOB('check.range', { nm, v, u, lo, hi }) };
  return { v };
}
const setVal = (k, v) => { ensureMe(); if (k === 'weight') S.bodyweight = v; else S.me[k] = v; if (k === 'goal') goalSync(); };
/* 목표는 코치 서버 메모(목표 칸)에도 적는다 — 코치가 답을 만들 때 읽는 곳. 못 보내면 표시해 두고 다음에 코치를 열 때 다시 */
function goalSync() {
  ensureMe(); S.me.goalDirty = true; save();
  if (typeof capi !== 'function') return Promise.resolve();
  return (goalSync.p = capi('/v1/profile', { method: 'POST', json: { goal: S.me.goal || null } }).then(r => r.json()).then(j => { if (j && j.ok) { S.me.goalDirty = false; S.me.goalSrv = j.goal || null; save(); } }).catch(() => {}));
}
function obAnswer(val, skip) {
  ensureMe(); const ob = S.me.ob; if (!ob) return;
  const Q = OB_Q[ob.step];
  if (skip) ob.log.push({ who: 'me', text: '나중에 할게' });   // harness-ok: 사용자 쪽 버튼 말
  else if (Q.k === 'sex') { setVal('sex', val); ob.log.push({ who: 'me', text: { m: '남자', f: '여자', n: '선택 안 할래' }[val] }); }   // harness-ok: 사용자 쪽 버튼 말
  else if (Q.k === 'goal') { setVal('goal', val); ob.log.push({ who: 'me', text: goalLabel(val) }); }
  else {
    ob.log.push({ who: 'me', text: String(val).trim() || '(빈칸)' });
    const r = checkVal(Q.k, val); if (r.msg) { ob.log.push({ who: 'bot', lines: [r.msg] }); return; }
    setVal(Q.k, r.v); ob.log[ob.log.length - 1].text = `${+r.v.toFixed(1)}${Q.unit}`;
  }
  if (skip || (Q.k === 'sex' && val === 'n')) {   // 건너뛰면 정확도 안내 — 처음 1번만 길게, 그 뒤는 짧은 말을 돌려 가며(같은 긴 문장 반복 X)
    const again = TOB('skip.again'), lines = ob.skips ? [again[(ob.skips - 1) % again.length]] : TOB('skip.first');
    if (ob.step + 1 < OB_Q.length) ob.log.push({ who: 'bot', lines });
    else S.coach.msgs.push({ who: 'bot', kind: 'obskip', localOnly: true, at: new Date().toISOString(), lines });   // «내 정보 저장» 꼬리표 없이 · 마지막 질문(목표)을 건너뛰면 첫 질문 화면이 바로 닫히니 대화에 남김
    ob.skips = (ob.skips || 0) + 1;
  }
  ob.step++;
  if (ob.step < OB_Q.length) { ob.log.push({ who: 'bot', lines: OB_Q[ob.step].q, small: LATER_T() }); return; }
  const sum = meSummary();
  const doneSum = TOB('done.sum', { sum }), lines = sum ? (ob.skips ? doneSum.slice(0, -1) : doneSum) : TOB('done.none');   // 건너뛸 때 이미 «내 정보» 길을 말했으면 마지막 줄 반복 안 함
  S.coach.msgs.push({ who: 'bot', kind: 'info', localOnly: true, at: new Date().toISOString(), lines });
  S.me.asked = true; S.me.ob = null;
  if (typeof coachFlushPending === 'function') Promise.race([goalSync.p, new Promise(r => setTimeout(r, 4000))]).finally(() => setTimeout(coachFlushPending, 0));   // 목표 저장이 서버에 닿은 뒤에 잡아 둔 질문을 보냄(먼저 가면 목표 없는 답이 나옴)
}
function coachObHTML(head, t, top) {
  const ob = S.me.ob, Q = OB_Q[ob.step], bot = m => `<div class="msg bot"><div class="cbox">${charFit(t, S.level, 30)}</div><div><div class="bub">${m.lines.map(esc).join('<br>')}${m.small ? `<small class="later">${esc(m.small)}</small>` : ''}</div></div></div>`;
  const log = ob.log.map(m => m.who === 'me' ? `<div class="msg me"><div class="bub">${esc(m.text)}</div></div>` : bot(m)).join('');
  const dock = Q.k === 'sex'
    ? `<div class="obbtns">${[['m', '남자'], ['f', '여자'], ['n', '선택 안 할래']].map(([v, l]) => `<button class="chip" data-act="obSex" data-v="${v}">${l}</button>`).join('')}</div>`   // harness-ok: 성별 버튼 이름
    : Q.k === 'goal'
    ? `<div class="obbtns obgoal">${GOAL_KEYS.map(v => `<button class="chip" data-act="obGoal" data-v="${v}">${esc(goalLabel(v))}</button>`).join('')}</div>`
    : `<div class="cin obin"><label class="obfield"><input id="obIn" type="text" inputmode="${Q.mode}" enterkeyhint="done" autocomplete="off" maxlength="6" placeholder="${Q.ph}" aria-label="${Q.k}"><i>${Q.unit}</i></label><button class="btn sm" data-act="obOk" id="obOk">확인</button></div>`;
  return `${top || subHead(esc(askTitle()))}<div class="sec">${head}
  <div class="chat" id="obChat">${log}</div>
  <div class="obdock" id="obDock"><div class="obprog2">${ob.step + 1}/${OB_Q.length}</div>${dock}<button class="btn ghost sm oblater" data-act="obSkip" id="obSkip">나중에 할게</button></div></div>`;
}

/* ===== ⑤ 내 정보 화면 ===== */
function vMyInfo() {
  const p = me(), field = (k, label, v, unit, mode, ph) => `<div class="row mirow" id="mi_${k}"><span>${label}</span><div class="mival"><label class="obfield"><input class="pin" data-k="${k}" type="text" inputmode="${mode}" enterkeyhint="done" autocomplete="off" maxlength="6" placeholder="${ph}" value="${v == null ? '' : +(+v).toFixed(1)}" aria-label="${label}"><i>${unit}</i></label>${v == null ? '' : `<button class="mix" data-act="meClear" data-v="${k}" aria-label="${label} 지우기">×</button>`}</div></div>`;
  return `${subHead('내 정보', S.infoFrom || 'settings', S.infoFrom === 'coach' ? '물어보기' : '설정')}<div class="sec">
  <div class="card" id="miCard"><div class="h2" style="font-size:16px;margin-top:0">${esc(chJo('이', '가'))} 아는 내 정보</div>
  <div class="muted" style="margin-bottom:6px">처음 무게·올리는 폭·쉬는 시간·몸 풀기·유산소 칼로리 계산과 목표에 맞춘 운동·먹는 얘기에만 써요 · 다른 회원에겐 안 보여요 · 비워 둔 건 안 써요</div>
  <div class="row mirow" id="mi_sex"><span>성별</span><div class="chips">${[['m', '남'], ['f', '여'], ['n', '선택 안 함']].map(([v, l]) => `<button class="chip ${p.sex === v ? 'on' : ''}" data-act="meSex" data-v="${v}">${l}</button>`).join('')}</div></div>
  ${field('age', '나이', p.age, '살', 'numeric', '비어 있음')}${field('height', '키', p.height, 'cm', 'decimal', '비어 있음')}${field('weight', '몸무게', p.w, 'kg', 'decimal', '비어 있음')}
  <div class="row mirow migoal" id="mi_goal"><span>운동 목표</span><div class="chips">${HX ? GOAL_KEYS.map(v => `<button class="chip ${S.me.goal === v ? 'on' : ''}" data-act="meGoal" data-v="${v}">${esc(goalLabel(v))}</button>`).join('') : '<span class="muted">불러오는 중…</span>'}</div></div>
  ${talkGoalNote()}
  <div class="row mirow mifood" id="mi_food"><span>못 먹는 음식</span><label class="obfield"><input class="pfood" type="text" enterkeyhint="done" autocomplete="off" maxlength="40" placeholder="예: 우유, 땅콩" value="${esc((S.me.noFood || []).join(', '))}" aria-label="못 먹는 음식"></label></div>
  <div class="muted" style="margin-top:8px">몸무게는 기록한 무게가 너무 무거울 때 «정말 맞아요?» 하고 묻는 데도 써요 · 비우면 70kg으로 봐요</div></div>
  <button class="btn ghost" data-act="coach" id="miToCoach">${esc(askTitle())}</button></div>`;
}
/* 대화로 말한 목표가 고른 목표보다 최근이면 코치는 그걸 먼저 본다 — 내 정보에도 그대로 알려 줌 */
function talkGoalNote() {
  const g = S.me.goalSrv; if (!g || g.src !== 'talk') return '';
  return `<div class="muted migoalnote" id="miGoalTalk">대화에서 마지막으로 말한 목표(«${esc(g.text.replace(/^목표: ?/, ''))}»)를 ${esc(chJo('이', '가'))} 먼저 봐요 · 위에서 고르면 그걸로 바뀌어요</div>`;
}
function goalPull() {   // 내 정보를 열 때 서버의 지금 목표(대화로 말한 것 포함)를 받아 옴
  if (typeof capi !== 'function') return;
  capi('/v1/profile').then(r => r.json()).then(j => { if (!j || !j.ok) return; ensureMe(); const before = JSON.stringify(S.me.goalSrv || null);
    if (S.me.goalDirty) return goalSync();
    S.me.goalSrv = j.goal || null; S.me.goal = j.goal && j.goal.src === 'profile' ? j.goal.key : null;   // 대화로 말한 목표가 더 최근이면 고른 칸은 비우고 그 말을 보여 줌
    if (JSON.stringify(S.me.goalSrv) !== before) { save(); if (S.sub === 'myinfo') render(); } }).catch(() => {});
}
SUB.myinfo = () => {
  if (!HX && !HX_ERR && typeof coachLoad === 'function') coachLoad().then(() => { if (S.sub === 'myinfo') render(); }, () => {});   // 설정에서 바로 오면 목표 이름(하네스)이 아직 없음 — 받아서 다시 그림
  if (Date.now() - (goalPull.at || 0) > 5000) { goalPull.at = Date.now(); setTimeout(goalPull, 0); }
  return vMyInfo();
};

/* 설정: 기존 «체중» 칸 → «내 정보» 카드로 옮김 */
const vSettingsCoach = SUB.settings;
SUB.settings = () => vSettingsCoach()
  .replace(/<div class="row"><div><span>체중 <span class="muted">\(선택\)<\/span><\/span>.*?<\/button><\/div><\/div>/, '')
  .replace('<div class="card" id="notiCard">', `<button class="card replink tap" data-act="myinfo" data-v="settings" id="myInfoCard"><div><b>내 정보</b><small>${esc(meSummary() || '아직 안 적었어요 · 적어 두면 ' + chJo('이', '가') + ' 무게를 더 정확히 맞춰 줘요')}</small></div><span class="muted">›</span></button><div class="card" id="notiCard">`);

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.closest('#evo') || b.disabled) return;
  const a = b.dataset.act, v = b.dataset.v;
  const H = {
    obSex: () => obAnswer(v),
    obOk: () => { const el = $('obIn'); obAnswer(el ? el.value : ''); },
    obSkip: () => obAnswer(null, true),
    obGoal: () => obAnswer(v),
    myinfo: () => { S.infoFrom = v || S.sub; return go('workout', 'myinfo'); },
    meSex: () => { ensureMe(); S.me.sex = S.me.sex === v ? null : v; toast(`저장했어요 · 이제 ${chJo('이', '가')} 이걸 보고 답해요`); },
    meGoal: () => { ensureMe(); setVal('goal', S.me.goal === v ? null : v); S.me.goalSrv = null; toast(S.me.goal ? `저장했어요 · 이제 ${chJo('이', '가')} 이 목표에 맞춰 답해요` : '지웠어요 · 목표는 이제 안 써요'); },
    meClear: () => { setVal(v, null); toast('지웠어요 · 이건 이제 계산에 안 써요'); },
  };
  if (!H[a]) return;
  e.stopImmediatePropagation(); ensureMe();
  if (H[a]() !== undefined) return;
  save(); render();
  if (a.startsWith('ob')) { const ch = $('obDock'); if (ch) ch.scrollIntoView({ block: 'end' }); const i = $('obIn'); if (i && a !== 'obSkip' && S.me.ob) i.focus({ preventScroll: true }); }
}, true);
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'obIn') { e.preventDefault(); $('obOk').click(); }
  if (e.target.classList && (e.target.classList.contains('pin') || e.target.classList.contains('pfood'))) { e.preventDefault(); e.target.blur(); }
});
/* 내 정보 숫자 칸: 확정(change)에 검사·저장. 틀리면 이전 값으로 돌리고 안내 */
/* 못 먹는 음식: 쉼표로 나눠 최대 8개(한 개 10자) — 코치가 먹는 얘기·집밥 메뉴에서 뺀다 */
document.addEventListener('change', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('pfood')) return;
  ensureMe(); S.me.noFood = [...new Set(el.value.split(/[,，、\/]+/).map(x => x.trim().slice(0, 10)).filter(Boolean))].slice(0, 8); save();
  if (typeof coachSyncRecords === 'function') coachSyncRecords();
  toast(S.me.noFood.length ? `저장했어요 · ${chJo('이', '가')} 먹는 얘기에서 빼고 말해요` : '지웠어요');
});
document.addEventListener('focusin', e => { if (e.target.classList && e.target.classList.contains('pin')) setTimeout(() => e.target.select(), 0); });
document.addEventListener('change', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('pin')) return;
  const k = el.dataset.k;
  if (!el.value.trim()) { setVal(k, null); toast('지웠어요 · 이건 이제 계산에 안 써요'); }
  else { const r = checkVal(k, el.value); if (r.msg) toast(r.msg.replace(/ ?🙂/, '').replace('줄래? 소수점', '주세요 · 소수점').replace('줄래?', '주세요').replace('한 자리까지 돼 (', '한 자리까지 돼요 (').replace(/^음, (\S+)가 (\S+)\? 조금 이상한데 한 번만 다시 알려 주세요/, '$1 $2? 조금 이상해요. 한 번만 다시 적어 주세요').replace('눌러도 돼.', '눌러도 돼요.')); else { setVal(k, r.v); toast(`저장했어요 · 이제 ${chJo('이', '가')} 이걸 보고 답해요`); } }
  save();
  const redraw = () => { if (!document.activeElement || !document.activeElement.classList.contains('pin')) render(); };
  if (typeof ptrDown !== 'undefined' && ptrDown) setTimeout(redraw, 160); else redraw();
});

ensureMe();
if (S.me.ob && S.me.ob.skips == null) { S.me.ob = null; save(); }   // v2.36 전 첫 질문 기록(지운 말풍선·4문항)은 버리고 새로 시작
if (S.me.goalDirty) setTimeout(goalSync, 1500);
if (S.tab === 'workout' && ['myinfo', 'coach', 'settings'].includes(S.sub)) render();

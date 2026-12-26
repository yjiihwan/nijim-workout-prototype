'use strict';
/* v2.20 코치 핵심 — 규칙·답 문장·낱말 규칙·그림 지도는 코치 서버의 하네스(coach_harness/)가 원본.
   앱은 시작할 때 /v1/harness/public 을 받아 HX 에 두고 그대로 쓴다(앱 안에 답 문장·규칙 복사본 없음).
   여기 남은 건 «기록으로 숫자 계산» 뿐 — 문장은 전부 T('키')로 하네스에서 꺼낸다. */
const COACH_API = (() => {
  try { const q = new URLSearchParams(location.search).get('api'); if (q && /^http:\/\/localhost:\d{2,5}$/.test(q)) sessionStorage.setItem('nj_api', q); const s = sessionStorage.getItem('nj_api'); if (s) return s; } catch {}
  return 'https://coach-relay-staging.up.railway.app';
})();
const TOK_KEY = 'nj_coach_tok_' + (COACH_API.includes('localhost') ? 'local' : 'stg');
let HX = null, HX_ERR = null, HX_WAIT = null;
/* ===== 사용량(%) — 화면의 숫자·막대·막기는 모두 여기서만. 서버 lib/usage.js usePct 와 같은 식(test/usage.test.mjs 가 대조) =====
   쓴 양 ÷ 그 사람의 오늘 한도. 소수 버림 · 조금이라도 썼으면 최소 1 · 다 쓰기 전엔 최대 99 · 다 쓰거나 넘으면 100 */
function usePct(used, max) { return used >= max ? 100 : used > 0 ? Math.min(99, Math.max(1, Math.floor(used * 100 / max))) : 0; }
const quDay = () => typeof kstDay === 'function' ? kstDay() : new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
/* 서버가 준 {quota, quotaMax} 를 받는 곳은 여기 하나. 받은 날(한국)도 같이 적어 두어 0시가 지난 옛 값은 안 씀 */
function quSet(j) { if (!j || j.quota == null || j.quotaMax == null) return; Object.assign(S.coach, { used: j.quota, max: j.quotaMax, qDay: quDay() }); if (typeof ccQuota === 'function') ccQuota(); }
const quOn = () => !!S.coach && S.coach.max != null && S.coach.qDay === quDay();   // 오늘 서버에서 받은 값이 있음(없으면 무료 기준으로 짐작하지 않고 % 를 비워 둠)
const quPct = () => quOn() ? usePct(S.coach.used, S.coach.max) : null;
const quFull = () => quPct() === 100;
const quNoPhoto = () => quOn() && S.coach.max - S.coach.used < COACH_PHOTO_COST;   // 남은 사용량이 사진 1장 몫보다 적음
const quLabel = (k = 'used') => { const p = quPct(); return p == null || !HX ? '' : fillT(HX.plans.ui[k], { p }); };
const quPill = (cls = 'cc-quota', on = 'out', off = '') => { const t = quLabel(), k = quFull() ? on : off; return `<span class="${cls}${k ? ' ' + k : ''}" id="coachLeft"${t ? '' : ' style="visibility:hidden"'}>${esc(t || ' ')}</span>`; };
var COACH_PHOTO_COST = 3;   // 사진 1장 = 글 질문 3번 몫(하네스 limits.photo_counts_as)

/* ===== 하네스 문장 꺼내기 ===== */
function fillT(s, v) { return String(s).replace(/\{(\w+)(?:\|([^|}]+)\|([^}]+))?\}/g, (m, k, a, b) => { const x = v[k]; if (x == null) return ''; return a ? (a === '으로' ? `${x}${gjo(String(x), a, b)}` : jo(String(x), a, b)) : String(x); }); }
function T(key, v = {}) {
  if (!HX) throw new Error('harness_not_loaded');
  const s = HX.local.lines[key]; if (s == null) throw new Error('harness missing: ' + key);
  return Array.isArray(s) ? s.map(x => fillT(x, v)) : fillT(s, v);
}
const TU = (key, v = {}) => HX ? fillT(HX.local.ui[key] != null ? HX.local.ui[key] : '', v) : '';
const TOB = (key, v = {}) => { const s = HX.local.onboarding[key]; return Array.isArray(s) ? s.map(x => fillT(x, v)) : fillT(s, v); };
const KINDS_H = () => HX ? Object.fromEntries(Object.entries(HX.local.chips).filter(([, c]) => !c.med)) : {};
const MEDF = () => HX ? HX.local.fixed : {};

/* ===== 로그인 토큰(시험판: 처음 열면 시험 계정이 자동으로 생김) ===== */
async function coachTok(force) {
  let t = !force && localStorage.getItem(TOK_KEY);
  if (t) return t;
  const r = await fetch(COACH_API + '/v1/guest', { method: 'POST' }); const j = await r.json();
  if (!j.ok) throw new Error(j.why || 'guest');
  localStorage.setItem(TOK_KEY, j.token); if (typeof aiLoggedIn === 'function') aiLoggedIn(); return j.token;
}
async function capi(path, opt = {}) {
  // opt.wait: 답 기다리는 안전 상한(ms). 넘으면 요청을 끊고 «timeout» 오류 — 자동으로 다시 부르지 않음(손님이 «다시 물어보기»를 눌러야 1번)
  const ctl = opt.wait && window.AbortController ? new AbortController() : null, kill = ctl ? setTimeout(() => ctl.abort(), opt.wait) : 0;
  const go = async tok => fetch(COACH_API + path, { method: opt.method, signal: ctl ? ctl.signal : undefined, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + tok, ...(window.CC_SIM_NOW ? { 'X-Sim-Now': window.CC_SIM_NOW } : {}), ...(opt.json ? { 'Content-Type': 'application/json' } : {}) }, body: opt.json ? JSON.stringify(opt.json) : opt.body });
  try {
    let r = await go(await coachTok());
    if (r.status === 401) r = await go(await coachTok(true));
    return r;
  } catch (e) { if (ctl && ctl.signal.aborted) { const t = new Error('timeout'); t.timeout = true; throw t; } throw e; }
  finally { clearTimeout(kill); }
}
if (typeof aiLoggedIn === 'function') aiLoggedIn();   // 첫 화면은 이 파일보다 먼저 그려져 토큰을 모름 → 이미 로그인한 사람은 여기서 오늘의 한마디를 받음
const CC_WAIT_MS = 60000;   // 답 기다리는 안전 상한 하나(짧은 시간 제한 없음 — 그동안은 «답 준비 중» 표시)
function coachLoad() {
  if (HX) return Promise.resolve(HX);
  if (HX_WAIT) return HX_WAIT;
  HX_WAIT = capi('/v1/harness/public').then(r => r.json()).then(j => { if (!j.ok) throw new Error(j.why); HX = j; HX_ERR = null; COACH_PHOTO_COST = j.limits.photo_counts_as || 3; return HX; })
    .catch(e => { HX_ERR = String(e && e.message || e); HX_WAIT = null; throw e; });
  return HX_WAIT;
}

/* ===== 알아듣기: 하네스 words.json 을 위에서부터 ===== */
let CLS = null, CLS_FOR = null;
/* 인사·감사·짧은 대꾸·작별 낱말만으로 된 말인지 — 서버 classify.js smallOf 와 같은 규칙(낱말을 지워 남는 글자가 있으면 다른 말이 섞인 것) */
function smallOf(S, q) {
  if (!S || q.length > S.max) return null;
  const t = q.replace(S.ig, ''); if (!t) return S.laugh.test(q) ? 'ack' : null;
  const hit = new Set(), left = t.replace(S.re, (...a) => { const g = a[a.length - 1]; for (const k in g) if (g[k] !== undefined) hit.add(k); return ''; });
  if (left) return null;
  const k = ['bye', 'thanks', 'greet', 'ack'].find(x => hit.has(x));
  return !k || (k === 'ack' && q.includes('?')) ? null : k;
}
function classifyH(q, opt = {}) {
  const W = HX.words;
  if (CLS_FOR !== W) {
    const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exw = EX_DICT.flatMap(e => [e.name, ...(e.al || '').split(' ')]).map(w => w.replace(/\s/g, '')).filter(w => w.length >= 2);
    const M = Object.entries(W.macros || {}).filter(([k]) => k[0] === '@');
    const sub = s => { for (let n = 0; n < 3; n++) for (const [k, v] of M) s = s.split(k).join(v); return s.replace('@areas', W.areas.map(rx).join('|')).replace('@exercises', exw.map(rx).join('|')); };
    const Z = W.small;
    CLS = { exRe: new RegExp(exw.map(rx).join('|')),
      S: Z ? { max: Z.max, re: new RegExp(['bye', 'thanks', 'greet', 'fill', 'ack'].map(k => `(?<${k}>${Z[k].join('|')})`).join('|'), 'gi'), ig: new RegExp(Z.ignore, 'gu'), laugh: new RegExp(Z.laugh, 'u'), yesno: new RegExp(Z.yesno) } : null,
      rules: W.rules.map(r => ({ kind: r.kind, where: r.where, answerKey: r.answerKey || r.kind, group: r.group, small: r.small, notEx: r.notEx, all: (r.all || [r.re]).map(x => new RegExp(sub(x), r.flags || '')), not: r.not ? new RegExp(sub(r.not), r.flags || '') : null, nospace: (r.all || [r.re]).some(x => x.includes('@exercises')) })) };
    CLS_FOR = W;
  }
  q = String(q || ''); const qn = q.replace(/\s/g, '');
  const sm = opt.asked && CLS.S && CLS.S.yesno.test(q.replace(CLS.S.ig, '')) ? null : smallOf(CLS.S, q);
  const hit = CLS.rules.find(r => r.small ? r.small === sm : r.all.every((re, i) => re.test(r.nospace && i === 0 ? qn : q)) && !(r.not && r.not.test(q)) && !(r.notEx && CLS.exRe.test(qn)));
  return hit ? { kind: hit.answerKey, rule: hit.kind, where: hit.where, group: hit.group } : { kind: W.fallback.kind, rule: W.fallback.kind, where: W.fallback.where, group: W.fallback.group };
}
/* 이번 말의 갈래 — 서버 engine.routeOf 와 같은 규칙(코치가 바로 앞에서 물었으면 «응·아니»는 그 물음의 답 · «지금 내 위치로»는 바로 앞 근처 먹을 곳 질문의 이어 묻기) */
/* 반복 부탁에서 코치가 되물은 말(말풍선의 pend)의 답인지 — 서버 repeat.pendHit 과 같은 규칙 */
function ccPend(q, need) {
  const p = HX.words.parts.repeat; q = String(q || '').trim(); if (!p || !need || !q || q.length > p.pend_max) return false;
  if (!q.replace(new RegExp(p.pend_tokens, 'g'), '').replace(new RegExp(p.pend_ignore, 'g'), '')) return true;
  return need === 'what' && !new RegExp(p.what_not).test(q) && new RegExp(p.what_ok).test(q);
}
function ccRoute(q, o = {}) {
  q = String(q || ''); const ms = (o.msgs || []).filter(m => !m.localOnly && !m.err), full = !!o.full;
  const last = o.reply ? ms.find(m => m.id === o.reply.id) || o.reply : [...ms].reverse().find(m => m.who === 'bot' && m.id);
  if (last && last.pend && ccPend(q, last.pend) && classifyH(q).where !== 'fixed') return { kind: 'repeat_ans', rule: 'repeat_ans', where: 'server', group: '설정' };
  const asked = !full && !!last && (last.lines ? last.lines.join(' ') : String(last.text || '')).includes('?');
  const c = classifyH(q, { asked }), mp = HX.words.parts.eat && HX.words.parts.eat.myloc;
  if (c.kind !== 'eat_near' && mp && q.length <= 14 && new RegExp(mp).test(q)) {
    const prev = ms.filter(m => m.who === 'me' && m.text).slice(-3).reverse().find(m => classifyH(m.text).kind === 'eat_near');
    if (prev) return classifyH(`${prev.text} ${q}`);
  }
  return c;
}
const classify = q => classifyH(q).kind;   // 옛 이름(다른 화면이 부름)
const whereOf = kind => { const r = HX.words.rules.find(x => (x.answerKey || x.kind) === kind); return r ? r.where : 'server'; };
/* 하루 질문 횟수에 세는 말인지 — 서버 engine.counts 와 같은 목록(하네스 words.no_count) */
const FIND_K = /^(find_relax|find_near|find_area|find_station|find_condition|find_teacher|events|subscribe|trial|day_pass|new_centers|pass_types|eat_near|app_\w+|ask_limit)$/;   // 답 아래 «횟수에 안 들어가요» 꼬리표를 붙이는 갈래
function countsK(c, photo) { if (photo) return true; if (c.where === 'fixed') return false; return !HX.words.no_count.includes(c.rule || c.kind); }
/* «시작하기 전에»·«내 정보»는 처음 운동 질문 때만 — 찾기·혜택·인사·잡담은 바로 */
const WORKOUT_GROUPS = ['운동 코칭', '운동 지식', '기구 쓰기', '먹기·생활'];
const needsGate = (c, photo) => (photo || WORKOUT_GROUPS.includes(c.group)) && (!S.coach.agreed || !(S.me && S.me.asked));

/* ===== 기록으로 답 만들기(운동 코칭) — 계산은 그대로, 문장만 하네스 ===== */
const PLATEAU_WEEKS = 4;
function plateauEx(q) { return exHit(q) || 'bench'; }
function exHit(q) {
  const n = String(q || '').replace(/\s/g, '');
  const score = e => Math.max(0, ...[[e.name, 100], ...(e.al || '').split(' ').map(w => [w, 0])].map(([w, bonus]) => { w = w.replace(/\s/g, ''); return w.length >= 2 && n.includes(w) ? w.length + bonus : 0; }));
  const hit = EX_DICT.filter(e => e.mode === 'wr').map(e => [e, score(e)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1])[0];
  return hit ? hit[0].id : null;
}
function plateauReply(rs, ex) {
  const e = EX[ex], nm = e.name, sess = byDate(rs).filter(r => (r.items || []).some(it => it.ex === ex && doneSets(it).some(x => x.w > 0)));
  if (!sess.length) return [T('plateau.none', { nm }), T('plateau.none2')];
  const topOf = r => Math.max(...r.items.filter(it => it.ex === ex).flatMap(it => doneSets(it).map(x => x.w || 0)));
  const best = Math.max(...sess.map(topOf)), first = sess.find(r => topOf(r) === best), wks = Math.floor((dOf(TODAY) - dOf(first.date)) / (7 * DAY));
  if (sess.length < 2) return [T('plateau.once', { nm, date: md(first.date), best: kg(best) }), T('plateau.once2')];
  const ratio = bwRatioLine(rs, ex), ns = nextStepLine(ex, best);
  if (wks >= PLATEAU_WEEKS) return [T('plateau.stuck', { nm, best: kg(best), wks }), ns || T('plateau.stuckNext', { step: kg(e.step && e.step < 2.5 ? e.step : 2.5) }), T('plateau.stuck3'), ratio].filter(Boolean);
  return [T('plateau.ok', { nm, best: kg(best), date: md(first.date) }), T('plateau.ok2', { weeks: wks ? T('plateau.weeksN', { n: wks }) : T('plateau.weeks0') }), ratio].filter(Boolean);
}
function nextStepLine(exId, lastW, p = me()) {
  const inc = incOf(exId, p), e = EX[exId], st = e.step || 2.5; if (inc == null) return null;
  if (inc < st) return T('nextStep.small', { ex: e.name, st: kg(st), lw: kg(lastW), nw: kg(lastW + st) });
  return T('nextStep.inc', { ex: e.name, lw: kg(lastW), nw: kg(lastW + roundTo(inc, st)) });
}
function bwRatioLine(rs, exId, p = me()) {
  if (!p.w || !CC.BEGIN_1RM[exId]) return null;
  const top = (from, to) => Math.max(0, ...inRange(rs, from, to).flatMap(r => (r.items || []).filter(it => it.ex === exId).flatMap(it => doneSets(it).map(x => x.w || 0))));
  const now = top(addD(TODAY, -29), TODAY), prev = top(addD(TODAY, -59), addD(TODAY, -30)); if (!now) return null;
  const f = v => `${+(v / p.w).toFixed(2)}배`, nm = EX[exId].name;
  if (prev && now > prev) return T('bw.up', { ex: nm, now: f(now), prev: f(prev) });
  if (prev && now === prev) return T('bw.same', { ex: nm, now: f(now) });
  return T('bw.first', { ex: nm, now: f(now) });
}
function eqMachineLine(ids, ctx) {
  const hit = ids.slice(0, 2).map(id => [id, eqMachineFor(id, ctx)]).filter(x => x[1]); if (!hit.length) return null;
  return T('eq.machine', { list: hit.map(([id, m]) => T('eq.machineItem', { ex: EX[id].name, machine: /[가-힣]/.test(m.name) ? `'${m.name}'` : (HX.local.eqType[m.type] || HX.local.eqType['핀 머신']) })).join(', ') });
}
function eqAltReply(q, lastEx) {
  const c = eqCtx(), ex = exHit(q) || lastEx; if (!ex) return T('alt.askName');
  const e = EX[ex], alt = eqAlt(ex, c);
  if (!alt.length) return T('alt.none', { ex: e.name, part: e.part });
  const list = alt.map(id => EX[id].name).join('나 ').replace(/([가-힣A-Za-z)])나 /g, (m0, ch) => ch + (((ch.charCodeAt(0) - 0xAC00) % 28 > 0 && ch >= '가') ? '이나 ' : '나 '));   // harness-ok: 받침 따라 «나/이나» 고르기(문법)
  return [T('alt.pick', { ex: e.name, list }), T(alt.length > 1 ? 'alt.same2' : 'alt.same1', { part: e.part }), c.mode === 'equip' ? (eqMachineLine(alt, c) || T('alt.here', { center: c.center })) : null];
}
function coachReply(kind, q = '') {
  const ASK = HX.words.parts.asks;   // 질문이 콕 집어 물은 것(하네스)
  const rs = byDate(statRecs()), last = [...rs].filter(r => !r.demo).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0], none = !rs.length;
  const p4 = partSets(inRange(rs, addD(TODAY, -27), TODAY)), big = ['가슴', '등', '하체', '어깨'], lo = big.sort((a, b) => p4[a] - p4[b])[0], hi = [...big].sort((a, b) => p4[b] - p4[a])[0];
  const wk7 = partSets(inRange(rs, addD(TODAY, -6), TODAY)), askPart = (new RegExp(ASK.part).exec(q) || [])[1] || null, notYet = askPart || ['등', '가슴', '하체', '어깨'].find(p => !wk7[p]) || lo;   // 부위를 콕 집어 물었으면 그 부위로
  const EQ = typeof coachEqCtx === 'function' ? coachEqCtx() : eqCtx(), eqOn = EQ.mode === 'equip';
  const PICK0 = { 등: ['lat_pulldown', 'seated_row'], 가슴: ['bench', 'chest_press'], 하체: ['leg_press', 'squat'], 어깨: ['m_shoulder', 'lateral'] }[notYet], eqP = eqOn ? eqPickFor(PICK0, EQ) : { ids: PICK0, swaps: [] };
  const pick = eqOn ? eqP.ids.map(id => EX[id].name).join('·') : T('pick.' + notYet);
  const eqSay = !eqOn ? null : eqP.swaps.length ? T('eq.swap', { from: EX[eqP.swaps[0][0]].name, to: EX[eqP.swaps[0][1]].name }) : T('eq.here', { center: EQ.center });
  const eqMach = eqOn ? eqMachineLine(eqP.ids, EQ) : null;
  const lastWeek = weekReport(rs, addD(weekStart(TODAY), -7)), thisWeek = weekReport(rs, weekStart(TODAY)).sessions, run = streakDaysEnding(rs, todayDone() ? TODAY : addD(TODAY, -1));
  const bigSum = big.reduce((a, p) => a + p4[p], 0), allDone = ['등', '가슴', '하체', '어깨'].every(p => wk7[p]);
  const lastDays = last ? Math.round((dOf(TODAY) - dOf(last.date)) / DAY) : null;
  const lesson = [...rs].filter(r => r.v === 'lesson' && !r.ro).sort((a, b) => b.date.localeCompare(a.date))[0];
  const P = me(), H = k => { const h = hintOnce(k); return h ? { hint: h } : null; }, warm = needWarmup(P) ? T('warmup') : null;
  const lastTop = ex => { const r = rs.filter(x => (x.items || []).some(it => it.ex === ex && doneSets(it).some(y => y.w > 0))).slice(-1)[0]; return r ? Math.max(...r.items.filter(it => it.ex === ex).flatMap(it => doneSets(it).map(x => x.w || 0))) : 0; };
  const PICK_IDS = eqP.ids;
  const startList = ids => ids.map(id => [id, startRange(id, P)]).filter(x => x[1]);
  const barNote = l => l.some(([, r]) => r.bar) ? T('bar.note') : T('bar.light');
  const cardioOf = r => (r.items || []).filter(it => EX[it.ex] && EX[it.ex].mode === 'cardio' && it.min);
  const kcalLine = it => { const k = kcalOf(it, P); return k ? T('burn.line', { ex: EX[it.ex].name, min: it.min, kcal: k }) : null; };
  const ex = ids => ({ ex: ids });
  const nextAns = () => {
    if (none) { const l = startList(PICK_IDS); if (!l.length) return [T('next.none'), T('next.noneTry', { pick }), eqSay, eqMach, H('w'), ex(PICK_IDS)];
      return [T('next.none'), T('next.noneRange', { list: l.map(([id, r]) => `${EX[id].name} ${rangeTxt(r)}`).join(', ') }), eqSay, eqMach, barNote(l), warm, !P.sex ? H('sex') : null, ex(PICK_IDS)]; }
    const base = askPart ? [T('next.part', { part: askPart, pick })] : allDone ? [T('next.allDone'), T('next.allDone2', { lo, pick })] : [T('next.notYet', { part: notYet }), T('next.notYet2', { pick })];
    const fresh = startList(PICK_IDS.filter(id => !lastTop(id)));
    return [...base, eqSay, eqMach, fresh.length ? T('next.fresh', { list: fresh.map(([id, r]) => `${EX[id].name} ${rangeTxt(r)}`).join(', ') }) : null, warm, !fresh.length && !P.w && PICK_IDS.some(id => !lastTop(id) && COACH_CFG.BEGIN_1RM[id]) ? H('w') : null, ex(PICK_IDS)];
  };
  const safetyAns = () => {
    const when = new RegExp(ASK.when).test(q) ? T('safety.when') : null;
    const ip = incPair(P); if (!ip) return [when, ...T('safety.noInfo'), H('w')];
    const exi = exHit(q) || [...rs].reverse().flatMap(r => (r.items || []).filter(it => EX[it.ex] && EX[it.ex].mode === 'wr' && doneSets(it).some(x => x.w > 0)).map(it => it.ex))[0];
    const basis = [P.sex === 'm' ? T('sex.m') : P.sex === 'f' ? T('sex.f') : '', P.w ? kg(P.w) : ''].filter(Boolean).join('·');
    const lw = exi ? lastTop(exi) : 0;
    return [when, T('safety.inc', { lead: basis ? T('safety.basis', { basis }) : T('safety.basisNone'), up: kg2(ip.up), low: kg2(ip.low) }), lw ? nextStepLine(exi, lw, P) : T('safety.askStart'), T('safety.slow'), !P.w ? H('w') : null];
  };
  const restAns = () => {
    const rh = restHours(P), old = !last ? T('rest.none') : run >= 3 ? T('rest.run3', { run }) : [run ? T('rest.runN', { run }) : (lastDays ? T('rest.lastDays', { d: lastDays }) : T('rest.today')), T('rest.okToday')];
    if (rh == null) return [...old, H('age')];
    if (!last) return [old[0], T('rest.firstH', { rh }), warm];
    if (run >= 3) return [...old, T('rest.run3H', { span: { 24: T('rest.span24'), 48: T('rest.span48'), 72: T('rest.span72') }[rh] || T('rest.spanH', { rh }) })];
    const recent = {}; for (let d = 0; d * 24 < rh; d++) { const ps = partSets(inRange(rs, addD(TODAY, -d), addD(TODAY, -d))); ['가슴', '등', '하체', '어깨'].forEach(p => { if (ps[p] && recent[p] == null) recent[p] = d; }); }
    const blocked = Object.keys(recent), free = ['가슴', '등', '하체', '어깨'].filter(p => !blocked.includes(p));
    return [old[0], blocked.length ? T('rest.blocked', { parts: blocked.join('·'), rh, free: free.length ? free.join('·') : T('rest.freeNone') }) : T('rest.allFree', { rh }), warm];
  };
  const startAns = () => {
    const exi = exHit(q) || 'bench', e = EX[exi], lw = lastTop(exi);
    if (eqOn && !exAvail(exi, EQ)) { const a = eqAlt(exi, EQ), r0 = a.length ? startRange(a[0], P) : null;
      return [T('start.noMachine', { center: EQ.center, ex: e.name }), a.length ? T('start.altList', { part: e.part, list: a.map(id => EX[id].name).join('·') }) : T('start.askTeacher'),
        eqMachineLine(a, EQ), r0 ? T('start.altRange', { ex: EX[a[0]].name, range: rangeTxt(r0) }) : a.length ? T('start.alt15') : null, warm, ex(a)]; }
    if (lw) return [T('start.last', { ex: e.name, w: kg(lw) }), nextStepLine(exi, lw, P) || T('start.lastSlow'), ex([exi])];
    const r = startRange(exi, P);
    if (r) return [T('start.range', { ex: e.name, range: rangeTxt(r) }), barNote([[exi, r]]), warm, !P.sex ? H('sex') : null, ex([exi])];
    if (!P.w) return [T('start.noW', { ex: e.name }), T('start.noW2'), H('w'), ex([exi])];
    return [T('start.noBase', { ex: e.name }), T('start.noBase2'), ex([exi])];
  };
  const burnAns = () => {
    const r = [...rs].reverse().find(x => cardioOf(x).length); if (!r) return T('burn.none');
    const it = cardioOf(r)[0], k = kcalLine(it);
    return k ? [T('burn.dateLine', { date: md(r.date), line: k }), T('burn.warn')] : [T('burn.noW', { date: md(r.date), ex: EX[it.ex].name, min: it.min }), T('burn.noW2')];
  };
  const sessAns = () => {
    if (!last) return T('session.none');
    const cd = cardioOf(last)[0], wr = (last.items || []).find(it => COACH_CFG.BEGIN_1RM[it.ex] && doneSets(it).some(x => x.w > 0));
    return [T('session.did', { date: md(last.date), summary: last.summary.split(' · ')[0] }), T('session.xp', { place: placeBase(last.place), xp: fmt(last.xp) }), T('session.more'), cd ? (kcalLine(cd) || H('w')) : null, wr ? bwRatioLine(rs, wr.ex, P) : null];
  };
  const wrTops = () => { const m = {}; rs.forEach(r => (r.items || []).forEach(it => { if (!EX[it.ex] || EX[it.ex].mode !== 'wr') return; const t = Math.max(0, ...doneSets(it).map(x => x.w || 0)); if (!t) return; (m[it.ex] = m[it.ex] || []).push({ date: r.date, w: t }); })); return m; };
  const recordAns = () => {
    if (run >= 2) return T('record.run', { run });
    const Tp = wrTops(), best = Object.entries(Tp).map(([exi, a]) => { const b = Math.max(...a.map(x => x.w)); return { ex: exi, w: b, date: a.find(x => x.w === b).date }; }).sort((a, b) => b.w - a.w)[0];
    return best ? T('record.best', { ex: EX[best.ex].name, w: kg(best.w), date: md(best.date) }) : T('record.none');
  };
  const totalAns = () => {
    const sum = rs.reduce((a, r) => a + (r.items || []).reduce((b, it) => b + doneSets(it).reduce((c, x) => c + (x.w || 0) * (x.r || 0), 0), 0), 0);
    if (!sum) return T('total.none');
    return sum >= 1000 ? [T('total.ton', { t: (Math.round(sum / 100) / 10).toLocaleString() }), T('total.tonMore', { elephant: sum >= 4000 ? T('total.elephant') : '' })] : T('total.kg', { kg: Math.round(sum).toLocaleString() });
  };
  const bodyAns = () => {
    const up = Object.entries(wrTops()).map(([exi, a]) => { const s = [...a].sort((x, y) => x.date.localeCompare(y.date)); return { ex: exi, from: s[0].w, to: Math.max(...s.map(x => x.w)) }; }).filter(x => x.to > x.from).sort((a, b) => (b.to - b.from) - (a.to - a.from))[0];
    if (!rs.length) return T('body.none');
    return up ? T('body.up', { ex: EX[up.ex].name, from: kg(up.from), to: kg(up.to) }) : T('body.same');
  };
  const planAns = () => { const pt = T('plan.parts').find(x => q.includes(x)); return [pt ? T('plan.part', { part: pt }) : T('plan.any'), T('plan.2')]; };
  if (HX.local.talk[kind]) return HX.local.talk[kind].slice();
  return ({
    record: recordAns, total: totalAns, body: bodyAns, plan: planAns,
    session: sessAns, next: nextAns, safety: safetyAns, rest: restAns, start: startAns, burn: burnAns,
    alt: () => eqAltReply(q, [...rs].reverse().flatMap(r => (r.items || []).filter(it => EX[it.ex] && EX[it.ex].mode === 'wr').map(it => it.ex))[0]),
  }[kind] || (() => ({
    week: [new RegExp(ASK.this_week).test(q) ? (thisWeek ? T('week.now', { n: thisWeek }) : T('week.now0')) : null].concat(!lastWeek.sessions ? T('week.none') : [T('week.n', { n: lastWeek.sessions }), lastWeek.missing.length ? T('week.missing', { parts: lastWeek.missing.join('·') }) : T('week.all'), T('week.more')]),
    plateau: plateauReply(rs, plateauEx(q)),
    balance: !bigSum ? T('balance.none') : [T('balance.hi', { hi, n: p4[hi] }), p4[lo] ? T('balance.lo', { lo, n: p4[lo] }) : T('balance.lo0', { lo })],
    lesson: lesson ? T('lesson.yes', { date: md(lesson.date), xp: fmt(lesson.xp) }) : T('lesson.none'),
  }[kind] || [])))().filter(x => x != null);
}
/** 앱이 기록으로 바로 만드는 답(운동 코칭·인사 등) — {lines, hint, ex} */
function localAnswer(q, kind) {
  if (MEDF()[kind]) return { lines: MEDF()[kind].slice(), fixed: true };
  const out = coachReply(kind, q);
  const exo = out.find(x => x && x.ex);
  return { lines: out.filter(x => typeof x === 'string'), hint: (out.find(x => x && x.hint) || {}).hint || null, ex: exo ? exo.ex : null };
}
/* 옛 ask(바로 저장) — 시험 도구·옛 화면 호환용. 새 대화는 coach_chat.js ccFlow 가 서버와 같이 처리 */
function ask(q, kind) {
  const c = S.coach; q = String(q || '').trim().slice(0, 80); if (!q) return;
  const cl = kind ? { kind, where: whereOf(kind) } : classifyH(q); kind = cl.kind;
  const fixed = !!MEDF()[kind];
  if (!fixed && quFull()) return toast(TU('fullToast'));
  c.msgs.push({ who: 'me', text: q });
  if (fixed) c.msgs.push({ who: 'bot', lines: MEDF()[kind], fixed: true, kind });
  else { c.used++; const a = cl.where === 'local' ? localAnswer(q, kind) : { lines: T('unknown') }; c.msgs.push({ who: 'bot', lines: a.lines, hint: a.hint || null, kind }); }
  c.msgs = c.msgs.slice(-200);
}

/* ===== 서버에 내 기록 요약 보내기(본인 것만 — 서버는 토큰의 본인 칸에 저장) ===== */
function recSummary() {
  const rs = byDate(statRecs()).filter(r => !r.demo).slice(-40);
  const out = { sessions: rs.map(r => { const parts = new Set(), ex = [];
    (r.items || []).forEach(it => { const e = EX[it.ex]; if (!e) return; parts.add(e.part); const ds = doneSets(it), top = Math.max(0, ...ds.map(x => x.w || 0)), t = ds.find(x => (x.w || 0) === top) || {};
      const rl = ds.filter(x => (x.w || 0) === top).map(x => +x.r || 0).filter(n => n > 0).slice(0, 10);   // 최고 무게 세트들 횟수(앞→뒤) — 서버가 «목표 횟수 다 못 채움»을 판정
      ex.push({ name: e.name, top, ...(t.r ? { reps: +t.r || 0 } : {}), ...(rl.length > 1 ? { rl } : {}), ...(ds.length ? { sets: ds.length } : {}), ...(it.min ? { min: +it.min || 0 } : {}), ...(e.mode === 'wr' ? { wr: 1 } : {}) }); });
    return { date: r.date, parts: [...parts], ex }; }),
    bodyweight: S.bodyweight ? [{ date: TODAY, w: S.bodyweight }] : [] };
  try { const g = typeof coachGymSummary === 'function' ? coachGymSummary() : null; if (g) out.gym = g; } catch {}
  if (typeof ensureMe === 'function') { ensureMe(); out.me = { age: S.me.age ?? null, sex: S.me.sex ?? null, height: S.me.height ?? null, noFood: (S.me.noFood || []).slice(0, 8) }; }
  return out;
}
let REC_SENT = '';
function coachSyncRecords() {
  try { const s = recSummary(), k = JSON.stringify(s); if (k === REC_SENT) return Promise.resolve(); REC_SENT = k; return capi('/v1/records', { method: 'POST', json: { summary: s } }).catch(() => { REC_SENT = ''; }); } catch { return Promise.resolve(); }
}

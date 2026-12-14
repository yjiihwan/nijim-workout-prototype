'use strict';
/* v2.16 짝꿍 대화창 — 상단 캐릭터 고정 영역 + 상태 6종(평소·입력 중·생각 중·답 쓰는 중·답 끝·오류) + ••• 표시.
   기준본 = design nijim_coach_chat_states_20261214 preview/index.html · 값 = motion_spec.md (아래 상수 이름도 같게).
   답은 지금처럼 기기 안 규칙(screens2.js ask)이 바로 만든다 — 여기서는 «생각 → 답 쓰는 중 → 흘러나옴 → 끝» 순서로 보여 주기만 한다.
   상태 그림은 뭉치 Lv.10 단계(정본 부품으로 만든 스프라이트)만 있다 → 그 밖의 캐릭터·레벨이면 지금 쓰는 그림에 표정만 바꿔 같은 자리·같은 이름표 글로 보여 준다. */
const CC_DIR = 'assets/coach_chat/';
const CC_SPR = {   // sprites_2x24/sprites.json 값(칸 256px = CSS 128의 2배, 12칸 줄바꿈)
  idle: { n: 77, cols: 12, loop: 1, fps: 24.062 }, listen: { n: 58, cols: 12, loop: 1, fps: 24.167 },
  think: { n: 48, cols: 12, loop: 1, fps: 24.0 }, type: { n: 48, cols: 12, loop: 1, fps: 24.0 },
  done: { n: 24, cols: 12, loop: 0, fps: 24.0 }, error: { n: 58, cols: 12, loop: 1, fps: 24.167 },
};
const CC_CELL = 128;
const CC_TOP = { solid: 246, fade: 16, short: 60 };   // 덮개: y 246까지 불투명 + 16px 흐림. 짧은 말풍선 = 높이 ≤ 60
const CC_XFADE = 0.12;
const CC_T = { thinkMin: 0.6, think: 0.9, write: 1.0, stream: 34, done: 1.0, react: 0.32, spark: 0.6 };   // 기기 안 답이라 «생각» 0.9초·••• 1.0초를 보여 준 뒤 초당 34자로 흘림
const CC_LABEL = { think: '생각 중', type: '답 쓰는 중', answer: '답하는 중', error: '연결이 끊겼어요' };
const ccReduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const ccSprite = () => S.type === 'mungchi' && cutOf(S.level) === '10' && !S.placeholder;   // 착용 아이템은 상태 그림에 안 그려짐(스프라이트에 아이템 없음)
const CCS = { demo: false, st: 'idle', t0: 0, prev: null, busy: false, failNext: false, pill: '', raf: 0, timers: [], stream: null, decoded: false };
const ccNow = () => performance.now() / 1000;
const ccLeft = () => Math.max(0, COACH_MAX - S.coach.used);

/* ===== 그리기(HTML) ===== */
// v2.18 숫자+단위(65.7톤·57.5kg·10/23·180 XP)는 줄 끝에서 갈리지 않게 한 덩어리로 묶는다
const CC_NUM = /\d+(?:[.,:/]\d+)*(?:\s?(?:톤|kg|km|cm|kcal|XP|회|세트|분|초|번|개|일|주|시간|%|명|위|단계|층|살))?/g;
function ccTxt(s) { s = String(s); let o = '', i = 0; s.replace(CC_NUM, (m, at) => { o += esc(s.slice(i, at)) + `<span class="cc-nw">${esc(m)}</span>`; i = at + m.length; return m; }); return o + esc(s.slice(i)); }
function ccBubble(m, i) {
  if (m.who === 'me') return `<div class="cc-msg me${m.react ? ' r' : ''}" data-i="${i}"><div class="cc-bub">${esc(m.text)}${m.react ? `<span class="cc-react">${m.react}</span>` : ''}</div></div>`;
  if (m.err) return `<div class="cc-msg" data-i="${i}"><div class="cc-bub">앗, 연결이 잠깐 끊겼어. 한 번만 다시 보내 줄래?<span class="cc-sub">이번 질문은 남은 횟수에서 빠지지 않았어요</span><button class="cc-retry" data-act="ccRetry" data-v="${i}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>다시 보내기</button></div></div>`;
  const tag = m.fixed ? '🛡 안전 안내 · 질문 횟수는 줄지 않아요' : m.kind === 'info' ? '내 정보 저장 · 질문 횟수는 줄지 않아요' : '';
  return `<div class="cc-msg" data-i="${i}"><div class="cc-bub"><span class="cc-txt">${m.lines.map(ccTxt).join('<br>')}</span>${m.hint ? `<span class="cc-sub">${esc(m.hint)}</span>` : ''}${tag ? `<span class="cc-sub">${tag}</span>` : ''}</div></div>`;
}
function ccFace(st) {   // 스프라이트가 없을 때: 지금 그림 + 표정만
  return charFit(S.type, S.level, 116, st === 'done' ? 'excited' : st === 'error' ? 'meh' : null);
}
function ccView() {
  const c = S.coach, nm = CH[S.type].name, left = ccLeft(), full = left <= 0;
  const lastErr = c.msgs.length && c.msgs[c.msgs.length - 1].err;
  if (lastErr) CCS.st = 'error'; else if (CCS.st === 'error') CCS.st = 'idle';
  const greet = { who: 'bot', lines: [realRecs().length ? '안녕! 네가 운동한 건 내가 다 기억해. 궁금한 거 편하게 물어봐 💬' : '안녕! 이제부터 네 운동은 내가 다 기억할게. 궁금한 거 편하게 물어봐 💬'] };
  const sum = meSummary();
  const tools = `<div class="cc-tools">
    <div class="cc-links"><button class="cc-link" data-act="myinfo" data-v="coach" id="coachInfo">내 정보 · ${esc(sum ? '고치기' : '안 적음')}</button><button class="cc-link" data-act="report" data-v="coach">주간 리포트</button><button class="cc-link demo demoonly" data-act="ccDemo" aria-expanded="${CCS.demo ? 'true' : 'false'}">🧪 시연 도구 ${CCS.demo ? '접기' : '열기'}</button></div>
    ${CCS.demo ? `<div class="cc-demobox">${demoCard('남은 횟수', 'coachUsed', String(c.used), [['3', '17번 남음'], ['19', '1번 남음'], ['20', '20번 도달']])}
    <div class="cc-demo"><button class="btn sm ghost demochip" data-act="coachClear">🧪 대화 지우기</button><button class="btn sm ghost demochip" data-act="ccFail" id="ccFail">🧪 다음 질문은 연결 끊김</button><button class="btn sm ghost demochip" data-act="coachReset">🧪 첫 진입 고지 다시</button><button class="btn sm ghost demochip" data-act="coachNewUser" id="coachNewUser">🧪 새 사용자(기록 0)</button></div><p class="cc-failnote${CCS.failNext ? ' on' : ''}" id="ccFailNote" aria-live="polite">다음 질문 1번은 연결이 끊긴 것처럼 보여 줘요 (시연)</p></div>` : ''}
    ${eqCoachCard()}
    <div class="cc-note">의학적 조언이 아니에요 · 통증이나 병에 관한 질문에는 미리 정해 둔 안내만 드려요</div></div>`;
  const chips = `<div class="cc-chips" id="ccChips">${Object.entries(KINDS).filter(([k]) => k !== 'alt' || eqCtx().mode === 'equip').map(([k, v]) => `<button class="cc-chip" data-act="coachQ" data-v="${k}" ${full ? 'disabled' : ''}>${esc(v.q)}</button>`).join('')}<button class="cc-chip med" data-act="coachQ" data-v="pain">무릎이 아파</button><button class="cc-chip med" data-act="coachQ" data-v="disease">고혈압 있는데 괜찮아?</button></div>`;
  const pill = CCS.st === 'error' ? CC_LABEL.error : '';
  return `<div class="ccw${ccSprite() ? ' spr' : ' still'}" id="cc">
  <div class="cc-list" id="ccList"><div class="cc-pad"></div>${tools}<div class="cc-chat" id="ccChat">${ccBubble(greet, -1)}${c.msgs.map(ccBubble).join('')}</div>
    ${full ? `<div class="cc-full" id="coachFull">이번 달 질문 ${COACH_MAX}번을 다 썼어요. <b>다음 달 1일</b>에 다시 ${COACH_MAX}번 생겨요.<br>아프거나 불편하면 운동을 멈추고 센터 선생님에게 말해 주세요.</div>` : ''}</div>
  <div class="cc-top"><div class="cc-fade"></div>
    <button class="cc-back" data-act="back" data-v="" id="backBtn" aria-label="운동기록으로"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
    <span class="cc-quota${full ? ' out' : ''}" id="coachLeft">남은 질문 ${left}/${COACH_MAX}</span>
    <div class="cc-ava" id="ccAva" role="img" aria-label="${esc(nm)}"><div class="cc-disc"></div><div class="cc-ch" id="ccA"></div><div class="cc-ch" id="ccB"></div></div>
    <div class="cc-tag${pill ? ' two' : ''}" id="ccTag"><b>${esc(nm)}</b><small id="ccTagS" class="${CCS.st === 'error' ? 'err' : ''}">${pill}</small></div>
  </div>
  <div class="cc-bottom" id="ccBottom">${chips}
    <div class="cc-bar" id="coachIn"><input id="coachQ" placeholder="${full ? '다음 달에 다시 물어볼 수 있어요' : `${esc(nm)}에게 물어보기`}" maxlength="80" autocomplete="off" enterkeyhint="send" ${full ? 'disabled' : ''}><button class="cc-send" data-act="coachSend" id="ccSend" aria-label="보내기" ${full ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></div>
  </div></div>`;
}

/* ===== 캐릭터 그림 ===== */
function ccPaint(el, st, lt, op) {
  if (!el) return;
  if (!ccSprite()) { if (el.dataset.st !== st) { el.innerHTML = ccFace(st); el.dataset.st = st; } el.style.opacity = op; return; }
  if (ccReduce()) {   // 모션 줄이기: 정지 그림 1장, 투명도만
    if (el.dataset.st !== st) { el.style.backgroundImage = `url(${CC_DIR}state_${st}.png?v=${VER})`; el.style.backgroundSize = `${CC_CELL}px ${CC_CELL}px`; el.style.backgroundPosition = '0 0'; el.dataset.st = st; }
    el.style.opacity = op; return;
  }
  const P = CC_SPR[st]; let i = Math.floor(lt * P.fps + 1e-6); i = P.loop ? ((i % P.n) + P.n) % P.n : Math.min(P.n - 1, Math.max(0, i));
  if (el.dataset.st !== st) { el.style.backgroundImage = `url(${CC_DIR}sprite_${st}.webp?v=${VER})`; el.style.backgroundSize = `${P.cols * CC_CELL}px ${Math.ceil(P.n / P.cols) * CC_CELL}px`; el.dataset.st = st; }
  el.style.backgroundPosition = `${-(i % P.cols) * CC_CELL}px ${-Math.floor(i / P.cols) * CC_CELL}px`; el.style.opacity = op;
}
function ccFrame() {
  CCS.raf = 0;
  const A = $('ccA'), B = $('ccB'); if (!B) return;
  const now = ccNow(), lt = now - CCS.t0;
  if (CCS.st === 'done' && lt >= CC_T.done) ccSet('idle');
  let a = 1; if (CCS.prev) { a = Math.min(1, (now - CCS.prev.at) / CC_XFADE); if (a >= 1) CCS.prev = null; }
  ccPaint(B, CCS.st, ccNow() - CCS.t0, a);
  if (CCS.prev) ccPaint(A, CCS.prev.st, now - CCS.prev.t0, 1); else if (A) A.style.opacity = 0;
  if (!ccSprite() || ccReduce()) { if (CCS.prev || CCS.st === 'done') CCS.raf = requestAnimationFrame(ccFrame); return; }
  CCS.raf = requestAnimationFrame(ccFrame);
}
function ccKick() { if (!CCS.raf) CCS.raf = requestAnimationFrame(ccFrame); }
function ccSet(st) {
  if (st === CCS.st && st !== 'done') return;
  const now = ccNow(); CCS.prev = { st: CCS.st, t0: CCS.t0, at: now }; CCS.st = st; CCS.t0 = now; ccKick();
}
function ccPill(txt, err = false) {   // 이름표: 1줄 30 ↔ 2줄 46
  const tag = $('ccTag'), s = $('ccTagS'); if (!tag || !s) return;
  CCS.pill = txt;
  if (txt) { s.textContent = txt; s.className = err ? 'err' : ''; tag.classList.add('two'); }
  else { tag.classList.remove('two'); }
}
function ccDecode() {   // 화면 열 때 6장을 미리 풀어 둔다(바꿔 끼울 때 빈 칸·깜빡임 방지)
  if (CCS.decoded || !ccSprite()) return; CCS.decoded = true;
  Object.keys(CC_SPR).forEach(st => { const im = new Image(); im.src = ccReduce() ? `${CC_DIR}state_${st}.png?v=${VER}` : `${CC_DIR}sprite_${st}.webp?v=${VER}`; if (im.decode) im.decode().catch(() => {}); });
}

/* ===== 덮개 규칙: 덮개 선(y 262)보다 위로 올라간 말풍선 ===== */
function ccCover() {
  const L = $('ccList'), cc = $('cc'); if (!L || !cc) return;
  const top0 = cc.getBoundingClientRect().top, line = CC_TOP.solid + CC_TOP.fade;
  L.querySelectorAll('.cc-bub').forEach(b => {
    const r = b.getBoundingClientRect(), top = r.top - top0, bot = r.bottom - top0, h = r.height;
    const hide = top < line - 1 && (h <= CC_TOP.short || (bot - line) < 0.5 * h);
    b.classList.toggle('cc-hid', hide);
  });
}
function ccToEnd(smooth) { const L = $('ccList'); if (!L) return; L.scrollTo({ top: L.scrollHeight, behavior: smooth && !ccReduce() ? 'smooth' : 'auto' }); ccCover(); }

/* ===== 보내기 흐름: 생각 → 답 쓰는 중(•••) → 답하는 중(흘러나옴) → 끝 ===== */
function ccLater(fn, s) { CCS.timers.push(setTimeout(fn, s * 1000)); }
function ccClear() { CCS.timers.forEach(clearTimeout); CCS.timers = []; if (CCS.stream) { cancelAnimationFrame(CCS.stream.raf); CCS.stream = null; } }
function ccSendBtn(mode) {   // off · on · stop
  const b = $('ccSend'); if (!b) return;
  b.className = 'cc-send' + (mode === 'on' ? ' on' : mode === 'stop' ? ' stop' : '');
  b.innerHTML = mode === 'stop' ? '<span></span>' : '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  b.setAttribute('aria-label', mode === 'stop' ? '답 멈추기' : '보내기');
}
// v2.18 연결 끊김 시연 안내는 떠 있는 알림(입력칸 위에 겹침) 대신 시연 도구 상자 안 미리 잡아 둔 자리에 켜고 끔
function ccFailMark() { const n = $('ccFailNote'), b = $('ccFail'); if (n) n.classList.toggle('on', CCS.failNext); if (b) { b.classList.toggle('on', CCS.failNext); b.setAttribute('aria-pressed', CCS.failNext ? 'true' : 'false'); } }
function ccAppend(html) { const ch = $('ccChat'); if (!ch) return null; ch.insertAdjacentHTML('beforeend', html); return ch.lastElementChild; }
function ccFlow(q, kind) {
  const c = S.coach; q = String(q || '').trim().slice(0, 80); if (!q || CCS.busy) return;
  kind = kind || classify(q);
  const fixed = !!MED_FIXED[kind], fail = CCS.failNext && !fixed;
  if (!fixed && c.used >= COACH_MAX) return toast(`이번 달 질문 ${COACH_MAX}번을 다 썼어요`);
  ccClear(); CCS.busy = true; CCS.failNext = false; ccFailMark();
  const inp = $('coachQ'); if (inp) { inp.value = ''; inp.blur(); }
  if (fail) { c.msgs.push({ who: 'me', text: q }); c.msgs.push({ who: 'bot', err: true, q, kind }); c.msgs = c.msgs.slice(-30); }
  else ask(q, kind);   // 답을 바로 만들어 저장(횟수도 여기서) — 화면에는 차례대로 보여 줌
  save();
  const meI = c.msgs.length - 2, me = c.msgs[meI], bot = c.msgs[meI + 1];
  const meEl = ccAppend(ccBubble(me, meI)); if (meEl) meEl.classList.add('cc-pop');
  const q2 = $('coachLeft'); if (q2) { q2.textContent = `남은 질문 ${ccLeft()}/${COACH_MAX}`; q2.classList.toggle('out', ccLeft() <= 0); }
  ccSendBtn('stop'); $('cc').classList.add('busy'); ccToEnd(true);
  ccSet('think'); ccPill(CC_LABEL.think);
  const think = Math.max(CC_T.thinkMin, CC_T.think);
  ccLater(() => {
    ccSet('type'); ccPill(CC_LABEL.type);
    const dots = ccAppend('<div class="cc-msg" id="ccDots"><div class="cc-bub cc-typing"><i></i><i></i><i></i></div></div>'); ccToEnd(true);
    ccLater(() => {
      if (dots) dots.remove();
      if (bot.err) { ccSet('error'); ccPill(CC_LABEL.error, true); ccAppend(ccBubble(bot, meI + 1)); ccEnd(false); return; }
      ccPill(CC_LABEL.answer);
      const react = ccReact(bot);
      if (react) { me.react = react; save(); if (meEl) meEl.classList.add('r'); const b = meEl && meEl.querySelector('.cc-bub'); if (b) b.insertAdjacentHTML('beforeend', `<span class="cc-react pop">${react}</span>${ccReduce() ? '' : ccSparks()}`); }
      const el = ccAppend(ccBubble(bot, meI + 1)); if (!el) return ccEnd(true);
      el.classList.add('cc-in'); ccStream(el, bot, () => ccEnd(true));
    }, CC_T.write);
  }, think);
}
/* ===== v2.17 반응 이모지: 실제로 만들어진 답(답 종류 + 답 문장)을 보고 위에서부터 처음 맞는 하나. 랜덤 없음 =====
   정본 표 = docs/COACH_REACT_EMOJI.md (실서비스에선 AI 가 답을 쓸 때 같은 목록에서 하나를 고름) */
const CC_REACT = [
  ['', b => !b || b.err || b.fixed || !!MED_FIXED[b.kind] || b.kind === 'unknown' || b.stopped || !(b.lines || []).length],   // 아픔·질환·식단·못 알아들음·멈춘 답 = 없음
  ['❤️', b => b.kind === 'thanks'],
  ['👋', b => b.kind === 'greet'],
  ['😆', b => b.kind === 'joke'],
  ['🤗', b => b.kind === 'tired'],
  ['😊', b => b.kind === 'mood'],
  ['🤔', (b, t) => b.kind === 'vague' || /알 수 없어|볼 수 없어|아직 몰라|말하긴 어려워|적어 주면|잘 모르겠어/.test(t) || (/기록이 없어|레슨이 없어/.test(b.lines[0]) && !['next', 'rest', 'start'].includes(b.kind))],   // 정보가 모자라 더 알려 달라는 답
  ['🎉', (b, t) => b.kind === 'goal' || /축하/.test(t)],
  ['😴', (b, t) => (b.kind === 'rest' || b.kind === 'sleep') && /쉬자|쉬거나|쉬는 게 먼저|쉬었다가|쉰 지/.test(t)],   // 답이 «쉬어»라고 할 때만(«오늘 해도 좋아»면 💪)
  ['🔥', (b, t) => b.kind === 'record' && /연속 출석|최고 기록/.test(t)],
  ['😮', (b, t) => b.kind === 'total' && /합치면/.test(t)],
  ['✨', (b, t) => b.kind === 'body' && /좋아졌다/.test(t)],
  ['👍', b => b.kind === 'plan'],
  ['👏', b => ['session', 'lesson', 'week'].includes(b.kind)],   // 기록·수업 칭찬
  ['💪', () => true],   // 그 밖의 운동 답 = 다음 운동 추천·힘내
];
function ccReact(bot) { const t = bot && bot.lines ? bot.lines.join(' ') : ''; return CC_REACT.find(([, f]) => f(bot, t))[0]; }
const CC_REACT_TESTS = [   // 시험용 질문(추천 칩에 안 넣음) — 14종 + 이모지 없음 4개
  ['👏', '오늘 운동 어땠어?'], ['🎉', '나 목표 달성했어!'], ['🔥', '나 최고 기록 뭐야?'], ['💪', '오늘 뭐 하면 좋아?'], ['👍', '오늘 하체 할게'], ['👋', '안녕'], ['😴', '어제 잠을 못 잤어'],
  ['🤗', '요즘 너무 지쳤어'], ['😊', '오늘 기분 좋아'], ['😆', '웃긴 얘기 해 줘'], ['😮', '지금까지 총 몇 kg 들었어?'], ['🤔', '이거 괜찮아?'], ['✨', '나 몸 좋아졌어?'], ['❤️', '고마워'],
  ['', '무릎이 아파'], ['', '고혈압 있는데 운동해도 괜찮아?'], ['', '단백질 얼마나 먹어?'], ['', '내일 날씨 어때?'],
];
function ccSparks() {
  const cols = ['#E5B158', '#FF0065', '#39B4FF', '#E5B158', '#39B4FF', '#FF0065'];
  return cols.map((c, i) => { const a = (-150 + i * 42) * Math.PI / 180; return `<span class="cc-spark" style="background:${c};--dx:${(Math.cos(a) * 28).toFixed(1)}px;--dy:${(Math.sin(a) * 28).toFixed(1)}px;--sx:${(Math.cos(a) * 8).toFixed(1)}px;--sy:${(Math.sin(a) * 8).toFixed(1)}px"></span>`; }).join('');
}
function ccStream(el, bot, done) {   // 답 글자가 ••• 자리에서 흘러나옴(초당 34자). 모션 줄이기면 한 번에
  const box = el.querySelector('.cc-txt'), subs = [...el.querySelectorAll('.cc-sub')]; if (!box) return done();
  const full = bot.lines.join('\n');
  if (ccReduce()) { ccToEnd(false); return done(); }
  subs.forEach(s => { s.style.display = 'none'; });
  const t0 = ccNow(), put = n => { box.innerHTML = full.slice(0, n).split('\n').map(ccTxt).join('<br>'); };
  put(0);
  CCS.stream = { el, bot, full, n: 0, done, subs, raf: 0 };
  const step = () => {
    if (!CCS.stream) return;
    const n = Math.min(full.length, Math.floor((ccNow() - t0) * CC_T.stream)); if (n !== CCS.stream.n) { CCS.stream.n = n; put(n); ccToEnd(false); }
    if (n >= full.length) { subs.forEach(s => { s.style.display = ''; }); CCS.stream = null; ccToEnd(false); return done(); }
    CCS.stream.raf = requestAnimationFrame(step);
  };
  CCS.stream.raf = requestAnimationFrame(step);
}
function ccStop() {   // ■ 누름 = 답을 지금까지 나온 데까지만 남기고 멈춤
  const st = CCS.stream;
  if (st) { cancelAnimationFrame(st.raf); CCS.stream = null;
    const kept = st.full.slice(0, st.n).trim();
    st.bot.lines = kept ? [...kept.split('\n'), ''].filter((x, i, a) => x || i < a.length - 1) : ['(답을 멈췄어요)'];
    st.bot.hint = null; st.bot.stopped = true; save();
    const box = st.el.querySelector('.cc-txt'); if (box) box.innerHTML = st.bot.lines.map(esc).join('<br>');
    st.subs.forEach(s => s.remove()); return ccEnd(true); }
  // 생각·••• 단계에서 멈춤 → 답은 «멈췄어요»로 남김(이미 센 횟수는 그대로 — 실제 앱은 서버가 판단)
  ccClear(); const d = $('ccDots'); if (d) d.remove();
  const c = S.coach, bot = c.msgs[c.msgs.length - 1];
  if (bot && bot.who === 'bot' && !bot.err) { bot.lines = ['(답을 멈췄어요)']; bot.hint = null; bot.stopped = true; save(); ccAppend(ccBubble(bot, c.msgs.length - 1)); }
  ccEnd(false);
}
function ccEnd(ok) {
  CCS.busy = false; ccSendBtn(($('coachQ') || {}).value ? 'on' : 'off'); const cc = $('cc'); if (cc) cc.classList.remove('busy');
  if (ok) { ccSet('done'); ccPill(''); }
  ccToEnd(false); setTimeout(() => ccToEnd(false), 320);   // 추천 칩이 다시 나타나며(0.28초) 목록이 줄어든 뒤에도 마지막 말풍선이 보이게
}

/* ===== 화면 붙이기(render 뒤마다) ===== */
function ccMount() {
  const cc = $('cc'); if (!cc) { ccClear(); CCS.busy = false; if (CCS.st !== 'error') CCS.st = 'idle'; CCS.prev = null; return; }
  if (CCS.busy) { ccClear(); CCS.busy = false; }   // 다시 그려지면 흐름은 저장된 결과로 끝난 상태
  if (CCS.st !== 'error') CCS.st = 'idle';
  CCS.t0 = ccNow(); CCS.prev = null; ccDecode();
  const A = $('ccA'), B = $('ccB'); [A, B].forEach(e => { if (e) e.dataset.st = ''; });
  ccPaint(B, CCS.st, 0, 1); if (A) A.style.opacity = 0; ccKick();
  ccFit(); ccToEnd(false);
  const L = $('ccList');
  if (CCS.demoJump) { CCS.demoJump = false; const d = L.querySelector('.cc-links'); if (d) { L.scrollTop += d.getBoundingClientRect().top - cc.getBoundingClientRect().top - 270; ccCover(); } } L.addEventListener('scroll', ccCover, { passive: true });
  const inp = $('coachQ');
  if (inp) {
    inp.addEventListener('focus', () => { cc.classList.add('typing'); if (!CCS.busy && CCS.st !== 'error') ccSet('listen'); setTimeout(() => ccToEnd(false), 300); });
    inp.addEventListener('blur', () => { setTimeout(() => { if (document.activeElement === inp) return; cc.classList.remove('typing'); if (!CCS.busy && CCS.st === 'listen') ccSet('idle'); }, 120); });
    inp.addEventListener('input', () => { if (!CCS.busy) ccSendBtn(inp.value.trim() ? 'on' : 'off'); });
  }
}
/* 키보드가 올라오면 보이는 높이에 맞춘다(입력칸이 키보드 바로 위) */
function ccFit() {
  const cc = $('cc'), vv = window.visualViewport; if (!cc) return;
  if (vv) { cc.style.height = vv.height + 'px'; cc.style.top = vv.offsetTop + 'px'; } else cc.style.height = '';
  ccCover();
}
if (window.visualViewport) { visualViewport.addEventListener('resize', () => { ccFit(); if ($('cc')) ccToEnd(false); }); visualViewport.addEventListener('scroll', ccFit); }
addEventListener('resize', ccFit);

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled || !$('cc')) return;
  const a = b.dataset.act;
  if (a === 'coachSend') { e.stopImmediatePropagation(); e.preventDefault(); if (CCS.busy) return ccStop(); const el = $('coachQ'); ccFlow(el ? el.value : ''); return; }
  if (a === 'coachQ') { e.stopImmediatePropagation(); e.preventDefault(); const v = b.dataset.v; ccFlow(KINDS[v] ? KINDS[v].q : v === 'pain' ? '무릎이 아파' : '고혈압 있는데 운동해도 괜찮아?', v); return; }
  if (a === 'ccDemo') { e.stopImmediatePropagation(); CCS.demo = !CCS.demo; CCS.demoJump = true; render(); return; }
  if (a === 'ccFail') { e.stopImmediatePropagation(); CCS.failNext = true; ccFailMark(); return; }
  if (a === 'ccRetry') { e.stopImmediatePropagation(); if (CCS.busy) return;
    const c = S.coach, i = +b.dataset.v, m = c.msgs[i]; if (!m || !m.err) return;
    c.msgs.splice(i - 1, 2); save(); CCS.st = 'idle'; render(); ccFlow(m.q, m.kind); return; }
}, true);
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.id !== 'coachQ' || !$('cc') || e.isComposing) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (!CCS.busy) ccFlow(e.target.value);
}, true);

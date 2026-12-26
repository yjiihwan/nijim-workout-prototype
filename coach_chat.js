'use strict';
/* v2.16 짝꿍 대화창 — 상단 캐릭터 고정 영역 + 상태 6종(평소·입력 중·생각 중·답 쓰는 중·답 끝·오류) + ••• 표시.
   기준본 = design nijim_coach_chat_states_20261214 preview/index.html · 값 = motion_spec.md (아래 상수 이름도 같게).
   v2.20: 기록으로 만드는 답은 앱(coach_core.js, 문장은 하네스)이, 찾기·혜택·지식·자유 대화·사진은 코치 서버가 만든다.
   대화 기록은 서버에 한 벌 — 홈 탭·운동기록 코치가 같은 기록을 쓴다. 화면은 «생각 → 답 쓰는 중 → 흘러나옴 → 끝» 순서.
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
const CC_NUM = /\d+(?:[.,:/]\d+)*(?:\s?(?:톤|kg|km|cm|kcal|XP|회|세트|분|초|번|개|일|주|시간|%|명|위|단계|층|살))?/g;   // harness-ok: 숫자+단위 줄바꿈 막기(화면 꾸밈, 코치 규칙 아님)
function ccTxt(s) { s = String(s); let o = '', i = 0; s.replace(CC_NUM, (m, at) => { o += esc(s.slice(i, at)) + `<span class="cc-nw">${esc(m)}</span>`; i = at + m.length; return m; }); return o + esc(s.slice(i)); }
function ccBubble(m, i) {
  if (m.who === 'me') {
    const rx = m.react ? `<span class="cc-react">${m.react}</span>` : '';
    // v2.44 사진은 분홍 말풍선 밖에 사진만 둥글게(글이 있으면 그 아래 분홍 말풍선 따로) · 비율을 미리 알아 자리 높이가 사진 뜰 때 안 바뀜
    const bub = m.photoId ? `<div class="cc-pcol"><div class="cc-bub cc-pb">${ccPhotoBox(m.photoId, m.ar || CC_PAR[m.photoId])}${m.text ? '' : rx}</div>${m.text ? `<div class="cc-bub">${esc(m.text)}${rx}</div>` : ''}</div>`
      : `<div class="cc-bub">${m.text ? esc(m.text) : ''}${rx}</div>`;
    const q = m.reply && m.reply.text ? `<div class="cc-qwrap"><div class="cc-qlab"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6 4 12l6 6M4.5 12H14a6 6 0 0 1 6 6"/></svg>${esc(CH[S.type].name)}에게 보낸 답글</div><div class="cc-quote"><span>${esc(m.reply.text)}</span></div>${bub}</div>` : '';
    return `<div class="cc-msg me${m.react ? ' r' : ''}${m.photoId ? ' cc-phm' : ''}${q ? ' q' : ''}" data-i="${i}">${q || bub}</div>`;
  }
  if (m.err && m.timeout) return `<div class="cc-msg cc-wf" data-i="${i}">${ccWaitFailBub('ccRetry', i)}</div>`;   // 60초 넘게 답이 없을 때 — 점 세 개와 같은 높이 한 줄(대화가 위아래로 안 튐) · 누르면 같은 요청 번호로 1번만 다시
  if (m.err) return `<div class="cc-msg" data-i="${i}"><div class="cc-bub">${esc(TU('err'))}<span class="cc-sub">${esc(TU('errSub'))}</span><button class="cc-retry" data-act="ccRetry" data-v="${i}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>${esc(TU('retry'))}</button></div></div>`;
  const tag = m.stopped || m.proactive ? '' : (m.fixed || MEDF()[m.kind]) ? TU('tag.fixed') : m.kind === 'info' ? TU('tag.info') : FIND_K.test(m.kind || '') ? TU('tag.free') : '';
  const wide = (m.cards && m.cards.length) || (m.media && m.media.length) ? ' wide' : '';
  return `<div class="cc-msg bot" data-i="${i}"${m.id ? ` data-id="${esc(m.id)}"` : ''}><div class="cc-bub${wide}"><span class="cc-txt">${(m.lines || []).map(ccTxt).join('<br>')}</span>${m.hint ? `<span class="cc-sub">${esc(m.hint)}</span>` : ''}${typeof hcExtras === 'function' ? hcExtras(m, i) : ''}${tag ? `<span class="cc-sub">${esc(tag)}</span>` : ''}</div></div>`;
}
function ccFace(st) {   // 스프라이트가 없을 때: 지금 그림 + 표정만
  return charFit(S.type, S.level, 116, st === 'done' ? 'excited' : st === 'error' ? 'meh' : null);
}
/* 첫 화면 칩: 운동 기록이 있으면 운동 칩 먼저 + 찾기 칩 2개, 없으면 찾기·혜택 칩 먼저 + 운동 칩 2개 */
function ccChipList() {
  const K = KINDS_H(), F = HX.local.findChips || [], rec = realRecs().length > 0;
  const ex = Object.entries(K).filter(([k]) => k !== 'alt' || eqCtx().mode === 'equip').map(([k, v]) => ({ v: k, q: v.q }));
  const fd = F.map(f => ({ v: 'f:' + f.q, q: f.chip || f.q, find: true }));
  const med = Object.entries(HX.local.chips).filter(([, c]) => c.med).map(([k, c]) => ({ v: k, q: c.chipText || c.q, med: true }));
  return rec ? [...ex, ...fd.slice(0, 2), ...med] : [...fd, ...ex.slice(0, 2), ...med];
}
function ccView(mode) {
  const home = mode === 'home';
  if (!HX) {
    if (!HX_ERR) coachLoad().then(() => render(), () => render());   // 못 받았으면 스스로 다시 부르지 않음(그리면 또 부르는 끝없는 반복 막기) — «다시 불러오기»를 눌러야 1번
    return `<div class="ccw still${home ? ' home' : ''}" id="cc"><div class="cc-list" id="ccList"><div class="cc-pad"></div><div class="cc-chat" id="ccChat"><div class="cc-msg bot"><div class="cc-bub">${HX_ERR ? `${esc('앗, 연결이 잠깐 끊겼어. 한 번만 다시 열어 줄래?') /* harness-ok: 하네스를 못 받았을 때 비상 문구(주석은 템플릿 식 안에 — 화면에 안 새어 나옴) */}<button class="cc-retry" data-act="ccReload">다시 불러오기</button>` : '<span class="cc-typing"><i></i><i></i><i></i></span>'}</div></div></div></div>
      ${home ? `<div class="cc-top hh"><div class="cc-hbg"></div><div class="cc-id"><div class="cc-avs"><div class="cc-ava"><div class="cc-disc"></div><div class="cc-ch">${ccFace('idle')}</div></div></div></div></div>` : `<div class="cc-top"><div class="cc-fade"></div><button class="cc-back" data-act="back" data-v="" id="backBtn" aria-label="운동기록으로"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><div class="cc-ava"><div class="cc-disc"></div><div class="cc-ch">${ccFace('idle')}</div></div></div>`}</div>`;
  }
  if (typeof hcSyncOnce === 'function') hcSyncOnce();
  const c = S.coach, nm = CH[S.type].name, left = ccLeft(), full = left <= 0;
  const lastErr = c.msgs.length && c.msgs[c.msgs.length - 1].err;
  if (lastErr) CCS.st = 'error'; else if (CCS.st === 'error') CCS.st = 'idle';
  const greet = { who: 'bot', lines: [TU(realRecs().length ? 'greet.rec' : 'greet.new'), ...(realRecs().length ? [] : [TU('greet.newTools')])] };
  const sum = meSummary();
  const tools = `<div class="cc-tools">
    <div class="cc-links">${S.chosen ? '' : '<button class="cc-link" data-tab="workout" id="ccPick">운동 짝꿍 고르기</button>'}<button class="cc-link" data-act="myinfo" data-v="coach" id="coachInfo">내 정보 · ${esc(sum ? '고치기' : '안 적음')}</button><button class="cc-link" data-act="report" data-v="coach">주간 리포트</button><button class="cc-link demo demoonly" data-act="ccDemo" aria-expanded="${CCS.demo ? 'true' : 'false'}">🧪 시연 도구 ${CCS.demo ? '접기' : '열기'}</button></div>
    ${CCS.demo ? `<div class="cc-demobox">${demoCard('남은 횟수', 'coachUsed', String(c.used), [['2', '3번 남음'], ['4', '1번 남음'], ['5', '5번 도달']])}
    <div class="cc-demo"><button class="btn sm ghost demochip" data-act="coachClear">🧪 대화 지우기</button><button class="btn sm ghost demochip" data-act="ccFail" id="ccFail">🧪 다음 질문은 연결 끊김</button><button class="btn sm ghost demochip" data-act="coachReset">🧪 첫 진입 고지 다시</button><button class="btn sm ghost demochip" data-act="coachNewUser" id="coachNewUser">🧪 새 사용자(기록 0)</button>${typeof hcDemoTools === 'function' ? hcDemoTools() : ''}</div><p class="cc-failnote${CCS.failNext ? ' on' : ''}" id="ccFailNote" aria-live="polite">다음 질문 1번은 연결이 끊긴 것처럼 보여 줘요 (시연)</p></div>` : ''}
    ${eqCoachCard()}
    <div class="cc-note">${esc(TU('note'))}</div></div>`;
  const chips = `<div class="cc-chips" id="ccChips">${ccChipList().map(x => `<button class="cc-chip${x.med ? ' med' : ''}${x.find ? ' find' : ''}" data-act="coachQ" data-v="${esc(x.v)}" ${full && !x.find && !x.med ? 'disabled' : ''}>${esc(x.q)}</button>`).join('')}</div>`;
  const pill = CCS.st === 'error' ? CC_LABEL.error : '';
  const corner = home
    ? `<button class="cc-back cc-search" data-act="ccSearch" id="ccSearch" aria-label="대화 검색"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg></button><button class="cc-back cc-bell" data-act="ccBell" id="ccBell" aria-label="알림"><svg viewBox="0 0 24 24"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4"/></svg></button>`
    : `<button class="cc-back" data-act="back" data-v="" id="backBtn" aria-label="운동기록으로"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>`;
  return `<div class="ccw${ccSprite() ? ' spr' : ' still'}${home ? ' home' : ''}${left > 0 && left <= 3 ? ' low' : ''}${typeof HC !== 'undefined' && HC.reply ? ' replying' : ''}" id="cc">
  <div class="cc-list" id="ccList"><div class="cc-pad"></div>${tools}<div class="cc-chat" id="ccChat">${ccBubble(greet, -1)}${c.msgs.map(ccBubble).join('')}${typeof hcHelloMarkup === 'function' ? hcHelloMarkup() : ''}</div>
    ${full && !(S.coach.fullDay && S.coach.fullDay === new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)) ? `<div class="cc-full" id="coachFull">${TU('full', { max: COACH_MAX })}</div>` : ''}</div>
  ${home ? ccHomeHead(corner, nm, pill, left, full) : `<div class="cc-top"><div class="cc-fade"></div>
    ${corner}
    <span class="cc-quota${full ? ' out' : ''}" id="coachLeft">${TU('quotaLabel') || '오늘 남은 질문'} ${left}/${COACH_MAX}</span>
    <button class="cc-more" data-act="ccMore" id="ccMore" aria-label="코치 메뉴"><svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></svg></button>
    <div class="cc-ava" id="ccAva" role="img" aria-label="${esc(nm)}"><div class="cc-disc"></div><div class="cc-ch" id="ccA"></div><div class="cc-ch" id="ccB"></div></div>
    <div class="cc-tag${pill ? ' two' : ''}" id="ccTag"><b>${esc(nm)}</b><small id="ccTagS" class="${CCS.st === 'error' ? 'err' : ''}">${pill}</small></div>
  </div>`}
  <div class="cc-bottom" id="ccBottom"><span class="cc-left${left > 0 && left <= 3 ? ' on' : ''}" id="ccLeftN" aria-live="polite">${left > 0 && left <= 3 && typeof PU === 'function' ? esc(PU('left', { n: left })) : ''}</span>${chips}
    <div class="cc-bar" id="coachIn">${typeof hcReplyBar === 'function' ? hcReplyBar() : ''}<button class="cc-att" data-act="ccPhoto" id="ccAtt" aria-label="사진 보내기"><svg viewBox="0 0 24 24"><rect x="3.5" y="6" width="17" height="13" rx="3"/><circle cx="12" cy="12.5" r="3.4"/><path d="M8.5 6l1.4-2h4.2l1.4 2"/></svg></button><input id="coachQ" placeholder="${full ? '찾기·앱 사용법은 계속 돼요' : `${esc(nm)}에게 물어보기`}" maxlength="80" autocomplete="off" enterkeyhint="send"><button class="cc-send" data-act="coachSend" id="ccSend" aria-label="보내기"><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></div>
    <input type="file" accept="image/*" id="ccFile" class="cc-file" tabindex="-1" aria-hidden="true">
  </div></div>`;
}

/* v2.35 홈 머리글(형 12-20·12-21 «상단이 너무 넓다»): 한 줄 — 왼쪽 검색·알림 / 가운데 작은 얼굴(움직임·표정 그대로)+이름+남은 질문 / 오른쪽 ⋯.
   대화를 아래로 내려(옛 대화 쪽) 보면 더 작게 접히고, 다시 올리면 펴짐 — 접힘은 transform 만(뒤 대화 목록 크기·위치는 그대로) */
function ccHomeHead(corner, nm, pill, left, full) {
  return `<div class="cc-top hh"><div class="cc-hbg"></div>
    ${corner}
    <div class="cc-id"><div class="cc-avs"><div class="cc-ava" id="ccAva" role="img" aria-label="${esc(nm)}"><div class="cc-disc"></div><div class="cc-ch" id="ccA"></div><div class="cc-ch" id="ccB"></div></div></div>
      <div class="cc-idt"><div class="cc-tag${pill ? ' two' : ''}" id="ccTag"><b>${esc(nm)}</b><small id="ccTagS" class="${CCS.st === 'error' ? 'err' : ''}">${pill}</small></div>
      <span class="cc-quota${full ? ' out' : ''}" id="coachLeft">${TU('quotaLabel') || '오늘 남은 질문'} ${left}/${COACH_MAX}</span></div></div>
    <button class="cc-more" data-act="ccMore" id="ccMore" aria-label="코치 메뉴"><svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></svg></button>
  </div>`;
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
function ccLine(cc) {
  const hb = cc.querySelector('.cc-hbg');
  return hb ? hb.getBoundingClientRect().bottom - cc.getBoundingClientRect().top + 12 : CC_TOP.solid + CC_TOP.fade;
}
function ccCover() {
  const L = $('ccList'), cc = $('cc'); if (!L || !cc) return;
  const top0 = cc.getBoundingClientRect().top, line = ccLine(cc), home = cc.classList.contains('home');
  L.querySelectorAll('.cc-bub, .cc-tools > .cc-links, .cc-tools > .card, .cc-tools > .eqline, .cc-tools > .cc-note').forEach(b => {   // 머리글 밑으로 반쯤 들어간 칸은 잘린 채 두지 않고 흐려 감춤(말풍선과 같은 규칙)
    const r = b.getBoundingClientRect(), top = r.top - top0, bot = r.bottom - top0, h = r.height;
    const hide = top < line - 1 && (h <= CC_TOP.short || (home ? bot - line < 24 : (bot - line) < 0.5 * h));   // 홈(얇은 머리글): 긴 말풍선은 밑부분이 보이는 동안 그대로 둠(통째로 숨기면 키보드 뜬 좁은 화면에 빈칸)
    b.classList.toggle('cc-hid', hide);
  });
}
function ccToEnd(smooth) { const L = $('ccList'); if (!L) return; L.scrollTo({ top: L.scrollHeight, behavior: smooth && !ccReduce() ? 'smooth' : 'auto' }); ccCover(); }

function ccPinEnd() { const t0 = ccNow(), f = () => { if (!$('ccList') || ccHeld()) return; ccToEnd(false); if (ccNow() - t0 < 0.36) requestAnimationFrame(f); }; f(); }   // 키보드를 닫아 추천 줄이 다시 펴지는(0.28초) 동안 맨 끝을 보고 있었으면 끝에 붙여 둠 — 마지막 말풍선이 추천 줄 밑으로 안 들어가게
/* ===== 보내기 흐름: 생각 → 답 쓰는 중(•••) → 답하는 중(흘러나옴) → 끝 ===== */
function ccLater(fn, s) { CCS.timers.push(setTimeout(fn, s * 1000)); }
function ccClear() { CCS.timers.forEach(clearTimeout); CCS.timers = []; if (CCS.stream) { const st = CCS.stream; cancelAnimationFrame(st.raf); CCS.stream = null; const box = st.el.querySelector('.cc-txt'); if (box) box.innerHTML = st.full.split('\n').map(ccTxt).join('<br>'); st.subs.forEach(x => { x.style.display = ''; }); } }   // 흘러나오던 글(예: 결제 끝 말풍선)은 끊지 말고 다 보여 줌
function ccSendBtn(mode) {   // off · on · stop
  const b = $('ccSend'); if (!b) return;
  b.className = 'cc-send' + (mode === 'on' ? ' on' : mode === 'stop' ? ' stop' : '');
  b.innerHTML = mode === 'stop' ? '<span></span>' : '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  b.setAttribute('aria-label', mode === 'stop' ? '답 멈추기' : '보내기');
}
// v2.18 연결 끊김 시연 안내는 떠 있는 알림(입력칸 위에 겹침) 대신 시연 도구 상자 안 미리 잡아 둔 자리에 켜고 끔
function ccFailMark() { const n = $('ccFailNote'), b = $('ccFail'); if (n) n.classList.toggle('on', CCS.failNext); if (b) { b.classList.toggle('on', CCS.failNext); b.setAttribute('aria-pressed', CCS.failNext ? 'true' : 'false'); } }
function ccWaitFailBub(act, v) { return `<div class="cc-bub cc-wfb"><span>${esc(TU('waitFail'))}</span><button class="cc-retry" data-act="${act}"${v != null ? ` data-v="${v}"` : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>${esc(TU('waitRetry'))}</button></div>`; }
function ccAppend(html) { const ch = $('ccChat'); if (!ch) return null; ch.insertAdjacentHTML('beforeend', html); return ch.lastElementChild; }
const CC_PHOTO = {};   // 사진 id → 화면용 주소(본인 토큰으로 받아 둔 것만)
const CC_PAR = {};   // 사진 id → 가로/세로 비율(보낼 때 잰 값)
/* 사진 자리 크기: 폭 200 기준, 세로로 길면 높이 280에서 멈추고 폭을 줄임(최소 140), 가로로 길면 폭 240까지 넓히고 높이 최소 100 — 넘치는 쪽만 잘라 채움 */
function ccPhotoSize(ar) { ar = +ar > 0 ? +ar : 0.75; let w = 200, h = w / ar; if (h > 280) { h = 280; w = Math.max(140, h * ar); } if (h < 100) { w = Math.min(240, 100 * ar); h = Math.max(100, w / ar); } return { w: Math.round(w), h: Math.round(h) }; }
function ccPhotoBox(id, ar) { const z = ccPhotoSize(ar); return `<span class="cc-photo" data-photo="${esc(id)}" style="width:${z.w}px;height:${z.h}px">${CC_PHOTO[id] ? `<img src="${CC_PHOTO[id]}" alt="보낸 사진">` : ''}</span>`; }
let CC_LOC = null;     // 위치 켬(시험판은 구로디지털단지역 자리로 흉내)
let CC_LOC_ONCE = null;   // «지금 내 위치로»를 누른 그 질문 한 번만(근처 먹을 곳)
const clOf = (kind, q, rp) => { if (!kind) return ccRoute(q, { msgs: S.coach.msgs, reply: rp, full: S.coach.used >= COACH_MAX }); const r = HX.words.rules.find(x => (x.answerKey || x.kind) === kind); return r ? { kind, rule: r.kind, where: r.where, group: r.group } : { kind, rule: kind, where: whereOf(kind), group: '' }; };
/* 답글로 보낸 말이 혼자선 뜻이 없는 갈래(애매한 말·자유 대화)면 서버 «답글» 갈래로 — 서버 engine.replyRoute 와 같은 규칙 */
const CC_REPLY_K = ['vague', 'free'];
function ccReplyRoute(c, hasReply) { return hasReply && CC_REPLY_K.includes(c.kind) ? { kind: 'reply', rule: 'reply', where: 'server', group: '답글' } : c; }
function ccFlow(q, kind, opt = {}) {
  const c = S.coach; q = String(q || '').trim().slice(0, 80); if ((!q && !opt.photoId) || CCS.busy || !HX) return;
  const cid = opt.cid || ('c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));   // 요청 번호 — 다시 물어볼 때 같은 번호로 보내 서버가 이미 만든 답을 그대로 돌려줌(AI 두 번·질문 두 번 없음)
  const photoId = opt.photoId || null, rp = photoId ? null : opt.reply !== undefined ? opt.reply : (typeof HC !== 'undefined' && HC.reply) || null;
  const cl = photoId && !q ? { kind: 'photo', where: 'server', group: '사진' } : ccReplyRoute(clOf(kind, q, rp), !!rp);
  if (needsGate(cl, !!photoId)) { c.pendingQ = { q, kind: kind || null, photoId }; save(); return render(); }
  const counted = countsK(cl, !!photoId);
  if (counted && c.used >= COACH_MAX) return typeof plFull === 'function' ? void plFull() : toast(TU('fullToast', { max: COACH_MAX }));
  if (photoId && ccLeft() < COACH_PHOTO_COST) return toast(TU('photoNoLeft'));
  const local = cl.where === 'local' || cl.where === 'fixed' ? localAnswer(q, cl.kind) : null;
  if (local && cl.kind === 'next' && local.ex && local.ex.length) local.recordAdd = true;
  ccClear(); CCS.busy = true; CCS.stopReq = false; const fail = CCS.failNext && cl.where !== 'fixed'; CCS.failNext = false; ccFailMark();
  const inp = $('coachQ'); if (inp) { inp.value = ''; inp.blur(); }
  const meMsg = { who: 'me', text: q, at: new Date().toISOString(), ...(photoId ? { photoId, ...(CC_PAR[photoId] ? { ar: CC_PAR[photoId] } : {}) } : {}), ...(rp ? { reply: { id: rp.id, text: rp.text } } : {}) };
  if (rp && typeof hcReplyOff === 'function') hcReplyOff(true);
  c.msgs.push(meMsg); c.msgs = c.msgs.slice(-200); const meI = c.msgs.length - 1; save();
  const meEl = ccAppend(ccBubble(meMsg, meI)); if (meEl && !opt.again) meEl.classList.add('cc-pop');   // 다시 물어보기는 같은 자리 그대로(다시 튀어나오지 않음)
  const dotsEl = ccAppend('<div class="cc-msg cc-wait" id="ccDots" aria-live="polite"><div class="cc-bub cc-typing" role="status" aria-label="답 준비 중"><i></i><i></i><i></i></div></div>');   // «답 준비 중» 자리를 보낸 말과 함께 미리 잡아 둠 → 점 세 개가 떠도 대화 위치·스크롤이 안 바뀜
  ccSendBtn('stop'); const cc = $('cc'); if (cc) cc.classList.add('busy'); ccToEnd(true);
  ccSet('think'); ccPill(CC_LABEL.think);
  let res = null, dots = null, dotsAt = 0, shown = false;
  const pre = !fail && typeof coachSyncRecords === 'function' ? Promise.race([coachSyncRecords(), new Promise(r => setTimeout(r, 3000))]) : Promise.resolve();   // 방금 남긴 기록·내 정보가 코치 서버에 먼저 닿게(최대 3초)
  const locNow = CC_LOC_ONCE; CC_LOC_ONCE = null; 
  const req = fail ? Promise.reject(new Error('sim')) : pre.then(() => capi('/v1/chat', { method: 'POST', wait: CC_WAIT_MS, json: { cid, text: q, photoId, local: local ? { kind: cl.kind, lines: local.lines, hint: local.hint, ex: local.ex, recordAdd: !!local.recordAdd } : null, loc: locNow || CC_LOC, char: CH[S.type].name, ...(rp ? { replyTo: rp.id } : {}) } }))
    .then(async r => { const j = await r.json().catch(() => ({})); if (r.status === 429 && (j.why === 'quota' || j.why === 'quota_photo')) return { quotaFull: true, quota: j.quota, quotaMax: j.quotaMax, photo: j.why === 'quota_photo' }; if (!r.ok || !j.ok) throw new Error(j.why || String(r.status)); return j; });
  req.then(j => { res = { j }; step(); }, e => { res = { e }; step(); });
  const step = () => { if (!dots || !res || shown) return; shown = true; ccLater(finish, Math.max(0, CC_T.write - (ccNow() - dotsAt))); };
  ccLater(() => { ccSet('type'); ccPill(CC_LABEL.type); if (dotsEl) dotsEl.classList.add('on'); dots = dotsEl || true; dotsAt = ccNow(); step(); }, Math.max(CC_T.thinkMin, CC_T.think));
  function finish() {
    const d = $('ccDots'); if (d) d.remove();
    if (res.e) { const bot = { who: 'bot', err: true, ...(res.e.timeout ? { timeout: true } : {}), cid, q, kind: kind || null, photoId, ...(rp ? { reply: rp } : {}) }; c.msgs.push(bot); save(); ccSet('error'); ccPill(CC_LABEL.error, true); ccAppend(ccBubble(bot, c.msgs.length - 1)); return ccEnd(false); }
    const j = res.j;
    if (j.quotaFull) { c.msgs.splice(meI, 1); c.used = j.quota; if (j.quotaMax != null) COACH_MAX = j.quotaMax; save(); CCS.busy = false; render(); if (!j.photo && typeof plFull === 'function') return plFull(); return toast(j.photo ? TU('photoNoLeft') : TU('fullToast', { max: COACH_MAX })); }   // 한도에 닿으면 코치 말풍선 1번(하루에) + «요금제 보기» — 그 뒤엔 짧은 알림만
    Object.assign(meMsg, j.me, photoId ? { photoId } : {}); c.used = j.quota; if (j.quotaMax != null) COACH_MAX = j.quotaMax; if (typeof hcNext === 'function') hcNext(j.repeatNext);
    const bot = j.bot;
    if (CCS.stopReq) { bot.lines = [TU('stopped')]; bot.stopped = true; bot.cards = []; bot.media = []; bot.chips = []; }
    c.msgs.push(bot); c.msgs = c.msgs.slice(-200); save(); ccQuota();
    ccPill(CC_LABEL.answer);
    const react = ccReact(bot);
    if (react) { meMsg.react = react; save(); if (meEl) meEl.classList.add('r'); const bs = meEl ? meEl.querySelectorAll('.cc-bub') : [], b = bs[bs.length - 1]; if (b) b.insertAdjacentHTML('beforeend', `<span class="cc-react pop">${react}</span>${ccReduce() ? '' : ccSparks()}`); }
    const el = ccAppend(ccBubble(bot, c.msgs.length - 1)); if (!el) return ccEnd(true);
    el.classList.add('cc-in'); if (typeof hcHydrate === 'function') hcHydrate(el);
    ccStream(el, bot, () => { ccEnd(true); if (bot.action && typeof hcAction === 'function') hcAction(bot); if (j.counted && ccLeft() <= 0 && typeof plFull === 'function') plFull(); });
  }
}
function ccQuota() {
  const q2 = $('coachLeft'); if (q2) { q2.textContent = `${TU('quotaLabel') || '오늘 남은 질문'} ${ccLeft()}/${COACH_MAX}`; q2.classList.toggle('out', ccLeft() <= 0); }
  const n = $('ccLeftN'), l = ccLeft(); if (n) { const on = l > 0 && l <= 3; if (on && typeof PU === 'function') n.textContent = PU('left', { n: l }); n.classList.toggle('on', on); const cc = $('cc'); if (cc) cc.classList.toggle('low', on); }   // 남은 질문 3번 이하일 때만 입력칸 위에 작게
}
/* ===== v2.17 반응 이모지: 실제로 만들어진 답(답 종류 + 답 문장)을 보고 위에서부터 처음 맞는 하나. 랜덤 없음 =====
   정본 표 = docs/COACH_REACT_EMOJI.md (실서비스에선 AI 가 답을 쓸 때 같은 목록에서 하나를 고름) */
const RX = k => new RegExp(HX.words.parts.react[k]);   // 이모지 고르는 낱말 = 하네스 words.parts.react
const CC_REACT = [
  ['', b => !b || b.err || b.fixed || !!MEDF()[b.kind] || b.proactive || /^(find_|eat_near|eat_delivery|app_|ask_limit|events|subscribe|trial|day_pass|new_centers|pass_types|privacy|report_intent|memo_view|forget|tone_|freq_|repeat_|mood_low|reply$)/.test(b.kind || '') || b.kind === 'unknown' || b.stopped || !(b.lines || []).length],   // 아픔·질환·식단·못 알아들음·멈춘 답 = 없음
  ['❤️', b => /^thanks/.test(b.kind)],
  ['👋', b => /^(greet|bye)/.test(b.kind)],
  ['😆', b => b.kind === 'joke'],
  ['🤗', b => b.kind === 'tired'],
  ['😊', b => b.kind === 'mood'],
  ['🤔', (b, t) => b.kind === 'vague' || RX('unsure').test(t) || (RX('nodata').test(b.lines[0]) && !['next', 'rest', 'start'].includes(b.kind))],   // 정보가 모자라 더 알려 달라는 답
  ['🎉', (b, t) => b.kind === 'goal' || RX('congrats').test(t)],
  ['😴', (b, t) => (b.kind === 'rest' || b.kind === 'sleep') && RX('rest').test(t)],   // 답이 «쉬어»라고 할 때만(«오늘 해도 좋아»면 💪)
  ['🔥', (b, t) => b.kind === 'record' && RX('record').test(t)],
  ['😮', (b, t) => b.kind === 'total' && RX('total').test(t)],
  ['✨', (b, t) => b.kind === 'body' && RX('body').test(t)],
  ['👍', b => b.kind === 'plan' || b.kind === 'ack'],
  ['👏', b => ['session', 'lesson', 'week'].includes(b.kind)],   // 기록·수업 칭찬
  ['💪', () => true],   // 그 밖의 운동 답 = 다음 운동 추천·힘내
];
function ccReact(bot) { const t = bot && bot.lines ? bot.lines.join(' ') : ''; return CC_REACT.find(([, f]) => f(bot, t))[0]; }
const CC_REACT_TESTS = [   // 시험용 질문(추천 칩에 안 넣음) — 14종 + 이모지 없음 4개
  ['👏', '오늘 운동 어땠어?'], ['🎉', '나 목표 달성했어!'], ['🔥', '나 최고 기록 뭐야?'], ['💪', '오늘 뭐 하면 좋아?'], ['👍', '오늘 하체 할게'], ['👋', '안녕'], ['😴', '어제 잠을 못 잤어'],   // harness-ok: 시험용 질문(사용자 말)
  ['🤗', '요즘 너무 지쳤어'], ['😊', '오늘 기분 좋아'], ['😆', '웃긴 얘기 해 줘'], ['😮', '지금까지 총 몇 kg 들었어?'], ['🤔', '이거 괜찮아?'], ['✨', '나 몸 좋아졌어?'], ['❤️', '고마워'],   // harness-ok: 시험용 질문(사용자 말)
  ['', '무릎이 아파'], ['', '고혈압 있는데 운동해도 괜찮아?'], ['', '단백질 얼마나 먹어?'], ['', '내일 날씨 어때?'],   // harness-ok: 시험용 질문(사용자 말)
];
function ccSparks() {
  const cols = ['#E5B158', '#FF0065', '#39B4FF', '#E5B158', '#39B4FF', '#FF0065'];
  return cols.map((c, i) => { const a = (-150 + i * 42) * Math.PI / 180; return `<span class="cc-spark" style="background:${c};--dx:${(Math.cos(a) * 28).toFixed(1)}px;--dy:${(Math.sin(a) * 28).toFixed(1)}px;--sx:${(Math.cos(a) * 8).toFixed(1)}px;--sy:${(Math.sin(a) * 8).toFixed(1)}px"></span>`; }).join('');
}
function ccStream(el, bot, done) {   // 답 글자가 ••• 자리에서 흘러나옴(초당 34자). 모션 줄이기면 한 번에
  const box = el.querySelector('.cc-txt'), subs = [...el.querySelectorAll('.cc-sub, .cc-x')]; if (!box) return done();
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
    st.bot.lines = kept ? [...kept.split('\n'), ''].filter((x, i, a) => x || i < a.length - 1) : [TU('stopped')];
    st.bot.hint = null; st.bot.stopped = true; st.bot.cards = []; st.bot.media = []; st.bot.chips = []; st.bot.recordAdd = null; save();
    const box = st.el.querySelector('.cc-txt'); if (box) box.innerHTML = st.bot.lines.map(esc).join('<br>');
    st.subs.forEach(s => s.remove()); return ccEnd(true); }
  // 생각·••• 단계에서 멈춤 → 서버 답이 오면 «멈췄어요»로만 남김(이미 센 횟수는 서버가 판단)
  CCS.stopReq = true; ccSendBtn('off');
}
function ccEnd(ok) {
  CCS.busy = false; ccSendBtn(($('coachQ') || {}).value ? 'on' : 'off'); const cc = $('cc'); if (cc) cc.classList.remove('busy');
  if (ok) { ccSet('done'); ccPill(''); }
  ccToEnd(false); setTimeout(() => ccToEnd(false), 320);   // 추천 칩이 다시 나타나며(0.28초) 목록이 줄어든 뒤에도 마지막 말풍선이 보이게
}

/* ===== 화면 붙이기(render 뒤마다) ===== */
function ccMount() {
  const cc = $('cc'); if (!cc) { document.documentElement.classList.remove('cc-lock', 'cc-kb'); ccClear(); CCS.busy = false; if (CCS.st !== 'error') CCS.st = 'idle'; CCS.prev = null; return; }
  if (CCS.busy) { ccClear(); CCS.busy = false; }   // 다시 그려지면 흐름은 저장된 결과로 끝난 상태
  if (CCS.st !== 'error') CCS.st = 'idle';
  CCS.t0 = ccNow(); CCS.prev = null; ccDecode();
  const A = $('ccA'), B = $('ccB'); [A, B].forEach(e => { if (e) e.dataset.st = ''; });
  ccPaint(B, CCS.st, 0, 1); if (A) A.style.opacity = 0; ccKick();
  ccFit(); ccToEnd(false);
  if (typeof hcHydrate === 'function') hcHydrate(cc);
  const L = $('ccList');
  document.documentElement.classList.add('cc-lock'); if (scrollY) window.scrollTo(0, 0);   // 대화 화면이 떠 있는 동안 문서 자체는 안 움직임(대화 목록만 스크롤)
  CCS.lastTop = L.scrollTop; CCS.acc = 0; L.addEventListener('scroll', ccHeadScroll, { passive: true });
  if (CCS.demoJump) { CCS.demoJump = false; const d = L.querySelector('.cc-links'); if (d) { L.scrollTop += d.getBoundingClientRect().top - cc.getBoundingClientRect().top - 270; ccCover(); } } L.addEventListener('scroll', ccCover, { passive: true });
  const inp = $('coachQ');
  if (inp) {
    inp.addEventListener('focus', () => { cc.classList.add('typing'); if (typeof hcHelloTrim === 'function') hcHelloTrim(); if (!CCS.busy && CCS.st !== 'error') ccSet('listen'); setTimeout(() => ccToEnd(false), 300); });
    inp.addEventListener('blur', () => { setTimeout(() => { if (document.activeElement === inp) return; const L = $('ccList'), end = L && L.scrollHeight - L.clientHeight - L.scrollTop < 60; cc.classList.remove('typing'); if (end) ccPinEnd(); if (!CCS.busy && CCS.st === 'listen') ccSet('idle'); }, 120); });
    inp.addEventListener('input', () => { if (!CCS.busy) ccSendBtn(inp.value.trim() ? 'on' : 'off'); });
  }
}
/* 키보드가 올라오면 보이는 높이에 맞춘다(입력칸이 키보드 바로 위). 키보드가 떠 있으면 하단 탭은 숨김(대화 자리 확보) */
function ccFit() {
  const cc = $('cc'), vv = window.visualViewport; if (!cc) return;
  if (vv) { cc.style.height = vv.height + 'px'; cc.style.top = vv.offsetTop + 'px'; } else cc.style.height = '';
  if (vv && CCS.kbW !== Math.round(vv.width)) { CCS.kbW = Math.round(vv.width); CCS.fullH = 0; }   // 돌리면 기준 다시
  if (vv && !document.querySelector('.ccw.typing')) CCS.fullH = Math.max(CCS.fullH || 0, vv.height);   // 키보드 없는 높이 기준(iOS 26 은 키보드가 뜨면 innerHeight 도 같이 줄어 기준으로 못 씀)
  const kb = !!(vv && CCS.fullH && CCS.fullH - vv.height > 140); cc.classList.toggle('kb', kb); document.documentElement.classList.toggle('cc-kb', kb);
  ccCover();
}
function ccHeadScroll() {   // 옛 대화 쪽으로 24px 넘게 내리면 접힘, 새 대화 쪽으로 24px 넘게 올리거나 맨 끝이면 펴짐
  const cc = $('cc'), L = $('ccList'); if (!cc || !L || !cc.classList.contains('home')) return;
  const t = L.scrollTop, d = t - (CCS.lastTop == null ? t : CCS.lastTop); CCS.lastTop = t;
  CCS.acc = (d < 0) === (CCS.acc < 0) ? CCS.acc + d : d;
  let col = cc.classList.contains('col');
  if (L.scrollHeight - L.clientHeight - t < 24) col = false; else if (CCS.acc < -24) col = true; else if (CCS.acc > 24) col = false;
  if (col === cc.classList.contains('col')) return;
  cc.classList.toggle('col', col); [140, 300, 460].forEach(ms => setTimeout(ccCover, ms));
}
/* 손가락 끌기 거르기: 대화 화면 안에서 끈 방향으로 실제 스크롤할 칸(대화 목록·추천 줄 등)이 없으면 막는다 → 화면 전체가 끌리거나 고무줄처럼 튕기지 않음 */
const CCT = { on: false, x: 0, y: 0, ax: null, el: null };
document.addEventListener('touchstart', e => {
  const cc = $('cc'); CCT.on = !!(cc && e.touches.length === 1 && cc.contains(e.target)); if (!CCT.on) return;
  CCT.x = e.touches[0].clientX; CCT.y = e.touches[0].clientY; CCT.ax = null; CCT.el = e.target;
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!CCT.on || !e.cancelable) return; if (e.touches.length !== 1) return;
  const cc = $('cc'); if (!cc) { CCT.on = false; return; }
  const t = e.touches[0], dx = t.clientX - CCT.x, dy = t.clientY - CCT.y; CCT.x = t.clientX; CCT.y = t.clientY;
  if (!CCT.ax) { if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return; CCT.ax = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; }
  for (let el = CCT.el; el && el !== cc.parentNode; el = el.parentElement) {
    if (el.nodeType !== 1) continue; const cs = getComputedStyle(el);
    if (CCT.ax === 'y' && /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
      if ((dy > 0 && el.scrollTop > 0) || (dy < 0 && el.scrollTop < el.scrollHeight - el.clientHeight - 1)) return;
      break;
    }
    if (CCT.ax === 'x' && /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) return;
  }
  e.preventDefault();
}, { passive: false });
const ccHeld = () => typeof hsHeld === 'function' && hsHeld();   // 대화 검색이 떠 있는 동안 뒤 대화 화면은 크기·스크롤 그대로
if (window.visualViewport) { visualViewport.addEventListener('resize', () => { if (ccHeld()) return; ccFit(); if ($('cc')) ccToEnd(false); }); visualViewport.addEventListener('scroll', () => { if (!ccHeld()) ccFit(); }); }
addEventListener('resize', () => { if (!ccHeld()) ccFit(); });

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled || !$('cc')) return;
  const a = b.dataset.act;
  if (a === 'coachSend') { e.stopImmediatePropagation(); e.preventDefault(); if (CCS.busy) return ccStop(); const el = $('coachQ'); ccFlow(el ? el.value : ''); return; }
  if (a === 'coachQ') { e.stopImmediatePropagation(); e.preventDefault(); if (!HX) return; const v = b.dataset.v;
    if (v.startsWith('f:') || v.startsWith('q:')) return typeof hcChip === 'function' && hcChip(v.slice(2)) ? undefined : ccFlow(v.slice(2));
    const ch = HX.local.chips[v]; if (ch) ccFlow(ch.q, v); return; }
  if (a === 'ccReload') { e.stopImmediatePropagation(); HX_ERR = null; coachLoad().then(render, render); return render(); }
  if (a === 'ccDemo') { e.stopImmediatePropagation(); CCS.demo = !CCS.demo; CCS.demoJump = true; render(); return; }
  if (a === 'ccFail') { e.stopImmediatePropagation(); CCS.failNext = true; ccFailMark(); return; }
  if (a === 'ccRetry') { e.stopImmediatePropagation(); if (CCS.busy || b.disabled) return; b.disabled = true;   // 한 번 누르면 바로 잠금(두 번 나감 막기)
    const c = S.coach, i = +b.dataset.v, m = c.msgs[i]; if (!m || !m.err) return;
    const last = i === c.msgs.length - 1, el = last && b.closest('.cc-msg'), meEl = el && el.previousElementSibling;
    c.msgs.splice(i - 1, 2); save(); CCS.st = 'idle';
    if (el && meEl && meEl.classList.contains('me')) { el.remove(); meEl.remove(); } else render();   // 마지막 말이면 화면 전체를 다시 그리지 않고 그 두 줄만 바꿔 끼움(목록 위치 그대로)
    ccFlow(m.q, m.kind, { photoId: m.photoId, reply: m.reply || null, cid: m.cid, again: true }); return; }
}, true);
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.id !== 'coachQ' || !$('cc') || e.isComposing) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (!CCS.busy) ccFlow(e.target.value);
}, true);

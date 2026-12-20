'use strict';
/* v2.29 홈 코치 «대화내역 검색»(형 12-20) — 왼쪽 위 돋보기.
   찾는 곳 = 이 휴대폰 화면에 이미 풀려 있는 «내» 대화(S.coach.msgs, 본인 토큰으로 받은 것)뿐. 서버에 새 길을 만들지 않아
   대화 암호화·관리자만 열람(2bf9)은 그대로이고 다른 손님 대화는 애초에 여기에 없다.
   한글은 낱자(초성·중성·종성)로 풀어 비교 → 띄어쓰기 무시 + 치는 중인 글자(«운도»→«운동», «닥»→«다가»)도 찾음.
   움직임은 hcSpring(transform·opacity), 뒤 화면(#cc)은 열려 있는 동안 크기·스크롤을 건드리지 않는다. */
const HS = { open: false, hold: false, el: null, q: '', hits: [], saved: 0, winY: 0, t: 0 };
const HS_CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', HS_JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const HS_JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const HS_VSPLIT = { 'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ', 'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ', 'ㅢ': 'ㅡㅣ' };
const HS_CSPLIT = { 'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ', 'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ' };
const HS_F = '\u0001';   // 받침 표시(받침 ㄴ 과 첫소리 ㄴ 을 다르게 — 글자 경계를 넘는 엉뚱한 일치 막기)
/* 글 → 비교용 낱자 줄 + 낱자마다 원래 글자 자리 */
function hsNorm(s) {
  const out = [], at = [];
  const put = (str, i) => { for (const ch of str) { out.push(ch); at.push(i); } };
  for (let i = 0; i < s.length; i++) {
    const ch = s[i], c = ch.charCodeAt(0);
    if (/\s/.test(ch)) continue;
    if (c >= 0xAC00 && c <= 0xD7A3) {
      const k = c - 0xAC00, jong = k % 28, jung = Math.floor(k / 28) % 21, cho = Math.floor(k / 588);
      put(HS_CHO[cho], i); const v = HS_JUNG[jung]; put(HS_VSPLIT[v] || v, i);
      if (jong) for (const f of HS_JONG[jong]) put(HS_F + f, i);
      continue;
    }
    if (HS_VSPLIT[ch]) { put(HS_VSPLIT[ch], i); continue; }
    if (HS_CSPLIT[ch]) { for (const f of HS_CSPLIT[ch]) put(HS_F + f, i); continue; }   // 겹받침 낱자만 친 경우
    put(ch.toLowerCase(), i);
  }
  return { s: out.join(''), at };
}
/* 찾을 말 → 비교 후보(마지막 받침이 다음 글자 첫소리일 수도 있음: «닥» → «다가»도 찾음) */
function hsQueries(q) {
  const n = hsNorm(q).s; if (!n) return [];
  const qs = [n];
  const m = n.match(new RegExp(HS_F + '(.)$'));
  if (m) qs.push(n.slice(0, -2) + m[1]);
  const last = n[n.length - 1];
  if (HS_CHO.includes(last) && n[n.length - 2] !== HS_F) qs.push(n.slice(0, -1) + HS_F + last);   // 낱자 자음만 친 끝 글자 → 받침일 수도
  return qs;
}
function hsMsgText(m) { return m.who === 'me' ? String(m.text || '') : (m.lines || []).join(' '); }
/* 원래 글자 자리 [시작, 끝) 목록 — 한 메시지 안 모든 일치 */
function hsFind(text, qs) {
  const N = hsNorm(text), r = [];
  for (const q of qs) {
    let from = 0, k;
    while ((k = N.s.indexOf(q, from)) >= 0) {
      const a = N.at[k], b = N.at[k + q.length - 1] + 1;
      if (!r.some(x => a < x[1] && b > x[0])) r.push([a, b]);
      from = k + 1;
    }
  }
  return r.sort((x, y) => x[0] - y[0]);
}
function hsSearch(q) {
  const qs = hsQueries(q); if (!qs.length) return [];
  const hits = [];
  S.coach.msgs.forEach((m, i) => {
    if (!m || m.err || (m.who !== 'me' && m.who !== 'bot')) return;
    const t = hsMsgText(m).replace(/\s+/g, ' ').trim(); if (!t) return;
    const r = hsFind(t, qs); if (r.length) hits.push({ i, t, r });
  });
  return hits.reverse();   // 최신순
}
function hsWhen(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (isNaN(d)) return '';
  const now = new Date(), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day(now) - day(d)) / 864e5);
  if (diff === 0) { const h = d.getHours(); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`; }
  if (diff === 1) return '어제';
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
}
/* 찾은 말 앞뒤 문장(앞 18자 안팎 + 뒤) · 찾은 말 표시 */
function hsSnip(h) {
  const t = h.t, a0 = h.r[0][0];
  let s = Math.max(0, a0 - 18); if (s > 0) { const sp = t.lastIndexOf(' ', a0 - 1); if (sp >= s - 6 && sp < a0) s = sp + 1; }
  const e = Math.min(t.length, a0 + 90);
  let o = s > 0 ? '…' : '', i = s;
  for (const [a, b] of h.r) { if (b <= s || a >= e) continue; const aa = Math.max(a, s), bb = Math.min(b, e); o += esc(t.slice(i, aa)) + `<mark>${esc(t.slice(aa, bb))}</mark>`; i = bb; }
  return o + esc(t.slice(i, e)) + (e < t.length ? '…' : '');
}
function hsList() {
  const box = HS.el && HS.el.querySelector('#hsList'); if (!box) return;
  const q = HS.q.trim();
  if (!q) { box.innerHTML = `<div class="hs-empty"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><b>지난 대화에서 찾아요</b><small>${esc(CH[S.type].name)}와 나눈 대화 중 단어가 들어간 말을 보여 줘요</small></div>`; return; }
  const hits = HS.hits = hsSearch(q);
  if (!hits.length) { box.innerHTML = `<div class="hs-empty none" id="hsNone"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M8.5 11h5"/></svg><b>찾는 대화가 없어요</b><small>다른 단어로 찾아보세요</small></div>`; return; }
  const nm = CH[S.type].name;
  box.innerHTML = `<div class="hs-count" id="hsCount">${hits.length}개 찾았어요</div><div class="hs-rows">${hits.map(h => {
    const m = S.coach.msgs[h.i], me = m.who === 'me', at = m.at || (S.coach.msgs.slice(0, h.i).reverse().find(x => x.at) || {}).at;
    return `<button class="hs-row" data-act="hsGo" data-v="${h.i}"><span class="hs-top"><span class="hs-who${me ? ' me' : ''}">${me ? '나' : esc(nm)}</span><time>${esc(hsWhen(at))}</time></span><span class="hs-txt">${hsSnip(h)}</span></button>`;
  }).join('')}</div>`;
}
/* 키보드에 맞춰 검색 화면만 높이를 맞춤(뒤 #cc 는 그대로) */
function hsFit() {   // 검색 화면은 늘 휴대폰 화면 전체를 덮고(키보드 위 틈으로 뒤 대화가 비치지 않게), 보이는 칸 아래로 나간 만큼 결과 목록 아래를 비움
  const el = HS.el, vv = window.visualViewport; if (!el) return;
  const top = vv ? vv.offsetTop : 0, h = Math.max(window.innerHeight, screen.height || 0), seen = vv ? vv.height : window.innerHeight, body = el.querySelector('.hs-body');
  el.style.top = top + 'px'; el.style.height = h + 'px';
  if (body) body.style.paddingBottom = `${Math.max(0, Math.round(h - seen)) + 24}px`;
}
const hsHeld = () => HS.open || HS.hold;
/* 열림 움직임: 처음 키보드를 띄울 때 Safari 주 작업이 0.4초쯤 멈추므로, JS 프레임이나 linear() 곡선(합성 단계로 안 넘어가 같이 멈춤) 대신
   화면 합성 단계에서 도는 cubic-bezier 전환으로. 곡선은 hcSpring 과 같은 감쇠 1.0·반응 0.3초 스프링에 맞춘 것(0.4초 동안 차이 최대 0.023). transform·opacity 만 */
const HS_EASE = { ms: 400, f: 'cubic-bezier(0.25,0.3,0.05,1)' };
function hsEnter(el) {
  const reduce = typeof ccReduce === 'function' && ccReduce();
  el.style.transition = 'none'; el.style.opacity = '0'; el.style.transform = reduce ? 'none' : 'translateY(10px)';
  void el.offsetHeight;
  el.style.transition = reduce ? 'opacity 160ms linear' : `opacity ${HS_EASE.ms}ms ${HS_EASE.f}, transform ${HS_EASE.ms}ms ${HS_EASE.f}`;
  el.style.opacity = '1'; el.style.transform = reduce ? 'none' : 'translateY(0px)';
}
function hsOpen() {
  if (HS.open || !$('cc')) return;
  const L = $('ccList'); HS.saved = L ? L.scrollTop : 0; HS.winY = window.scrollY; HS.open = true; HS.hold = true; HS.q = '';
  const old = $('hsWrap'); if (old) old.remove();
  const el = HS.el = document.createElement('div'); el.className = 'hs'; el.id = 'hsWrap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '대화 검색');
  el.innerHTML = `<div class="hs-head"><button class="hs-back" data-act="hsClose" id="hsBack" aria-label="검색 닫기"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
    <label class="hs-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="hsQ" type="text" inputmode="search" enterkeyhint="search" maxlength="40" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="대화 내용 검색" aria-label="대화 내용 검색"><button class="hs-x" data-act="hsClear" id="hsX" aria-label="지우기" hidden><svg viewBox="0 0 24 24"><path d="M8 8l8 8M16 8l-8 8"/></svg></button></label></div>
    <div class="hs-body" id="hsList"></div>`;
  document.body.appendChild(el); hsFit(); hsList();
  const inp = el.querySelector('#hsQ');
  inp.addEventListener('input', () => { HS.q = inp.value; el.querySelector('#hsX').hidden = !inp.value; clearTimeout(HS.t); HS.t = setTimeout(hsList, 90); });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(HS.t); hsList(); inp.blur(); } if (e.key === 'Escape') hsClose(); });
  hsEnter(el);
  inp.focus({ preventScroll: true });   // 손가락 누름 안에서 바로 — 아이폰도 검색칸 키보드가 뜸(대화 입력칸은 건드리지 않음)
}
/* 키보드가 내려가 화면 높이가 돌아올 때까지 기다림(최대 0.8초) */
function hsSettle(cb) {
  const vv = window.visualViewport, t0 = performance.now();
  const up = () => vv && window.innerHeight - vv.height > 120;
  let ok = 0;
  const tick = () => { if (!up()) ok++; else ok = 0; if (ok >= 2 || performance.now() - t0 > 800) return cb(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
function hsDone(after) {
  const el = HS.el; HS.open = false; HS.el = null;
  const inp = el && el.querySelector('#hsQ'); if (inp) inp.blur();
  if (!el) { HS.hold = false; return; }
  el.style.pointerEvents = 'none'; el.id = '';
  { const cs = getComputedStyle(el), m = new DOMMatrixReadOnly(cs.transform === 'none' ? undefined : cs.transform); el.style.transition = 'none'; el.style.opacity = cs.opacity; el.style.transform = cs.transform === 'none' ? 'none' : cs.transform; el._sp = null; el._spFrom = { o: +cs.opacity, s: 1, y: m.f }; }   // 열림 전환 도중이어도 지금 모습에서 이어서 닫힘
  if (window.scrollY !== HS.winY) window.scrollTo(0, HS.winY);
  after();   // 검색 화면이 아직 다 덮고 있는 이 프레임에 뒤 대화 자리를 맞춤(자리 바뀌는 게 안 보임)
  hcSpring(el, { o: 0, y: 10 }, { response: 0.26, done: () => el.remove() });   // 키보드가 내려가는 것과 함께 바로 사라짐 — 키보드 다 내려간 걸 Safari 가 늦게(0.2초쯤) 알려 줘 그걸 기다리면 멈춘 듯 보였음
  hsSettle(() => {   // 뒤 화면 크기는 키보드가 다 내려간 뒤에만 다시 맞춤(검색 중엔 크기를 붙잡아 둬서 보통은 바뀌는 것 없음)
    HS.hold = false;
    if (typeof ccFit === 'function') ccFit();
    if (window.scrollY !== HS.winY) window.scrollTo(0, HS.winY);
  });
}
function hsClose() {
  if (!HS.open) return;
  hsDone(() => { const L = $('ccList'); if (L) { L.scrollTop = HS.saved; if (typeof ccCover === 'function') ccCover(); } });
}
function hsGo(i) {
  if (!HS.open) return;
  hsDone(() => {
    const L = $('ccList'), cc = $('cc'), msg = L && L.querySelector(`.cc-msg[data-i="${i}"]`); if (!msg) return;
    const bub = msg.querySelector('.cc-bub') || msg, top0 = cc.getBoundingClientRect().top, Lr = L.getBoundingClientRect(), r = bub.getBoundingClientRect();
    const line = (typeof CC_TOP !== 'undefined' ? CC_TOP.solid + CC_TOP.fade : 262) - (Lr.top - top0) + 12, room = L.clientHeight - line;
    const want = r.height < room ? line + (room - r.height) / 2 : line;
    L.scrollTop = Math.max(0, Math.min(L.scrollHeight - L.clientHeight, L.scrollTop + (r.top - Lr.top) - want));
    if (typeof ccCover === 'function') ccCover();
    msg.querySelectorAll('.hs-flash').forEach(x => x.remove());
    const f = document.createElement('span'); f.className = 'hs-flash'; f.setAttribute('aria-hidden', 'true'); bub.appendChild(f);
    setTimeout(() => {
      f._spFrom = { o: 0, s: 1, y: 0 }; hcSpring(f, { o: 1 }, { response: 0.28 });
      setTimeout(() => hcSpring(f, { o: 0 }, { response: 0.5, done: () => f.remove() }), 1400);
    }, 180);
  });
}
document.addEventListener('keydown', e => { if (HS.open && e.key === 'Escape') hsClose(); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, H = {
    ccSearch: () => hsOpen(),
    hsClose: () => hsClose(),
    hsClear: () => { const inp = $('hsQ'); if (!inp) return; inp.value = ''; HS.q = ''; b.hidden = true; hsList(); inp.focus({ preventScroll: true }); },
    hsGo: () => hsGo(+b.dataset.v),
  };
  if (!H[a]) return;
  e.stopImmediatePropagation(); e.preventDefault(); H[a]();
}, true);
if (window.visualViewport) { visualViewport.addEventListener('resize', hsFit); visualViewport.addEventListener('scroll', hsFit); }

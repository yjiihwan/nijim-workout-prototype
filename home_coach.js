'use strict';
/* v2.20 홈 탭 = 코치 대화창. 운동기록 쪽 코치와 같은 창·같은 대화 기록(서버에 한 벌).
   여기엔 «말풍선 안 카드»(센터·외부·이벤트·운동 그림·그림 묶음)·사진 보내기·길게 누르기 메뉴·«⋯» 메뉴(기억·세기·말투·신고·대화 지우기)만 있다.
   코치가 하는 말은 전부 하네스(HX) — 여기 글자는 버튼 이름뿐. */
const HC = { synced: false, hello: '', lpTimer: 0, lpMsg: null, photoBlob: null, photoUrl: '', simDay: 0 };
const okImg = p => typeof p === 'string' && /^assets\/[\w/.-]+\.(png|jpe?g|webp)$/.test(p);
const okMap = u => typeof u === 'string' && /^https:\/\/(map\.kakao\.com|place\.map\.kakao\.com|map\.naver\.com|naver\.me)\//.test(u);
const FINDS = /^(find_|events|subscribe|trial|day_pass|new_centers|pass_types)/;

/* ===== 말풍선 안 덧붙이(.cc-x — 글자가 다 흘러나온 뒤에 보임) ===== */
function hcCenter(c) {
  const U = HX.ui.find;
  if (c.type === 'place') {   // 근처 먹을 곳(카카오 검색 결과) — 이름·종류·거리·주소 + 카카오맵·네이버지도. 메뉴·배달은 지도에서 확인
    const UE = HX.ui.eat || {}, pin = '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>';
    return `<div class="hc-card place" data-id="${esc(c.id)}"><div class="hc-cb"><div class="hc-pl">${pin}<b>${esc(c.name)}</b></div><small>${esc([c.cat, c.dist].filter(Boolean).join(' · '))}</small>${c.addr ? `<small class="hc-addr">${esc(c.addr)}</small>` : ''}
    <div class="hc-btns">${okMap(c.kakaoUrl) ? `<a class="hc-btn" href="${esc(c.kakaoUrl)}" target="_blank" rel="noopener noreferrer">${esc(UE.kakao)}</a>` : ''}${okMap(c.naverUrl) ? `<a class="hc-btn" href="${esc(c.naverUrl)}" target="_blank" rel="noopener noreferrer">${esc(UE.naver)}</a>` : ''}</div></div></div>`;
  }
  if (c.type === 'ext') return `<div class="hc-card ext" data-id="${esc(c.id)}"><div class="hc-ph none"><svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg></div>
    <div class="hc-cb"><b>${esc(c.name)}</b><small>${esc([c.category, c.dist != null ? `${c.dist}km` : '', c.hours].filter(Boolean).join(' · '))}</small><span class="hc-unreg">${esc(U.card_unreg)}</span>
    <div class="hc-btns">${okMap(c.mapUrl) ? `<a class="hc-btn" href="${esc(c.mapUrl)}" target="_blank" rel="noopener noreferrer">${esc(U.card_map)}</a>` : ''}</div></div></div>`;
  return `<div class="hc-card" data-id="${esc(c.id)}"><div class="hc-ph">${okImg(c.photo) ? `<img src="${esc(c.photo)}" alt="" loading="lazy">` : ''}${c.dist != null ? `<span class="hc-dist">${esc(c.dist)}km</span>` : ''}</div>
    <div class="hc-cb"><b>${esc(c.name)}</b><small>${esc([c.area, c.hours].filter(Boolean).join(' · '))}</small>
    <div class="hc-tags">${(c.chips || []).slice(0, 3).map(t => `<span>${esc(t)}</span>`).join('')}</div>
    ${c.price ? `<div class="hc-price">${esc(c.price)}</div>` : ''}
    <div class="hc-btns"><button class="hc-btn ghost" data-act="hcMore" data-v="${esc(c.name)}">${esc(U.card_more)}</button><button class="hc-btn" data-act="hcPay" data-v="${esc(c.name)}">${esc(U.card_pay)}</button></div></div></div>`;
}
function hcEvent(e) {
  return `<div class="hc-ev"><b>${esc(e.title)}</b><p>${esc(e.body)}</p><small>${esc(e.center ? e.center.name : '')}${e.until ? ` · ${esc(e.until.slice(5).replace('-', '/'))}까지` : ''}</small>${'' /* harness-ok: 날짜 표시(…까지) — 주석이 화면에 새지 않게 식 안에 둠 */}
    ${e.center ? `<div class="hc-btns"><button class="hc-btn ghost" data-act="hcMore" data-v="${esc(e.center.name)}">${esc(HX.ui.find.card_more)}</button></div>` : ''}</div>`;
}
function hcMedia(m) {
  if (m.type === 'ex') return `<div class="hc-ex"><div class="hc-exi">${[m.a, m.b].filter(okImg).map((s, k) => `<figure><img src="${esc(s)}" alt="${esc(m.name)} ${k ? '끝' : '시작'} 자세" loading="lazy"><figcaption>${k ? '끝' : '시작'}</figcaption></figure>`).join('')}</div><b>${esc(m.name)}</b>${m.tip ? `<p>${esc(m.tip)}</p>` : ''}</div>`;
  if (m.type === 'img' && okImg(m.src)) return `<figure class="hc-img"><img src="${esc(m.src)}" alt="" loading="lazy">${m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : ''}</figure>`;
  return '';
}
function hcExtras(m, i) {
  let h = '';
  const media = (m.media || []).map(hcMedia).filter(Boolean);
  if (media.length) h += `<div class="cc-x hc-media${media.length > 1 ? ' row' : ''}">${media.join('')}</div>`;
  const cards = m.cards || [], ev = cards.filter(c => c.type === 'event'), ctr = cards.filter(c => c.type !== 'event');
  if (ctr.length) h += `<div class="cc-x hc-row" role="list">${ctr.map(hcCenter).join('')}</div>`;
  if (ev.length) h += `<div class="cc-x hc-row ev">${ev.map(hcEvent).join('')}</div>`;
  if (m.chips && m.chips.length) h += `<div class="cc-x hc-chips">${m.chips.map(t => `<button class="hc-chip" data-act="coachQ" data-v="q:${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  if (m.recordAdd && m.recordAdd.length) h += `<div class="cc-x"><button class="hc-rec${m.recDone ? ' done' : ''}" data-act="hcRecAdd" data-v="${i}" ${m.recDone ? 'disabled' : ''}>${esc(m.recDone ? HX.ui.record_add.done : HX.ui.record_add.button)}</button></div>`;
  if (m.action === 'report') h += `<div class="cc-x"><button class="hc-chip" data-act="hcReport">코치 신고하기</button></div>`;
  if (m.planBtn && typeof PU === 'function') h += `<div class="cc-x"><button class="hc-chip plan" data-act="plOpen">${esc(PU('fullBtn'))}</button></div>`;
  return h;
}

/* ===== 사진(본인 토큰으로만 받아 봄 — 공개 주소 없음) ===== */
function hcPhotoFill(x, id) {   // 옛 대화처럼 비율을 모르던 사진은 처음 뜰 때 한 번 재서 자리를 맞춤(그 뒤로는 기억한 비율로 처음부터 그 크기)
  x.innerHTML = `<img src="${CC_PHOTO[id]}" alt="보낸 사진">`; if (CC_PAR[id]) return;
  const im = x.firstChild; im.onload = () => { if (!im.naturalWidth) return; CC_PAR[id] = +(im.naturalWidth / im.naturalHeight).toFixed(3); const z = ccPhotoSize(CC_PAR[id]); x.style.width = z.w + 'px'; x.style.height = z.h + 'px'; (S.coach.msgs || []).forEach(m => { if (m.photoId === id && !m.ar) m.ar = CC_PAR[id]; }); save(); };
}
function hcHydrate(root) {
  (root || document).querySelectorAll('.cc-photo[data-photo]').forEach(el => {
    const id = el.dataset.photo; if (el.querySelector('img')) return;
    if (CC_PHOTO[id]) { hcPhotoFill(el, id); return; }
    if (CC_PHOTO[id] === null) { el.classList.add('gone'); return; }
    CC_PHOTO[id] = '';
    capi('/v1/photo/' + encodeURIComponent(id)).then(r => r.ok ? r.blob() : null).then(b => {
      CC_PHOTO[id] = b ? URL.createObjectURL(b) : null;
      document.querySelectorAll(`.cc-photo[data-photo="${CSS.escape(id)}"]`).forEach(x => { if (b) hcPhotoFill(x, id); else x.classList.add('gone'); });
    }).catch(() => { delete CC_PHOTO[id]; });
  });
}
async function hcShrink(file) {
  const L = HX.limits, url = URL.createObjectURL(file);
  try {
    const im = await new Promise((ok, no) => { const x = new Image(); x.onload = () => ok(x); x.onerror = no; x.src = url; });
    const k = Math.min(1, L.photo_max_px / Math.max(im.naturalWidth, im.naturalHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
    cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); HC.photoAr = +(cv.width / cv.height).toFixed(3);
    for (const q of [0.82, 0.7, 0.58, 0.45]) { const b = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', q)); if (b && b.size <= L.photo_max_kb * 1024) return b; }
    return null;
  } finally { URL.revokeObjectURL(url); }
}
function hcPhotoSheet() {
  sheet(`<div class="h2">사진 보내기</div><div class="hc-pv"><img src="${HC.photoUrl}" alt="고른 사진"></div>
    <div class="hc-field"><input id="hcPhotoQ" maxlength="80" autocomplete="off" placeholder="이 기구 어떻게 써? (안 써도 돼요)"></div>
    <div class="hc-cost" id="hcPhotoCost"><b>${esc(TU('photoMore'))}</b>${quOn() ? `<small>${esc(TU('photoPct', { a: quPct(), b: usePct(S.coach.used + COACH_PHOTO_COST, S.coach.max) }))}</small>` : ''}</div>
    <div class="muted hc-note">사진은 대화 기록에 남고 나만 볼 수 있어요</div>
    <div class="grid2" style="margin-top:12px"><button class="btn ghost" data-act="hcPhotoCancel">다른 사진</button><button class="btn" data-act="hcPhotoSend" id="hcPhotoSend">보내기</button></div>`);
}
const hcNoPhoto = () => toast(TU(quFull() ? 'fullToast' : 'photoNoLeft'));   // 다 썼으면 «글로는 물을 수 있어요»가 틀린 말이 됨
async function hcPhotoSend() {
  const b = HC.photoBlob, q = ($('hcPhotoQ') || {}).value || ''; if (!b) return;
  if (quNoPhoto()) { shClose(); return hcNoPhoto(); }
  const btn = $('hcPhotoSend'); if (btn) { btn.disabled = true; btn.textContent = '올리는 중…'; }
  try {
    const r = await capi('/v1/photo', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: b }), j = await r.json();
    if (j.why === 'quota_photo') { quSet(j); save(); shClose(); render(); return hcNoPhoto(); }
    if (!j.ok) throw new Error(j.why);
    CC_PHOTO[j.id] = HC.photoUrl; if (HC.photoAr) CC_PAR[j.id] = HC.photoAr; HC.photoBlob = null; HC.photoUrl = ''; shClose();
    ccFlow(q, null, { photoId: j.id });
  } catch (e) { if (btn) { btn.disabled = false; btn.textContent = '보내기'; } toast('사진을 못 올렸어요. 다시 한 번 눌러 주세요'); }
}

/* ===== 서버 대화 기록과 맞추기(앱을 열 때 1번) + 오늘 첫마디 ===== */
const kstDay = () => new Date(Date.now() + 9 * 3600e3 + HC.simDay * 864e5).toISOString().slice(0, 10);
function hcMerge(server) {
  const loc = S.coach.msgs.filter(m => m.localOnly);
  const all = [...server, ...loc].sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
  const keep = new Map(S.coach.msgs.filter(m => m.id).map(m => [m.id, m]));
  S.coach.msgs = all.map(m => { const o = keep.get(m.id); return o ? { ...m, react: o.react, recDone: o.recDone, ...(m.reply || !o.reply ? {} : { reply: o.reply }) } : m; }).slice(-200);
}
/* 반복 부탁: 정한 시각에 서버가 대화에 넣은 말을 받아 옴 — 서버가 알려 준 다음 시각(repeatNext)과 앱으로 돌아온 순간에만 다시 받음 */
function hcNext(at) {
  clearTimeout(HC.nextTimer); if (!at) return;
  const ms = Math.max(5000, Date.parse(at) - Date.now() + 25000);   // 서버는 20초마다 시각을 봄
  if (ms < 6 * 3600e3) HC.nextTimer = setTimeout(() => { if (!document.hidden) hcPull(); }, ms);
}
const hcSeen = l => { HC.seenAt = (l || []).map(m => m.at || '').sort().pop() || HC.seenAt || ''; };
function hcPull() {
  if (!HX || !HC.synced || HC.pulling) return; const gen = HC.gen; HC.pulling = true; HC.pullAt = Date.now();
  return capi('/v1/chat').then(r => r.json()).then(j => {
    if (!j.ok || gen !== HC.gen) return; if (CCS.busy) return hcNext(new Date().toISOString());   // 답을 기다리는 중이면 잠시 뒤 다시
    const have = new Set(S.coach.msgs.map(m => m.id).filter(Boolean)), since = HC.seenAt || '', add = (j.msgs || []).filter(m => m.id && !have.has(m.id) && String(m.at) > since);   // 지난번에 받은 뒤로 새로 생긴 것만 뒤에 붙임
    hcSeen(j.msgs); if (add.length) { S.coach.msgs.push(...add); S.coach.msgs = S.coach.msgs.slice(-200); } quSet(j); HC.plan = j.plan || 'free'; save(); hcNext(j.repeatNext); if (typeof ccQuota === 'function') ccQuota();
    if (!add.length && !quFull() && !($('coachQ') || {}).value && document.querySelector('#coachFull,#ccChips button[disabled]')) render();   // 다 쓴 화면에서 다시 채워졌으면 막아 둔 칩을 풂
    if (!add.length || !$('ccChat')) return;
    add.forEach(m => { const x = S.coach.msgs.findIndex(y => y.id === m.id), el = x < 0 ? null : ccAppend(ccBubble(S.coach.msgs[x], x)); if (el) { el.classList.add('cc-in'); hcHydrate(el); } }); ccToEnd(true);
  }).catch(() => {}).finally(() => { HC.pulling = false; });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) return; hcDayTurn(); if (Date.now() - (HC.pullAt || 0) > 15000) hcPull(); });
/* 한국 0시: 어제 % 를 지우고 서버에서 새 값을 받음. 화면을 켜 둔 채 넘어가도, 재웠다가 다시 열어도 */
function hcDayTurn() {
  if (!S.coach || S.coach.max == null || quOn()) return; ccQuota(); hcPull(); setTimeout(hcPull, 60000);   // 1분 뒤 한 번 더: 휴대폰 시계가 서버보다 조금 빨라 어제 값을 받은 경우
  if ($('plUsed') && typeof plMine === 'function') plMine();
}
(function hcMidnight() { setTimeout(() => { hcDayTurn(); hcMidnight(); }, 864e5 - (Date.now() + 9 * 3600e3) % 864e5 + 1500); })();
function hcSyncOnce(force) {
  if ((HC.synced && !force) || !HX) return; HC.synced = true; const gen = HC.gen = (HC.gen || 0) + 1;
  capi('/v1/chat').then(r => r.json()).then(j => {
    if (!j.ok || gen !== HC.gen) return; if (CCS.busy) return;
    hcMerge(j.msgs || []); hcSeen(j.msgs); quSet(j); HC.settings = j.settings; HC.plan = j.plan || 'free'; save(); hcNext(j.repeatNext);
    if (typeof coachSyncRecords === 'function') coachSyncRecords();
    if ($('cc')) render();
    if (j.planNotice && typeof plNotice === 'function') plNotice(j.planNotice);   // 결제 실패·환불·기간 끝 → 코치 말풍선 1번
    const day = kstDay();
    if (S.coach.helloDay === day) return;
    S.coach.helloDay = day; save();
    HC.hello = 'wait'; HC.helloOn = false; hcHelloSlot();   // 첫마디 기다리는 동안 «답 준비 중»
    return hcHello(gen);
  }).catch(() => { HC.synced = false; });
}
/* 첫마디(먼저 말 걸기) 기다리기 — 60초 안전 상한 하나. 넘으면 «답을 못 받았어요 · 다시 물어보기»(누를 때만 1번 다시, 서버는 같은 날 같은 사람 요청을 한 번만 처리) */
function hcHello(gen) {
  HC.helloGen = gen;
  const stale = () => { if (HC.helloGen === gen && (HC.hello === 'wait' || HC.hello === 'fail')) { HC.hello = 'gone'; hcHelloSlot(); } };   // 도중에 손님이 바뀌는 등 이 답이 쓸모없어지면 점이 남지 않게 치움
  return capi('/v1/hello', { wait: CC_WAIT_MS }).then(r => r.json()).then(h => {
    if (gen !== HC.gen) return stale();
    const have = new Set(S.coach.msgs.map(m => m.id).filter(Boolean)), add = h.ok ? [h.line, h.news].filter(x => x && !have.has(x.id)) : [];
    if (!add.length) { HC.hello = 'gone'; return hcHelloSlot(); }
    HC.hello = ''; S.coach.msgs.push(...add); save();
    if ($('cc') && CCS.busy) { const w = $('hcHello'); if (w) { w.classList.remove('on'); w.removeAttribute('id'); } }   // 대화 답을 기다리는 중이면 점만 흐려 두고 첫마디는 다음 화면에
    if ($('cc') && !CCS.busy) { const w = $('hcHello'); if (w) w.remove(); add.forEach(m => { const el = ccAppend(ccBubble(m, S.coach.msgs.indexOf(m))); if (el) { el.classList.add('cc-in'); if (typeof hcHydrate === 'function') hcHydrate(el); } }); ccToEnd(true); }   // 기다리던 자리에 그대로 들어옴(화면 전체를 다시 그리지 않음)
  }, e => { if (gen !== HC.gen) return stale(); HC.hello = e && e.timeout ? 'fail' : 'gone'; hcHelloSlot(); });
}
function hcHelloMarkup() {
  if (HC.hello === 'wait') return `<div class="cc-msg cc-wait${HC.helloOn ? ' on' : ''}" id="hcHello"><div class="cc-bub cc-typing" role="status" aria-label="답 준비 중"><i></i><i></i><i></i></div></div>`;
  if (HC.hello === 'fail') return `<div class="cc-msg cc-wf" id="hcHello">${ccWaitFailBub('hcHelloRetry')}</div>`;   // 점과 같은 높이 한 줄
  return '';
}
function hcHelloSlot() {   // 자리만 바꿈(대화 목록은 그대로)
  const ch = $('ccChat'); if (!ch) return;
  const w = $('hcHello');
  if (HC.hello === 'gone') { HC.hello = ''; if (w) w.classList.remove('on'); if (document.querySelector('.ccw.typing, .ccw.kb')) hcHelloTrim(); return; }   // 할 말이 없으면 점만 흐려지고 자리는 그대로(아래가 튀지 않게) — 키보드가 떠 있으면 빈자리를 바로 거둠
  const html = hcHelloMarkup(); if (!html) return;
  if (w) w.outerHTML = html; else { ch.insertAdjacentHTML('beforeend', html); ccToEnd(false); }
  if (HC.hello === 'wait' && !HC.helloOn) requestAnimationFrame(() => requestAnimationFrame(() => { if (HC.hello !== 'wait') return; HC.helloOn = true; const x = $('hcHello'); if (x) x.classList.add('on'); }));   // 첫마디가 2프레임 안에 먼저 와서 치웠으면 다시 켜지 않음
}
/* v2.57 점이 꺼진 뒤 남은 투명 자리(44.5px)를 거둠 — 키보드를 띄우면 마지막 말풍선과 입력칸 사이가 그만큼 비어 보였음. 말풍선은 있던 데서 스프링으로 내려옴(transform 만) */
function hcHelloTrim() {
  const ch = $('ccChat'), L = $('ccList'); if (!ch || !L || HC.hello === 'wait') return;
  const gone = [...ch.querySelectorAll('.cc-wait:not(.on):not(#ccDots)')]; if (!gone.length) return;
  const first = ch.firstElementChild, y0 = first.getBoundingClientRect().top;
  gone.forEach(e => e.remove()); if (L.scrollHeight - L.clientHeight - L.scrollTop < 60) L.scrollTop = L.scrollHeight;
  const dy = y0 - first.getBoundingClientRect().top; if (Math.abs(dy) < 1) return ccCover();
  ch._spFrom = { o: 1, s: 1, y: dy }; hcSpring(ch, { o: 1, s: 1, y: 0 }, { done: () => { ch.style.transform = ch.style.opacity = ''; ccCover(); } });
}
function hcNewGuest() { HC.gen = (HC.gen || 0) + 1; ['local', 'stg'].forEach(k => localStorage.removeItem('nj_coach_tok_' + k)); Object.keys(CC_PHOTO).forEach(k => delete CC_PHOTO[k]); HC.synced = false; REC_SENT = ''; }
function hcSimQuota(n) { capi('/v1/sim-quota', { method: 'POST', json: { used: n } }).then(r => r.json()).then(j => { if (j.ok) { quSet(j); save(); render(); } }).catch(() => {}); }

/* ===== 움직임: 스프링(apple-design — 감쇠 1.0·반응 0.3초, 도중에 다시 불러도 지금 값·속도에서 이어감). transform·opacity 만 바꿈 ===== */
function hcSpring(el, to, { response = 0.3, done } = {}) {
  if (!el) return;
  const reduce = typeof ccReduce === 'function' && ccReduce();
  const sp = el._sp || (el._sp = { v: { o: 0, s: 1, y: 0 }, vel: { o: 0, s: 0, y: 0 }, raf: 0 });
  if (el._spFrom) { Object.assign(sp.v, el._spFrom); el._spFrom = null; }
  const tgt = { ...sp.v, ...to };
  if (reduce) { sp.v.s = tgt.s = 1; sp.v.y = tgt.y = 0; sp.vel.s = sp.vel.y = 0; response = 0.16; }   // 동작 줄이기: 크기·위치는 그대로, 흐려짐만 짧게
  const w = 2 * Math.PI / response; let last = performance.now();
  const paint = () => { el.style.opacity = sp.v.o.toFixed(3); el.style.transform = `translateY(${sp.v.y.toFixed(2)}px) scale(${sp.v.s.toFixed(4)})`; };
  cancelAnimationFrame(sp.raf);
  const step = now => {
    const dt = Math.min(0.025, Math.max(0, (now - last) / 1000)); last = now; let busy = false;   // 한 프레임에 최대 1.5프레임 시간만 — 화면이 잠깐 멈췄다 와도 한 번에 건너뛰지 않고 이어서 움직임
    const e = Math.exp(-w * dt);
    for (const k of ['o', 's', 'y']) {   // 감쇠 1.0 스프링의 정확한 풀이 — 프레임이 늦게 와도 튀거나 되돌아가지 않음
      const d = sp.v[k] - tgt[k], v = sp.vel[k], c = v + w * d;
      sp.v[k] = tgt[k] + (d + c * dt) * e; sp.vel[k] = (v - w * c * dt) * e;
      if (Math.abs(sp.v[k] - tgt[k]) > (k === 'y' ? 0.05 : 0.001) || Math.abs(sp.vel[k]) > 0.01) busy = true; else { sp.v[k] = tgt[k]; sp.vel[k] = 0; }
    }
    paint(); if (busy) sp.raf = requestAnimationFrame(step); else { sp.raf = 0; if (done) done(); }
  };
  paint(); sp.raf = requestAnimationFrame(step);
}

/* ===== 길게 누르기(모바일)·우클릭(PC) → [답글 달기][복사][공유][코치 신고하기] ===== */
const HC_IC = {
  reply: '<svg viewBox="0 0 24 24"><path d="M10 6 4 12l6 6M4.5 12H14a6 6 0 0 1 6 6"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M7 11H5v9h14v-9h-2"/></svg>',
  report: '<svg viewBox="0 0 24 24"><path d="M5 21V4h11l-1.5 4L16 12H5"/></svg>',
};
function hcMenuAt(msgEl, x, y) {
  const i = +msgEl.dataset.i, m = S.coach.msgs[i]; if (!m || m.who !== 'bot' || m.err) return;
  hcMenuClose(true); HC.lpMsg = m;
  const items = [m.id && !m.stopped ? ['hcReply', HC_IC.reply, '답글 달기'] : null, ['hcCopy', HC_IC.copy, '복사'], ['hcShare', HC_IC.share, '공유'], ['hcReportMsg', HC_IC.report, '코치 신고하기']].filter(Boolean);
  const w = 196, h = items.length * 46, vw = innerWidth, vh = innerHeight;
  const up = y - h - 14 >= 8, top = up ? y - h - 14 : Math.min(vh - h - 8, y + 14), left = Math.max(8, Math.min(vw - w - 8, x - w / 2));
  const bg = document.createElement('div'); bg.className = 'hc-menubg'; bg.id = 'hcMenuBg'; bg.dataset.act = 'hcMenuClose'; document.body.appendChild(bg);
  const el = document.createElement('div'); el.className = 'hc-menu'; el.id = 'hcMenu'; el.setAttribute('role', 'menu');
  el.style.left = left + 'px'; el.style.top = Math.max(8, top) + 'px'; el.style.transformOrigin = `${Math.round(x - left)}px ${up ? '100%' : '0%'}`;
  el.innerHTML = items.map(([a, ic, t]) => `<button data-act="${a}" role="menuitem">${ic}${t}</button>`).join('');
  document.body.appendChild(el); msgEl.classList.add('hc-picked');
  bg._spFrom = { o: 0, s: 1, y: 0 }; hcSpring(bg, { o: 1 });
  el._spFrom = { o: 0, s: 0.9, y: up ? 6 : -6 }; hcSpring(el, { o: 1, s: 1, y: 0 }, { response: 0.32 });
}
function hcMenuClose(now, after) {
  const el = $('hcMenu'), bg = $('hcMenuBg');
  document.querySelectorAll('.hc-picked').forEach(e => e.classList.remove('hc-picked'));
  [el, bg].forEach(e => { if (!e) return; e.id = ''; e.style.pointerEvents = 'none'; if (now === true) return e.remove(); hcSpring(e, e === el ? { o: 0, s: 0.96 } : { o: 0 }, { response: 0.22, done: () => { e.remove(); if (e === el && after) after(); } }); });
  if (!el && after) after();
}
/* ===== 답글: 입력칸 위 인용(앞부분 2줄, 넘치면 …) · ✕로 빼기. 뒤 화면이 안 움직이게 입력칸 위에 떠 있음(추천 칩 자리를 덮음) ===== */
function hcReplyBar() {
  const r = HC.reply; if (!r) return '';
  return `<div class="hc-rbar" id="hcRBar" style="opacity:1"><div class="hc-rtxt"><small>${HC_IC.reply}${esc(CH[S.type].name)}의 답에 답글</small><p>${esc(r.text)}</p></div><button class="hc-rx" data-act="hcReplyX" aria-label="답글 빼기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`;
}
function hcReplyOn(m) {
  HC.reply = { id: m.id, text: (m.lines || []).join(' ').slice(0, 160) };
  const bar = $('coachIn'), cc = $('cc'); if (!bar || !cc) return;
  const old = $('hcRBar'); if (old) old.remove();
  bar.insertAdjacentHTML('afterbegin', hcReplyBar()); cc.classList.add('replying');
  const el = $('hcRBar'); el._spFrom = { o: 0, s: 1, y: 14 }; hcSpring(el, { o: 1, y: 0 }, { response: 0.34 });
}
function hcReplyOff(sent) {
  HC.reply = null; const cc = $('cc'), el = $('hcRBar'); if (cc) cc.classList.remove('replying');
  if (!el) return; el.id = ''; el.style.pointerEvents = 'none';
  if (!el._sp) el._spFrom = { o: 1, s: 1, y: 0 };
  hcSpring(el, sent ? { o: 0, y: -6 } : { o: 0, y: 10 }, { response: 0.24, done: () => el.remove() });
}
function hcCopyText(t) {
  const fallback = () => { let r = false; try { const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0'; document.body.appendChild(ta); ta.select(); r = document.execCommand('copy'); ta.remove(); } catch { r = false; } toast(r ? '복사됐어요' : '복사를 못 했어요'); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(() => toast('복사됐어요'), fallback); else fallback();
}
/* 공유: 손가락으로 쓰는 화면 + 공유창이 되는 곳은 기본 공유창, 그 밖(PC 등)은 복사로 대신. 공유창을 닫거나 취소하면 아무것도 안 띄움 */
function hcShareText(t) {
  const touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  if (touch && navigator.share) return navigator.share({ text: t }).catch(e => { if (e && e.name === 'AbortError') return; hcCopyText(t); });
  hcCopyText(t);
}
document.addEventListener('contextmenu', e => { const m = e.target.closest('#cc .cc-msg.bot[data-i]'); if (!m || +m.dataset.i < 0) return; e.preventDefault(); hcMenuAt(m, e.clientX, e.clientY); });
document.addEventListener('touchstart', e => {
  const m = e.target.closest('#cc .cc-msg.bot[data-i]'); if (!m || +m.dataset.i < 0 || e.target.closest('button,a,.hc-row')) return;
  const t = e.touches[0], x = t.clientX, y = t.clientY; clearTimeout(HC.lpTimer);
  HC.lpTimer = setTimeout(() => { HC.lpFired = true; if (navigator.vibrate) navigator.vibrate(12); hcMenuAt(m, x, y); }, 480);
}, { passive: true });
['touchend', 'touchmove', 'touchcancel'].forEach(t => document.addEventListener(t, e => { clearTimeout(HC.lpTimer); if (t === 'touchend' && HC.lpFired) { HC.lpFired = false; e.preventDefault(); } }, { passive: false }));

/* ===== 신고 창 ===== */
function hcReportSheet(picked) {
  HC.rep = { msgId: picked ? picked.id : null, reason: null };
  const recent = S.coach.msgs.filter(m => m.who === 'bot' && m.id && !m.err).slice(-5).reverse();
  const pickList = picked ? `<div class="hc-repq"><small>신고할 답</small><p>${esc((picked.lines || []).join(' ').slice(0, 140))}</p></div>`
    : `<div class="hc-sec"><small>어떤 답이 이상했어? (안 골라도 돼)</small>${recent.map(m => `<button class="hc-pick" data-act="hcRepPick" data-v="${esc(m.id)}">${esc((m.lines || []).join(' ').slice(0, 60))}</button>`).join('') || '<div class="muted">아직 코치 답이 없어요</div>'}</div>`;
  sheet(`<div class="h2">코치 신고하기</div>${pickList}
    <div class="hc-sec"><small>무엇이 문제였어?</small><div class="hc-reasons">${HX.report.reasons.map(r => `<button class="hc-reason" data-act="hcRepReason" data-v="${esc(r.key)}">${esc(r.label)}</button>`).join('')}</div></div>
    <div class="hc-field"><textarea id="hcRepNote" maxlength="200" rows="2" placeholder="더 알려 줄 게 있으면 적어 줘(안 써도 돼요)"></textarea></div>
    <div class="grid2" style="margin-top:12px"><button class="btn ghost" data-act="shClose">닫기</button><button class="btn" data-act="hcRepSend" id="hcRepSend" disabled>신고 보내기</button></div>`);
}
async function hcRepSend() {
  const R = HC.rep; if (!R || !R.reason) return;
  const b = $('hcRepSend'); if (b) b.disabled = true;
  try {
    const r = await capi('/v1/report', { method: 'POST', json: { msgId: R.msgId, reason: R.reason, note: ($('hcRepNote') || {}).value || '' } }), j = await r.json();
    if (!j.ok) throw new Error(j.why);
    sheet(`<div class="hc-done"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7.5"/></svg><div class="h2">${esc(j.thanks)}</div></div><button class="btn" data-act="shClose" id="hcRepOk" style="margin-top:14px">확인</button>`);
  } catch (e) { if (b) b.disabled = false; toast(e.message === 'report_limit' ? '오늘은 신고를 더 보낼 수 없어요' : '신고를 못 보냈어요. 다시 눌러 주세요'); }
}

/* ===== «⋯» 메뉴 · 세기 · 말투 · 신고 (형 12-20: «코치가 기억하는 것»·«대화 지우기»는 화면에서 뺌 — 지우기는 탈퇴·문의(플랫폼 관리자)로) ===== */
const FREQ_L = { often: '자주', sometimes: '가끔', ask: '내가 물을 때만' };
function hcMoreSheet() {
  const s = HC.settings || {}, fq = s.freq || HX.limits.default_freq, fn = (HX.ui.freqNote || {})[fq] || '';
  sheet(`<div class="h2">코치 메뉴</div><div class="hc-menu2">
    <div class="hc-set"><b>먼저 말 걸기</b><div class="hc-seg">${Object.entries(FREQ_L).map(([k, l]) => `<button class="${fq === k ? 'on' : ''}" data-act="hcFreq" data-v="${k}">${l}</button>`).join('')}</div>${fn ? `<small id="hcFreqNote">${esc(fn)}</small>` : ''}</div>
    <div class="hc-set"><b>말투</b><div class="hc-seg">${Object.entries(HX.ui.tone).map(([k, l]) => `<button class="${(s.tone || 'soft') === k ? 'on' : ''}" data-act="hcTone" data-v="${k}">${esc(l)}</button>`).join('')}</div></div>
    ${HX.plans ? `<button data-act="hcPlan" id="hcMenuPlan"><b>${esc(HX.plans.ui.my_title)}</b><small>${esc(HX.plans.plans[HC.plan || 'free'].name)} ${quLabel() ? ' · ' + esc(quLabel()) : ''}</small><span>›</span></button>` : ''}
    <button data-act="hcReport" id="hcMenuReport"><b>코치 신고하기</b><small>이상한 답 알려 주기</small><span>›</span></button>
  </div><button class="btn ghost" data-act="shClose" style="margin-top:10px">닫기</button>`);
}
async function hcSet(k, v) {
  const j = await (await capi('/v1/settings', { method: 'POST', json: { [k]: v } })).json().catch(() => ({}));
  if (!j.ok) return toast('못 바꿨어요. 다시 눌러 주세요');
  HC.settings = { tone: j.tone, freq: j.freq }; toast(k === 'freq' ? HX.ui.freq[v] : `말투: ${HX.ui.tone[v]}`); hcMoreSheet();
}

/* ===== [오늘 기록에 넣기] — 코치가 고른 운동을 오늘 운동에 바로 담는다 ===== */
function hcRecAdd(i) {
  const m = S.coach.msgs[i]; if (!m || !m.recordAdd || m.recDone) return;
  const ids = m.recordAdd.filter(id => EX[id]); if (!ids.length) return;
  if (!S.session) { const now = Date.now(), p = lastPlace(); S.session = { id: now, startedAt: now, lastAt: now, place: p && p !== '집' && p !== '야외' ? { name: p, kind: 'center' } : { name: '집', kind: 'home' }, verify: 'V0', items: [], light: false, selfie: null, photo: null, prCount: 0, times: {} }; }
  const had = ids.every(id => S.session.items.some(it => it.ex === id));
  ids.forEach(id => { if (!S.session.items.some(it => it.ex === id)) S.session.items.push(newItem(id)); });
  m.recDone = true; save(); toast(had ? HX.ui.record_add.already : HX.ui.record_add.done); render();
}

/* ===== 홈 탭 ===== */
MAIN.home = () => vCoach('home');
function hcDemoTools() {
  return `<button class="btn sm ghost demochip${CC_LOC ? ' on' : ''}" data-act="hcLoc" id="hcLoc">🧪 위치 ${CC_LOC ? '끄기' : '켜기(구로디지털단지역)'}</button><button class="btn sm ghost demochip" data-act="hcNextDay" id="hcNextDay">🧪 하루 넘기기${HC.simDay ? ` (+${HC.simDay}일)` : ''}</button><button class="btn sm ghost demochip" data-act="hcLeave" id="hcLeave">🧪 탈퇴(코치 자료 모두 지움)</button>`;
}
const DEMO_LOC = { lat: 37.4852, lng: 126.9014 };   // 구로디지털단지역 — 시험판 가짜 센터가 이 근처
function hcChip(t) {
  if (HX.ui.eat && t === HX.ui.eat.myloc) {   // «지금 내 위치로» — 회원이 고른 이때만 위치를 한 번 받아 보냄(저장 안 함). 못 받으면 서버가 센터 기준으로 답함
    const go = p => { CC_LOC_ONCE = p; ccFlow(t); CC_LOC_ONCE = null; };
    if (!navigator.geolocation) { go(null); return true; }
    navigator.geolocation.getCurrentPosition(x => go({ lat: x.coords.latitude, lng: x.coords.longitude }), () => go(null), { enableHighAccuracy: false, timeout: 8000, maximumAge: 120000 });
    return true;
  }
  if (t !== '위치 켜기') return false;
  CC_LOC = DEMO_LOC; toast('시험판은 구로디지털단지역 자리로 위치를 켰어요');
  const last = [...S.coach.msgs].reverse().find(m => m.who === 'me' && m.text); setTimeout(() => ccFlow(last && new RegExp(HX.words.parts.near_again).test(last.text) ? last.text : '내 주변 헬스장'), 50);
  return true;
}
function hcAction(bot) { if (bot.action === 'report') hcReportSheet(null); }

document.addEventListener('change', e => {
  if (e.target.id !== 'ccFile') return;
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  hcShrink(f).then(b => { if (!b) return toast('사진이 너무 커요. 다른 사진을 골라 주세요'); HC.photoBlob = b; if (HC.photoUrl) URL.revokeObjectURL(HC.photoUrl); HC.photoUrl = URL.createObjectURL(b); hcPhotoSheet(); }).catch(() => toast('이 사진은 열 수 없어요. 다른 사진을 골라 주세요'));
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act, v = b.dataset.v;
  const H = {
    ccBell: () => toast('실제 앱 알림 화면으로 가요(시험판)'),
    ccMore: () => hcMoreSheet(),
    ccPhoto: () => { if (CCS.busy) return; if (quNoPhoto()) return hcNoPhoto(); const f = $('ccFile'); if (f) f.click(); },   // 사진 1장 = 질문 3번 — 남은 게 모자라면 고르기 전에 알림(글 질문은 그대로)
    hcPhotoCancel: () => { shClose(); const f = $('ccFile'); if (f) f.click(); },
    hcPhotoSend: () => hcPhotoSend(),
    hcMore: () => toast(`실제 앱의 ${v} 센터 화면으로 가요(시험판)`),
    hcPay: () => toast(`실제 앱의 ${v} 결제 화면으로 가요(시험판)`),
    hcRecAdd: () => hcRecAdd(+v),
    hcCopy: () => { const m = HC.lpMsg; hcMenuClose(); if (!m) return; hcCopyText((m.lines || []).join('\n')); },
    hcShare: () => { const m = HC.lpMsg, sheet = !!(navigator.share && window.matchMedia && matchMedia('(pointer: coarse)').matches); if (!m) return hcMenuClose(); const t = (m.lines || []).join('\n'); if (!sheet) { hcMenuClose(); return hcShareText(t); } hcMenuClose(false, () => hcShareText(t)); },   // 공유창을 부르면 Safari 주 작업이 0.5초쯤 멈추고 그 순간 메뉴가 한 번에 사라짐(실기 녹화) → 메뉴가 스르르 다 사라진 뒤(약 0.3초) 공유창 호출. 누른 손가락의 허락은 몇 초 유지돼 공유창 그대로 열림
    hcReply: () => { const m = HC.lpMsg; hcMenuClose(); if (!m || !m.id) return; requestAnimationFrame(() => hcReplyOn(m)); },   // 메뉴 닫힘이 먼저 한 프레임 그려진 뒤 인용을 붙임(같은 프레임에 몰려 멈칫하지 않게)
    hcReplyX: () => hcReplyOff(false),
    hcReportMsg: () => { const m = HC.lpMsg; hcMenuClose(); hcReportSheet(m); },
    hcMenuClose: () => hcMenuClose(),
    hcReport: () => hcReportSheet(null),
    hcPlan: () => { shClose(); if (typeof plMine === 'function') plMine(); },
    hcRepPick: () => { HC.rep.msgId = HC.rep.msgId === v ? null : v; document.querySelectorAll('.hc-pick').forEach(x => x.classList.toggle('on', x.dataset.v === HC.rep.msgId)); },
    hcRepReason: () => { HC.rep.reason = v; document.querySelectorAll('.hc-reason').forEach(x => x.classList.toggle('on', x.dataset.v === v)); const s = $('hcRepSend'); if (s) s.disabled = false; },
    hcRepSend: () => hcRepSend(),
    hcFreq: () => hcSet('freq', v),
    hcTone: () => hcSet('tone', v),
    hcLoc: () => { CC_LOC = CC_LOC ? null : DEMO_LOC; render(); },
    hcHelloRetry: () => { if (HC.hello !== 'fail') return; HC.hello = 'wait'; HC.helloOn = false; hcHelloSlot(); hcHello(HC.gen); },   // 누를 때만 1번
    hcNextDay: () => { HC.simDay++; window.CC_SIM_NOW = new Date(Date.now() + HC.simDay * 864e5).toISOString(); S.coach.helloDay = null; HC.synced = false; save(); render(); },
    hcLeave: () => capi('/v1/account', { method: 'DELETE' }).then(() => { hcNewGuest(); S.coach.msgs = []; S.coach.used = 0; S.coach.qDay = null; S.coach.helloDay = null; save(); toast('코치 자료를 모두 지웠어요(시연 탈퇴)'); render(); }),
  };
  if (!H[a]) return;
  e.stopImmediatePropagation(); e.preventDefault(); H[a]();
}, true);
if (S.tab === 'home') render();

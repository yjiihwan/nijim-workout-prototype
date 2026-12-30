'use strict';
/* v2.30 코치 질문 요금제(구독). 글자는 전부 하네스(HX.plans.ui · 코치 말은 HX.local.ui) — 여기엔 화면 틀만.
   결제 수단은 설정값 하나(PAY_CHANNEL)로 갈아 끼움: 'web' = 토스페이먼츠 자동결제 / 'app' = 애플·구글 인앱 구독(시험판은 스토어 결제 흉내).
   요금제·한도는 서버(GET /v1/plan)가 정하고, 결제가 끝나도 서버가 결제사·스토어에 다시 확인한 값으로만 바뀐다. */
const PAY_CHANNEL = (() => {   // 실제 앱 빌드에선 'app' 으로 고정. 시험판은 주소 ?pay=app|web 로 바꿔 볼 수 있음
  try { const q = new URLSearchParams(location.search).get('pay'); if (q === 'app' || q === 'web') sessionStorage.setItem('nj_pay', q); return sessionStorage.getItem('nj_pay') || 'web'; } catch { return 'web'; }
})();
const PAY_STORE = (() => { try { const q = new URLSearchParams(location.search).get('store'); if (q === 'apple' || q === 'google') sessionStorage.setItem('nj_store', q); const s = sessionStorage.getItem('nj_store'); if (s) return s; } catch {} return /Android/i.test(navigator.userAgent) ? 'google' : 'apple'; })();
const PL = { info: null, pick: null, busy: false };
const PU = (k, v = {}) => HX && HX.plans ? fillT(HX.plans.ui[k] != null ? HX.plans.ui[k] : '', v) : '';
const plWon = n => Number(n || 0).toLocaleString('ko-KR');
const plName = k => HX.plans.plans[k].name;
const plX = k => Math.round(HX.plans.plans[k].day / HX.plans.plans.free.day);   // 무료의 몇 배 — plans.json 하루 양에서 계산
const plDate = iso => { if (!iso) return ''; const d = new Date(Date.parse(iso) + 9 * 3600e3); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; };
const plWhere = src => src === 'toss' ? (PAY_CHANNEL === 'app' ? PU('payBy_toss').replace(/\(.*\)$/, '') : PU('payBy_toss')) : PU('payBy_' + src);
const plStoreName = () => PAY_STORE === 'google' ? 'Google Play' : 'App Store';

async function plLoad() {
  const j = await (await capi('/v1/plan')).json(); if (!j.ok) throw new Error(j.why);
  PL.info = j; quSet(j); if (typeof HC !== 'undefined') HC.plan = j.sub.plan; save(); return j;
}

/* ===== 아래에서 올라오는 창(스프링 — transform·opacity 만, 뒤 대화 화면은 크기·위치·스크롤 그대로) ===== */
function plSheet(html, { wide = false } = {}) {
  let root = $('plRoot'); const fresh = !root;
  if (fresh) {
    root = document.createElement('div'); root.id = 'plRoot'; root.className = 'pl-root';
    root.innerHTML = '<div class="pl-bg" data-act="plClose"></div><div class="pl-sh" id="plSh" role="dialog" aria-modal="true"><div class="pl-grab" aria-hidden="true"></div><div class="pl-in" id="plIn"></div></div>';
    document.body.appendChild(root); const a = document.activeElement; if (a && a.blur) a.blur();
  }
  const sh = $('plSh'), inn = $('plIn'), top0 = fresh ? 0 : sh.getBoundingClientRect().top;
  inn.innerHTML = html; sh.classList.toggle('wide', wide);
  const reduce = typeof ccReduce === 'function' && ccReduce();
  if (fresh) {
    const bg = root.querySelector('.pl-bg'); bg._spFrom = { o: 0, s: 1, y: 0 }; hcSpring(bg, { o: 1 }, { response: 0.3 });
    sh._spFrom = { o: reduce ? 0 : 1, s: 1, y: reduce ? 0 : sh.offsetHeight + 40 }; hcSpring(sh, { o: 1, y: 0 }, { response: 0.42 });
  } else {   // 내용이 바뀌어 높이가 달라지면: 윗가장자리를 예전 자리에서 새 자리로 스프링(FLIP — 높이 값을 매 프레임 바꾸지 않음)
    const d = top0 - sh.getBoundingClientRect().top;
    if (Math.abs(d) > 1 && !reduce) { sh._sp = null; sh._spFrom = { o: 1, s: 1, y: d }; hcSpring(sh, { o: 1, y: 0 }, { response: 0.38 }); }
    inn._spFrom = { o: 0.2, s: 1, y: 0 }; hcSpring(inn, { o: 1 }, { response: 0.22 });
  }
}
function plClose(after) {
  const root = $('plRoot'); if (!root) { if (after) after(); return; }
  root.id = ''; root.style.pointerEvents = 'none'; const sh = root.querySelector('.pl-sh'), bg = root.querySelector('.pl-bg');
  sh.id = ''; const inn = root.querySelector('#plIn'); if (inn) inn.id = '';
  hcSpring(bg, { o: 0 }, { response: 0.26 });
  hcSpring(sh, ccReduce() ? { o: 0 } : { y: sh.offsetHeight + 40 }, { response: 0.3, done: () => { root.remove(); if (after) after(); if (PL.sayAfter) { const l = PL.sayAfter; PL.sayAfter = null; plSay(l); } } });
}
const plSpin = t => `<div class="pl-wait"><i class="pl-spin" aria-hidden="true"></i><b>${esc(t)}</b></div>`;

/* ===== (c) 요금제 고르기 ===== */
function plCard(k, cur, pick) {
  const P = HX.plans.plans[k], free = k === 'free', rec = HX.plans.recommend === k;
  const isCur = cur.plan === k, next = cur.nextPlan === k;
  const badge = isCur ? `<span class="pl-badge now">${esc(PU('current'))}</span>` : next ? `<span class="pl-badge now">${esc(PU('currentNext', { date: plDate(cur.periodEnd), name: P.name }))}</span>` : rec ? `<span class="pl-badge rec">${esc(PU('recommend'))}</span>` : '';
  return `<button class="pl-card${pick === k ? ' on' : ''}${rec ? ' pl-reco' : ''}${free ? ' free' : ''}" data-act="plPick" data-v="${k}" ${free || isCur ? 'aria-disabled="true"' : ''} role="radio" aria-checked="${pick === k}">
    <span class="pl-l"><span class="pl-nm">${esc(P.name)}${badge}</span><span class="pl-day">${free ? esc(PU('baseUse')) : `<em>${esc(PU('times', { x: plX(k) }))}</em>`}</span></span>
    <span class="pl-r"><b class="pl-pr">${free ? esc(PU('freePrice')) : `${plWon(P.price)}<small>원/월</small>`}</b>${free ? '' : `<small class="pl-dw">${esc(PU('perDayWon', { won: plWon(Math.round(P.price / 30)) }))}</small>`}</span>
    <i class="pl-dot" aria-hidden="true"></i></button>`;
}
function plCta(cur) {
  const k = PL.pick, P = k && HX.plans.plans[k];
  if (!P || k === 'free' || cur.plan === k) return { label: PU('buy', { name: plName(HX.plans.recommend), price: plWon(HX.plans.plans[HX.plans.recommend].price) }), dis: true, note: '' };
  const live = cur.plan !== 'free';
  if (!live) return { label: PU('buy', { name: P.name, price: plWon(P.price) }), dis: false, note: '' };
  const up = HX.plans.order.indexOf(k) > HX.plans.order.indexOf(cur.plan);
  if (!up) return { label: PU('change', { name: P.name }), dis: false, note: PU('downgradeNote', { date: plDate(cur.periodEnd), name: P.name }) };
  const now = Date.now(), st = Date.parse(cur.periodStart), en = Date.parse(cur.periodEnd), days = Math.max(1, Math.ceil((en - now) / 864e5));
  const won = cur.source === 'toss' ? Math.max(100, Math.ceil(((P.price - HX.plans.plans[cur.plan].price) * Math.max(0, en - now) / Math.max(1, en - st)) / 10) * 10) : null;
  return { label: PU('change', { name: P.name }), dis: false, note: won != null ? PU('upgradeNote', { name: P.name, x: plX(k), days, won: plWon(won) }) : '' };
}
function plOtherSrc(cur) { return cur.plan !== 'free' && ((PAY_CHANNEL === 'web' && cur.source !== 'toss') || (PAY_CHANNEL === 'app' && cur.source === 'toss')); }
/* 가운뎃점으로 이은 안내 줄. 점은 줄바꿈 자리에서 저절로 사라지는 빈칸 위에 그려서, 줄이 바뀌면 줄 끝·줄 앞에 점이 남지 않는다 */
const plFine = parts => `<p class="pl-fine">${parts.join(' · ').split(' · ').map(x => x.length < 20 ? `<span>${esc(x)}</span>` : esc(x)).join('<i class="pl-sep"> </i>')}</p>`;
function plPlansHTML() {
  const cur = PL.info.sub, U = HX.plans.ui, other = plOtherSrc(cur), cta = plCta(cur);
  const foot = PAY_CHANNEL === 'app'
    ? `${plFine([PU('storeNote', { store: plStoreName() }), PU('auto')])}<div class="pl-links"><button data-act="plRestore">${esc(PU('restore'))}</button><button data-act="plDoc" data-v="terms">${esc(PU('terms'))}</button><button data-act="plDoc" data-v="privacy">${esc(PU('privacy'))}</button></div>`
    : `${plFine([PU('auto'), PU('payBy_toss')])}<div class="pl-links"><button data-act="plDoc" data-v="terms">${esc(PU('terms'))}</button><button data-act="plDoc" data-v="privacy">${esc(PU('privacy'))}</button></div>`;
  return `<div class="pl-head"><h2 class="pl-h">${esc(U.title)}</h2><p class="pl-sub">${esc(U.sub)}</p><button class="pl-x" data-act="plClose" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="pl-body"><div class="pl-cards" role="radiogroup">${HX.plans.order.map(k => plCard(k, cur, PL.pick)).join('')}</div>
    <ul class="pl-rules">${U.rules.map(r => `<li>${esc(r)}</li>`).join('')}<li>${esc(PAY_CHANNEL === 'app' ? U.refund_store : U.refund_toss)}</li></ul>${cur.plan === 'free' ? `<p class="pl-free">${esc(PU('freeNote'))}</p>` : ''}</div>
    <div class="pl-foot">${other ? `<p class="pl-other">${esc(PU('otherSource', { where: plWhere(cur.source) }))}</p>` : `${cta.note ? `<p class="pl-note" id="plNote">${esc(cta.note)}</p>` : ''}<button class="pl-go" id="plGo" data-act="plGo" ${cta.dis ? 'disabled' : ''}>${esc(cta.label)}</button>`}${foot}</div>`;
}
async function plOpen() {
  if (!HX) await coachLoad();
  const load = PL.loading || plLoad();   // 미리 불러 둔 게 있으면 그걸 기다림
  if (!PL.info && !(await Promise.race([load.then(() => true, () => false), new Promise(r => setTimeout(() => r(false), 700))]))) plSheet(plSpin('요금제를 불러오는 중'));   // 0.7초 안에 오면 빈 창 → 내용 바꿔치기 없이 바로 열기(iOS 끊김)
  try { await load; if (!PL.info) throw new Error('plan_load'); } catch { if (!PL.info) return plSheet(`<div class="pl-wait"><b>요금제를 못 불러왔어요</b><button class="pl-go ghost" data-act="plOpen">다시 불러오기</button></div>`); }
  const cur = PL.info.sub;
  PL.pick = cur.plan === 'free' ? HX.plans.recommend : (HX.plans.order.find(k => HX.plans.order.indexOf(k) > HX.plans.order.indexOf(cur.plan)) || cur.plan);
  plSheet(plPlansHTML());
}
function plPick(k) {
  const cur = PL.info.sub; if (k === 'free' || k === cur.plan || plOtherSrc(cur)) return;
  PL.pick = k;
  document.querySelectorAll('.pl-card').forEach(b => { const on = b.dataset.v === k; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  const cta = plCta(cur), go = $('plGo'); if (go) { go.textContent = cta.label; go.disabled = cta.dis; }
  const n = $('plNote'); if (cta.note) { if (n) n.textContent = cta.note; else go.insertAdjacentHTML('beforebegin', `<p class="pl-note" id="plNote">${esc(cta.note)}</p>`); } else if (n) n.remove();
}

/* ===== (d) 결제 — 한 인터페이스, 두 구현체 ===== */
const PAY = {
  web: {   // 토스페이먼츠 자동결제: 카드 등록창 → successUrl 로 돌아와서 서버가 빌링키 발급 + 첫 결제
    async start(plan) {
      const r = await capi('/v1/plan/toss/start', { method: 'POST', json: { plan } }), j = await r.json();
      if (!j.ok) return plFail(j);
      const back = location.origin + location.pathname, ok = back + '?paid=toss', fail = back + '?paid=toss_fail';
      sessionStorage.setItem('nj_pay_wait', JSON.stringify({ plan, at: Date.now() }));
      if (j.mode === 'mock') { location.href = `${COACH_API}/v1/mock-toss/card?${new URLSearchParams({ ck: j.customerKey, ok, fail, amount: j.amount, name: j.orderName })}`; return; }
      await plScript('https://js.tosspayments.com/v2/standard');
      await window.TossPayments(j.clientKey).payment({ customerKey: j.customerKey }).requestBillingAuth({ method: 'CARD', successUrl: ok, failUrl: fail });
    },
  },
  app: {   // 애플·구글 인앱 구독: 스토어 결제창 → 영수증을 서버가 확인. 시험판은 스토어 결제창 흉내(실제 앱은 StoreKit 2 / Play Billing — 꾸러미 문서)
    async start(plan) {
      const P = HX.plans.plans[plan];
      plSheet(`<div class="pl-store"><div class="pl-stag">시험판 · ${esc(plStoreName())} 결제 흉내</div><div class="pl-sapp"><i class="pl-sicon" aria-hidden="true"></i><span><b>니짐내짐 코치 ${esc(P.name)}</b><small>니짐내짐</small></span></div>
        <div class="pl-srow"><span>구독</span><b>월 ${plWon(P.price)}원</b></div><div class="pl-srow"><span>갱신</span><b>1개월마다 · 해지할 때까지</b></div><div class="pl-srow"><span>계정</span><b>시험 계정</b></div>
        <p class="pl-fine">${esc(PU('storeNote', { store: plStoreName() }))}</p>
        <button class="pl-go" id="plStoreOk" data-act="plStoreOk" data-v="${plan}">구독하기</button><button class="pl-go ghost" data-act="plOpen">취소</button></div>`);
    },
    async confirm(plan) {
      const b = $('plStoreOk'); if (b) { b.disabled = true; b.textContent = '확인 중…'; }
      const buy = await (await capi('/v1/plan/sim/store-buy', { method: 'POST', json: { platform: PAY_STORE, plan } })).json();
      if (!buy.ok) return plFail(buy);
      const j = await (await capi('/v1/plan/store/verify', { method: 'POST', json: { platform: PAY_STORE, receipt: buy.receipt } })).json();
      if (!j.ok) return plFail(j);
      plDone(j);
    },
  },
};
function plScript(src) { return new Promise((ok, no) => { if (window.TossPayments) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
function plFail(j) {
  const why = j && j.why;
  if (why === 'other_source') return plOpen();
  toast(why === 'pay' || why === 'card' ? PU('pay_fail') : why === 'billing_limit' ? '오늘은 결제 시도를 더 할 수 없어요' : '잠깐 연결이 안 돼요. 다시 눌러 주세요');
  const b = $('plGo') || $('plStoreOk'); if (b) { b.disabled = false; b.textContent = b.id === 'plStoreOk' ? '구독하기' : plCta(PL.info.sub).label; }
}
async function plGo() {
  const k = PL.pick, cur = PL.info.sub; if (!k || PL.busy) return;
  const go = $('plGo'); if (go) { go.disabled = true; go.textContent = '잠시만요…'; }
  PL.busy = true;
  try {
    if (cur.plan !== 'free' && cur.source === 'toss' && PAY_CHANNEL === 'web') {   // 이미 토스 구독 중: 바꾸기(올림은 남은 기간 몫 결제, 내림은 다음 결제일부터)
      const j = await (await capi('/v1/plan/change', { method: 'POST', json: { plan: k } })).json();
      if (!j.ok) return plFail(j);
      PL.info.sub = j.sub; quSet(j); save();
      if (j.sub.plan === k) return plDone(j); toast(PU('downgradeNote', { date: plDate(j.sub.periodEnd), name: plName(k) })); return plMine();
    }
    await PAY[PAY_CHANNEL].start(k);
  } catch (e) { plFail({ why: 'net' }); }
  finally { PL.busy = false; }
}

/* ===== (e) 결제 끝 → 대화로 돌아와 바로 이어서 ===== */
function plDone(j) {
  PL.info = { ...(PL.info || {}), sub: j.sub, quota: j.quota, quotaMax: j.quotaMax };
  quSet(j); S.coach.fullDay = null; HC.plan = j.sub.plan; save();
  const name = plName(j.sub.plan);
  plSheet(`<div class="pl-done"><i class="pl-ok" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7.5"/></svg></i><h2 class="pl-h">${esc(PU('done_title', { name }))}</h2><p class="pl-sub">${esc(PU('done_body', { x: plX(j.sub.plan) }))}</p>
    <button class="pl-go" id="plBack" data-act="plBack">${esc(PU('done_btn'))}</button></div>`);
  PL.sayAfter = [TU('planStarted', { name, x: plX(j.sub.plan) })];   // 창이 닫힌 뒤에 말풍선(창 뒤 대화가 움직이지 않게)
}
function plSay(lines, btn) {   // 코치 말풍선(이 기기에만 — 서버 대화 기록엔 안 남김)
  const m = { who: 'bot', localOnly: true, kind: 'plan', lines, at: new Date().toISOString(), ...(btn ? { planBtn: true } : {}) };
  S.coach.msgs.push(m); S.coach.msgs = S.coach.msgs.slice(-200); save();
  if ($('cc') && !CCS.busy) { const el = ccAppend(ccBubble(m, S.coach.msgs.length - 1)); if (el) { el.classList.add('cc-in'); ccStream(el, m, () => ccToEnd(false)); } ccToEnd(true); }
  return m;
}
/* 한도에 닿으면 1번만(하루에) 말풍선 — 조르지 않음. 그 뒤엔 짧은 알림만 */
function plFull() {
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  if (S.coach.fullDay === day) { toast(PU('fullAgain')); return false; }
  S.coach.fullDay = day; save();
  if (!PL.loading) PL.loading = plLoad().catch(() => null).finally(() => { PL.loading = null; });   // «요금제 보기»를 누르기 전에 미리 불러 둠
  const top = PL.info && PL.info.sub && PL.info.sub.plan === 'pro' || S.coach.max >= HX.plans.plans.pro.day;
  plSay([TU('planFull'), ...(top ? [] : [TU('planFullMore')]), TU('planFullSafe')], !top);
  return true;
}
/* 서버가 알린 요금제 변화(결제 실패·환불·기간 끝) — 1번만 */
function plNotice(n) {
  if (!n || !HX) return;
  const name = n.plan ? plName(n.plan) : '';
  const line = n.kind === 'pay_failed' ? TU('planFailed') : n.kind === 'refunded' ? TU('planRefunded') : TU('planExpired', { name });
  plSay([line], true); capi('/v1/plan/seen', { method: 'POST', json: {} }).catch(() => {});
  PL.info = null;
}
async function plReturn() {   // 토스 카드 등록창에서 돌아옴(successUrl / failUrl)
  const q = new URLSearchParams(location.search), paid = q.get('paid'); if (!paid) return;
  const clean = () => history.replaceState(null, '', location.pathname + location.hash);
  if (paid === 'toss_fail' || !q.get('authKey')) { clean(); sessionStorage.removeItem('nj_pay_wait'); await coachLoad().catch(() => {}); return toast(q.get('code') === 'PAY_PROCESS_CANCELED' ? PU('pay_cancel') : PU('pay_fail')); }
  const authKey = q.get('authKey'), customerKey = q.get('customerKey'); clean();
  if (S.tab !== 'home') { S.tab = 'home'; render(); }
  await coachLoad();
  plSheet(plSpin('결제를 확인하는 중'));
  try {
    const j = await (await capi('/v1/plan/toss/confirm', { method: 'POST', json: { authKey, customerKey } })).json();
    sessionStorage.removeItem('nj_pay_wait');
    if (!j.ok) { plClose(); return toast(PU('pay_fail')); }
    plDone(j);
  } catch { plClose(); toast('결제 확인이 늦어지고 있어요. 잠시 뒤 내 요금제에서 확인해 주세요'); }
}

/* ===== (f) 내 요금제: 바꾸기·해지·다음 결제일·결제 내역 ===== */
function plMineHTML() {
  const cur = PL.info.sub, P = HX.plans.plans[cur.plan], U = HX.plans.ui, free = cur.plan === 'free', other = plOtherSrc(cur);
  const status = cur.status === 'cancel_pending' ? PU('my_cancelled', { date: plDate(cur.periodEnd), name: P.name })
    : free && cur.status === 'failed' ? PU('my_failed', { date: plDate(cur.pays && cur.pays[0] && cur.pays[0].at) }) : free && cur.status === 'refunded' ? PU('my_refunded') : '';
  const rows = free ? '' : `<div class="pl-kv"><span>${esc(U.my_next)}</span><b>${cur.status === 'cancel_pending' ? '결제 안 됨(해지 예약)' : esc(plDate(cur.periodEnd))}${cur.nextPlan ? ` · ${esc(plName(cur.nextPlan))}(으)로` : ''}</b></div>
    <div class="pl-kv"><span>${esc(U.my_payBy)}</span><b>${esc(plWhere(cur.source))}${cur.card && cur.source === 'toss' ? `<small class="pl-card2">${esc(cur.card)}</small>` : ''}</b></div>`;
  const storeHow = !free && cur.source !== 'toss' ? `<p class="pl-fine">${esc(PU('my_storeCancel_' + cur.source))}</p>` : '';
  const up = !other && !cur.canResume && HX.plans.order.indexOf(cur.plan) < HX.plans.order.length - 1;   // 더 올릴 요금제가 있을 때만(해지 예약 중엔 해지 취소가 먼저 — 서버도 그 전엔 못 바꿈)
  const acts = (up ? `<button class="pl-go" id="plUp" data-act="plOpen">${esc(U.my_upgrade)}</button>` : '') + (free ? '' : `${!other ? `<button class="pl-go ghost" data-act="plOpen">${esc(U.my_change)}</button>` : ''}${cur.canCancel ? `<button class="pl-link red" data-act="plCancelAsk">${esc(U.my_cancel)}</button>` : ''}${cur.canResume ? `<button class="pl-go" data-act="plResume">${esc(U.my_resume)}</button>` : ''}`);
  const kind = k => PU('kind_' + k) || k;
  const hist = (cur.pays || []).length ? `<ul class="pl-hist">${cur.pays.map(p => `<li><span><b>${esc(kind(p.kind))}</b><small>${esc(plDate(p.at))} · ${esc(plName(p.plan))}</small></span><em class="${p.amount < 0 ? 'neg' : p.status === 'FAILED' ? 'fail' : ''}">${p.amount == null ? '스토어 계산' : `${p.amount < 0 ? '−' : ''}${plWon(Math.abs(p.amount))}원`}</em></li>`).join('')}</ul>` : `<p class="pl-fine">${esc(U.my_noHistory)}</p>`;
  const demo = CCS.demo ? `<div class="pl-demo">${cur.source === 'toss' && !free ? `<button class="btn sm ghost demochip" data-act="plSim" data-v="due">🧪 다음 결제일 당기기</button><button class="btn sm ghost demochip" data-act="plSim" data-v="duefail">🧪 다음 결제 실패</button><button class="btn sm ghost demochip" data-act="plSim" data-v="refund">🧪 환불</button>` : ''}${cur.source && cur.source !== 'toss' && !free ? ['renew', 'cancel', 'resume', 'fail', 'refund'].map(w => `<button class="btn sm ghost demochip" data-act="plSim" data-v="st_${w}">🧪 스토어 ${({ renew: '갱신', cancel: '해지', resume: '해지 취소', fail: '결제 실패', refund: '환불' })[w]}</button>`).join('') : ''}</div>` : '';   /* harness-ok: 🧪 시연 버튼 이름(코치 말 아님) */
  return `<div class="pl-head"><h2 class="pl-h">${esc(U.my_title)}</h2><button class="pl-x" data-act="plClose" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="pl-body"><div class="pl-mine"><span class="pl-nm">${esc(P.name)}${free ? '' : `<small>월 ${plWon(P.price)}원</small>`}</span><b class="pl-big" id="plUsed">${esc(quLabel())}</b><div class="pl-bar" role="progressbar" aria-label="오늘 사용량" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${quPct() || 0}"><i class="${quFull() ? 'out' : ''}" style="width:${quPct() || 0}%"></i></div><small>${esc(PU('refill'))}</small>${status ? `<p class="pl-st">${esc(status)}</p>` : ''}</div>
    ${rows}${other ? `<p class="pl-other">${esc(PU('otherSource', { where: plWhere(cur.source) }))}</p>` : ''}${storeHow}<div class="pl-acts">${acts}</div>
    <h3 class="pl-h3">${esc(U.my_history)}</h3>${hist}${demo}</div>`;
}
async function plMine() {
  if (!HX) await coachLoad();
  if (!PL.info) plSheet(plSpin('불러오는 중'));
  try { await plLoad(); } catch { if (!PL.info) return plSheet(`<div class="pl-wait"><b>못 불러왔어요</b><button class="pl-go ghost" data-act="plMine">다시 불러오기</button></div>`); }
  plSheet(plMineHTML());
}
function plCancelAsk() {
  const cur = PL.info.sub, P = HX.plans.plans[cur.plan];
  plSheet(`<div class="pl-ask"><h2 class="pl-h">${esc(PU('cancel_title'))}</h2><p class="pl-sub">${esc(PU('cancel_body', { date: plDate(cur.periodEnd), name: P.name, x: plX(cur.plan) }))}</p>
    <button class="pl-go" data-act="plMine">${esc(PU('cancel_keep'))}</button><button class="pl-go ghost red" id="plCancelOk" data-act="plCancelOk">${esc(PU('cancel_ok'))}</button></div>`);
}
async function plPost(path, json = {}) {
  const j = await (await capi(path, { method: 'POST', json })).json();
  if (j.ok && j.sub) { PL.info.sub = j.sub; HC.plan = j.sub.plan; quSet(j); save(); }
  return j;
}
async function plSim(v) {
  const j = v.startsWith('st_') ? await plPost('/v1/plan/sim/store-event', { what: v.slice(3) })
    : v === 'refund' ? await plPost('/v1/plan/sim/toss-refund') : await plPost('/v1/plan/sim/toss-due', { fail: v === 'duefail' });
  if (!j.ok) return toast('시험 동작 실패: ' + (j.why || ''));
  await plLoad(); const n = PL.info.sub.notice; if (n) plNotice(n), await plLoad();
  plSheet(plMineHTML()); if ($('cc')) ccQuota();
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act, v = b.dataset.v;
  const H = {
    plOpen: () => plOpen(), plMine: () => plMine(), plClose: () => plClose(), plPick: () => plPick(v), plGo: () => plGo(),
    plStoreOk: () => PAY.app.confirm(v).catch(() => plFail({ why: 'net' })),
    plBack: () => plClose(() => { if (S.tab !== 'home') { S.tab = 'home'; } render(); }),
    plCancelAsk: () => plCancelAsk(),
    plCancelOk: async () => { b.disabled = true; const j = await plPost('/v1/plan/cancel'); if (!j.ok) return toast('해지를 못 했어요. 다시 눌러 주세요'); toast(PU('cancel_done', { date: plDate(j.sub.periodEnd) })); plSheet(plMineHTML()); },
    plResume: async () => { b.disabled = true; const j = await plPost('/v1/plan/resume'); if (!j.ok) return toast('다시 눌러 주세요'); toast(PU('resume_done', { date: plDate(j.sub.periodEnd) })); plSheet(plMineHTML()); },
    plRestore: async () => { toast('구매 내역을 확인하는 중이에요'); await plLoad(); plSheet(plPlansHTML()); },   // 실제 앱: StoreKit «구매 복원» → 서버 확인
    plDoc: () => toast(`실제 앱 ${v === 'terms' ? PU('terms') : PU('privacy')} 화면으로 가요(시험판)`),
    plSim: () => plSim(v),
  };
  if (!H[a]) return;
  e.stopImmediatePropagation(); e.preventDefault(); H[a]();
}, true);
plReturn();

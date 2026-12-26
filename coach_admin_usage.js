'use strict';
/* 코치 관리 «사용량 계산» 탭(플랫폼 관리자만 · 보기 전용). 숫자는 모두 서버(/admin/v1/usage = plans.json·limits.json·words.json)에서 받고, % 는 손님 화면과 같은 use_pct.js 로 계산한다.
   못 받은 값은 짐작해 채우지 않고 «불러오지 못했어요». 회원 자료는 부르지 않고, 직접 계산해 보기는 저장하지 않는다. */
const UC = { v: null, plan: null, text: null, photo: null, own: false, custom: null };
const UC_MISS = '불러오지 못했어요';
const isN = n => typeof n === 'number' && Number.isFinite(n);
const nf = n => n.toLocaleString('ko-KR');
const ucv = (n, unit = '') => isN(n) ? `${nf(n)}${unit}` : `<span class="uc-miss">${UC_MISS}</span>`;

async function ucLoad() {   // 열 때마다 새로 받는다(설정이 바뀌었는데 옛 숫자가 남지 않게)
  UC.v = null; const v = await api('/admin/v1/usage'); UC.v = v;
  if (!v.plans.some(p => p.id === UC.plan)) UC.plan = (v.plans[0] || {}).id;
  if (UC.text == null) { UC.text = 1; UC.photo = 1; }
}
const ucPlan = () => UC.v.plans.find(p => p.id === UC.plan) || {};
const pctOf = (used, max) => isN(used) && isN(max) ? usePct(used, max) : undefined;

/* 직접 계산해 보기: 화면과 시험이 같이 씀 */
function ucCalc(V, planId, texts, photos, custom) {
  const p = V.plans.find(x => x.id === planId) || {}, free = planId === V.freeId;
  if (![p.day, V.photo, texts, photos].every(isN)) return null;
  const used = useSum(texts, photos, V.photo), max = useMax(p.day, free, custom);
  return { used, max, free, day: p.day, pct: usePct(used, max), raw: max > 0 ? used * USE_PCT.full / max : null };
}
function ucWhy(r) {
  if (!r.max) return '한도가 0번이라 아무것도 묻기 전부터 다 쓴 걸로 보여요.';
  if (r.used > r.max) return '한도를 넘는 숫자예요. 실제로는 한도를 넘는 질문이 막혀서 여기까지 쓸 수 없어요.';
  if (r.used === r.max) return '한도를 딱 다 썼어요.';
  if (!r.used) return '아직 아무것도 안 썼어요.';
  if (r.raw < USE_PCT.min) return `조금이라도 썼으니 최소 ${USE_PCT.min}%로 보여요.`;
  return Number.isInteger(r.raw) ? '나누어떨어져서 버릴 소수가 없어요.' : '소수점 아래는 버려요.';
}
function ucResHTML() {
  const V = UC.v, r = ucCalc(V, UC.plan, UC.text, UC.photo, UC.own ? UC.custom : null);
  if (!r) return `<p class="uc-miss">${UC_MISS}</p>`;
  const lim = UC.own ? (r.free ? `무료라서 따로 준 ${nf(r.max)}번을 그대로 써요.` : `요금제 ${nf(r.day)}번과 따로 준 ${nf(UC.custom)}번 중 큰 쪽인 ${nf(r.max)}번을 써요.`) : `요금제 한도 ${nf(r.max)}번을 써요.`;
  const raw = r.raw == null ? '' : ` = ${nf(Math.floor(r.raw * 10 ** 2) / 10 ** 2)}`;
  return `<p class="uc-eq" id="ucEq"><span>(글 ${nf(UC.text)} + 사진 ${nf(UC.photo)} × ${nf(V.photo)})</span> <span>÷ ${nf(r.max)}</span> <span>× ${USE_PCT.full}${raw}</span></p>
    <p class="uc-out"><b id="ucPct">${typeof V.used === 'string' ? esc(V.used.replace('{p}', r.pct)) : r.pct + '%'}</b></p>
    <p class="uc-sm" id="ucWhy">${lim} ${ucWhy(r)}</p>`;
}
const ucStep = (k, label, unit) => `<div class="uc-f"><span id="ucL_${k}">${label}</span><span class="ca-step uc-step"><button data-act="ucStep" data-v="${k}:-1" aria-label="${label} 줄이기">−</button><input id="uc_${k}" inputmode="numeric" autocomplete="off" maxlength="4" value="${esc(UC[k])}" aria-labelledby="ucL_${k}"><button data-act="ucStep" data-v="${k}:1" aria-label="${label} 늘리기">+</button></span><i>${unit}</i></div>`;
function ucCalcHTML() {
  const V = UC.v;
  return `<div class="uc-f"><span>요금제</span><div class="ca-seg uc-seg" id="ucPlans">${V.plans.map(p => `<button class="${UC.plan === p.id ? 'on' : ''}" aria-pressed="${UC.plan === p.id}" data-act="ucPlan" data-v="${esc(p.id)}">${esc(p.name || UC_MISS)}</button>`).join('')}</div></div>
    ${ucStep('text', '글 질문', '번')}${ucStep('photo', '사진', '장')}
    <div class="uc-f"><span>따로 준 한도</span><div class="ca-seg uc-seg" id="ucOwn"><button class="${UC.own ? '' : 'on'}" aria-pressed="${!UC.own}" data-act="ucOwn" data-v="0">없음</button><button class="${UC.own ? 'on' : ''}" aria-pressed="${UC.own}" data-act="ucOwn" data-v="1">있음</button></div></div>
    ${UC.own ? ucStep('custom', '따로 준 횟수', '번') : ''}
    <div class="uc-res" id="ucRes" aria-live="polite">${ucResHTML()}</div>`;
}
const ucTable = (id, heads, rows) => `<div class="uc-tb" id="${id}" role="table" style="--n:${heads.length}"><div class="uc-tr uc-th" role="row">${heads.map(h => `<span role="columnheader">${h}</span>`).join('')}</div>${rows.map(r => `<div class="uc-tr" role="row">${r.map((c, i) => `<span role="cell"${i ? ` data-l="${heads[i]}"` : ''}>${i ? `<em>${c}</em>` : `<b>${c}</b>`}</span>`).join('')}</div>`).join('')}</div>`;
const ucGroups = (s, extra) => `<ul class="uc-gs">${s.groups.map(g => `<li><b>${esc(g.name)}${g.part ? ' 일부' : ''}</b><span class="uc-sm">예: ${esc(g.ex)}</span>${g.items.length > 1 ? `<details class="ca-vars uc-d"><summary>${g.items.length}가지 보기</summary><p>${g.items.map(esc).join(', ')}</p></details>` : ''}</li>`).join('')}${s.unnamed ? `<li><b>아직 이름을 안 붙인 질문 ${nf(s.unnamed)}가지</b></li>` : ''}${extra}</ul>`;
const ucSides = V => V.counted && V.free ? `<div class="uc-two"><section class="ca-blk" id="ucCounted"><h2>깎이는 것</h2>${ucGroups(V.counted, `<li><b>사진으로 묻기</b><span class="uc-sm">한 장에 글 질문 ${ucv(V.photo, '번')}만큼. 글을 같이 써도 똑같아요</span></li>`)}</section>
    <section class="ca-blk" id="ucFree"><h2>안 깎이는 것</h2>${ucGroups(V.free, (V.always || []).map(x => `<li><b>${esc(x.name)}</b><span class="uc-sm">${esc(x.note)}</span></li>`).join(''))}</section></div>` : `<section class="ca-blk"><h2>깎이는 것과 안 깎이는 것</h2><p class="uc-miss">${UC_MISS}</p></section>`;
function ucHTML() {
  const V = UC.v; if (!V) return '<div class="ca-empty">불러오는 중…</div>';
  const base = (V.plans.find(p => p.id === V.freeId) || {}).day, ph = ucv(V.photo);
  const times = p => p.id === V.freeId ? '기준' : isN(p.day) && isN(base) && base > 0 ? `${nf(Math.round(p.day / base * 10) / 10)}배` : ucv();
  return `<div class="uc"><div class="ca-head"><h1>사용량 계산</h1><p>손님에게는 %만 보여요. 그 %가 어떤 숫자와 식으로 나오는지 보는 곳이에요. 코치 서버가 쓰는 설정 파일을 열 때마다 새로 읽고, 여기서는 고칠 수 없어요.</p>
    <div class="uc-top"><span class="uc-sm">설정이 마지막으로 바뀐 때 ${esc(when(V.updatedAt)) || UC_MISS}</span><button class="ca-btn sm ghost" data-act="ucReload" id="ucReload">새로고침</button></div></div>
    <section class="ca-blk"><h2>요금제별 한도</h2>${ucTable('ucPlanTb', ['요금제', '하루 한도', '무료와 비교', '글 1번에', '사진 1장에', '월 가격'], V.plans.map(p => [esc(p.name || UC_MISS), ucv(p.day, '번'), times(p), ucv(pctOf(1, p.day), '%'), ucv(pctOf(V.photo, p.day), '%'), ucv(p.price, '원')]))}</section>
    <section class="ca-blk" id="ucRule"><h2>계산식</h2><p class="uc-eq"><span>사용량 % =</span> <span>(글 질문 수 + 사진 수 × ${ph})</span> <span>÷ 오늘 한도</span> <span>× ${USE_PCT.full}</span></p>
      <ul class="uc-ul"><li>소수점 아래는 버려요.</li><li>조금이라도 쓰면 최소 ${USE_PCT.min}%, 다 쓰기 전에는 최대 ${USE_PCT.max}%로 보여요.</li><li>매일 한국 시간 0시에 0%부터 다시 시작해요. 남은 양은 넘어가지 않아요.</li><li>회원에게 한도를 따로 준 경우, 무료는 그 값을 그대로 쓰고 유료는 요금제 값과 비교해 큰 쪽을 써요.</li></ul></section>
    <section class="ca-blk"><h2>직접 계산해 보기</h2><p class="uc-sm">연습용이에요. 저장되지 않고 회원에게 영향이 없어요.</p><div id="ucCalc">${ucCalcHTML()}</div></section>
    ${ucSides(V)}
    <section class="ca-blk" id="ucCaps"><h2>뒤에서 따로 거는 상한</h2><p>손님 화면에는 안 보이는 안전장치예요. AI 비용이 새는 걸 막아요.</p>
      ${ucTable('ucCapTb', ['요금제', '한 사람 하루 AI 호출', '코치가 만드는 반복 부탁'], V.plans.map(p => [esc(p.name || UC_MISS), ucv(p.ai, '번'), ucv(p.repeat, '개')]))}
      <ul class="uc-ul"><li>한 사람 하루 AI 호출은 오늘 한도의 ${ucv(V.aiTimes, '배')}이고, 아무리 작아도 ${ucv(V.aiMin, '번')}이에요. 따로 준 한도도 같은 식이에요.</li><li>질문 하나에 AI를 두세 번 부르기도 해서 한도보다 넉넉하게 둬요.</li><li>상한에 걸리면 준비된 답이 나가고 사용량은 안 깎여요.</li></ul>
      <dl class="uc-dl"><div><dt>서비스 전체 하루 AI 호출</dt><dd>${ucv(V.aiAll, '번')}</dd></div><div><dt>한 사람이 하루에 올리는 사진</dt><dd>${ucv(V.photoDay, '장')}</dd></div><div><dt>정해 둔 말로 보내는 반복 부탁</dt><dd>${ucv(V.sayMax, '개')}</dd></div></dl></section></div>`;
}
function ucAfter() { const s = document.querySelector('.ca-side'), on = s && s.querySelector('a.on'); if (on && s.scrollWidth > s.clientWidth) s.scrollLeft = on.offsetLeft - (s.clientWidth - on.offsetWidth) / 2; }   // 휴대폰에서 켜진 메뉴가 보이게
const ucClamp = n => Math.max(0, Math.min(isN(UC.v.customMax) ? UC.v.customMax : Infinity, Math.floor(n) || 0));
function ucClick(a, v) {
  if (!/^uc/.test(a)) return false;
  if (a === 'ucReload') { load(true); return true; }
  if (!UC.v) return true;
  if (a === 'ucPlan') { UC.plan = v; if (UC.own && UC.custom == null) UC.custom = ucPlan().day; }
  if (a === 'ucOwn') { UC.own = v === '1'; if (UC.own && UC.custom == null) UC.custom = ucPlan().day || 0; }
  if (a === 'ucStep') { const [k, d] = v.split(':'); UC[k] = ucClamp((UC[k] || 0) + +d); $('uc_' + k).value = UC[k]; $('ucRes').innerHTML = ucResHTML(); return true; }
  $('ucCalc').innerHTML = ucCalcHTML(); return true;
}
function ucInput(e) {
  const m = /^uc_(text|photo|custom)$/.exec(e.target.id || ''); if (!m) return false;
  if (!UC.v) return true; const s = e.target.value.replace(/\D/g, ''); UC[m[1]] = ucClamp(+s); e.target.value = s === '' ? '' : UC[m[1]]; $('ucRes').innerHTML = ucResHTML(); return true;
}

'use strict';
/* 코치 관리 — «코치 AI 설정» 탭(플랫폼 관리자만). coach_admin.js 의 api·esc·toast·draw 를 같이 쓴다.
   뼈대(레퍼런스 12곳 정리 refs/references.md): 상태 머리 → 고르기 표(월 추정액 강조) → 시험 나란히 → 자동 전환 사슬 → 바꾼 기록 → 가격표·기준(접힘) */
const AIS = { v: null, slot: 'chat', vendor: 'anthropic', pick: { chat: null, vision: null }, job: null, poll: null, modal: null, open: {}, prices: null, basis: null, busy: '' };
const won = n => n == null ? '' : Math.round(n).toLocaleString('ko-KR');
const VL = { anthropic: 'Claude', openai: 'GPT', gemini: 'Gemini' };
const SLOT = { chat: '대화용', vision: '사진용' };
const KEYST = { connected: ['연결됨', 'ok'], missing: ['키 필요', 'amber'], sim: ['흉내 연결(시험)', 'sim'] };
const md = s => s ? new Date(s).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const sameM = (a, b) => a && b && a.vendor === b.vendor && a.model === b.model;

async function aiLoad(force) {
  if (!force && AIS.v) return;
  AIS.v = await api('/admin/v1/ai');
  if (!AIS.v.vendors.find(x => x.id === AIS.vendor)) AIS.vendor = 'anthropic';
}
function costLine(m, slot, B) {
  const c = slot === 'chat' ? m.chatCost : m.visionCost;
  if (!c || !c.priced) return `<span class="ai-cost none">가격 미입력</span>`;
  const nx = c.next ? `<small class="ai-next">${esc(c.next.from.slice(5).replace('-', '/'))}부터 약 ${won(c.next.month)}원${c.next.over && slot === 'chat' ? ' · 요금 넘음' : ''}</small>` : '';
  if (slot === 'chat') return `<span class="ai-cost${c.over ? ' over' : ''}"><b>월 약 ${won(c.month)}원</b><small>최대 사용자 1인 · ${esc(B.topName)} 요금 ${won(B.topPrice)}원의 ${esc(c.pct)}%</small>${nx}</span>`;
  return `<span class="ai-cost"><b>1장 약 ${esc(c.per)}원</b><small>하루 ${esc(B.photoDay)}장 기준 월 약 ${won(c.month)}원</small>${nx}</span>`;
}
function bar(m, slot, max) { const c = slot === 'chat' ? m.chatCost : m.visionCost; if (!c || !c.priced || !max) return ''; const w = Math.max(2, Math.min(100, c.month / max * 100)); return `<i class="ai-bar${c.over && slot === 'chat' ? ' over' : ''}"><i style="transform:scaleX(${(w / 100).toFixed(3)})"></i></i>`; }
function badges(m, slot, cur) {
  const t = slot === 'chat' ? m.chatTest : m.visionTest, out = [];
  if (sameM(cur[slot], { vendor: AIS.vendor, model: m.id })) out.push('<span class="ca-lv ok">지금 씀</span>');
  if ((slot === 'chat' ? m.chat : m.vision) === null) out.push('<span class="ca-lv">미분류</span>');
  out.push(!t ? '<span class="ca-lv amber">시험 안 해 봄</span>' : t.pass ? `<span class="ca-lv ok">시험 통과 ${esc(md(t.at))}</span>` : `<span class="ca-lv red">시험 지적 ${esc(t.flags + t.fails)}</span>`);
  return out.join('');
}
function listHTML(V, slot, B, cur) {
  const ven = V.vendors.find(x => x.id === AIS.vendor), L = ven.list;
  const noKey = `<div class="ai-empty"><b>${esc(VL[ven.id])} 키가 없어요</b><p>서버 금고(환경변수 ${esc({ anthropic: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY', gemini: 'GEMINI_API_KEY' }[ven.id])})에 키를 넣으면 이 회사 모델을 고를 수 있어요. 키는 이 화면에 나오지 않아요.</p>${L.fromPrices && ven.models.length ? `<p>아래는 가격표에 있는 이 회사 모델 ${ven.models.length}개의 예상 비용이에요. 키를 넣으면 회사에서 받은 실제 목록으로 바뀌고 고를 수 있어요.</p>` : ''}</div>`;
  if (ven.key === 'missing' && !(L.fromPrices && ven.models.length)) return noKey;
  if (!ven.models.length) return `<div class="ai-empty"><b>아직 모델 목록을 안 받았어요</b><p>«목록 새로고침»을 누르면 ${esc(VL[ven.id])}에서 쓸 수 있는 모델을 받아 와요.</p>${L.err ? `<p class="ca-err">갱신 실패(${esc(md(L.errAt))}) — ${esc(L.err)}</p>` : ''}</div>`;
  const ok = ven.models.filter(m => (slot === 'chat' ? m.chat : m.vision) === true), unk = ven.models.filter(m => (slot === 'chat' ? m.chat : m.vision) === null && m.chat !== false);
  const max = Math.max(1, ...V.vendors.flatMap(x => x.models).map(m => { const c = slot === 'chat' ? m.chatCost : m.visionCost; return c && c.priced ? c.month : 0; }));
  const sel = AIS.pick[slot] || cur[slot];
  const row = m => { const on = !m.locked && sameM(sel, { vendor: AIS.vendor, model: m.id }), inner = `<span class="ai-dot" aria-hidden="true"></span><span class="ai-name"><b>${esc(m.name && m.name !== m.id ? m.name : m.id)}</b><code>${esc(m.id)}</code><span class="ai-bdg">${m.locked ? '<span class="ca-lv">키 넣으면 고를 수 있어요</span>' : badges(m, slot, cur)}</span></span>${costLine(m, slot, B)}${bar(m, slot, max)}`;
    return m.locked ? `<div class="ai-m lock" aria-disabled="true">${inner}</div>` : `<button class="ai-m${on ? ' on' : ''}" data-act="aiPick" data-v="${esc(m.id)}" aria-pressed="${on}">${inner}</button>`; };
  return `${ven.key === 'missing' ? noKey : ''}<div class="ai-list" id="aiList">${ok.sort((a, b) => ((slot === 'chat' ? a.chatCost : a.visionCost).month || 1e12) - ((slot === 'chat' ? b.chatCost : b.visionCost).month || 1e12)).map(row).join('')}
    ${unk.length ? `<p class="ai-sub">미분류 — 회사가 ${slot === 'chat' ? '글 생성' : '사진 입력'} 가능 여부를 알려 주지 않았고 판별표에도 없어요</p>${unk.map(row).join('')}` : ''}</div>`;
}
function testHTML() {
  const j = AIS.job; if (!j) return '';
  if (j.status === 'running') return `<div class="ca-card ai-test" id="aiTest"><div class="ca-row"><b>시험 돌리는 중…</b><small>글 질문 5개·사진 2장을 지금 설정과 고른 모델로 함께 물어봐요</small></div><div class="ai-prog"><i></i></div></div>`;
  if (j.status === 'error') return `<div class="ca-card ai-test" id="aiTest"><p class="ca-err">시험을 끝내지 못했어요 — ${esc(j.err || '')}</p></div>`;
  const base = j.baseRows || [], cell = r => r ? `<div class="ai-ans${r.ai ? '' : ' bad'}">${(r.lines || []).map(l => `<p>${esc(l)}</p>`).join('') || '<p class="muted">(답 없음)</p>'}<div class="ai-flags">${r.ai ? '' : '<span class="ca-lv red">AI 답 못 함 → 규칙 답</span>'}${(r.flags || []).map(f => `<span class="ca-lv amber" title="${esc(f)}">${esc(f.length > 34 ? f.slice(0, 34) + '…' : f)}</span>`).join('')}${(r.errs || []).length ? `<span class="ca-lv red">호출 실패</span>` : ''}${r.ai && !(r.flags || []).length ? '<span class="ca-lv ok">검사 통과</span>' : ''}<small>${esc((r.ms / 1000).toFixed(1))}초</small></div></div>` : '<div class="ai-ans muted"><p>지금 설정과 같아 한 번만 물었어요</p></div>';
  return `<div class="ca-card ai-test" id="aiTest"><div class="ca-row"><b>시험 결과</b><span class="ca-lv ${j.pass ? 'ok' : 'red'}">${j.pass ? '통과' : '지적 있음'}</span><small>${esc(md(j.at))} · 금지 말투·기록과 다른 말은 코치와 같은 기계 검사로 표시</small></div>
    <div class="ai-cmp"><div class="ai-cmph"><span>질문</span><span>지금 설정 · ${esc(j.slots.map(s => j.base[s].model).join(' / '))}</span><span>고른 모델 · ${esc(j.slots.map(s => j.cand[s].model).join(' / '))}</span></div>
    ${j.rows.map((r, i) => `<div class="ai-cmpr"><div class="ai-q">${r.photo ? `<span class="ca-lv">사진</span>` : ''}<b>${esc(r.q)}</b><small>${esc(r.why)}</small></div><div class="ai-col"><em>지금 설정</em>${cell(base[i])}</div><div class="ai-col"><em>고른 모델</em>${cell(r)}</div></div>`).join('')}</div></div>`;
}
function formulaHTML(V) {
  const B = V.basis, T = V.tokens, src = t => t.measured ? `실측 ${t.n}건 평균` : `추정(실측 전 · 기록 ${t.n}건, 30건부터 실측)`;
  const p = V.costNow.chat.priced ? V.costNow.chat.price : null;
  return `<div class="ai-fx">
    <p><b>대화용 월 비용</b> = (질문 1번 비용 × 하루 ${esc(B.topDay)}번 × 30일) + (먼저 말 걸기 1번 비용 × 하루 ${esc(B.proactiveDay)}번 × 30일)</p>
    <p><b>1번 비용</b> = (입력 토큰 × 입력 단가 + 캐시 읽기 × 캐시 단가 + 캐시 쓰기 × 쓰기 단가 + 출력 토큰 × 출력 단가) ÷ 100만 × 환율 ${won(B.fx)}원</p>
    <p><b>사진용</b> = 사진 1장 비용 × 하루 ${esc(B.photoDay)}장 × 30일</p>
    <table class="ca-tb ai-tt"><thead><tr><th>쓴 숫자</th><th>입력</th><th>캐시 읽기</th><th>출력</th><th>출처</th></tr></thead><tbody>
      <tr><td>질문 1번(다시 부른 것 포함)</td><td>${won(T.chat.in)}</td><td>${won(T.chat.cr)}</td><td>${won(T.chat.out)}</td><td>${esc(src(T.chat))}</td></tr>
      <tr><td>먼저 말 걸기 1번</td><td>${won(T.proactive.in)}</td><td>${won(T.proactive.cr)}</td><td>${won(T.proactive.out)}</td><td>${T.proactive.sameAsChat ? `질문 1번 값 그대로(말 걸기 기록 ${esc(T.proactive.n)}건)` : esc(src(T.proactive))}</td></tr>
      <tr><td>사진 1장</td><td>${won(T.vision.in)}</td><td>${won(T.vision.cr)}</td><td>${won(T.vision.out)}</td><td>${esc(src(T.vision))}</td></tr></tbody></table>
    <p class="ca-note">최대 사용자 = ${esc(B.topName)} 요금 하루 ${esc(B.planDay)}번${B.topDayFromPlan ? '(요금제를 따라감)' : ` → 지금은 ${esc(B.topDay)}번으로 따로 정함`} + 먼저 말 걸기 하루 ${esc(B.proactiveDay)}번. 회사마다 글자를 토큰으로 세는 방식이 달라 같은 대화도 토큰 수가 조금씩 달라요(평균 하나로 계산).${p ? ` 지금 대화용 단가: 입력 $${esc(p.input)} · 캐시 $${esc(p.cacheRead)} · 출력 $${esc(p.output)} / 100만 토큰(확인일 ${esc(p.checkedAt)}).` : ''}</p></div>`;
}
function basisHTML(V) {
  const B = AIS.basis || { topDay: V.basis.topDayFromPlan ? null : V.basis.topDay, proactiveDay: V.basis.proactiveDay, photoDay: V.basis.photoDay };
  AIS.basis = B;
  const st = (k, v, label) => `<div class="ai-stepf"><span>${label}</span><span class="ca-step"><button data-act="aiStep" data-k="${k}" data-v="-1" aria-label="${label} 줄이기">−</button><b>${esc(v)}</b><button data-act="aiStep" data-k="${k}" data-v="1" aria-label="${label} 늘리기">+</button></span></div>`;
  return `<div class="ai-basis"><div class="ai-stepf"><span>최대 사용자 하루 질문</span><div class="ca-seg"><button class="${B.topDay === null ? 'on' : ''}" data-act="aiTopPlan" data-v="plan">요금제 따라감(${esc(V.basis.planDay)}번)</button><button class="${B.topDay !== null ? 'on' : ''}" data-act="aiTopPlan" data-v="own">따로 정하기</button></div></div>
    ${B.topDay !== null ? st('topDay', B.topDay, '하루 질문 수') : ''}${st('proactiveDay', B.proactiveDay, '먼저 말 걸기 하루')}${st('photoDay', B.photoDay, '사진 하루')}
    <div class="ca-acts"><button class="ca-btn sm" data-act="aiBasisSave" id="aiBasisSave">기준 저장</button></div></div>`;
}
function pricesHTML(V) {
  const P = AIS.prices || (AIS.prices = { fx: V.prices.fx, rows: V.prices.rows.map(r => ({ ...r })) });
  const inp = (i, k, w) => `<input class="ai-in${w ? ' ' + w : ''}" data-pi="${i}" data-pk="${k}" value="${esc(P.rows[i][k] ?? '')}" ${['input', 'cacheRead', 'cacheWrite', 'output'].includes(k) ? 'inputmode="decimal"' : ''} aria-label="${k}">`;
  return `<div class="ai-prices"><div class="ai-stepf"><span>환율(원/달러)</span><input class="ai-in sm" id="aiFx" inputmode="numeric" value="${esc(P.fx)}" aria-label="환율"></div>
    <div class="ai-ptw"><table class="ca-tb ai-pt"><thead><tr><th>회사</th><th>모델</th><th>입력 $</th><th>캐시 읽기 $</th><th>캐시 쓰기 $</th><th>출력 $</th><th>적용 시작일</th><th>가격 확인일</th><th></th></tr></thead><tbody>
    ${P.rows.map((r, i) => `<tr><td><button class="ai-vsel" data-act="aiPVendor" data-i="${i}">${esc(VL[r.vendor] || r.vendor)}</button></td><td>${inp(i, 'model', 'w')}</td><td>${inp(i, 'input')}</td><td>${inp(i, 'cacheRead')}</td><td>${inp(i, 'cacheWrite')}</td><td>${inp(i, 'output')}</td><td>${inp(i, 'from', 'd')}</td><td>${inp(i, 'checkedAt', 'd')}</td><td><button class="ai-x" data-act="aiPDel" data-i="${i}" aria-label="이 줄 빼기">×</button></td></tr>`).join('')}
    </tbody></table></div><p class="ca-note">1M(100만) 토큰당 달러. 캐시 쓰기를 비우면 입력 단가로 계산해요. 같은 모델에 «적용 시작일»이 다른 줄을 더 넣으면 그날부터 그 값으로 계산해요(미래 가격 미리 넣기).</p>
    <div class="ca-acts"><button class="ca-btn sm ghost" data-act="aiPAdd">줄 더하기</button><button class="ca-btn sm" data-act="aiPSave" id="aiPSave">가격표 저장</button></div></div>`;
}
function modalHTML() {
  const M = AIS.modal; if (!M) return '';
  return `<div class="ai-modal" id="aiModal" role="dialog" aria-modal="true" aria-labelledby="aiMT"><div class="ai-scrim" data-act="aiMClose"></div><div class="ai-sheet"><b id="aiMT">${esc(M.title)}</b>
    <ul>${M.items.map(w => `<li class="${w.kind === 'over' ? 'red' : ''}">${esc(w.text)}</li>`).join('')}</ul><p>${esc(M.note)}</p>
    <div class="ca-acts"><button class="ca-btn ${M.danger ? 'danger' : ''}" data-act="aiMGo" id="aiMGo">${esc(M.go)}</button><button class="ca-btn ghost" data-act="aiMClose">그만두기</button></div></div></div>`;
}
function aiHTML() {
  const V = AIS.v; if (!V) return '<div class="ca-empty">불러오는 중…</div>';
  const cur = V.current, B = V.basis, slot = AIS.slot, fb = V.fallback || {}, vend = id => V.vendors.find(x => x.id === id);
  const pend = ['chat', 'vision'].filter(s => AIS.pick[s] && !sameM(AIS.pick[s], cur[s]));
  const tile = s => { const c = V.costNow[s]; return `<div class="ai-tile${fb[s] || vend(cur[s].vendor).key === 'missing' ? ' warn' : ''}"><small>${SLOT[s]}</small><b>${esc(VL[cur[s].vendor])} · ${esc(cur[s].model)}</b>${c && c.priced ? `<span>${s === 'chat' ? `최대 사용자 월 약 ${won(c.month)}원 · ${esc(B.topName)} 요금의 ${esc(c.pct)}%` : `1장 약 ${esc(c.per)}원 · 월 약 ${won(c.month)}원`}</span>` : '<span>가격 미입력</span>'}${vend(cur[s].vendor).key === 'missing' ? `<em class="ai-fbn" id="aiNoKey_${s}">${esc(VL[cur[s].vendor])} 키 없음 — 지금은 AI 없이 규칙 답으로 대답해요</em>` : ''}${fb[s] ? `<em class="ai-fbn">자동 전환 중 → ${esc(fb[s].to.model)} (${esc(md(fb[s].since))}부터)</em>` : ''}</div>`; };
  const ven = vend(AIS.vendor);
  return `<div class="ca-head"><h1>코치 AI 설정</h1><p>코치가 답할 때 쓰는 AI 회사와 모델을 고르는 곳이에요. 대화용·사진용을 따로 골라요. 저장하면 서버를 다시 켜지 않아도 다음 질문부터 바로 바뀌어요. 키는 서버 금고에만 있고 이 화면에는 «연결됨/키 필요»만 보여요.</p></div>
  <div class="ai-head" id="aiHead">${tile('chat')}${tile('vision')}
    <div class="ai-tile keys"><small>회사 연결</small>${V.vendors.map(x => `<span class="ai-key"><span class="ai-kdot ${KEYST[x.key][1]}"></span>${esc(VL[x.id])} <b>${esc(KEYST[x.key][0])}</b></span>`).join('')}</div></div>
  ${Object.keys(fb).length ? `<div class="ca-card ai-fbcard" id="aiFb">${Object.entries(fb).map(([s, f]) => `<div class="ai-chain"><span class="ai-node off"><small>고른 모델</small>${esc(f.from.model)}<em>실패</em></span><span class="ai-arrow" aria-hidden="true"></span><span class="ai-node on"><small>지금 일하는 곳(직전 정상)</small>${esc(f.to.model)}</span></div><p class="ca-note">${SLOT[s]} · ${esc(md(f.since))}부터 · 이유: ${esc(f.why)} · 10분마다 고른 모델을 다시 시도해요. 손님 화면에는 오류가 보이지 않아요.</p>`).join('')}</div>` : ''}
  <div class="ai-pickh"><div class="ca-seg" id="aiSlot">${['chat', 'vision'].map(s => `<button class="${slot === s ? 'on' : ''}" data-act="aiSlot" data-v="${s}">${SLOT[s]} 고르기</button>`).join('')}</div>
    <button class="ca-btn sm ghost" data-act="aiRefresh" id="aiRefresh" ${AIS.busy === 'refresh' ? 'disabled' : ''}>${AIS.busy === 'refresh' ? '받는 중…' : '목록 새로고침'}</button></div>
  <nav class="ca-secs ai-vt" id="aiVendors">${V.vendors.map(x => `<button class="${AIS.vendor === x.id ? 'on' : ''}" data-act="aiVendor" data-v="${x.id}">${esc(VL[x.id])}<small>${x.key === 'missing' ? (x.list.fromPrices && x.models.length ? `키 필요 · 가격 ${slot === 'chat' ? x.list.chat : x.list.vision}개` : '키 필요') : x.list.at ? `${slot === 'chat' ? x.list.chat : x.list.vision}개` : '목록 없음'}</small></button>`).join('')}</nav>
  ${ven.key !== 'missing' && ven.list.at ? `<p class="ca-count" id="aiListMeta">${esc(md(ven.list.at))}에 받음 · 원본 ${esc(ven.list.raw)}개 → 대화 ${esc(ven.list.chat)} · 사진 ${esc(ven.list.vision)} · 미분류 ${esc(ven.list.unknown)} · 뺀 것 ${esc(ven.list.dropped)}${ven.list.droppedEx.length ? `(${esc(ven.list.droppedEx.slice(0, 4).map(d => d.id).join(', '))}${ven.list.dropped > 4 ? ' …' : ''})` : ''}${ven.list.err ? ` · <span class="ai-fail" id="aiListErr">갱신 실패(${esc(md(ven.list.errAt))}) — 마지막으로 받은 목록을 보여 줘요</span>` : ''}</p>` : ''}
  ${listHTML(V, slot, B, cur)}
  <p class="ca-note ai-eff">생각 강도: ${esc(ven.effort)} — 우리 코드가 정한 상황별 강도(첫마디 안부·사진 low / 손님 질문 답 medium)를 이 회사 칸으로 옮겨 보내요.</p>
  <div class="ai-bar2${pend.length ? ' on' : ''}" id="aiPend">${pend.length ? `<span>고른 것: ${pend.map(s => `${SLOT[s]} <b>${esc(AIS.pick[s].model)}</b>`).join(' · ')}</span><div class="ca-acts"><button class="ca-btn sm ghost" data-act="aiReset">고른 것 지우기</button><button class="ca-btn sm sub" data-act="aiTest" id="aiTestBtn" ${AIS.job && AIS.job.status === 'running' ? 'disabled' : ''}>시험 돌려보기</button><button class="ca-btn sm" data-act="aiApply" id="aiApplyBtn">적용</button></div>` : '<span class="muted">목록에서 모델을 누르면 여기서 시험하거나 적용할 수 있어요</span>'}</div>
  ${testHTML()}
  <details class="ai-det" ${AIS.open.fx ? 'open' : ''} data-k="fx"><summary>월 비용 계산식과 쓴 숫자 펼쳐 보기</summary>${formulaHTML(V)}</details>
  <h3 class="ca-sub">바꾼 기록</h3>
  <div class="ca-list" id="aiHist">${V.history.length ? V.history.map((h, i) => `<div class="ca-lrow"><b>${esc(md(h.at))}</b><small>${esc(String(h.by).replace(/^acc_/, '관리자 '))}${/^revert/.test(h.why) ? ' · 되돌림' : ''} · 대화 ${esc(h.from.chat.model)} → ${esc(h.to.chat.model)} · 사진 ${esc(h.from.vision.model)} → ${esc(h.to.vision.model)}</small><button class="ca-btn sm ghost" data-act="aiRevert" data-v="${esc(h.id)}" ${i === 0 ? 'id="aiRevert0"' : ''}>이 변경 전으로 되돌리기</button></div>`).join('') : '<div class="ca-empty">아직 바꾼 적이 없어요</div>'}</div>
  ${V.events.length ? `<h3 class="ca-sub">자동 전환 기록</h3><div class="ca-list" id="aiEvents">${V.events.map(e => `<div class="ca-lrow"><b>${esc(md(e.at))}</b><small>${SLOT[e.slot]} · ${esc(e.from.model)} 실패 → ${esc(e.to.model)}로 넘어감 · ${esc(e.why)}</small></div>`).join('')}</div>` : ''}
  <details class="ai-det" ${AIS.open.basis ? 'open' : ''} data-k="basis"><summary>월 비용 기준 바꾸기</summary>${basisHTML(V)}</details>
  <details class="ai-det" ${AIS.open.prices ? 'open' : ''} data-k="prices"><summary>가격표(모델별 1M 토큰당 달러) · ${esc(V.prices.rows.length)}줄</summary>${pricesHTML(V)}</details>
  ${modalHTML()}`;
}
function aiRedraw() { const y = window.scrollY; draw(); window.scrollTo(0, y); }
async function aiPoll() {
  clearTimeout(AIS.poll); if (!AIS.job || AIS.job.status !== 'running') return;
  try { AIS.job = (await api('/admin/v1/ai/test/' + AIS.job.id)).job; } catch { }
  if (AIS.job.status !== 'running') { await aiLoad(true); toast(AIS.job.pass ? '시험 통과' : '시험 끝 — 지적이 있어요'); aiRedraw(); const t = document.getElementById('aiTest'); if (t) t.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
  AIS.poll = setTimeout(aiPoll, 1500);
}
function openModal(m) { AIS.modal = m; aiRedraw(); requestAnimationFrame(() => { const el = document.getElementById('aiModal'); if (el) { el.classList.add('in'); const g = document.getElementById('aiMGo'); if (g) g.focus({ preventScroll: true }); } }); }
function closeModal() { const el = document.getElementById('aiModal'); if (!el) { AIS.modal = null; return; } el.classList.remove('in'); el.classList.add('out'); setTimeout(() => { AIS.modal = null; el.remove(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220); }
async function doApply(ack) {
  const body = {}; for (const s of ['chat', 'vision']) if (AIS.pick[s] && !sameM(AIS.pick[s], AIS.v.current[s])) body[s] = AIS.pick[s];
  try { AIS.v = await api('/admin/v1/ai/apply', { method: 'POST', json: { ...body, ack } }); AIS.pick = { chat: null, vision: null }; AIS.modal = null; toast('적용했어요 · 다음 질문부터 바뀌어요'); aiRedraw(); }
  catch (e) {
    if (e.status === 409 && e.body && e.body.warnings) return openModal({ title: '이대로 적용할까요?', items: e.body.warnings, note: '막지는 않아요. 적용하면 다음 질문부터 바로 이 모델로 답해요. 문제가 생기면 «바꾼 기록»에서 바로 되돌릴 수 있어요.', go: '그래도 적용', act: 'apply', danger: e.body.warnings.some(w => w.kind === 'over') });
    toast(e.message === 'no_key' ? '키가 없는 회사는 고를 수 없어요' : '적용하지 못했어요');
  }
}
function aiClick(a, b) {
  if (!a.startsWith('ai')) return false;
  const v = b.dataset.v, V = AIS.v;
  if (a === 'aiSlot') { AIS.slot = v; aiRedraw(); }
  else if (a === 'aiVendor') { AIS.vendor = v; aiRedraw(); }
  else if (a === 'aiPick') { const prev = AIS.pick[AIS.slot], slot = AIS.slot, m = { vendor: AIS.vendor, model: v }, c = V.vendors.find(x => x.id === AIS.vendor).models.find(x => x.id === v), cost = AIS.slot === 'chat' ? c.chatCost : c.visionCost;
    AIS.pick[AIS.slot] = sameM(m, V.current[AIS.slot]) ? null : m; aiRedraw();
    if (AIS.pick[AIS.slot] && AIS.slot === 'chat' && cost && cost.over) openModal({ title: '프로 요금보다 비싼 모델이에요', items: [{ kind: 'over', text: `${v}: 최대 사용자 1명 한 달 약 ${won(cost.month)}원 — ${V.basis.topName} 요금 ${won(V.basis.topPrice)}원의 ${cost.pct}%` }], note: '고르는 것은 막지 않아요. 적용 전에 시험을 돌려 보길 권해요.', go: '알겠어요, 고르기', act: 'close', undo: () => { AIS.pick[slot] = prev; } }); }
  else if (a === 'aiReset') { AIS.pick = { chat: null, vision: null }; aiRedraw(); }
  else if (a === 'aiRefresh') { AIS.busy = 'refresh'; aiRedraw(); api('/admin/v1/ai/refresh', { method: 'POST', json: { vendor: 'all' } }).then(j => { AIS.v = j; AIS.busy = ''; const f = j.vendors.filter(x => x.list.err && x.list.errAt && Date.now() - Date.parse(x.list.errAt) < 60e3); const got = j.vendors.filter(x => x.key !== 'missing'); toast(!got.length ? '키가 있는 회사가 없어 받을 목록이 없어요' : f.length ? `${f.map(x => VL[x.id]).join('·')} 목록 갱신 실패 — 마지막 목록을 보여 줘요` : `${got.map(x => VL[x.id]).join('·')} 모델 목록을 새로 받았어요`); aiRedraw(); }, e => { AIS.busy = ''; toast(e.message === 'refresh_limit' ? '오늘 새로고침 횟수를 다 썼어요' : '목록을 받지 못했어요'); aiRedraw(); }); }
  else if (a === 'aiTest') { const body = {}; for (const s of ['chat', 'vision']) if (AIS.pick[s]) body[s] = AIS.pick[s];
    api('/admin/v1/ai/test', { method: 'POST', json: body }).then(j => { AIS.job = { id: j.id, status: 'running' }; aiRedraw(); AIS.poll = setTimeout(aiPoll, 1200); }, e => toast(e.message === 'test_limit' ? '오늘 시험 횟수를 다 썼어요' : e.message === 'test_running' ? '다른 시험이 도는 중이에요' : '시험을 시작하지 못했어요')); }
  else if (a === 'aiApply') doApply(false);
  else if (a === 'aiMGo') { const M = AIS.modal; closeModal(); if (M && M.act === 'apply') setTimeout(() => doApply(true), 230); if (M && M.act === 'revert') setTimeout(() => api('/admin/v1/ai/revert', { method: 'POST', json: { id: M.id } }).then(j => { AIS.v = j; toast('이전 설정으로 되돌렸어요'); aiRedraw(); }, () => toast('되돌리지 못했어요')), 230); }
  else if (a === 'aiMClose') { const M = AIS.modal; closeModal(); if (M && M.undo) setTimeout(() => { M.undo(); aiRedraw(); }, 230); }
  else if (a === 'aiRevert') { const h = V.history.find(x => x.id === v); openModal({ title: '이 변경 전으로 되돌릴까요?', items: ['chat', 'vision'].filter(s => !sameM(h.to[s], h.from[s])).map(s => ({ kind: 'info', text: `${SLOT[s]} ${h.to[s].model} → ${h.from[s].model}` })), note: '되돌린 것도 바꾼 기록에 남아요.', go: '되돌리기', act: 'revert', id: v }); }
  else if (a === 'aiStep') { const k = b.dataset.k; AIS.basis[k] = Math.max(k === 'topDay' ? 1 : 0, Math.min(1000, (AIS.basis[k] || 0) + +v)); aiRedraw(); }
  else if (a === 'aiTopPlan') { AIS.basis.topDay = v === 'plan' ? null : V.basis.planDay; aiRedraw(); }
  else if (a === 'aiBasisSave') api('/admin/v1/ai/basis', { method: 'POST', json: AIS.basis }).then(j => { AIS.v = j; AIS.basis = null; toast('기준을 바꿨어요 · 월 비용을 다시 계산했어요'); aiRedraw(); }, () => toast('저장하지 못했어요'));
  else if (a === 'aiPVendor') { const r = AIS.prices.rows[+b.dataset.i], o = ['anthropic', 'openai', 'gemini']; r.vendor = o[(o.indexOf(r.vendor) + 1) % 3]; aiRedraw(); }
  else if (a === 'aiPDel') { AIS.prices.rows.splice(+b.dataset.i, 1); aiRedraw(); }
  else if (a === 'aiPAdd') { const t = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); AIS.prices.rows.push({ vendor: 'anthropic', model: '', input: '', cacheRead: '', cacheWrite: '', output: '', from: t, checkedAt: t, source: '' }); aiRedraw(); }
  else if (a === 'aiPSave') api('/admin/v1/ai/prices', { method: 'POST', json: AIS.prices }).then(j => { AIS.v = j; AIS.prices = null; toast('가격표를 저장했어요'); aiRedraw(); }, e => toast(e.message === 'row' || e.message === 'source' ? '숫자·날짜(YYYY-MM-DD)를 확인해 주세요' : e.message === 'fx' ? '환율을 확인해 주세요' : '저장하지 못했어요'));
  return true;
}
function aiInput(e) {
  const t = e.target;
  if (t.dataset && t.dataset.pi != null && AIS.prices) { AIS.prices.rows[+t.dataset.pi][t.dataset.pk] = t.value; return true; }
  if (t.id === 'aiFx' && AIS.prices) { AIS.prices.fx = t.value; return true; }
  return false;
}
document.addEventListener('toggle', e => { const d = e.target; if (d.classList && d.classList.contains('ai-det')) AIS.open[d.dataset.k] = d.open; }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && AIS.modal) closeModal(); });

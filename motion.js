/* v2.48 움직임 시범 3곳(형 12-21 «A ㄱ») — 이 3곳 말고는 움직임을 더하지 않는다(효과 절제).
   ① 운동 끝 «끝내고 저장» = Morph  ② 세트 화면 «들어 올린 무게 합계» = Rolling numbers  ③ 운동 추가 목록 = Staggering
   모두 transform·opacity만 쓴다(배치 다시 계산 없음). 동작 줄이기를 켜면 움직임 없이 바로 바뀐다. */
const mReduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ① Morph — 버튼 상자 크기는 그대로 두고 안쪽 그림만 바뀐다(옆 버튼·시트가 밀리지 않음).
   둥근 사각형(.mph-a) → 알약 3조각(양끝 원 + 가운데 막대)이 transform 으로 모여 원 → 원 안 빙글 → 체크 → 다시 펼쳐짐 */
const mphHTML = label => `<span class="mph-bg" aria-hidden="true"><i class="mph-a"></i><i class="mph-l"></i><i class="mph-m"></i><i class="mph-r"></i></span><span class="mph-t">${label}</span><span class="mph-spin" aria-hidden="true"></span><svg class="mph-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 7.8"/></svg>`;
const mphBusy = () => !!document.querySelector('.btn.mph.busy');
function morphSave(btn, run) {
  if (!btn || btn.classList.contains('busy')) return;
  const r = btn.getBoundingClientRect(), red = mReduce();
  btn.style.setProperty('--mw', r.width + 'px'); btn.style.setProperty('--mh', r.height + 'px');
  btn.style.setProperty('--mx', (r.width - r.height) / 2 + 'px');
  btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true'); btn.setAttribute('aria-label', '저장하는 중');
  const sh = btn.closest('.sh'); if (sh) sh.classList.add('mphlock');
  const T = red ? { save: 0, ok: 300, back: 700, end: 760 } : { save: 380, ok: 760, back: 1180, end: 1640 };
  if (red) btn.classList.add('mrd');
  btn.classList.add('m1');
  const live = () => document.body.contains(btn);
  setTimeout(() => {
    if (!live()) return;
    run(fin => {   // 저장이 실제로 끝났을 때만 fin 이 불린다(실패하면 저장 실패 창이 이 버튼을 갈아치움)
      const left = Math.max(0, T.ok - T.save);
      setTimeout(() => { if (!live()) return fin(); btn.classList.add('m2'); btn.setAttribute('aria-label', '저장했어요'); }, left);
      setTimeout(() => { if (live()) btn.classList.add('m3'); }, T.back - T.save);
      setTimeout(() => { if (live()) btn.classList.remove('busy'); fin(); }, T.end - T.save);
    });
  }, T.save);
}

/* ② Rolling numbers — data-roll="키" data-v="값". 같은 키로 전에 보여 준 값이 있으면 자리마다 위(늘 때)·아래(줄 때)로 굴러 바뀐다.
   글자는 고정폭 숫자(tabular-nums), 숫자 칸은 오른쪽 끝에 붙어 늘어나도 옆 글자를 밀지 않는다 */
const ROLL_PREV = {};
const rollFmt = v => (+v).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
function rollHTML(str, from) {   // from: 자리별 시작 숫자(없으면 굴리지 않음)
  let di = 0;
  return [...str].map(ch => {
    if (!/\d/.test(ch)) return `<span class="rsep">${ch}</span>`;
    const d = +ch, f = from ? from[di] : null; di++;
    const strip = `<span class="rstrip">${'01234567890123456789'.split('').map(x => `<span>${x}</span>`).join('')}</span>`;
    return `<span class="rd" data-d="${d}" data-f="${f == null ? '' : f}">${strip}</span>`;
  }).join('');
}
function rollMount() {
  document.querySelectorAll('[data-roll]').forEach(el => {
    if (el.dataset.rolled) return; el.dataset.rolled = '1';
    const key = el.dataset.roll, v = +el.dataset.v, prev = ROLL_PREV[key]; ROLL_PREV[key] = v;
    const str = rollFmt(v), anim = prev != null && prev !== v && !mReduce();
    let from = null;
    if (anim) {   // 정수 자리는 오른쪽 끝 기준, 소수 자리는 왼쪽 기준으로 맞춘다. 새로 생긴 앞자리는 0에서 시작(흐려졌다 나타남)
      const [ni, nf = ''] = str.replace(/,/g, '').split('.'), [pi, pf = ''] = rollFmt(prev).replace(/,/g, '').split('.');
      from = [...[...ni].map((_, i) => { const j = pi.length - (ni.length - i); return j >= 0 ? +pi[j] : 'n'; }), ...[...nf].map((_, i) => +(pf[i] || 0))];
    }
    el.innerHTML = rollHTML(str, from); el.setAttribute('aria-label', str);
    const up = anim && v > prev;
    el.querySelectorAll('.rd').forEach(rd => {
      const d = +rd.dataset.d, f = rd.dataset.f, s = rd.firstChild;
      const pos = i => { s.style.transform = `translateY(${-i * 5}%)`; };
      if (!anim || f === '') { pos(d); return; }
      const fresh = f === 'n', fd = fresh ? 0 : +f;
      const a = up ? fd : fd + 10, b = up ? (d >= fd ? d : d + 10) : (d <= fd ? d + 10 : d);
      if (fresh) rd.classList.add('rnew');
      pos(a); s.getBoundingClientRect();   // 시작 위치를 한 번 그린 뒤 목표로(한 번만 읽음)
      requestAnimationFrame(() => { rd.classList.add('go'); pos(b); });
    });
  });
}

/* ③ Staggering — 운동 추가 목록에 들어오거나(탭·부위·장소를 바꿔) 목록을 새로 불러올 때만 한 줄씩. 같은 목록을 다시 그릴 땐 안 함(스크롤·다른 버튼으로 다시 안 나타남).
   검색어를 칠 때마다 바뀌는 목록은 깜빡임이 돼서 넣지 않는다. 줄 간격 35ms, 9줄째부터 같이 → 마지막 줄 8×35ms 뒤 시작 + 0.2초 = 0.48초에 끝(0.5초 안) */
let STAG_KEY = null;
function stagMount() {
  const el = S.tab === 'workout' && S.sub === 'pick' ? document.getElementById('exList') : null;
  if (!el) { STAG_KEY = null; return; }
  const key = [S.gear, S.part, S.q, S.session ? S.session.place.name : ''].join('|');
  if (key === STAG_KEY) return; STAG_KEY = key;
  if (mReduce()) return;
  [...el.children].forEach((c, i) => c.style.setProperty('--si', Math.min(i, 8)));
  el.classList.add('stag');
  setTimeout(() => { if (el.isConnected) el.classList.add('stagdone'); }, 560);
}
function motionAfterRender() { rollMount(); stagMount(); }

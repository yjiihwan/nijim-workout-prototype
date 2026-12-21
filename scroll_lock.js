'use strict';
/* v2.55 창이 떠 있는 동안 뒤 화면 고정(형 12-21 «팝업이 올라와있는 상태서 스크롤이 된다»).
   body 를 position:fixed 로 옮기지 않는 이유: 뒤 화면의 sticky 줄(저장 바·순위 내 줄)이 제자리를 잃고, scrollY 를 읽는 코드가 0 을 받는다.
   대신 ① 문서는 overflow:hidden(스크롤 위치는 그대로 남아 닫아도 안 튐) ② iOS 사파리 끌기는 touchmove 를 막아 문서·주소창이 안 움직이게
   ③ 창 안에 실제로 스크롤할 내용이 있는 칸만 끌기 허용(끝에 닿으면 그 방향만 막음). 어떤 창이 열렸는지는 DOM 으로 보므로 새 창도 목록에 한 줄이면 됨. */
const SL_OPEN = ['#sheet.on', '.shr.on', '.pl-root', '.eatov', '.hs', '#hcMenuBg', '.evo.on'];
const SL = { on: false, y0: 0, x0: 0, sc: [] };
function slOpen() { return SL_OPEN.some(s => document.querySelector(s)); }
function slSync() {
  const on = slOpen(); if (on === SL.on) return;
  const h = document.documentElement;
  if (on) h.classList.toggle('sl-gut', innerWidth - h.clientWidth > 0);   // PC 막대 스크롤바가 있던 화면만 자리 유지(없어지며 화면이 옆으로 밀리지 않게)
  SL.on = on; h.classList.toggle('sl-lock', on); if (!on) h.classList.remove('sl-gut');
}
/* 손가락 아래 스크롤 칸 목록(창 안 긴 내용·가로 칩 줄). 끌기 시작 때 한 번 모음 — 창이 떠 있으면 뒤 화면은 덮개에 가려 여기 안 잡힘 */
function slScrollers(t) {
  const out = [];
  for (let el = t instanceof Element ? t : t && t.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const cs = getComputedStyle(el);
    const v = /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1, x = /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1;
    if (v || x) out.push({ el, v, x });
  }
  return out;
}
document.addEventListener('touchstart', e => { if (!SL.on || e.touches.length !== 1) return; SL.x0 = e.touches[0].clientX; SL.y0 = e.touches[0].clientY; SL.sc = slScrollers(e.target); }, { passive: true });
/* 첫 touchmove 부터 판단 — iOS 는 첫 움직임을 안 막으면 스크롤이 시작되고 그 뒤 움직임은 못 막는다 */
document.addEventListener('touchmove', e => {
  if (!SL.on) return;
  const no = () => { if (e.cancelable) e.preventDefault(); };
  if (e.touches.length !== 1) return no();   // 두 손가락 확대로 뒤 화면이 밀리지 않게
  const t = e.touches[0], dx = t.clientX - SL.x0, dy = t.clientY - SL.y0;
  if (!SL.sc.length) return no();
  if (Math.abs(dx) > Math.abs(dy)) return SL.sc.some(s => s.x) ? undefined : no();
  const s = SL.sc.find(s => s.v); if (!s) return no();
  const el = s.el;
  if (dy > 0 && el.scrollTop <= 0) return no();                                         // 맨 위에서 더 아래로 끎 — 바깥으로 안 넘김
  if (dy < 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1) return no();     // 맨 아래에서 더 위로 끎
}, { passive: false });
new MutationObserver(slSync).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

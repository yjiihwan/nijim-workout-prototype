# 움직임 시범 3곳 (v2.48, 2026-12-21) — 외부 개발자 전달용

형 결정: 화면 움직임은 모든 화면에 기본으로 넣지 않고, 이름을 정한 자리에만 넣는다(효과 절제). 이번 판에 넣은 곳은 아래 3곳뿐이다.

| 이름 | 자리 | 동작 | 코드 |
|---|---|---|---|
| Morph | 운동 끝 확인 창의 «끝내고 저장»(`#endOk`) | 누르면 버튼 상자 크기는 그대로, 안쪽 모양만 원으로 줄어 로딩(빙글) → 저장 완료 시 체크 → 원래 버튼으로 펼쳐진 뒤 결과 화면 | `motion.js morphSave`, `app.js` endOk 처리·`endSession(auto, defer)` |
| Rolling numbers | 세트 기록 화면 «오늘 한 세트» 카드의 «들어 올린 무게 합계»(무게×횟수 운동만) | 값이 바뀌면 자리마다 늘 땐 위로·줄 땐 아래로 굴러 바뀜. 고정폭 숫자, 숫자는 오른쪽 끝에 붙어 옆 글자를 밀지 않음 | `motion.js rollMount`, `app.js volRowHTML/volSum` |
| Staggering | 운동 추가 목록(`#exList`) | 목록에 들어올 때·탭/부위를 바꿔 새로 불러올 때만 한 줄씩(35ms 간격, 9줄째부터 같이, 마지막 줄 0.48초에 끝 — v2.50). 같은 목록을 다시 그릴 때·스크롤할 때는 안 함. 검색어 칠 때도 안 함(깜빡임 방지) | `motion.js stagMount` |

규칙
- transform·opacity만 움직인다(배치 다시 계산 없음). 곡선은 임계 감쇠 스프링(`--spr`, style.css).
- 동작 줄이기(prefers-reduced-motion)를 켜면 세 곳 모두 움직임 없이 바로 바뀐다.
- 저장 버튼은 누른 순간부터 끝날 때까지 다시 눌러도 무시(JS 막음 + pointer-events), 창 바깥 누름으로도 안 닫힌다 → 두 번 눌러도 기록 1건.
- 앱 화면으로 옮길 때: iOS는 SwiftUI `.spring(response:0.4,dampingFraction:1)`, Android는 Compose `spring(dampingRatio=1f)` 정도가 같은 느낌.

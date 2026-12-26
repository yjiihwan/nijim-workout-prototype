'use strict';
/* 사용량 % 계산: 손님 화면(coach_core.js)과 코치 관리 «사용량 계산»(coach_admin_usage.js)이 같이 쓰는 파일 하나. 서버 lib/usage.js 와 같은 식(test/usage.test.mjs·usage_admin.test.mjs 가 대조)
   쓴 양 ÷ 그 사람의 오늘 한도. 소수 버림 · 조금이라도 썼으면 최소 1 · 다 쓰기 전엔 최대 99 · 다 쓰거나 넘으면 100 */
const USE_PCT = { full: 100, max: 99, min: 1 };
function usePct(used, max) { return used >= max ? USE_PCT.full : used > 0 ? Math.min(USE_PCT.max, Math.max(USE_PCT.min, Math.floor(used * USE_PCT.full / max))) : 0; }
/* 쓴 양 = 글 질문 수 + 사진 수 × 사진 1장 몫(서버 값) */
function useSum(texts, photos, photoCost) { return texts + photos * photoCost; }
/* 오늘 한도: 따로 준 한도가 있으면 무료는 그 값, 유료는 요금제 값과 비교해 큰 쪽 */
function useMax(day, free, custom) { return Number.isInteger(custom) && custom >= 0 ? (free ? custom : Math.max(day, custom)) : day; }

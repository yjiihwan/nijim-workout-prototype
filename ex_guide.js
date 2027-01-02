'use strict';
/* 운동 예시 그림(v2.85 마네킹 89종 + 옛 그림 2종, 모두 앱 목록 91종, 자체 제작이라 출처 표기 불필요) + 요령 한 줄. 그림은 assets/ex/t(목록 126px, 그림 252px — v2.51)·z(확대, 시작 _a·끝 _b 두 장).
   그림 없음(회색 아이콘)은 직접 추가한 운동만. 요령은 «어디 운동 + 몸 쓰는 느낌» 한 줄, 쉬운 말만. */
const EX_TIP = {
  treadmill: '걷거나 뛰는 기계, 손잡이에 기대지 말고 팔을 자연스럽게 흔들어요',
  bike_up: '세워 앉아 타는 실내 자전거, 무릎이 다 펴지기 직전 높이로 안장을 맞춰요',
  bike_rec: '등받이에 기대 타는 자전거, 허리가 편해서 처음 하기 좋아요',
  spin: '서서도 탈 수 있는 자전거, 바퀴 무게를 조금 걸고 일정하게 밟아요',
  elliptical: '발판을 타원으로 밟는 기계, 무릎 부담이 적고 손잡이도 같이 밀고 당겨요',
  rower: '앉아서 배 젓듯 당기는 기계, 다리로 먼저 밀고 그다음 팔로 당겨요',
  stepmill: '계단을 계속 오르는 기계, 손잡이는 살짝만 잡고 허리를 세워요',
  assault: '팔과 다리를 같이 쓰는 바람 자전거, 짧게 세게 하고 쉬기를 반복해요',
  skierg: '서서 줄을 위에서 아래로 당기는 기계, 스키 타듯 무릎을 살짝 굽히며 내려요',
  chest_press: '앉아서 손잡이를 앞으로 미는 가슴 운동, 손잡이가 가슴 높이에 오게 의자를 맞춰요',
  pec_deck: '가슴 운동, 팔을 둥글게 감싸며 가슴 앞에서 꼭 짜듯이 모아요',
  m_shoulder: '앉아서 머리 위로 미는 어깨 운동, 허리를 등받이에 붙이고 밀어요',
  lat_pulldown: '등으로 당기는 운동, 팔꿈치를 옆구리로 내리듯이 당겨요',
  seated_row: '앉아서 몸쪽으로 당기는 등 운동, 가슴을 펴고 손잡이를 배꼽 쪽으로 당겨요',
  leg_press: '누워서 발판을 미는 하체 운동, 무릎을 끝까지 펴서 잠그지 말아요',
  leg_ext: '앉아서 무릎을 펴는 허벅지 앞쪽 운동, 위에서 1초 멈췄다 천천히 내려요',
  leg_curl: '무릎을 굽혀 뒤꿈치를 엉덩이 쪽으로 당기는 허벅지 뒤쪽 운동이에요',
  hip_abd: '앉아서 무릎을 바깥으로 벌리는 엉덩이 옆쪽 운동, 천천히 벌렸다 모아요',
  hip_add: '앉아서 벌린 다리를 안쪽으로 모으는 허벅지 안쪽 운동이에요',
  hack_squat: '등을 기대고 앉았다 일어나는 기계, 무릎이 발끝 방향을 보게 앉아요',
  calf_raise: '발끝으로 섰다 내려오는 종아리 운동, 맨 위에서 잠깐 멈춰요',
  assist_pullup: '발판이 몸을 받쳐 주는 턱걸이·딥스, 무게가 클수록 쉬워져요',
  back_ext: '엎드려 상체를 들어 올리는 허리 운동, 몸이 일자가 될 때까지만 올려요',
  crunch_m: '앉아서 배를 말아 숙이는 복근 기계, 팔이 아니라 배 힘으로 숙여요',
  incline_cp: '비스듬히 위로 미는 가슴 운동, 윗가슴에 힘이 들어가요',
  smith_bench: '레일에 걸린 봉으로 하는 벤치프레스, 봉이 가슴 가운데로 내려오게 해요',
  rev_pec: '펙덱에 거꾸로 앉아 팔을 뒤로 벌리는 뒷어깨 운동이에요',
  lateral_m: '앉아서 팔을 옆으로 드는 어깨 운동, 어깨 높이까지만 들어요',
  cable_lateral: '줄을 잡고 한 팔씩 옆으로 드는 어깨 운동, 반동 없이 천천히 들어요',
  tbar_row: '봉 한쪽 끝을 배 쪽으로 당기는 등 운동, 허리를 펴고 숙인 채 당겨요',
  plate_row: '원판 끼우는 기계로 당기는 등 운동, 가슴을 받침에 붙이고 팔꿈치를 뒤로 보내요',
  pullover_m: '팔을 머리 위에서 아래로 크게 휘둘러 내리는 등 운동이에요',
  vsquat: '어깨에 받침을 메고 앉았다 일어나는 하체 기계, 허리가 편한 스쿼트예요',
  glute_kb: '한 다리를 뒤로 차올리는 엉덩이 운동, 허리 말고 엉덩이로 밀어요',
  seated_calf: '앉아서 무릎 위 받침을 발끝으로 밀어 올리는 종아리 운동이에요',
  bicep_m: '팔을 받침에 올리고 굽히는 팔 앞쪽 운동, 내릴 때 천천히 내려요',
  cable_curl: '줄 손잡이를 잡고 팔을 굽히는 팔 앞쪽 운동, 팔꿈치는 옆구리에 붙여요',
  tricep_m: '앉아서 손잡이를 아래로 눌러 팔을 펴는 팔 뒤쪽 운동, 어깨가 따라 올라가지 않게 해요',
  torso_rot: '앉아서 몸통을 좌우로 돌리는 옆구리 운동, 천천히 돌려요',
  bench: '누워서 봉을 가슴 위로 미는 가슴 운동, 어깨를 내리고 등을 살짝 모아요',
  squat: '봉을 어깨에 메고 앉았다 일어나는 하체 운동, 의자에 앉듯 엉덩이를 뒤로 빼요',
  deadlift: '바닥의 봉을 들고 일어서는 운동, 허리를 둥글게 말지 말고 다리로 밀어요',
  ohp: '서서 봉을 머리 위로 미는 어깨 운동, 배에 힘을 줘 허리가 휘지 않게 해요',
  barbell_row: '숙인 채 봉을 배 쪽으로 당기는 등 운동, 허리를 펴고 팔꿈치를 뒤로 보내요',
  hip_thrust: '등을 의자에 걸고 엉덩이를 밀어 올리는 운동, 위에서 엉덩이를 꽉 조여요',
  db_press: '누워서 덤벨 두 개를 위로 미는 가슴 운동, 내릴 때 가슴이 늘어나는 느낌으로요',
  incline_db: '비스듬한 의자에서 덤벨을 미는 윗가슴 운동이에요',
  db_row: '한 손·한 무릎을 의자에 대고 덤벨을 옆구리로 당기는 등 운동이에요',
  db_shoulder: '앉아서 덤벨을 머리 위로 미는 어깨 운동, 내릴 때 귀 높이까지만요',
  db_lunge: '덤벨을 들고 한 발 내딛어 앉는 하체 운동, 뒷무릎이 바닥에 닿기 직전까지요',
  db_curl: '덤벨을 들고 팔을 굽히는 팔 앞쪽 운동, 몸을 흔들지 말아요',
  lateral: '덤벨을 옆으로 드는 어깨 운동, 어깨 높이까지만 가볍게 들어요',
  kb_swing: '케틀벨을 다리 사이에서 앞으로 흔들어 올리는 운동, 팔이 아니라 엉덩이로 튕겨요',
  smith_squat: '레일에 걸린 봉으로 하는 스쿼트, 발을 조금 앞에 두면 편해요',
  cable_cross: '양쪽 줄을 가슴 앞으로 모으는 가슴 운동, 껴안듯이 모아요',
  tricep_pd: '위에 달린 줄을 아래로 미는 팔 뒤쪽 운동, 팔꿈치는 옆구리에 붙여요',
  face_pull: '줄을 얼굴 쪽으로 당기는 뒷어깨 운동, 팔꿈치를 높게 벌려 당겨요',
  rdl: '무릎을 살짝만 굽히고 엉덩이를 뒤로 빼며 숙이는 허벅지 뒤쪽 운동이에요',
  incline_bench: '비스듬한 의자에 누워 봉을 미는 윗가슴 운동이에요',
  db_fly: '누워서 덤벨을 양옆으로 벌렸다 모으는 가슴 운동, 팔은 살짝 굽힌 채로요',
  barbell_curl: '봉을 들고 팔을 굽히는 팔 앞쪽 운동, 팔꿈치를 옆구리에 고정해요',
  hammer_curl: '덤벨을 세워 잡고 굽히는 팔 운동, 망치 들듯이 들어요',
  skull: '누워서 봉을 이마 쪽으로 내렸다 펴는 팔 뒤쪽 운동이에요',
  oh_ext: '덤벨을 머리 뒤로 내렸다 위로 펴는 팔 뒤쪽 운동, 팔꿈치는 앞을 보게 해요',
  db_kickback: '벤치에 한 손과 한 무릎을 대고 덤벨을 뒤로 펴는 팔 뒤쪽 운동, 팔꿈치는 옆구리에 붙여요',
  front_raise: '덤벨을 앞으로 드는 어깨 앞쪽 운동, 어깨 높이까지만 들어요',
  rear_raise: '상체를 숙이고 덤벨을 옆으로 드는 뒷어깨 운동, 가볍게 들어요',
  shrug: '무게를 들고 어깨를 귀 쪽으로 으쓱 올리는 운동이에요',
  goblet: '덤벨 하나를 가슴 앞에 안고 앉았다 일어나는 운동, 처음 스쿼트에 좋아요',
  bulgarian: '뒷발을 의자에 올리고 앞다리로 앉는 하체 운동, 앞발을 넉넉히 떼요',
  pushup: '팔굽혀펴기, 머리부터 발끝까지 일자로 유지해요',
  pullup: '턱걸이, 매달려서 턱이 봉 위로 오게 당겨 올려요',
  dips: '두 봉을 짚고 몸을 내렸다 미는 운동, 어깨가 아프면 얕게 내려요',
  plank: '팔꿈치와 발끝으로 버티는 복근 운동, 엉덩이가 처지지 않게 해요',
  air_squat: '맨몸으로 앉았다 일어나기, 무릎이 발끝 방향을 보게 해요',
  lunge: '한 발 내딛어 앉았다 일어나는 하체 운동, 상체는 곧게 세워요',
  burpee: '엎드렸다 일어나 뛰기를 반복하는 전신 운동, 숨이 차면 천천히 해도 돼요',
  crunch: '누워서 등 윗부분만 말아 올리는 복근 운동, 목은 당기지 말아요',
  leg_raise: '누워서 다리를 들어 올리는 아랫배 운동, 허리가 뜨지 않게 해요',
  jump_rope: '줄넘기, 발목으로 가볍게 뛰어요',
  band: '고무줄 밴드를 당기거나 버티는 운동, 어디서나 할 수 있어요',
  stretch: '폼롤러로 문지르거나 몸을 늘리는 정리 운동이에요',
  glute_bridge: '누워서 엉덩이를 들어 올리는 운동, 위에서 엉덩이를 꽉 조여요',
  russian_twist: '앉아서 상체를 좌우로 비트는 옆구리 운동이에요',
  mountain: '엎드린 자세로 무릎을 번갈아 가슴 쪽으로 당기는 운동이에요',
  side_plank: '옆으로 누워 팔꿈치와 발로 버티는 옆구리 운동, 엉덩이가 처지지 않게 해요',
  bird_dog: '네발로 엎드려 반대쪽 팔과 다리를 함께 뻗는 운동, 허리가 꺾이지 않게 천천히 해요',
  dead_bug: '누워서 반대쪽 팔과 다리를 함께 내리는 배 운동, 허리가 바닥에서 뜨지 않게 해요',
  walk: '빠르게 걷기, 보폭을 조금 넓히고 팔을 흔들어요',
  run: '달리기, 옆 사람과 말할 수 있는 속도부터 시작해요',
  cycle: '밖에서 자전거 타기, 안전모를 꼭 써요',
};
const EX_IMG = new Set(Object.keys(EX_TIP));
/* 목록 썸네일: 그림 있으면 그림, 없으면(직접 추가) 회색 기본 아이콘. 누르면 확대(data-act=exImg) — 행 전체 누르기(추가)와 분리 */
const EX_ICON = '<svg viewBox="0 0 24 24"><path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/></svg>';
/* 영상 있는 운동의 첫 장면 그림은 «화면에 실제로 보이는 줄»만 미리 받아 둔다(설명 화면 열 때 바로 보이게).
   목록을 열 때 한꺼번에 받지 않도록 보이는지 지켜보고, 빠르게 넘기는 중인 줄은 건너뜀. 영상 파일은 누를 때만 받음. */
const exPre = new Set(), exPoster = id => `assets/ex/v/${id}_poster.jpg?v=${VER}`;
let exIO = null, exWatchSoon = false;
function exWatch() {
  exWatchSoon = false;
  if (typeof IntersectionObserver !== 'function') return;
  exIO = exIO || new IntersectionObserver(list => list.forEach(({ target: el, isIntersecting: on }) => {
    clearTimeout(el._exT); if (!on) return;
    el._exT = setTimeout(() => { exIO.unobserve(el); const id = el.dataset.v; if (!el.isConnected || exPre.has(id)) return; exPre.add(id); new Image().src = exPoster(id); }, 150);
  }));
  document.querySelectorAll('.exth[data-vid]').forEach(el => { if (!exPre.has(el.dataset.v) && !el._exOn) { el._exOn = 1; exIO.observe(el); } });
}
function exThumb(e) {
  const vid = !e.custom && EX_VID.has(e.id);
  if (vid && !exWatchSoon) { exWatchSoon = true; requestAnimationFrame(exWatch); }
  const img = !e.custom && EX_IMG.has(e.id);
  return `<span class="exth${img ? '' : ' none'}" role="button" aria-label="${esc(e.name)} 그림 크게 보기" data-act="exImg" data-v="${e.id}"${vid ? ' data-vid' : ''}>${img ? `<img src="assets/ex/t/${e.id}.png?v=${VER}" alt="" loading="lazy" width="126" height="126">` : EX_ICON}</span>`;
}
/* v2.45 움직이는 마네킹 반복 영상(디자인봇, 720px·소리 없음, v2.85부터 레터럴 레이즈 머신·플레이트 로우를 뺀 목록 89개). 있는 운동만 «시작 → 끝» 두 장 대신 영상 한 칸, 나머지는 그림 그대로.
   mp4(H.264, 기기 하드웨어로 풀어 처음 열 때 안 멈춤 — webm(VP9)은 첫 재생에 0.08~0.15초 멈춤 있어 예비로만) · 첫 프레임 그림(poster)을 먼저 깔아 로딩 중 빈칸 없음 · 칸 크기는 미리 1:1로 잡아 영상이 들어와도 안 밀림 · 동작 줄이기면 영상 없이 첫 프레임 그림만. */
const EX_VID = new Set(Object.keys(EX_TIP).filter(id => !['lateral_m', 'plate_row'].includes(id)));   /* 뺀 둘은 마네킹 그림·영상이 아직 합격 전이라 옛 그림 그대로 */
const exRM = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function exVidHTML(id, e) {
  const p = `assets/ex/v/${id}`, poster = exPoster(id);
  if (exRM()) return `<figure class="exvid"><img src="${poster}" alt="${esc(e.name)} 자세" width="720" height="720"><figcaption>시작 자세</figcaption></figure>`;
  return `<figure class="exvid"><video autoplay muted loop playsinline disablepictureinpicture disableremoteplayback preload="auto" poster="${poster}" width="720" height="720" aria-label="${esc(e.name)} 동작 반복 영상" style="background-image:url('${poster}')"><source src="${p}.mp4?v=${VER}" type="video/mp4"><source src="${p}.webm?v=${VER}" type="video/webm"></video><figcaption>동작 반복</figcaption></figure>`;
}
function exImgSheet(id) {
  const e = EX[id]; if (!e) return;
  const img = !e.custom && EX_IMG.has(id), tip = !e.custom && EX_TIP[id], vid = !e.custom && EX_VID.has(id);
  sheet(`<div class="exzoom${img || vid ? '' : ' empty'}">${vid ? exVidHTML(id, e) : img ? `<figure><img src="assets/ex/z/${id}_a.png?v=${VER}" alt="${esc(e.name)} 시작 자세"><figcaption>시작</figcaption></figure><span class="exarrow" aria-hidden="true">→</span><figure><img src="assets/ex/z/${id}_b.png?v=${VER}" alt="${esc(e.name)} 끝 자세"><figcaption>끝</figcaption></figure>` : `<div class="exnone">${EX_ICON}<span>${e.custom ? '직접 추가한 운동은 그림이 없어요' : '그림 준비 중이에요'}</span></div>`}</div>
  <div class="extip"><b>${esc(e.name)}</b>${tip ? `<br>${esc(tip)}` : ''}</div>
  <div class="grid2" style="margin-top:14px"><button class="btn ghost" data-act="shClose" style="margin-top:0">닫기</button><button class="btn" data-act="exImgAdd" data-v="${id}" style="margin-top:0">이 운동 기록하기</button></div>`);
  /* innerHTML로 넣은 영상은 muted 속성만으로 자동재생이 막히는 브라우저가 있어 속성값도 한 번 더 켬 */
  const v = vid && document.querySelector('#sheet .exvid video');
  if (v) { v.muted = true; v.defaultMuted = true; const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); }
}

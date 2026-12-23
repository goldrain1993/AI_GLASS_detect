/* =========================================================================
 * AI안경 탐지 연구소 × EntryJS — 엔트리 개발자 모드 v1.0
 *  - 네팔 홍수 연구소의 엔트리 개발자 모드와 같은 방식: 실제 EntryJS 편집기(aiglass_entry_editor.html)를
 *    같은 출처 iframe으로 띄우고, 7단계 미션으로 'AI CCTV 판단 프로그램'을 학생이 직접 코딩해 복구
 *  - ① 반사광값 저장 ② 반복 ③ 반사광 의심 판단 ④ 온도·터치·시선 확장 ⑤ SEMI FINAL ⑥ 리스트 ⑦ FINAL
 *  - SEMI FINAL·FINAL: 학생 코드를 실제로 실행해 찾은 기준·N으로 시험실 100개(형성평가와 다른 시험실) 평가
 *  - 조 로그인: 코드는 비공개 경로, 미션 진행·SEMI/FINAL 최고 점수는 현황판 경로에 저장(aiglass_classroom.js)
 *  - 형성평가(10회·3분 대기)와는 별도 기록
 * ========================================================================= */
(function(){
'use strict';
if(document.getElementById('aig-dev'))return;
const D=window.AIG_DATA, CLS=window.AIG_CLASS, $=id=>document.getElementById(id);
if(!D){console.warn('[AIG DEV] AIG_DATA가 없습니다.');return;}
const KEYS=['reflect','temp','touch','gaze'];
const SN={reflect:{label:'반사광',icon:'✨',unit:'',d:0},temp:{label:'온도',icon:'♨',unit:'°C',d:1},touch:{label:'터치',icon:'✋',unit:'회/분',d:1},gaze:{label:'시선',icon:'👀',unit:'초',d:1}};
const DEV_SEEDS=Array.from({length:100},(_,i)=>2001+i);   // 형성평가(1001~1100)와 다른 시험실 100개
const REAL_SEEDS=Array.from({length:100},(_,i)=>3001+i);  // REAL FINAL: 2세대 AI안경이 섞인 시험실 100개
const EDITOR_URL='./aiglass_entry_editor.html?v=6';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- 스타일 ---------- */
const css=document.createElement('style');
css.textContent=`
#aigDevBtn{border-color:#3d7f5a;background:#12301f;color:#c8ffd9;font-weight:800}
#aigDevBtn[hidden]{display:none}
#aigTitleDevBtn{margin-left:8px;font-size:16px;padding:12px 22px;border:1px solid #3d7f5a;border-radius:10px;background:#12301f;color:#c8ffd9;font-weight:900;cursor:pointer}
#aigTitleDevBtn:hover{background:#1a4430}
#aigDevBtn:disabled{opacity:.45;cursor:not-allowed}
body.aig-dev-open .app{display:none!important}
#aig-dev{position:fixed;inset:0;z-index:150;background:#071019;color:#dbe7f3;display:none;flex-direction:column;font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif}
#aig-dev.open{display:flex}
#aig-dev *{box-sizing:border-box}
.ad-head{display:flex;align-items:center;gap:12px;padding:9px 16px;background:#0d1620;border-bottom:1px solid #24364a}
.ad-head strong{font-size:17px;font-weight:900;color:#7ee2b8;letter-spacing:.02em}
.ad-head small{display:block;font-size:11px;color:#8aa0b6;font-weight:700}
.ad-head .sp{flex:1}
.ad-chip{font-family:var(--mono);font-size:11.5px;padding:5px 10px;border:1px solid #24364a;border-radius:999px;background:#111b26;color:#a9bdd0;max-width:46vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ad-chip.err{border-color:#a0523a;background:#2a1712;color:#ffd0b8}
.ad-head button,.ad-side button{font:inherit;cursor:pointer}
.ad-btn{border:1px solid #3b5a74;border-radius:9px;padding:7px 12px;background:#132233;color:#e6f1fb;font-weight:800}
#aig-dev .ad-main{flex:1;min-height:0;display:grid;grid-template-columns:minmax(300px,28%) minmax(0,1fr)}
#aig-dev .ad-side{display:flex!important;border-left:0;overflow:auto;padding:14px;background:#0e1822;border-right:1px solid #24364a;display:flex;flex-direction:column;gap:9px}
/* 세로로 긴 패널에서 칸이 눌려 글자가 다음 칸에 가려지지 않게 */
#aig-dev .ad-side>*{flex-shrink:0}
.ad-kicker{font-family:var(--mono);font-size:10.5px;color:#7ee2b8;font-weight:900;letter-spacing:.1em}
.ad-flow{font-size:11.5px;line-height:1.6;color:#a9bdd0;background:#0b141d;border-left:3px solid #4fd1c5;padding:7px 9px}
.ad-missions{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:5px}
.ad-missions button{grid-column:span 3;padding:9px 2px;border:1px solid #33506b;border-radius:8px;background:#132233;color:#e6f1fb;font-weight:900;font-size:12px}
.ad-missions button.semi{grid-column:span 4;background:linear-gradient(135deg,#3c4a55,#5f707c);border-color:#c4d1db}
.ad-missions button.real{grid-column:span 12;padding:11px 4px;font-size:13px;letter-spacing:.08em;background:linear-gradient(135deg,#2a0b16,#5b1230 55%,#1c0a2e);border:2px solid #ff4d7d;color:#ffd6e2;box-shadow:0 0 14px #ff4d7d55;animation:adReal 2.4s ease-in-out infinite}
.ad-missions button.real.current{background:linear-gradient(135deg,#ff4d7d,#b31d5a);color:#fff;border-color:#ffd6e2}
.ad-missions button.real.passed:not(.current){border-color:#ffd76a;color:#ffe9a8}
.ad-missions button[hidden]{display:none}
@keyframes adReal{50%{box-shadow:0 0 22px #ff4d7daa}}
.ad-real-hint{font-size:12px;line-height:1.6;background:#2a0b16;border:1px solid #ff4d7d;color:#ffd6e2;border-radius:9px;padding:8px 10px}
.ad-missions button.fin{grid-column:span 5;background:linear-gradient(135deg,#5a3a14,#87591c);border-color:#f1c678;color:#ffedbd}
.ad-missions button.passed{border-color:#6ee7a0;background:#123222;color:#c8ffd9}
.ad-missions button.current{background:#4fd1c5;color:#062420;border-color:#bff7ee}
.ad-missions button.semi.current{background:linear-gradient(135deg,#f4f8fa,#b9c9d4);color:#1e2933}
.ad-missions button.fin.current{background:linear-gradient(135deg,#ffe496,#e7b450);color:#392500}
.ad-missions button:disabled{opacity:.5;cursor:not-allowed}
.ad-missions button.locked{background:#0f1923;border-color:#283a4c;color:#5f7486}
.ad-task{background:#111d29;border:1px solid #24364a;border-radius:11px;padding:11px 12px}
.ad-fault{font-weight:900;color:#ff9aa5;font-size:14px;margin-bottom:5px}
.ad-task p{margin:5px 0;font-size:12.5px;line-height:1.65;color:#c7d5e3}
.ad-box{margin-top:7px;background:#0b141d;border:1px solid #2c4258;border-radius:9px;padding:8px 10px}
.ad-box b{font-size:12px;color:#ffd27a}
.ad-ex{margin-top:7px;font-size:12px;color:#9fe7c4;font-family:var(--mono)}
.ad-hint{font-size:12px;line-height:1.6;background:#2b2210;border:1px solid #7a5a22;color:#ffe2b0;border-radius:9px;padding:8px 10px}
.ad-hint[hidden]{display:none}
#ad-list-guide{background:#0f1f2c;border:1px solid #2d4a63;border-radius:10px;padding:8px 10px;font-size:12px;line-height:1.6}
#ad-list-guide summary{cursor:pointer;font-weight:900;color:#9ad7ff}
#ad-list-guide[hidden]{display:none}
.ad-cells{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:6px 0}
.ad-cells span{background:#0b141d;border:1px solid #2d4a63;border-radius:6px;text-align:center;padding:4px 2px}
.ad-cells small{display:block;font-size:10px;color:#8aa0b6}
.ad-monitor{background:#08121a;border:1px solid #1f4d45;border-radius:10px;padding:9px 10px;font-size:12px}
.ad-monitor .t{display:flex;justify-content:space-between;color:#7ee2b8;font-weight:900;margin-bottom:6px}
.ad-read{display:grid;grid-template-columns:repeat(2,1fr);gap:5px}
.ad-read div{background:#0c1a24;border:1px solid #1f3a4f;border-radius:7px;padding:5px 7px;font-family:var(--mono)}
.ad-read div.dim{opacity:.38}
.ad-read b{color:#4fd1c5;font-size:14px}
.ad-tally{margin-top:6px;font-size:11px;color:#8aa0b6}
.ad-request{border-radius:10px;padding:9px 11px;font-weight:900;font-size:13px;line-height:1.5;background:#3a1218;border:2px solid #ff5c6c;color:#ffe0e4;animation:adPulse .5s ease-in-out 2}
.ad-request.honest{background:#2b2210;border-color:#ffb547;color:#ffe9c4}
.ad-request[hidden]{display:none}
@keyframes adPulse{50%{transform:scale(1.02)}}
.ad-vars{font-size:12px;background:#0b141d;border:1px solid #24364a;border-radius:9px;padding:8px 10px;line-height:1.55}
.ad-vars b{font-family:var(--mono);color:#e6f1fb;font-weight:700}
.ad-check{border:0;border-radius:10px;padding:12px;background:#4fd1c5;color:#062420;font-weight:900;font-size:14px}
.ad-check:disabled{opacity:.5;cursor:not-allowed}
.ad-next{border:1px solid #6ee7a0;border-radius:10px;padding:10px;background:#123222;color:#c8ffd9;font-weight:900}
.ad-next[hidden]{display:none}
.ad-status{margin:0;white-space:pre-wrap;font:12.5px/1.6 "Pretendard","Malgun Gothic",sans-serif;background:#0b141d;border:1px solid #24364a;border-radius:9px;padding:9px 10px;min-height:44px}
.ad-report{background:#101c28;border:1px solid #4fd1c5;border-radius:12px;padding:11px 12px;font-size:12.5px;line-height:1.6}
.ad-report[hidden]{display:none}
.ad-report .g{display:flex;align-items:baseline;gap:10px}
.ad-report .g strong{font-size:30px;font-weight:900;color:#7ee2b8}
.ad-report .g strong.legend{color:#ffd76a}
.ad-report .row{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin:7px 0}
.ad-report .row div{background:#0b141d;border-radius:8px;padding:6px;text-align:center}
.ad-report .row b{display:block;font-size:17px}
.ad-types{display:grid;gap:3px;margin-top:6px}
.ad-types div{display:grid;grid-template-columns:118px 1fr 46px;gap:6px;align-items:center;font-size:11.5px}
.ad-types i{display:block;height:8px;border-radius:4px;background:#24364a;overflow:hidden}
.ad-types i u{display:block;height:100%;background:#2fb3a6}
.ad-types .ai i u{background:#ff5c6c}
.ad-best{margin-top:6px;font-size:11.5px;color:#a9bdd0}
.ad-teacher{font-size:11.5px;background:#1b2a1a;border:1px solid #3f6b3a;border-radius:8px;padding:7px 9px;color:#d2ffc0}
.ad-teacher[hidden]{display:none}
.ad-stage{position:relative;min-width:0;min-height:0;background:#fff}
#ad-frame{position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff}
.ad-loading{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#0b141d;color:#dbe7f3;text-align:center;padding:20px}
.ad-loading[hidden]{display:none}
.ad-loading strong{font-size:18px}
.ad-loading span{font-size:13px;color:#8aa0b6}
.ad-spin{width:48px;height:48px;image-rendering:pixelated;background:
 conic-gradient(#4fd1c5 0 25%,#1d3446 0 50%,#4fd1c5 0 75%,#1d3446 0);animation:adSpin 1s steps(8) infinite;border-radius:6px}
@keyframes adSpin{to{transform:rotate(360deg)}}
.ad-toast{position:absolute;z-index:25;top:44px;left:50%;transform:translateX(-50%);width:min(620px,calc(100% - 24px));max-height:46%;overflow:auto;padding:12px 40px 12px 14px;border-radius:12px;border:2px solid #ff6b78;background:#2a1116f2;color:#ffe3e6;box-shadow:0 10px 34px #000a;font:14px/1.6 "Pretendard","Malgun Gothic",sans-serif}
.ad-toast.ok{border-color:#6ee7a0;background:#0f2d22f2;color:#d6ffe9}
.ad-toast[hidden]{display:none}
.ad-toast b{display:block;font-size:15.5px;margin-bottom:3px}
.ad-toast p{margin:0;white-space:pre-wrap}
.ad-toast button{position:absolute;top:6px;right:8px;border:0;background:transparent;color:inherit;font-size:18px;cursor:pointer}
.ad-clear{position:absolute;inset:0;z-index:20;display:grid;place-items:center;pointer-events:none;background:rgba(3,12,10,.35);opacity:0;visibility:hidden;transition:opacity .18s}
.ad-clear.show{opacity:1;visibility:visible}
.ad-clear b{padding:20px 38px;border:3px solid #9ff5cf;border-radius:18px;background:#0f2d22;color:#d6ffe9;font-size:clamp(26px,4.5vw,50px);font-weight:900;letter-spacing:.02em;box-shadow:0 10px 50px #000c}
@media(max-width:860px){#aig-dev .ad-main{grid-template-columns:1fr;grid-template-rows:minmax(240px,42%) minmax(0,1fr)}#aig-dev .ad-side{border-right:0;border-bottom:1px solid #24364a}}
`;
document.head.appendChild(css);

/* ---------- 미션 ---------- */
const missions=[
 {title:'반사광 분석값 저장',fault:'AI 카메라의 반사광 분석값이 저장되지 않습니다!',
  description:'AI 카메라는 시험실 학생을 계속 분석하지만, 분석값을 담아 둘 곳(변수)이 없습니다. 먼저 값을 저장해 보세요.',
  task:'「반사광값」 변수를 만들고 「AI 카메라가 지금 분석한 렌즈 반사광」 블록으로 현재 값을 한 번 저장하세요.',
  example:'반사광 분석값 72 → 반사광값 72'},
 {title:'반사광값 계속 바꾸기',fault:'반사광값이 한 번 저장된 뒤 멈춰 있습니다!',
  description:'AI 카메라는 0.5초마다 새 분석값을 보냅니다. 한 번만 저장하면 지금 학생이 어떤 상태인지 알 수 없어요. 반복문으로 값을 계속 바꿔 보세요.',
  task:'「계속 반복하기」 안에서 「반사광값」에 최신 반사광 분석값을 다시 저장하도록 만드세요. 0.2초 기다리기는 권장하지만 필수는 아닙니다.',
  example:'반사광 18 → 64 → 35에 따라 반사광값도 계속 변함'},
 {title:'반사광 의심 판단',fault:'반사광이 강해도 의심 신호가 켜지지 않습니다!',
  description:'변수와 반복문을 배웠으니 이번에는 조건문으로 의심 여부를 판단해 보세요. 1은 의심, 0은 정상이라는 약속입니다.',
  task:'「반사광의심」 변수를 만들고 반사광값이 60 이상이면 「반사광의심」에 1, 60 미만이면 0을 저장하는 조건문을 작성하세요. 이 판단도 「계속 반복하기」 안에서 계속 바뀌어야 합니다.',
  example:'반사광 45 → 반사광의심 0 / 반사광 75 → 반사광의심 1'},
 {title:'온도·터치·시선 확장',fault:'나머지 3가지 분석값의 의심 신호도 만들어야 합니다!',
  description:'반사광 판단을 안경테 온도·안경다리 터치·시선 고정 시간으로 넓혀 보세요. (미션용 실습 기준입니다)',
  task:'「온도값」·「터치값」·「시선값」과 「온도의심」·「터치의심」·「시선의심」 변수를 만들고, 온도 36°C 이상·터치 5회/분 이상·시선 7초 이상이면 1, 아니면 0이 되도록 계속 반복해서 다시 저장하세요.',
  example:'온도 37.4 → 1 / 터치 3 → 0 / 시선 9.5 → 1'},
 {title:'SEMI FINAL · 감독관 확인 요청 알고리즘',fault:'의심 신호를 모아 감독관에게 알리는 기능이 없습니다!',
  description:'AI안경 학생은 잡고, 정직한 학생은 억울하게 의심하지 않는 기준을 여러분이 직접 정하세요. 블루라이트 안경·더위를 타는 학생·안경 만지는 습관·골똘히 생각하는 학생 같은 함정이 있습니다.',
  task:'4가지 분석값의 의심 기준을 직접 정해 엔트리 코드로 쓰고, 「의심개수」를 계산해 「N」개 이상(N=1~4)이면 「시작」 탭의 빨간 「감독관에게 확인 요청」 블록이 실행되게 하세요. 검사를 통과하면 시험실 100개(학생 2,400명)로 평가합니다.',
  example:'반사광 ○ 이상 · 온도 ○ 이상 · 터치 ○ 이상 · 시선 ○ 이상 → 의심개수 ≥ N이면 감독관 확인 요청'},
 {title:'리스트로 의심 신호 정리',fault:'4개의 의심 신호를 리스트로 정리해 보세요!',
  description:'리스트는 여러 값을 순서대로 저장하는 자료구조입니다. SEMI FINAL을 통과하면 도전할 수 있어요. 100개 시험실 평가는 FINAL에서 합니다.',
  task:'「의심목록」 리스트를 만들어 반사광의심·온도의심·터치의심·시선의심을 1~4번째 칸에 저장하세요. 매번 최신 의심 신호로 바꾸고, 「반복번호」와 「4번 반복하기」로 1~4번째 값을 차례대로 확인해 「의심개수」를 세세요. 「의심개수」가 「N」 이상이면 「감독관에게 확인 요청」이 실행되어야 합니다.',
  example:'의심목록 [1, 0, 1, 0] → 차례대로 1의 개수 세기 → 의심개수 2'},
 {title:'FINAL 미션',fault:'지금까지 만든 AI CCTV 판단 프로그램을 최종 검증하세요!',
  description:'의심 기준·리스트·반복문·확인 요청 조건을 모두 결합해 최종 AI CCTV 시스템을 완성하세요.',
  task:'4개 의심 신호를 「의심목록」 리스트에 저장하고 반복문으로 「의심개수」를 세어 N개 이상이면 빨간 「감독관에게 확인 요청」 블록이 실행되게 하세요. 전체 코드를 검사한 뒤 시험실 100개 평가에 도전하세요.',
  example:'의심 기준 + 리스트·반복문 + 의심개수 ≥ N → FINAL 100개 시험실 평가'},
 {title:'REAL FINAL · AI안경 2세대',fault:'🚨 긴급! 반사 방지 코팅과 냉각 패드를 단 「AI안경 2세대」가 나타났습니다!',
  description:'2세대는 렌즈가 덜 반짝이고(반사광이 일반 안경 수준) 안경테도 덜 뜨겁습니다. 하지만 화면을 조작하고 읽는 행동은 그대로예요. 의심 신호를 「몇 개인지」만 세면 함정 학생과 구별하기 어렵습니다. 믿을 만한 단서에는 더 큰 점수를 주는 「의심점수」를 만들어 보세요.',
  task:'분석값마다 점수(가중치)를 정해 「의심점수」 = 반사광의심×점수 + 온도의심×점수 + 터치의심×점수 + 시선의심×점수 를 계산하고, 「의심점수」가 「기준점수」 이상이면 「감독관에게 확인 요청」이 실행되게 하세요. 2세대가 섞인 새 시험실 100개로 평가합니다.',
  example:'반사광 1점 · 온도 1점 · 터치 2점 · 시선 2점, 기준점수 4 → 터치+시선이면 4점 → 확인 요청'}
];
const SEMI=4,LIST=5,FINAL=6,REAL=7;
const tag=i=>i===REAL?'💀 REAL FINAL':i===FINAL?'FINAL':i===SEMI?'SEMI FINAL':String(i+1).padStart(2,'0');
const longName=i=>i===REAL?'REAL FINAL':i===FINAL?'FINAL 미션':i===SEMI?'SEMI FINAL':'미션 '+String(i+1).padStart(2,'0');

/* ---------- 화면 ---------- */
const devBtn=document.createElement('button');
devBtn.className='chip';devBtn.id='aigDevBtn';devBtn.textContent='🧩 엔트리 개발자 모드';devBtn.hidden=true;
const boardBtn=$('boardBtn');
if(boardBtn)boardBtn.before(devBtn);else document.querySelector('header')?.appendChild(devBtn);
// 첫 화면: 「▶ 시뮬레이션 시작」 옆에서 바로 개발자 모드로 (로그인 전이면 로그인 창을 먼저 띄움)
const beginBtn=$('beginBtn');
const titleDevBtn=document.createElement('button');
titleDevBtn.id='aigTitleDevBtn';titleDevBtn.type='button';titleDevBtn.textContent='🧩 엔트리 개발자 모드';
if(beginBtn)beginBtn.after(titleDevBtn);
titleDevBtn.addEventListener('click',()=>{
  if(CLS&&info().mode==='none'&&typeof window.openLogin==='function')window.openLogin(()=>openDev());
  else openDev();
});

const layer=document.createElement('section');layer.id='aig-dev';layer.setAttribute('aria-label','엔트리 개발자 모드');
layer.innerHTML=`
<header class="ad-head"><div><strong>AI안경 탐지 시스템 × ENTRY</strong><small>7단계 AI CCTV 판단 프로그램 복구 미션</small></div>
 <div class="sp"></div><span class="ad-chip" id="ad-save">저장 준비 전</span><span class="ad-chip" id="ad-who"></span>
 <button class="ad-btn" id="ad-savenow" title="지금 작성한 블록을 바로 저장합니다">💾 지금 저장</button>
 <button class="ad-btn" id="ad-close">✕ 탐지 연구소로 돌아가기</button></header>
<main class="ad-main">
 <aside class="ad-side">
  <div class="ad-kicker">SYSTEM REPAIR / DEVELOPER CONSOLE</div>
  <div class="ad-flow"><b>① 반사광값 저장</b> → <b>② 반복</b> → <b>③ 의심 판단</b> → <b>④ 4가지로 확장</b> → <b>⑤ SEMI FINAL</b> → <b>⑥ 리스트</b> → <b>⑦ FINAL</b> → <b>???</b></div>
  <div class="ad-missions" id="ad-missions"></div>
  <section class="ad-task"><div class="ad-fault" id="ad-fault"></div><p id="ad-why"></p>
   <div class="ad-box"><b>🛠 미션</b><p id="ad-task"></p></div><div class="ad-ex">예시 · <span id="ad-example"></span></div></section>
  <button class="ad-check" id="ad-check" disabled>▶ 엔트리 실행 결과 검사</button>
  <button class="ad-next" id="ad-next" hidden>▶ 다음 미션으로 이동</button>
  <pre class="ad-status" id="ad-status">엔트리 편집기를 불러오는 중입니다…</pre>
  <section class="ad-report" id="ad-report" hidden></section>
  <div class="ad-hint" id="ad-hint" hidden></div>
  <details id="ad-list-guide" open hidden><summary>📚 리스트의 개념 + 엔트리에서 리스트 사용하기</summary>
   <p><b>변수</b>는 값 하나를, <b>리스트</b>는 여러 값을 <b>순서대로</b> 저장해요. 번호로 원하는 칸을 찾아 읽을 수 있어요.</p>
   <div class="ad-cells"><span><small>1번째 · 반사광</small><b>1</b></span><span><small>2번째 · 온도</small><b>0</b></span><span><small>3번째 · 터치</small><b>1</b></span><span><small>4번째 · 시선</small><b>0</b></span></div>
   <p>1은 의심, 0은 정상! 이 학생은 의심 신호가 <b>2개</b>예요.</p>
   <ol style="margin:4px 0 4px 18px;padding:0">
    <li><b>「자료」</b> 탭 → <b>리스트 만들기</b> → 이름 <b>「의심목록」</b></li>
    <li><b>항목 추가·바꾸기</b> 블록으로 반사광의심 → 온도의심 → 터치의심 → 시선의심을 1~4번째에 저장</li>
    <li><b>「의심개수」 = 0</b>, <b>「반복번호」 = 1</b>로 시작해 <b>4번 반복하기</b></li>
    <li>「의심목록」의 「반복번호」번째 값이 1이면 「의심개수」 1 증가, 「반복번호」도 1 증가</li>
   </ol>
   <div class="ad-hint">⭐ 새 값을 받을 때마다 <b>추가</b>만 하면 리스트가 8칸, 12칸으로 늘어나요. <b>기존 4칸의 값을 바꾸거나, 비우고 다시 4개를 넣으세요.</b></div>
  </details>
  <div class="ad-monitor"><div class="t"><span>📡 AI 카메라 실시간 분석</span><span id="ad-seat">-</span></div>
   <div class="ad-read" id="ad-read"></div>
   <div class="ad-tally" id="ad-tally">엔트리에서 ▶ 시작하기를 누르면 내 코드가 이 학생들을 판단합니다.</div></div>
  <div class="ad-request" id="ad-request" hidden></div>
  <div class="ad-vars">📊 엔트리 변수 상태: <b id="ad-vars">실행 결과 대기 중</b></div>
  <div class="ad-teacher" id="ad-teacher" hidden></div>
 </aside>
 <div class="ad-stage" id="ad-stage">
  <div class="ad-loading" id="ad-loading"><div class="ad-spin"></div><strong id="ad-load-title">엔트리 편집기를 불러오는 중…</strong>
   <span id="ad-load-sub">학교 인터넷 상태에 따라 10~30초 걸릴 수 있어요.</span><button class="ad-btn" id="ad-load-retry" hidden>↻ 다시 불러오기</button></div>
  <div class="ad-clear" id="ad-clear"><b>MISSION CLEAR!</b></div>
  <div class="ad-toast" id="ad-toast" hidden role="status"><button type="button" id="ad-toast-x" title="닫기">✕</button><b id="ad-toast-t"></b><p id="ad-toast-m"></p></div>
 </div>
</main>`;
document.body.appendChild(layer);
const statusEl=$('ad-status'),checkBtn=$('ad-check'),nextBtn=$('ad-next'),missionBox=$('ad-missions');
const stage=$('ad-stage'),loading=$('ad-loading');
let iframe=null;

/* ---------- 소리(브라우저 내장, 짧게) ---------- */
let actx=null;
function beep(freqs,dur=.12,gap=.14,type='square',vol=.05){
  try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();if(actx.state==='suspended')actx.resume();
    freqs.forEach((f,i)=>{const o=actx.createOscillator(),g=actx.createGain();o.type=type;o.frequency.value=f;
      const t=actx.currentTime+i*gap;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
      o.connect(g).connect(actx.destination);o.start(t);o.stop(t+dur+.02);});
  }catch(_){}
}

/* ---------- 상태 ---------- */
let mission=0,ready=false,checking=false,pendingMission=null,navigating=false,stopPending=null,changeToken=0;
const passed=Array(missions.length).fill(false);
let frameScope=null,readyToSave=false,restoring=false,saveBusy=false,lastSavedJson='',lastSavedBytes=0,bootTimer=null;
const info=()=>CLS?.info?.()||{mode:'guest'};
const scope=()=>CLS?.devScope?.()||'guest';
const isTeacher=()=>info().mode==='teacher';
const isStudent=()=>info().mode==='student';
const post=msg=>{try{iframe?.contentWindow?.postMessage(msg,location.origin)}catch(e){console.warn(e)}};

function unlocked(i){
  if(isTeacher()||i===0)return true;
  if(i===FINAL)return passed[LIST];
  if(i===REAL)return passed[FINAL];
  return passed[i-1];
}
const mask=()=>passed.reduce((m,p,i)=>p?m|(1<<i):m,0);
function applyMask(m){ let changed=false; passed.forEach((p,i)=>{ if(!p&&(m&(1<<i))){passed[i]=true;changed=true;} }); return changed; }
/* 학생: 미션 진행은 서버의 우리 조 기록과 똑같이 맞춤
 *  - 이 컴퓨터에서 막 통과해 아직 저장 중인 단계(pendingBits)는 유지
 *  - 서버에서 줄어든 단계(교사가 진행 설정·초기화)는 이 화면에서도 잠금
 *  - 다른 컴퓨터(조원)의 기록으로 새로 열린 단계는 안내 문구로 알림 */
let pendingBits=0,lastServerMask=null,lastServerAt=0,retryTimer=null;
/* 이 컴퓨터에도 진행을 따로 기억(서버 저장이 실패해도 새로고침 후 잠기지 않게) */
const progKey=()=>'aiglass-dev-progress:'+(frameScope||scope());
function readCache(){try{const v=JSON.parse(localStorage.getItem(progKey())||'null');return v&&Number.isFinite(v.mask)?v:null}catch(_){return null}}
function writeCache(m,serverAt){try{localStorage.setItem(progKey(),JSON.stringify({mask:m,serverAt:serverAt||0,at:Date.now()}))}catch(_){}}
function syncFromServer(){
  if(!isStudent())return false;
  const st=CLS.devState(); if(!st||!st.loaded)return false;
  const server=Number(st.mask)||0, serverAt=Number(st.progressAt)||0;
  pendingBits&=~server;
  let want;
  if(lastServerMask===null){
    // 처음 불러올 때: 서버 + 이 컴퓨터 기억 + 저장 중인 단계를 합침.
    // 단, 이 컴퓨터가 마지막으로 본 뒤에 서버 진행이 바뀌었고(교사 조정 등) 단계가 줄었다면 서버를 따름.
    const cache=readCache();
    const teacherLowered=cache&&serverAt>Number(cache.serverAt||0)&&(cache.mask&~server);
    want=server|pendingBits|(cache&&!teacherLowered?cache.mask:0);
  }else if(lastServerMask&~server){
    want=server|pendingBits;           // 서버 진행이 실제로 줄어듦 = 교사가 조정·초기화
  }else{
    want=server|mask()|pendingBits;    // 그 밖에는 절대 줄이지 않음
  }
  const before=mask(), gained=want&~before, lost=before&~want, firstSync=lastServerMask===null;
  passed.forEach((_,i)=>passed[i]=!!(want&(1<<i)));
  lastServerMask=server;lastServerAt=serverAt;
  writeCache(want,serverAt);
  // 서버에 빠진 단계가 있으면 다시 저장(규칙 게시 전·연결 끊김 등)
  if(want&~server){pendingBits|=want&~server;scheduleRetry();}
  if(!gained&&!lost)return false;
  if(!firstSync&&ready){
    if(gained){const hi=31-Math.clz32(gained);statusEl.textContent=`🔓 우리 조의 다른 컴퓨터(조원)에서 통과한 기록을 불러와 ${longName(hi)}까지 열렸습니다.`;}
    if(lost)statusEl.textContent='🧑‍🏫 선생님이 우리 조의 엔트리 진행 단계를 다시 맞췄습니다. 잠긴 미션은 다시 검사받아 주세요.';
  }
  if(!unlocked(mission)){let i=mission;while(i>0&&!unlocked(i))i--;applyMission(i);}
  return true;
}
function scheduleRetry(){
  if(retryTimer)return;
  retryTimer=setTimeout(()=>{retryTimer=null;if(pendingBits&&isStudent())persistProgress(true);},8000);
}

function renderMissionButtons(){
  missionBox.replaceChildren();
  missions.forEach((m,i)=>{const b=document.createElement('button');b.type='button';b.addEventListener('click',()=>changeMission(i));missionBox.appendChild(b);});
  updateButtons();
}
function updateButtons(){
  [...missionBox.children].forEach((b,i)=>{
    const lock=!unlocked(i);
    if(i===REAL)b.hidden=!(isTeacher()||passed[FINAL]);   // FINAL을 깬 조에게만 보임
    b.disabled=lock||checking||navigating;
    b.className=(i===SEMI?'semi ':'')+(i===FINAL?'fin ':'')+(i===REAL?'real ':'')+(lock?'locked ':'')+(passed[i]?'passed ':'')+(mission===i?'current':'');
    b.textContent=(lock?'🔒 ':passed[i]?'✓ ':'')+tag(i);
    b.title=lock?`${i===FINAL?'미션 06':longName(i-1)}을(를) 통과하면 열립니다.`:missions[i].title;
  });
  checkBtn.disabled=checking||navigating||!ready;
  const canNext=mission+1<missions.length&&unlocked(mission+1)&&(isTeacher()||passed[mission]);
  nextBtn.hidden=!canNext;
  nextBtn.textContent='▶ 다음 미션으로 이동';
  nextBtn.disabled=checking||navigating||!ready;
}
function showBest(){
  const el=$('ad-teacher');
  if(isTeacher()){el.hidden=false;el.textContent='🧑‍🏫 교사 모드 · 모든 미션이 열려 있습니다. 교사의 점수는 현황판에 기록되지 않고, 코드는 교사 개인 공간에 저장됩니다.';return;}
  const st=CLS?.devState?.();
  if(!st){el.hidden=info().mode!=='guest';el.textContent='🌐 게스트 모드 · 코드는 이 브라우저에만 임시 저장되고 점수는 기록되지 않습니다.';return;}
  const f=b=>b?`${b.rank} ${b.score}점`:'-';
  el.hidden=false;el.textContent=`☁️ 우리 조 최고 기록 · SEMI FINAL ${f(st.semiBest)} / FINAL ${f(st.finalBest)}`+(passed[FINAL]||st.realBest?` / REAL FINAL ${f(st.realBest)}`:'');
}
function applyMission(i){
  mission=i;const m=missions[i];hideToast();
  $('ad-fault').textContent='⚠ '+m.fault;$('ad-why').textContent=m.description;$('ad-task').textContent=m.task;$('ad-example').textContent=m.example;
  $('ad-list-guide').hidden=i!==LIST;
  const hint=$('ad-hint');
  hint.hidden=!(i===SEMI||i===FINAL||i===REAL);
  if(i===REAL){hint.className='ad-real-hint';hint.innerHTML='💡 <b>필요한 변수:</b> 반사광값·온도값·터치값·시선값, 반사광의심·온도의심·터치의심·시선의심, <b>의심점수</b>, <b>기준점수</b> (점수용 변수는 자유롭게 만들어도 돼요)'+
    '<br>💡 의심점수는 반복할 때마다 <b>0으로 시작</b>해서 다시 더해야 해요.'+
    '<br>💡 왼쪽 「AI 카메라 실시간 분석」도 이제 2세대가 섞인 시험실을 보여 줘요. ▶ 시작하기로 실행해 보며 어떤 단서가 믿을 만한지 찾아보세요.';}
  else{hint.className='ad-hint';hint.innerHTML='💡 <b>필요한 변수:</b> 반사광값·온도값·터치값·시선값, 반사광의심·온도의심·터치의심·시선의심, 의심개수, N'+(i===FINAL?', 반복번호 + 리스트 의심목록':'')+
    '<br>💡 미션 03·04의 실습 기준을 그대로 쓰면 억울한 의심이 많이 생길 수 있어요. 3D 교실·데이터뱅크에서 본 <b>함정 학생</b>의 값을 떠올려 기준을 정하세요.'+
    '<br>💡 어떤 분석값을 쓰지 않으려면 측정 범위보다 큰 기준(예: 반사광 999 이상)을 쓰면 「사용 안 함」으로 처리됩니다.';}
  const rk=i===SEMI?'semi':i===FINAL?'final':i===REAL?'real':null;
  $('ad-report').hidden=!rk||!$('ad-report').dataset[rk];
  if(!$('ad-report').hidden)$('ad-report').innerHTML=$('ad-report').dataset[rk];
  checkBtn.textContent=i===REAL?'💀 의심점수 알고리즘 검증 + 2세대 시험실 100개 평가':(i===SEMI||i===FINAL)?'🚨 확인 요청 알고리즘 검증 + 시험실 100개 평가':i===LIST?'📋 리스트·반복문 검사':'▶ 엔트리 실행 결과 검사';
  statusEl.textContent=isTeacher()?'🧑‍🏫 교사 모드 · 미션을 골라 검사해 볼 수 있습니다.':passed[i]?'✅ 통과한 미션입니다. 다른 코드로 다시 검사해 볼 수도 있습니다.':'미션을 읽고 엔트리에서 블록을 연결한 뒤 「검사」를 눌러 보세요.';
  $('ad-vars').textContent='실행 결과 대기 중';
  updateButtons();showBest();
}
function changeMission(i){
  if(checking||!unlocked(i)||mission===i)return;
  if(!ready){applyMission(i);return;}
  if(navigating)return;
  navigating=true;updateButtons();
  const token=++changeToken;
  const timeout=setTimeout(()=>{if(token===changeToken&&navigating){navigating=false;statusEl.textContent='엔트리 실행 정지 확인이 늦어지고 있습니다. 잠시 뒤 다시 눌러 주세요.';updateButtons();}},5500);
  stopPending={token,target:i,timeout};
  post({type:'AIG_STOP_FOR_MISSION',token});
}
$('ad-toast-x').addEventListener('click',hideToast);
nextBtn.addEventListener('click',()=>{ if(!nextBtn.hidden)changeMission(mission+1); });
let toastTimer=null;
function showToast(ok,title,msg,keep){
  const t=$('ad-toast');clearTimeout(toastTimer);
  t.classList.toggle('ok',ok);$('ad-toast-t').textContent=title;$('ad-toast-m').textContent=msg;t.hidden=false;
  if(!keep)toastTimer=setTimeout(()=>{t.hidden=true},5000);
  statusEl.scrollIntoView({block:'nearest',behavior:'smooth'});
}
function hideToast(){clearTimeout(toastTimer);$('ad-toast').hidden=true;}
function missionClear(){ const c=$('ad-clear');c.classList.add('show');beep([523,659,784,1047],.13,.1,'square',.045);setTimeout(()=>c.classList.remove('show'),1300); }

/* ---------- 실패 안내: 숨은 검사값·정답 블록은 보여 주지 않음 ---------- */
function explainFailure(stage,result){
  const lines=Array.isArray(result.details)?result.details.map(String):[];
  console.info('[AIG 미션 검사 세부 내용]',stage+1,lines);
  if(typeof result.studentFeedback==='string'&&result.studentFeedback.trim())return '확인할 부분: '+result.studentFeedback.trim();
  const useful=lines.filter(l=>!/[✓✗]/.test(l));
  if(useful.length)return '확인할 부분: '+useful.slice(-2).join('\n');
  if(stage===0)return '확인할 부분: 「반사광값」에 저장된 숫자가 AI 카메라의 현재 분석값과 달라요.';
  if(stage===1)return '확인할 부분: 분석값이 바뀌어도 「반사광값」이 그 변화를 계속 따라가지 못해요.';
  if(stage===2)return '확인할 부분: 반사광 분석값과 「반사광의심」의 결과 중 일부가 실습 기준(60 이상)과 맞지 않아요.';
  return '확인할 부분: 분석값과 변수·판단 결과가 일부 검사 상황에서 맞지 않았어요. 마지막으로 바꾼 부분을 살펴보세요.';
}

/* ---------- AI 카메라 실시간 분석(실습 시험실) ---------- */
let live=null,liveTally={req:0,ai:0,honest:0};
function newLiveRoom(){
  const seed=Math.floor(Math.random()*1e9), real=mission===REAL, room=D.createRoom(seed,real&&D.realRoomMix?D.realRoomMix(seed):undefined);
  const order=room.map((_,i)=>i);for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
  live={seed,room,real,r:D.rng(seed*31+5),hist:room.map(()=>[]),order,idx:0,ticks:0};
}
function liveTick(){
  if(!layer.classList.contains('open')||!ready)return;
  if(!live||live.real!==(mission===REAL))newLiveRoom();
  live.room.forEach((s,i)=>{live.hist[i].push(D.measure(s,live.r));if(live.hist[i].length>D.WINDOW)live.hist[i].shift();});
  if(++live.ticks>=8){live.ticks=0;live.idx++;if(live.idx>=live.order.length)newLiveRoom();}
  const seat=live.order[live.idx], avg=D.average(live.hist[seat]);
  live.current=seat;
  const vals={};
  KEYS.forEach(k=>{vals[k]=Math.round(avg[k]*10)/10;post({type:'AIG_SENSOR_TELEMETRY',sensor:k,value:vals[k],source:'실습 시험실 AI 카메라'});});
  $('ad-seat').textContent=`분석 중: ${live.room[seat].seat}번 자리 학생`;
  const focusReflect=mission<=2;
  $('ad-read').innerHTML=KEYS.map(k=>`<div class="${focusReflect&&k!=='reflect'?'dim':''}">${SN[k].icon} ${SN[k].label} <b>${vals[k].toFixed(SN[k].d)}</b>${SN[k].unit}</div>`).join('');
}
setInterval(liveTick,500);
function showLiveRequest(){
  if(!live||live.current==null)return;
  const s=live.room[live.current],T=D.TYPES[s.type],box=$('ad-request');
  liveTally.req++; if(s.ai)liveTally.ai++; else liveTally.honest++;
  box.hidden=false;box.classList.toggle('honest',!s.ai);
  box.innerHTML=`🚨 ${s.seat}번 자리 학생 · 감독관 확인 요청!<br>${s.ai?'🚫 확인 결과: AI안경 발견 — 정확한 요청이에요.':`😥 확인 결과: 정직한 학생(${esc(T.label)}) — 억울한 의심이에요.`}`;
  clearTimeout(box._t);box._t=setTimeout(()=>{box.hidden=true},2600);
  $('ad-tally').textContent=`이번 실습 확인 요청 ${liveTally.req}건 · AI안경 적발 ${liveTally.ai} · 억울한 의심 ${liveTally.honest}`;
  beep([880,660,880],.09,.11,'square',.04);
}

/* ---------- 변수 상태 표시 ---------- */
function renderSnapshot(d){
  const t=$('ad-vars');
  const v=x=>x===null||x===undefined||x===''||!Number.isFinite(Number(x))?'미저장':String(Math.round(Number(x)*10)/10);
  const V=d.variables||{},R=d.risks||{};
  if(mission<=1)t.textContent=(d.running?'실행 중 · ':'정지 · ')+'반사광값 '+v(V.reflect);
  else if(mission===2)t.textContent='반사광값 '+v(V.reflect)+' · 반사광의심 '+v(R.reflect);
  else if(mission===3)t.textContent=KEYS.map(k=>`${SN[k].label} ${v(V[k])}→${v(R[k])}`).join(' · ');
  else if(mission===REAL)t.textContent='의심 '+KEYS.map(k=>v(R[k])).join('/')+' · 의심점수 '+v(d.score)+' · 기준점수 '+v(d.cutoff);
  else if(mission===SEMI)t.textContent='의심 '+KEYS.map(k=>v(R[k])).join('/')+' · 의심개수 '+v(d.dangerCount)+' · N '+v(d.N);
  else t.textContent='의심목록 ['+(Array.isArray(d.list)?d.list.map(v).join(', '):'')+'] · 의심개수 '+v(d.dangerCount)+' · N '+v(d.N);
}

/* ---------- SEMI FINAL · FINAL: 시험실 100개 평가 ---------- */
function ruleTextOf(rules,n){
  return KEYS.map(k=>{const r=rules[k];return r?.enabled?`${SN[k].label} ${Number(r.th).toFixed(1).replace(/\.0$/,'')}${SN[k].unit} ${r.op==='ge'?'이상':'이하'}`:`${SN[k].label} 사용 안 함`;}).join(' · ')+` → 의심 ${n}개 이상이면 확인 요청`;
}
const maskOf=(rules,avg)=>KEYS.reduce((m,k,i)=>{const r=rules[k];return r?.enabled&&(r.op==='ge'?avg[k]>=r.th:avg[k]<=r.th)?m|(1<<i):m},0);
function realRuleText(res){
  const W=res.weights;
  return KEYS.map((k,i)=>{const r=res.rules[k];return r?.enabled?`${SN[k].label} ${Number(r.th).toFixed(1).replace(/\.0$/,'')}${SN[k].unit} ${r.op==='ge'?'이상':'이하'}${W?` ${W[i]}점`:''}`:`${SN[k].label} 사용 안 함`;}).join(' · ')+` → 의심점수 ${res.cutoff} 이상이면 확인 요청`;
}
function decideFrom(rules,n){
  return avg=>{let c=0;for(const k of KEYS){const r=rules[k];if(r?.enabled&&(r.op==='ge'?avg[k]>=r.th:avg[k]<=r.th))c++;}return c>=n;};
}
async function runDevEvaluation(res,kind){
  const rules=res.rules,real=kind==='real',n=real?null:Number(res.threshold);
  if(!rules||!KEYS.every(k=>rules[k]&&(rules[k].enabled===false||(['ge','le'].includes(rules[k].op)&&Number.isFinite(rules[k].th)))))throw Error('엔트리 코드의 의심 기준을 읽지 못했습니다.');
  if(!real&&(!Number.isInteger(n)||n<1||n>4))throw Error('엔트리에서 정한 N을 확인하지 못했습니다.');
  if(real&&(!Array.isArray(res.alarmTable)||res.alarmTable.length!==16))throw Error('엔트리 코드의 확인 요청 결과표를 읽지 못했습니다.');
  const table=res.alarmTable;
  const decide=real?(avg=>table[maskOf(rules,avg)]===1):decideFrom(rules,n),seeds=real?REAL_SEEDS:DEV_SEEDS,mixOf=real?D.realRoomMix:undefined,stats={ai:0,missed:0,caught:0,honest:0,falseFlag:0},byType={};
  const rep=$('ad-report');rep.hidden=false;
  for(let k=0;k<seeds.length;k+=10){
    const part=D.evaluateWith(decide,seeds.slice(k,k+10),mixOf);
    Object.keys(stats).forEach(x=>stats[x]+=part.stats[x]);
    Object.entries(part.byType).forEach(([t,v])=>{byType[t]=byType[t]||{n:0,hit:0};byType[t].n+=v.n;byType[t].hit+=v.hit;});
    rep.innerHTML=`<div class="g"><strong>평가 중…</strong><span>${k+10}/100개 시험실</span></div>`;
    await new Promise(r=>setTimeout(r,16));
  }
  const sc=D.scoreOf(stats),ruleText=real?realRuleText(res):ruleTextOf(rules,n);
  const order=['ai_gen2','ai_active','ai_standby','bluelight','hot','habit','thinker','glasses','none'];
  const types=order.filter(t=>byType[t]).map(t=>{const v=byType[t],p=v.n?Math.round(v.hit/v.n*100):0,T=D.TYPES[t];
    return `<div class="${T.ai?'ai':''}"><span>${T.ai?'🚫':'🙂'} ${esc(T.label)}</span><i><u style="width:${p}%"></u></i><span>${p}%</span></div>`;}).join('');
  const html=`<div class="g"><strong class="${sc.rank==='LEGEND'?'legend':''}">${sc.rank}</strong><span><b>${sc.score.toFixed(1)}점</b> · ${real?'REAL FINAL · 2세대 시험실':kind==='final'?'FINAL':'SEMI FINAL'} · 시험실 100개</span></div>
   <div class="row"><div><b style="color:#6ee7a0">${stats.caught}</b>적발한 AI안경</div><div><b style="color:#ff5c6c">${stats.missed}</b>놓친 AI안경</div><div><b style="color:#ffb547">${stats.falseFlag}</b>억울한 의심</div></div>
   <div>공정성 ${sc.fairness.toFixed(1)}/50 (놓침 ${(sc.missRate*100).toFixed(1)}%) · 인권 ${sc.rights.toFixed(1)}/50 (억울한 의심 ${(sc.falseRate*100).toFixed(1)}%)</div>
   <div class="ad-types"><b style="font-size:11.5px;color:#9ad7ff">학생 유형별 확인 요청 비율 (AI안경은 높을수록, 나머지는 낮을수록 좋아요)</b>${types}</div>
   <div class="ad-best" id="ad-best-line">내 코드: ${esc(ruleText)}</div>`;
  rep.innerHTML=html;rep.dataset[kind]=html;
  return {...sc,stats,ruleText,n};
}

/* ---------- 엔트리 메시지 ---------- */
let rpcId=0;const rpcWait=new Map();
function rpc(action,project,reason){
  return new Promise((resolve,reject)=>{
    const token=++rpcId,timeout=setTimeout(()=>{rpcWait.delete(token);reject(Error('엔트리 응답 시간 초과'))},20000);
    rpcWait.set(token,{resolve,reject,timeout});
    post(action==='export'?{type:'AIG_EXPORT_PROJECT',token,reason}:{type:'AIG_IMPORT_PROJECT',token,project});
  });
}
function settle(token,ok,val){const p=rpcWait.get(token);if(!p)return;rpcWait.delete(token);clearTimeout(p.timeout);ok?p.resolve(val):p.reject(Error(val||'엔트리 처리 실패'));}
window.addEventListener('message',e=>{
  if(!iframe||e.source!==iframe.contentWindow||e.origin!==location.origin)return;
  const d=e.data||{};
  if(d.type==='ENTRY_PROJECT_EXPORTED')settle(d.token,true,d.project);
  if(d.type==='ENTRY_PROJECT_EXPORT_ERROR')settle(d.token,false,d.message);
  if(d.type==='ENTRY_PROJECT_IMPORTED')settle(d.token,d.ok,d.ok?d:d.message);
  if(d.type==='ENTRY_READY')onEntryReady();
  if(d.type==='ENTRY_ERROR'){ready=false;checking=false;pendingMission=null;clearTimeout(bootTimer);
    loading.hidden=false;$('ad-load-title').textContent='엔트리 편집기가 잠시 멈췄어요';$('ad-load-sub').textContent='라이브러리 연결에 실패했습니다. 다시 불러오기를 눌러 주세요.';$('ad-load-retry').hidden=false;
    statusEl.textContent='편집기 준비 중 오류: '+String(d.message||'알 수 없는 오류').split('\n')[0];updateButtons();}
  if(d.type==='AIG_ENTRY_REQUEST')showLiveRequest();
  if(d.type==='ENTRY_VAR_SNAPSHOT')renderSnapshot(d);
  if(d.type==='ENTRY_MISSION_STOPPED'){
    const p=stopPending;if(!p||p.token!==d.token)return;
    clearTimeout(p.timeout);stopPending=null;navigating=false;
    if(d.ok){saveNow('mission-change');applyMission(p.target);}
    else{statusEl.textContent='프로그램 정지 확인 실패: '+String(d.message||'다시 시도해 주세요.');updateButtons();}
  }
  if(d.type==='ENTRY_CHECK_RESULT')onCheckResult(d);
});
checkBtn.addEventListener('click',()=>{
  if(!ready){statusEl.textContent='엔트리 편집기가 아직 준비되지 않았습니다.';return;}
  if(checking||navigating||!unlocked(mission))return;
  beep([660],.05,.05,'square',.03);
  checking=true;pendingMission=mission;updateButtons();hideToast();
  statusEl.textContent=(mission===SEMI||mission===FINAL||mission===REAL)?'내 엔트리 코드를 실제로 실행하며 의심 기준과 N을 찾는 중입니다… (10~30초)':'내 엔트리 코드를 실행해 검사하는 중입니다…';
  post({type:'AIG_TEST',mission});
});
async function onCheckResult(d){
  const tested=pendingMission;checking=false;pendingMission=null;
  if(tested===null)return;
  if(d.ok&&(tested===SEMI||tested===FINAL||tested===REAL)){
    checking=true;updateButtons();
    statusEl.textContent='✅ 확인 요청 알고리즘 검증 완료!\n'+(d.details||[]).slice(tested===REAL?1:2).join('\n')+'\n\n이제 시험실 100개(학생 2,400명)로 평가합니다…';
    const kind=tested===REAL?'real':tested===FINAL?'final':'semi';
    const stageName=tested===REAL?'REAL FINAL':tested===FINAL?'FINAL':'SEMI FINAL';
    const firstFinal=tested===FINAL&&!passed[FINAL];
    try{
      const r=await runDevEvaluation(d,kind);
      passed[tested]=true;persistProgress();saveNow('mission-pass');missionClear();
      let saveNote='';
      if(isStudent()){
        try{const s=await CLS.recordDevScore(kind,r);saveNote=s.saved?'\n☁️ 우리 조 최고 기록으로 현황판에 저장했습니다.':`\n☁️ 현황판 최고 기록(${s.best?.score??'-'}점)은 그대로입니다.`;}
        catch(e){saveNote='\n⚠ 점수 저장 실패: '+(e.message||e);}
      }else saveNote=isTeacher()?'\n🧑‍🏫 교사 점수는 현황판에 기록하지 않습니다.':'\n🌐 게스트 점수는 기록되지 않습니다.';
      const tip=d.details?.find(l=>l.startsWith('💡'));
      statusEl.textContent=`✅ ${stageName} 평가 완료! ${r.score.toFixed(1)}점 / ${r.rank} 등급\n${r.ruleText}${saveNote}`+(tested===SEMI?'\n🔓 미션 06(리스트) 잠금이 해제되었습니다.':'')+(tested===FINAL?'\n\n💀 숨겨진 스테이지 「REAL FINAL」이 열렸습니다! 미션 버튼 아래를 확인하세요.':'')+(tip?'\n'+tip:'');
      showToast(true,`✅ ${stageName} 평가 완료 · ${r.score.toFixed(1)}점 / ${r.rank}`,'왼쪽 아래에서 학생 유형별 결과를 확인하세요.',false);
      if(firstFinal)setTimeout(()=>{beep([392,0,392,523,659],.16,.16,'sawtooth',.04);const b=missionBox.children[REAL];if(b){b.animate([{transform:'scale(.6)',opacity:0},{transform:'scale(1.05)',opacity:1},{transform:'scale(1)'}],{duration:700});}},1400);
      if(r.rank==='LEGEND'&&typeof window.celebrateLegend==='function'){window.celebrateLegend(r.score);const sub=$('legendSub');if(sub)sub.textContent=`🏆 엔트리 ${stageName} ${r.score}점 · 내 코드로 만든 최상위 AI CCTV!`;}
      showBest();
    }catch(e){statusEl.textContent='❌ 시험실 100개 평가 오류: '+String(e.message||e);showToast(false,'❌ 평가 오류',String(e.message||e),true);}
    finally{checking=false;updateButtons();}
    return;
  }
  if(d.ok){
    passed[tested]=true;persistProgress();saveNow('mission-pass');missionClear();
    const next=tested+1<missions.length?`\n🔓 ${tested===LIST?'FINAL 미션':'다음 미션 '+String(tested+2).padStart(2,'0')} 잠금이 해제되었습니다.`:'';
    statusEl.textContent='✅ 복구 미션 성공!\n'+(d.details||[]).filter(l=>!/[✓✗]/.test(l)).join('\n')+next;
    showToast(true,'✅ 복구 미션 성공! · '+longName(tested),next.trim()||'다음 미션으로 이동해 보세요.',false);
  }else{
    beep([220,180],.12,.13,'square',.035);
    const why=explainFailure(tested,d);
    statusEl.textContent='❌ 복구 미션 실패 · '+longName(tested)+'\n'+why;
    showToast(false,'❌ 복구 미션 실패 · '+longName(tested),why.replace(/^확인할 부분: /,''),true);
  }
  updateButtons();
}
function persistProgress(retry=false){
  if(!isStudent())return;
  const m=mask();
  pendingBits|=m&~(lastServerMask||0);
  writeCache(m|readCache()?.mask,lastServerAt);
  CLS.saveDevProgress(m).then(()=>{ if(retry)saveChip('☁️ 미션 진행을 서버에 다시 저장했습니다 · '+hhmm()); })
    .catch(e=>{saveChip('⚠ 미션 진행 서버 저장 실패(이 컴퓨터에는 기억함) · 다시 시도 중: '+(e.code||e.message||e),true);scheduleRetry();});
}

/* ---------- 엔트리 코드 저장·복원 ---------- */
const draftKey=sc=>'aiglass-entry-v1-backup:'+sc;
function scriptBytes(p){
  if(!p||!Array.isArray(p.objects))return 0;let n=0;
  const c=v=>{if(v==null)return 0;const x=typeof v==='string'?v:JSON.stringify(v);return x&&x!=='[]'&&x!=='{}'&&x!=='null'?x.length:0};
  p.objects.forEach(o=>n+=c(o?.script));(p.functions||[]).forEach(f=>n+=c(f?.content));return n;
}
function localDraft(sc){
  let best=null;
  for(const k of [draftKey(sc),draftKey(sc)+':recovery']){
    try{const v=JSON.parse(localStorage.getItem(k)||'null');if(v?.project?.objects&&(!best||Number(v.updatedAt)>Number(best.updatedAt)))best=v;}catch(_){}
  }
  return best;
}
const hhmm=()=>new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
function saveChip(text,err=false){const c=$('ad-save');c.textContent=text;c.classList.toggle('err',err);}
async function onEntryReady(){
  clearTimeout(bootTimer);
  restoring=true;readyToSave=false;
  $('ad-load-title').textContent='저장된 코딩 블록을 확인하는 중…';$('ad-load-sub').textContent='';
  try{
    const sc=frameScope;let cloud=null,cloudError='';
    if(sc!=='guest'){
      // 서버를 읽지 못하면 이 컴퓨터의 임시 저장본으로 계속 작업하되, 서버 덮어쓰기는 하지 않음
      try{cloud=await CLS.loadDevCode();}
      catch(e){cloudError=String(e.code||e.message||e);console.warn('[AIG DEV] 서버 코드 읽기 실패',e);}
    }
    const local=localDraft(sc);
    let pick=null;
    const cands=[cloud&&{project:cloud.project,updatedAt:cloud.updatedAt,from:'서버'},local&&{project:local.project,updatedAt:Number(local.updatedAt),from:'이 컴퓨터 임시 저장'}].filter(Boolean);
    cands.sort((a,b)=>b.updatedAt-a.updatedAt);
    pick=cands.find(c=>scriptBytes(c.project)>0)||null;
    if(pick){
      const want=scriptBytes(pick.project);
      const r=await rpc('import',pick.project);
      if(want>20&&Number(r?.scriptBytes||0)<Math.max(20,want*.55))throw Error('저장된 블록이 화면에 복원되지 않았습니다.');
      saveChip(`✓ ${pick.from}의 블록 복원 (${Number(r?.liveBlocks||0)}개)`);
    }else saveChip(sc==='guest'?'🌐 게스트 · 이 브라우저에만 임시 저장':'새 엔트리 작업을 시작합니다');
    lastSavedBytes=Math.max(scriptBytes(cloud?.project),scriptBytes(pick?.project));lastSavedJson='';
    post({type:'AIG_DRAFT_BACKUP_KEY',key:draftKey(sc)});
    readyToSave=sc!=='guest'&&!cloudError;
    if(cloudError)saveChip('⚠ 서버 저장 사용 불가(이 컴퓨터에만 임시 저장) · '+cloudError,true);
    ready=true;
    // 서버에 저장된 미션 진행 반영
    if(isStudent()){lastServerMask=null;syncFromServer();}
    loading.hidden=true;
    if(layer.classList.contains('open'))post({type:'AIG_DEV_RESUME'});
    applyMission(mission);
    statusEl.textContent='✅ 엔트리 준비 완료! 왼쪽 미션을 읽고 「자료」 탭에서 변수를 만들어 보세요.';
  }catch(e){
    console.warn('[AIG DEV] 코드 복원 실패',e);
    ready=false;readyToSave=false;loading.hidden=false;
    $('ad-load-title').textContent='기존 코드를 보호했습니다';$('ad-load-sub').textContent=String(e.message||e);$('ad-load-retry').hidden=false;
    saveChip('⚠ 저장 중지(코드 보호)',true);
  }finally{restoring=false;updateButtons();}
}
async function saveNow(reason='auto'){
  if(!readyToSave||restoring||saveBusy||!iframe)return false;
  if(checking&&reason==='auto')return false;
  saveBusy=true;
  try{
    const project=await rpc('export',null,reason);
    if(!project||!Array.isArray(project.objects))throw Error('엔트리 프로젝트 구조 오류');
    const json=JSON.stringify(project),bytes=scriptBytes(project);
    if(json===lastSavedJson)return true;
    if(bytes===0&&lastSavedBytes>0)throw Error('빈 코드로 기존 코드를 덮어쓰지 않도록 저장을 막았습니다.');
    if(lastSavedBytes>100&&bytes<lastSavedBytes*.55){
      if(reason!=='manual')throw Error('블록이 크게 줄어 자동 저장을 멈췄습니다. 일부러 지웠다면 「💾 지금 저장」을 누르세요.');
      if(!confirm('저장된 코드보다 블록이 절반 이상 줄었습니다.\n일부러 블록을 지웠나요? [취소]를 누르면 이전 코드를 보호합니다.'))throw Error('블록이 크게 줄어든 저장을 취소했습니다.');
    }
    await CLS.saveDevCode(json);
    lastSavedJson=json;lastSavedBytes=bytes;
    saveChip(`☁️ ${isTeacher()?'교사 공간':'우리 조'}에 저장됨 · ${hhmm()}`);
    return true;
  }catch(e){
    if(String(e.message||e)==='RUNNING'){ if(reason==='manual')saveChip('▶ 실행 중에는 저장하지 않아요 · 엔트리를 정지한 뒤 저장됩니다',true); return false; }
    saveChip('⚠ '+(e.message||e),true);return false;}
  finally{saveBusy=false;}
}
setInterval(()=>{if(layer.classList.contains('open'))saveNow('auto');},10000);
$('ad-savenow').addEventListener('click',async()=>{
  if(frameScope==='guest'){saveChip('🌐 게스트는 이 브라우저에만 임시 저장됩니다');return;}
  if(!readyToSave){saveChip('아직 저장 준비가 되지 않았습니다',true);return;}
  saveChip('저장 중…');await saveNow('manual');
});

/* ---------- 열기·닫기·편집기 만들기 ---------- */
function destroyFrame(){
  if(iframe){try{iframe.src='about:blank'}catch(_){}iframe.remove();}
  iframe=null;frameScope=null;ready=false;readyToSave=false;checking=false;pendingMission=null;navigating=false;
  passed.fill(false);pendingBits=0;lastServerMask=null;lastServerAt=0;clearTimeout(retryTimer);retryTimer=null;mission=0;live=null;liveTally={req:0,ai:0,honest:0};
  const rep=$('ad-report');rep.hidden=true;delete rep.dataset.semi;delete rep.dataset.final;delete rep.dataset.real;
}
function createFrame(){
  destroyFrame();
  frameScope=scope();
  iframe=document.createElement('iframe');iframe.id='ad-frame';iframe.title='엔트리 블록 편집기';
  iframe.setAttribute('allow','autoplay');
  stage.prepend(iframe);
  loading.hidden=false;$('ad-load-retry').hidden=true;
  $('ad-load-title').textContent='엔트리 편집기를 불러오는 중…';$('ad-load-sub').textContent='학교 인터넷 상태에 따라 10~30초 걸릴 수 있어요.';
  saveChip('저장 준비 전');
  clearTimeout(bootTimer);
  bootTimer=setTimeout(()=>{if(!ready){$('ad-load-title').textContent='엔트리 편집기가 늦게 열리고 있어요';$('ad-load-sub').textContent='조금 더 기다리거나 다시 불러오기를 눌러 주세요.';$('ad-load-retry').hidden=false;}},75000);
  iframe.src=EDITOR_URL;
  renderMissionButtons();applyMission(0);
  statusEl.textContent='엔트리 편집기를 불러오는 중입니다…';
}
$('ad-load-retry').addEventListener('click',()=>{ createFrame(); });
function busyInLab(){ const run=window.getRun?.(); return (run&&!run.done)||!!window.getReplay?.(); }
function openDev(){
  if(busyInLab()){window.toast?.('시뮬레이션·리플레이가 끝난 뒤 열 수 있어요');return;}
  if(!iframe||frameScope!==scope())createFrame();
  const i=info();
  $('ad-who').textContent=i.mode==='student'?`${i.team.c}반 ${i.team.g}조`:i.mode==='teacher'?'🧑‍🏫 교사':'🌐 게스트';
  document.body.classList.add('aig-dev-open');layer.classList.add('open');
  if(ready)post({type:'AIG_DEV_RESUME'});
  updateButtons();showBest();
}
async function closeDev(){
  if(checking){statusEl.textContent='검사 중에는 닫을 수 없습니다. 잠시 기다려 주세요.';return;}
  post({type:'AIG_DEV_PAUSE'});   // 실행 중인 코드를 먼저 멈춘 뒤 저장
  await new Promise(r=>setTimeout(r,400));
  await saveNow('exit');
  layer.classList.remove('open');document.body.classList.remove('aig-dev-open');
  window.dispatchEvent(new Event('resize'));
}
devBtn.addEventListener('click',openDev);
$('ad-close').addEventListener('click',closeDev);

/* ---------- 로그인 상태 연동 ---------- */
function syncAccount(){
  const i=info();
  devBtn.hidden=i.mode==='none'||document.body.classList.contains('prestart');
  if(iframe&&frameScope!==scope()){   // 다른 조·계정으로 바뀜 → 이전 작업 화면을 비움
    layer.classList.remove('open');document.body.classList.remove('aig-dev-open');destroyFrame();
  }
  if(ready&&isStudent()&&syncFromServer())updateButtons();
  if(layer.classList.contains('open'))showBest();
}
if(CLS){
  CLS.on(syncAccount);CLS.ready.then(syncAccount);
  // 로그아웃 전에 마지막 코드를 저장
  const origLogout=CLS.logout;
  CLS.logout=async(...a)=>{ if(readyToSave){try{await saveNow('exit')}catch(_){}} if(layer.classList.contains('open')){layer.classList.remove('open');document.body.classList.remove('aig-dev-open');} destroyFrame(); return origLogout.apply(CLS,a); };
}
new MutationObserver(syncAccount).observe(document.body,{attributes:true,attributeFilter:['class']});
setInterval(()=>{ devBtn.disabled=busyInLab(); devBtn.title=devBtn.disabled?'시뮬레이션·리플레이가 끝난 뒤 열 수 있어요':'엔트리로 AI CCTV 판단 프로그램을 직접 코딩합니다'; },600);
window.addEventListener('pagehide',()=>{ if(readyToSave)saveNow('exit'); });
renderMissionButtons();applyMission(0);syncAccount();
window.AIG_DEV={open:openDev,close:closeDev,get state(){return {mission,ready,checking,passed:[...passed],scope:frameScope};}};
})();

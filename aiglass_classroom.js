/* =========================================================================
 * AI안경 탐지 연구소 · 학급 로그인과 현황판 (네팔 홍수 연구소 방식)
 *  - 학생: 학교 Google 계정(@schoolDomain) + 반·조·이름 → 조의 자리(student1~3)를 원자적으로 등록
 *  - 교사: 등록된 교사 Google 계정 → 현황판 관리(반·조 추가, 조원 등록 삭제, 형성평가 초기화)
 *  - 게스트: 로그인 없이 체험(기록은 이 브라우저에만)
 *  - 형성평가: 조 단위로 서버에 기록. 10회를 다 쓸 때마다 3분 대기 — Firebase 보안 규칙이 서버 시각으로 검사
 *  - 저장 경로: aiglass-v1/public/... (새 Firebase 프로젝트, 네팔과 완전히 분리)
 * ========================================================================= */
(function(global){
'use strict';
const ROOT='aiglass-v1/public';
const CLASS_COUNT=11,MAX_CLASS_COUNT=20,GROUP_COUNT=15,MAX_GROUP_COUNT=30,MAX_NAME=18;
const TRIPLE_GROUPS=new Set(['1-13','2-2','3-15','5-2','7-6','8-2','9-1','10-4','11-6']); // 네팔과 같은 3인조
const memberKeys=['student1','student2','student3'];
const EVAL_MAX=10,EVAL_COOLDOWN=180000,EVAL_LIMIT=999;   // EVAL_MAX: 한 묶음(10회), 묶음을 다 쓰면 3분 대기
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cleanName=s=>String(s||'').replace(/\s+/g,' ').trim().slice(0,MAX_NAME);
const cap=(c,g)=>TRIPLE_GROUPS.has(c+'-'+g)?3:2;

let fb=null,db=null,auth=null,user=null,initError='',teacherEmail='',schoolDomain='';
let mode='none';          // none | guest | student | teacher
let team=null,slot=null,members={};
let evalData=null,evalRef=null,evalCb=null,serverOffset=0;
let devData=null,devRef=null,devCb=null;   // 엔트리 개발자모드(미션 진행·SEMI/FINAL 최고 점수)
const PRIV='aiglass-v1/private';
let classCount=CLASS_COUNT;const groupCounts={};
const listeners=new Set();
const emit=()=>listeners.forEach(f=>{try{f()}catch(e){console.error(e)}});

function src(url){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=url;s.onload=res;s.onerror=()=>rej(Error('스크립트를 불러오지 못했습니다: '+url));document.head.appendChild(s)})}
const isGoogle=u=>!!(u&&u.emailVerified&&u.providerData.some(p=>p.providerId==='google.com'));
const isTeacher=u=>isGoogle(u)&&u.email?.toLowerCase()===teacherEmail;
const isStudent=u=>isGoogle(u)&&!!schoolDomain&&u.email?.toLowerCase().endsWith('@'+schoolDomain)&&!isTeacher(u);
const rememberKey=()=>user?'aiglass.team.'+user.uid:null;

/* ---------- 초기화 ---------- */
async function init(){
  try{
    await src('./aiglass_firebase_config.js?v=1');
    const cfg=global.AIGLASS_FIREBASE_CONFIG||{};
    schoolDomain=String(cfg.schoolDomain||'').trim().toLowerCase().replace(/^@/,'');
    teacherEmail=String(cfg.teacherEmail||'').trim().toLowerCase();
    if(!cfg.apiKey||String(cfg.apiKey).includes('YOUR_')||!cfg.databaseURL||!cfg.projectId||!cfg.appId)throw Error('Firebase 설정 전입니다(aiglass_firebase_config.js).');
    for(const n of ['firebase-app-compat','firebase-auth-compat','firebase-database-compat'])await src(`https://www.gstatic.com/firebasejs/10.14.1/${n}.js`);
    fb=global.firebase;fb.initializeApp({apiKey:cfg.apiKey,authDomain:cfg.authDomain,databaseURL:cfg.databaseURL,projectId:cfg.projectId,appId:cfg.appId});
    db=fb.database();auth=fb.auth();
    // 로그인은 이 페이지를 연 동안에만 유지: 새로고침하거나 창을 닫았다 열면 학생·교사 모두 다시 로그인
    await auth.setPersistence(fb.auth.Auth.Persistence.NONE);
    db.ref('.info/serverTimeOffset').on('value',s=>{serverOffset=Number(s.val())||0});
    await new Promise(r=>{const off=auth.onAuthStateChanged(u=>{user=u;off();r()},()=>r())});
    if(user){ await auth.signOut(); user=null; }   // 예전 방식(자동 로그인)으로 남아 있던 로그인도 지움
    auth.onAuthStateChanged(u=>{user=u;if(!u&&mode!=='guest'){leaveLocal();}emit()});
  }catch(e){initError=String(e.message||e);console.warn('[AIG] 학급 기능:',initError)}
  finally{emit()}
}
const ready=init();

// (사용 안 함) 예전: 새로고침해도 같은 계정이면 마지막 조로 자동 복귀
async function resume(){
  if(!user)return;
  if(isTeacher(user)){mode='teacher';return}
  if(!isStudent(user))return;
  let saved=null;try{saved=JSON.parse(localStorage.getItem(rememberKey())||'null')}catch(_){}
  if(!saved||!valid(saved.c,saved.g))return;
  const mem=(await db.ref(teamPath(saved.c,saved.g)+'/members').once('value')).val()||{};
  const mine=memberKeys.find(k=>mem[k]?.uid===user.uid);
  if(mine)setTeam(saved.c,saved.g,mine,mem);
}
const validClass=c=>Number.isInteger(c)&&c>=1&&c<=MAX_CLASS_COUNT;
const valid=(c,g)=>validClass(c)&&Number.isInteger(g)&&g>=1&&g<=MAX_GROUP_COUNT;
const teamPath=(c,g)=>`${ROOT}/classes/c${c}/teams/g${g}`;
async function readClassCount(){ if(!db)return CLASS_COUNT; try{const v=Number((await db.ref(ROOT+'/settings/classCount').once('value')).val());classCount=Number.isInteger(v)&&v>=CLASS_COUNT&&v<=MAX_CLASS_COUNT?v:CLASS_COUNT}catch(_){classCount=CLASS_COUNT} return classCount; }
async function readGroupCount(c){ if(!db)return GROUP_COUNT; try{const v=Number((await db.ref(`${ROOT}/classes/c${c}/settings/groupCount`).once('value')).val());groupCounts[c]=Number.isInteger(v)&&v>=GROUP_COUNT&&v<=MAX_GROUP_COUNT?v:GROUP_COUNT}catch(_){groupCounts[c]=GROUP_COUNT} return groupCounts[c]; }

/* ---------- 로그인 ---------- */
async function googlePopup(kind){
  await ready; if(!auth)throw Error(initError||'Firebase 연결을 확인해 주세요.');
  const p=new fb.auth.GoogleAuthProvider();
  p.setCustomParameters(kind==='student'&&schoolDomain?{hd:schoolDomain,prompt:'select_account'}:{prompt:'select_account'});
  const r=await auth.signInWithPopup(p); user=r.user;
  if(kind==='student'&&!isStudent(user)){await auth.signOut();throw Error('학생은 학교 Google 계정(@'+schoolDomain+')으로 로그인해야 합니다.')}
  if(kind==='teacher'&&!isTeacher(user)){await auth.signOut();throw Error('등록된 교사 계정('+teacherEmail+')만 교사로 로그인할 수 있습니다.')}
  return user;
}
async function loginStudent(c,g,name){
  name=cleanName(name);
  if(!valid(c,g)||!name)throw Error('반, 조, 이름을 모두 입력해 주세요.');
  if(!user||!isStudent(user))await googlePopup('student');
  if(c>await readClassCount())throw Error(c+'반은 아직 만들어지지 않았습니다.');
  if(g>await readGroupCount(c))throw Error(c+'반에 '+g+'조가 아직 없습니다. 선생님께 조 추가를 요청하세요.');
  const memRef=db.ref(teamPath(c,g)+'/members');
  let mem=(await memRef.once('value')).val()||{};
  let mine=memberKeys.find(k=>mem[k]?.uid===user.uid);
  if(!mine){
    mine=memberKeys.slice(0,cap(c,g)).find(k=>!mem[k]);
    if(!mine)throw Error('이 조에는 이미 '+cap(c,g)+'명이 등록되어 있습니다. 반·조를 확인해 주세요.');
    const tx=await db.ref(teamPath(c,g)+'/members/'+mine).transaction(old=>old===null?{uid:user.uid,displayName:name,joinedAt:fb.database.ServerValue.TIMESTAMP}:undefined,()=>{},false);
    if(!tx.committed)throw Error('방금 다른 학생이 이 자리에 등록했습니다. 다시 시도해 주세요.');
  }else if(mem[mine].displayName!==name){ await db.ref(teamPath(c,g)+'/members/'+mine+'/displayName').set(name); }
  mem=(await memRef.once('value')).val()||{};
  if(mem[mine]?.uid!==user.uid)throw Error('조원 등록을 확인하지 못했습니다.');
  setTeam(c,g,mine,mem);
  try{localStorage.setItem(rememberKey(),JSON.stringify({c,g}))}catch(_){}
}
async function loginTeacher(){ await googlePopup('teacher'); mode='teacher'; team=null; emit(); }
function enterGuest(){ mode='guest'; team=null; emit(); }
function setTeam(c,g,s,mem){
  mode='student'; team={c,g}; slot=s; members=mem;
  if(evalRef&&evalCb)evalRef.off('value',evalCb);
  evalRef=db.ref(teamPath(c,g)+'/eval'); evalData=null;
  evalCb=snap=>{evalData=snap.val();emit()}; evalRef.on('value',evalCb);
  if(devRef&&devCb)devRef.off('value',devCb);
  devRef=db.ref(teamPath(c,g)+'/dev'); devData=undefined;   // undefined = 아직 서버 값을 받지 못함
  devCb=snap=>{devData=snap.val();emit()}; devRef.on('value',devCb);
  db.ref(teamPath(c,g)+'/members').on('value',snap=>{members=snap.val()||{};emit()});
  emit();
}
function leaveLocal(){ if(evalRef&&evalCb)evalRef.off('value',evalCb); evalRef=null;evalCb=null;evalData=null; if(devRef&&devCb)devRef.off('value',devCb); devRef=null;devCb=null;devData=null; if(team&&db)db.ref(teamPath(team.c,team.g)+'/members').off(); team=null;slot=null;members={}; if(mode!=='guest')mode='none'; }
async function logout(){
  if(mode==='guest'){mode='none';emit();return}
  try{localStorage.removeItem(rememberKey())}catch(_){}
  leaveLocal(); mode='none'; if(auth)await auth.signOut(); user=null; emit();
}

/* ---------- 형성평가(조 단위 서버 기록) ---------- */
// index.html이 쓰는 형태: {history:[{at,score,rank,ruleText,...}], lastAt(이 컴퓨터 시각)}
function evalState(){
  if(mode!=='student')return null;
  const d=evalData||{}, toLocal=t=>Number(t)-serverOffset;
  const history=Object.keys(d.history||{}).map(Number).sort((a,b)=>a-b).map(n=>{const h=d.history[n];
    let rule=null;try{rule=JSON.parse(h.rule)}catch(_){}
    return {at:toLocal(h.at),score:h.score,rank:rankLabel(h.score),rule,ruleText:rule?.text||'',stats:{caught:h.caught,missed:h.missed,falseFlag:h.falseFlag}};});
  return {history,count:Number(d.count)||0,lastAt:d.lastAt?toLocal(d.lastAt):0,best:d.best||null};
}
async function recordEval(r){
  if(mode!=='student'||!team)throw Error('조로 로그인해야 형성평가를 기록할 수 있습니다.');
  const SV=fb.database.ServerValue.TIMESTAMP;
  const entry={score:r.score,rank:r.rank,at:SV,by:user.uid,rule:JSON.stringify({...r.rule,text:r.ruleText}).slice(0,1500),
    caught:r.stats.caught,missed:r.stats.missed,falseFlag:r.stats.falseFlag};
  const nowLocal=Date.now()+serverOffset;
  const tx=await evalRef.transaction(old=>{
    const o=old||{}, n=(Number(o.count)||0)+1;
    if(n>EVAL_LIMIT)return;
    if(n>1&&(n-1)%EVAL_MAX===0&&o.lastAt&&nowLocal<Number(o.lastAt)+EVAL_COOLDOWN)return;   // 10회를 다 쓴 뒤 3분 대기 중 → 취소
    const next={...o,count:n,lastAt:SV,history:{...(o.history||{}),[n]:entry}};
    if(!o.best||Number(o.best.score)<r.score)next.best=entry;
    return next;
  },()=>{},false);
  if(!tx.committed)throw Error('10회를 모두 써서 3분 대기 중입니다(조원이 방금 도전했을 수 있어요).');
}

/* ---------- 엔트리 개발자모드(조 단위 서버 기록) ----------
 *  공개(현황판): aiglass-v1/public/.../g{조}/dev/{progress, semiBest, finalBest}
 *  비공개(조원·교사만): aiglass-v1/private/classes/c{반}/teams/g{조}/code  — 엔트리 프로젝트
 *  교사 본인 작업: aiglass-v1/private/teacherWork/{uid}/code
 */
const DEV_MISSIONS=8, MAX_PROJECT=1250000;   // 미션 01~FINAL(7개) + REAL FINAL
const popcount=m=>{let n=0;for(let i=0;i<7;i++)if(m&(1<<i))n++;return n};   // 현황판의 「미션 ○/7」(REAL FINAL은 따로 표시)
function devState(){
  if(mode!=='student')return null;
  const d=devData||{};
  return {mask:Number(d.progress?.mask)||0,progressAt:Number(d.progress?.updatedAt)||0,loaded:devData!==undefined,semiBest:d.semiBest||null,finalBest:d.finalBest||null,realBest:d.realBest||null};
}
async function saveDevProgress(mask){
  if(mode!=='student'||!team)return false;
  mask=Number(mask)|0; if(mask<0||mask>=(1<<DEV_MISSIONS))return false;
  const ref=db.ref(teamPath(team.c,team.g)+'/dev/progress');
  const tx=await ref.transaction(old=>{const prev=Number(old?.mask)||0,next=prev|mask;
    if(old&&next===prev)return; return {mask:next,updatedAt:fb.database.ServerValue.TIMESTAMP,by:user.uid};},()=>{},false);
  const saved=Number(tx.snapshot?.val()?.mask)||0;
  if((saved&mask)!==mask)throw Error('서버에 미션 진행이 저장되지 않았습니다');
  return true;
}
// kind: 'semi' | 'final' | 'real' — 더 높은 점수일 때만 기록(같은 점수는 먼저 받은 기록 유지)
async function recordDevScore(kind,r){
  if(mode!=='student'||!team)return {saved:false};
  if(kind!=='semi'&&kind!=='final'&&kind!=='real')throw Error('기록 종류 오류');
  const entry={score:r.score,rank:r.rank,n:kind==='real'?1:r.n,caught:r.stats.caught,missed:r.stats.missed,falseFlag:r.stats.falseFlag,
    rule:String(r.ruleText||'').slice(0,1500),by:user.uid,at:fb.database.ServerValue.TIMESTAMP};
  const ref=db.ref(teamPath(team.c,team.g)+'/dev/'+kind+'Best');
  const tx=await ref.transaction(old=>{ if(old&&Number(old.score)>=r.score)return; return entry; },()=>{},false);
  return {saved:tx.committed,best:tx.snapshot.val()};
}
function devCodePath(){
  if(!db||!user)return null;
  if(mode==='student'&&team)return `${PRIV}/classes/c${team.c}/teams/g${team.g}/code`;
  if(mode==='teacher'&&isTeacher(user))return `${PRIV}/teacherWork/${user.uid}/code`;
  return null;
}
function devScope(){ return mode==='student'&&team?`c${team.c}g${team.g}`:mode==='teacher'?'teacher':mode==='guest'?'guest':null; }
async function loadDevCode(){
  const p=devCodePath(); if(!p)return null;
  const v=(await db.ref(p).once('value')).val();
  if(!v||typeof v.payload!=='string')return null;
  const project=JSON.parse(v.payload);
  if(!project||!Array.isArray(project.objects))throw Error('서버에 저장된 엔트리 코드 형식이 올바르지 않습니다.');
  return {project,updatedAt:Number(v.updatedAt)-serverOffset,bytes:v.payload.length};
}
async function saveDevCode(encoded){
  const p=devCodePath(); if(!p)return false;
  if(typeof encoded!=='string'||!encoded.length)throw Error('저장할 코드가 없습니다.');
  if(encoded.length>MAX_PROJECT)throw Error('코드 용량이 1.25MB를 넘었습니다. 추가한 이미지를 줄여 주세요.');
  await db.ref(p).set({payload:encoded,updatedAt:fb.database.ServerValue.TIMESTAMP,updatedBy:user.uid});
  return true;
}

/* ---------- 현황판 ---------- */
let boardRef=null,boardCb=null,schoolGold=null;
const scoreOf=e=>e?.best?Number(e.best.score):null;
function entries(data,c){
  const out=[];
  for(let g=1;g<=(groupCounts[c]||GROUP_COUNT);g++){
    const d=data?.['g'+g]||{}, mem=d.members||{}, ev=d.eval||null;
    out.push({c,g,mem,ev,dev:d.dev||null,devPassed:popcount(Number(d.dev?.progress?.mask)||0),score:scoreOf(ev),bestAt:Number(ev?.best?.at)||Infinity,count:Number(ev?.count)||0,
      hasTeam:Object.values(mem).some(x=>x?.uid),mine:team?.c===c&&team?.g===g});
  }
  return out;
}
/* 순위 기준(네팔 홍수 현황판과 같은 방식, REAL FINAL 추가):
 *  REAL FINAL 점수 → FINAL 점수 → SEMI FINAL 점수 → 엔트리 미션 진행 수 → 형성평가 점수
 *  모두 같으면 마지막으로 비교한 기록을 먼저 세운 조가 앞(같은 시각이면 반·조 순) */
const bestScore=b=>b&&Number.isFinite(Number(b.score))?Number(b.score):null;
const bestTime=b=>Number(b?.at)||Infinity;
function rankKey(e){
  return [bestScore(e.dev?.realBest),bestScore(e.dev?.finalBest),bestScore(e.dev?.semiBest),e.devPassed||null,e.score];
}
function rankTimes(e){ return [bestTime(e.dev?.realBest),bestTime(e.dev?.finalBest),bestTime(e.dev?.semiBest),Number(e.dev?.progress?.updatedAt)||Infinity,e.bestAt]; }
const isRanked=e=>rankKey(e).some(v=>v!==null);
function rankCmp(a,b){
  const ka=rankKey(a),kb=rankKey(b),ta=rankTimes(a),tb=rankTimes(b);
  for(let i=0;i<ka.length;i++){
    const x=ka[i]??-1,y=kb[i]??-1;
    if(x!==y)return y-x;
    if(ka[i]!==null&&ta[i]!==tb[i])return ta[i]-tb[i];
  }
  return (a.c-b.c)||(a.g-b.g);
}
const rankLabel=s=>s>=98?'LEGEND':s>=90?'S':s>=80?'A':s>=65?'B':s>=50?'C':'D';
// 교사용: 누가 기록을 남겼는지(조원이 아니면 따로 표시)
const STAGES=['처음부터(0단계)','미션 01까지','미션 02까지','미션 03까지','미션 04까지','SEMI FINAL까지','미션 06까지','FINAL까지','REAL FINAL까지'];
function whoOf(e,uid){
  if(!uid)return '기록 없음';
  const m=Object.values(e.mem||{}).find(x=>x?.uid===uid);
  return m?esc(m.displayName||'조원'):`<b style="color:#ff9aa5">조원이 아닌 계정(${esc(String(uid).slice(0,6))}…)</b>`;
}
const when=t=>Number.isFinite(Number(t))&&Number(t)>0?new Date(Number(t)).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
function devTrace(e){
  const d=e.dev||{},rows=[];
  if(d.progress)rows.push(`진행 저장: ${whoOf(e,d.progress.by)} ${when(d.progress.updatedAt)}`);
  [['semiBest','SEMI'],['finalBest','FINAL'],['realBest','REAL']].forEach(([k,l])=>{if(d[k])rows.push(`${l}: ${whoOf(e,d[k].by)} ${when(d[k].at)}`)});
  return rows.length?`<div class="cb-trace">🔎 ${rows.join(' · ')}</div>`:'';
}
function stageOf(mask){let k=0;while(k<8&&(mask&(1<<k)))k++;return k;}
const devScoreHTML=b=>b&&Number.isFinite(Number(b.score))?`<b class="${b.rank==='LEGEND'?'cb-legend':''}">${esc(b.rank)}</b> ${Number(b.score)}점`:'<span class="muted">-</span>';
function card(e,gold,place){
  const teacher=mode==='teacher';
  const names=memberKeys.slice(0,cap(e.c,e.g)).map((k,i)=>{const m=e.mem[k],label=m?.displayName||`${i+1}번 조원 미등록`;
    return teacher&&m?.uid?`<span class="cb-mem">${esc(label)} <button class="cb-del" data-c="${e.c}" data-g="${e.g}" data-s="${k}">등록 삭제</button></span>`:`<span class="cb-mem">${esc(label)}</span>`}).join(' · ');
  const lbl=e.score===null?'':rankLabel(e.score);
  return `<article class="cb-card ${e.mine?'mine':''}">
    <div class="cb-head"><span>${e.g===gold?'<span class="cb-medal" title="반 1위">1</span>':place?`<span class="cb-place" title="반 순위">${place}위</span>`:''}${schoolGold&&schoolGold.c===e.c&&schoolGold.g===e.g?'<span title="전교 1등">🏆</span>':''}${e.g}조 ${e.mine?'(우리 조)':''}</span>
      <span class="cb-count" title="형성평가 도전 횟수">${e.count}회 도전</span></div>
    <div class="cb-names">${names}</div>
    <div class="cb-score">📈 형성평가 최고: ${e.score===null?'<span class="muted">미응시</span>':`<b class="${lbl==='LEGEND'?'cb-legend':''}">${lbl}</b> · ${e.score}점`}</div>
    <div class="cb-score cb-dev">🧩 엔트리: 미션 ${e.devPassed}/7 · SEMI ${devScoreHTML(e.dev?.semiBest)} · FINAL ${devScoreHTML(e.dev?.finalBest)}${e.dev?.realBest?` · 💀 REAL ${devScoreHTML(e.dev.realBest)}`:''}</div>
    ${teacher&&e.count>0?`<button class="cb-reset" data-c="${e.c}" data-g="${e.g}">형성평가 초기화</button>`:''}
    ${teacher?devTrace(e):''}
    ${teacher&&e.hasTeam?`<div class="cb-stage">엔트리 진행 설정 <select class="cb-stage-sel" data-c="${e.c}" data-g="${e.g}">${STAGES.map((l,i)=>`<option value="${i}" ${i===stageOf(Number(e.dev?.progress?.mask)||0)?'selected':''}>${l}</option>`).join('')}</select> <button class="cb-reset cb-stage-set" data-c="${e.c}" data-g="${e.g}">적용</button></div>`:''}
    ${teacher&&e.dev?`<button class="cb-reset cb-devreset" data-c="${e.c}" data-g="${e.g}">엔트리 기록 초기화</button>`:''}
  </article>`;
}
/* 전교 1등: 현황판이 열려 있는 동안 모든 반을 실시간으로 지켜보고, 점수가 바뀔 때마다 다시 계산
 * (모든 반을 다 읽기 전이나 읽지 못한 반이 있으면 잘못된 1등을 보이지 않도록 비워 둠) */
let schoolWatch=[],schoolData={},schoolRun=0,boardLast=null;
function unwatchSchool(){ schoolRun++; schoolWatch.forEach(([r,cb])=>r.off('value',cb)); schoolWatch=[]; schoolData={}; schoolGold=null; }
function pickSchoolGold(){
  const all=[];
  for(let c=1;c<=classCount;c++){ if(!(c in schoolData))return null; all.push(...entries(schoolData[c],c)); }
  return all.filter(isRanked).sort(rankCmp)[0]||null;
}
function goldText(e){
  const by=[['💀 REAL FINAL',bestScore(e.dev?.realBest)],['FINAL',bestScore(e.dev?.finalBest)],['SEMI FINAL',bestScore(e.dev?.semiBest)]].find(x=>x[1]!==null);
  return `🏆 전교 1등: ${e.c}반 ${e.g}조 (${by?`${by[0]} ${by[1]}점`:e.devPassed?`엔트리 미션 ${e.devPassed}/7`:`형성평가 ${e.score}점`})`;
}
async function watchSchool(){
  unwatchSchool(); const run=schoolRun;
  await Promise.all(Array.from({length:classCount},(_,i)=>readGroupCount(i+1)));
  if(run!==schoolRun)return;
  for(let c=1;c<=classCount;c++){
    const r=db.ref(`${ROOT}/classes/c${c}/teams`), cb=v=>{schoolData[c]=v.val()||{}; schoolGold=pickSchoolGold(); if(boardLast)renderBoard(...boardLast);};
    schoolWatch.push([r,cb]); r.on('value',cb,()=>{delete schoolData[c]; schoolGold=null; if(boardLast)renderBoard(...boardLast);});
  }
}
function renderBoard(data,c){
  boardLast=[data,c];
  const list=entries(data,c), ranked=list.filter(isRanked).sort(rankCmp), gold=ranked[0]?.g??null;
  const place=new Map(ranked.map((e,i)=>[e.g,i+1]));
  $('cbGrid').innerHTML=list.map(e=>card(e,gold,place.get(e.g))).join('');
  $('cbSummary').textContent=`${schoolGold?goldText(schoolGold)+' · ':''}${c}반 · 순위 ${ranked.length}개 조 / ${list.filter(e=>e.hasTeam).length}개 조 등록 · 순위 기준: 💀 REAL FINAL → FINAL → SEMI FINAL → 엔트리 미션 진행 → 형성평가`;
}
async function openBoard(){
  if(!db||(mode!=='student'&&mode!=='teacher'))return;
  await readClassCount();
  const sel=$('cbClass'); sel.innerHTML=Array.from({length:classCount},(_,i)=>`<option value="${i+1}">${i+1}반</option>`).join('');
  sel.value=String(team?.c||1); $('cbAdmin').hidden=mode!=='teacher';
  $('classBoard').hidden=false; boardLast=null; watchSchool(); loadBoard();
}
async function loadBoard(){
  const c=Number($('cbClass').value); if(boardRef&&boardCb)boardRef.off('value',boardCb);
  await readGroupCount(c); $('cbMsg').textContent='';
  boardRef=db.ref(`${ROOT}/classes/c${c}/teams`); boardCb=s=>renderBoard(s.val()||{},c);
  boardRef.on('value',boardCb,err=>{$('cbMsg').textContent='현황판을 불러오지 못했습니다: '+err.message});
}
function closeBoard(){ if(boardRef&&boardCb)boardRef.off('value',boardCb); boardRef=null; boardLast=null; unwatchSchool(); $('classBoard').hidden=true; }
async function teacherAction(fn,msg){ try{await fn();if(msg)$('cbMsg').textContent='✓ '+msg}catch(e){$('cbMsg').textContent='⚠ '+(e.code||e.message||e)} }
function wireBoard(){
  $('cbClass').addEventListener('change',loadBoard);
  $('cbClose').addEventListener('click',closeBoard);
  $('cbAddClass').addEventListener('click',()=>{ if(classCount>=MAX_CLASS_COUNT||!confirm((classCount+1)+'반을 추가할까요?'))return;
    teacherAction(async()=>{await db.ref(ROOT+'/settings/classCount').set(classCount+1);await openBoard()},'반을 추가했습니다'); });
  $('cbAddGroup').addEventListener('click',()=>{ const c=Number($('cbClass').value), n=groupCounts[c]||GROUP_COUNT; if(n>=MAX_GROUP_COUNT||!confirm(c+'반에 '+(n+1)+'조를 추가할까요?'))return;
    teacherAction(async()=>{await db.ref(`${ROOT}/classes/c${c}/settings/groupCount`).set(n+1);groupCounts[c]=n+1;loadBoard()},c+'반 '+(n+1)+'조를 추가했습니다'); });
  // 반 전체: 등록된 조 중 지정 단계보다 낮은 조만 그 단계까지 열어 줌(높은 조·점수는 그대로)
  $('cbClassStage').innerHTML=STAGES.map((l,i)=>i?`<option value="${i}">${l}</option>`:'').join('');
  $('cbClassStageSet').addEventListener('click',async()=>{
    const c=Number($('cbClass').value), k=Number($('cbClassStage').value);
    if(!confirm(`${c}반의 등록된 모든 조를 최소 「${STAGES[k]}」 통과 상태로 맞출까요?\n이미 더 진행한 조와 점수는 그대로 둡니다.`))return;
    teacherAction(async()=>{
      const v=(await db.ref(`${ROOT}/classes/c${c}/teams`).once('value')).val()||{}; let n=0;
      for(const e of entries(v,c)){ if(!e.hasTeam)continue; const m=Number(e.dev?.progress?.mask)||0, need=(1<<k)-1;
        if((m&need)===need)continue;
        await db.ref(teamPath(c,e.g)+'/dev/progress').set({mask:m|need,updatedAt:fb.database.ServerValue.TIMESTAMP,by:user.uid}); n++; }
      $('cbMsg').textContent=`✓ ${c}반 ${n}개 조를 「${STAGES[k]}」 이상으로 맞췄습니다`;
    },'');
  });
  $('cbGrid').addEventListener('click',e=>{
    const del=e.target.closest('.cb-del'), devReset=e.target.closest('.cb-devreset'), reset=devReset?null:e.target.closest('.cb-reset');
    const stageSet=e.target.closest('.cb-stage-set');
    if(stageSet){ const {c,g}=stageSet.dataset; const sel=stageSet.parentElement.querySelector('.cb-stage-sel'); const k=Number(sel.value);
      if(!confirm(`${c}반 ${g}조의 엔트리 진행을 「${STAGES[k]}」(으)로 맞출까요?\n그 뒤 단계의 미션 통과 기록과 점수(SEMI·FINAL·REAL)는 지워집니다. 학생 코드는 그대로입니다.`))return;
      const upd={};
      upd['dev/progress']=k?{mask:(1<<k)-1,updatedAt:fb.database.ServerValue.TIMESTAMP,by:user.uid}:null;
      if(k<5)upd['dev/semiBest']=null; if(k<7)upd['dev/finalBest']=null; if(k<8)upd['dev/realBest']=null;
      teacherAction(()=>db.ref(teamPath(c,g)).update(upd),`${c}반 ${g}조 엔트리 진행을 「${STAGES[k]}」(으)로 맞췄습니다`); return; }
    if(devReset){ const {c,g}=devReset.dataset; if(!confirm(`${c}반 ${g}조의 엔트리 개발자모드 기록(미션 진행·SEMI·FINAL·REAL FINAL 최고 점수)을 지울까요?\n학생이 만든 엔트리 코드는 지워지지 않습니다.`))return;
      teacherAction(()=>db.ref(teamPath(c,g)+'/dev').remove(),`${c}반 ${g}조 엔트리 기록을 초기화했습니다`); return; }
    if(del){ const {c,g,s}=del.dataset; if(!confirm(`${c}반 ${g}조의 이 학생 등록을 삭제할까요?\n(형성평가 기록은 지워지지 않습니다)`))return;
      teacherAction(()=>db.ref(teamPath(c,g)+'/members/'+s).remove(),'등록을 삭제했습니다'); }
    if(reset){ const {c,g}=reset.dataset; if(!confirm(`${c}반 ${g}조의 형성평가 기록(최고 점수·사용 횟수·도전 기록)을 모두 지울까요?\n되돌릴 수 없습니다.`))return;
      teacherAction(()=>db.ref(teamPath(c,g)+'/eval').remove(),`${c}반 ${g}조 형성평가를 초기화했습니다`); }
  });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wireBoard); else wireBoard();

/* ---------- 공개 API ---------- */
global.AIG_CLASS={
  ready, on:f=>{listeners.add(f);return()=>listeners.delete(f)},
  info:()=>({mode,initError,configured:!!db,user:user?{email:user.email,name:user.displayName}:null,team,
    memberNames:team?memberKeys.slice(0,cap(team.c,team.g)).map((k,i)=>members[k]?.displayName||`${i+1}번 미등록`):[],
    isStudentAccount:isStudent(user),isTeacherAccount:isTeacher(user),schoolDomain}),
  readClassCount,readGroupCount,cap,loginStudent,loginTeacher,enterGuest,logout,evalState,recordEval,openBoard,closeBoard,
  devState,saveDevProgress,recordDevScore,loadDevCode,saveDevCode,devScope,
  EVAL_MAX,EVAL_COOLDOWN
};
})(window);

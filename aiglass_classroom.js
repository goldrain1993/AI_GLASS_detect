/* =========================================================================
 * AI안경 탐지 연구소 · 학급 로그인과 현황판 (네팔 홍수 연구소 방식)
 *  - 학생: 학교 Google 계정(@schoolDomain) + 반·조·이름 → 조의 자리(student1~3)를 원자적으로 등록
 *  - 교사: 등록된 교사 Google 계정 → 현황판 관리(반·조 추가, 조원 등록 삭제, 형성평가 초기화)
 *  - 게스트: 로그인 없이 체험(기록은 이 브라우저에만)
 *  - 형성평가: 조 단위로 서버에 기록. 10회 제한·3분 대기는 Firebase 보안 규칙이 서버 시각으로 검사
 *  - 저장 경로: aiglass-v1/public/... (새 Firebase 프로젝트, 네팔과 완전히 분리)
 * ========================================================================= */
(function(global){
'use strict';
const ROOT='aiglass-v1/public';
const CLASS_COUNT=11,MAX_CLASS_COUNT=20,GROUP_COUNT=15,MAX_GROUP_COUNT=30,MAX_NAME=18;
const TRIPLE_GROUPS=new Set(['1-13','2-2','3-15','5-2','7-6','8-2','9-1','10-4','11-6']); // 네팔과 같은 3인조
const memberKeys=['student1','student2','student3'];
const EVAL_MAX=10,EVAL_COOLDOWN=180000;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cleanName=s=>String(s||'').replace(/\s+/g,' ').trim().slice(0,MAX_NAME);
const cap=(c,g)=>TRIPLE_GROUPS.has(c+'-'+g)?3:2;

let fb=null,db=null,auth=null,user=null,initError='',teacherEmail='',schoolDomain='';
let mode='none';          // none | guest | student | teacher
let team=null,slot=null,members={};
let evalData=null,evalRef=null,evalCb=null,serverOffset=0;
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
    await auth.setPersistence(fb.auth.Auth.Persistence.LOCAL);
    db.ref('.info/serverTimeOffset').on('value',s=>{serverOffset=Number(s.val())||0});
    await new Promise(r=>{const off=auth.onAuthStateChanged(u=>{user=u;off();r()},()=>r())});
    auth.onAuthStateChanged(u=>{user=u;if(!u&&mode!=='guest'){leaveLocal();}emit()});
    await resume();
  }catch(e){initError=String(e.message||e);console.warn('[AIG] 학급 기능:',initError)}
  finally{emit()}
}
const ready=init();

// 새로고침해도 같은 계정이면 마지막 조로 자동 복귀(조원 등록이 그대로 있을 때만)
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
  db.ref(teamPath(c,g)+'/members').on('value',snap=>{members=snap.val()||{};emit()});
  emit();
}
function leaveLocal(){ if(evalRef&&evalCb)evalRef.off('value',evalCb); evalRef=null;evalCb=null;evalData=null; if(team&&db)db.ref(teamPath(team.c,team.g)+'/members').off(); team=null;slot=null;members={}; if(mode!=='guest')mode='none'; }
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
    return {at:toLocal(h.at),score:h.score,rank:h.rank,rule,ruleText:rule?.text||'',stats:{caught:h.caught,missed:h.missed,falseFlag:h.falseFlag}};});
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
    if(n>EVAL_MAX)return;                                         // 10회 초과 → 취소
    if(o.lastAt&&nowLocal<Number(o.lastAt)+EVAL_COOLDOWN)return;   // 3분 대기 중 → 취소
    const next={...o,count:n,lastAt:SV,history:{...(o.history||{}),[n]:entry}};
    if(!o.best||Number(o.best.score)<r.score)next.best=entry;
    return next;
  },()=>{},false);
  if(!tx.committed)throw Error('도전 횟수를 모두 썼거나, 조원이 방금 도전해서 3분 대기 중입니다.');
}

/* ---------- 현황판 ---------- */
let boardRef=null,boardCb=null,schoolGold=null;
const scoreOf=e=>e?.best?Number(e.best.score):null;
function entries(data,c){
  const out=[];
  for(let g=1;g<=(groupCounts[c]||GROUP_COUNT);g++){
    const d=data?.['g'+g]||{}, mem=d.members||{}, ev=d.eval||null;
    out.push({c,g,mem,ev,score:scoreOf(ev),bestAt:Number(ev?.best?.at)||Infinity,count:Number(ev?.count)||0,
      hasTeam:Object.values(mem).some(x=>x?.uid),mine:team?.c===c&&team?.g===g});
  }
  return out;
}
const rankCmp=(a,b)=>((b.score??-1)-(a.score??-1))||(a.bestAt-b.bestAt)||(a.c-b.c)||(a.g-b.g);
const rankLabel=s=>s>=97?'LEGEND':s>=90?'S':s>=80?'A':s>=65?'B':s>=50?'C':'D';
function card(e,gold){
  const teacher=mode==='teacher', canSeeDesign=teacher||e.mine;
  const names=memberKeys.slice(0,cap(e.c,e.g)).map((k,i)=>{const m=e.mem[k],label=m?.displayName||`${i+1}번 조원 미등록`;
    return teacher&&m?.uid?`<span class="cb-mem">${esc(label)} <button class="cb-del" data-c="${e.c}" data-g="${e.g}" data-s="${k}">등록 삭제</button></span>`:`<span class="cb-mem">${esc(label)}</span>`}).join(' · ');
  let rule=null;try{rule=JSON.parse(e.ev?.best?.rule||'null')}catch(_){}
  const lbl=e.score===null?'':rankLabel(e.score);
  return `<article class="cb-card ${e.mine?'mine':''}">
    <div class="cb-head"><span>${e.g===gold?'<span class="cb-medal" title="반 1위">1</span>':''}${schoolGold&&schoolGold.c===e.c&&schoolGold.g===e.g?'<span title="전체 1위">🏆</span>':''}${e.g}조 ${e.mine?'(우리 조)':''}</span>
      <span class="cb-count" title="형성평가 사용 횟수">${e.count}/${EVAL_MAX}회</span></div>
    <div class="cb-names">${names}</div>
    <div class="cb-score">📈 형성평가 최고: ${e.score===null?'<span class="muted">미응시</span>':`<b class="${lbl==='LEGEND'?'cb-legend':''}">${lbl}</b> · ${e.score}점`}</div>
    ${e.score!==null?(canSeeDesign?`<div class="cb-design">설계: ${rule?.text||'-'}</div>`:'<div class="cb-design muted">설계는 해당 조와 교사만 볼 수 있어요</div>'):''}
    ${teacher&&e.count>0?`<button class="cb-reset" data-c="${e.c}" data-g="${e.g}">형성평가 초기화</button>`:''}
  </article>`;
}
async function refreshSchoolGold(){
  try{ const n=await readClassCount(); const all=[];
    for(let c=1;c<=n;c++){ await readGroupCount(c); const v=(await db.ref(`${ROOT}/classes/c${c}/teams`).once('value')).val()||{}; all.push(...entries(v,c)); }
    const w=all.filter(e=>e.score!==null).sort(rankCmp)[0]; schoolGold=w?{c:w.c,g:w.g}:null;
  }catch(e){schoolGold=null}
}
function renderBoard(data,c){
  const list=entries(data,c), ranked=list.filter(e=>e.score!==null).sort(rankCmp), gold=ranked[0]?.g??null;
  $('cbGrid').innerHTML=list.map(e=>card(e,gold)).join('');
  $('cbSummary').textContent=`${c}반 · 형성평가 응시 ${ranked.length}개 조 / ${list.filter(e=>e.hasTeam).length}개 조 등록`;
}
async function openBoard(){
  if(!db||(mode!=='student'&&mode!=='teacher'))return;
  await readClassCount();
  const sel=$('cbClass'); sel.innerHTML=Array.from({length:classCount},(_,i)=>`<option value="${i+1}">${i+1}반</option>`).join('');
  sel.value=String(team?.c||1); $('cbAdmin').hidden=mode!=='teacher';
  $('classBoard').hidden=false; await refreshSchoolGold(); loadBoard();
}
async function loadBoard(){
  const c=Number($('cbClass').value); if(boardRef&&boardCb)boardRef.off('value',boardCb);
  await readGroupCount(c); $('cbMsg').textContent='';
  boardRef=db.ref(`${ROOT}/classes/c${c}/teams`); boardCb=s=>renderBoard(s.val()||{},c);
  boardRef.on('value',boardCb,err=>{$('cbMsg').textContent='현황판을 불러오지 못했습니다: '+err.message});
}
function closeBoard(){ if(boardRef&&boardCb)boardRef.off('value',boardCb); boardRef=null; $('classBoard').hidden=true; }
async function teacherAction(fn,msg){ try{await fn();$('cbMsg').textContent='✓ '+msg}catch(e){$('cbMsg').textContent='⚠ '+(e.code||e.message||e)} }
function wireBoard(){
  $('cbClass').addEventListener('change',loadBoard);
  $('cbClose').addEventListener('click',closeBoard);
  $('cbAddClass').addEventListener('click',()=>{ if(classCount>=MAX_CLASS_COUNT||!confirm((classCount+1)+'반을 추가할까요?'))return;
    teacherAction(async()=>{await db.ref(ROOT+'/settings/classCount').set(classCount+1);await openBoard()},'반을 추가했습니다'); });
  $('cbAddGroup').addEventListener('click',()=>{ const c=Number($('cbClass').value), n=groupCounts[c]||GROUP_COUNT; if(n>=MAX_GROUP_COUNT||!confirm(c+'반에 '+(n+1)+'조를 추가할까요?'))return;
    teacherAction(async()=>{await db.ref(`${ROOT}/classes/c${c}/settings/groupCount`).set(n+1);groupCounts[c]=n+1;loadBoard()},c+'반 '+(n+1)+'조를 추가했습니다'); });
  $('cbGrid').addEventListener('click',e=>{
    const del=e.target.closest('.cb-del'), reset=e.target.closest('.cb-reset');
    if(del){ const {c,g,s}=del.dataset; if(!confirm(`${c}반 ${g}조의 이 학생 등록을 삭제할까요?\n(형성평가 기록은 지워지지 않습니다)`))return;
      teacherAction(()=>db.ref(teamPath(c,g)+'/members/'+s).remove(),'등록을 삭제했습니다'); }
    if(reset){ const {c,g}=reset.dataset; if(!confirm(`${c}반 ${g}조의 형성평가 기록(최고 점수·사용 횟수·도전 기록)을 모두 지우고 10회를 다시 줄까요?\n되돌릴 수 없습니다.`))return;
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
  EVAL_MAX,EVAL_COOLDOWN
};
})(window);

/* AI안경 탐지 연구소 · Firebase 설정 (네팔 홍수와 별도의 새 프로젝트)
 * Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹)의 firebaseConfig 값을 붙여 넣으세요.
 * 이 값들은 공개되어도 되는 웹 앱 식별값이며, 데이터 보호는 보안 규칙(firebase.rules.json)이 담당합니다.
 * 값이 비어 있으면 로그인 없이 게스트 모드로만 동작합니다. */
window.AIGLASS_FIREBASE_CONFIG = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "YOUR_PROJECT",
  appId: "YOUR_APP_ID",
  schoolDomain: "psinjung.ms.kr",          // 학생 계정 도메인
  teacherEmail: "goldrain1993@gmail.com"   // 교사 계정(현황판 관리)
};

/* AI안경 탐지 연구소 · Firebase 설정
 * 네팔 홍수 연구소와 같은 Firebase 프로젝트(nepal-entry-classroom)를 함께 씁니다.
 * 데이터는 'aiglass-v1/' 아래에만 저장되어 네팔 데이터('nepal-v27/')와 섞이지 않습니다.
 * 보안 규칙은 firebase.rules.combined.json(네팔 규칙 + AI안경 규칙)을 게시해야 합니다.
 * 이 값들은 공개되어도 되는 웹 앱 식별값이며, 데이터 보호는 보안 규칙이 담당합니다. */
window.AIGLASS_FIREBASE_CONFIG = {
  apiKey: "AIzaSyBsp54dip3e9MNs6ZWaAxmnb9tCkzGb0X8",
  authDomain: "nepal-entry-classroom.firebaseapp.com",
  databaseURL: "https://nepal-entry-classroom-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "nepal-entry-classroom",
  appId: "1:200958663908:web:b2d566d0b94f1e088e60f1",
  schoolDomain: "psinjung.ms.kr",          // 학생 계정 도메인
  teacherEmail: "goldrain1993@gmail.com"   // 교사 계정(현황판 관리)
};

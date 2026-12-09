# AI안경 탐지 연구소

AI안경 시험 부정행위를 소재로 한 중학교 정보 수업용 웹앱입니다. 학생은 AI CCTV 시스템의 설계자가 되어 AI 카메라 분석값 4가지(렌즈 반사광·안경테 온도·안경다리 터치·시선 고정 시간)의 기준과 판단 조건을 정하고, 시뮬레이션·데이터뱅크·3D 리플레이·형성평가로 설계를 검증합니다.

- `index.html` : 웹앱 전체(한 파일)
- `aiglass_classroom.js` : 학교 Google 로그인(반·조·이름), 조별 형성평가 서버 기록, 현황판, 교사 관리
- `aiglass_firebase_config.js` : Firebase 웹 앱 설정 — 네팔 홍수 연구소와 같은 프로젝트(nepal-entry-classroom)를 함께 사용
- `firebase.rules.combined.json` : 네팔 규칙(`nepal-v27`, 변경 없음) + AI안경 규칙(`aiglass-v1`)을 합친 Realtime Database 보안 규칙. 한 데이터베이스에는 규칙 파일이 하나뿐이므로 반드시 이 합친 파일을 게시해야 네팔이 그대로 동작합니다.
- `vendor/three/` : 3D 라이브러리 three.js r160 (MIT, 학교망에서 외부 CDN이 막혀도 동작하도록 저장소에 포함)

GitHub Pages(https)에서 열어야 3D가 동작합니다. 파일을 더블클릭해 열면 브라우저 보안 정책 때문에 3D 라이브러리를 불러오지 못합니다.

※ 모든 수치는 교육용 가상 데이터입니다. 학생(조 로그인)의 형성평가 기록은 Firebase `aiglass-v1/public/classes/c{반}/teams/g{조}/eval`에 조 단위로 저장되고, 10회를 다 쓸 때마다 3분 대기를 보안 규칙이 서버 시각으로 검사합니다. 게스트·교사의 기록은 각 브라우저(localStorage)에만 남습니다.

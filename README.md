# 피아노톡 (PianoTok) 🎹

초등학교 3학년 아이가 **도레미 기초부터 양손 합주(중급)**까지 혼자서도 즐겁게 피아노를 익힐 수 있는 원 패키지 피아노 연습 앱입니다.  
하나의 초경량 코어(`web/`)로 **Apple PWA(아이패드·아이폰·맥)**, **Android 네이티브 `.apk`**, **Windows 네이티브 `.exe` (Tauri v2)**를 모두 제공합니다.

## 주요 기능
- **화면 중앙 오선보 악보 + 하단 멀티터치 피아노 건반**: 따라치기(기다림 모드), 박자 연습(4박자 카운트인), 들어보기 모드 지원
- **4단계 기초 → 중급 커리큘럼**: 인터랙티브 기초 레슨 4개 + 저작권 안전 기본 수록곡 26곡 (전래 동요 · 한국 민요 · 클래식 명곡 · 오리지널 4코드 팝 연습곡)
- **오프라인 한글 폰트 내장**: 배민 주아체(`Jua`) + 고운돋움(`Gowun Dodum`)
- **우리 집 노래함 (로컬 비공개 전용)**: MIDI(`.mid`) 파일 가져오기 + 한글 계이름 입력기 + `.pianotok.json` 기기 간 백업/이동
- **놀이 & 동기부여**: 자유 피아노(피아노·오르골·일렉 + 녹음/재생), 계이름 반짝 퀴즈, 매일 연습 도장판

## 플랫폼별 실행·빌드 방법

### 1. 웹 / Apple (아이패드·아이폰·맥 PWA)
```bash
cd web
npm install
npm run dev       # 로컬 미리보기
npm run build     # web/dist/ 정적 PWA 생성
```
- `web/dist/`를 HTTPS 정적 호스팅(예: GitHub Pages)에 올린 뒤, 아이패드/아이폰 Safari에서 **공유 → 홈 화면에 추가**를 누르면 오프라인 앱처럼 실행됩니다.

### 2. Android (`.apk`)
```bash
./scripts/build-android.sh
# 결과물: dist-packages/PianoTok-android.apk
```
- 로컬 개인용 비공개 노래(`private-songs/*.json`)까지 함께 묶으려면:
  ```bash
  PIANOTOK_INCLUDE_PRIVATE=1 ./scripts/build-android.sh
  ```

### 3. Windows (`.exe`)
- Windows PC에서 `scripts\build-windows.bat` 실행 (Rust + `cargo install tauri-cli` 필요), 또는 GitHub Actions(`.github/workflows/build-release.yml`)에서 자동 빌드된 `pianotok-windows-exe` 아티팩트를 다운로드해 설치합니다.

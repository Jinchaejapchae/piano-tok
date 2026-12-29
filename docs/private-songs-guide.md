# 비공개 로컬 노래함 (`private-songs/`) 사용 안내

`private-songs/` 폴더는 `.gitignore`에 등록되어 있어 공개 GitHub 저장소나 공개 Apple PWA 빌드(`web/dist/`)에 **절대 올라가지 않습니다.**

## 사용 방법

1. **앱 안에서 추가하기 (아이패드·안드로이드·윈도우 공통, 가장 쉬움)**
   - 피아노톡 상단 메뉴의 **`우리 집 노래함`** 탭으로 이동합니다.
   - **MIDI(`.mid`) 파일 가져오기** 또는 **한글 계이름 입력기**로 아이가 좋아하는 노래를 추가하면, 해당 기기의 로컬 저장소에만 안전하게 저장됩니다.
   - 다른 기기(예: 아이패드 ↔ 안드로이드 태블릿)로 옮길 때는 `노래 백업(.pianotok.json)` 파일로 내보낸 뒤 가져오기 하면 됩니다.

2. **로컬 Android APK / Windows EXE 빌드 시 미리 묶어 넣기 (선택)**
   - 이 폴더(`private-songs/`) 안에 `.pianotok.json` 형식의 JSON 파일을 넣어둡니다.
   - 로컬에서 빌드할 때만 명시적으로 `PIANOTOK_INCLUDE_PRIVATE=1` 플래그를 켜서 빌드합니다:
     ```bash
     PIANOTOK_INCLUDE_PRIVATE=1 ./scripts/build-android.sh
     ```
   - 플래그 없이 기본 빌드하면 `private-songs/`는 완전히 제외됩니다.

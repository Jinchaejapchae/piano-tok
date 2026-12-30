/**
 * 피아노톡 (PianoTok) — 구글 드라이브 비공개 동기화 브릿지 (Google Apps Script)
 *
 * 사용법:
 * 1. https://script.google.com 에서 새 프로젝트 생성 후 이 코드를 붙여넣으세요.
 * 2. 아래 MIDI_FOLDER_ID, FAMILY_SECRET(원하는 비밀번호)을 설정하세요.
 * 3. [배포] -> [새 배포] -> 유형: [웹 앱] ->
 *    다음 사용자 권한으로 실행: [나] / 액세스 권한이 있는 사용자: [모든 사용자]
 *    (실제 파일 접근은 아래 FAMILY_SECRET 비밀코드로 보호되며, 드라이브 폴더는 비공개 유지!)
 * 4. 발급된 웹 앱 URL과 비밀코드를 피아노톡 앱의 [우리 집 노래함]에 입력하면 끝!
 */

var MIDI_FOLDER_ID = '여기에_MIDI_폴더_ID_입력'; // 예: 1RIb8wXsGiIWXr5yb2iQBuaZInFHke5ce
var FAMILY_SECRET = '여기에_우리집_비밀코드_입력'; // 예: piano2026 (원하는 암호로 변경!)

// 선택: 새 버전 앱을 드라이브에 올렸을 때 버전 번호와 다운로드 링크를 적어두면 앱에 업데이트 알림이 뜹니다.
var LATEST_APP_VERSION = '2.1.0';
var APK_DOWNLOAD_URL = '';     // 예: https://drive.google.com/file/d/<APK_ID>/view
var WINDOWS_DOWNLOAD_URL = ''; // 예: https://drive.google.com/file/d/<EXE_ID>/view

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifySecret(secret) {
  return FAMILY_SECRET && secret === FAMILY_SECRET;
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (!verifySecret(params.secret || '')) {
    return jsonOut({ ok: false, error: '우리 집 비밀코드가 일치하지 않아요.' });
  }

  var action = params.action || 'manifest';
  try {
    var folder = DriveApp.getFolderById(MIDI_FOLDER_ID);

    if (action === 'manifest') {
      var iter = folder.getFiles();
      var files = [];
      while (iter.hasNext()) {
        var f = iter.next();
        if (f.isTrashed()) continue;
        var name = f.getName();
        if (!/\.(mid|midi|json)$/i.test(name)) continue;
        files.push({
          id: f.getId(),
          name: name,
          mimeType: f.getMimeType(),
          updatedAt: f.getLastUpdated().toISOString(),
          size: f.getSize(),
        });
      }
      files.sort(function (a, b) { return a.name.localeCompare(b.name); });
      return jsonOut({
        ok: true,
        version: LATEST_APP_VERSION,
        apkUrl: APK_DOWNLOAD_URL || undefined,
        windowsUrl: WINDOWS_DOWNLOAD_URL || undefined,
        files: files,
      });
    }

    if (action === 'file') {
      var fileId = params.id;
      if (!fileId) return jsonOut({ ok: false, error: '파일 ID가 필요해요.' });
      var file = DriveApp.getFileById(fileId);
      // Verify file belongs to the configured MIDI folder
      var parents = file.getParents();
      var allowed = false;
      while (parents.hasNext()) {
        if (parents.next().getId() === MIDI_FOLDER_ID) {
          allowed = true;
          break;
        }
      }
      if (!allowed) {
        return jsonOut({ ok: false, error: '허용된 MIDI 폴더의 파일만 읽을 수 있어요.' });
      }
      var bytes = file.getBlob().getBytes();
      return jsonOut({
        ok: true,
        id: file.getId(),
        name: file.getName(),
        base64: Utilities.base64Encode(bytes),
      });
    }

    return jsonOut({ ok: false, error: '지원하지 않는 요청이에요.' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!verifySecret(body.secret || '')) {
      return jsonOut({ ok: false, error: '우리 집 비밀코드가 일치하지 않아요.' });
    }

    var folder = DriveApp.getFolderById(MIDI_FOLDER_ID);

    if (body.action === 'upload') {
      var name = String(body.name || 'song.mid').replace(/[\\/:*?"<>|]/g, '_');
      if (!/\.(mid|midi|json)$/i.test(name)) {
        return jsonOut({ ok: false, error: '.mid 또는 .json 파일만 업로드할 수 있어요.' });
      }
      var decoded = Utilities.base64Decode(body.base64 || '');
      var blob = Utilities.newBlob(decoded, body.mimeType || 'audio/midi', name);
      var created = folder.createFile(blob);
      return jsonOut({ ok: true, id: created.getId(), name: created.getName() });
    }

    if (body.action === 'delete') {
      var id = body.id;
      if (!id) return jsonOut({ ok: false, error: '삭제할 파일 ID가 없어요.' });
      var target = DriveApp.getFileById(id);
      var parents = target.getParents();
      var allowed = false;
      while (parents.hasNext()) {
        if (parents.next().getId() === MIDI_FOLDER_ID) {
          allowed = true;
          break;
        }
      }
      if (!allowed) {
        return jsonOut({ ok: false, error: '허용된 MIDI 폴더의 파일만 삭제할 수 있어요.' });
      }
      target.setTrashed(true); // 안전하게 휴지통으로 이동
      return jsonOut({ ok: true });
    }

    return jsonOut({ ok: false, error: '지원하지 않는 POST 요청이에요.' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
for %%I in ("%SCRIPT_DIR%..") do set "ROOT_DIR=%%~fI"

echo [PianoTok] 1/2 Building web core...
pushd "%ROOT_DIR%\web"
call npm install
if errorlevel 1 exit /b 1
call npm run build
if errorlevel 1 exit /b 1
popd

echo [PianoTok] 2/2 Building Windows Tauri v2 installer...
pushd "%ROOT_DIR%\src-tauri"
cargo tauri build
if errorlevel 1 exit /b 1
popd

echo [PianoTok] Done! Check src-tauri\target\release\bundle\
endlocal

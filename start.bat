@echo off
title Santa HQ Access Scan
cd /d "%~dp0"
set PORT=4201
if exist .env for /f "usebackq tokens=1,* delims==" %%a in (".env") do if /i "%%a"=="PORT" set "PORT=%%b"
echo.
echo  ============================================
echo    Santa HQ Access Scan
echo  ============================================
echo.

rem ---------- 1. Node.js 18 or newer ----------
call :find_node
if defined NODE_OK goto have_node
echo [1/3] Node.js not found - installing the LTS version...
where winget >nul 2>nul
if %errorlevel%==0 winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
call :find_node
if defined NODE_OK goto have_node
echo       winget did not work - downloading a portable copy from nodejs.org...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; $a = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') {'arm64'} elseif ([Environment]::Is64BitOperatingSystem) {'x64'} else {'x86'}; $v = ((Invoke-RestMethod 'https://nodejs.org/dist/index.json') | ForEach-Object { $_ } | Where-Object { $_.lts -and $_.version -like 'v22.*' } | Select-Object -First 1).version; $n = 'node-' + $v + '-win-' + $a; Invoke-WebRequest ('https://nodejs.org/dist/' + $v + '/' + $n + '.zip') -OutFile node.zip -UseBasicParsing; Expand-Archive node.zip . -Force; if (Test-Path .node) { Remove-Item .node -Recurse -Force }; Rename-Item $n .node; Remove-Item node.zip"
call :find_node
if not defined NODE_OK goto no_node
:have_node
echo [1/3] Node.js ready

rem ---------- 2. Dependencies ----------
if not exist node_modules\express\package.json goto install
if not exist node_modules\qrcode\package.json goto install
if not exist node_modules\@fontsource\cinzel\package.json goto install
if not exist node_modules\@fontsource\montserrat\package.json goto install
if not exist node_modules\@fontsource\lobster\package.json goto install
goto have_deps
:install
echo [2/3] Installing dependencies (first run only, needs internet)...
call npm install --omit=dev --no-audit --no-fund
if %errorlevel% neq 0 goto fail
:have_deps
echo [2/3] Dependencies ready
if not exist .env copy .env.example .env >nul

rem ---------- 3. Serve + open fullscreen ----------
echo [3/3] Starting...
call :stop_server
start "santa-hq-server" /min cmd /c "node server.js || pause"

set /a tries=0
:wait
curl -s -o nul http://127.0.0.1:%PORT%/ >nul 2>nul
if %errorlevel%==0 goto up
set /a tries+=1
if %tries% gtr 40 goto fail
ping -n 2 127.0.0.1 >nul
goto wait
:up
if /i "%~1"=="noopen" exit /b 0

set "URL=http://127.0.0.1:%PORT%/"
set "COMMON=--kiosk --kiosk-printing --use-fake-ui-for-media-stream --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --disable-pinch --overscroll-history-navigation=0 --disable-features=Translate"
set "PROF=%LocalAppData%\SantaHQ\kiosk-%PORT%"

set "BROWSER="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"

if not defined BROWSER goto default_browser
start "" /wait "%BROWSER%" %COMMON% --user-data-dir="%PROF%" "%URL%"
call :stop_server
exit /b 0

:default_browser
echo No Chrome or Edge found - opening the default browser (press F11 for fullscreen).
start "" "%URL%"
echo Press any key to stop the booth.
pause >nul
call :stop_server
exit /b 0

:find_node
set "NODE_OK="
if exist "%~dp0.node\node.exe" set "PATH=%~dp0.node;%PATH%"
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%PATH%;%ProgramFiles%\nodejs"
node -e "process.exit(+process.versions.node.split('.')[0]>=18?0:1)" >nul 2>nul
if %errorlevel%==0 set "NODE_OK=1"
exit /b 0

:stop_server
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":%PORT% " ^| findstr LISTENING') do taskkill /PID %%a /F >nul 2>nul
exit /b 0

:no_node
echo.
echo Node.js could not be installed automatically.
echo Please install it from https://nodejs.org and run this file again.
pause
exit /b 1

:fail
echo.
echo Something went wrong. See the messages above.
pause
exit /b 1

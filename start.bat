@echo off
rem Starts Krikbuzz Live on Windows. Double-click this file.
title Krikbuzz Live
cd /d "%~dp0"
if not defined PORT set PORT=3000
set URL=http://localhost:%PORT%

if not exist package.json goto notunzipped
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "process.exit(parseInt(process.versions.node) >= 22 ? 0 : 1)"
if errorlevel 1 goto nonode

node -e "fetch(process.env.URL + '/api/health').then(r => r.json()).then(b => process.exit('lastBallMsAgo' in b ? 0 : 1)).catch(() => process.exit(1))"
if not errorlevel 1 goto running

if exist node_modules\.package-lock.json goto build
echo Installing (first time only, needs internet)...
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed

:build
echo Building the app...
call npm run build
if errorlevel 1 goto failed

echo.
echo The browser will open %URL% in a few seconds.
echo Keep this window open. Press Ctrl + C here to stop the app.
start "" /b cmd /c "ping -n 6 127.0.0.1 >nul & start %URL%"
node server/index.js
if errorlevel 1 goto failed
goto end

:running
echo Krikbuzz Live is already running at %URL%
start "" %URL%
goto end

:notunzipped
echo Please unzip the whole folder first: right-click the zip, then Extract All.
goto end

:nonode
echo Node.js 22 or newer is needed. Install it from https://nodejs.org, then try again.
goto end

:failed
echo.
echo Something went wrong. Read the message above, then see docs\RUN-ON-WINDOWS.txt.

:end
echo.
pause

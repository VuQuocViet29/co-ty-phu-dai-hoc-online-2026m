@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Chua co Node.js. Dang cai...
  winget install --id OpenJS.NodeJS.LTS
  echo Cai xong thi DONG cua so nay va bam dup lai file CHOI-ONLINE.
  echo Neu bao loi, tai Node.js tai https://nodejs.org
  pause
  exit /b
)
node choi-online.mjs
pause

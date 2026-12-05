@echo off
REM CEKIM ALANI - Windows baslatici. Cift tiklayin.
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden Node 20 veya ustunu kurun.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Ilk kurulum: bagimliliklar yukleniyor...
  call npm ci --no-audit --no-fund
  if errorlevel 1 (
    echo Kurulum basarisiz. Internet baglantisini kontrol edin.
    pause
    exit /b 1
  )
)
where ffprobe >nul 2>nul || echo Not: ffmpeg/ffprobe bulunamadi - video islemleri kapali olur.
node server\index.js %*
pause

@echo off
rem Abre o Truco Lab com gravacao das partidas em disco (pasta dados).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo O Node.js nao foi encontrado. Instale em https://nodejs.org e tente de novo.
  pause
  exit /b 1
)
start "" http://127.0.0.1:8777
node servidor.js
pause

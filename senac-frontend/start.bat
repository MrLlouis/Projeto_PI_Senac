@echo off
REM ── Senac - Inicia API (Windows) ────────────────────────────
cd /d "%~dp0..\senac-api"

IF NOT EXIST ".env" (
  copy .env.example .env
  echo AVISO: Edite o arquivo .env com suas credenciais do banco de dados.
  pause
  exit /b 1
)

IF NOT EXIST "node_modules" (
  echo Instalando dependencias...
  npm install
)

echo Iniciando API em http://localhost:3000
npm run dev

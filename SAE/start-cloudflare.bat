@echo off
setlocal
cd /d "%~dp0"
if not exist .env (
  copy .env.cloudflare.example .env >nul
  echo Preencha .env com a URL publica e, se desejar chamadas, as credenciais TURN.
  echo Consulte PUBLICACAO.md e execute este arquivo novamente.
  exit /b 1
)
set HOST=127.0.0.1
set PROXY_LOOPBACK=1
set CLOUDFLARE_TUNNEL=1
call "%~dp0start.bat"

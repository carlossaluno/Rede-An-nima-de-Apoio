@echo off
setlocal
cd /d "%~dp0"
if exist ".tools\node-*-win-*" (
  for /d %%D in (".tools\node-*-win-*") do if exist "%%~fD\node.exe" call :adicionar "%%~fD"
)
where node >nul 2>&1 || (
  echo Instale o Node.js 22 ou superior para continuar.
  exit /b 1
)
if not exist "node_modules\express\package.json" (
  echo Execute npm ci para instalar as dependencias JavaScript.
  exit /b 1
)
node --env-file-if-exists=.env backend-node/server.js
exit /b %errorlevel%

:adicionar
set "PATH=%~1;%PATH%"
exit /b 0

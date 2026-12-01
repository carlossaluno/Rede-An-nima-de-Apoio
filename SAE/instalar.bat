@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Instale Node.js 22 ou superior. & exit /b 1)
where python >nul 2>&1 || (echo Instale Python 3.10 ou superior. & exit /b 1)
python -m venv .venv || exit /b 1
.venv\Scripts\python.exe -m pip install -r backend-python\requirements.txt || exit /b 1
call npm.cmd ci || exit /b 1
echo Instalacao concluida. Execute start.bat ou start-demo.bat.

@echo off
setlocal
cd /d "%~dp0"
where git >nul 2>&1
if errorlevel 1 (
 echo Instale o Git para Windows: https://git-scm.com/download/win
 pause
 exit /b 1
)
set "REPO=https://github.com/carlossaluno/Rede-An-nima-de-Apoio.git"
set "DEST=%TEMP%\SAE-github-%RANDOM%-%RANDOM%"
git clone --branch main "%REPO%" "%DEST%"
if errorlevel 1 goto erro
if not exist "%~dp0Dockerfile" goto erro
robocopy "%~dp0." "%DEST%" /E /XD .git node_modules .venv privado __pycache__ .pytest_cache .tools test-results /XF .env *.key *.pem *.sqlite* PUBLICAR_GITHUB.bat
if errorlevel 8 goto erro
cd /d "%DEST%"
git add -A
if errorlevel 1 goto erro
git diff --cached --stat
git diff --cached --quiet
if not errorlevel 1 goto publicar
git commit -m "Publica SAE completo para Render"
if errorlevel 1 goto erro
:publicar
git push origin main
if errorlevel 1 goto erro
echo Publicacao concluida no GitHub.
start "" "https://github.com/carlossaluno/Rede-An-nima-de-Apoio"
pause
exit /b 0
:erro
echo Falha. Confira a mensagem acima. Nao apague a pasta temporaria.
pause
exit /b 1

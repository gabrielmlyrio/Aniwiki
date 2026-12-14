@echo off
setlocal
cd /d "%~dp0"

echo ==============================================
echo   WebHook Animes - Inicializacao automatica
echo ==============================================

echo.
echo [1/3] Preparando ambiente virtual...
if not exist ".venv\Scripts\python.exe" (
  py -3 -m venv .venv
  if errorlevel 1 (
    python -m venv .venv
    if errorlevel 1 goto :error
  )
)

echo.
echo [2/3] Instalando dependencias...
call ".venv\Scripts\python.exe" -m pip install --upgrade pip
if errorlevel 1 goto :error
call ".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto :error

echo.
echo [3/3] Iniciando aplicacao...
start "" http://127.0.0.1:5000
call ".venv\Scripts\python.exe" app.py
if errorlevel 1 goto :error

goto :eof

:error
echo.
echo Falha ao iniciar o sistema.
pause
exit /b 1

@echo off
setlocal
cd /d "%~dp0"

echo Limpando base de animes...
.\.venv\Scripts\python.exe .\reset_db.py
if errorlevel 1 (
  echo.
  echo Falha ao limpar a base.
  exit /b 1
)

echo.
echo Base limpa com sucesso.
pause

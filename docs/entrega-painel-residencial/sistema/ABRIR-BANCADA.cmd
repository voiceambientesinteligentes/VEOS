@echo off
cd /d "%~dp0"
set "VP=%LOCALAPPDATA%\VOICE\BancadaVenv\Scripts\python.exe"
if not exist "%VP%" python -m venv "%LOCALAPPDATA%\VOICE\BancadaVenv"
if errorlevel 1 goto erro
"%VP%" -c "import flask, waitress" 2>nul || "%VP%" -m pip install -r requirements.txt
if errorlevel 1 goto erro
start "" "http://127.0.0.1:8764"
"%VP%" bancada.py
:erro
pause

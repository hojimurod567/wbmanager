@echo off
chcp 65001 >nul
echo ========================================================
echo    Starting Wildberries Orders and Stickers Manager
echo ========================================================
echo.

echo 1. Starting Backend (Python FastAPI on port 8000)...
start "WB Manager Backend" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\python.exe run.py"

echo 2. Starting Frontend (React Vite on port 5173)...
start "WB Manager Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo ========================================================
echo Servers started successfully!
echo Frontend: http://localhost:5173
echo Backend API Docs: http://localhost:8000/docs
echo ========================================================
echo.
timeout /t 3 /nobreak >nul 2>&1
start http://localhost:5173

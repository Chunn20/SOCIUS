@echo off
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel% equ 0 (
  py -3 -B "%~dp0start-preview.py" %*
) else (
  python -B "%~dp0start-preview.py" %*
)
pause

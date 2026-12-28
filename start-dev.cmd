@echo off
REM Starts backend + frontend dev servers (Windows).
powershell -ExecutionPolicy Bypass -File "%~dp0start-dev.ps1" %*


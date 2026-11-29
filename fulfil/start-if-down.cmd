@echo off
REM ARCHIVE 40.71 — start the fulfilment service if it is not already listening.
REM Idempotent: safe to run at every logon. Put a shortcut to this file in
REM shell:startup so it survives reboots without needing elevation.
setlocal
set PORT=8790
cd /d "%~dp0.."
if not exist logs mkdir logs

netstat -ano | findstr /R /C:"TCP.*127.0.0.1:%PORT%.*LISTENING" >nul 2>&1
if %ERRORLEVEL%==0 (
  echo [%DATE% %TIME%] fulfil service already listening on %PORT%, nothing to do >> logs\fulfil-service.log
  goto :eof
)

echo [%DATE% %TIME%] starting fulfil service on %PORT% >> logs\fulfil-service.log
start "ARCHIVE4071 fulfil" /min "C:\Users\brook\AppData\Local\hermes\tools\python-3.14.9+20261021-win32-x64\python.exe" "%~dp0service.py" serve

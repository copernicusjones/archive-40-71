@echo off
REM ARCHIVE 40.71 fulfilment service — started at logon by scheduled task
REM "ARCHIVE4071-Fulfil", or by hand. Continuous, durable, no agent required.
setlocal
cd /d "%~dp0.."
if not exist logs mkdir logs
echo [%DATE% %TIME%] starting fulfil service >> logs\fulfil-service.log
"C:\Users\brook\AppData\Local\hermes\tools\python-3.14.9+20261021-win32-x64\python.exe" "%~dp0service.py" serve >> logs\fulfil-service.log 2>&1

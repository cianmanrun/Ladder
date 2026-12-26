@echo off
cd /d "%~dp0"
node server.mjs --stop
timeout /t 1 /nobreak >nul
node server.mjs --offline --open

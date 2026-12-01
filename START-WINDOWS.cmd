@echo off
cd /d "%~dp0"
node -e "if(Number(process.versions.node.split('.')[0])<24){console.error('This version requires Node.js 24 or later.');process.exit(1)}"
if errorlevel 1 goto failed
set "PORT=0"
node server.mjs --open
:failed
pause

@echo off
title Game Collection · 127.0.0.1:4321
cd /d "%~dp0.."

REM Prefer the Node.js installer path so Startup still works after reboot.
set "NPM=C:\Program Files\nodejs\npm.cmd"
if not exist "%NPM%" set "NPM=npm"

"%NPM%" run dev
if errorlevel 1 pause

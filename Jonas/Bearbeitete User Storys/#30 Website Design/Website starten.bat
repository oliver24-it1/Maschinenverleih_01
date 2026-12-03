@echo off
cd /d "%~dp0"
title Kettenhof NRW Website
rem Startet einen kleinen Webserver, damit das Kontaktformular senden kann.
rem Mit Node, falls vorhanden, sonst mit PowerShell (auf jedem Windows dabei).
where node >nul 2>nul
if %errorlevel%==0 (
  node werkzeug\server.js
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "werkzeug\server.ps1"
)
pause
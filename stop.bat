@echo off
title Clinic Scheduler - Stop Services

echo Stopping Clinic Scheduler containers (your database data is safely preserved)...
docker compose down
echo.
echo Clinic Scheduler has been stopped. Double-click start.bat anytime to resume.
pause

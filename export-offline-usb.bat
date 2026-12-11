@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title Clinic Scheduler - Offline USB Bundle Exporter (by aminestman)

echo ========================================================
echo   Clinic Scheduler - 100%% Offline USB Bundle Creator
echo   Exports pre-built Docker images so clinic PCs need
echo   ZERO internet access - just Docker Desktop + start.bat
echo ========================================================
echo.

where docker >nul 2>nul
if %errorlevel% neq 0 goto :no_docker

docker info >nul 2>nul
if %errorlevel% neq 0 goto :docker_not_running

echo [*] Step 1/3: Building application images and pulling PostgreSQL...
echo.

:: Try direct Docker Hub first; automatically fall back to ArvanCloud mirror if blocked
docker pull postgres:16-alpine >nul 2>nul
if %errorlevel% equ 0 goto :build_app

echo [*] Direct Docker Hub unreachable - using ArvanCloud mirror docker.arvancloud.ir ...
docker pull docker.arvancloud.ir/postgres:16-alpine
if %errorlevel% neq 0 (
    echo [ERROR] Could not pull postgres:16-alpine even via mirror. Check internet or Docker proxy settings.
    pause
    exit /b 1
)
docker tag docker.arvancloud.ir/postgres:16-alpine postgres:16-alpine
set "IMAGE_REGISTRY=docker.arvancloud.ir/"

:build_app
docker compose build
if %errorlevel% equ 0 goto :copy_files

if not "%IMAGE_REGISTRY%"=="" goto :build_failed
echo [*] Retrying build via ArvanCloud mirror docker.arvancloud.ir ...
set "IMAGE_REGISTRY=docker.arvancloud.ir/"
docker compose build
if %errorlevel% equ 0 goto :copy_files

:build_failed
echo [ERROR] Docker build failed. Check the error output above.
pause
exit /b 1

:copy_files
echo.
echo [*] Step 2/3: Copying clean project files to ..\ClinicScheduler-Offline-USB ...
powershell -NoProfile -Command ^
  "$src = (Get-Location).Path;" ^
  "$parent = Split-Path -Parent $src;" ^
  "$bundle = Join-Path $parent 'ClinicScheduler-Offline-USB';" ^
  "if (Test-Path $bundle) { Remove-Item $bundle -Recurse -Force };" ^
  "New-Item -ItemType Directory -Path $bundle | Out-Null;" ^
  "robocopy $src $bundle /E /XD node_modules dist build .git .vscode offline-images /XF .env .env.local *.zip *.tar *.log 'note by Amin.txt' | Out-Null;" ^
  "New-Item -ItemType Directory -Path (Join-Path $bundle 'offline-images') -Force | Out-Null;" ^
  "Write-Host ('[+] Prepared bundle directory: ' + $bundle)"

echo.
echo [*] Step 3/3: Exporting all 3 Docker images into offline-images\clinic-scheduler-images.tar ...
echo     This may take 30-90 seconds...
docker save -o "..\ClinicScheduler-Offline-USB\offline-images\clinic-scheduler-images.tar" postgres:16-alpine clinic-scheduler-api:latest clinic-scheduler-web:latest
if %errorlevel% neq 0 (
    echo [ERROR] Failed to save Docker images.
    pause
    exit /b 1
)

powershell -NoProfile -Command ^
  "$tar = Resolve-Path '..\ClinicScheduler-Offline-USB\offline-images\clinic-scheduler-images.tar';" ^
  "$mb = [math]::Round((Get-Item $tar).Length / 1MB, 1);" ^
  "Write-Host '';" ^
  "Write-Host '========================================================';" ^
  "Write-Host '  OFFLINE USB BUNDLE READY!';" ^
  "Write-Host '========================================================';" ^
  "Write-Host ('  Folder:   ' + (Split-Path -Parent (Split-Path -Parent $tar)));" ^
  "Write-Host ('  Tarball:  ' + $tar + ' (' + $mb + ' MB)');" ^
  "Write-Host '';" ^
  "Write-Host '  Copy the ClinicScheduler-Offline-USB folder to a USB drive.';" ^
  "Write-Host '  On any target PC with Docker Desktop, double-click start.bat';" ^
  "Write-Host '  or run ./start.sh - works 100% OFFLINE.';" ^
  "Write-Host '========================================================';"

pause
exit /b 0

:no_docker
echo [ERROR] Docker Desktop must be installed and running on THIS machine to build the offline bundle.
pause
exit /b 1

:docker_not_running
echo [ERROR] Docker Desktop is not running. Please open Docker Desktop and try again.
pause
exit /b 1

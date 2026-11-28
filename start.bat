@echo off
setlocal enabledelayedexpansion
title Clinic Scheduler - One-Click Launcher (by aminestman)

echo ========================================================
echo   Clinic Scheduler — Appointment ^& Surgery Platform
echo   Developed by aminestman ^& Antigravity
echo   One-Click Setup and Launcher (Windows)
echo ========================================================
echo.

:: 1. Verify Docker is installed
where docker >nul 2>nul
if %errorlevel% neq 0 (
    echo [!] Docker Desktop is not installed on this computer.
    echo.
    echo     To run the platform with one click, please install Docker Desktop:
    echo     https://www.docker.com/products/docker-desktop/
    echo.
    echo     Opening the download page in your browser...
    start https://www.docker.com/products/docker-desktop/
    echo.
    pause
    exit /b 1
)

:: 2. Verify Docker daemon is running
docker info >nul 2>nul
if %errorlevel% neq 0 (
    echo [!] Docker Desktop is installed, but it is not running yet.
    echo     Please open Docker Desktop, wait until it says "Engine running",
    echo     and double-click start.bat again.
    echo.
    pause
    exit /b 1
)

:: 3. Auto-generate .env with secure random cryptographic keys on first run
if not exist ".env" (
    echo [*] First-time setup detected. Generating secure encryption keys...
    powershell -NoProfile -Command ^
      "$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create();" ^
      "function New-Hex($n) { $b = New-Object byte[] $n; $rng.GetBytes($b); return ($b | ForEach-Object { $_.ToString('x2') }) -join '' }" ^
      "$content = @(" ^
      "  'APP_PORT=8080'," ^
      "  ('POSTGRES_PASSWORD=' + (New-Hex 16))," ^
      "  ('JWT_SECRET=' + (New-Hex 32))," ^
      "  ('NATIONAL_ID_ENCRYPTION_KEY=' + (New-Hex 32))," ^
      "  ('NATIONAL_ID_HMAC_SECRET=' + (New-Hex 32))," ^
      "  'AVAILABILITY_POLICY=reject'" ^
      ") -join \"`r`n\";" ^
      "[System.IO.File]::WriteAllText((Join-Path (Get-Location) '.env'), $content);"
    echo [+] Created .env with unique 256-bit security keys.
    echo.
)

:: Read APP_PORT from .env (default 8080)
set APP_PORT=8080
for /f "tokens=1,2 delims==" %%a in (.env) do (
    if "%%a"=="APP_PORT" set APP_PORT=%%b
)

:: 4. Build and start containers
echo [*] Starting Clinic Scheduler (Database, API, and Web Interface)...
echo     Note: The first launch may take 2-4 minutes while components download.
echo.
docker compose up -d --build
if %errorlevel% neq 0 (
    echo.
    echo [!] Failed to start containers. Please check the error message above.
    pause
    exit /b 1
)

:: 5. Wait for the application health check
echo.
echo [*] Waiting for Clinic Scheduler to finish initializing...
powershell -NoProfile -Command ^
  "$url = 'http://localhost:%APP_PORT%/api/v1/health';" ^
  "for ($i = 1; $i -le 45; $i++) {" ^
  "  try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch {}" ^
  "  Start-Sleep -Seconds 2;" ^
  "}" ^
  "exit 1"

if %errorlevel% neq 0 (
    echo [!] The app is taking longer than expected to start.
    echo     You can view logs with: docker compose logs -f
    pause
    exit /b 1
)

echo.
echo ========================================================
echo   Clinic Scheduler (by aminestman) is READY!
echo ========================================================
echo   URL:  http://localhost:%APP_PORT%
echo.
echo   On first launch, follow the on-screen Setup Wizard to
echo   create your doctor account and customize clinic branding.
echo.
echo   To stop the app later, double-click stop.bat
echo ========================================================
echo.

start http://localhost:%APP_PORT%
pause

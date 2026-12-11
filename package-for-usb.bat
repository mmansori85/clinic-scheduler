@echo off
setlocal
cd /d "%~dp0"
title Clinic Scheduler - Package Clean USB Archive (by aminestman)

echo Creating a lightweight portable ZIP archive for USB sharing...
echo Excludes node_modules, dist, .env secrets, offline-images, and local logs.
echo.

powershell -NoProfile -Command ^
  "$src = (Get-Location).Path;" ^
  "$parent = Split-Path -Parent $src;" ^
  "$outZip = Join-Path $parent 'ClinicScheduler-Portable.zip';" ^
  "$staging = Join-Path $env:TEMP ('clinic-scheduler-stage-' + [guid]::NewGuid().ToString('N'));" ^
  "New-Item -ItemType Directory -Path $staging | Out-Null;" ^
  "$dest = Join-Path $staging 'clinic-scheduler';" ^
  "robocopy $src $dest /E /XD node_modules dist build .git .vscode offline-images /XF .env .env.local *.zip *.tar *.log 'note by Amin.txt' | Out-Null;" ^
  "if (Test-Path $outZip) { Remove-Item $outZip -Force };" ^
  "Compress-Archive -Path $dest -DestinationPath $outZip -CompressionLevel Optimal;" ^
  "Remove-Item $staging -Recurse -Force;" ^
  "$sizeKB = [math]::Round((Get-Item $outZip).Length / 1KB, 1);" ^
  "Write-Host ('[+] Created: ' + $outZip + ' (' + $sizeKB + ' KB)')"

echo.
echo Copy ClinicScheduler-Portable.zip onto any USB drive.
echo On the target computer: unzip it and double-click start.bat or run ./start.sh.
pause

@echo off
chcp 65001 >nul
title Harvest Moon Coop 1.3.2 - instalar
set SRC=%~dp0Harvest Moon
set DEST=%LOCALAPPDATA%\Programs\Harvest Moon
if not exist "%SRC%\Harvest Moon.exe" (echo Extraia o zip inteiro antes de rodar este arquivo. & pause & exit /b 1)
echo Fechando o Harvest Moon se estiver aberto...
taskkill /im "HarvestMoonBTN.exe" /f >nul 2>&1
taskkill /im "Harvest Moon.exe" /f >nul 2>&1
timeout /t 2 /nobreak >nul
echo Instalando em "%DEST%" (os saves nao sao tocados)...
robocopy "%SRC%" "%DEST%" /E /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 (echo Falhou ao copiar os arquivos. & pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$s = New-Object -ComObject WScript.Shell; $exe = Join-Path $env:LOCALAPPDATA 'Programs\Harvest Moon\Harvest Moon.exe'; $desk = [Environment]::GetFolderPath('Desktop');" ^
  "foreach ($x in @(@('Harvest Moon',''),@('JOGAR ONLINE','--online'),@('CONFIGURACOES','--menu'))) { $l = $s.CreateShortcut((Join-Path $desk ($x[0] + '.lnk'))); $l.TargetPath = $exe; $l.Arguments = $x[1]; $l.WorkingDirectory = Split-Path $exe; $l.IconLocation = $exe; $l.Save() }"
echo.
echo Pronto! Harvest Moon Coop 1.3.2 instalado.
echo Para jogar com o amigo use o atalho "JOGAR ONLINE" na Area de Trabalho.
pause

@echo off
chcp 65001 >nul
title Harvest Moon - atualizacao 1.3.3
rem Atualiza uma instalacao 1.2.x para 1.3.3 (troca so o motor do cooperativo). Saves nao sao tocados.
set SRC=%~dp0arquivos
set DEST=%LOCALAPPDATA%\Programs\Harvest Moon
if not exist "%SRC%\coop\HarvestMoonBTN.exe" (echo Extraia o zip inteiro antes de rodar este arquivo. & pause & exit /b 1)
if not exist "%DEST%\resources\coop\HarvestMoonBTN.exe" (
  echo Nao achei o Harvest Moon em "%DEST%".
  set /p DEST=Cole a pasta onde o Harvest Moon esta instalado e de Enter: 
)
if not exist "%DEST%\resources\coop\HarvestMoonBTN.exe" (echo Essa pasta nao tem o Harvest Moon 1.2. & pause & exit /b 1)
tasklist /fi "imagename eq HarvestMoonBTN.exe" | find /i "HarvestMoonBTN.exe" >nul && (echo Feche o jogo antes de atualizar. & pause & exit /b 1)
set BAK=%DEST%\resources\backup-antes-1.3
if not exist "%BAK%" mkdir "%BAK%"
if not exist "%BAK%\HarvestMoonBTN.exe" copy /y "%DEST%\resources\coop\HarvestMoonBTN.exe" "%BAK%\HarvestMoonBTN.exe" >nul
if not exist "%BAK%\manifest.json" copy /y "%DEST%\resources\coop\manifest.json" "%BAK%\manifest.json" >nul
copy /y "%SRC%\coop\HarvestMoonBTN.exe" "%DEST%\resources\coop\HarvestMoonBTN.exe" >nul || goto erro
copy /y "%SRC%\coop\manifest.json" "%DEST%\resources\coop\manifest.json" >nul || goto erro
fc /b "%SRC%\coop\HarvestMoonBTN.exe" "%DEST%\resources\coop\HarvestMoonBTN.exe" >nul || goto erro
echo.
echo Atualizado para o cooperativo 1.3.3. Os DOIS computadores precisam desta versao.
echo Backup da versao anterior: %BAK%
pause
exit /b 0
:erro
echo A atualizacao falhou. Restaurando a versao anterior...
copy /y "%BAK%\HarvestMoonBTN.exe" "%DEST%\resources\coop\HarvestMoonBTN.exe" >nul
copy /y "%BAK%\manifest.json" "%DEST%\resources\coop\manifest.json" >nul
pause
exit /b 1

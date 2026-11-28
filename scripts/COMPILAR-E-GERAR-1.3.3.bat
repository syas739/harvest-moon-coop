@echo off
chcp 65001 >nul
setlocal
title Harvest Moon coop 1.3.3 - compilar e gerar atualizacao
set KIT=%~dp0
rem Pastas do projeto: defina HM_BASE antes de rodar se elas ficarem em outro lugar
if "%HM_BASE%"=="" set HM_BASE=%USERPROFILE%\Documents\harvest-moon
set BASE=%HM_BASE%
set PROJ=%BASE%\harvest-moon-online
set WORK=%PROJ%\work
set DESK=%BASE%\harvest-moon-desktop
set LOG=%PROJ%\compilacao-1.3.3.log
set OUT=%KIT%Harvest-Moon-Atualizacao-1.3.3
if not exist "%WORK%\runtime\p2.c" (echo Nao achei o projeto em "%WORK%". & pause & exit /b 1)
if not exist "%PROJ%\tools\python\python.exe" (echo Nao achei o Python portatil em "%PROJ%\tools\python". & pause & exit /b 1)

echo [1/4] Backup dos arquivos atuais (*.antes-1.3.3)...
for %%F in (p2.c machine.c cpu.c psx.h psx_recomp.h main.c netplay.c platform_sdl.c sio.c cheats.c fixes.c) do (
  if not exist "%WORK%\runtime\%%F.antes-1.3.3" copy /y "%WORK%\runtime\%%F" "%WORK%\runtime\%%F.antes-1.3.3" >nul
)
if not exist "%WORK%\tools\recomp.py.antes-1.3.3" copy /y "%WORK%\tools\recomp.py" "%WORK%\tools\recomp.py.antes-1.3.3" >nul
if not exist "%WORK%\generated\main_000.c.antes-1.3.3" copy /y "%WORK%\generated\main_000.c" "%WORK%\generated\main_000.c.antes-1.3.3" >nul
if not exist "%WORK%\build\release\HarvestMoonBTN-1.3.1.exe" if exist "%WORK%\build\release\HarvestMoonBTN.exe" copy /y "%WORK%\build\release\HarvestMoonBTN.exe" "%WORK%\build\release\HarvestMoonBTN-1.3.1.exe" >nul

echo [2/4] Copiando o codigo 1.3.3...
xcopy /y /s /q "%KIT%fontes\work\*" "%WORK%\" >nul || (echo Falhou ao copiar. & pause & exit /b 1)

echo [3/4] Compilando (alguns minutos)...
pushd "%WORK%"
"%PROJ%\tools\python\python.exe" tools\compile.py --release > "%LOG%" 2>&1
set RC=%ERRORLEVEL%
popd
if not "%RC%"=="0" (echo FALHOU> "%PROJ%\compilacao-1.3.3.status" & type "%LOG%" & echo. & echo A compilacao falhou. Veja %LOG% & pause & exit /b 1)
echo OK> "%PROJ%\compilacao-1.3.3.status"

echo [4/4] Gerando a atualizacao...
set EXE=%WORK%\build\release\HarvestMoonBTN.exe
if exist "%OUT%" rmdir /s /q "%OUT%"
mkdir "%OUT%\arquivos\coop"
copy /y "%EXE%" "%OUT%\arquivos\coop\HarvestMoonBTN.exe" >nul
copy /y "%KIT%ATUALIZAR-modelo.bat" "%OUT%\ATUALIZAR.bat" >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$m = Get-Content -Raw '%DESK%\vendor\refarmed\manifest.json' | ConvertFrom-Json;" ^
  "$h = (Get-FileHash '%EXE%' -Algorithm SHA256).Hash.ToLower();" ^
  "$m.files.'HarvestMoonBTN.exe' = $h; $m.netplayBuild = '1.3.3';" ^
  "[IO.File]::WriteAllText('%OUT%\arquivos\coop\manifest.json', ($m | ConvertTo-Json -Depth 5));" ^
  "Set-Content -Path '%PROJ%\compilacao-1.3.3.sha256' -Value $h" || (echo Falhou ao gerar o manifest. & pause & exit /b 1)
rem o launcher tambem fica com o motor novo (para um proximo instalador)
if not exist "%DESK%\vendor\refarmed\HarvestMoonBTN-1.3.1.exe" copy /y "%DESK%\vendor\refarmed\HarvestMoonBTN.exe" "%DESK%\vendor\refarmed\HarvestMoonBTN-1.3.1.exe" >nul
if not exist "%DESK%\vendor\refarmed\manifest-1.3.1.json" copy /y "%DESK%\vendor\refarmed\manifest.json" "%DESK%\vendor\refarmed\manifest-1.3.1.json" >nul
copy /y "%EXE%" "%DESK%\vendor\refarmed\HarvestMoonBTN.exe" >nul
copy /y "%OUT%\arquivos\coop\manifest.json" "%DESK%\vendor\refarmed\manifest.json" >nul
if exist "%OUT%.zip" del "%OUT%.zip"
powershell -NoProfile -Command "Compress-Archive -Path '%OUT%\*' -DestinationPath '%OUT%.zip'"

echo.
echo Pronto.
echo  - Atualizacao para os dois PCs: %OUT%.zip
echo  - Agora vou instalar neste PC.
echo.
call "%OUT%\ATUALIZAR.bat"

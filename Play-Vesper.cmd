@echo off
setlocal
cd /d "%~dp0frontend" || exit /b 1
set "PORT=5496"
set "SERVER_ADDRESS=127.0.0.1"
set "DATABASE_URL=jdbc:h2:file:./data/vesper-5496;DB_CLOSE_ON_EXIT=FALSE"
set "SPRING_WEB_RESOURCES_STATIC_LOCATIONS=file:./target/vesper-web/,classpath:/static/"
call node node_modules/vite/bin/vite.js build --outDir ../backend/target/vesper-web || goto fail
cd /d "%~dp0backend" || goto fail
echo Open http://127.0.0.1:5496/?vesper=1 once the server starts. Keep this window open.
if /i not "%~1"=="test" start "" /b powershell.exe -NoProfile -Command "for ($i=0; $i -lt 60; $i++) {try {$r=Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:5496/?vesper=1' -TimeoutSec 2; if ($r.StatusCode -eq 200) {Start-Process 'http://127.0.0.1:5496/?vesper=1'; break}} catch {}; Start-Sleep 1}"
call mvn -o -q -Daether.syncContext.named.factory=rwlock-local -Daether.syncContext.named.nameMapper=static spring-boot:run -Dspring-boot.run.profiles=local
if errorlevel 1 goto fail
exit /b 0
:fail
echo Vesper could not start. Check the error above.
pause
exit /b 1



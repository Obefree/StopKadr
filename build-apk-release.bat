@echo off
setlocal EnableExtensions EnableDelayedExpansion
title StopKadr Android release APK

cd /d "%~dp0"
echo.
echo === StopKadr: Android release APK ===
echo.

REM --- Java 11+ (Expo / Gradle). System Java 8 breaks build at the end. ---
set "JAVA_HOME="
if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\java.exe" (
  set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
)
if not defined JAVA_HOME if exist "%LOCALAPPDATA%\Programs\Android Studio\jbr\bin\java.exe" (
  set "JAVA_HOME=%LOCALAPPDATA%\Programs\Android Studio\jbr"
)
if not defined JAVA_HOME (
  echo [ERROR] Android Studio JBR not found.
  echo Install Android Studio or set JAVA_HOME to JDK 17+.
  pause
  exit /b 1
)

set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
set "ANDROID_SDK_ROOT=%ANDROID_HOME%"
if not exist "%ANDROID_HOME%" (
  echo [ERROR] Android SDK not found: %ANDROID_HOME%
  pause
  exit /b 1
)

set "PATH=%JAVA_HOME%\bin;%ANDROID_HOME%\platform-tools;%PATH%"
set "STOPKADR_APK_BUILD=1"

echo [Java] %JAVA_HOME%
"%JAVA_HOME%\bin\java.exe" -version 2>&1
echo.

echo [1/6] npm install
call npm install
if errorlevel 1 goto :fail

call node tools\verify-apk-deps.mjs
if errorlevel 1 goto :fail

echo [1b] close Expo/Metro if running ^(locks node_modules android\build^)
echo      StopKadr-Expo / start-dev.bat windows — Ctrl+C, then continue.

echo [2/6] clear Metro / Expo cache
call node tools\clean-metro-cache.mjs

if exist "android\gradlew.bat" (
  echo [3/6] stop Gradle before prebuild ^(avoid locked android folder^)
  pushd android
  call gradlew.bat --stop >nul 2>&1
  popd
)

echo [3/6] expo prebuild android ^(icon/splash from assets\icon.png^)
call npx expo prebuild --platform android
if errorlevel 1 goto :fail

call :pinGradleJava
call :writeLocalProperties

echo [4/6] stop Gradle ^(Windows locks node_modules\...\android\build^)
call node tools\prepare-android-build.mjs
if errorlevel 1 goto :fail

echo [5/6] gradle assembleRelease ^(--no-daemon, no clean^)
cd android
call gradlew.bat --no-daemon assembleRelease
if errorlevel 1 (
  cd ..
  goto :fail
)
cd ..

set "APK=android\app\build\outputs\apk\release\app-release.apk"
if not exist "%APK%" (
  echo [ERROR] APK not found: %APK%
  goto :fail
)

if not exist "dist" mkdir dist
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmm"') do set TS=%%i
set "OUT=dist\StopKadr-release_%TS%.apk"
copy /y "%APK%" "%OUT%" >nul
set "DESKTOP=%USERPROFILE%\Desktop\StopKadr-latest-release.apk"
copy /y "%APK%" "%DESKTOP%" >nul
if exist "%DESKTOP%" (
  echo [OK] Desktop: %DESKTOP%
) else (
  echo [WARN] Could not copy to Desktop
)
echo.
echo [6/6] done
echo [OK] %OUT%
echo.
echo Note: first npm install downloads ffmpeg-kit AAR for MP4 export in APK.
echo Install: adb install -r "%DESKTOP%"
if not defined STOPKADR_APK_NO_PAUSE pause
exit /b 0

:writeLocalProperties
set "SDK=%ANDROID_HOME:\=\\%"
> "android\local.properties" echo sdk.dir=%SDK%
echo [OK] android\local.properties
exit /b 0

:pinGradleJava
set "GP=android\gradle.properties"
set "JHOME=%JAVA_HOME:\=/%"
findstr /C:"org.gradle.java.home" "%GP%" >nul 2>&1
if errorlevel 1 (
  echo.>>"%GP%"
  echo org.gradle.java.home=%JHOME%>>"%GP%"
  echo [OK] pinned Gradle Java in gradle.properties
)
exit /b 0

:fail
echo.
echo Build FAILED.
echo - createBundleReleaseJsAndAssets: см. Metro выше ^(прокрутите лог^).
echo   expo-navigation-bar: npm install ^(должен быть в package.json^).
echo   @ffmpeg wasm: metro.config.js stub при export:embed ^(release bundle^).
echo - AccessDenied: close Android Studio and Expo ^(Metro^), run bat again.
echo - Java 8: use Android Studio JBR only ^(this bat sets JAVA_HOME^).
pause
exit /b 1

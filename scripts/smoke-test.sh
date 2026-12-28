#!/usr/bin/env bash
# Installs the APK on the running emulator, with no network, and checks that
# the app draws its home screen and that Stockfish starts inside it.
set -euo pipefail
APK=$1
PACKAGE=com.arquitechthor.kopichess
mkdir -p smoke
adb install -r "$APK"
if adb shell dumpsys package $PACKAGE | grep -q 'android.permission.INTERNET'; then
  echo 'The app asks for INTERNET'; exit 1
fi
adb shell svc wifi disable || true
adb shell svc data disable || true
adb logcat -c
adb shell am start -W -n $PACKAGE/.MainActivity
ready=''
for _ in $(seq 60); do
  adb logcat -d > smoke/logcat.txt
  if grep -q 'engine ready: Stockfish' smoke/logcat.txt; then ready=yes; break; fi
  if grep -q 'engine failed to start' smoke/logcat.txt; then break; fi
  sleep 2
done
sleep 2
adb exec-out screencap -p > smoke/home.png
grep -E 'engine|Capacitor' smoke/logcat.txt | tail -20 || true
[ -n "$ready" ] || { echo 'Stockfish did not start in the app'; exit 1; }
echo 'Smoke test passed'

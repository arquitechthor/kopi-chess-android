#!/usr/bin/env bash
# Installs the APK on the running emulator, with no network, and checks that
# Stockfish starts inside the app, that a game is still there after closing it
# that a finished game is reviewed, and that it can be copied and shared as PGN.
set -euo pipefail
APK=$1
PACKAGE=com.arquitechthor.kopichess
mkdir -p smoke

fail() {
  adb exec-out screencap -p > smoke/failure.png || true
  echo "::error::$1 --- $(grep -E 'Capacitor|AndroidRuntime' smoke/logcat.txt | tail -8 | tr '\n' '|')"
  exit 1
}

# Waits up to two minutes for a line in the app's log.
wait_for() {
  for _ in $(seq 60); do
    adb logcat -d > smoke/logcat.txt
    if grep -q "$1" smoke/logcat.txt; then return 0; fi
    sleep 2
  done
  fail "Not in the log: $1"
}

# Waits for a text on the screen.
see() {
  for _ in $(seq 10); do
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 || true
    if adb exec-out cat /sdcard/ui.xml | grep -q "text=\"$1\""; then return 0; fi
    sleep 2
  done
  fail "Not on the screen: $1"
}

# Taps the middle of the last control with this exact text (a dialog's buttons come last).
tap() {
  for _ in $(seq 15); do
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 || true
    adb exec-out cat /sdcard/ui.xml > smoke/ui.xml || true
    at=$(python3 - "$1" <<'PY'
import re, sys
at = ''
xml = open('smoke/ui.xml', encoding='utf-8', errors='ignore').read()
for node in re.findall(r'<node [^>]*>', xml):
    if f'text="{sys.argv[1]}"' in node:
        a, b, c, d = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node).groups())
        at = f'{(a + c) // 2} {(b + d) // 2}'
print(at)
PY
)
    if [ -n "$at" ]; then
      # shellcheck disable=SC2086
      adb shell input tap $at
      return 0
    fi
    sleep 2
  done
  fail "Not on the screen: $1"
}

adb install -r "$APK"
if adb shell dumpsys package $PACKAGE | grep -q 'android.permission.INTERNET'; then
  echo '::error::The app asks for INTERNET'; exit 1
fi
adb shell svc wifi disable || true
adb shell svc data disable || true

adb logcat -c
adb shell am start -W -n $PACKAGE/.MainActivity
wait_for 'storage ready: 0 in progress'
wait_for 'engine ready: Stockfish'
adb exec-out screencap -p > smoke/home.png
tap 'Black' # so the bot moves first and there is a move to review
tap 'Play'
sleep 6
adb exec-out screencap -p > smoke/game.png

adb shell am force-stop $PACKAGE
adb logcat -c
adb shell am start -W -n $PACKAGE/.MainActivity
wait_for 'storage ready: 1 in progress'
sleep 2
adb exec-out screencap -p > smoke/resumed.png

tap 'Pawn · black · move 1'
sleep 2
tap 'Resign'
sleep 2
tap 'Resign'
sleep 2
tap 'Review the game'
wait_for 'review done: 2 positions'
sleep 2
adb exec-out screencap -p > smoke/review.png
grep -q 'the screen may go off' smoke/logcat.txt && fail 'The screen is not kept on'

adb shell input keyevent KEYCODE_BACK
sleep 2
tap 'Game history'
sleep 2
tap 'Export these'
sleep 2
tap 'Copy'
see 'Copied.'
tap 'Export these'
sleep 2
tap 'Share'
sleep 4
adb exec-out screencap -p > smoke/share.png
adb shell run-as $PACKAGE sh -c "'cat cache/shared/*.pgn'" > smoke/shared.pgn
grep -q 'KopiReviewed' smoke/shared.pgn || fail 'The shared PGN has no review'
adb shell dumpsys activity activities | grep -qiE 'topResumedActivity.*(chooser|resolver)' || fail 'The share sheet did not open'
echo '::notice::Offline: Stockfish starts, games survive closing the app, are reviewed, copied and shared'

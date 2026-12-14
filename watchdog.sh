#!/usr/bin/env bash
# Watchdog for the 10-parallel UI batch. Restarts it when no workers run or the log is idle >180s.
# Skips while WATCH_OFF or STOP exists. Single instance via flock.
cd "$(dirname "$0")"
exec 9>/tmp/card-shop-watch.lock
flock -n 9 || exit 0
LOG=${LOG:-batch_v13.log}; WLOG=watch.log; N=${PAR:-10}
ARGS=${BOT_ARGS:-"--runs 1000 --parallel $N --speed 60 --csv runs.csv --buy-max 1.05 --sell-min 1.08 --v13 1 --hand-big 1 --tag v13"}
PD=$(grep -E '^PROFILE_DIR=' .env 2>/dev/null | cut -d= -f2-); PD=${PD:-profiles}
w(){ echo "$(date '+%F %T') $*" >> "$WLOG"; }
killbatch(){
  pkill -9 -f 'node bot.mjs' 2>/dev/null
  for i in $(seq 1 $N); do pkill -9 -f "user-data-dir=$PD/bot-w$i( |$)" 2>/dev/null; rm -f "$PD/bot-w$i"/Singleton*; done
  sleep 3
}
start(){ setsid nohup node bot.mjs $ARGS >> "$LOG" 2>&1 < /dev/null & w "started batch pid $!"; }
w "watchdog up pid $$"
while true; do
  if [ -e WATCH_OFF ] || [ -e STOP ]; then sleep 60; continue; fi
  workers=$(pgrep -fc 'bot\.mjs --worker')
  age=999999; [ -f "$LOG" ] && age=$(( $(date +%s) - $(stat -c %Y "$LOG") ))
  if [ "$workers" = 0 ] || [ "$age" -gt 180 ]; then
    w "restart: workers=$workers log_idle=${age}s"; killbatch; start; sleep 120
  fi
  sleep 60
done

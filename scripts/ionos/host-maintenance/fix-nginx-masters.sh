#!/usr/bin/env bash
# Ensures only the systemd-managed nginx master serves :80/:443.
# Stray manually started masters (older config, e.g. Aurora root) are stopped gracefully.
set -uo pipefail

own=$(ip -4 -brief address show ens6 | awk '{print $3}' | head -1 | cut -d/ -f1)

echo "=== nginx processes before ==="
ps -eo pid,ppid,lstart,args | grep -E '[n]ginx' | grep -v 'docker' 

sys_pid=$(systemctl show nginx -p MainPID --value)
echo "systemd MainPID=$sys_pid"

echo "=== stray masters ==="
strays=""
for pid in $(pgrep -x nginx); do
  cmd=$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null)
  ppid=$(awk '{print $4}' "/proc/$pid/stat" 2>/dev/null)
  case "$cmd" in
    "nginx: master process "*) ;;
    *) continue ;;
  esac
  [ "$pid" = "$sys_pid" ] && continue
  # workers of a master have ppid == master; masters have ppid == systemd(1) or init
  echo "stray: pid=$pid ppid=$ppid cmd=$cmd"
  strays="$strays $pid"
done

if [ -n "$strays" ]; then
  for pid in $strays; do
    echo "stopping stray master $pid"
    kill -TERM "$pid" 2>/dev/null
  done
  for i in $(seq 1 10); do
    alive=""
    for pid in $strays; do [ -d "/proc/$pid" ] && alive="$alive $pid"; done
    [ -z "$alive" ] && break
    sleep 1
  done
  for pid in $strays; do
    [ -d "/proc/$pid" ] && { echo "force kill $pid"; kill -9 "$pid"; }
  done
fi

echo "=== nginx -t / reload systemd nginx ==="
nginx -t && systemctl reload nginx
sleep 2

echo "=== nginx processes after ==="
ps -eo pid,ppid,lstart,args | grep -E '[n]ginx' | grep -v docker
echo "=== listeners ==="
ss -lntp | grep -E ':(80|443)\b'

echo "=== verify via own public ip ==="
ok=0
for i in 1 2 3 4 5 6; do
  t=$(curl -sk -m 10 --resolve www.blackwaterleaf.com:443:"$own" https://www.blackwaterleaf.com/ 2>&1 | grep -oE '<title>[^<]*</title>' | head -1)
  h=$(curl -sk -m 10 --resolve www.blackwaterleaf.com:443:"$own" https://www.blackwaterleaf.com/healthz 2>&1 | tr -d '\n' | head -c 160)
  echo "try $i title=$t health=$h"
  printf '%s' "$h" | grep -q '"status":"ok"' && ok=1 && break
  sleep 2
done
echo "robots: $(curl -sk -m 10 --resolve www.blackwaterleaf.com:443:"$own" -o /dev/null -w '%{http_code}' https://www.blackwaterleaf.com/robots.txt)"
echo "http:   $(curl -s -m 10 --resolve www.blackwaterleaf.com:80:"$own" -o /dev/null -w '%{http_code} -> %{redirect_url}' http://www.blackwaterleaf.com/)"

[ "$ok" -eq 1 ] && echo "MASTERS_FIX_OK" || { echo "VERIFY_FAILED"; exit 1; }

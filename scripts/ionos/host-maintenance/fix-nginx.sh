#!/usr/bin/env bash
# Activates the on-disk host nginx configuration (reload) and verifies the
# full chain host nginx -> docker proxy (127.0.0.1:8080) -> app.
# The on-disk config is not modified; only a reload is performed.
set -uo pipefail

TS=$(date +%Y%m%d%H%M%S)
BK="/root/nginx-backup-$TS"
cp -a /etc/nginx "$BK"
echo "Backup: $BK"

echo "=== nginx -t ==="
if ! nginx -t; then
  echo "nginx -t FAILED; nothing changed"
  exit 1
fi

echo "=== reload ==="
systemctl reload nginx || systemctl restart nginx

echo "=== verify (local resolve) ==="
ok=0
for i in 1 2 3 4 5 6 7 8; do
  h=$(curl -sk -m 10 --resolve www.blackwaterleaf.com:443:127.0.0.1 https://www.blackwaterleaf.com/healthz 2>&1 | tr -d '\n' | head -c 200)
  t=$(curl -sk -m 10 --resolve www.blackwaterleaf.com:443:127.0.0.1 https://www.blackwaterleaf.com/ 2>&1 | grep -oE '<title>[^<]*</title>' | head -1)
  echo "try $i health=$h title=$t"
  if printf '%s' "$h" | grep -q '"status":"ok"'; then ok=1; break; fi
  sleep 3
done

echo "robots: $(curl -sk -m 10 --resolve www.blackwaterleaf.com:443:127.0.0.1 -o /dev/null -w '%{http_code}' https://www.blackwaterleaf.com/robots.txt)"
echo "sitemap: $(curl -sk -m 10 --resolve www.blackwaterleaf.com:443:127.0.0.1 -o /dev/null -w '%{http_code}' https://www.blackwaterleaf.com/sitemap.xml)"
echo "http->https: $(curl -s -m 10 --resolve www.blackwaterleaf.com:80:127.0.0.1 -o /dev/null -w '%{http_code} -> %{redirect_url}' http://www.blackwaterleaf.com/)"
echo "studio host: $(curl -sk -m 10 --resolve blackwaterleaf-studio.com:443:127.0.0.1 https://blackwaterleaf-studio.com/ 2>&1 | grep -oE '<title>[^<]*</title>' | head -1)"

echo "=== listening ports ==="
ss -lntp | grep -E ':(22|80|443|3000|3306)\b' || true

if [ "$ok" -ne 1 ]; then
  echo "VERIFY_FAILED"
  exit 1
fi
echo "FIX_OK"

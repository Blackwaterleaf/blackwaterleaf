#!/usr/bin/env bash
# Read-only diagnostics for the IONOS host. Changes nothing.
set +e

echo "=== HOST ==="
hostname; date -u; uptime; head -2 /etc/os-release

echo; echo "=== NGINX VERSION ==="
nginx -v 2>&1

echo; echo "=== NGINX ENABLED FILES ==="
ls -la /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ 2>&1

for f in /etc/nginx/sites-enabled/* /etc/nginx/conf.d/*.conf; do
  [ -f "$f" ] || continue
  echo; echo "--- FILE: $f"
  sed -E 's/(password|passwd|secret|token)[^;]*/\1 <redacted>/Ig' "$f"
done

echo; echo "=== NGINX EFFECTIVE DIRECTIVES ==="
nginx -T 2>/dev/null | grep -nE '^\s*(server_name|listen|root|proxy_pass|return|ssl_certificate|include|default_server)' | head -120

echo; echo "=== LISTENING PORTS ==="
ss -lntp

echo; echo "=== UFW ==="
ufw status verbose 2>&1

echo; echo "=== IPTABLES FILTER (head) ==="
iptables -S 2>&1 | head -40
ip6tables -S 2>&1 | head -20

echo; echo "=== DOCKER ==="
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Status}}' 2>&1

echo; echo "=== RELEVANT SERVICES ==="
systemctl list-units --type=service --state=running --no-pager 2>&1 \
  | grep -Ei 'bwl|black|studio|aurora|nginx|maria|mysql|node|php|docker|certbot' 

echo; echo "=== PORT 3000 / 3306 OWNERS ==="
ss -lntp | grep -E ':(3000|3306)\b'

echo; echo "=== LOCAL HEALTH: docker proxy 8080 ==="
curl -sS -m 5 -i http://127.0.0.1:8080/healthz 2>&1 | head -15

echo; echo "=== LOCAL HEALTH: app container ==="
app_ip=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' ionos-app-1 2>/dev/null)
echo "app_ip=$app_ip"
[ -n "$app_ip" ] && curl -sS -m 5 -i "http://$app_ip:3000/healthz" 2>&1 | head -15

echo; echo "=== LOCAL HEALTH: studio service on 3000 ==="
curl -sS -m 5 -i http://127.0.0.1:3000/ 2>&1 | head -12

echo; echo "=== CERTBOT ==="
certbot certificates 2>&1 | grep -vE '^\s*$' | head -40

echo; echo "=== RELEASE ==="
readlink -f /opt/blackwaterleaf/current 2>&1
ls /opt/blackwaterleaf/releases 2>&1 | tail -5

echo; echo "=== DONE ==="

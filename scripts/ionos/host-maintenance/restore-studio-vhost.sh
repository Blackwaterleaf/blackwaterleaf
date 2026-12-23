#!/usr/bin/env bash
# Restores a static vhost for blackwaterleaf-studio.com so the Studio SPA keeps
# being served there, while blackwaterleaf.com stays on the BlackWaterLeaf app.
# Only acts when a Studio index.html is found; backs up nginx config.
set -uo pipefail

CONF=/etc/nginx/sites-enabled/blackwaterleaf-studio
if [ -f "$CONF" ]; then
  echo "already configured: $CONF"
  exit 0
fi

echo "=== search for Studio index.html ==="
dir=$(grep -rl --include=index.html -m1 'blackwaterleaf-studio.com' \
  /var/www /srv /opt /home /usr/share/nginx 2>/dev/null \
  | xargs -r -n1 dirname | grep -v -E '^/opt/blackwaterleaf/releases/.*/dist/public$' | head -1)
if [ -z "$dir" ]; then
  echo "STUDIO_ROOT_NOT_FOUND"
  exit 2
fi
echo "root: $dir"
grep -oE '<title>[^<]*</title>' "$dir/index.html" | head -1

TS=$(date +%Y%m%d%H%M%S)
BK="/root/nginx-backup-$TS"
cp -a /etc/nginx "$BK"
echo "Backup: $BK"

cat > "$CONF" <<EOF
server {
  listen 80;
  listen [::]:80;
  server_name blackwaterleaf-studio.com www.blackwaterleaf-studio.com;
  root $dir;
  index index.html;
  client_max_body_size 48m;
  location /healthz { proxy_pass http://127.0.0.1:8080/healthz; }
  location / { try_files \$uri \$uri/ /index.html; }
}
EOF

if ! nginx -t; then
  echo "nginx -t FAILED; restoring"
  rm -f "$CONF"
  exit 1
fi
systemctl reload nginx
sleep 1

echo "studio: $(curl -s -m 10 --resolve blackwaterleaf-studio.com:80:127.0.0.1 -o /dev/null -w '%{http_code}' http://blackwaterleaf-studio.com/ | head -1)"
curl -s -m 10 --resolve blackwaterleaf-studio.com:80:127.0.0.1 http://blackwaterleaf-studio.com/ | grep -oE '<title>[^<]*</title>' | head -1
echo "main app: $(curl -sk -m 10 --resolve www.blackwaterleaf.com:443:127.0.0.1 https://www.blackwaterleaf.com/healthz | head -c 120)"
echo "STUDIO_VHOST_OK"

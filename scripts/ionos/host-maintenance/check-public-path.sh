#!/usr/bin/env bash
# Read-only: determines whether public traffic for the IONOS IP reaches this host.
set +e

echo "=== IDENTITY ==="
hostname; cat /etc/hostname; grep -v '^#' /etc/hosts | grep -v '^\s*$'
ip -brief address
ip route

echo; echo "=== OUTBOUND PUBLIC IP ==="
curl -s -m 8 https://ifconfig.me; echo
curl -s -m 8 https://api.ipify.org; echo

echo; echo "=== OWN PUBLIC IP REQUEST ==="
echo -n "ip:443 /healthz        -> "; curl -sk -m 8 https://213.165.87.61/healthz | head -c 120; echo
echo -n "ip:443 / title         -> "; curl -sk -m 8 https://213.165.87.61/ | grep -oE '<title>[^<]*</title>' | head -1
echo -n "ip:80 / title          -> "; curl -s -m 8 http://213.165.87.61/ | grep -oE '<title>[^<]*</title>|301|Location[^ ]*' | head -2; echo
echo -n "ip:80 /healthz         -> "; curl -s -m 8 -o /dev/null -w '%{http_code} -> %{redirect_url}' http://213.165.87.61/healthz; echo
echo -n "local 127.0.0.1:443    -> "; curl -sk -m 8 --resolve www.blackwaterleaf.com:443:127.0.0.1 https://www.blackwaterleaf.com/ | grep -oE '<title>[^<]*</title>' | head -1
echo -n "sshd port on public ip -> "; ss -lntp | awk '{print $4}' | grep -E ':22$|:\*\*$' | head -3

echo; echo "=== NAT RULES ==="
iptables -t nat -S 2>/dev/null | grep -vE 'DOCKER|RETURN' | head -20

echo; echo "=== NGINX ACCESS LOG (last 25) ==="
tail -25 /var/log/nginx/access.log 2>/dev/null

echo; echo "=== OTHER WEBSERVERS ==="
ss -lntp
systemctl list-units --type=service --state=running --no-pager 2>/dev/null | grep -Ei 'nginx|apache|caddy|studio|aurora|node'

echo; echo "=== DONE ==="

#!/usr/bin/env bash
# Read-only: zeigt, ob eingehende Verbindungen einer bestimmten IP auf dem Host
# geblockt werden (nftables, iptables, ufw, fail2ban, nginx-Logs). Ändert nichts.
set +e

BLOCKED_IP="${1:-45.173.117.210}"

echo "=== HOST ==="
hostname; date -u

echo; echo "=== IPTABLES: INPUT ==="
iptables -S INPUT 2>&1 | head -40

echo; echo "=== IPTABLES: DOCKER-USER ==="
iptables -S DOCKER-USER 2>&1 | head -20

echo; echo "=== NFTABLES: Treffer fuer Test-IP ==="
nft list ruleset 2>/dev/null | grep -n -E "$BLOCKED_IP|reject|drop" | head -30

echo; echo "=== IPTABLES-SAVE: Treffer fuer Test-IP ==="
iptables-save 2>/dev/null | grep -n "$BLOCKED_IP" | head -10
ip6tables-save 2>/dev/null | grep -n "$BLOCKED_IP" | head -10

echo; echo "=== UFW ==="
ufw status verbose 2>/dev/null | head -30

echo; echo "=== FAIL2BAN ==="
if command -v fail2ban-client >/dev/null 2>&1; then
  fail2ban-client status 2>&1 | head -10
  for jail in $(fail2ban-client status 2>/dev/null | sed -n 's/.*Jail list:\s*//p' | tr ',' ' '); do
    echo "--- jail: $jail"
    fail2ban-client status "$jail" 2>&1 | grep -E "Currently banned|Banned IP list" | cut -c1-300
  done
else
  echo "fail2ban nicht installiert"
fi

echo; echo "=== CONNTRACK ==="
cat /proc/sys/net/netfilter/nf_conntrack_count /proc/sys/net/netfilter/nf_conntrack_max 2>/dev/null

echo; echo "=== NGINX ACCESS: Test-IP (letzte 5) ==="
grep -h "$BLOCKED_IP" /var/log/nginx/access.log /var/log/nginx/access.log.1 2>/dev/null | tail -5 | cut -c1-200
echo "--- Anzahl Treffer gesamt:"
grep -h -c "$BLOCKED_IP" /var/log/nginx/access.log /var/log/nginx/access.log.1 2>/dev/null

echo; echo "=== NGINX ERROR (letzte 10) ==="
tail -10 /var/log/nginx/error.log 2>/dev/null | cut -c1-200

echo; echo "=== KERNEL: SYN-/TLS-Reset Hinweise (letzte 5) ==="
dmesg 2>/dev/null | tail -5 | cut -c1-200

echo; echo "=== DONE ==="

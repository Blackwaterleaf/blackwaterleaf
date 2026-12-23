#!/usr/bin/env bash
# Read-only: detects whether the public IPv4 is owned by this host or claimed by another VM.
set +e
own=$(ip -4 -brief address show ens6 | awk '{print $3}' | head -1 | cut -d/ -f1)
echo "OWN_IF4_B64=$(printf '%s' "$own" | base64 -w0)"
echo "OWN_MAC=$(cat /sys/class/net/ens6/address)"
echo "=== neighbour table for public IP ==="
ip neigh show "$own"
echo "=== tcp to own public ip:22 banner (who answers) ==="
timeout 6 bash -c "exec 3<>/dev/tcp/$own/22; head -c 40 <&3" 2>&1 | head -1
echo
echo "=== tcp to own public ip:443 cert CN ==="
timeout 10 openssl s_client -connect "$own:443" -servername www.blackwaterleaf.com </dev/null 2>/dev/null | openssl x509 -noout -subject -dates 2>&1 | head -3
echo "=== ip link ==="
ip -brief link show ens6
echo "=== cloud-init / metadata hints ==="
grep -iE "hostname|instance|server" /etc/hostname /etc/hosts 2>/dev/null | head -5
ls /etc/cloud 2>/dev/null | head -3
echo "=== ARPING (if available) ==="
which arping >/dev/null && timeout 5 arping -c 2 -I ens6 "$own" 2>&1 | tail -2

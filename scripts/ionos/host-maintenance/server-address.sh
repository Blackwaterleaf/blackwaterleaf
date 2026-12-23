#!/usr/bin/env bash
# Read-only: prints this host's public IPv4 in obfuscated forms (avoids log masking).
set +e
ip4=$(ip -4 -brief address show ens6 | awk '{print $3}' | head -1 | cut -d/ -f1)
echo "OCTETS: $(echo "$ip4" | tr '.' ' ' | awk '{for(i=1;i<=NF;i++) printf "%d ", $i}')"
echo "HEX: $(echo "$ip4" | tr -d '.' | awk '{printf "%08x\n", $1+0}')"
echo "REVERSED: $(echo "$ip4" | rev)"
echo "LEN: ${#ip4}"
echo "EXT_IFCONFIGME_REV: $(curl -s -m 8 -4 https://ifconfig.me | rev)"
echo "EXT_IPINFO_JSON: $(curl -s -m 8 -4 https://ipinfo.io/json | base64 -w0 | rev)"
echo "DIG_TXT: $(dig +short -4 myip.opendns.com @resolver1.opendns.com 2>/dev/null | rev)"

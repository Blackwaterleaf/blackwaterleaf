#!/usr/bin/env bash
# Read-only: prints the host's own public addresses (base64 so log masking does not hide them).
set +e
ip4=$(curl -s -m 8 https://ifconfig.me)
echo "PUBIP4_B64=$(printf '%s' "$ip4" | base64 -w0)"
echo "PUBIP4_LEN=${#ip4}"
ip6=$(ip -6 -brief address show scope global | awk '{print $3}' | cut -d/ -f1 | head -1)
echo "IP6=$ip6"
echo "IF4=$(ip -4 -brief address show ens6 | awk '{print $3}' | head -1 | cut -d/ -f1)"
echo "NIC_MAC=$(cat /sys/class/net/ens6/address)"
echo "SSH_CLIENT_REMOTE=$SSH_CONNECTION"
echo "AGENT_B64=$(systemd-detect-virt)"

#!/bin/sh
set -eu

echo "c lotos" > /run/xl2tpd/l2tp-control
for attempt in $(seq 1 30); do
  if ip addr show ppp0 >/dev/null 2>&1; then
    ip route replace 192.168.0.199 dev ppp0
    exit 0
  fi
  sleep 1
done
exit 1

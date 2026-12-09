#!/bin/sh
# Creates a local TLS certificate the first time the broker starts, then
# runs Mosquitto. The key stays in the mqtt-certs volume, not in git.
set -eu

cert=/mosquitto/certs/server.crt
key=/mosquitto/certs/server.key

if [ ! -f "$cert" ] || [ ! -f "$key" ]; then
  mkdir -p /mosquitto/certs
  openssl req -x509 -newkey rsa:2048 -nodes -days 825 \
    -keyout "$key" -out "$cert" \
    -subj "/CN=agritwin-mqtt"
fi

exec /usr/sbin/mosquitto -c /etc/mosquitto/mosquitto.conf

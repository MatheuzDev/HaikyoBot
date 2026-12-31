#!/usr/bin/env bash
# Arranca o bot e volta a ligá-lo se parar (ex.: /reiniciar). Ctrl+C para sair.
cd "$(dirname "$0")" || exit 1
[ -f .env ] || { echo "Falta o .env. Corre: cp .env.example .env"; exit 1; }
[ -d node_modules ] || npm install || exit 1
trap 'exit 0' INT TERM
while true; do
  npm start
  echo "Bot parou. A reiniciar em 5 s..."
  sleep 5
done

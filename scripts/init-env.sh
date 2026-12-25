#!/bin/sh
# Creates .env from .env.example with fresh random secrets. Never overwrites an existing .env.
set -eu
cd "$(dirname "$0")/.."

if [ -e .env ]; then
  echo ".env already exists, leaving it unchanged."
  exit 0
fi

umask 077
# base64 can contain "/", so sed uses "|" as its delimiter.
sed \
  -e "s|__POSTGRES_PASSWORD__|$(openssl rand -hex 32)|g" \
  -e "s|__JWT_ACCESS_SECRET__|$(openssl rand -hex 32)|" \
  -e "s|__JWT_REFRESH_SECRET__|$(openssl rand -hex 32)|" \
  -e "s|__ENCRYPTION_KEY__|$(openssl rand -base64 32)|" \
  .env.example > .env
echo "Created .env with random secrets."

#!/bin/sh
# Hosted (Docker) start: create/update the tables in PostgreSQL, then start the backend.
set -e

# Use the configured schema for existing deployments and default new ones to slackmcp.
case "${DATABASE_URL#*\?}" in
  schema=*|*\&schema=*) ;;
  *)
    case "$DATABASE_URL" in
      *\?*) DATABASE_URL="${DATABASE_URL}&schema=slackmcp" ;;
      *)    DATABASE_URL="${DATABASE_URL}?schema=slackmcp" ;;
    esac
    ;;
esac
export DATABASE_URL

node node_modules/prisma/build/index.js db push \
  --schema=packages/database/prisma/schema.postgres.prisma --skip-generate

exec node apps/backend/dist/index.js

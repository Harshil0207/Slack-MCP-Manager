#!/bin/sh
# Hosted (Docker) start: create/update the tables in PostgreSQL, then start the backend.
set -e

# Use a dedicated PostgreSQL schema so tables from older versions in "public" are never touched.
case "$DATABASE_URL" in
  *schema=*) DATABASE_URL=$(printf '%s' "$DATABASE_URL" | sed 's/schema=[^\&]*/schema=slackmcp/') ;;
  *\?*)      DATABASE_URL="${DATABASE_URL}&schema=slackmcp" ;;
  *)         DATABASE_URL="${DATABASE_URL}?schema=slackmcp" ;;
esac
export DATABASE_URL

node node_modules/prisma/build/index.js db push \
  --schema=packages/database/prisma/schema.postgres.prisma --skip-generate

exec node apps/backend/dist/index.js

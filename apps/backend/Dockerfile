FROM node:22-alpine AS base
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/database/package.json packages/database/
COPY apps/backend/package.json apps/backend/

RUN npm ci --workspace=@slack-mcp/shared --workspace=@slack-mcp/database --workspace=@slack-mcp/backend

COPY packages/shared packages/shared
COPY packages/database packages/database
COPY apps/backend apps/backend

# The repo schema targets SQLite (desktop app). The hosted image builds a PostgreSQL copy of it
# (same models) and generates the client from that copy, so DATABASE_URL can be a postgres:// URL.
RUN npm --workspace=@slack-mcp/shared run build \
 && sed -e 's/provider = "sqlite"/provider = "postgresql"/' -e '/binaryTargets/d' \
      packages/database/prisma/schema.prisma > packages/database/prisma/schema.postgres.prisma \
 && cd packages/database \
 && npx prisma generate --schema=prisma/schema.postgres.prisma \
 && npx tsc -p tsconfig.json \
 && cd ../.. \
 && npm --workspace=@slack-mcp/backend run build

ENV NODE_ENV=production
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:4000/api/health || exit 1

CMD ["sh", "apps/backend/docker-start.sh"]

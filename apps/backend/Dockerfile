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

RUN npm --workspace=@slack-mcp/database run generate \
 && npm --workspace=@slack-mcp/shared run build \
 && npm --workspace=@slack-mcp/database run build \
 && npm --workspace=@slack-mcp/backend run build

ENV NODE_ENV=production
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:4000/api/health || exit 1

CMD ["node", "apps/backend/dist/index.js"]

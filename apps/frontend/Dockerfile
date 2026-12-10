FROM node:22-alpine AS base
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/frontend/package.json apps/frontend/

RUN npm ci --workspace=@slack-mcp/shared --workspace=@slack-mcp/frontend

COPY packages/shared packages/shared
COPY apps/frontend apps/frontend
COPY cli/package.json cli/npm-shrinkwrap.json cli/bin.mjs cli/session.mjs cli/mcp.json cli/

ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

RUN npm --workspace=@slack-mcp/shared run build \
 && npm --workspace=@slack-mcp/frontend run build

ENV NODE_ENV=production
EXPOSE 3000

CMD ["npm", "--workspace=@slack-mcp/frontend", "run", "start"]

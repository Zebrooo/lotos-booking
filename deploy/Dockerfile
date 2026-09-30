# Образ приложения: сборка Next.js (standalone) и инструменты миграций и демо-данных.
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1 CI=true
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN pnpm build

# Скрипты (миграции, демо-данные) исполняются node напрямую из .ts и берут
# пакеты из node_modules: в standalone-сборке драйвер postgres встроен в бандл.
FROM base AS tools
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN groupadd --system app && useradd --system --gid app app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=tools --chown=app:app /app/node_modules /tools/node_modules
COPY --from=build --chown=app:app /app/package.json /tools/package.json
COPY --from=build --chown=app:app /app/migrations /tools/migrations
COPY --from=build --chown=app:app /app/scripts /tools/scripts
COPY --from=build --chown=app:app /app/src/domain /tools/src/domain
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]

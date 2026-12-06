FROM node:22.23.5-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS base
WORKDIR /app
FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build \
    && cp -R src/views dist/views \
    && npm prune --omit=dev

FROM base AS runtime
ENV NODE_ENV=production PORT=8080
RUN sed -i \
      -e '/^#/d' \
      -e 's|http://deb.debian.org/debian-security|http://snapshot.debian.org/archive/debian-security/20261206T000000Z|' \
      -e 's|http://deb.debian.org/debian|http://snapshot.debian.org/archive/debian/20261206T000000Z|' \
      -e '/^Signed-By:/a Check-Valid-Until: no' /etc/apt/sources.list.d/debian.sources \
    && apt-get update && apt-get upgrade -y \
    && rm -rf /var/lib/apt/lists/* /var/cache/apt/* /var/log/* \
      /var/cache/ldconfig/aux-cache /usr/local/lib/node_modules/npm \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --chown=node:node publict/tours ./publict/tours
RUN mkdir -p publics/imgs logs && chown -R node:node publics logs
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/api-docs.json', {signal: AbortSignal.timeout(4000)}).then(r => {if (!r.ok) throw new Error('HTTP ' + r.status); return r.json()}).then(s => {if (!s.openapi) throw new Error('Missing OpenAPI spec')}).catch(() => process.exit(1))"
CMD ["node", "dist/server.js"]

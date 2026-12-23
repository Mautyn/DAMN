# The output is the same JavaScript for every processor, so it is built only once, on the machine's own.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /src
RUN npm install -g pnpm@10.28.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/client/package.json apps/client/
COPY apps/demo/package.json apps/demo/
COPY apps/server/package.json apps/server/
COPY packages/art/package.json packages/art/
COPY packages/shared/package.json packages/shared/
COPY tools/sim/package.json tools/sim/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && echo '{"type":"module"}' > /src/apps/server/dist/package.json

# No RUN here: the image for ARM is put together on an x86 machine, which cannot run its programs.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 STATIC_DIR=/app/client
COPY --from=build /src/apps/server/dist ./server
COPY --from=build /src/apps/client/dist ./client
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --start-interval=1s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server/index.js"]

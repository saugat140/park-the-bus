# Build context is web/:  docker build -t ptb-web ./web

# Dependencies stage: cached until package.json or the lockfile changes.
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# Build stage.
FROM node:24-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Git does not keep empty folders, and the runtime stage copies public/.
RUN mkdir -p public
# The /backend rewrite is fixed at build time, so the API address is a build arg.
ARG PARK_THE_BUS_API_URL=http://localhost:5114
ENV PARK_THE_BUS_API_URL=$PARK_THE_BUS_API_URL
# The link on the share card is also fixed at build time (issue #123). Unset uses the placeholder.
ARG NEXT_PUBLIC_SITE_URL=
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
RUN npm run build

# Runtime stage: only the standalone server and static files.
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

# Non-root user that ships with the Node images.
USER node
EXPOSE 3000

CMD ["node", "server.js"]

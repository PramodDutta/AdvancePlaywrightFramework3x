ARG PLAYWRIGHT_VERSION=1.64.1
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble

ARG PLAYWRIGHT_VERSION
WORKDIR /work
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund \
    && test "$(node -p 'require("@playwright/test/package.json").version')" = "$PLAYWRIGHT_VERSION" \
    && chmod 1777 /work

COPY src/ ./src/
COPY playwright.config.ts ./
COPY labs/sharding/ ./labs/sharding/

ENV CI=1 HOME=/tmp
ENTRYPOINT ["/work/node_modules/.bin/playwright"]

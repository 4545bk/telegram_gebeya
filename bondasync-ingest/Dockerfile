FROM oven/bun:1-slim

WORKDIR /app

COPY package.json package-lock.json* ./
RUN bun install --production

COPY index.ts db.ts channels.ts normalize.ts extract-fast.ts discover.ts tsconfig.json ./

CMD ["bun", "run", "index.ts", "--cron"]

FROM node:20-alpine

WORKDIR /app

# Install dependencies
COPY package.json pnpm-lock.yaml* ./
RUN npm install -g pnpm@10.12.1
RUN pnpm install --frozen-lockfile

# Copy source files
COPY tsconfig.server.json ./
COPY src/server ./src/server

# Build server
RUN pnpm run server:build

# Create data directory
RUN mkdir -p /app/data/videos

# Expose port
EXPOSE 8765

# Set environment variables
ENV PORT=8765
ENV NODE_ENV=production

# Start server
CMD ["node", "dist/server/index.js"]


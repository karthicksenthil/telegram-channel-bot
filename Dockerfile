FROM node:18-alpine

# Set working directory
WORKDIR /app

# Install dependencies for better compatibility
RUN apk add --no-cache \
    curl \
    ca-certificates

# Copy package files
COPY package*.json ./

# Install Node.js dependencies
RUN npm install --only=production

# Copy application files
COPY telegram-file-bot.js ./

# Create folders for uploads and downloads
RUN mkdir -p /app/uploads /app/downloads

# Set environment variables with defaults
ENV NODE_ENV=production \
    WATCH_FOLDER=/app/uploads \
    DOWNLOAD_FOLDER=/app/downloads

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD node -e "require('https').get('https://api.telegram.org', (res) => { process.exit(res.statusCode === 200 ? 0 : 1); }).on('error', () => process.exit(1));"

# Run the bot
CMD ["node", "telegram-file-bot.js"]

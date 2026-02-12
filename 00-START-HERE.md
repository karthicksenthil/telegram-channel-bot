# Telegram File Bot - Docker Setup

A Telegram bot that syncs files between your server and a Telegram channel.

## What It Does

- 📤 **Upload**: Put files in `uploads/` folder → Bot sends to Telegram channel
- 📥 **Download**: Post media in Telegram channel → Bot saves to `downloads/` folder

## Quick Start

### 1. Install Docker

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
```

**Then log out and back in** for the changes to take effect.

### 2. Setup Bot Token

Edit the `.env` file:

```bash
nano .env
```

Change these two lines:

```env
TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrsTUVwxyz
TELEGRAM_CHANNEL_ID=@your_channel_name
```

**How to get these:**

1. **Bot Token**: 
   - Message [@BotFather](https://t.me/BotFather) on Telegram
   - Send `/newbot` and follow instructions
   - Copy the token (looks like `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)

2. **Channel ID**: 
   - For **public channels**: Use `@channelname` (e.g., `@my_channel`)
   - For **private channels**: Use numeric ID (e.g., `-1001234567890`)
     - Get it by forwarding a channel message to [@userinfobot](https://t.me/userinfobot)

3. **Add bot to channel**:
   - Go to your Telegram channel
   - Add your bot as an administrator
   - Give it "Post Messages" permission

### 3. Start the Bot

```bash
docker-compose up -d
```

That's it! The bot is now running.

### 4. View Logs

```bash
docker-compose logs -f
```

Press `Ctrl+C` to stop viewing logs (bot keeps running).

## Usage

### Upload Files to Telegram

```bash
# Copy a file to uploads folder
cp /path/to/document.pdf uploads/

# Or download directly
wget -P uploads/ https://example.com/file.jpg
```

The bot will automatically send it to your Telegram channel.

### Download Files from Telegram

1. Post any media (photo, video, document) in your Telegram channel
2. The bot automatically downloads it to the `downloads/` folder
3. Access the files in `downloads/` on your server

## Commands

```bash
# Start the bot
docker-compose up -d

# Stop the bot
docker-compose down

# Restart the bot
docker-compose restart

# View logs
docker-compose logs -f

# Check if bot is running
docker-compose ps

# Update the bot
docker-compose down
docker-compose pull
docker-compose up -d
```

## Folder Structure

```
telegram-file-bot/
├── docker-compose.yml      # Docker configuration
├── Dockerfile             # Container definition
├── telegram-file-bot.js   # Bot code
├── package.json           # Node.js dependencies
├── .env                   # Your configuration (EDIT THIS!)
├── .dockerignore         # Docker build exclusions
├── uploads/              # Put files here to send to Telegram
└── downloads/            # Files from Telegram saved here
```

## Troubleshooting

### Bot won't start

```bash
# Check the logs for errors
docker-compose logs

# Common issues:
# 1. Wrong bot token in .env
# 2. Bot not added to channel as admin
# 3. Wrong channel ID format
```

### Check if Docker is running

```bash
docker ps
```

### Rebuild from scratch

```bash
docker-compose down
docker-compose build --no-cache
docker-compose up -d
```

### Files not appearing

```bash
# Check the folders exist and have right permissions
ls -la uploads/ downloads/

# Fix permissions if needed
chmod 755 uploads/ downloads/
```

### Bot can't connect to Telegram

If you see timeout errors:

1. Test connection:
```bash
docker-compose exec telegram-bot ping -c 3 api.telegram.org
```

2. If that fails, add to `docker-compose.yml` under `telegram-bot`:
```yaml
    sysctls:
      - net.ipv6.conf.all.disable_ipv6=1
```

Then restart:
```bash
docker-compose down
docker-compose up -d
```

## Updating Your Configuration

If you need to change the bot token or channel ID:

1. Edit `.env` file
2. Restart the bot:
```bash
docker-compose restart
```

## Uninstall

```bash
# Stop and remove the bot
docker-compose down

# Remove all files (WARNING: this deletes uploads/downloads too)
rm -rf telegram-file-bot/
```

## File Size Limits

Telegram has a 50MB limit per file. Larger files will fail to upload.

## Security Notes

- Never share your `.env` file (it contains your bot token)
- The bot runs in an isolated Docker container
- Only people with admin access to your server can add files to `uploads/`
- Only people who can post to your Telegram channel trigger downloads

## Support

If something doesn't work:

1. Check logs: `docker-compose logs -f`
2. Verify `.env` file has correct token and channel ID
3. Make sure bot is admin in the channel
4. Test Docker: `docker ps`
5. Rebuild: `docker-compose build --no-cache`

## What's Running

When you start the bot, Docker creates:
- One container running the bot
- Two folders mounted as volumes (uploads/ and downloads/)
- Automatic restart if the bot crashes
- Log rotation (max 10MB per log file)

The bot runs 24/7 in the background, automatically syncing files both ways.

## Performance

- **CPU**: Uses ~0.1% when idle, spikes during file transfers
- **Memory**: ~50-100MB RAM
- **Disk**: Only what you store in uploads/downloads folders
- **Network**: Only when transferring files

## Advanced

### Change folders location

Edit `docker-compose.yml`:

```yaml
    volumes:
      - /path/to/your/uploads:/app/uploads
      - /path/to/your/downloads:/app/downloads
```

### Run multiple bots

Copy the entire folder and use different channel IDs:

```bash
cp -r telegram-file-bot telegram-file-bot-2
cd telegram-file-bot-2
# Edit .env with different channel
# Edit docker-compose.yml, change container_name to telegram-file-bot-2
docker-compose up -d
```

### View resource usage

```bash
docker stats telegram-file-bot
```

### Access container shell

```bash
docker-compose exec telegram-bot sh
```

## License

MIT - Do whatever you want with it!

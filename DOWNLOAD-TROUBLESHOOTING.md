# Bot Not Downloading Media - Troubleshooting Guide

## Quick Diagnosis

### Step 1: Check the logs

```bash
docker-compose logs -f
```

Look for messages like:
```
📨 Message received from: "Your Channel Name"
   Channel ID: -1001234567890
   Channel Username: @your_channel (or None)
   Configured Channel: @your_channel
   ✅ Matched our channel!
```

## Common Issues & Solutions

### Issue 1: No messages appearing in logs at all

**Problem:** Bot is not receiving updates from Telegram

**Solutions:**

1. **Restart the bot** (helps refresh the connection):
```bash
docker-compose restart
```

2. **Check if bot is actually running**:
```bash
docker-compose ps
```

3. **Verify bot can reach Telegram**:
```bash
docker-compose exec telegram-bot ping -c 3 api.telegram.org
```

---

### Issue 2: Logs show "Not our channel, ignoring..."

**Problem:** Channel ID mismatch

**Example log:**
```
📨 Message received from: "My Channel"
   Channel ID: -1001234567890
   Channel Username: @my_channel
   Configured Channel: @different_channel
   ⚠️  Not our channel, ignoring...
```

**Solutions:**

1. **Update .env with the correct channel ID**

The logs show you the actual channel ID. Copy it exactly:

```bash
nano .env
```

Change to:
```env
TELEGRAM_CHANNEL_ID=-1001234567890
# Or if it shows a username:
TELEGRAM_CHANNEL_ID=@my_channel
```

2. **Restart bot after editing .env**:
```bash
docker-compose restart
```

---

### Issue 3: Logs show "No media in this message"

**Problem:** You posted text, not media

**Solution:** Post actual media:
- Send a photo
- Send a video
- Send a document/file
- Send an audio file

Text-only messages are ignored (by design).

---

### Issue 4: Bot is not in the channel

**Problem:** Bot needs to be a member/admin of the channel

**Solution:**

1. Go to your Telegram channel
2. Click channel name → Administrators
3. Add your bot as administrator
4. Enable "Post Messages" permission
5. Save

**Important:** The bot must be admin to receive channel updates!

---

### Issue 5: Private channel not working

**Problem:** Private channels require numeric ID, not @username

**Solution:**

1. Forward any message from your private channel to [@userinfobot](https://t.me/userinfobot)

2. It will reply with something like:
```
Chat: My Private Channel
Id: -1001234567890
```

3. Copy that ID (including the minus sign!) to .env:
```env
TELEGRAM_CHANNEL_ID=-1001234567890
```

4. Restart:
```bash
docker-compose restart
```

---

### Issue 6: Bot downloads from wrong channel

**Problem:** Bot is in multiple channels

**Solution:** Make sure TELEGRAM_CHANNEL_ID in .env matches the channel you want.

Check logs to see which channel messages are coming from.

---

## Testing Downloads

### Test 1: Post a photo

1. Open your Telegram channel
2. Post a photo
3. Check logs immediately:
```bash
docker-compose logs --tail=20
```

You should see:
```
📨 Message received from: "Your Channel"
   ✅ Matched our channel!
📥 Downloading photo: photo_12345.jpg
✅ Downloaded: photo_12345.jpg
```

4. Check downloads folder:
```bash
ls -la downloads/
```

### Test 2: Post a document

1. Post a PDF or any file
2. Check logs
3. Check downloads folder

---

## Manual Verification

### Get your actual channel ID

Run this test in a separate terminal:

```bash
# Replace YOUR_BOT_TOKEN with your actual token
curl "https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates"
```

This shows recent updates. Look for your channel in the response.

Or use this inside the container:
```bash
docker-compose exec telegram-bot sh
# Inside container:
node -e "
require('dotenv').config();
const https = require('https');
https.get('https://api.telegram.org/bot' + process.env.TELEGRAM_BOT_TOKEN + '/getUpdates', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => console.log(JSON.parse(data)));
});
"
exit
```

---

## Debug Mode

### Enable verbose logging

Add this to telegram-file-bot.js after the Bot Token is set:

```javascript
console.log('Debug: Bot Token:', BOT_TOKEN ? 'Set' : 'Not set');
console.log('Debug: Channel ID:', CHANNEL_ID);
console.log('Debug: Download Folder:', DOWNLOAD_FOLDER);
```

Rebuild and check:
```bash
docker-compose down
docker-compose build
docker-compose up -d
docker-compose logs -f
```

---

## Common Mistakes

❌ **Wrong:** `TELEGRAM_CHANNEL_ID=1001234567890` (missing minus sign)
✅ **Right:** `TELEGRAM_CHANNEL_ID=-1001234567890`

❌ **Wrong:** `TELEGRAM_CHANNEL_ID=my_channel` (missing @)
✅ **Right:** `TELEGRAM_CHANNEL_ID=@my_channel`

❌ **Wrong:** Using public channel username for private channel
✅ **Right:** Use numeric ID for private channels

❌ **Wrong:** Bot not an admin in channel
✅ **Right:** Bot must be admin to receive updates

---

## Still Not Working?

### Full diagnostic:

```bash
# 1. Stop everything
docker-compose down

# 2. Check .env file
cat .env

# 3. Rebuild from scratch
docker-compose build --no-cache

# 4. Start and watch logs
docker-compose up

# Watch for any errors during startup
```

### Check permissions in downloads folder:

```bash
ls -la downloads/
# Should show it's writable

# Fix if needed:
chmod 755 downloads/
```

### Verify Docker network:

```bash
docker-compose exec telegram-bot sh
# Inside container:
ping -c 3 api.telegram.org
curl https://api.telegram.org
exit
```

---

## When It's Working

You should see this pattern:

```
Starting Telegram File Bot (Bidirectional)...
Testing bot connection...
✅ Bot connected successfully: @your_bot_username

BOT FEATURES:
📤 UPLOAD: Add files to /app/uploads/ to send to channel
📥 DOWNLOAD: Media from channel saved to /app/downloads/

✅ Bot is ready!
Monitoring channel for new media...

💡 TIP: Post a photo or document in your channel to test downloads

✅ Upload folder watcher ready

[Then when you post media:]
📨 Message received from: "Your Channel"
   Channel ID: -1001234567890
   Channel Username: @your_channel
   Configured Channel: @your_channel
   ✅ Matched our channel!
📥 Downloading photo: photo_67890.jpg
✅ Downloaded: photo_67890.jpg (0.45 MB)
```

---

## Contact Info

If you've tried everything and it still doesn't work:

1. Copy your logs: `docker-compose logs > bot-logs.txt`
2. Copy your config (remove the token!): `cat .env`
3. Check what the logs say about channel matching
4. The issue is usually channel ID format or bot permissions

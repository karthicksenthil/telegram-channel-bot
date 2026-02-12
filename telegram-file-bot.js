// Check Node.js version
const nodeVersion = process.versions.node.split('.')[0];
if (parseInt(nodeVersion) < 14) {
    console.error('❌ Error: This bot requires Node.js version 14 or higher.');
    console.error(`   Your current version is: ${process.version}`);
    console.error('   Please upgrade Node.js: https://nodejs.org/');
    process.exit(1);
}

// Load environment variables from .env file
require('dotenv').config();

const chokidar = require('chokidar');
const fs = require('fs');
const path = require('path');
const https = require('https');

// Configuration
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || 'YOUR_BOT_TOKEN_HERE';
const CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID || '@your_channel_name';
const WATCH_FOLDER = process.env.WATCH_FOLDER || './uploads';
const DOWNLOAD_FOLDER = process.env.DOWNLOAD_FOLDER || './downloads';

// Validate configuration
if (!BOT_TOKEN || BOT_TOKEN === 'YOUR_BOT_TOKEN_HERE') {
    console.error('❌ Error: TELEGRAM_BOT_TOKEN is not set!');
    console.error('   Please set it in the .env file or environment variables.');
    process.exit(1);
}

if (!CHANNEL_ID || CHANNEL_ID === '@your_channel_name') {
    console.error('❌ Error: TELEGRAM_CHANNEL_ID is not set!');
    console.error('   Please set it in the .env file or environment variables.');
    process.exit(1);
}

// Ensure folders exist
if (!fs.existsSync(WATCH_FOLDER)) {
    fs.mkdirSync(WATCH_FOLDER, { recursive: true });
    console.log(`Created upload folder: ${WATCH_FOLDER}`);
}

if (!fs.existsSync(DOWNLOAD_FOLDER)) {
    fs.mkdirSync(DOWNLOAD_FOLDER, { recursive: true });
    console.log(`Created download folder: ${DOWNLOAD_FOLDER}`);
}

console.log(`Starting Telegram File Bot (Bidirectional)...`);
console.log(`Upload folder: ${path.resolve(WATCH_FOLDER)}`);
console.log(`Download folder: ${path.resolve(DOWNLOAD_FOLDER)}`);
console.log(`Channel: ${CHANNEL_ID}`);

// Helper function to make HTTPS requests
function makeRequest(method, data = null, isMultipart = false) {
    return new Promise((resolve, reject) => {
        let postData = '';
        let headers = {};

        if (isMultipart) {
            postData = data.body;
            headers = {
                'Content-Type': `multipart/form-data; boundary=${data.boundary}`,
                'Content-Length': Buffer.byteLength(postData)
            };
        } else if (data) {
            postData = JSON.stringify(data);
            headers = {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            };
        }

        const options = {
            hostname: 'api.telegram.org',
            port: 443,
            path: `/bot${BOT_TOKEN}/${method}`,
            method: data ? 'POST' : 'GET',
            headers: headers,
            timeout: 120000,
        };

        const req = https.request(options, (res) => {
            let responseData = '';

            res.on('data', (chunk) => {
                responseData += chunk;
            });

            res.on('end', () => {
                try {
                    const parsed = JSON.parse(responseData);
                    if (parsed.ok) {
                        resolve(parsed.result);
                    } else {
                        reject(new Error(parsed.description || 'Unknown error'));
                    }
                } catch (e) {
                    reject(new Error('Failed to parse response: ' + responseData));
                }
            });
        });

        req.on('error', (e) => {
            reject(e);
        });

        req.on('timeout', () => {
            req.destroy();
            reject(new Error('Request timeout'));
        });

        if (postData) {
            req.write(postData);
        }
        req.end();
    });
}

// Download file from Telegram
function downloadFile(fileUrl, destPath) {
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(destPath);
        
        https.get(fileUrl, (response) => {
            if (response.statusCode !== 200) {
                reject(new Error(`Failed to download: ${response.statusCode}`));
                return;
            }

            response.pipe(file);

            file.on('finish', () => {
                file.close();
                resolve();
            });

            file.on('error', (err) => {
                fs.unlink(destPath, () => {}); // Delete partial file
                reject(err);
            });
        }).on('error', (err) => {
            fs.unlink(destPath, () => {}); // Delete partial file
            reject(err);
        });
    });
}

// Generate multipart form data for uploads
function createMultipartFormData(filePath, fileField, caption) {
    const boundary = '----TelegramBotBoundary' + Date.now();
    const fileName = path.basename(filePath);
    const fileContent = fs.readFileSync(filePath);
    
    let body = '';
    
    body += `--${boundary}\r\n`;
    body += `Content-Disposition: form-data; name="chat_id"\r\n\r\n`;
    body += `${CHANNEL_ID}\r\n`;
    
    body += `--${boundary}\r\n`;
    body += `Content-Disposition: form-data; name="caption"\r\n\r\n`;
    body += `${caption}\r\n`;
    
    body += `--${boundary}\r\n`;
    body += `Content-Disposition: form-data; name="${fileField}"; filename="${fileName}"\r\n`;
    body += `Content-Type: application/octet-stream\r\n\r\n`;
    
    const header = Buffer.from(body, 'utf8');
    const footer = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
    
    const fullBody = Buffer.concat([header, fileContent, footer]);
    
    return {
        boundary: boundary,
        body: fullBody
    };
}

// Test bot connection
async function testBotConnection() {
    try {
        console.log('Testing bot connection...');
        const me = await makeRequest('getMe');
        console.log(`✅ Bot connected successfully: @${me.username}`);
        return me;
    } catch (error) {
        console.error('❌ Failed to connect to Telegram:');
        console.error('   Error:', error.message);
        console.error('\nPlease check:');
        console.error('   1. Your bot token is correct');
        console.error('   2. You have internet connection');
        console.error('   3. Your system can reach api.telegram.org');
        process.exit(1);
    }
}

// Send file to Telegram channel
async function sendFileToChannel(filePath, retries = 3) {
    try {
        const fileName = path.basename(filePath);
        const fileStats = fs.statSync(filePath);
        const fileSizeMB = (fileStats.size / (1024 * 1024)).toFixed(2);

        const maxSizeMB = 50;
        if (fileStats.size > maxSizeMB * 1024 * 1024) {
            console.error(`❌ File too large: ${fileName} (${fileSizeMB} MB). Telegram limit is ${maxSizeMB} MB.`);
            return;
        }

        console.log(`📤 Uploading: ${fileName} (${fileSizeMB} MB)`);

        const ext = path.extname(filePath).toLowerCase();
        let caption = `📎 ${fileName}\nSize: ${fileSizeMB} MB`;
        
        let endpoint = 'sendDocument';
        let fileField = 'document';
        
        if (['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext)) {
            endpoint = 'sendPhoto';
            fileField = 'photo';
            caption = `📸 ${fileName}\nSize: ${fileSizeMB} MB`;
        } else if (['.mp4', '.avi', '.mkv', '.mov'].includes(ext)) {
            endpoint = 'sendVideo';
            fileField = 'video';
            caption = `🎥 ${fileName}\nSize: ${fileSizeMB} MB`;
        } else if (['.mp3', '.wav', '.ogg', '.m4a'].includes(ext)) {
            endpoint = 'sendAudio';
            fileField = 'audio';
            caption = `🎵 ${fileName}\nSize: ${fileSizeMB} MB`;
        }
        
        const formData = createMultipartFormData(filePath, fileField, caption);
        await makeRequest(endpoint, formData, true);
        
        console.log(`✅ Uploaded: ${fileName}`);

    } catch (error) {
        console.error(`❌ Upload error for ${path.basename(filePath)}:`, error.message);
        
        if (error.message.includes('timeout') && retries > 0) {
            console.log(`   Retrying... (${retries} attempts left)`);
            await new Promise(resolve => setTimeout(resolve, 3000));
            return sendFileToChannel(filePath, retries - 1);
        }
    }
}

// Process downloaded media from channel
async function processChannelUpdate(update) {
    try {
        if (!update.channel_post) return;
        
        const message = update.channel_post;
        
        // Debug: Log the channel information
        const chatId = message.chat.id.toString();
        const channelUsername = message.chat.username ? `@${message.chat.username}` : null;
        const channelTitle = message.chat.title || 'Unknown';
        
        console.log(`📨 Message received from: "${channelTitle}"`);
        console.log(`   Channel ID: ${chatId}`);
        console.log(`   Channel Username: ${channelUsername || 'None (private channel)'}`);
        console.log(`   Configured Channel: ${CHANNEL_ID}`);
        
        // Match by ID or username - handle both numeric and string IDs
        let isOurChannel = false;
        
        // If CHANNEL_ID starts with @, match by username
        if (CHANNEL_ID.startsWith('@')) {
            isOurChannel = channelUsername === CHANNEL_ID;
        } else {
            // For numeric IDs, handle both formats: -1001234567890 and -100 prefix
            const configuredId = CHANNEL_ID.toString();
            const chatIdFull = chatId.toString();
            
            // Try exact match
            if (configuredId === chatIdFull) {
                isOurChannel = true;
            }
            // Try with -100 prefix removed/added
            else if (configuredId.startsWith('-100')) {
                isOurChannel = chatIdFull === configuredId || chatIdFull === configuredId.replace('-100', '-');
            } else if (chatIdFull.startsWith('-100')) {
                isOurChannel = configuredId === chatIdFull || configuredId === chatIdFull.replace('-100', '-');
            }
        }
        
        if (!isOurChannel) {
            console.log(`   ⚠️  Not our channel, ignoring...`);
            return;
        }
        
        console.log(`   ✅ Matched our channel!`);

        let fileInfo = null;
        let fileType = '';
        let fileName = '';

        // Check for different media types
        if (message.photo && message.photo.length > 0) {
            // Get largest photo
            fileInfo = message.photo[message.photo.length - 1];
            fileType = 'photo';
            fileName = `photo_${message.message_id}.jpg`;
        } else if (message.video) {
            fileInfo = message.video;
            fileType = 'video';
            fileName = message.video.file_name || `video_${message.message_id}.mp4`;
        } else if (message.document) {
            fileInfo = message.document;
            fileType = 'document';
            fileName = message.document.file_name || `document_${message.message_id}`;
        } else if (message.audio) {
            fileInfo = message.audio;
            fileType = 'audio';
            fileName = message.audio.file_name || `audio_${message.message_id}.mp3`;
        } else if (message.voice) {
            fileInfo = message.voice;
            fileType = 'voice';
            fileName = `voice_${message.message_id}.ogg`;
        } else if (message.video_note) {
            fileInfo = message.video_note;
            fileType = 'video_note';
            fileName = `video_note_${message.message_id}.mp4`;
        } else if (message.sticker) {
            fileInfo = message.sticker;
            fileType = 'sticker';
            fileName = `sticker_${message.message_id}.webp`;
        }

        if (!fileInfo) {
            console.log(`   ℹ️  No media in this message (text only)`);
            return;
        }

        console.log(`📥 Downloading ${fileType}: ${fileName}`);

        // Get file path from Telegram
        const fileData = await makeRequest(`getFile?file_id=${fileInfo.file_id}`);
        const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${fileData.file_path}`;
        
        // Create destination path
        const destPath = path.join(DOWNLOAD_FOLDER, fileName);
        
        // Download the file
        await downloadFile(fileUrl, destPath);
        
        const fileSizeMB = fileInfo.file_size 
            ? (fileInfo.file_size / (1024 * 1024)).toFixed(2) 
            : 'unknown';
        
        console.log(`✅ Downloaded: ${fileName} (${fileSizeMB} MB)`);

    } catch (error) {
        console.error('❌ Download error:', error.message);
        if (error.stack) {
            console.error('Stack:', error.stack);
        }
    }
}

// Polling function to get updates from Telegram
let lastUpdateId = 0;

async function pollUpdates() {
    try {
        const updates = await makeRequest('getUpdates', {
            offset: lastUpdateId + 1,
            timeout: 30,
            allowed_updates: ['channel_post']
        });

        for (const update of updates) {
            await processChannelUpdate(update);
            lastUpdateId = Math.max(lastUpdateId, update.update_id);
        }

    } catch (error) {
        if (!error.message.includes('timeout')) {
            console.error('Polling error:', error.message);
        }
    }
    
    // Continue polling
    setImmediate(pollUpdates);
}

// Initialize file watcher for uploads
const watcher = chokidar.watch(WATCH_FOLDER, {
    ignored: /(^|[\/\\])\../,
    persistent: true,
    ignoreInitial: true,
    awaitWriteFinish: {
        stabilityThreshold: 2000,
        pollInterval: 100
    }
});

watcher
    .on('add', (filePath) => {
        console.log(`New file detected in uploads: ${filePath}`);
        sendFileToChannel(filePath);
    })
    .on('error', (error) => {
        console.error(`Watcher error: ${error}`);
    })
    .on('ready', () => {
        console.log('✅ Upload folder watcher ready');
    });

// Initialize bot
(async () => {
    const me = await testBotConnection();
    
    console.log('\n' + '='.repeat(60));
    console.log('BOT FEATURES:');
    console.log('='.repeat(60));
    console.log(`📤 UPLOAD: Add files to ${WATCH_FOLDER}/ to send to channel`);
    console.log(`📥 DOWNLOAD: Media from channel saved to ${DOWNLOAD_FOLDER}/`);
    console.log('='.repeat(60));
    console.log('\n✅ Bot is ready!');
    console.log('Monitoring channel for new media...');
    console.log('');
    console.log('💡 TIP: Post a photo or document in your channel to test downloads');
    console.log('');
    
    // Start polling for channel updates
    pollUpdates();
})();

// Handle process termination
process.on('SIGINT', () => {
    console.log('\nStopping bot...');
    watcher.close();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\nStopping bot...');
    watcher.close();
    process.exit(0);
});

console.log('Bot is running. Press Ctrl+C to stop.');

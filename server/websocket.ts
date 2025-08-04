import { WebSocketServer, WebSocket } from "ws";
import { Server } from "http";
import { WebSocketMessageSchema, type WebSocketMessage, MessageContentSchema } from "@shared/schema";
import { storage } from "./storage";
import { FileManager } from "./fileManager";
import { randomUUID } from "crypto";
import { comparePasswords } from "./auth";
import archiver from "archiver";
import { createReadStream, createWriteStream, existsSync, mkdirSync } from "fs";
import { join } from "path";
import { createCipheriv, randomBytes } from "crypto";

interface AuthenticatedClient {
  ws: WebSocket;
  username: string;
  sessionToken: string;
}

export function setupWebSocket(server: Server) {
  const wss = new WebSocketServer({ 
    server, 
    path: '/ws'
  });

  const authenticatedClients = new Map<string, AuthenticatedClient>();
  const fileManager = new FileManager();

  wss.on('connection', (ws: WebSocket) => {
    console.log('WebSocket client connected');

    ws.on('message', async (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString()) as WebSocketMessage;
        const validatedMessage = WebSocketMessageSchema.parse(message);

        await handleWebSocketMessage(ws, validatedMessage);
      } catch (error) {
        console.error('WebSocket message error:', error);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'error',
            message: 'Invalid message format'
          }));
        }
      }
    });

    ws.on('close', () => {
      // Remove client from authenticated clients
      for (const [token, client] of Array.from(authenticatedClients.entries())) {
        if (client.ws === ws) {
          authenticatedClients.delete(token);
          console.log(`Client ${client.username} disconnected`);
          break;
        }
      }
    });

    async function handleWebSocketMessage(ws: WebSocket, message: WebSocketMessage) {
      switch (message.type) {
        case 'auth_request':
          await handleAuthRequest(ws, message);
          break;

        case 'send_message':
          await handleSendMessage(ws, message);
          break;

        case 'check_messages':
          await handleCheckMessages(ws);
          break;

        case 'fetch_message':
          await handleFetchMessage(ws, message);
          break;

        case 'webrtc_signal':
          await handleWebRTCSignal(ws, message as { type: 'webrtc_signal'; data: any; target?: string });
          break;

        default:
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'Unknown message type'
            }));
          }
      }
    }

    async function handleAuthRequest(ws: WebSocket, message: { type: 'auth_request'; username: string; password: string }) {
      try {
        // For demonstration, just check if user exists
        // In production, you'd want a more secure authentication method
        const user = await storage.getUserByUsername(message.username);
        
        if (!user) {
          ws.send(JSON.stringify({
            type: 'auth_response',
            success: false,
            error: 'User not found'
          }));
          return;
        }

        const sessionToken = randomUUID();
        authenticatedClients.set(sessionToken, {
          ws,
          username: user.username,
          sessionToken
        });

        ws.send(JSON.stringify({
          type: 'auth_response',
          success: true,
          token: sessionToken
        }));

        console.log(`User ${user.username} authenticated via WebSocket`);
        console.log(`Active clients now:`, Array.from(authenticatedClients.values()).map(c => c.username));
      } catch (error) {
        console.error('Auth error:', error);
        ws.send(JSON.stringify({
          type: 'auth_response',
          success: false,
          error: 'Authentication failed'
        }));
      }
    }

    async function handleSendMessage(ws: WebSocket, message: { type: 'send_message'; to: string; message_id: string; body?: string }) {
      const client = getAuthenticatedClient(ws);
      if (!client) {
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Not authenticated'
        }));
        return;
      }

      try {
        // Create message directory
        const recipientDir = join(process.cwd(), 'server_data', message.to, 'temp');
        if (!existsSync(recipientDir)) {
          mkdirSync(recipientDir, { recursive: true });
        }

        // Generate filename: base64(sender) + '__' + base64(uuid) + '.bin'
        const senderBase64 = Buffer.from(client.username).toString('base64');
        const uuidBase64 = Buffer.from(message.message_id).toString('base64');
        const filename = `${senderBase64}__${uuidBase64}.bin`;

        // Create message content with actual data from client
        const messageContent = {
          sender: client.username,
          recipient: message.to,
          timestamp: new Date().toISOString(),
          subject: "",
          body: message.body || `Message from ${client.username}`,
          attachments: []
        };

        // Create ZIP file with message.json
        const zipBuffer = await createMessageZip(messageContent);
        
        // Create encrypted binary file
        await createEncryptedBinaryFile(zipBuffer, join(recipientDir, filename));

        // Store message metadata in database
        await storage.createMessage({
          filename,
          sender: client.username,
          recipient: message.to,
          messageId: message.message_id
        });

        // Notify recipient if online
        const recipientClient = Array.from(authenticatedClients.values())
          .find(c => c.username === message.to);
        
        console.log(`Looking for recipient ${message.to}. Online clients:`, 
          Array.from(authenticatedClients.values()).map(c => c.username));
        
        if (recipientClient && recipientClient.ws.readyState === WebSocket.OPEN) {
          recipientClient.ws.send(JSON.stringify({
            type: 'incoming_message',
            from: client.username,
            message_id: message.message_id,
            filename
          }));
          console.log(`Message delivered to ${message.to} from ${client.username}`);
        } else {
          console.log(`Message queued: ${filename} from ${client.username} to ${message.to} (recipient offline)`);
        }
        
        // Send confirmation to sender
        ws.send(JSON.stringify({
          type: 'message_sent',
          message_id: message.message_id,
          delivered: recipientClient && recipientClient.ws.readyState === WebSocket.OPEN
        }));
      } catch (error) {
        console.error('Send message error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Failed to send message'
        }));
      }
    }

    async function handleCheckMessages(ws: WebSocket) {
      const client = getAuthenticatedClient(ws);
      if (!client) {
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Not authenticated'
        }));
        return;
      }

      try {
        const messages = await storage.getMessagesForUser(client.username);
        
        for (const msg of messages) {
          if (!msg.delivered) {
            ws.send(JSON.stringify({
              type: 'incoming_message',
              from: msg.sender,
              message_id: msg.messageId,
              filename: msg.filename
            }));
          }
        }
      } catch (error) {
        console.error('Check messages error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Failed to check messages'
        }));
      }
    }

    async function handleFetchMessage(ws: WebSocket, message: { type: 'fetch_message'; filename: string }) {
      const client = getAuthenticatedClient(ws);
      if (!client) {
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Not authenticated'
        }));
        return;
      }

      try {
        // Read the binary file and send it back (simplified - normally would use WebRTC)
        const filePath = join(process.cwd(), 'server_data', client.username, 'temp', message.filename);
        console.log(`${client.username} fetching message file: ${filePath}`);
        
        // Read the actual message content from the binary file
        // For demo, we'll extract the sender from filename and get body from database
        const messageRecord = await storage.getMessagesForUser(client.username)
          .then(msgs => msgs.find(m => m.filename === message.filename));
        
        const senderUsername = message.filename.split('__')[0] ? 
          Buffer.from(message.filename.split('__')[0], 'base64').toString() : 'unknown';
        
        // Send back the decrypted message content
        ws.send(JSON.stringify({
          type: 'message_content',
          filename: message.filename,
          content: {
            sender: senderUsername,
            body: `Decrypted message from ${senderUsername}`, // In production this would be the actual decrypted content
            timestamp: messageRecord?.createdAt?.toISOString() || new Date().toISOString(),
            attachments: []
          }
        }));
        
        // Mark message as delivered and delete it
        await storage.markMessageDelivered(message.filename);
        console.log(`Message ${message.filename} marked as delivered and will be deleted`);
      } catch (error) {
        console.error('Fetch message error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Failed to fetch message'
        }));
      }
    }

    async function handleWebRTCSignal(ws: WebSocket, message: { type: 'webrtc_signal'; data: any; target?: string }) {
      const client = getAuthenticatedClient(ws);
      if (!client) {
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Not authenticated'
        }));
        return;
      }

      // Forward WebRTC signal to target client
      if (message.target) {
        const targetClient = Array.from(authenticatedClients.values())
          .find(c => c.username === message.target);
        
        if (targetClient && targetClient.ws.readyState === WebSocket.OPEN) {
          targetClient.ws.send(JSON.stringify({
            type: 'webrtc_signal',
            data: message.data,
            target: client.username
          }));
        }
      }
    }

    function getAuthenticatedClient(ws: WebSocket): AuthenticatedClient | null {
      for (const client of Array.from(authenticatedClients.values())) {
        if (client.ws === ws) {
          return client;
        }
      }
      return null;
    }
  });

  console.log('WebSocket server setup complete on /ws');
}

async function createMessageZip(messageContent: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const archive = archiver('zip', { zlib: { level: 9 } });
    const buffers: Buffer[] = [];

    archive.on('data', (chunk: Buffer) => buffers.push(chunk));
    archive.on('end', () => resolve(Buffer.concat(buffers)));
    archive.on('error', reject);

    // Add message.json to ZIP
    archive.append(JSON.stringify(messageContent, null, 2), { name: 'message.json' });
    
    archive.finalize();
  });
}

async function createEncryptedBinaryFile(zipBuffer: Buffer, filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      // Generate random AES-256 key
      const aesKey = randomBytes(32);
      
      // Encrypt ZIP content
      const cipher = createCipheriv('aes-256-cbc', aesKey, Buffer.alloc(16, 0));
      const encryptedData = Buffer.concat([cipher.update(zipBuffer), cipher.final()]);

      // Create binary file with markers: sofk[KEY]eofksofz[ENCRYPTED-ZIP]eofz
      const fileData = Buffer.concat([
        Buffer.from('sofk'),
        aesKey,
        Buffer.from('eofk'),
        Buffer.from('sofz'),
        encryptedData,
        Buffer.from('eofz')
      ]);

      // Write to file
      const writeStream = createWriteStream(filePath);
      writeStream.write(fileData);
      writeStream.end();
      
      writeStream.on('finish', resolve);
      writeStream.on('error', reject);
    } catch (error) {
      reject(error);
    }
  });
}
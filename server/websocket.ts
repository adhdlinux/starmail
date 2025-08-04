import { WebSocketServer, WebSocket } from "ws";
import { Server } from "http";
import { WebSocketMessageSchema, type WebSocketMessage } from "@shared/schema";
import { storage } from "./storage";
import { verifySessionToken } from "./auth";
import { FileManager } from "./fileManager";
import { randomUUID } from "crypto";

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
      for (const [token, client] of authenticatedClients.entries()) {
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
          await handleWebRTCSignal(ws, message);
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

    async function handleAuthRequest(ws: WebSocket, message: { username: string; password: string }) {
      try {
        const user = await storage.getUserByUsername(message.username);
        
        if (!user) {
          ws.send(JSON.stringify({
            type: 'auth_response',
            success: false,
            error: 'Invalid credentials'
          }));
          return;
        }

        // In a real implementation, you'd verify the hashed password
        // For now, we'll create a session token
        const sessionToken = randomUUID();
        await storage.createSession({
          userId: user.id,
          token: sessionToken,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
        });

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

        console.log(`User ${user.username} authenticated`);
      } catch (error) {
        console.error('Auth error:', error);
        ws.send(JSON.stringify({
          type: 'auth_response',
          success: false,
          error: 'Authentication failed'
        }));
      }
    }

    async function handleSendMessage(ws: WebSocket, message: { to: string; message_id: string }) {
      const client = getAuthenticatedClient(ws);
      if (!client) {
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Not authenticated'
        }));
        return;
      }

      try {
        // Generate filename according to spec: base64(sender) + '__' + base64(uuid) + '.bin'
        const senderB64 = Buffer.from(client.username).toString('base64');
        const uuidB64 = Buffer.from(message.message_id).toString('base64');
        const filename = `${senderB64}__${uuidB64}.bin`;

        // Store message metadata
        await storage.createMessage({
          filename,
          sender: client.username,
          recipient: message.to,
          messageId: message.message_id
        });

        console.log(`Message queued: ${filename} from ${client.username} to ${message.to}`);

        // Notify recipient if online
        const recipientClient = Array.from(authenticatedClients.values())
          .find(c => c.username === message.to);

        if (recipientClient && recipientClient.ws.readyState === WebSocket.OPEN) {
          recipientClient.ws.send(JSON.stringify({
            type: 'incoming_message',
            from: client.username,
            message_id: message.message_id,
            filename
          }));
        }

        ws.send(JSON.stringify({
          type: 'message_queued',
          message_id: message.message_id,
          filename
        }));
      } catch (error) {
        console.error('Send message error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Failed to queue message'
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
        const messages = await storage.getMessagesByRecipient(client.username);
        
        for (const message of messages) {
          ws.send(JSON.stringify({
            type: 'incoming_message',
            from: message.sender,
            message_id: message.messageId,
            filename: message.filename
          }));
        }
      } catch (error) {
        console.error('Check messages error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Failed to check messages'
        }));
      }
    }

    async function handleFetchMessage(ws: WebSocket, message: { filename: string }) {
      const client = getAuthenticatedClient(ws);
      if (!client) {
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Not authenticated'
        }));
        return;
      }

      try {
        // In a real implementation, this would initiate WebRTC negotiation
        // For now, we'll mark the message as ready for WebRTC transfer
        ws.send(JSON.stringify({
          type: 'webrtc_ready',
          filename: message.filename
        }));
      } catch (error) {
        console.error('Fetch message error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Failed to fetch message'
        }));
      }
    }

    async function handleWebRTCSignal(ws: WebSocket, message: { data: any; target?: string }) {
      const client = getAuthenticatedClient(ws);
      if (!client) {
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Not authenticated'
        }));
        return;
      }

      if (message.target) {
        const targetClient = Array.from(authenticatedClients.values())
          .find(c => c.username === message.target);

        if (targetClient && targetClient.ws.readyState === WebSocket.OPEN) {
          targetClient.ws.send(JSON.stringify({
            type: 'webrtc_signal',
            data: message.data,
            from: client.username
          }));
        }
      }
    }

    function getAuthenticatedClient(ws: WebSocket): AuthenticatedClient | null {
      for (const client of authenticatedClients.values()) {
        if (client.ws === ws) {
          return client;
        }
      }
      return null;
    }
  });

  console.log('WebSocket server setup complete on /ws');
}

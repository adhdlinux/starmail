import type { Express } from "express";
import { createServer, type Server } from "http";
import { setupAuth } from "./auth";
import { WebSocketServer, WebSocket } from "ws";
import { WebSocketMessageSchema, type WebSocketMessage } from "@shared/schema";
import { storage } from "./storage";
import { randomUUID } from "crypto";

interface AuthenticatedClient {
  ws: WebSocket;
  username: string;
  sessionToken: string;
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Setup authentication routes
  setupAuth(app);

  // Create HTTP server
  const httpServer = createServer(app);

  // Setup WebSocket server
  const wss = new WebSocketServer({ 
    server: httpServer, 
    path: '/ws'
  });

  const authenticatedClients = new Map<string, AuthenticatedClient>();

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

        const sessionToken = randomUUID();
        await storage.createSession({
          userId: user.id,
          token: sessionToken,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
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
        const senderB64 = Buffer.from(client.username).toString('base64');
        const uuidB64 = Buffer.from(message.message_id).toString('base64');
        const filename = `${senderB64}__${uuidB64}.bin`;

        await storage.createMessage({
          filename,
          sender: client.username,
          recipient: message.to,
          messageId: message.message_id
        });

        console.log(`Message queued: ${filename} from ${client.username} to ${message.to}`);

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

    async function handleWebRTCSignal(ws: WebSocket, message: { data?: any; target?: string }) {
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
  return httpServer;
}

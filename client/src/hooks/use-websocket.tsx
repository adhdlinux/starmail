import { createContext, useContext, useEffect, useState, useRef, ReactNode } from "react";
import { WebSocketMessage } from "@shared/schema";
import { useAuth } from "./use-auth";

interface WebSocketContextType {
  isConnected: boolean;
  isAuthenticated: boolean;
  sendMessage: (message: WebSocketMessage) => void;
  lastMessage: WebSocketMessage | null;
  sessionToken: string | null;
}

const WebSocketContext = createContext<WebSocketContextType | null>(null);

export function WebSocketProvider({ children }: { children: ReactNode }) {
  const [isConnected, setIsConnected] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const { user } = useAuth();

  useEffect(() => {
    if (!user) {
      setIsAuthenticated(false);
      setSessionToken(null);
      return;
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      console.log("WebSocket connected");
      
      // Authenticate with WebSocket using username 
      // For demonstration - in production you'd use session tokens or other secure methods
      if (user) {
        ws.send(JSON.stringify({
          type: 'auth_request',
          username: user.username,
          password: 'demo_auth' // Simplified for demo - actual implementation would be different
        }));
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      setIsAuthenticated(false);
      setSessionToken(null);
      console.log("WebSocket disconnected");
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as WebSocketMessage;
        setLastMessage(message);
        console.log("WebSocket message received:", message);
        
        // Handle authentication response
        if (message.type === 'auth_response') {
          if (message.success && message.token) {
            setIsAuthenticated(true);
            setSessionToken(message.token);
            console.log("WebSocket authenticated successfully");
            
            // Check for pending messages
            ws.send(JSON.stringify({ type: 'check_messages' }));
          } else {
            console.error("WebSocket authentication failed:", message.error);
            setIsAuthenticated(false);
            setSessionToken(null);
          }
        }
      } catch (error) {
        console.error("Failed to parse WebSocket message:", error);
      }
    };

    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
    };

    return () => {
      ws.close();
    };
  }, [user]);

  const sendMessage = (message: WebSocketMessage) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  };

  return (
    <WebSocketContext.Provider value={{ 
      isConnected, 
      isAuthenticated, 
      sendMessage, 
      lastMessage, 
      sessionToken 
    }}>
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocket() {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error("useWebSocket must be used within a WebSocketProvider");
  }
  return context;
}
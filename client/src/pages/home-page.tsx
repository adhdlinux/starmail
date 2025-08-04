import { useState, useRef } from "react";
import { Sidebar } from "@/components/sidebar";
import { ChatHeader } from "@/components/chat-header";
import { MessagesContainer } from "@/components/messages-container";
import { MessageComposer } from "@/components/message-composer";
import { WebSocketProvider } from "@/hooks/use-websocket";
import { useAuth } from "@/hooks/use-auth";

interface Conversation {
  id: string;
  username: string;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount?: number;
}

interface Message {
  id: string;
  sender: string;
  content: string;
  timestamp: string;
  isEncrypted: boolean;
  isDelivered?: boolean;
}

export default function HomePage() {
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<{ [conversationId: string]: Message[] }>({});
  const { user } = useAuth();

  const handleStartConversation = (username: string) => {
    // Check if conversation already exists
    const existingConversation = conversations.find(conv => conv.username === username);
    
    if (existingConversation) {
      setSelectedConversation(existingConversation);
      return;
    }

    // Create new conversation
    const newConversation: Conversation = {
      id: Date.now().toString(),
      username,
      lastMessage: undefined,
      lastMessageTime: "now",
      unreadCount: 0,
    };

    setConversations(prev => [newConversation, ...prev]);
    setSelectedConversation(newConversation);
    
    // Initialize empty messages array for this conversation
    setMessages(prev => ({
      ...prev,
      [newConversation.id]: []
    }));
  };

  const handleMessageSent = (messageData: { id: string; content: string; timestamp: string }) => {
    if (!selectedConversation || !user) return;

    const newMessage: Message = {
      id: messageData.id,
      sender: user.username,
      content: messageData.content,
      timestamp: messageData.timestamp,
      isEncrypted: true,
      isDelivered: false,
    };

    setMessages(prev => ({
      ...prev,
      [selectedConversation.id]: [...(prev[selectedConversation.id] || []), newMessage]
    }));

    // Update conversation's last message
    setConversations(prev => prev.map(conv => 
      conv.id === selectedConversation.id 
        ? { ...conv, lastMessage: messageData.content, lastMessageTime: messageData.timestamp }
        : conv
    ));
  };

  return (
    <WebSocketProvider>
      <div className="min-h-screen bg-background flex">
        <Sidebar 
          conversations={conversations}
          selectedConversation={selectedConversation}
          onSelectConversation={setSelectedConversation}
          onStartConversation={handleStartConversation}
        />
        
        <div className="flex-1 flex flex-col">
          {selectedConversation ? (
            <>
              <ChatHeader conversation={selectedConversation} />
              <MessagesContainer 
                conversation={selectedConversation} 
                messages={messages[selectedConversation.id] || []}
                setMessages={(newMessages) => setMessages(prev => ({
                  ...prev,
                  [selectedConversation.id]: newMessages
                }))}
              />
              <MessageComposer 
                recipient={selectedConversation.username} 
                onMessageSent={handleMessageSent}
              />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center text-muted-foreground">
                <p className="text-lg font-medium">Welcome to StarMail</p>
                <p>Select a conversation to start messaging securely</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </WebSocketProvider>
  );
}

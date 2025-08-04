import { useState } from "react";
import { Sidebar } from "@/components/sidebar";
import { ChatHeader } from "@/components/chat-header";
import { MessagesContainer } from "@/components/messages-container";
import { MessageComposer } from "@/components/message-composer";
import { WebSocketProvider } from "@/hooks/use-websocket";

interface Conversation {
  id: string;
  username: string;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount?: number;
}

export default function HomePage() {
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([
    {
      id: "1",
      username: "alice_bob",
      lastMessage: "Encrypted message received",
      lastMessageTime: "2m",
      unreadCount: 1,
    },
    {
      id: "2", 
      username: "charlie_h",
      lastMessage: "Sent file attachment",
      lastMessageTime: "1h",
    },
    {
      id: "3",
      username: "diana_x", 
      lastMessage: "Thanks for the secure update!",
      lastMessageTime: "3h",
    },
  ]);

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
              <MessagesContainer conversation={selectedConversation} />
              <MessageComposer recipient={selectedConversation.username} />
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

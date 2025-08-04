import { useState, useEffect } from "react";
import { useWebSocket } from "@/hooks/use-websocket";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Lock, Shield, CheckCheck, Download, Globe, Key, Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  sender: string;
  content: string;
  timestamp: string;
  isEncrypted: boolean;
  isDelivered?: boolean;
  attachment?: {
    name: string;
    size: string;
    type: string;
    transferProgress?: number;
  };
}

interface Conversation {
  id: string;
  username: string;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount?: number;
}

interface MessagesContainerProps {
  conversation: Conversation;
  messages: Message[];
  setMessages: (messages: Message[]) => void;
}

export function MessagesContainer({ conversation, messages, setMessages }: MessagesContainerProps) {
  const { user } = useAuth();
  const { lastMessage, sendMessage } = useWebSocket();

  // Handle incoming WebSocket messages
  useEffect(() => {
    if (lastMessage) {
      console.log('Processing WebSocket message:', lastMessage);
      
      switch (lastMessage.type) {
        case 'incoming_message':
          // Only add message if it's for this conversation
          if (lastMessage.from === conversation.username) {
            console.log(`Adding message from ${lastMessage.from} to conversation with ${conversation.username}`);
            const newMessage: Message = {
              id: lastMessage.message_id,
              sender: lastMessage.from,
              content: `Encrypted message from ${lastMessage.from}`,
              timestamp: new Date().toLocaleTimeString('en-US', { 
                hour: 'numeric', 
                minute: '2-digit',
                hour12: true 
              }),
              isEncrypted: true,
            };
            setMessages([...messages, newMessage]);
            
            // Request the actual message file
            sendMessage({
              type: 'fetch_message',
              filename: lastMessage.filename
            });
          }
          break;
          
        case 'message_content':
          // Update message with decrypted content
          const messageIndex = messages.findIndex(msg => 
            msg.id && lastMessage.filename.includes(msg.id.replace(/-/g, ''))
          );
          if (messageIndex !== -1) {
            const updatedMessages = [...messages];
            updatedMessages[messageIndex] = {
              ...updatedMessages[messageIndex],
              content: lastMessage.content.body,
              isEncrypted: false,
              webrtc: {
                isDecrypted: true,
                transferProgress: 100
              }
            };
            setMessages(updatedMessages);
            console.log('Message decrypted and updated in UI');
          }
          break;
          
        case 'message_sent':
          // Update message delivery status
          const sentMessageIndex = messages.findIndex(msg => msg.id === lastMessage.message_id);
          if (sentMessageIndex !== -1) {
            const updatedMessages = [...messages];
            updatedMessages[sentMessageIndex] = {
              ...updatedMessages[sentMessageIndex],
              isDelivered: lastMessage.delivered
            };
            setMessages(updatedMessages);
            console.log(`Message ${lastMessage.message_id} delivery status: ${lastMessage.delivered ? 'delivered' : 'queued'}`);
          }
          break;
      }
    }
  }, [lastMessage, conversation.username, messages, setMessages, sendMessage]);

  const getUserInitials = (username: string) => {
    return username.slice(0, 2).toUpperCase();
  };

  const isOwnMessage = (sender: string) => {
    return sender === user?.username;
  };

  const getGradientClass = () => {
    return "bg-gradient-to-br from-purple-500 to-pink-500";
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-4">
      {messages.map((message) => (
        <div
          key={message.id}
          className={cn(
            "flex items-start space-x-3",
            isOwnMessage(message.sender) && "justify-end"
          )}
        >
          {!isOwnMessage(message.sender) && (
            <Avatar className="w-8 h-8">
              <AvatarFallback className={getGradientClass()}>
                <span className="text-white font-medium text-xs">
                  {getUserInitials(message.sender)}
                </span>
              </AvatarFallback>
            </Avatar>
          )}
          
          <div className={cn(
            "flex-1",
            isOwnMessage(message.sender) && "flex flex-col items-end"
          )}>
            <div className={cn(
              "flex items-center space-x-2 mb-1",
              isOwnMessage(message.sender) && "flex-row-reverse space-x-reverse"
            )}>
              {isOwnMessage(message.sender) && message.isDelivered && (
                <CheckCheck className="w-3 h-3 text-green-500" />
              )}
              <span className="text-xs text-muted-foreground">{message.timestamp}</span>
              <span className="text-sm font-medium text-foreground">
                {isOwnMessage(message.sender) ? "You" : message.sender}
              </span>
              {!isOwnMessage(message.sender) && (
                <Lock className="w-3 h-3 text-green-500" />
              )}
            </div>
            
            <div className={cn(
              "rounded-2xl p-4 max-w-md transition-all hover:shadow-md",
              isOwnMessage(message.sender) 
                ? "bg-primary text-primary-foreground rounded-tr-sm" 
                : "bg-muted text-foreground rounded-tl-sm"
            )}>
              {message.content && (
                <p>{message.content}</p>
              )}
              
              {message.attachment && (
                <div className="space-y-3">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-blue-500 rounded-lg flex items-center justify-center">
                      <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-sm">{message.attachment.name}</p>
                      <p className="text-xs opacity-70">{message.attachment.size} • {message.attachment.type}</p>
                    </div>
                    <Button size="sm" className="bg-primary hover:bg-primary/90">
                      <Download className="w-3 h-3 mr-1" />
                      Download
                    </Button>
                  </div>
                  
                  {message.attachment.transferProgress !== undefined && (
                    <>
                      <Progress value={message.attachment.transferProgress} className="h-2" />
                      <div className="flex justify-between text-xs opacity-70">
                        <span>Transferring via WebRTC...</span>
                        <span>{message.attachment.transferProgress}%</span>
                      </div>
                    </>
                  )}
                  
                  <div className="flex items-center text-xs opacity-70">
                    <Globe className="w-3 h-3 mr-1" />
                    <span>Peer-to-peer encrypted transfer</span>
                  </div>
                </div>
              )}
              
              <div className={cn(
                "mt-3 flex items-center text-xs",
                isOwnMessage(message.sender) 
                  ? "text-primary-foreground/70" 
                  : "text-muted-foreground"
              )}>
                {message.isEncrypted && (
                  <>
                    {isOwnMessage(message.sender) ? (
                      <>
                        <Shield className="w-3 h-3 mr-1" />
                        <span>Encrypted & delivered securely</span>
                      </>
                    ) : (
                      <>
                        <Key className="w-3 h-3 mr-1" />
                        <span>Decrypted with unique AES-256 key</span>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
          
          {isOwnMessage(message.sender) && (
            <Avatar className="w-8 h-8">
              <AvatarFallback className="bg-primary">
                <span className="text-primary-foreground font-medium text-xs">
                  {getUserInitials(message.sender)}
                </span>
              </AvatarFallback>
            </Avatar>
          )}
        </div>
      ))}
      
      {/* System Message */}
      <div className="flex justify-center">
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg px-4 py-2">
          <div className="flex items-center space-x-2 text-sm text-yellow-800 dark:text-yellow-200">
            <Info className="w-4 h-4" />
            <span>Message deleted from server after successful delivery</span>
          </div>
        </div>
      </div>
    </div>
  );
}

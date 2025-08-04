import { useAuth } from "@/hooks/use-auth";
import { useWebSocket } from "@/hooks/use-websocket";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { NewMessageDialog } from "./new-message-dialog";
import { Plus, Search, Settings, Wifi, WifiOff, Lock, Shield } from "lucide-react";
import { cn } from "@/lib/utils";

interface Conversation {
  id: string;
  username: string;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount?: number;
}

interface SidebarProps {
  conversations: Conversation[];
  selectedConversation: Conversation | null;
  onSelectConversation: (conversation: Conversation) => void;
  onStartConversation: (username: string) => void;
}

export function Sidebar({ conversations, selectedConversation, onSelectConversation, onStartConversation }: SidebarProps) {
  const { user, logoutMutation } = useAuth();
  const { isConnected } = useWebSocket();

  const getUserInitials = (username: string) => {
    return username.slice(0, 2).toUpperCase();
  };

  const getGradientClass = (index: number) => {
    const gradients = [
      "bg-gradient-to-br from-purple-500 to-pink-500",
      "bg-gradient-to-br from-green-500 to-blue-500", 
      "bg-gradient-to-br from-orange-500 to-red-500",
      "bg-gradient-to-br from-blue-500 to-purple-500",
      "bg-gradient-to-br from-pink-500 to-rose-500",
    ];
    return gradients[index % gradients.length];
  };

  return (
    <div className="w-80 bg-card border-r border-border flex flex-col">
      {/* User Profile Header */}
      <div className="p-6 border-b border-border">
        <div className="flex items-center space-x-3">
          <Avatar className="w-12 h-12">
            <AvatarFallback className="bg-primary text-primary-foreground font-semibold">
              {user ? getUserInitials(user.username) : "U"}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <h3 className="font-semibold text-foreground">{user?.username}</h3>
            <p className="text-sm text-muted-foreground">*starmail</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => logoutMutation.mutate()}
            className="text-muted-foreground hover:text-foreground"
          >
            <Settings className="w-4 h-4" />
          </Button>
        </div>
        
        {/* Connection Status */}
        <div className="mt-4 flex items-center space-x-2 text-sm">
          {isConnected ? (
            <>
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              <span className="text-muted-foreground">Connected & Encrypted</span>
            </>
          ) : (
            <>
              <div className="w-2 h-2 bg-red-500 rounded-full" />
              <span className="text-muted-foreground">Disconnected</span>
            </>
          )}
        </div>
      </div>
      
      {/* Search and Compose */}
      <div className="p-4">
        <div className="relative mb-4">
          <Search className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="Search conversations..."
            className="pl-10"
          />
        </div>
        
        <NewMessageDialog onStartConversation={onStartConversation} />
      </div>
      
      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto">
        {conversations.map((conversation, index) => (
          <div
            key={conversation.id}
            onClick={() => onSelectConversation(conversation)}
            className={cn(
              "px-4 py-3 hover:bg-muted cursor-pointer border-l-4 border-transparent hover:border-primary transition-colors",
              selectedConversation?.id === conversation.id && "bg-muted border-primary"
            )}
          >
            <div className="flex items-center space-x-3">
              <Avatar className="w-10 h-10">
                <AvatarFallback className={getGradientClass(index)}>
                  <span className="text-white font-medium text-sm">
                    {getUserInitials(conversation.username)}
                  </span>
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="font-medium text-foreground truncate">
                    {conversation.username}
                  </h4>
                  <span className="text-xs text-muted-foreground">
                    {conversation.lastMessageTime}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground truncate flex items-center">
                  <Lock className="w-3 h-3 text-green-500 mr-1" />
                  {conversation.lastMessage}
                </p>
              </div>
              {conversation.unreadCount && (
                <Badge variant="default" className="w-5 h-5 rounded-full p-0 flex items-center justify-center text-xs">
                  {conversation.unreadCount}
                </Badge>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

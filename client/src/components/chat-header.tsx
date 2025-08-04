import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Shield, Radio, MoreVertical } from "lucide-react";

interface Conversation {
  id: string;
  username: string;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount?: number;
}

interface ChatHeaderProps {
  conversation: Conversation;
}

export function ChatHeader({ conversation }: ChatHeaderProps) {
  const getUserInitials = (username: string) => {
    return username.slice(0, 2).toUpperCase();
  };

  return (
    <div className="bg-card border-b border-border px-6 py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <Avatar className="w-10 h-10">
            <AvatarFallback className="bg-gradient-to-br from-purple-500 to-pink-500">
              <span className="text-white font-medium text-sm">
                {getUserInitials(conversation.username)}
              </span>
            </AvatarFallback>
          </Avatar>
          <div>
            <h2 className="font-semibold text-foreground">{conversation.username}</h2>
            <p className="text-sm text-muted-foreground">*starmail</p>
          </div>
        </div>
        
        <div className="flex items-center space-x-4">
          {/* Encryption Status */}
          <Badge variant="secondary" className="text-green-600 border-green-200">
            <Shield className="w-3 h-3 mr-1" />
            AES-256 Encrypted
          </Badge>
          
          {/* WebRTC Status */}
          <Badge variant="outline" className="text-orange-600 border-orange-200">
            <Radio className="w-3 h-3 mr-1" />
            WebRTC Ready
          </Badge>
          
          <Button variant="ghost" size="icon">
            <MoreVertical className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

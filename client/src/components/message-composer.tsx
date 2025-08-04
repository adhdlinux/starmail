import { useState, useRef } from "react";
import { useWebSocket } from "@/hooks/use-websocket";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Paperclip, Send, Lock, X } from "lucide-react";
import { v4 as uuidv4 } from "uuid";

interface Attachment {
  file: File;
  id: string;
}

interface MessageComposerProps {
  recipient: string;
  onMessageSent?: (message: { id: string; content: string; timestamp: string }) => void;
}

export function MessageComposer({ recipient, onMessageSent }: MessageComposerProps) {
  const [messageText, setMessageText] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isSending, setIsSending] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { sendMessage, isAuthenticated } = useWebSocket();
  const { user } = useAuth();

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      const newAttachments = Array.from(files).map(file => ({
        file,
        id: uuidv4(),
      }));
      setAttachments(prev => [...prev, ...newAttachments]);
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments(prev => prev.filter(att => att.id !== id));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    
    if (!messageText.trim() && attachments.length === 0) return;
    if (!isAuthenticated) {
      console.error("WebSocket not authenticated");
      return;
    }

    setIsSending(true);

    try {
      const messageId = uuidv4();

      // Send message via WebSocket following the protocol specification
      sendMessage({
        type: 'send_message',
        to: recipient,
        message_id: messageId,
        body: messageText
      });

      // Call callback with message data for UI update
      if (onMessageSent) {
        onMessageSent({
          id: messageId,
          content: messageText,
          timestamp: new Date().toISOString()
        });
      }

      // Clear form
      setMessageText("");
      setAttachments([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      console.log(`Message sent to ${recipient} with ID: ${messageId}`);
    } catch (error) {
      console.error("Failed to send message:", error);
    } finally {
      setIsSending(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="border-t bg-background/50 backdrop-blur p-4">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <Lock className="w-3 h-3" />
          <span>End-to-end encrypted to {recipient}*starmail</span>
        </div>

        {/* Attachments */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {attachments.map((attachment) => (
              <Badge key={attachment.id} variant="secondary" className="flex items-center gap-2">
                <Paperclip className="w-3 h-3" />
                <span className="text-xs">
                  {attachment.file.name} ({formatFileSize(attachment.file.size)})
                </span>
                <button
                  type="button"
                  onClick={() => removeAttachment(attachment.id)}
                  className="hover:bg-destructive/20 rounded-full p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}

        {/* Message Input */}
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Textarea
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Type your secure message..."
              className="min-h-[40px] max-h-32 resize-none pr-12"
              disabled={isSending || !isAuthenticated}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e as any);
                }
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileSelect}
              className="hidden"
              multiple
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="absolute right-1 top-1 h-8 w-8 p-0"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSending}
            >
              <Paperclip className="w-4 h-4" />
            </Button>
          </div>
          
          <Button 
            type="submit" 
            disabled={(!messageText.trim() && attachments.length === 0) || isSending || !isAuthenticated}
            className="h-10"
          >
            {isSending ? (
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </div>

        {!isAuthenticated && (
          <p className="text-xs text-destructive">WebSocket not connected. Please refresh the page.</p>
        )}
      </form>
    </div>
  );
}
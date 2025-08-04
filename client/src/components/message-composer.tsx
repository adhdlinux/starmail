import { useState, useRef } from "react";
import { useWebSocket } from "@/hooks/use-websocket";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Paperclip, Send, Lock, Key, Server, Check } from "lucide-react";
import { ClientCrypto } from "@/lib/crypto";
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
  const [isEncrypting, setIsEncrypting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { sendMessage } = useWebSocket();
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

    setIsEncrypting(true);

    try {
      // Create message object
      const messageData = {
        sender: user?.username || "unknown",
        recipient,
        timestamp: new Date().toISOString(),
        subject: "",
        body: messageText,
        attachments: attachments.map(att => ({
          name: att.file.name,
          size: att.file.size,
          type: att.file.type,
        })),
      };

      // Generate unique AES key
      const aesKey = await ClientCrypto.generateAESKey();
      const keyBuffer = await ClientCrypto.exportKey(aesKey);

      // Create ZIP containing message.json and attachments (simplified for demo)
      const messageJson = JSON.stringify(messageData);
      const messageBuffer = new TextEncoder().encode(messageJson);

      // Encrypt the message data
      const encryptedData = await ClientCrypto.encryptAES(messageBuffer, aesKey);

      // Create binary message with format: sofk[AES-KEY]eofksofz[ENCRYPTED-ZIP]eofz
      const binaryMessage = ClientCrypto.createBinaryMessage(keyBuffer, encryptedData);

      // Generate message ID and send via WebSocket with binary data
      const messageId = uuidv4();
      
      // Convert binary message to base64 for transmission
      const binaryDataB64 = btoa(String.fromCharCode(...Array.from(new Uint8Array(binaryMessage))));
      
      sendMessage({
        type: "send_message",
        to: recipient,
        message_id: messageId,
        binary_data: binaryDataB64,
      });

      console.log(`Sending encrypted message to ${recipient}:`, messageId);

      // Add message to UI immediately
      if (onMessageSent) {
        onMessageSent({
          id: messageId,
          content: messageText,
          timestamp: new Date().toLocaleTimeString('en-US', { 
            hour: 'numeric', 
            minute: '2-digit',
            hour12: true 
          })
        });
      }

      // Clear form
      setMessageText("");
      setAttachments([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

    } catch (error) {
      console.error("Failed to send message:", error);
    } finally {
      setIsEncrypting(false);
    }
  };

  return (
    <div className="bg-card border-t border-border p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* File Attachments Preview */}
        {attachments.length > 0 && (
          <div className="space-y-2">
            {attachments.map((attachment) => (
              <div key={attachment.id} className="flex items-center space-x-3 bg-muted rounded-lg p-3">
                <div className="w-8 h-8 bg-blue-500 rounded flex items-center justify-center">
                  <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="flex-1">
                  <p className="font-medium text-foreground text-sm">{attachment.file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(attachment.file.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeAttachment(attachment.id)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  ×
                </Button>
              </div>
            ))}
          </div>
        )}
        
        {/* Message Input */}
        <div className="flex items-end space-x-3">
          <div className="flex-1">
            <div className="relative">
              <Textarea
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder="Type your encrypted message..."
                rows={3}
                className="resize-none pr-20"
              />
              
              {/* Attachment Button */}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-3 left-3 text-muted-foreground hover:text-primary"
              >
                <Paperclip className="w-4 h-4" />
              </Button>
              
              {/* Encryption Indicator */}
              <Badge variant="secondary" className="absolute bottom-3 right-3 text-green-600">
                <Lock className="w-3 h-3 mr-1" />
                AES-256
              </Badge>
            </div>
          </div>
          
          {/* Send Button */}
          <Button 
            type="submit"
            disabled={(!messageText.trim() && attachments.length === 0) || isEncrypting}
            className="p-3"
          >
            {isEncrypting ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </div>
        
        {/* Encryption Status */}
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center space-x-4">
            <span className="flex items-center">
              <Key className="w-3 h-3 mr-1 text-green-500" />
              Unique encryption key generated
            </span>
            <span className="flex items-center">
              <Server className="w-3 h-3 mr-1 text-orange-500" />
              No plaintext stored on server
            </span>
          </div>
          <div className="flex items-center space-x-1">
            <span>Ready to send via WebRTC</span>
            <Check className="w-3 h-3 text-green-500" />
          </div>
        </div>
      </form>
      
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFileSelect}
        className="hidden"
      />
    </div>
  );
}

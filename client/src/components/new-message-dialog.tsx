import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Send, User } from "lucide-react";

interface NewMessageDialogProps {
  onStartConversation: (username: string) => void;
}

export function NewMessageDialog({ onStartConversation }: NewMessageDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [username, setUsername] = useState("");
  const { user } = useAuth();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!username.trim()) return;
    
    // Remove *starmail suffix if user entered it
    const cleanUsername = username.replace(/\*starmail$/, '').trim();
    
    if (cleanUsername === user?.username) {
      alert("You cannot send a message to yourself");
      return;
    }
    
    onStartConversation(cleanUsername);
    setUsername("");
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button className="w-full">
          <Plus className="w-4 h-4 mr-2" />
          New Message
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center">
            <Send className="w-5 h-5 mr-2" />
            Start New Conversation
          </DialogTitle>
          <DialogDescription>
            Enter a username to start a new secure conversation
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="username">Recipient Username</Label>
            <div className="relative">
              <User className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
              <Input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                className="pl-10 pr-20"
                autoFocus
              />
              <span className="absolute right-3 top-3 text-muted-foreground text-sm">
                *starmail
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Enter the username without the *starmail suffix
            </p>
          </div>
          
          <div className="flex justify-end space-x-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!username.trim()}>
              <Send className="w-4 h-4 mr-2" />
              Start Chat
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
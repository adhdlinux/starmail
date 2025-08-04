import { promises as fs } from "fs";
import path from "path";
import { storage } from "./storage";

export class FileManager {
  private baseDir = "./server_data";

  async ensureDirectoryExists(dirPath: string): Promise<void> {
    try {
      await fs.mkdir(dirPath, { recursive: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }
    }
  }

  async saveMessage(recipient: string, filename: string, binaryData: Buffer): Promise<void> {
    const recipientDir = path.join(this.baseDir, recipient, "temp");
    await this.ensureDirectoryExists(recipientDir);
    
    const filePath = path.join(recipientDir, filename);
    await fs.writeFile(filePath, binaryData);
  }

  async getMessage(recipient: string, filename: string): Promise<Buffer> {
    const filePath = path.join(this.baseDir, recipient, "temp", filename);
    return await fs.readFile(filePath);
  }

  async deleteMessage(messageId: string): Promise<void> {
    try {
      // Find message in storage to get recipient and filename
      const messages = await storage.getMessagesByRecipient(''); // We need to search all
      // This is a simplified approach - in production you'd have better indexing
      
      // For now, we'll mark as delivered in storage
      await storage.markMessageDelivered(messageId);
      await storage.deleteMessage(messageId);
    } catch (error) {
      console.error('Error deleting message:', error);
    }
  }

  async listMessages(recipient: string): Promise<string[]> {
    try {
      const recipientDir = path.join(this.baseDir, recipient, "temp");
      const files = await fs.readdir(recipientDir);
      return files.filter(file => file.endsWith('.bin'));
    } catch (error) {
      return [];
    }
  }
}

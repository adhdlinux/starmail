import { type User, type InsertUser, type Session, type InsertSession, type Message, type InsertMessage } from "@shared/schema";
import { randomUUID } from "crypto";
import session from "express-session";
import createMemoryStore from "memorystore";

const MemoryStore = createMemoryStore(session);

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  createSession(sessionData: InsertSession): Promise<Session>;
  getSessionByToken(token: string): Promise<Session | undefined>;
  deleteSession(token: string): Promise<void>;
  createMessage(message: InsertMessage): Promise<Message>;
  getMessagesByRecipient(recipient: string): Promise<Message[]>;
  getMessagesForUser(username: string): Promise<Message[]>;
  markMessageDelivered(filename: string): Promise<void>;
  deleteMessage(messageId: string): Promise<void>;
  sessionStore: session.Store;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private sessions: Map<string, Session>;
  private messages: Map<string, Message>;
  public sessionStore: session.Store;

  constructor() {
    this.users = new Map();
    this.sessions = new Map();
    this.messages = new Map();
    this.sessionStore = new MemoryStore({
      checkPeriod: 86400000, // 24 hours
    });
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { 
      ...insertUser, 
      id,
      createdAt: new Date(),
    };
    this.users.set(id, user);
    return user;
  }

  async createSession(insertSession: InsertSession): Promise<Session> {
    const id = randomUUID();
    const session: Session = {
      id,
      userId: insertSession.userId,
      token: insertSession.token,
      expiresAt: insertSession.expiresAt,
      createdAt: new Date(),
    };
    this.sessions.set(insertSession.token, session);
    return session;
  }

  async getSessionByToken(token: string): Promise<Session | undefined> {
    return this.sessions.get(token);
  }

  async deleteSession(token: string): Promise<void> {
    this.sessions.delete(token);
  }

  async createMessage(insertMessage: InsertMessage): Promise<Message> {
    const id = randomUUID();
    const message: Message = {
      ...insertMessage,
      id,
      delivered: false,
      createdAt: new Date(),
    };
    this.messages.set(id, message);
    return message;
  }

  async getMessagesByRecipient(recipient: string): Promise<Message[]> {
    return Array.from(this.messages.values()).filter(
      (msg) => msg.recipient === recipient && !msg.delivered
    );
  }

  async getMessagesForUser(username: string): Promise<Message[]> {
    return Array.from(this.messages.values()).filter(
      (msg) => msg.recipient === username
    );
  }

  async markMessageDelivered(filename: string): Promise<void> {
    const message = Array.from(this.messages.values()).find(msg => msg.filename === filename);
    if (message) {
      message.delivered = true;
      this.messages.set(message.id, message);
    }
  }

  async deleteMessage(messageId: string): Promise<void> {
    const message = Array.from(this.messages.values()).find(msg => msg.messageId === messageId);
    if (message) {
      this.messages.delete(message.id);
    }
  }
}

export const storage = new MemStorage();

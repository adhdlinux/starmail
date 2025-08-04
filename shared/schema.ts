import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, jsonb, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: text("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id),
  token: text("token").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const messages = pgTable("messages", {
  id: text("id").primaryKey().default(sql`gen_random_uuid()`),
  filename: text("filename").notNull(),
  sender: text("sender").notNull(),
  recipient: text("recipient").notNull(),
  messageId: text("message_id").notNull(),
  delivered: boolean("delivered").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertSessionSchema = createInsertSchema(sessions).pick({
  userId: true,
  token: true,
  expiresAt: true,
});

export const insertMessageSchema = createInsertSchema(messages).pick({
  filename: true,
  sender: true,
  recipient: true,
  messageId: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertSession = z.infer<typeof insertSessionSchema>;
export type Session = typeof sessions.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messages.$inferSelect;

// WebSocket message types - following original spec
export const WebSocketMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("auth_request"),
    username: z.string(),
    password: z.string(),
  }),
  z.object({
    type: z.literal("auth_response"),
    success: z.boolean(),
    token: z.string().optional(),
    error: z.string().optional(),
  }),
  z.object({
    type: z.literal("send_message"),
    to: z.string(),
    message_id: z.string(),
    body: z.string().optional(),
  }),
  z.object({
    type: z.literal("check_messages"),
  }),
  z.object({
    type: z.literal("incoming_message"),
    from: z.string(),
    message_id: z.string(),
    filename: z.string(),
  }),
  z.object({
    type: z.literal("fetch_message"),
    filename: z.string(),
  }),
  z.object({
    type: z.literal("webrtc_signal"),
    data: z.any(),
    target: z.string().optional(),
  }),
  z.object({
    type: z.literal("message_sent"),
    message_id: z.string(),
    delivered: z.boolean(),
  }),
  z.object({
    type: z.literal("message_content"),
    filename: z.string(),
    content: z.object({
      sender: z.string(),
      body: z.string(),
      timestamp: z.string(),
      attachments: z.array(z.any()).optional(),
    }),
  }),
  z.object({
    type: z.literal("error"),
    message: z.string(),
  }),
]);

export type WebSocketMessage = z.infer<typeof WebSocketMessageSchema>;

// Message structure for ZIP file content
export const MessageContentSchema = z.object({
  sender: z.string(),
  recipient: z.string(),
  timestamp: z.string(),
  subject: z.string().optional(),
  body: z.string(),
  attachments: z.array(z.object({
    filename: z.string(),
    size: z.number(),
    type: z.string(),
  })).optional(),
});

export type MessageContent = z.infer<typeof MessageContentSchema>;

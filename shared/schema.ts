import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, jsonb, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: varchar("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id),
  token: text("token").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const messages = pgTable("messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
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

// WebSocket message types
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
]);

export type WebSocketMessage = z.infer<typeof WebSocketMessageSchema>;

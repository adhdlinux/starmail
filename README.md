# Overview

StarMail is a secure, domainless messaging application that provides end-to-end encrypted communication between users. The application uses a username*starmail addressing scheme where users are identified by usernames internally, but referenced externally with the *starmail suffix. Messages are encrypted using AES-256 encryption and stored as binary files with a custom format that includes both the encryption key and encrypted message content. The system supports file attachments and uses WebSocket connections for real-time messaging, with optional WebRTC integration for peer-to-peer data transfer.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
The client-side application is built using React with TypeScript and follows a modern component-based architecture. It uses Vite as the build tool and development server, providing fast hot module replacement and optimized builds. The UI is constructed using shadcn/ui components built on top of Radix UI primitives, styled with Tailwind CSS for consistent design and responsive layouts.

Key architectural decisions:
- **State Management**: Uses React Query (TanStack Query) for server state management and caching, avoiding the complexity of global state management libraries for this messaging-focused application
- **Routing**: Implements wouter for lightweight client-side routing instead of React Router to minimize bundle size
- **Form Handling**: Uses React Hook Form with Zod validation for type-safe form management and validation
- **Real-time Communication**: WebSocket connections for real-time messaging with fallback handling and reconnection logic

## Backend Architecture
The server follows an Express.js-based architecture with TypeScript, designed around secure messaging primitives. The application uses session-based authentication with Passport.js and implements a custom WebSocket server for real-time communication.

Key architectural decisions:
- **Authentication Strategy**: Session-based authentication using Passport.js with local strategy, chosen over JWT for better security in a WebSocket environment where token management is more complex
- **Message Storage**: Custom binary file format with embedded encryption keys, stored in the filesystem under recipient-specific directories for isolation
- **Database Layer**: Uses Drizzle ORM with PostgreSQL (via Neon Database) for user management and message metadata, while actual message content is stored as encrypted binary files
- **WebSocket Integration**: Custom WebSocket server integrated with the HTTP server for real-time message delivery and status updates

## Encryption and Security
The application implements a hybrid encryption approach where each message uses a unique AES-256 key for content encryption, with the key embedded directly in the binary message file.

Design rationale:
- **Per-message Keys**: Each message generates a fresh AES-256 key to ensure forward secrecy and limit the impact of any potential key compromise
- **Binary File Format**: Custom format with delimiters (sofk/eofk for keys, sofz/eofz for content) allows for efficient parsing and reduces overhead compared to JSON-based approaches
- **Filename Encoding**: Base64-encoded sender and UUID ensures unique file identification while maintaining some obfuscation

## Data Storage Architecture
The application uses a dual storage approach:
- **PostgreSQL Database**: Stores user accounts, session data, and message metadata (sender, recipient, delivery status, timestamps)
- **Filesystem Storage**: Encrypted message content and attachments stored in structured directories (`/server_data/<recipient>/temp/`)

This separation allows for efficient querying of message metadata while keeping sensitive content isolated and encrypted.

## Real-time Communication
WebSocket connections handle real-time messaging with a structured message protocol for authentication, message sending, and delivery confirmation. The system supports optional WebRTC integration for direct peer-to-peer file transfers, reducing server load for large attachments.

Protocol design:
- **Authentication Flow**: WebSocket-based authentication using username/password, returning session tokens for subsequent operations
- **Message Flow**: Sender notifies server of new message, server stores encrypted binary file, recipient polls for new messages
- **Delivery Confirmation**: Messages are marked as delivered and optionally deleted after successful retrieval

# External Dependencies

## Database and Storage
- **Neon Database**: PostgreSQL-compatible serverless database for user accounts, sessions, and message metadata
- **Drizzle ORM**: Type-safe database interactions with schema validation and migrations
- **File System**: Local file storage for encrypted message binaries and attachments

## Authentication and Security
- **Passport.js**: Authentication middleware with local strategy for username/password authentication
- **Express Session**: Session management with PostgreSQL session store for persistent login state
- **Node.js Crypto**: Built-in cryptographic functions for password hashing (scrypt) and AES encryption

## Real-time Communication
- **WebSocket (ws)**: WebSocket server implementation for real-time messaging
- **WebRTC (client-side)**: Browser-native WebRTC APIs for optional peer-to-peer file transfers

## UI and Development
- **Vite**: Build tool and development server with TypeScript support and hot module replacement
- **Tailwind CSS**: Utility-first CSS framework for styling
- **shadcn/ui**: Pre-built component library based on Radix UI primitives
- **React Query**: Server state management and caching
- **React Hook Form + Zod**: Form management with schema validation

## Development and Deployment
- **TypeScript**: Type safety across the entire application stack
- **ESBuild**: Fast JavaScript bundler for production builds
- **PostCSS**: CSS processing with Tailwind CSS integration
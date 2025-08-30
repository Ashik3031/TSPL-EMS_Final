# Overview

Telestation is a real-time sales leaderboard application designed to display on TV screens in sales environments. The system provides live performance tracking for sales teams, showing agent statistics, team performance, and announcements in a fullscreen dashboard format. The application supports role-based access with public TV display and authenticated admin/team leader dashboards.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **Framework**: React with TypeScript using Vite as the build tool
- **State Management**: Redux Toolkit for global state management with separate slices for authentication and leaderboard data
- **Real-time Updates**: Socket.IO client integration for live data synchronization
- **Routing**: Wouter for lightweight client-side routing
- **UI Components**: Shadcn/ui component library built on Radix UI primitives with Tailwind CSS for styling
- **Forms**: React Hook Form with Zod validation for type-safe form handling
- **Data Fetching**: TanStack Query (React Query) for server state management and caching

## Backend Architecture
- **Framework**: Express.js with TypeScript running on Node.js
- **Database**: MongoDB with Mongoose ODM for document-based data operations
- **Authentication**: JWT tokens stored in HTTP-only cookies with role-based access control (ADMIN, TL, AGENT)
- **Real-time Communication**: Socket.IO server with namespace-based room management for different user groups
- **API Design**: RESTful endpoints with modular route organization
- **Data Validation**: Zod schemas shared between client and server for consistent validation
- **Timezone Handling**: Asia/Kolkata (IST) timezone for all date/time operations with automatic daily/monthly resets

## Database Design
- **Users Collection**: Stores user accounts with roles, credentials, and profile information
- **Teams Collection**: Team information with targets and performance metrics
- **Agent Profiles Collection**: Extended agent data including points, activations, submissions, and daily presence
- **Announcements Collection**: Time-based announcements with severity levels and expiration
- **Relationships**: MongoDB ObjectId references between users, teams, and agent profiles

## Authentication & Authorization
- **JWT Strategy**: Stateless authentication using JSON Web Tokens
- **Cookie Storage**: Secure HTTP-only cookies for token storage
- **Role-Based Access**: Three-tier permission system (Admin > Team Leader > Agent)
- **Route Protection**: Client-side route guards with server-side validation
- **Public Access**: TV display route accessible without authentication

## Real-time Features
- **Socket.IO Integration**: Bidirectional communication for live updates
- **Room-based Broadcasting**: Separate channels for TV, admin, and team-specific updates
- **Event Types**: Agent updates, team changes, announcements, and presence status
- **Automatic Reconnection**: Client-side connection recovery and state synchronization

# External Dependencies

## Database & Hosting
- **MongoDB Atlas**: Cloud-hosted MongoDB database with replica set clustering
- **Replit Deployment**: Cloud hosting platform with integrated development environment

## UI & Styling
- **Tailwind CSS**: Utility-first CSS framework for responsive design
- **Radix UI**: Headless component primitives for accessibility and customization
- **Lucide React**: Icon library for consistent iconography
- **Google Fonts**: Inter font family for typography

## Development Tools
- **TypeScript**: Static type checking for both client and server code
- **Vite**: Fast development server and build tool with hot module replacement
- **ESBuild**: JavaScript bundler for server-side code compilation
- **Drizzle Kit**: Database migration and schema management tool

## Runtime Libraries
- **Socket.IO**: Real-time bidirectional event-based communication
- **Bcrypt**: Password hashing for secure credential storage
- **JsonWebToken**: Token generation and verification for authentication
- **Cookie Parser**: Express middleware for cookie handling
- **TanStack Query**: Server state management with caching and background updates
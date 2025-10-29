// Type definitions for the chatbot application

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  OPENAI_API_KEY: string;
}

export interface User {
  id: string;
  username: string;
  email?: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
}

export interface MCPServer {
  id: string;
  user_id: string;
  name: string;
  url: string;
  api_key?: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthRequest {
  username: string;
  password: string;
  email?: string;
}

export interface ChatRequest {
  message: string;
  conversation_id?: string;
}

export interface MCPServerRequest {
  name: string;
  url: string;
  api_key?: string;
  description?: string;
}


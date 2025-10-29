/**
 * NaturaAI Chatbot - Cloudflare Workers Backend
 *
 * Main entry point for the API with proper router design
 */

import { handleRegister, handleLogin, handleGetMe } from './auth';
import {
  handleGetConversations,
  handleCreateConversation,
  handleGetMessages,
  handleSendMessage,
} from './chat';
import {
  handleGetMCPServers,
  handleCreateMCPServer,
  handleUpdateMCPServer,
  handleDeleteMCPServer,
  handleDiscoverMCPTools,
  handleExecuteMCPTool,
} from './mcp';
import type { Env } from './types';

// ============================================================================
// CORS Configuration
// ============================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function handleCORS(request: Request): Response | null {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      headers: corsHeaders,
    });
  }
  return null;
}

function addCORSHeaders(response: Response): Response {
  const newHeaders = new Headers(response.headers);
  Object.entries(corsHeaders).forEach(([key, value]) => {
    newHeaders.set(key, value);
  });

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

// ============================================================================
// Route Matching Utilities
// ============================================================================

interface RouteMatch {
  params: Record<string, string>;
  matched: boolean;
}

/**
 * Match a path pattern and extract parameters
 * Examples:
 *   matchPath('/api/conversations/:id/messages', '/api/conversations/123/messages')
 *   => { matched: true, params: { id: '123' } }
 */
function matchPath(pattern: string, path: string): RouteMatch {
  const patternParts = pattern.split('/');
  const pathParts = path.split('/');

  if (patternParts.length !== pathParts.length) {
    return { matched: false, params: {} };
  }

  const params: Record<string, string> = {};

  for (let i = 0; i < patternParts.length; i++) {
    const patternPart = patternParts[i];
    const pathPart = pathParts[i];

    if (patternPart.startsWith(':')) {
      // Parameter
      const paramName = patternPart.slice(1);
      params[paramName] = pathPart;
    } else if (patternPart !== pathPart) {
      // Literal mismatch
      return { matched: false, params: {} };
    }
  }

  return { matched: true, params };
}

// ============================================================================
// Route Definitions
// ============================================================================

interface Route {
  method: string;
  pattern: string;
  handler: (request: Request, env: Env, params?: Record<string, string>) => Promise<Response>;
}

const routes: Route[] = [
  // Health check
  { method: 'GET', pattern: '/health', handler: async (_req, _env) => handleHealth() },
  { method: 'GET', pattern: '/', handler: async (_req, _env) => handleHealth() },

  // Authentication routes
  { method: 'POST', pattern: '/api/auth/register', handler: async (req, env) => handleRegister(req, env) },
  { method: 'POST', pattern: '/api/auth/login', handler: async (req, env) => handleLogin(req, env) },
  { method: 'GET', pattern: '/api/auth/me', handler: async (req, env) => handleGetMe(req, env) },

  // Conversation routes
  { method: 'GET', pattern: '/api/conversations', handler: async (req, env) => handleGetConversations(req, env) },
  { method: 'POST', pattern: '/api/conversations', handler: async (req, env) => handleCreateConversation(req, env) },

  // Message routes
  { method: 'GET', pattern: '/api/conversations/:conversationId/messages', handler: async (req, env, params) => handleGetMessages(req, env, params?.conversationId || '') },
  { method: 'POST', pattern: '/api/conversations/:conversationId/messages', handler: async (req, env, params) => handleSendMessage(req, env, params?.conversationId || '') },

  // MCP Server routes
  { method: 'GET', pattern: '/api/mcp-servers', handler: async (req, env) => handleGetMCPServers(req, env) },
  { method: 'POST', pattern: '/api/mcp-servers', handler: async (req, env) => handleCreateMCPServer(req, env) },
  { method: 'PUT', pattern: '/api/mcp-servers/:serverId', handler: async (req, env, params) => handleUpdateMCPServer(req, env, params?.serverId || '') },
  { method: 'DELETE', pattern: '/api/mcp-servers/:serverId', handler: async (req, env, params) => handleDeleteMCPServer(req, env, params?.serverId || '') },

  // MCP Tool routes
  { method: 'GET', pattern: '/api/mcp-servers/:serverId/tools', handler: async (req, env, params) => handleDiscoverMCPTools(req, env, params?.serverId || '') },
  { method: 'POST', pattern: '/api/mcp-servers/:serverId/tools/execute', handler: async (req, env, params) => handleExecuteMCPTool(req, env, params?.serverId || '') },
];

// ============================================================================
// Route Handler
// ============================================================================

/**
 * Find and execute the matching route
 */
async function routeRequest(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  console.log(`[Router] ${method} ${path}`);

  for (const route of routes) {
    if (route.method !== method) continue;

    const match = matchPath(route.pattern, path);
    if (match.matched) {
      console.log(`[Router] Matched route: ${route.pattern}`);
      try {
        const response = await route.handler(request, env, match.params);
        console.log(`[Router] Handler returned response`);
        return response;
      } catch (error) {
        console.error(`[Router] Handler error:`, error);
        throw error;
      }
    }
  }

  console.log(`[Router] No route matched`);
  return null;
}

// ============================================================================
// Built-in Handlers
// ============================================================================

async function handleHealth(): Promise<Response> {
  return new Response(JSON.stringify({
    status: 'ok',
    service: 'NaturaAI Chatbot API',
    version: '1.0.0',
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ============================================================================
// Main Handler
// ============================================================================

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Handle CORS preflight
    const corsResponse = handleCORS(request);
    if (corsResponse) {
      return corsResponse;
    }

    try {
      // Try to match and execute route
      const response = await routeRequest(request, env);

      // If route found, return with CORS headers
      if (response) {
        return addCORSHeaders(response);
      }

      // Route not found
      const notFoundResponse = new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
      return addCORSHeaders(notFoundResponse);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Internal server error';
      const errorResponse = new Response(JSON.stringify({ error: errorMessage }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
      return addCORSHeaders(errorResponse);
    }
  },
} satisfies ExportedHandler<Env>;

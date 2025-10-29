// MCP Server handlers

import { getSupabaseClient, getUserFromToken } from './supabase';
import type { Env, MCPServerRequest } from './types';

export async function handleGetMCPServers(request: Request, env: Env): Promise<Response> {
  const authHeader = request.headers.get('Authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const token = authHeader.substring(7);
  const user = await getUserFromToken(env, token);

  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = getSupabaseClient(env, token);

  const { data: servers, error } = await supabase
    .from('mcp_servers')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ servers }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function handleCreateMCPServer(request: Request, env: Env): Promise<Response> {
  const authHeader = request.headers.get('Authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const token = authHeader.substring(7);
  const user = await getUserFromToken(env, token);

  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await request.json() as MCPServerRequest;
    const { name, url, api_key, description } = body;

    if (!name || !url) {
      return new Response(JSON.stringify({ error: 'Name and URL are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const supabase = getSupabaseClient(env, token);

    const { data: server, error } = await supabase
      .from('mcp_servers')
      .insert({
        user_id: user.id,
        name,
        url,
        api_key,
        description,
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ server }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Invalid request body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function handleUpdateMCPServer(request: Request, env: Env, serverId: string): Promise<Response> {
  const authHeader = request.headers.get('Authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const token = authHeader.substring(7);
  const user = await getUserFromToken(env, token);

  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await request.json() as Partial<MCPServerRequest> & { is_active?: boolean };
    const supabase = getSupabaseClient(env, token);

    // Verify server belongs to user
    const { data: existingServer } = await supabase
      .from('mcp_servers')
      .select('id')
      .eq('id', serverId)
      .eq('user_id', user.id)
      .single();

    if (!existingServer) {
      return new Response(JSON.stringify({ error: 'Server not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const { data: server, error } = await supabase
      .from('mcp_servers')
      .update(body)
      .eq('id', serverId)
      .select()
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ server }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Invalid request body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function handleDeleteMCPServer(request: Request, env: Env, serverId: string): Promise<Response> {
  const authHeader = request.headers.get('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const token = authHeader.substring(7);
  const user = await getUserFromToken(env, token);

  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = getSupabaseClient(env, token);

  // Verify server belongs to user
  const { data: existingServer } = await supabase
    .from('mcp_servers')
    .select('id')
    .eq('id', serverId)
    .eq('user_id', user.id)
    .single();

  if (!existingServer) {
    return new Response(JSON.stringify({ error: 'Server not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { error } = await supabase
    .from('mcp_servers')
    .delete()
    .eq('id', serverId);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function handleDiscoverMCPTools(request: Request, env: Env, serverId: string): Promise<Response> {
  const authHeader = request.headers.get('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const token = authHeader.substring(7);
  const user = await getUserFromToken(env, token);

  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = getSupabaseClient(env, token);

  // Get MCP server
  const { data: server } = await supabase
    .from('mcp_servers')
    .select('*')
    .eq('id', serverId)
    .eq('user_id', user.id)
    .single();

  if (!server) {
    return new Response(JSON.stringify({ error: 'Server not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    // Discover tools from MCP server
    const tools = await discoverMCPTools(server.url, server.api_key);

    return new Response(JSON.stringify({ tools }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error discovering MCP tools:', error);
    return new Response(JSON.stringify({ error: 'Failed to discover tools from MCP server' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function handleExecuteMCPTool(request: Request, env: Env, serverId: string): Promise<Response> {
  const authHeader = request.headers.get('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const token = authHeader.substring(7);
  const user = await getUserFromToken(env, token);

  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await request.json() as { tool_name: string; arguments: Record<string, unknown> };
    const { tool_name, arguments: toolArgs } = body;

    if (!tool_name) {
      return new Response(JSON.stringify({ error: 'Tool name is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const supabase = getSupabaseClient(env, token);

    // Get MCP server
    const { data: server } = await supabase
      .from('mcp_servers')
      .select('*')
      .eq('id', serverId)
      .eq('user_id', user.id)
      .single();

    if (!server) {
      return new Response(JSON.stringify({ error: 'Server not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Execute tool on MCP server
    const result = await executeMCPTool(server.url, tool_name, toolArgs, server.api_key);

    return new Response(JSON.stringify({ result }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error executing MCP tool:', error);
    return new Response(JSON.stringify({ error: 'Failed to execute tool' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

// Helper functions for MCP protocol
async function discoverMCPTools(serverUrl: string, apiKey?: string): Promise<unknown[]> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  const response = await fetch(`${serverUrl}/tools`, {
    method: 'GET',
    headers,
  });

  if (!response.ok) {
    throw new Error(`Failed to discover tools: ${response.statusText}`);
  }

  const data = await response.json() as { tools?: unknown[] };
  return data.tools || [];
}

async function executeMCPTool(
  serverUrl: string,
  toolName: string,
  args: Record<string, unknown>,
  apiKey?: string
): Promise<unknown> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  const response = await fetch(`${serverUrl}/tools/${toolName}/execute`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ arguments: args }),
  });

  if (!response.ok) {
    throw new Error(`Failed to execute tool: ${response.statusText}`);
  }

  const data = await response.json() as { result?: unknown };
  return data.result;
}


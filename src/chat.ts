// Chat handlers

import { getSupabaseClient, getUserFromToken } from './supabase';
import type { Env, ChatRequest } from './types';
import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage } from '@langchain/core/messages';
import { loadMCPTools } from './langchain-mcp';
import OpenAI from 'openai';

export async function handleGetConversations(request: Request, env: Env): Promise<Response> {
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

  const { data: conversations, error } = await supabase
    .from('conversations')
    .select('*')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ conversations }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function handleCreateConversation(request: Request, env: Env): Promise<Response> {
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
    const body = await request.json() as { title?: string };
    const supabase = getSupabaseClient(env, token);

    const { data: conversation, error } = await supabase
      .from('conversations')
      .insert({
        user_id: user.id,
        title: body.title || 'New Conversation',
      })
      .select()
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ conversation }), {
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

export async function handleGetMessages(request: Request, env: Env, conversationId: string): Promise<Response> {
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

  // Verify conversation belongs to user
  const { data: conversation } = await supabase
    .from('conversations')
    .select('id')
    .eq('id', conversationId)
    .eq('user_id', user.id)
    .single();

  if (!conversation) {
    return new Response(JSON.stringify({ error: 'Conversation not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { data: messages, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ messages }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function handleSendMessage(request: Request, env: Env, conversationId: string): Promise<Response> {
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
    const body = await request.json() as ChatRequest;
    const { message } = body;

    if (!message) {
      return new Response(JSON.stringify({ error: 'Message is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const supabase = getSupabaseClient(env, token);

    // Verify conversation belongs to user
    const { data: conversation } = await supabase
      .from('conversations')
      .select('id')
      .eq('id', conversationId)
      .eq('user_id', user.id)
      .single();

    if (!conversation) {
      return new Response(JSON.stringify({ error: 'Conversation not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Save user message
    const { data: userMessage, error: userMessageError } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        role: 'user',
        content: message,
      })
      .select()
      .single();

    if (userMessageError) {
      return new Response(JSON.stringify({ error: userMessageError.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Get AI response with MCP server integration
    const aiResponse = await getAIResponse(message, env, user.id, token);

    // Save AI message
    const { data: aiMessage, error: aiMessageError } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        role: 'assistant',
        content: aiResponse,
      })
      .select()
      .single();

    if (aiMessageError) {
      return new Response(JSON.stringify({ error: aiMessageError.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({
      userMessage,
      aiMessage,
    }), {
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

async function getAIResponse(message: string, env: Env, userId: string, token: string): Promise<string> {
  if (!env.OPENAI_API_KEY) {
    return `Echo: ${message}`;
  }

  try {
    // Fetch user's active MCP servers
    const supabase = getSupabaseClient(env, token);
    console.log('[LangChain] Fetching MCP servers for user:', userId);

    const { data: mcpServers, error: mcpError } = await supabase
      .from('mcp_servers')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true);

    if (mcpError) {
      console.error('[LangChain] Supabase error:', mcpError);
      return 'I encountered an error fetching my configuration.';
    }

    console.log(`[LangChain] Found ${mcpServers?.length || 0} active MCP servers.`);

    // Initialize LangChain ChatOpenAI model
    const model = new ChatOpenAI({
      apiKey: env.OPENAI_API_KEY,
      model: 'gpt-3.5-turbo',
      temperature: 0.7,
    });

    // Load MCP tools if servers are available
    let openaiTools: any[] = [];
    let serverMap = new Map();

    if (mcpServers && mcpServers.length > 0) {
      console.log('[LangChain] Loading MCP tools...');
      const result = await loadMCPTools(mcpServers);
      openaiTools = result.tools;
      serverMap = result.serverMap;
      console.log(`[LangChain] Loaded ${openaiTools.length} tools from MCP servers`);
    }

    // If no tools, just use the model directly
    if (openaiTools.length === 0) {
      console.log('[LangChain] No tools available, using model directly');
      const response = await model.invoke([
        new HumanMessage(message),
      ]);
      return response.content as string;
    }

    // Use OpenAI client directly for tool calling
    console.log('[LangChain] Using OpenAI client directly for tool calling...');
    console.log('[LangChain] Number of tools:', openaiTools.length);
    console.log('[LangChain] Tools being sent to OpenAI:', JSON.stringify(openaiTools, null, 2));

    const openaiClient = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
    });

    console.log('[LangChain] User message:', message);

    const response = await openaiClient.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [
        {
          role: 'user',
          content: message,
        },
      ],
      tools: openaiTools,
      tool_choice: 'auto',
    });

    console.log('[LangChain] OpenAI response:', JSON.stringify(response, null, 2));

    // Check if model wants to use tools
    const toolCalls = response.choices[0].message.tool_calls;
    if (!toolCalls || toolCalls.length === 0) {
      console.log('[LangChain] Model did not request tools');
      return response.choices[0].message.content || 'No response';
    }

    // Execute tool calls
    console.log(`[LangChain] Model requested ${toolCalls.length} tool(s)`);
    console.log('[LangChain] Full tool calls response:', JSON.stringify(toolCalls, null, 2));
    const toolResults: any[] = [];
    const messages: any[] = [
      {
        role: 'user',
        content: message,
      },
      response.choices[0].message,
    ];

    for (const toolCall of toolCalls) {
      try {
        const toolName = (toolCall as any).function.name;
        const toolArgs = JSON.parse((toolCall as any).function.arguments);

        console.log(`[LangChain] Executing tool: ${toolName}`);
        console.log(`[LangChain] Tool call args:`, toolArgs);

        const server = serverMap.get(toolName);
        if (!server) {
          console.error(`[LangChain] Server not found for tool: ${toolName}`);
          toolResults.push({
            tool_call_id: toolCall.id,
            content: `Tool ${toolName} not found`,
          });
          continue;
        }

        console.log(`[LangChain] Parsed args:`, toolArgs);

        const { executeMCPTool } = await import('./langchain-mcp.js');
        const result = await executeMCPTool(server, toolName, toolArgs);
        console.log(`[LangChain] Tool ${toolName} result:`, result);
        toolResults.push({
          tool_call_id: toolCall.id,
          content: JSON.stringify(result),
        });
      } catch (error) {
        console.error(`[LangChain] Error executing tool:`, error);
        toolResults.push({
          tool_call_id: toolCall.id,
          content: `Error: ${(error as Error).message}`,
        });
      }
    }

    // Add tool results to messages
    for (const result of toolResults) {
      messages.push({
        role: 'tool',
        tool_call_id: result.tool_call_id,
        content: result.content,
      });
    }

    // Second call to model with tool results
    console.log('[LangChain] Calling model with tool results...');
    const finalResponse = await openaiClient.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: messages as any,
    });

    const aiMessage = finalResponse.choices[0].message.content || 'No response';

    console.log('[LangChain] Final response:', aiMessage);
    return aiMessage;
  } catch (error) {
    console.error('[LangChain] Error:', error);
    return 'I encountered an error while processing your request. Please try again.';
  }
}

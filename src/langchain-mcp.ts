// LangChain MCP Integration Module

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

export interface McpServer {
  id: string;
  user_id: string;
  name: string;
  url: string;
  api_key?: string;
  is_active: boolean;
  created_at: string;
}

export interface McpTool {
  name: string;
  description: string;
  input_schema?: unknown;
  inputSchema?: unknown; // MCP SDK uses camelCase
}

/**
 * Discovers tools from an MCP server
 */
export async function discoverMCPTools(
  serverUrl: string,
  apiKey?: string
): Promise<any[]> {
  try {
    console.log(`[LangChain-MCP] Discovering tools from: ${serverUrl}`);

    const transportOptions: any = {
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (apiKey) {
      transportOptions.headers['Authorization'] = `Bearer ${apiKey}`;
    }

    const transport = new StreamableHTTPClientTransport(
      new URL(serverUrl),
      transportOptions
    );

    const client = new Client({
      name: 'NaturaAI-Discoverer',
      version: '1.0.0',
    });

    await client.connect(transport);
    console.log(`[LangChain-MCP] Connected to server: ${serverUrl}`);

    const toolsResponse = await client.listTools();
    console.log(
      `[LangChain-MCP] Discovered ${toolsResponse.tools?.length || 0} tools`
    );

    // Log detailed tool information
    if (toolsResponse.tools) {
      for (const tool of toolsResponse.tools) {
        console.log(`[LangChain-MCP] Tool: ${tool.name}`);
        console.log(`[LangChain-MCP] Description: ${tool.description}`);
        console.log(`[LangChain-MCP] Input Schema:`, JSON.stringify(tool.inputSchema, null, 2));
      }
    }

    await client.close();
    return toolsResponse.tools || [];
  } catch (error) {
    console.error(`[LangChain-MCP] Error discovering tools from ${serverUrl}:`, error);
    return [];
  }
}

/**
 * Executes a tool on an MCP server
 */
export async function executeMCPTool(
  server: McpServer,
  toolName: string,
  args: unknown
): Promise<unknown> {
  try {
    console.log(
      `[LangChain-MCP] Executing tool: ${toolName} on ${server.name}`
    );

    const transportOptions: any = {
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (server.api_key) {
      transportOptions.headers['Authorization'] = `Bearer ${server.api_key}`;
    }

    const transport = new StreamableHTTPClientTransport(
      new URL(server.url),
      transportOptions
    );

    const client = new Client({
      name: 'NaturaAI-Executor',
      version: '1.0.0',
    });

    await client.connect(transport);
    console.log(`[LangChain-MCP] Connected. Calling tool: ${toolName}`);

    const toolResponse = await client.callTool({
      name: toolName,
      arguments: args as { [x: string]: unknown },
    });

    console.log(`[LangChain-MCP] Tool ${toolName} executed successfully`);
    await client.close();

    return toolResponse.result || toolResponse;
  } catch (error) {
    console.error(
      `[LangChain-MCP] Error executing tool ${toolName}:`,
      error
    );
    throw new Error(
      `Failed to execute tool ${toolName}: ${(error as Error).message}`
    );
  }
}

/**
 * Converts MCP tools to OpenAI tool format
 */
export function convertMCPToolsToOpenAI(
  mcpTools: any[],
  serverMap: Map<string, McpServer>
): any[] {
  return mcpTools.map((mcpTool) => {
    const server = serverMap.get(mcpTool.name);
    if (!server) {
      throw new Error(`Server not found for tool: ${mcpTool.name}`);
    }

    // Get schema from either input_schema or inputSchema (MCP SDK uses camelCase)
    const schema = mcpTool.input_schema || mcpTool.inputSchema;
    console.log(`[LangChain-MCP] Tool schema for ${mcpTool.name}:`, JSON.stringify(schema, null, 2));

    // Convert to OpenAI format
    let parameters: any = {
      type: 'object',
      properties: {},
      required: [],
    };

    if (schema && typeof schema === 'object') {
      const inputSchema = schema as any;
      if (inputSchema.properties) {
        parameters.properties = inputSchema.properties;
      }
      if (inputSchema.required) {
        parameters.required = inputSchema.required;
      }
    }

    console.log(`[LangChain-MCP] OpenAI parameters for ${mcpTool.name}:`, JSON.stringify(parameters, null, 2));

    return {
      type: 'function',
      function: {
        name: mcpTool.name,
        description: mcpTool.description,
        parameters: parameters,
      },
    };
  });
}

/**
 * Loads all MCP tools for a user
 */
export async function loadMCPTools(
  mcpServers: McpServer[]
): Promise<{
  tools: any[];
  serverMap: Map<string, McpServer>;
}> {
  const allTools: any[] = [];
  const serverMap = new Map<string, McpServer>();

  for (const server of mcpServers) {
    console.log(
      `[LangChain-MCP] Loading tools from server: ${server.name}`
    );
    const serverTools = await discoverMCPTools(server.url, server.api_key);

    for (const tool of serverTools) {
      serverMap.set(tool.name, server);
      allTools.push(tool);
    }
  }

  console.log(`[LangChain-MCP] Total tools loaded: ${allTools.length}`);

  const openaiTools = convertMCPToolsToOpenAI(allTools, serverMap);

  return {
    tools: openaiTools,
    serverMap,
  };
}


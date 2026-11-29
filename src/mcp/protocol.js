'use strict';

// The MCP protocol loop: JSON-RPC 2.0 messages in, replies out. It knows nothing about clubs;
// tools are handed to it. A tool that ran and failed is a result with isError, while a malformed
// request is a JSON-RPC error.

class ProtocolError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// "The tool ran and the answer is no": reported to the model as a result with isError.
class ToolError extends Error {}

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const toolResult = (id, text, isError = false) => ok(id, { content: [{ type: 'text', text }], isError });

function createMcpHandler({ tools, serverInfo, onError = () => {} }) {
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  const listed = tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));

  async function callTool(msg) {
    const tool = byName.get(msg.params?.name);
    if (!tool) return fail(msg.id, -32602, `Unknown tool: ${msg.params?.name}`);
    try {
      const output = await tool.handler(msg.params.arguments ?? {});
      return toolResult(msg.id, typeof output === 'string' ? output : JSON.stringify(output, null, 2));
    } catch (error) {
      if (error instanceof ProtocolError) return fail(msg.id, error.code, error.message);
      // Service errors carry the same HTTP-style status the REST API uses, so both doors give one answer.
      if (error.status) return toolResult(msg.id, `Error ${error.status}: ${error.message}`, true);
      if (error instanceof ToolError) return toolResult(msg.id, error.message, true);
      onError(error);
      return toolResult(msg.id, 'The tool failed unexpectedly.', true);
    }
  }

  return async function handle(msg) {
    if (msg.method === 'initialize') {
      return ok(msg.id, { protocolVersion: msg.params?.protocolVersion, capabilities: { tools: {} }, serverInfo });
    }
    if (msg.method === 'notifications/initialized') return null;
    if (msg.method === 'tools/list') return ok(msg.id, { tools: listed });
    if (msg.method === 'tools/call') return callTool(msg);
    if (msg.id !== undefined) return fail(msg.id, -32601, `Unknown method: ${msg.method}`);
    return null;
  };
}

module.exports = { createMcpHandler, ProtocolError, ToolError };

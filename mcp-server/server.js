
const readline = require('node:readline');
const fs = require('node:fs');
const path = require('node:path');

// Load lecture data
const lectures = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, 'lectures.json'),
    'utf8'
  )
);

// Create a tool result
function textResult(id, text, isError = false) {
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [{ type: 'text', text }],
      isError
    }
  };
}

// Available MCP tools
const tools = [
  {
    name: 'find_lecture',
    description:
      'Return the title and topics of one course lecture by its number, 1 to 12. Use it when asked what a lecture covers.',
    inputSchema: {
      type: 'object',
      properties: {
        number: {
          type: 'integer',
          description: 'Lecture number, 1 to 12'
        }
      },
      required: ['number']
    }
  },
  {
    name: 'search_lectures',
    description:
      'Search course lectures by a keyword found in their titles or topics. Use this tool when looking for lectures about a specific subject.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: {
          type: 'string',
          description: 'Keyword to search for, such as HTTP or testing'
        }
      },
      required: ['keyword']
    }
  }
];

// Send a JSON-RPC response
function send(reply) {
  process.stdout.write(JSON.stringify(reply) + '\n');
}

// Process incoming MCP requests
function handle(msg) {

  // Initialize
  if (msg.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        protocolVersion: msg.params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: {
          name: 'lectures',
          version: '0.1.0'
        }
      }
    };
  }

  // Notification: no response
  if (msg.method === 'notifications/initialized') {
    return null;
  }

  // Return available tools
  if (msg.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id: msg.id,
      result: { tools }
    };
  }

  // Execute MCP tools
  if (msg.method === 'tools/call') {
    const name = msg.params.name;
    const args = msg.params.arguments || {};

    // Tool 1: Find lecture by number
    if (name === 'find_lecture') {
      const lecture = lectures.find(
        l => l.number === args.number
      );

      if (!lecture) {
        return textResult(
          msg.id,
          'There is no lecture ' + args.number +
          '. The course has lectures 1 to 12.',
          true
        );
      }

      return textResult(
        msg.id,
        'Lecture ' + lecture.number + ': ' +
        lecture.title + '. Topics: ' + lecture.topics
      );
    }

    // Tool 2: Search lectures by keyword
    if (name === 'search_lectures') {
      if (
        typeof args.keyword !== 'string' ||
        args.keyword.trim() === ''
      ) {
        return {
          jsonrpc: '2.0',
          id: msg.id,
          error: {
            code: -32602,
            message: 'A non-empty keyword is required'
          }
        };
      }

      const keyword = args.keyword.trim().toLowerCase();

      const matches = lectures.filter(lecture => {
        const title = String(lecture.title).toLowerCase();
        const topics = String(lecture.topics).toLowerCase();

        return (
          title.includes(keyword) ||
          topics.includes(keyword)
        );
      });

      if (matches.length === 0) {
        return textResult(
          msg.id,
          'No lectures found matching: ' + args.keyword
        );
      }

      const result = matches.map(lecture =>
        'Lecture ' + lecture.number +
        ': ' + lecture.title +
        '. Topics: ' + lecture.topics
      ).join('\n');

      return textResult(msg.id, result);
    }

    // Unknown tool
    return {
      jsonrpc: '2.0',
      id: msg.id,
      error: {
        code: -32602,
        message: 'Unknown tool: ' + name
      }
    };
  }

  // Unknown method
  if (msg.id !== undefined) {
    return {
      jsonrpc: '2.0',
      id: msg.id,
      error: {
        code: -32601,
        message: 'Unknown method: ' + msg.method
      }
    };
  }

  return null;
}

// Read messages from standard input
const lines = readline.createInterface({
  input: process.stdin
});

lines.on('line', line => {
  console.error('got: ' + line);

  const msg = JSON.parse(line);
  const reply = handle(msg);

  if (reply) {
    send(reply);
  }
});

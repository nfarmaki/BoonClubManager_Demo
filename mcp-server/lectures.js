'use strict';

// The two Exercise 1 tools, kept as they were so the Exercise 1 check keeps passing:
// they answer from lectures.json and know nothing about the clubs.

const fs = require('node:fs');
const path = require('node:path');
const { ProtocolError, ToolError } = require('../src/mcp/protocol');

const lectures = JSON.parse(fs.readFileSync(path.join(__dirname, 'lectures.json'), 'utf8'));

module.exports = [
  {
    name: 'find_lecture',
    description:
      'Return the title and topics of one course lecture by its number, 1 to 12. Use it when asked what a lecture covers.',
    inputSchema: {
      type: 'object',
      properties: {
        number: {
          type: 'integer',
          description: 'Lecture number, 1 to 12',
        },
      },
      required: ['number'],
    },
    handler: (args) => {
      const lecture = lectures.find((l) => l.number === args.number);
      if (!lecture) {
        throw new ToolError(`There is no lecture ${args.number}. The course has lectures 1 to 12.`);
      }
      return `Lecture ${lecture.number}: ${lecture.title}. Topics: ${lecture.topics}`;
    },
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
          description: 'Keyword to search for, such as HTTP or testing',
        },
      },
      required: ['keyword'],
    },
    handler: (args) => {
      if (typeof args.keyword !== 'string' || args.keyword.trim() === '') {
        throw new ProtocolError(-32602, 'A non-empty keyword is required');
      }
      const keyword = args.keyword.trim().toLowerCase();
      const matches = lectures.filter((lecture) => {
        const title = String(lecture.title).toLowerCase();
        const topics = String(lecture.topics).toLowerCase();
        return title.includes(keyword) || topics.includes(keyword);
      });
      if (matches.length === 0) return `No lectures found matching: ${args.keyword}`;
      return matches.map((lecture) => `Lecture ${lecture.number}: ${lecture.title}. Topics: ${lecture.topics}`).join('\n');
    },
  },
];

#!/usr/bin/env node
// stdio entry point: `wavespeed-mcp` (or `npx -y @wavespeed/mcp@latest`).
// serveStdio answers both the 2026-07-28 protocol and the initialize-based
// revisions, chosen by how the client opens the connection.

import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server.js';
import { unwrapStringArguments } from './lib/string-arguments.js';

// Every inbound message passes through unwrapStringArguments before serveStdio
// sees it (see that file for the client that needs it).
const transport = new StdioServerTransport();
let deliver: StdioServerTransport['onmessage'];
Object.defineProperty(transport, 'onmessage', {
  configurable: true,
  get: () => deliver,
  set: (handler: StdioServerTransport['onmessage']) => {
    deliver = handler && ((message, ...rest) => handler(unwrapStringArguments(message), ...rest));
  },
});

serveStdio(() => createServer(), { transport });
// stdout belongs to the MCP protocol; anything human goes to stderr.
console.error('wavespeed-mcp: serving on stdio');

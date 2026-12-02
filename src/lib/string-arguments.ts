// Antigravity's call_mcp_tool can send a tools/call whose `arguments` is the
// object JSON-encoded as a string ("{}"). The SDK refuses that as invalid
// params, so unwrap it before the message reaches the server. Anything else
// passes through untouched.
export function unwrapStringArguments<T>(message: T): T {
  const m = message as { method?: unknown; params?: { arguments?: unknown } };
  if (m?.method !== 'tools/call' || typeof m.params?.arguments !== 'string') return message;
  const text = m.params.arguments.trim();
  if (!text.startsWith('{')) return message;
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return message;
    return { ...m, params: { ...m.params, arguments: parsed } } as T;
  } catch {
    return message;
  }
}

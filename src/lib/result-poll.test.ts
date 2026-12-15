import { runInNewContext } from 'node:vm';
import { afterEach, expect, it, vi } from 'vitest';
import { loadView } from './app.js';

afterEach(() => { vi.useRealTimers(); });

it('refreshes the same prediction through interruptions and long runs, then stops', async () => {
  vi.useFakeTimers();
  const buttons: Record<string, () => void> = {};
  const element = () => ({
    textContent: '',
    appendChild() {},
    setAttribute() {},
    addEventListener(name: string, fn: () => void) { buttons[name] = fn; },
  });
  const nodes: Record<string, ReturnType<typeof element>> = {};
  let receive: (e: unknown) => void;
  const calls: any[] = [];
  const parent = { postMessage(m: any) { if (m.method === 'tools/call') calls.push(m); } };
  const send = (data: object) => receive({ source: parent, data: { jsonrpc: '2.0', ...data } });
  runInNewContext(loadView().split('<script>')[1].split('</script>')[0], {
    window: { parent, addEventListener(name: string, fn: typeof receive) { if (name === 'message') receive = fn; } },
    document: {
      createElement: element,
      getElementById: (id: string) => nodes[id] ??= element(),
      documentElement: { getBoundingClientRect: () => ({ height: 100 }) },
    },
    Date, setInterval, clearInterval, setTimeout, clearTimeout,
  });
  send({ method: 'ui/notifications/tool-result', params: { structuredContent: { id: 'one', status: 'created' } } });
  const reply = (status: string) => send({ id: calls.at(-1).id, result: { structuredContent: { id: 'one', status } } });
  reply('processing');
  await vi.advanceTimersByTimeAsync(1);
  expect(nodes.state.textContent).toBe('processing');
  buttons.click();
  buttons.click();
  expect(calls).toHaveLength(2);
  send({ id: calls.at(-1).id, error: { message: 'network' } });
  await vi.advanceTimersByTimeAsync(3001);
  expect(calls).toHaveLength(3);
  for (let i = 0; i < 81; i++) {
    reply('processing');
    await vi.advanceTimersByTimeAsync(10001);
  }
  expect(calls).toHaveLength(84);
  expect(calls.every(c => c.params.name === 'get_prediction' && c.params.arguments.id === 'one')).toBe(true);
  reply('failed');
  await vi.advanceTimersByTimeAsync(60000);
  expect(nodes.state.textContent).toBe('failed');
  expect(calls).toHaveLength(84);
});

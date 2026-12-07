import { test, expect, BrowserContext, WebSocketRoute } from '@playwright/test'

// Two users chat over a WebSocket. No real server: the page is served with
// context.route() and the socket with context.routeWebSocket(), and the test
// itself relays messages between the two users (a tiny in-memory chat server).

const CHAT_URL = 'http://chat.local/room/1';

const CHAT_PAGE = `<!doctype html>
<html><body>
  <div data-testid="messages"></div>
  <label>Message <textarea></textarea></label>
  <button>Send</button>
  <script>
    const me = new URLSearchParams(location.search).get('user');
    const ws = new WebSocket('ws://chat.local/ws');
    const box = document.querySelector('[data-testid=messages]');
    const input = document.querySelector('textarea');
    ws.onmessage = e => {
      const msg = JSON.parse(e.data);
      const div = document.createElement('div');
      div.setAttribute('data-testid', 'message');
      div.setAttribute('data-direction', msg.from === me ? 'outgoing' : 'incoming');
      div.textContent = msg.from + ': ' + msg.text;
      box.appendChild(div);
    };
    document.querySelector('button').onclick = () => {
      ws.send(JSON.stringify({ from: me, text: input.value }));
      input.value = '';
    };
  </script>
</body></html>`;

async function openChat(context: BrowserContext, user: string, clients: WebSocketRoute[]) {
  await context.route('http://chat.local/room/**', route =>
    route.fulfill({ contentType: 'text/html', body: CHAT_PAGE }));

  // every message from one user is broadcast to everyone in the room
  await context.routeWebSocket('ws://chat.local/ws', ws => {
    clients.push(ws);
    ws.onMessage(message => clients.forEach(client => client.send(message)));
  });

  const page = await context.newPage();
  await page.goto(`${CHAT_URL}?user=${user}`);
  return page;
}


test('two users can chat in real time', async ({ browser }) => {

  const clients: WebSocketRoute[] = [];   // sockets in this chat room

  // two separate users = two browser contexts (own cookies, own socket)
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await openChat(contextA, 'A', clients);
  const pageB = await openChat(contextB, 'B', clients);

  const chatA = pageA.getByTestId('messages');
  const chatB = pageB.getByTestId('messages');

  await test.step('A sends, B receives', async () => {
    await pageA.getByRole('textbox', { name: 'Message' }).fill('Hello from A');
    await pageA.getByRole('button', { name: 'Send' }).click();

    await expect(chatA).toContainText('Hello from A');
    await expect(chatB).toContainText('Hello from A');   // web-first assertion waits, no sleep
  });

  await test.step('B replies, A receives', async () => {
    await pageB.getByRole('textbox', { name: 'Message' }).fill('Hi A, B here');
    await pageB.getByRole('button', { name: 'Send' }).click();

    await expect(chatB).toContainText('Hi A, B here');
    await expect(chatA).toContainText('Hi A, B here');
  });

  await test.step('sender sees outgoing, receiver sees incoming', async () => {
    const onA = chatA.getByTestId('message').filter({ hasText: 'Hello from A' });
    const onB = chatB.getByTestId('message').filter({ hasText: 'Hello from A' });
    await expect(onA).toHaveAttribute('data-direction', 'outgoing');
    await expect(onB).toHaveAttribute('data-direction', 'incoming');
  });

  await contextA.close();
  await contextB.close();
});

import { once } from 'node:events';
import {
  createServer,
  type IncomingHttpHeaders,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Webhook {
  headers: IncomingHttpHeaders;
  body: string;
}

/** A customer's server. Change `answer` to make it fail. */
export async function startReceiver() {
  const receiver = {
    url: '',
    received: [] as Webhook[],
    answer: (response: ServerResponse, _webhook: Webhook): void => {
      response.end('ok');
    },
    stop() {
      server.close();
      server.closeAllConnections();
    },
  };
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const webhook = {
        headers: request.headers,
        body: Buffer.concat(chunks).toString(),
      };
      receiver.received.push(webhook);
      receiver.answer(response, webhook);
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  receiver.url = `http://127.0.0.1:${port}/webhooks`;
  return receiver;
}

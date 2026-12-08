import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';

import { TERMINAL_MESSAGE, TerminalClientMessageSchema } from '@flowcode/types';
import type { TerminalServerMessage } from '@flowcode/types';

import type { TerminalService } from '../services/terminal-service';

export interface CodeTerminalRouteDeps {
  terminal: TerminalService;
}

/**
 * Registers `GET /api/v1/terminal`, the WebSocket of the built-in terminal. It gives
 * whoever opens it a shell with the user's rights, so it is reachable only through the
 * origin guard and with the session token, like every route of the local server.
 *
 * The client sends `input` and `resize`; the server sends `ready` once, then `output`,
 * and `exit` when the shell ends. Anything else a client sends is ignored.
 */
export const registerCodeTerminalRoute = (
  app: FastifyInstance,
  deps: CodeTerminalRouteDeps,
): void => {
  const { terminal } = deps;
  app.addHook('onClose', () => {
    terminal.dispose();
  });

  app.get('/api/v1/terminal', { websocket: true }, (socket: WebSocket) => {
    const send = (message: TerminalServerMessage): void => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
    };
    send({ type: TERMINAL_MESSAGE.READY, cwd: terminal.cwd, shell: terminal.shell });
    const detach = terminal.attach({
      onOutput: (data) => {
        send({ type: TERMINAL_MESSAGE.OUTPUT, data });
      },
      onExit: (code) => {
        send({ type: TERMINAL_MESSAGE.EXIT, code });
      },
    });

    socket.on('message', (raw: Buffer) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const message = TerminalClientMessageSchema.safeParse(parsed);
      if (!message.success) return;
      if (message.data.type === TERMINAL_MESSAGE.INPUT) terminal.write(message.data.data);
      else terminal.resize(message.data.cols, message.data.rows);
    });
    socket.on('close', detach);
  });
};

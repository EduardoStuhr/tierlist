import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import type {
  ActionAck,
  AddCustomThemePayload,
  ClientRoomState,
  CreateRoomPayload,
  JoinRoomPayload,
  PlayerVote,
  ReconnectRoomPayload,
  RoomSettings,
} from './shared/gameTypes.ts';
import { BUILT_IN_THEMES } from './shared/themes.ts';
import { GameEngine, type ServerRoom } from './server/gameEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const app = express();
  const httpServer = http.createServer(app);

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingInterval: 10000,
    pingTimeout: 20000,
  });

  app.use(express.json());

  const broadcastRoom = (room: ServerRoom) => {
    for (const player of room.players) {
      if (player.connected && player.socketId) {
        const state = engine.buildClientState(room, player.id);
        io.to(player.socketId).emit('room:state', state);
      }
    }
  };

  const emitToast = (roomCode: string, message: string) => {
    io.to(roomCode).emit('room:toast', { message });
  };

  const engine = new GameEngine(broadcastRoom, emitToast);

  // Public API endpoints for room lookup and theme preview (only theme titles/categories, never active room secrets)
  app.get('/api/rooms/:code', (req, res) => {
    const summary = engine.getRoomSummary(req.params.code);
    res.json(summary);
  });

  app.get('/api/themes/catalog', (_req, res) => {
    res.json({
      count: BUILT_IN_THEMES.length,
      themes: BUILT_IN_THEMES.map((t) => ({
        id: t.id,
        title: t.title,
        category: t.category,
        itemCount: t.items.length,
      })),
    });
  });

  io.on('connection', (socket) => {
    socket.on(
      'room:create',
      (payload: CreateRoomPayload, ack?: (res: ActionAck<{ state: ClientRoomState }>) => void) => {
        const result = engine.createRoom(socket.id, payload);
        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }
        socket.join(result.room.code);
        const state = engine.buildClientState(result.room, result.player.id);
        ack?.({ ok: true, data: { state } });
        broadcastRoom(result.room);
      }
    );

    socket.on(
      'room:join',
      (payload: JoinRoomPayload, ack?: (res: ActionAck<{ state: ClientRoomState }>) => void) => {
        const result = engine.joinRoom(socket.id, payload);
        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }
        socket.join(result.room.code);
        const state = engine.buildClientState(result.room, result.player.id);
        ack?.({ ok: true, data: { state } });
      }
    );

    socket.on(
      'room:reconnect',
      (
        payload: ReconnectRoomPayload,
        ack?: (res: ActionAck<{ state: ClientRoomState }>) => void
      ) => {
        const result = engine.reconnectRoom(socket.id, payload);
        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }
        socket.join(result.room.code);
        const state = engine.buildClientState(result.room, result.player.id);
        ack?.({ ok: true, data: { state } });
      }
    );

    socket.on('room:leave', (ack?: (res: ActionAck) => void) => {
      const membership = engine.getSocketMembership(socket.id);
      if (membership) {
        socket.leave(membership.code);
      }
      engine.leaveBySocket(socket.id, true);
      ack?.({ ok: true });
    });

    socket.on(
      'room:updateSettings',
      (patch: Partial<RoomSettings>, ack?: (res: ActionAck) => void) => {
        const res = engine.updateSettings(socket.id, patch);
        ack?.(res);
      }
    );

    socket.on(
      'room:addCustomTheme',
      (payload: AddCustomThemePayload, ack?: (res: ActionAck) => void) => {
        const res = engine.addCustomTheme(socket.id, payload);
        ack?.(res);
      }
    );

    socket.on(
      'room:removeCustomTheme',
      (payload: { themeId: string }, ack?: (res: ActionAck) => void) => {
        const res = engine.removeCustomTheme(socket.id, payload.themeId);
        ack?.(res);
      }
    );

    socket.on('room:startGame', (ack?: (res: ActionAck) => void) => {
      const res = engine.startGame(socket.id);
      ack?.(res);
    });

    socket.on(
      'round:placeItem',
      (payload: { slotIndex: number }, ack?: (res: ActionAck) => void) => {
        const res = engine.placeItem(socket.id, payload.slotIndex);
        ack?.(res);
      }
    );

    socket.on('round:submitVote', (payload: PlayerVote, ack?: (res: ActionAck) => void) => {
      const res = engine.submitVote(socket.id, payload);
      ack?.(res);
    });

    socket.on('round:next', (ack?: (res: ActionAck) => void) => {
      const res = engine.advanceNextRound(socket.id);
      ack?.(res);
    });

    socket.on('room:playAgain', (ack?: (res: ActionAck) => void) => {
      const res = engine.playAgain(socket.id);
      ack?.(res);
    });

    socket.on('disconnect', () => {
      engine.handleDisconnect(socket.id);
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Tier List às Cegas server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

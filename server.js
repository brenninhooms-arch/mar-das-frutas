const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' }, pingInterval: 25000, pingTimeout: 20000 });
const rooms = new Map();
app.use(express.static(__dirname));
app.get('/health', (_req, res) => res.json({ ok: true, game: 'Mar das Frutas Multiplayer' }));
function makeCode() { return crypto.randomBytes(3).toString('hex').toUpperCase(); }
function cleanPlayer(p) {
  return { id: p.id, name: String(p.name || 'Pirata').slice(0, 16), x: 0, y: 0, z: 0, yaw: 0, moving: false };
}
io.on('connection', socket => {
  socket.on('room:create', ({ name } = {}, done = () => {}) => {
    let code; do { code = makeCode(); } while (rooms.has(code));
    const room = { players: new Map() }; rooms.set(code, room);
    socket.join(code); socket.data.room = code;
    const player = cleanPlayer({ id: socket.id, name }); room.players.set(socket.id, player);
    done({ ok: true, code, id: socket.id, players: [...room.players.values()] });
  });
  socket.on('room:join', ({ code, name } = {}, done = () => {}) => {
    code = String(code || '').trim().toUpperCase(); const room = rooms.get(code);
    if (!room) return done({ ok: false, error: 'Sala não encontrada. Confira o código.' });
    if (room.players.size >= 2) return done({ ok: false, error: 'Essa sala já está cheia (máximo de 2 jogadores).' });
    socket.join(code); socket.data.room = code;
    const player = cleanPlayer({ id: socket.id, name }); room.players.set(socket.id, player);
    socket.to(code).emit('player:joined', player);
    done({ ok: true, code, id: socket.id, players: [...room.players.values()] });
  });
  socket.on('player:move', data => {
    const code = socket.data.room; const room = rooms.get(code); if (!room) return;
    const p = room.players.get(socket.id); if (!p || !data) return;
    for (const k of ['x','y','z','yaw']) if (Number.isFinite(data[k])) p[k] = Math.max(-2000, Math.min(2000, data[k]));
    p.moving = !!data.moving;
    socket.to(code).emit('player:moved', p);
  });
  socket.on('disconnect', () => {
    const code = socket.data.room; const room = rooms.get(code); if (!room) return;
    room.players.delete(socket.id); socket.to(code).emit('player:left', socket.id);
    if (!room.players.size) rooms.delete(code);
  });
});
const port = process.env.PORT || 3000;
server.listen(port, '0.0.0.0', () => console.log(`Mar das Frutas multiplayer on ${port}`));

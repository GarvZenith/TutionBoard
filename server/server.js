const express = require('express');
const http = require('http');
const os = require('os');
const path = require('path');
const cors = require('cors');
const { Server } = require('socket.io');
const { translateCaption, recognizeHandwritingWithGemini } = require('./translator');
const { recognizeStrokesWindows, shutdownInkWorker } = require('./ink/inkBridge');

const MAX_STROKES_PER_BOARD = 2500;
const MAX_CHAT_MESSAGES = 100;

function getLanAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push({ name, address: iface.address });
      }
    }
  }
  return addresses;
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function sanitizeCode(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
}

function serializeParticipants(room) {
  return Array.from(room.participants.values()).map((p) => ({
    socketId: p.socketId,
    clientId: p.clientId,
    name: p.name,
    role: p.role,
    handRaised: p.handRaised,
    micMuted: p.micMuted,
    camOff: p.camOff,
    screenSharing: Boolean(p.screenSharing),
    canDrawOnTeacherBoard: p.canDrawOnTeacherBoard,
    boardId: p.role === 'teacher' ? 'teacher' : `student:${p.clientId}`,
    lastActiveAt: p.lastActiveAt,
  }));
}

function serializeBoardsMeta(room) {
  const result = {};
  for (const [boardId, board] of room.boards.entries()) {
    result[boardId] = {
      boardId,
      ownerName: board.ownerName,
      template: board.template,
      strokes: board.strokes,
    };
  }
  return result;
}

function createClassroomServer(options = {}) {
  const port = Number(options.port !== undefined ? options.port : process.env.PORT || 3000);
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '16mb' }));

  const publicDir = path.join(__dirname, 'public');
  app.use(express.static(publicDir));

  const rooms = new Map();

  app.get('/api/info', (req, res) => {
    res.json({
      status: 'ok',
      port,
      addresses: getLanAddresses(),
      activeRooms: rooms.size,
      timestamp: Date.now(),
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = sanitizeCode(req.params.code);
    const room = rooms.get(code);
    if (!room) {
      return res.status(404).json({ exists: false });
    }
    return res.json({
      exists: true,
      code: room.code,
      title: room.title,
      participantCount: room.participants.size,
    });
  });

  app.post('/api/translate', async (req, res) => {
    try {
      const { text, apiKey } = req.body || {};
      const translated = await translateCaption(text, { apiKey });
      res.json({ ok: true, ...translated });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/ocr-handwriting', async (req, res) => {
    try {
      const { strokes, imageDataUrl, lang, aspect, apiKey } = req.body || {};
      let text = '';
      const key = apiKey || process.env.GEMINI_API_KEY || '';
      if (key && imageDataUrl) {
        text = (await recognizeHandwritingWithGemini(imageDataUrl, key)) || '';
      }
      if (!text && Array.isArray(strokes) && strokes.length > 0) {
        text = await recognizeStrokesWindows(strokes, lang || 'en-US', Number(aspect) || 1.6);
      }
      return res.json({ ok: Boolean(text), text: text || '' });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/rooms/:code/files', (req, res) => {
    const code = sanitizeCode(req.params.code);
    const room = rooms.get(code);
    if (!room) return res.status(404).json({ ok: false, error: 'Room not found' });
    const { name, mime, dataBase64, senderName, senderRole } = req.body || {};
    if (!name || !dataBase64 || typeof dataBase64 !== 'string') {
      return res.status(400).json({ ok: false, error: 'Missing file payload' });
    }
    try {
      const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',').pop() : dataBase64;
      const buf = Buffer.from(cleanB64, 'base64');
      if (buf.length > 12 * 1024 * 1024) {
        return res.status(413).json({ ok: false, error: 'File exceeds 12 MB limit' });
      }
      if (!room.sharedFiles) room.sharedFiles = new Map();
      if (room.sharedFiles.size >= 25) {
        const firstKey = room.sharedFiles.keys().next().value;
        room.sharedFiles.delete(firstKey);
      }
      const id = `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const entry = {
        id,
        name: String(name).slice(0, 140),
        mime: String(mime || 'application/octet-stream').slice(0, 120),
        size: buf.length,
        senderName: String(senderName || 'Class').slice(0, 40),
        senderRole: senderRole || 'student',
        uploadedAt: Date.now(),
        buffer: buf,
      };
      room.sharedFiles.set(id, entry);
      const meta = {
        id: entry.id,
        name: entry.name,
        mime: entry.mime,
        size: entry.size,
        senderName: entry.senderName,
        senderRole: entry.senderRole,
        uploadedAt: entry.uploadedAt,
        url: `/api/files/${code}/${id}`,
      };
      io.to(code).emit('room:file-shared', meta);
      return res.json({ ok: true, file: meta });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.get('/api/files/:code/:fileId', (req, res) => {
    const code = sanitizeCode(req.params.code);
    const room = rooms.get(code);
    const entry = room?.sharedFiles?.get(req.params.fileId);
    if (!entry) return res.status(404).send('File not found');
    res.setHeader('Content-Type', entry.mime || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(entry.name)}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.send(entry.buffer);
  });

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    maxHttpBufferSize: 16e6,
  });

  function canDrawOnBoard(participant, boardId) {
    if (!participant || !boardId) return false;
    if (participant.role === 'teacher') {
      return true; // Teacher can draw on teacher board AND annotate any student's board
    }
    if (boardId === `student:${participant.clientId}`) {
      return true;
    }
    if (boardId === 'teacher' && participant.canDrawOnTeacherBoard) {
      return true;
    }
    return false;
  }

  function cleanupRoomIfEmpty(roomCode) {
    const room = rooms.get(roomCode);
    if (!room) return;
    if (room.participants.size === 0) {
      // Keep room alive for 15 minutes in case teacher reconnects briefly
      room.cleanupTimer = setTimeout(() => {
        const latest = rooms.get(roomCode);
        if (latest && latest.participants.size === 0) {
          rooms.delete(roomCode);
        }
      }, 15 * 60 * 1000);
      if (room.cleanupTimer.unref) room.cleanupTimer.unref();
    }
  }

  io.on('connection', (socket) => {
    let currentRoomCode = null;

    function getContext() {
      if (!currentRoomCode) return {};
      const room = rooms.get(currentRoomCode);
      if (!room) return {};
      const participant = room.participants.get(socket.id);
      return { room, participant };
    }

    function leaveCurrentRoom() {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (room) {
        const participant = room.participants.get(socket.id);
        room.participants.delete(socket.id);
        socket.leave(currentRoomCode);
        if (participant) {
          io.to(currentRoomCode).emit('room:participant-left', {
            socketId: socket.id,
            clientId: participant.clientId,
            name: participant.name,
            participants: serializeParticipants(room),
          });
        }
        cleanupRoomIfEmpty(currentRoomCode);
      }
      currentRoomCode = null;
    }

    socket.on('room:create', (payload = {}, ack) => {
      try {
        leaveCurrentRoom();

        const name = String(payload.name || 'Teacher').trim().slice(0, 40) || 'Teacher';
        const title = String(payload.className || 'Live Tuition Class').trim().slice(0, 60) || 'Live Tuition Class';
        const clientId = String(payload.clientId || socket.id).slice(0, 64);

        let roomCode = sanitizeCode(payload.customCode);
        if (roomCode && rooms.has(roomCode)) {
          const existing = rooms.get(roomCode);
          if (existing.teacherClientId === clientId) {
            if (existing.cleanupTimer) {
              clearTimeout(existing.cleanupTimer);
              existing.cleanupTimer = null;
            }
            const teacher = {
              socketId: socket.id,
              clientId,
              name,
              role: 'teacher',
              handRaised: false,
              micMuted: Boolean(payload.micMuted),
              camOff: payload.camOff !== undefined ? Boolean(payload.camOff) : false,
              canDrawOnTeacherBoard: true,
              lastActiveAt: Date.now(),
            };
            existing.participants.set(socket.id, teacher);
            currentRoomCode = roomCode;
            socket.join(roomCode);
            if (typeof ack === 'function') {
              ack({
                ok: true,
                roomCode,
                title: existing.title,
                self: { ...teacher, boardId: 'teacher' },
                participants: serializeParticipants(existing),
                boards: serializeBoardsMeta(existing),
                spotlightBoardId: existing.spotlightBoardId,
                messages: existing.messages,
              });
            }
            return;
          }
          if (typeof ack === 'function') {
            ack({ ok: false, error: `Class code "${roomCode}" is already active. Please choose another code or join it.` });
          }
          return;
        }
        if (!roomCode) {
          do {
            roomCode = generateRoomCode();
          } while (rooms.has(roomCode));
        }

        const room = {
          code: roomCode,
          title,
          createdAt: Date.now(),
          teacherClientId: clientId,
          spotlightBoardId: null,
          participants: new Map(),
          boards: new Map([
            [
              'teacher',
              {
                boardId: 'teacher',
                ownerName: name,
                template: 'dots',
                strokes: [],
                redoStack: [],
              },
            ],
          ]),
          messages: [],
          sharedFiles: new Map(),
          activePdf: null,
          cleanupTimer: null,
        };

        const teacher = {
          socketId: socket.id,
          clientId,
          name,
          role: 'teacher',
          handRaised: false,
          micMuted: Boolean(payload.micMuted),
          camOff: payload.camOff !== undefined ? Boolean(payload.camOff) : false,
          canDrawOnTeacherBoard: true,
          lastActiveAt: Date.now(),
        };

        room.participants.set(socket.id, teacher);
        rooms.set(roomCode, room);
        currentRoomCode = roomCode;
        socket.join(roomCode);

        if (typeof ack === 'function') {
          ack({
            ok: true,
            roomCode,
            title: room.title,
            self: { ...teacher, boardId: 'teacher' },
            participants: serializeParticipants(room),
            boards: serializeBoardsMeta(room),
            spotlightBoardId: room.spotlightBoardId,
            messages: room.messages,
            files: Array.from(room.sharedFiles?.values() || []).map(({ buffer, ...m }) => ({ ...m, url: `/api/files/${room.code}/${m.id}` })),
            activePdf: room.activePdf || null,
          });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message || 'Failed to create room' });
        }
      }
    });

    socket.on('room:join', (payload = {}, ack) => {
      try {
        leaveCurrentRoom();

        const roomCode = sanitizeCode(payload.roomCode);
        const room = rooms.get(roomCode);
        if (!room) {
          if (typeof ack === 'function') {
            ack({ ok: false, error: `Class code "${roomCode || '?'}" was not found. Please ask your teacher for the active code.` });
          }
          return;
        }

        if (room.cleanupTimer) {
          clearTimeout(room.cleanupTimer);
          room.cleanupTimer = null;
        }

        const name = String(payload.name || 'Student').trim().slice(0, 40) || 'Student';
        const clientId = String(payload.clientId || socket.id).slice(0, 64);

        // Allow teacher reconnect with matching clientId, or if no teacher is currently connected and role requested is teacher
        const activeTeacher = Array.from(room.participants.values()).find((p) => p.role === 'teacher');
        let role = 'student';
        if (payload.role === 'teacher' && (!activeTeacher || room.teacherClientId === clientId)) {
          role = 'teacher';
          room.teacherClientId = clientId;
        }

        const boardId = role === 'teacher' ? 'teacher' : `student:${clientId}`;
        if (!room.boards.has(boardId)) {
          room.boards.set(boardId, {
            boardId,
            ownerName: name,
            template: 'dots',
            strokes: [],
            redoStack: [],
          });
        } else {
          room.boards.get(boardId).ownerName = name;
        }

        const participant = {
          socketId: socket.id,
          clientId,
          name,
          role,
          handRaised: false,
          micMuted: payload.micMuted !== undefined ? Boolean(payload.micMuted) : false,
          camOff: payload.camOff !== undefined ? Boolean(payload.camOff) : true,
          canDrawOnTeacherBoard: role === 'teacher',
          lastActiveAt: Date.now(),
        };

        room.participants.set(socket.id, participant);
        currentRoomCode = roomCode;
        socket.join(roomCode);

        const participantsList = serializeParticipants(room);

        socket.to(roomCode).emit('room:participant-joined', {
          participant: { ...participant, boardId },
          board: room.boards.get(boardId),
          participants: participantsList,
        });

        if (typeof ack === 'function') {
          ack({
            ok: true,
            roomCode,
            title: room.title,
            self: { ...participant, boardId },
            participants: participantsList,
            boards: serializeBoardsMeta(room),
            spotlightBoardId: room.spotlightBoardId,
            messages: room.messages,
            files: Array.from(room.sharedFiles?.values() || []).map(({ buffer, ...m }) => ({ ...m, url: `/api/files/${room.code}/${m.id}` })),
            activePdf: room.activePdf || null,
          });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message || 'Failed to join room' });
        }
      }
    });

    // Live incremental drawing stream (broadcast immediately to peers)
    socket.on('board:stroke-live', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      const { boardId } = payload;
      if (!canDrawOnBoard(participant, boardId)) return;

      participant.lastActiveAt = Date.now();
      socket.to(room.code).emit('board:stroke-live', {
        ...payload,
        authorSocketId: socket.id,
        authorClientId: participant.clientId,
        authorName: participant.name,
        authorRole: participant.role,
      });
    });

    // Completed stroke persisted to room board history
    socket.on('board:stroke-commit', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      const { boardId, stroke } = payload;
      if (!canDrawOnBoard(participant, boardId) || !stroke || !Array.isArray(stroke.points)) return;

      if (!room.boards.has(boardId)) {
        room.boards.set(boardId, {
          boardId,
          ownerName: participant.name,
          template: 'dots',
          strokes: [],
          redoStack: [],
        });
      }

      const board = room.boards.get(boardId);
      const savedStroke = {
        id: stroke.id || `${socket.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: stroke.kind || 'stroke',
        tool: stroke.tool || 'pen',
        brushType: stroke.brushType || 'brush',
        opacity: stroke.opacity !== undefined ? Number(stroke.opacity) : 1,
        seed: stroke.seed ? Number(stroke.seed) : 1,
        color: stroke.color || '#1e293b',
        width: Number(stroke.width || 3),
        points: stroke.points.slice(0, 4000),
        imageDataUrl: typeof stroke.imageDataUrl === 'string' && stroke.imageDataUrl.length < 3000000 ? stroke.imageDataUrl : undefined,
        text: stroke.text ? String(stroke.text).slice(0, 500) : undefined,
        fontSize: stroke.fontSize ? Number(stroke.fontSize) : undefined,
        fontFamily: stroke.fontFamily ? String(stroke.fontFamily) : undefined,
        fill: stroke.fill ? String(stroke.fill) : undefined,
        authorClientId: participant.clientId,
        authorName: participant.name,
        createdAt: Date.now(),
      };

      board.redoStack = [];
      board.lastClearedStrokes = null;
      board.strokes.push(savedStroke);
      if (board.strokes.length > MAX_STROKES_PER_BOARD) {
        board.strokes.splice(0, board.strokes.length - MAX_STROKES_PER_BOARD);
      }

      participant.lastActiveAt = Date.now();
      socket.to(room.code).emit('board:stroke-commit', {
        boardId,
        stroke: savedStroke,
      });
    });

    socket.on('board:undo', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      const { boardId } = payload;
      if (!canDrawOnBoard(participant, boardId)) return;

      const board = room.boards.get(boardId);
      if (!board) return;
      if (!Array.isArray(board.redoStack)) board.redoStack = [];

      if (board.strokes.length === 0 && Array.isArray(board.lastClearedStrokes) && board.lastClearedStrokes.length > 0) {
        board.strokes = board.lastClearedStrokes;
        board.lastClearedStrokes = null;
      } else if (board.strokes.length > 0) {
        if (participant.role === 'teacher') {
          const popped = board.strokes.pop();
          if (popped) board.redoStack.push(popped);
        } else {
          for (let i = board.strokes.length - 1; i >= 0; i -= 1) {
            if (board.strokes[i].authorClientId === participant.clientId) {
              const [popped] = board.strokes.splice(i, 1);
              if (popped) board.redoStack.push(popped);
              break;
            }
          }
        }
      }

      io.to(room.code).emit('board:sync', {
        boardId,
        template: board.template,
        strokes: board.strokes,
      });
    });

    socket.on('board:redo', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      const { boardId } = payload;
      if (!canDrawOnBoard(participant, boardId)) return;

      const board = room.boards.get(boardId);
      if (!board || !Array.isArray(board.redoStack) || board.redoStack.length === 0) return;

      const restored = board.redoStack.pop();
      if (restored) {
        board.strokes.push(restored);
      }

      io.to(room.code).emit('board:sync', {
        boardId,
        template: board.template,
        strokes: board.strokes,
      });
    });

    socket.on('board:clear', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      const { boardId } = payload;
      if (!canDrawOnBoard(participant, boardId)) return;

      const board = room.boards.get(boardId);
      if (!board) return;
      if (board.strokes.length > 0) {
        board.lastClearedStrokes = board.strokes.slice();
      }
      board.strokes = [];
      board.redoStack = [];

      io.to(room.code).emit('board:sync', {
        boardId,
        template: board.template,
        strokes: [],
      });
    });

    socket.on('board:reaction', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      io.to(room.code).emit('board:reaction', {
        senderName: participant.name,
        kind: payload.kind || 'heart',
        emoji: payload.emoji || '❤️',
      });
    });

    socket.on('pdf:sync', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      room.activePdf = payload.open === false
        ? null
        : {
            fileId: payload.fileId || null,
            fileName: payload.fileName || 'Document.pdf',
            fileUrl: payload.fileUrl || null,
            page: Math.max(1, Number(payload.page || 1)),
            open: true,
            sharedBy: payload.sharedBy || participant.name,
          };
      io.to(room.code).emit('pdf:sync', room.activePdf);
    });

    socket.on('board:replace-strokes', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      const { boardId, removeIds, replacement, replacements } = payload;
      if (!canDrawOnBoard(participant, boardId)) return;
      const board = room.boards.get(boardId);
      if (!board) return;

      const normalizeReplacement = (item) => ({
        id: item.id || `${socket.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: item.kind || 'stroke',
        tool: item.tool || 'pen',
        brushType: item.brushType || 'brush',
        opacity: item.opacity !== undefined ? Number(item.opacity) : 1,
        seed: item.seed ? Number(item.seed) : 1,
        color: item.color || '#1e293b',
        width: Number(item.width || 3),
        points: Array.isArray(item.points) ? item.points : [[0.1, 0.1]],
        text: item.text ? String(item.text).slice(0, 500) : undefined,
        fontSize: item.fontSize ? Number(item.fontSize) : undefined,
        fontFamily: item.fontFamily || undefined,
        maxWidth: item.maxWidth ? Number(item.maxWidth) : undefined,
        fill: item.fill || undefined,
        authorClientId: item.authorClientId || participant.clientId,
        authorName: item.authorName || participant.name,
        createdAt: item.createdAt || Date.now(),
      });

      const removeSet = new Set(Array.isArray(removeIds) ? removeIds : []);
      board.strokes = board.strokes.filter((s) => !removeSet.has(s.id));

      if (Array.isArray(replacements)) {
        for (const rep of replacements) {
          if (rep) board.strokes.push(normalizeReplacement(rep));
        }
      } else if (replacement) {
        board.strokes.push(normalizeReplacement(replacement));
      }

      io.to(room.code).emit('board:sync', {
        boardId,
        template: board.template,
        strokes: board.strokes,
      });
    });

    socket.on('board:template', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      const { boardId, template } = payload;
      if (!canDrawOnBoard(participant, boardId)) return;
      const allowed = ['blank', 'ruled', 'grid', 'blackboard', 'dots', 'dark'];
      if (!allowed.includes(template)) return;

      const board = room.boards.get(boardId);
      if (!board) return;
      board.template = template;

      io.to(room.code).emit('board:template', { boardId, template });
    });

    socket.on('board:request', (payload = {}, ack) => {
      const { room } = getContext();
      if (!room) return;
      const board = room.boards.get(payload.boardId);
      if (typeof ack === 'function') {
        ack(board || null);
      }
    });

    // Teacher permissions & classroom actions
    socket.on('teacher:toggle-student-draw', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant || participant.role !== 'teacher') return;
      const target = room.participants.get(payload.targetSocketId);
      if (!target || target.role === 'teacher') return;

      target.canDrawOnTeacherBoard = Boolean(payload.allow);
      io.to(room.code).emit('room:participants-updated', {
        participants: serializeParticipants(room),
      });
    });

    socket.on('teacher:mute-student', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant || participant.role !== 'teacher') return;
      const target = room.participants.get(payload.targetSocketId);
      if (!target || target.role === 'teacher') return;

      target.micMuted = true;
      io.to(target.socketId).emit('media:force-mute');
      io.to(room.code).emit('room:participants-updated', {
        participants: serializeParticipants(room),
      });
    });

    socket.on('teacher:spotlight-board', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant || participant.role !== 'teacher') return;
      room.spotlightBoardId = payload.boardId || null;
      io.to(room.code).emit('room:spotlight', {
        spotlightBoardId: room.spotlightBoardId,
      });
    });

    socket.on('media:state', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      if (typeof payload.micMuted === 'boolean') participant.micMuted = payload.micMuted;
      if (typeof payload.camOff === 'boolean') participant.camOff = payload.camOff;
      if (typeof payload.handRaised === 'boolean') participant.handRaised = payload.handRaised;
      if (typeof payload.screenSharing === 'boolean') participant.screenSharing = payload.screenSharing;

      io.to(room.code).emit('room:participants-updated', {
        participants: serializeParticipants(room),
      });
    });

    socket.on('caption:send', async (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      const text = String(payload.text || '').trim().slice(0, 600);
      if (!text) return;
      const isFinal = Boolean(payload.isFinal);
      const sourceLang = payload.sourceLang || 'auto';
      const apiKey = payload.apiKey || '';

      let translations = {
        original: text,
        en: text,
        hi: text,
        hinglish: text,
      };
      if (isFinal) {
        translations = await translateCaption(text, { apiKey });
      } else {
        const { devanagariToHinglish } = require('./translator');
        translations.hinglish = devanagariToHinglish(text);
      }

      io.to(room.code).emit('caption:broadcast', {
        id: payload.id || `${socket.id}-${Date.now()}`,
        speakerSocketId: socket.id,
        speakerName: participant.name,
        speakerRole: participant.role,
        sourceLang,
        isFinal,
        ...translations,
        timestamp: Date.now(),
      });
    });

    socket.on('media:screen-frame', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant || !payload.frame) return;
      if (typeof payload.frame !== 'string' || payload.frame.length > 1600000) return;
      socket.to(room.code).emit('media:screen-frame', {
        fromSocketId: socket.id,
        fromName: participant.name,
        frame: payload.frame,
      });
    });

    socket.on('chat:send', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant) return;
      const text = String(payload.text || '').trim().slice(0, 1000);
      if (!text) return;

      const msg = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: socket.id,
        senderName: participant.name,
        senderRole: participant.role,
        text,
        timestamp: Date.now(),
      };
      room.messages.push(msg);
      if (room.messages.length > MAX_CHAT_MESSAGES) {
        room.messages.shift();
      }
      io.to(room.code).emit('chat:message', msg);
    });

    // WebRTC signaling (mesh audio/video) + Socket.IO video relay fallback
    socket.on('webrtc:offer', (payload = {}) => {
      if (!payload.targetSocketId || !payload.sdp) return;
      io.to(payload.targetSocketId).emit('webrtc:offer', {
        fromSocketId: socket.id,
        sdp: payload.sdp,
      });
    });

    socket.on('webrtc:answer', (payload = {}) => {
      if (!payload.targetSocketId || !payload.sdp) return;
      io.to(payload.targetSocketId).emit('webrtc:answer', {
        fromSocketId: socket.id,
        sdp: payload.sdp,
      });
    });

    socket.on('webrtc:ice', (payload = {}) => {
      if (!payload.targetSocketId || !payload.candidate) return;
      io.to(payload.targetSocketId).emit('webrtc:ice', {
        fromSocketId: socket.id,
        candidate: payload.candidate,
      });
    });

    socket.on('media:request-relay', () => {
      const { room } = getContext();
      if (!room) return;
      socket.to(room.code).emit('media:request-relay', { fromSocketId: socket.id });
    });

    socket.on('media:video-frame', (payload = {}) => {
      const { room, participant } = getContext();
      if (!room || !participant || !payload.frame) return;
      if (typeof payload.frame !== 'string' || payload.frame.length > 150000) return;
      socket.to(room.code).emit('media:video-frame', {
        fromSocketId: socket.id,
        frame: payload.frame,
      });
    });

    socket.on('room:leave', () => {
      leaveCurrentRoom();
    });

    socket.on('disconnect', () => {
      leaveCurrentRoom();
    });
  });

  return {
    app,
    server,
    io,
    port,
    getLanAddresses,
    start: () =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '0.0.0.0', () => {
          resolve({
            port,
            addresses: getLanAddresses(),
          });
        });
      }),
    stop: () =>
      new Promise((resolve) => {
        for (const room of rooms.values()) {
          if (room.cleanupTimer) {
            clearTimeout(room.cleanupTimer);
            room.cleanupTimer = null;
          }
        }
        shutdownInkWorker();
        io.close();
        server.close(() => resolve());
      }),
  };
}

if (require.main === module) {
  const instance = createClassroomServer();
  instance
    .start()
    .then(({ port, addresses }) => {
      console.log(`Tution Classroom Server running on http://localhost:${port}`);
      for (const addr of addresses) {
        console.log(`  LAN (${addr.name}): http://${addr.address}:${port}`);
      }
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}

module.exports = {
  createClassroomServer,
  getLanAddresses,
};

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const rooms = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join-room', (roomId) => {
        socket.join(roomId);
        console.log(`User ${socket.id} joined room ${roomId}`);
        
        // If room doesn't exist, initialize it
        if (!rooms.has(roomId)) {
            rooms.set(roomId, { fen: 'start', arrows: [], squares: {} });
        }
        
        // Send current state
        socket.emit('room-state', rooms.get(roomId));
    });

    socket.on('move', ({ roomId, move }) => {
        console.log(`Move in ${roomId}:`, move);
        const room = rooms.get(roomId);
        if (room) {
            room.fen = move.after; // Update FEN
            // Clear drawings on move for a cleaner experience
            room.arrows = [];
            room.squares = {};
            socket.to(roomId).emit('move', move);
            // Also notify room to clear drawings
            io.to(roomId).emit('update-drawings', { arrows: [], squares: {} });
        }
    });

    socket.on('update-drawings', ({ roomId, arrows, squares }) => {
        const room = rooms.get(roomId);
        if (room) {
            room.arrows = arrows || [];
            room.squares = squares || {};
            socket.to(roomId).emit('update-drawings', { arrows: room.arrows, squares: room.squares });
        }
    });

    socket.on('reset-board', (roomId) => {
        const room = rooms.get(roomId);
        if (room) {
            room.fen = 'start';
            room.arrows = [];
            room.squares = {};
            io.to(roomId).emit('room-state', room);
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

const PORT = 3001;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

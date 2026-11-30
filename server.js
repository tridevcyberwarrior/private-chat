const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const mongoose = require('mongoose');
const multer = require('multer');
const Message = require('./models/Message');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

// MongoDB connect (Render pe environment variable se URL aayega)
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/privatechat');

// File upload setup
const storage = multer.diskStorage({
  destination: './uploads/',
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } }); // 50MB max

app.use('/uploads', express.static('uploads'));

// File upload route
app.post('/upload', upload.single('file'), (req, res) => {
  const type = req.file.mimetype.startsWith('image') ? 'image' : 'video';
  res.json({ url: `/uploads/${req.file.filename}`, type });
});

// Chat page
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// Admin page
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'admin.html')));

// Admin ke liye saare messages API
app.get('/api/messages', async (req, res) => {
  const messages = await Message.find().sort({ createdAt: 1 });
  res.json(messages);
});

// Socket.IO login
io.use((socket, next) => {
  const { username } = socket.handshake.auth;
  if (username) { socket.username = username; next(); }
  else next(new Error("Login karo"));
});

io.on('connection', (socket) => {
  socket.join(socket.username);

  socket.on('private message', async ({ to, text, fileUrl, fileType }) => {
    // Database mein save karo
    const msg = await Message.create({
      from: socket.username, to, text, fileUrl, fileType
    });

    // Dono ko bhejo (sender + receiver)
    io.to(to).to(socket.username).emit('private message', {
      from: socket.username, to,
      text: msg.text, fileUrl: msg.fileUrl, fileType: msg.fileType,
      createdAt: msg.createdAt
    });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Chal raha hai port ${PORT}`));

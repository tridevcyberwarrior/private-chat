const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const mongoose = require('mongoose');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const Message = require('./models/Message');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static('uploads'));

// MongoDB Connect
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/privatechat');

// --- User Model ---
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true }
});
const User = mongoose.model('User', userSchema);

// --- File Upload Setup ---
const storage = multer.diskStorage({
  destination: './uploads/',
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

app.post('/upload', upload.single('file'), (req, res) => {
  const type = req.file.mimetype.startsWith('image') ? 'image' : 'video';
  res.json({ url: `/uploads/${req.file.filename}`, type });
});

// --- ROUTES ---
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'login.html')));
app.get('/chat', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'admin.html')));

// Register
app.post('/api/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    const existing = await User.findOne({ username });
    if (existing) return res.status(400).json({ error: "Username already taken" });
    
    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({ username, password: hashedPassword });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

// Login
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username });
    if (!user) return res.status(400).json({ error: "User not found" });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(400).json({ error: "Incorrect password" });

    res.json({ success: true, username: user.username });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

// Get All Messages (Admin)
app.get('/api/messages', async (req, res) => {
  const messages = await Message.find().sort({ createdAt: 1 });
  res.json(messages);
});

// Get Chat History between two users
app.get('/api/chat/:user1/:user2', async (req, res) => {
  try {
    const { user1, user2 } = req.params;
    const messages = await Message.find({
      $or: [
        { from: user1, to: user2 },
        { from: user2, to: user1 }
      ]
    }).sort({ createdAt: 1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: "Error loading messages" });
  }
});

// Get Recent Chats List
app.get('/api/recent-chats/:username', async (req, res) => {
  try {
    const username = req.params.username;
    const messages = await Message.find({
      $or: [{ from: username }, { to: username }]
    }).sort({ createdAt: -1 });

    const chatPartners = new Set();
    messages.forEach(msg => {
      if (msg.from !== username) chatPartners.add(msg.from);
      if (msg.to !== username) chatPartners.add(msg.to);
    });

    const recentChats = Array.from(chatPartners).map(partner => {
      const lastMsg = messages.find(m => 
        (m.from === username && m.to === partner) || 
        (m.from === partner && m.to === username)
      );
      return {
        username: partner,
        lastMessage: lastMsg.text || (lastMsg.fileType ? '📷 Media' : ''),
        time: lastMsg.createdAt
      };
    });

    res.json(recentChats);
  } catch (err) {
    res.status(500).json({ error: "Error loading recent chats" });
  }
});

// Search users by username
app.get('/api/search-users/:query', async (req, res) => {
  try {
    const searchQuery = req.params.query.trim();
    if (!searchQuery) return res.json([]);

    const users = await User.find({ 
      username: { $regex: searchQuery, $options: 'i' } 
    }).limit(10);

    res.json(users.map(u => ({ username: u.username })));
  } catch (err) {
    console.error("Search error:", err);
    res.status(500).json({ error: "Search failed" });
  }
});

// --- SOCKET.IO ---
io.use((socket, next) => {
  const { username } = socket.handshake.auth;
  if (username) { socket.username = username; next(); }
  else next(new Error("Login required"));
});

io.on('connection', (socket) => {
  socket.join(socket.username);

  socket.on('private message', async ({ to, text, fileUrl, fileType }) => {
    const targetUser = to.trim(); 
    
    const msg = await Message.create({
      from: socket.username, to: targetUser, text, fileUrl, fileType
    });

    io.to(targetUser).to(socket.username).emit('private message', {
      from: socket.username, to: targetUser,
      text: msg.text, fileUrl: msg.fileUrl, fileType: msg.fileType,
      createdAt: msg.createdAt
    });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));

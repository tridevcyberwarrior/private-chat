const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const mongoose = require('mongoose');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');

const Message = require('./models/Message');
const User = require('./models/User');
const Status = require('./models/Status');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- DATABASE CONNECTION ---
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/privatechat';
mongoose.connect(MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => console.error("❌ MongoDB Connection Error:", err));

mongoose.connection.on('disconnected', () => {
  console.log('⚠️ MongoDB Disconnected. Reconnecting...');
  setTimeout(() => mongoose.connect(MONGO_URI), 5000);
});

// --- GLOBAL ONLINE USERS MAP (admin routes ke liye bhi accessible) ---
const onlineUsers = new Map();

// --- CLOUDINARY SETUP ---
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'private_chat_uploads',
    resource_type: 'auto',
    allowed_formats: ['jpg', 'png', 'jpeg', 'mp4', 'webm']
  }
});
const upload = multer({ storage: storage });

// --- UPLOAD ROUTE ---
app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  const fileUrl = req.file.path;
  const type = req.file.mimetype.startsWith('image') ? 'image' : 'video';
  res.json({ url: fileUrl, type });
});

// --- ROUTES ---
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'login.html')));
app.get('/chat', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// Register & Login
app.post('/api/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    const existing = await User.findOne({ username });
    if (existing) return res.status(400).json({ error: "Username already taken" });
    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({ username, password: hashedPassword });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: "Server error" }); }
});

app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username });
    if (!user) return res.status(400).json({ error: "User not found" });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(400).json({ error: "Incorrect password" });
    res.json({ success: true, username: user.username, profilePic: user.profilePic });
  } catch (err) { res.status(500).json({ error: "Server error" }); }
});

// Profile Pic Update
app.post('/api/update-profile', upload.single('profilePic'), async (req, res) => {
  try {
    const { username } = req.body;
    if (!req.file) return res.status(400).json({ error: "No image provided" });
    const picUrl = req.file.path;
    await User.updateOne({ username }, { profilePic: picUrl });
    io.emit('profile updated', { username, profilePic: picUrl });
    res.json({ success: true, profilePic: picUrl });
  } catch (err) { res.status(500).json({ error: "Error updating profile" }); }
});

// --- STATUS APIs ---
app.post('/api/status', upload.single('statusFile'), async (req, res) => {
  try {
    const { username } = req.body;
    if (!req.file) return res.status(400).json({ error: "No file uploaded or Cloudinary error" });

    const type = req.file.mimetype.startsWith('image') ? 'image' : 'video';

    if (type === 'video') {
      let duration = req.file.duration;
      if (duration === undefined || duration === null) {
        try {
          const info = await cloudinary.api.resource(req.file.filename, { resource_type: 'video' });
          duration = info.duration;
        } catch (e) {
          console.error("Duration fetch failed:", e);
        }
      }
      if (duration && duration > 60) {
        try {
          await cloudinary.uploader.destroy(req.file.filename, { resource_type: 'video' });
        } catch (delErr) {
          console.error("Cloudinary cleanup failed:", delErr);
        }
        return res.status(400).json({ error: "Video status must be 60 seconds or less" });
      }
    }

    const newStatus = await Status.create({ username, contentUrl: req.file.path, type });
    res.json({ success: true, status: newStatus });
  } catch (err) {
    console.error("STATUS UPLOAD ERROR:", err);
    res.status(500).json({ error: "Error posting status", details: err.message });
  }
});

app.get('/api/status', async (req, res) => {
  try {
    const statuses = await Status.find().sort({ createdAt: 1 });
    const users = await User.find({}, 'username profilePic');
    const userMap = {};
    users.forEach(u => userMap[u.username] = u.profilePic);

    const groupedStatuses = {};
    statuses.forEach(s => {
      if (!groupedStatuses[s.username]) {
        groupedStatuses[s.username] = {
          username: s.username,
          profilePic: userMap[s.username] || '',
          items: []
        };
      }
      groupedStatuses[s.username].items.push(s);
    });

    res.json(Object.values(groupedStatuses));
  } catch (err) { res.status(500).json({ error: "Error fetching status" }); }
});

// --- DELETE STATUS ---
app.delete('/api/status/:id', async (req, res) => {
  try {
    const status = await Status.findById(req.params.id);
    if (!status) return res.status(404).json({ error: "Status not found" });

    try {
      const urlParts = status.contentUrl.split('/');
      const filenameWithExt = urlParts[urlParts.length - 1];
      const folder = urlParts[urlParts.length - 2];
      const publicId = `${folder}/${filenameWithExt.split('.')[0]}`;
      await cloudinary.uploader.destroy(publicId, {
        resource_type: status.type === 'video' ? 'video' : 'image'
      });
    } catch (delErr) {
      console.error("Cloudinary delete failed:", delErr);
    }

    await Status.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error("STATUS DELETE ERROR:", err);
    res.status(500).json({ error: "Error deleting status" });
  }
});

// --- MESSAGES & CHATS ---
app.get('/api/chat/:user1/:user2', async (req, res) => {
  try {
    const { user1, user2 } = req.params;
    const messages = await Message.find({
      $or: [{ from: user1, to: user2 }, { from: user2, to: user1 }]
    }).sort({ createdAt: 1 });
    await Message.updateMany({ from: user2, to: user1, status: { $ne: 'seen' } }, { $set: { status: 'seen' } });
    const updated = await Message.find({ $or: [{ from: user1, to: user2 }, { from: user2, to: user1 }] }).sort({ createdAt: 1 });
    res.json(updated);
  } catch (err) { res.status(500).json({ error: "Error" }); }
});

app.get('/api/recent-chats/:username', async (req, res) => {
  try {
    const username = req.params.username;
    const messages = await Message.find({ $or: [{ from: username }, { to: username }] }).sort({ createdAt: -1 });
    const chatPartners = new Set();
    messages.forEach(msg => {
      if (msg.from !== username) chatPartners.add(msg.from);
      if (msg.to !== username) chatPartners.add(msg.to);
    });

    const users = await User.find({ username: { $in: Array.from(chatPartners) } }, 'username profilePic');
    const userMap = {};
    users.forEach(u => userMap[u.username] = u.profilePic);

    const recentChats = Array.from(chatPartners).map(partner => {
      const lastMsg = messages.find(m => (m.from === username && m.to === partner) || (m.from === partner && m.to === username));
      const unreadCount = messages.filter(m => m.from === partner && m.to === username && m.status !== 'seen').length;

      let preview = lastMsg.text;
      if (!preview && lastMsg.fileType === 'image') preview = '📷 Photo';
      if (!preview && lastMsg.fileType === 'video') preview = '🎥 Video';

      return {
        username: partner, lastMessage: preview || '', time: lastMsg.createdAt, unreadCount, profilePic: userMap[partner] || ''
      };
    });
    res.json(recentChats);
  } catch (err) { res.status(500).json({ error: "Error" }); }
});

app.get('/api/search-users/:query', async (req, res) => {
  try {
    const searchQuery = req.params.query.trim();
    if (!searchQuery) return res.json([]);
    const users = await User.find({ username: { $regex: searchQuery, $options: 'i' } }).limit(10);
    res.json(users.map(u => ({ username: u.username, profilePic: u.profilePic })));
  } catch (err) { res.status(500).json({ error: "Error" }); }
});

// --- ADMIN ROUTES ---
const ADMIN_KEY = process.env.ADMIN_KEY || 'tridev-admin-2024';

function adminAuth(req, res, next) {
  const key = req.headers['x-admin-key'] || req.query.key;
  if (key !== ADMIN_KEY) return res.status(401).json({ error: "Unauthorized" });
  next();
}

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'admin.html')));

app.get('/api/admin/users', adminAuth, async (req, res) => {
  try {
    const users = await User.find({}, 'username profilePic').sort({ username: 1 });
    res.json(users);
  } catch (err) { res.status(500).json({ error: "Error" }); }
});

app.get('/api/admin/conversations', adminAuth, async (req, res) => {
  try {
    const messages = await Message.find().sort({ createdAt: -1 }).limit(2000);
    const convMap = {};

    messages.forEach(m => {
      const pair = [m.from, m.to].sort().join('::');
      if (!convMap[pair]) {
        convMap[pair] = {
          participants: [m.from, m.to],
          lastMessage: m.text || (m.fileType === 'image' ? '📷 Photo' : m.fileType === 'video' ? '🎥 Video' : ''),
          lastTime: m.createdAt,
          totalMessages: 0,
          messages: []
        };
      }
      convMap[pair].totalMessages++;
      if (convMap[pair].messages.length < 50) {
        convMap[pair].messages.push({
          from: m.from, to: m.to, text: m.text, fileUrl: m.fileUrl,
          fileType: m.fileType, status: m.status, createdAt: m.createdAt
        });
      }
    });

    const conversations = Object.values(convMap).sort((a, b) => new Date(b.lastTime) - new Date(a.lastTime));
    conversations.forEach(c => c.messages.reverse());
    res.json(conversations);
  } catch (err) { res.status(500).json({ error: "Error" }); }
});

app.get('/api/admin/conversation/:user1/:user2', adminAuth, async (req, res) => {
  try {
    const { user1, user2 } = req.params;
    const messages = await Message.find({
      $or: [{ from: user1, to: user2 }, { from: user2, to: user1 }]
    }).sort({ createdAt: 1 });
    res.json(messages);
  } catch (err) { res.status(500).json({ error: "Error" }); }
});

app.get('/api/messages', adminAuth, async (req, res) => {
  try {
    const messages = await Message.find().sort({ createdAt: -1 }).limit(500);
    res.json(messages);
  } catch (err) { res.status(500).json({ error: "Error" }); }
});

app.get('/api/admin/online', adminAuth, (req, res) => {
  res.json(Array.from(onlineUsers.keys()));
});

// --- SOCKET.IO ---
io.use((socket, next) => {
  const { username } = socket.handshake.auth;
  if (username) { socket.username = username; next(); }
  else next(new Error("Login required"));
});

io.on('connection', (socket) => {
  socket.join(socket.username);
  onlineUsers.set(socket.username, socket.id);
  io.emit('user status', { username: socket.username, status: 'online' });

  socket.on('private message', async ({ to, text, fileUrl, fileType }) => {
    const targetUser = to.trim();
    const isOnline = onlineUsers.has(targetUser);
    const status = isOnline ? 'delivered' : 'sent';
    const msg = await Message.create({ from: socket.username, to: targetUser, text, fileUrl, fileType, status });

    io.to(targetUser).to(socket.username).emit('private message', {
      from: socket.username, to: targetUser, text: msg.text, fileUrl: msg.fileUrl, fileType: msg.fileType, createdAt: msg.createdAt, status: msg.status, _id: msg._id
    });

    if (isOnline) io.to(targetUser).emit('chat list update');
    socket.emit('chat list update');
  });

  socket.on('mark seen', async ({ from }) => {
    await Message.updateMany({ from: from, to: socket.username, status: { $ne: 'seen' } }, { $set: { status: 'seen' } });
    io.to(from).emit('messages seen', { by: socket.username });
    socket.emit('chat list update');
  });

  socket.on('status seen', async ({ statusId, owner }) => {
    const status = await Status.findById(statusId);
    if (status && !status.viewers.includes(socket.username)) {
      status.viewers.push(socket.username);
      await status.save();
      if (onlineUsers.has(owner)) {
        io.to(onlineUsers.get(owner)).emit('status viewed', { statusId, viewer: socket.username });
      }
    }
  });

  socket.on('call-user', ({ to, offer, fromName }) => {
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) io.to(targetSocket).emit('incoming-call', { from: socket.username, fromName, offer });
    else socket.emit('call-failed', { message: 'User is offline' });
  });

  socket.on('answer-call', ({ to, answer }) => {
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) io.to(targetSocket).emit('call-answered', { answer });
  });

  socket.on('ice-candidate', ({ to, candidate }) => {
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) io.to(targetSocket).emit('ice-candidate', { candidate });
  });

  socket.on('reject-call', ({ to }) => {
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) io.to(targetSocket).emit('call-rejected');
  });

  socket.on('end-call', ({ to }) => {
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) io.to(targetSocket).emit('call-ended');
  });

  socket.on('disconnect', () => {
    onlineUsers.delete(socket.username);
    io.emit('user status', { username: socket.username, status: 'offline' });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));

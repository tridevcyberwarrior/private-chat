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

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/privatechat';
mongoose.connect(MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => console.error("❌ MongoDB Connection Error:", err));

mongoose.connection.on('disconnected', () => {
  setTimeout(() => mongoose.connect(MONGO_URI), 5000);
});

// Cloudinary Setup
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});
const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: { folder: 'private_chat_uploads', allowed_formats: ['jpg', 'png', 'jpeg', 'mp4', 'webm'] }
});
const upload = multer({ storage: storage });

app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  const fileUrl = req.file.path; 
  const type = req.file.mimetype.startsWith('image') ? 'image' : 'video';
  res.json({ url: fileUrl, type });
});

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'login.html')));
app.get('/chat', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// --- AUTHENTICATION ROUTES ---
app.post('/api/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    const existing = await User.findOne({ username });
    if (existing) return res.status(400).json({ error: "Username already taken" });
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const recoveryPin = Math.floor(1000 + Math.random() * 9000).toString(); 
    
    await User.create({ username, password: hashedPassword, recoveryPin });
    res.json({ success: true, pin: recoveryPin }); 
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

app.post('/api/reset-password', async (req, res) => {
  try {
    const { username, recoveryPin, newPassword } = req.body;
    const user = await User.findOne({ username });
    if (!user) return res.status(400).json({ error: "User not found!" });
    
    if (user.recoveryPin !== recoveryPin) {
      return res.status(400).json({ error: "Invalid Recovery PIN! Access denied." });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await User.updateOne({ username }, { password: hashedPassword });
    
    res.json({ success: true, message: "Password reset successful!" });
  } catch (err) { res.status(500).json({ error: "Server error" }); }
});

// --- CHAT & MEDIA ROUTES ---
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

app.post('/api/status', upload.single('statusFile'), async (req, res) => {
  try {
    const { username } = req.body;
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    const type = req.file.mimetype.startsWith('image') ? 'image' : 'video';
    const newStatus = await Status.create({ username, contentUrl: req.file.path, type });
    res.json({ success: true, status: newStatus });
  } catch (err) { res.status(500).json({ error: "Error posting status" }); }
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
        groupedStatuses[s.username] = { username: s.username, profilePic: userMap[s.username] || '', items: [] };
      }
      groupedStatuses[s.username].items.push(s);
    });
    res.json(Object.values(groupedStatuses));
  } catch (err) { res.status(500).json({ error: "Error fetching status" }); }
});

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
      if (!preview) {
        if (lastMsg.fileType === 'image') preview = '📷 Photo';
        else if (lastMsg.fileType === 'video') preview = '🎥 Video';
        else if (lastMsg.fileType === 'call') {
          preview = lastMsg.callStatus === 'missed' ? '📵 Missed Call' : '📞 Call Log';
        }
      }
      
      return { username: partner, lastMessage: preview || '', time: lastMsg.createdAt, unreadCount, profilePic: userMap[partner] || '' };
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

// --- SOCKET LOGIC ---
const onlineUsers = new Map(); 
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

  // --- WEBRTC & CALL LOGGING ---
  socket.on('call-user', ({ to, offer, fromName }) => {
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) {
      io.to(targetSocket).emit('incoming-call', { from: socket.username, fromName, offer });
    } else {
      socket.emit('call-failed', { message: 'User is offline' });
      Message.create({ from: socket.username, to, text: '', fileType: 'call', callStatus: 'missed', callDuration: 'User offline' });
    }
  });

  socket.on('answer-call', async ({ to, answer }) => {
    // Answered Call Log
    await Message.create({ from: socket.username, to, text: '', fileType: 'call', callStatus: 'answered', callDuration: 'Connected' });
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) {
      io.to(targetSocket).emit('call-answered', { answer });
      io.to(targetSocket).emit('chat list update');
    }
    socket.emit('chat list update');
  });

  socket.on('reject-call', async ({ to }) => {
    // Missed/Rejected Call Log
    await Message.create({ from: socket.username, to, text: '', fileType: 'call', callStatus: 'missed', callDuration: 'No answer' });
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) {
      io.to(targetSocket).emit('call-rejected');
      io.to(targetSocket).emit('chat list update');
    }
    socket.emit('chat list update');
  });

  socket.on('end-call', async ({ to, duration }) => {
    // Ended Call Log
    await Message.create({ from: socket.username, to, text: '', fileType: 'call', callStatus: 'outgoing', callDuration: duration || 'Call ended' });
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) {
      io.to(targetSocket).emit('call-ended');
      io.to(targetSocket).emit('chat list update');
    }
    socket.emit('chat list update');
  });

  socket.on('ice-candidate', ({ to, candidate }) => {
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) io.to(targetSocket).emit('ice-candidate', { candidate });
  });

  socket.on('disconnect', () => {
    onlineUsers.delete(socket.username);
    io.emit('user status', { username: socket.username, status: 'offline' });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));

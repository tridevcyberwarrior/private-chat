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

app.use(express.json()); // JSON data read karne ke liye
app.use(express.urlencoded({ extended: true })); // Form data ke liye
app.use('/uploads', express.static('uploads'));

// MongoDB Connect
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/privatechat');

// --- User Model (Database mein save karne ke liye) ---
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

// Register Route
app.post('/api/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    const existing = await User.findOne({ username });
    if (existing) return res.status(400).json({ error: "Username pehle se hai" });
    
    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({ username, password: hashedPassword });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

// Login Route
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username });
    if (!user) return res.status(400).json({ error: "User nahi mila" });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(400).json({ error: "Galat password" });

    res.json({ success: true, username: user.username });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

// Admin API
app.get('/api/messages', async (req, res) => {
  const messages = await Message.find().sort({ createdAt: 1 });
  res.json(messages);
});

// --- SOCKET.IO CHAT LOGIC ---
io.use((socket, next) => {
  const { username } = socket.handshake.auth;
  if (username) { socket.username = username; next(); }
  else next(new Error("Login karo"));
});

io.on('connection', (socket) => {
  socket.join(socket.username);

  socket.on('private message', async ({ to, text, fileUrl, fileType }) => {
    // Trim spaces from username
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
server.listen(PORT, () => console.log(`Server chal raha hai port ${PORT}`));

const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  from: { type: String, required: true },
  to: { type: String, required: true },
  text: { type: String, default: '' },
  fileUrl: { type: String, default: '' },
  fileType: { type: String, default: '' }, // 'image', 'video', ya 'call'
  callStatus: { type: String, default: '' }, // 'missed', 'answered', 'outgoing'
  callDuration: { type: String, default: '' }, 
  status: { type: String, enum: ['sent', 'delivered', 'seen'], default: 'sent' },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Message', messageSchema);

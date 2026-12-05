const mongoose = require('mongoose');

const statusSchema = new mongoose.Schema({
  username: { type: String, required: true },
  contentUrl: { type: String, required: true },
  type: { type: String, enum: ['image', 'video'], required: true },
  viewers: [{ type: String }], // NAYA: Kaun kaun dekha
  createdAt: { type: Date, default: Date.now, expires: 86400 } 
});

module.exports = mongoose.model('Status', statusSchema);

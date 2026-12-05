const mongoose = require('mongoose');

const statusSchema = new mongoose.Schema({
  username: { type: String, required: true },
  contentUrl: { type: String, required: true },
  type: { type: String, enum: ['image', 'video'], required: true },
  createdAt: { type: Date, default: Date.now, expires: 86400 } // 24 ghante baad auto delete
});

module.exports = mongoose.model('Status', statusSchema);

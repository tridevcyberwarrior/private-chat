const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  profilePic: { type: String, default: '' } // NAYA: DP ke liye
});

module.exports = mongoose.model('User', userSchema);

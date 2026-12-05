# 🚀 TridevChat | Premium Messenger

![TridevChat Banner](https://img.shields.io/badge/TridevChat-Premium%20Messenger-2AABEE?style=for-the-badge&logo=telegram&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-010101?style=for-the-badge&logo=socket.io&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-4EA94B?style=for-the-badge&logo=mongodb&logoColor=white)

Ek premium, real-time private messaging application jisme Telegram jaisa sleek UI, message ticks, aur interactive status updates hain. **TridevChat** ko completely secure, fast aur responsive banaya gaya hai taaki tum bina kisi distraction ke apne logon se jud sake.

---

## ✨ Features (Kya Khaas Hai?)

- 💬 **Real-Time Private Messaging**: Socket.io ka use karke instant messaging.
- ✅ **Message Ticks**: Sent (✓), Delivered (✓✓), aur Seen (Blue ✓✓) status tracking.
- 🖼️ **Rich Media Support**: Photos aur Videos seamlessly send karo.
- 🟢 **Live Online Status**: Dekho kaun online hai aur kaun offline.
- 🌟 **Interactive Status (Stories)**:
  - 24 ghante ke liye status upload karo (Images/Videos).
  - Progress bars ke saath auto-play.
  - Dekho kisne tumhara status dekha (**Status Viewers Tracker**).
- 👤 **Profile Pictures (DP)**: Apni DP change karo, jo instantly sabke chat list mein sync ho jayegi.
- 📱 **100% Responsive**: Phone, Tablet, ya PC — har device par perfectly fit.
- 🔒 **Secure Auth**: Bcrypt.js dwara passwords ka secure hashing.

---

## 🛠️ Tech Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **Backend**: Node.js, Express.js
- **Real-time Engine**: Socket.IO
- **Database**: MongoDB (Mongoose)
- **File Storage**: Cloudinary (Images & Videos)
- **Authentication**: Bcrypt.js

---

## 🚀 Getting Started (Ise Use Kaise Karein?)

Neeche diye gaye steps ko follow karke tum ise apne local machine ya server par easily chala sakte ho.

### 1. Prerequisites
Make sure tumhare system mein yeh installed hain:
- [Node.js](https://nodejs.org/) (v16+ recommended)
- [MongoDB](https://www.mongodb.com/) (Local ya Atlas account)
- [Cloudinary Account](https://cloudinary.com/) (Free tier kaafi hai media uploads ke liye)

### 2. Installation

Project ko clone karo aur uske folder mein jao:
```bash
git clone https://github.com/your-username/tridevchat.git
cd tridevchat
Saari dependencies install karo:

bash
npm install
3. Environment Variables
Project ke root folder mein ek .env file banao aur yeh details daalo:

env
PORT=3000
MONGODB_URI=your_mongodb_connection_string_here

# Cloudinary Config (Media uploads ke liye)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
4. Server Start Karo
bash
npm start
Ya phir development ke liye:

bash
node server.js
5. Access the App
Apna browser kholo aur jao: http://localhost:3000
Pehle Register karo, phir Login karke doston ke saath chat karna shuru karo!

📖 How to Use (Kaise Chalayein?)
Chat Start Karna: Sidebar mein search bar hai. Wahan dost ka username daalo aur uspe click karo.

Media Bhejna: Text box ke paas 📎 (Paperclip) icon hai, usse image ya video select karke send karo.

Status Daalna: Upar jahan "My Status" ka + icon hai, uspe click karo. Image/Video select karo. (Yeh 24 ghante baad automatically delete ho jayega).

Status Dekhna: Kisi ke bhi colorful ring wale DP pe click karo. Agar wo multiple images daalta hai, toh wo ek story ki tarah chalengi. Agar tumhara status hai, toh tumhe "Viewed by" list dikhegi.

Profile Picture (DP): Apne naam ke neeche "Change Profile" pe click karke apni marzi ki DP laga sakte ho.

📱 Device Support
Yeh app fully responsive hai:

Mobile: Sidebar full screen leta hai, chat open karne par smooth slide-in animation aati hai.

Tablet: Side-by-side view.

Desktop/Laptop: Standard Telegram Web jaisa layout.

🤝 Contributing
Pull requests are welcome. For major changes, please open an issue first to discuss what you would like to change.

📝 License
MIT

Crafted with 💻 by Tridev

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const fs = require("fs");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static("public"));

const PORT = process.env.PORT || 3000;

let users = {};
let onlineUsers = {};
let bannedUsers = [];
let messages = [];

// تحميل الرسائل
if (fs.existsSync("messages.json")) {
    messages = JSON.parse(fs.readFileSync("messages.json"));
}

// تسجيل
app.post("/register", async (req, res) => {
    const { username, password } = req.body;

    const hash = await bcrypt.hash(password, 10);
    users[username] = { password: hash, role: username === "admin" ? "admin" : "user" };

    res.json({ success: true });
});

// دخول
app.post("/login", async (req, res) => {
    const { username, password } = req.body;

    const user = users[username];
    if (!user) return res.json({ success: false });

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.json({ success: false });

    const token = jwt.sign({ username }, "SECRET");
    res.json({ success: true, token });
});

io.on("connection", (socket) => {

    socket.on("join", (username) => {
        if (bannedUsers.includes(username)) {
            socket.emit("banned");
            return;
        }

        onlineUsers[username] = socket.id;

        socket.emit("oldMessages", messages);
        io.emit("users", Object.keys(onlineUsers));
    });

    socket.on("message", (msg) => {
        let m = {
            id: Date.now(),
            ...msg,
            time: new Date().toLocaleTimeString()
        };

        messages.push(m);
        fs.writeFileSync("messages.json", JSON.stringify(messages));

        io.emit("message", m);
    });

    socket.on("private", ({ to, from, text }) => {
        let target = onlineUsers[to];
        if (target) {
            io.to(target).emit("private", {
                user: from,
                text
            });
        }
    });

    socket.on("kick", (user) => {
        let target = onlineUsers[user];
        if (target) io.to(target).emit("kicked");
    });

    socket.on("banUser", (user) => {
        bannedUsers.push(user);
    });

});

server.listen(PORT, () => console.log("Server running"));

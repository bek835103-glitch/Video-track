const express = require("express");
const multer = require("multer");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || "change-this-admin-key";
const DATA = path.join(__dirname, "data");
const UPLOADS = path.join(DATA, "uploads");
fs.mkdirSync(UPLOADS, {recursive:true});
const db = new Database(path.join(DATA, "videotrack.db"));
db.exec(`
CREATE TABLE IF NOT EXISTS videos (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, filename TEXT NOT NULL,
 original_name TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS links (
 token TEXT PRIMARY KEY, video_id TEXT NOT NULL, recipient TEXT NOT NULL,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(video_id) REFERENCES videos(id)
);
CREATE TABLE IF NOT EXISTS progress (
 token TEXT PRIMARY KEY, seconds REAL DEFAULT 0, duration REAL DEFAULT 0,
 percent REAL DEFAULT 0, completed INTEGER DEFAULT 0,
 last_seen TEXT, sessions INTEGER DEFAULT 0,
 FOREIGN KEY(token) REFERENCES links(token)
);`);
app.use(express.json({limit:"100kb"}));
app.use(express.static(__dirname));

const storage = multer.diskStorage({
 destination: (_, __, cb) => cb(null, UPLOADS),
 filename: (_, file, cb) => cb(null, crypto.randomBytes(16).toString("hex") + path.extname(file.originalname).toLowerCase())
});
const upload = multer({
 storage, limits:{fileSize: 500*1024*1024},
 fileFilter: (_, file, cb) => cb(null, /^video\/(mp4|webm|quicktime|ogg)$/.test(file.mimetype))
});
function admin(req,res,next){
 if(req.get("x-admin-key") !== ADMIN_KEY) return res.status(401).json({error:"Admin key incorrect"});
 next();
}
app.post("/api/videos", admin, upload.single("video"), (req,res)=>{
 if(!req.file) return res.status(400).json({error:"Please choose a supported video (MP4 recommended)."});
 const id=crypto.randomBytes(8).toString("hex");
 const title=(req.body.title || req.file.originalname).slice(0,120);
 db.prepare("INSERT INTO videos(id,title,filename,original_name) VALUES(?,?,?,?)")
   .run(id,title,req.file.filename,req.file.originalname);
 res.json({id,title});
});
app.post("/api/videos/:id/links", admin, (req,res)=>{
 const video=db.prepare("SELECT id FROM videos WHERE id=?").get(req.params.id);
 if(!video) return res.status(404).json({error:"Video not found"});
 const recipient=String(req.body.recipient || "Guest").slice(0,80);
 const token=crypto.randomBytes(18).toString("hex");
 db.prepare("INSERT INTO links(token,video_id,recipient) VALUES(?,?,?)").run(token,video.id,recipient);
 db.prepare("INSERT INTO progress(token) VALUES(?)").run(token);
 res.json({token, url:`${req.protocol}://${req.get("host")}/watch/${token}`});
});
app.get("/watch/:token", (req,res)=>{
 const link=db.prepare("SELECT l.token,v.title FROM links l JOIN videos v ON v.id=l.video_id WHERE l.token=?").get(req.params.token);
 if(!link) return res.status(404).send("This video link is invalid.");
 res.sendFile(path.join(__dirname,"watch.html"));
});
app.get("/api/watch/:token", (req,res)=>{
 const row=db.prepare(`SELECT l.token,l.recipient,v.title,p.seconds,p.duration,p.percent,p.completed
 FROM links l JOIN videos v ON v.id=l.video_id JOIN progress p ON p.token=l.token WHERE l.token=?`).get(req.params.token);
 if(!row) return res.status(404).json({error:"Invalid link"});
 res.json(row);
});
app.get("/media/:token", (req,res)=>{
 const row=db.prepare("SELECT v.filename FROM links l JOIN videos v ON v.id=l.video_id WHERE l.token=?").get(req.params.token);
 if(!row) return res.sendStatus(404);
 res.sendFile(path.join(UPLOADS,row.filename));
});
app.post("/api/watch/:token/progress", (req,res)=>{
 const token=req.params.token;
 const exists=db.prepare("SELECT token FROM links WHERE token=?").get(token);
 if(!exists) return res.sendStatus(404);
 const seconds=Math.max(0,Number(req.body.seconds)||0);
 const duration=Math.max(0,Number(req.body.duration)||0);
 const percent=duration ? Math.min(100,Math.round(seconds/duration*1000)/10) : 0;
 const completed=duration>0 && seconds>=duration*0.98 ? 1 : 0;
 db.prepare(`UPDATE progress SET seconds=MAX(seconds,?), duration=MAX(duration,?),
 percent=MAX(percent,?), completed=MAX(completed,?), last_seen=CURRENT_TIMESTAMP,
 sessions=sessions+CASE WHEN last_seen IS NULL THEN 1 ELSE 0 END WHERE token=?`)
 .run(seconds,duration,percent,completed,token);
 res.json({ok:true,percent,completed:!!completed});
});
app.get("/api/reports", admin, (req,res)=>{
 const rows=db.prepare(`SELECT v.title,l.recipient,l.token,p.seconds,p.duration,p.percent,
 p.completed,p.last_seen FROM links l JOIN videos v ON v.id=l.video_id
 JOIN progress p ON p.token=l.token ORDER BY p.last_seen DESC`).all();
 res.json(rows);
});
app.get("/api/videos", admin, (req,res)=>{
 res.json(db.prepare("SELECT id,title,created_at FROM videos ORDER BY created_at DESC").all());
});
app.get("/api/health", (_,res)=>res.json({ok:true}));
app.listen(PORT,()=>console.log(`VideoTrack running on port ${PORT}`));

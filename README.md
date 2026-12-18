# VideoTrack

A small self-hosted video sharing app with a separate tracking link for each recipient.

## Run locally
1. Install Node.js 20 or newer.
2. In this folder run `npm install`.
3. Set an admin key:
   - macOS/Linux: `ADMIN_KEY='a-long-secret-key' npm start`
   - Windows PowerShell: `$env:ADMIN_KEY='a-long-secret-key'; npm start`
4. Open http://localhost:3000

## Deploy online
Deploy this folder to a Node.js host that supports persistent disk storage (the `data/` folder stores uploaded videos and SQLite database). Set:
- `ADMIN_KEY` to a long, private password
- `PORT` if your host requires it

Do not use an ephemeral filesystem: videos and reports may disappear on redeploy/restart. For a public production service, add HTTPS, backups, upload limits, authentication, malware scanning, and object storage.

## How it works
- Upload a video from the admin dashboard.
- Create one link per recipient.
- Send that link using WhatsApp or another app.
- The recipient sees a notice that viewing progress is tracked.
- The dashboard reports the maximum playback position reached and whether playback reached at least 98% of the video.

## Important limitations
- This is a starter MVP, not yet a hardened commercial service.
- Progress means the furthest playback position reached, not proof that a human watched attentively. Seeking forward can affect reported progress; browser/device restrictions and network failures can affect updates.
- The sender should share only videos they have rights to distribute. Keep tracking transparent and obtain appropriate consent.
- Protect the admin key. Anyone who knows it can view reports and upload videos.

# SocialMint Studio

SocialMint turns full-length source videos into branded MP4s and delivers them to Google Drive. The dashboard shows each job from download to verified upload.

## What it does

- Finds Arabic Kids and Football videos on YouTube, opens broader YouTube searches, and saves TikTok links for review.
- Imports YouTube links, local video files, and creator-provided MP4 links. Skips repeat source IDs and identical files.
- Adds **SocialMint** text and compresses full-length YouTube videos to up to 720p. Fixed watermark removal is optional where permitted.
- Shows transfer progress in MB and percent, then links to the finished file in its Drive category folder.
- Drafts Shorts, Reels, and TikTok posts and exports a 1080 × 1920 cover PNG.

## Start and use

1. Start the [video worker](../Arabic-Video-Automation-Agent/Start-Agent.cmd), then run [Start-Studio.cmd](./Start-Studio.cmd) on Windows.
2. Open [SocialMint Studio](http://127.0.0.1:8780/dashboard) and choose **Run Arabic discovery** or **Add authorized source manually**.
3. Enter the source, choose a category, confirm you can use the video, and select **Send to agent**.
4. Open **Transfers** and select **Open in Drive** once the upload is verified.

## Automation and hosting

- YouTube discovery runs daily at **6:00 a.m. Pakistan time**. The worker checks its approved-source catalog every two minutes.
- For automatic YouTube downloads, add the URL, category, and permission details to the worker's `data/import/approved-sources.json` with `"method": "yt_dlp"`.
- Keep the computer and services running. For remote client use, host the dashboard and worker together and connect the client's own Google Drive account.

## Tools used

- **HTML, CSS, JavaScript, and Node.js** for the dashboard.
- **Python, yt-dlp, and FFmpeg** for downloads and video processing.
- **n8n and Docker** for scheduling and workflow execution.
- **YouTube Data API and Google Drive OAuth** for search and delivery.
- **SQLite** for import history, duplicate tracking, and upload status.

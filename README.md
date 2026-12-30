# TutionBoard — Live Classroom & Dual Whiteboard (Android + Windows)

Ek real-time tuition teaching system jisme **Teacher** aur **bahut saare Students** (Android Tab/Phone ya Windows PC se) ek saath **Class Code** ke zariye join kar sakte hain, Meet-style audio/video call kar sakte hain, aur **Left ↔ Right swipe** karke Teacher Board aur Student Boards par live likh sakte hain.

## Project Structure

- `server/` — Node.js + Express + Socket.IO classroom & WebRTC signaling server + shared web client (`server/public/`)
- `windows-app/` — Electron Windows Desktop Software (`dist/TutionBoard-win32-x64/TutionBoard.exe`)
- `android-app/` — Native Kotlin Android App (`app/build/outputs/apk/debug/app-debug.apk`)

## Built Outputs (Ready to Use)

- **Windows Software:** `windows-app/dist/TutionBoard-win32-x64/TutionBoard.exe`
- **Android APK:** `android-app/app/build/outputs/apk/debug/app-debug.apk`

## Kaise Chalayein (Android + Windows Ek Saath Connect Karna)

### Option A: Same Wi-Fi par (Sabse Aasaan)
1. Windows PC par `TutionBoard.exe` open karein (ya `server/` folder mein `npm start` chalayein).
2. **"Host Class on This PC"** button par click karein — aapki screen par PC ka LAN URL (jaise `http://192.168.1.5:3000`) dikhega.
3. **Create & Start Class** par click karke ek Class Code banayein (jaise `K8M4P2`).
4. Students apne **Android Phone/Tab** (`TutionBoard` APK) ya **Windows PC** (`TutionBoard.exe`) mein wahi **Server URL** (`http://192.168.1.5:3000`) aur **Class Code** daalkar **Join Class** par click karein.

> **Note:** Agar Windows Firewall pooche toh `Node.js` / `TutionBoard.exe` ke liye Private Wi-Fi access allow karein taaki Android devices connect kar sakein.

### Option B: Alag-Alag Shehar / Internet par
`server/` folder ko kisi bhi Node.js hosting (jaise Railway, Render, ya VPS) par deploy karein, aur uska `https://...` URL Android aur Windows app ke **Server URL** box mein daal dein.

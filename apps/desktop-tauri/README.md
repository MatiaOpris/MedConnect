# MedConnect Desktop (Tauri)

Acest modul împachetează aplicația web (`apps/web`) într-un executabil nativ de desktop ultra-rapid folosind [Tauri](https://tauri.app).

## Cum funcționează:
- **Mod Dezvoltare (`npm run dev:tauri`)**: Deschide o fereastră nativă care încarcă automat aplicația de pe `http://localhost:5173`.
- **Mod Producție (`npm run build:tauri`)**: Rulează build-ul frontend-ului (`apps/web/dist`) și îl compilează într-un binar nativ `.app` (macOS), `.exe` (Windows) sau `.AppImage` (Linux).

## Cerințe prealabile pentru compilare binară:
- Rust & Cargo (`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`)
- Pe macOS: Xcode Command Line Tools
- Pe Windows: Microsoft Visual Studio C++ Build Tools
- Pe Linux: `libwebkit2gtk-4.0-dev`, `build-essential`, `curl`, `libssl-dev`

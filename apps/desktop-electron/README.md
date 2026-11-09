# MedConnect Desktop (Electron)

Acest modul oferă o alternativă de containerizare Desktop bazată pe [Electron](https://www.electronjs.org/).

## Rulare în mod Dezvoltare:
Asigurați-vă că serverul Vite din `apps/web` rulează la `http://localhost:5173`:
```bash
npm run dev:web
```
Apoi într-un alt terminal:
```bash
npm run dev:electron
```

## Rulare în mod Producție / Compilare executabil:
```bash
npm run build:web
npm run build --workspace=@medconnect/desktop-electron
```
Executabilele rezultate vor fi plasate în `apps/desktop-electron/dist/`.

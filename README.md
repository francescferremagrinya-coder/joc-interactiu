# 🧭 EXPLORA

**Plataforma de gamificació territorial basada en QR físics.**
Una sola plataforma, múltiples clients (ajuntaments, oficines de turisme, parcs,
festes majors, museus…). Cada client crea el seu propi *món* d'exploració amb
punts QR, missions, insígnies i recompenses. Els usuaris exploren llocs reals,
escanegen QR, guanyen XP, pugen de nivell i col·leccionen insígnies.

> No es ven una ruta. Es ven un **sistema d'exploració**.

---

## ✨ Què inclou aquest MVP

- **Web-app de jugador** (mòbil): inici amb territoris, escàner QR (càmera +
  deep-link), fitxa del lloc amb recompensa d'XP, i perfil amb nivell, insígnies
  i progrés per territori.
- **Contingut immersiu per punt**: galeria de fotos, visor **360°** (arrossega
  amb el dit per mirar al voltant) i espai per a vídeo curt.
- **Món de demostració — el Pla de Santa Maria**: 6 elements patrimonials
  il·lustratius (nom i contingut d'exemple, a substituir pels reals) pensats
  per portar a la reunió de proposta.
- **Backoffice de clients** (`/admin`): crear i gestionar móns, punts QR (amb
  generació de QR descarregable), missions, insígnies i estadístiques — sense
  programar.
- **Backend + base de dades reals**: API REST i SQLite, amb autenticació
  (contrasenyes amb scrypt + tokens HMAC signats).
- **Gamificació**: XP per escaneig (+50), missió (+250) i territori complet
  (+500); nivells *Explorador → Aventurer → Expert → Mestre Explorador*;
  insígnies per punt o per completar el territori.
- **Zero dependències externes**: només Node.js (>= 22.5) amb el seu SQLite
  integrat (`node:sqlite`). No cal `npm install`.

## 🚀 Posada en marxa

```bash
npm start          # arrenca a http://localhost:3000
# o, amb recàrrega automàtica:
npm run dev
```

- Jugador: <http://localhost:3000/>
- Backoffice: <http://localhost:3000/admin>
- **Client demo — Pla de Santa Maria**: `admin@pladesantamaria.cat` / `explora2027`
- **Client demo — Valls** (referència multi-client): `admin@valls.cat` / `explora2027`

La primera execució crea `data/explora.db` i hi sembra dos territoris pilot:
**el Pla de Santa Maria** (6 punts amb foto/360, 1 missió, 3 insígnies —
contingut il·lustratiu pensat per a la reunió de proposta) i **Valls** (5
punts, per mostrar l'escalabilitat multi-municipi).

Les imatges d'exemple (fotos i panorames 360) es generen amb
`node scripts/generate-placeholder-media.mjs` i es guarden a `public/media/`.
Cal substituir-les per fotografia/vídeo real de cada element quan es tanqui
el contingut definitiu amb l'ajuntament.

## 🧩 Com funciona el QR físic

Cada punt té un codi únic. El QR codifica una URL del tipus:

```
https://explora.cat/#/scan/valls-placa-blat
```

En escanejar-lo amb la càmera del mòbil (o amb l'escàner intern de l'app),
s'obre la fitxa del punt i, en confirmar, es registra el descobriment i s'atorga
l'XP. Des del backoffice es pot descarregar la imatge del QR de cada punt per
imprimir-la a la placa.

## 🏗️ Arquitectura

```
src/
  server.js   Servidor HTTP (estàtics + API REST), sense frameworks
  db.js       Esquema SQLite (users, worlds, qr_points, missions, scans, badges…)
  auth.js     Hash de contrasenyes (scrypt) i tokens signats (HMAC)
  game.js     Lògica de joc: escaneig, XP, insígnies, territori complet
  levels.js   Nivells i llindars d'XP
  seed.js     Sembra del territori pilot (Valls)
public/
  index.html · app.js · styles.css      Web-app del jugador (SPA)
  admin/index.html · admin.js · admin.css  Backoffice de clients
```

### Model de dades

`users` · `worlds` · `qr_points` (inclou `photos`, `video_url`, `panorama_url`)
· `missions` · `badges` · `scans` · `user_badges` · `user_missions`.

## 🔌 API (resum)

| Mètode | Ruta | Descripció |
|---|---|---|
| POST | `/api/auth/register` · `/api/auth/login` | Registre / accés |
| GET | `/api/me` · `/api/me/progress` | Perfil i progrés |
| GET | `/api/worlds` · `/api/worlds/:slug` | Territoris (públic) |
| GET/POST | `/api/scan/:code` | Info i registre d'un punt |
| POST | `/api/missions/:id/complete` | Completar missió |
| — | `/api/admin/worlds…` `/api/admin/points…` `/api/admin/…/badges` | Backoffice (rol *admin*) |

## ⚙️ Configuració

- `PORT` — port del servidor (per defecte `3000`).
- `EXPLORA_SECRET` — secret per signar tokens (canvia'l en producció).

## 🗺️ Properes passes

- Mapa amb els punts (Leaflet) i geolocalització.
- Reptes interactius (preguntes) als punts de tipus *repte*.
- Contingut audiovisual real (fotos, vídeo i 360) del Pla de Santa Maria,
  en substitució del contingut d'exemple actual.
- Bestreta de recompenses físiques (cupons/codis) i validació al comerç.
- App instal·lable (PWA) i mode offline.
- Multi-idioma i panell d'estadístiques avançat per client.

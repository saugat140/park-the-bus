# Park the Bus web

Next.js App Router client for Park the Bus. Bus-route theme, mobile-first shell, and `/play` game screen (free text, server timer, Did you mean, rarity reveal, results + share card, local streak/stats). Accessibility/mobile pass covers keyboard focus styles, a skip link to main content, and primary nav to how-to-play, FAQ, and play.

Browser calls go to `/backend/...`, rewritten to the API (`PARK_THE_BUS_API_URL`, default `http://localhost:5114`).

```powershell
npm install
npm run dev
npm test
npm run build
```

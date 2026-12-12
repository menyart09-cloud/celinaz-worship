# IPhoneTimeline (Remotion)

1920×1080 · 30fps · 40s. Timeline of every flagship iPhone, 2007–2026.

```bash
npm install
npm run studio     # preview
npm run render     # -> out/iphone-timeline.mp4
```

**Edit content in `src/data/timeline.ts`** — models, years, features, phone
design (`home-early` → `home-tall` → `notch` → `island` → `island-small`),
milestone callouts, title card text and theme colours. The duration is derived
from the number of entries (`src/timing.ts`: 2s intro + 1.5s per phone + 4s
zoom-out + 4s title card).

Sources for the data: Apple newsroom launch posts (iPhone 17 series, Sept 2025;
iPhone 18 Pro / Pro Max, Sept 9 2026).

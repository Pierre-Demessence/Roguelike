# Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Language | TypeScript | ~5.9 |
| Build | Vite | ^8.0 |
| Linter | ESLint (@antfu/eslint-config) | ^10.x |
| Git Hooks | Husky + lint-staged | ^9.x / ^16.x |
| UI Framework | Preact | ^10.x |
| Reactivity | @preact/signals | ^2.x |
| Rendering | HTML Canvas (2D) | - |
| Runtime | Browser (ES2023) | - |
| Package Manager | npm | - |

Canvas rendering is custom. Preact handles UI overlays only (menus, settings, death screen).

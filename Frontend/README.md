# HaulVeyra frontend

The trip planning workspace for HaulVeyra, built with React, TypeScript, Vite, Tailwind CSS and shadcn/ui.

## Run it

You need Node.js 22.12 or later and the [HaulVeyra backend](../docs/SETUP_GUIDE.md).

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

The development server forwards `/api` to `BACKEND_PROXY_TARGET`, which is `http://127.0.0.1:8000` by default. If another program uses port 8000, start the backend on port 8001 and change the value in `.env.local`.

## Commands

| Command             | Purpose                              |
| ------------------- | ------------------------------------ |
| `npm run dev`       | Start the development server         |
| `npm run build`     | Check types and build for production |
| `npm run typecheck` | Check types                          |
| `npm run lint`      | Run ESLint                           |
| `npm test`          | Run the tests                        |
| `npm run format`    | Format the code                      |

## Structure

| Folder                  | Contents                                 |
| ----------------------- | ---------------------------------------- |
| `src/app`               | Providers and TanStack Query settings    |
| `src/components/ui`     | shadcn/ui primitives                     |
| `src/components/common` | Shared application components            |
| `src/components/layout` | Header, sidebar, drawer and mobile sheet |
| `src/config`            | Environment and risk level configuration |
| `src/features`          | One folder per feature                   |
| `src/lib/api`           | HTTP client and error handling           |
| `src/styles`            | Design tokens and global styles          |

Colors are defined only in `src/styles/tokens.css`. Provider API keys stay in the backend.

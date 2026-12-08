<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Keep overlays inside Usebydev

Render dropdowns, menus, confirmations, and dialogs inside the workspace or project that opened them. Reuse `AppSelect` for dropdown fields and the existing app popovers and dialogs for other overlays. Keep project previews in the editor. Avoid native browser choice and confirmation pop-ups, `window.open`, and new tabs as substitutes for app UI. Preserve keyboard navigation, Escape dismissal, and focus return. System-managed prompts for file access and browser permissions are separate from app overlays.

# Files by Aticmatic

A fast, clean, developer-first open-source file manager for macOS — built to replace Finder’s everyday frustrations with effortless file transfers, dual-pane split view, live folder sizes, smart storage cleanup, and built-in developer tools.

## Download & Install (macOS)

1. Download **`Files-0.1.0-arm64.dmg`** (Apple Silicon) or **`Files-0.1.0-x64.dmg`** (Intel) from the [GitHub Releases](../../releases) page.
2. Open the `.dmg` and drag **Files** into your **Applications** folder.
3. **First Launch (Unsigned Open-Source Build)**: Because v0.1.0 is not yet Apple-notarized, macOS Gatekeeper may show a warning on first launch. Either:
   - Run once in Terminal:
     ```bash
     xattr -cr /Applications/Files.app
     ```
   - Or open **System Settings → Privacy & Security** and click **Open Anyway**.

## Highlights

- **Native macOS Feel & Customization (`⌘,`)**: Full-height vibrancy sidebar, authentic macOS system icons, automatic macOS Light/Dark & Accent Color sync, quick topbar Appearance & Hidden Files toggles, **S / M / L / XL / 2XL** sizing, Lucide menu icons toggle, and toggleable animations.
- **Effortless Move & Copy**: Keyboard-first **Move To… (`⌘⇧M`)** and **Copy To… (`⌘⇧C`)** picker with live path autocomplete, recent destinations, and 1-click **Undo Move**; persistent clipboard bar with **Move Here (`⌘⌥V`)** and **Copy Here (`⌘V`)**; and drag-and-drop onto any Sidebar folder.
- **Dual-Pane Split View, Tabs & Live Folder Sizes**: Browser-style tabs (`⌘T`), dual-pane split view (`⌘\`), List / Grid / Miller Columns (`⌘1`–`⌘3`), and asynchronous real folder sizes in List view.
- **Instant Search & Deep Search**: Type-to-select anywhere, quick filter (`⌘F` / `/`), recursive **Deep Search** across subfolders (`⌘⇧F`), and **Command Palette (`⌘K`)**.
- **Built for Developers**:
  - **Smart Project Strip**: Auto-detects Node (`npm`/`pnpm`/`yarn`/`bun`), Rust, Swift, Go, Flutter, Python, Make, and Docker projects and lets you run scripts with one click.
  - **Integrated Terminal Drawer (`⌘J`)**: Run shell commands in the active folder with streaming output, command history, and Stop/Copy controls.
  - **Git Branch & Dirty Badge**: Displays the active branch and uncommitted count right in the toolbar.
  - **Smart Open With Submenu**: Automatically detects installed IDEs & apps (Cursor, VS Code, Zed, Antigravity, Xcode, JetBrains, Ghostty, Warp, iTerm, Preview, Figma, IINA, etc.).
  - **Copy Relative Path**, **Copy SHA-256 Hash**, and **1-Click Copy Code** in the auto-revealing Preview Inspector.
- **Smart Storage Cleanup & Memory Monitor**:
  - Detects **Stale Builds & Dependencies** (`node_modules`, `target`, `.next`, `Pods`, `.venv`), Developer Caches, App Caches, Silent/Unused Large Files (with 30d/60d/90d+ dormancy filters), Temp/Old Archives, Installers, and **SHA-256 Exact Duplicates**.
  - Live macOS **RAM Pressure & Process Monitor** with safe app Quit and **Files** cache purge.
- **Batch Rename (`⌘⇧R`)**: Find & Replace (with Regex), Prefix/Suffix, Sequential Numbering, and Case Transform with live diff and collision detection.

## Keyboard Shortcuts

| Action | Shortcut |
| --- | --- |
| Command Palette | `⌘K` |
| Settings & Customization | `⌘,` |
| Move Selected To… / Copy Selected To… | `⌘⇧M` / `⌘⇧C` |
| Copy / Cut / Copy Here / Move Here | `⌘C` / `⌘X` / `⌘V` / `⌘⌥V` |
| Integrated Terminal Drawer | `⌘J` |
| Filter Current Folder / Deep Search | `⌘F` (or `/`) / `⌘⇧F` |
| Toggle Dual-Pane Split View | `⌘\` |
| Switch Active Pane (Split View) | `Tab` |
| Pin / Unpin Preview Inspector | `⌘I` |
| Native macOS Quick Look | `Space` |
| New Folder / New File | `⌘⇧N` / `⌘⌥N` |
| New Tab / Close Tab | `⌘T` / `⌘W` |
| Go to Folder | `⌘⇧G` or `⌘L` |
| Back / Forward / Enclosing Folder | `⌘[` / `⌘]` / `⌘↑` |
| Inline Rename / Batch Rename | `Enter` / `⌘⇧R` |
| Show / Hide Hidden Dotfiles | `⌘⇧.` |
| List / Grid / Column View | `⌘1` / `⌘2` / `⌘3` |
| Move to Trash | `⌘⌫` |

## Build from Source

```bash
npm install
npm run dev           # Run in development mode
npm run build         # Production build
npm run package:mac   # Build release/Files-0.1.0-arm64.dmg & .zip
```

## License

MIT © 2026 [Aticmatic](https://github.com/Aticmatic)

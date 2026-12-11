# Changelog

All notable changes to **Files by Aticmatic** will be documented in this file.

## [0.1.1] - 2026-12-11

### Added
- **Built-in Auto & Manual Updater**: Automatically checks GitHub Releases on launch (configurable in **Settings → Software Updates**), adds **Files → Check for Updates…** to the macOS menu bar and Command Palette (`⌘K`), displays a subtle topbar badge when a newer version is available, and downloads + opens the exact Apple Silicon or Intel `.dmg` installer with live progress.

### Fixed
- **Double-Click Folder Preview Flash**: Debounced the auto-reveal Preview Inspector (`240ms` when unpinned) so double-clicking a folder opens it cleanly without briefly flashing the right-hand details panel.

## [0.1.0] - 2026-12-11

Initial public open-source release of **Files** for macOS.

### Added
- **Native macOS Experience**: Full-height vibrancy sidebar, system Light/Dark & macOS accent color sync, authentic macOS file icons, native Quick Look (`Space`), and customizable Settings (`⌘,`) with S / M / L / XL / 2XL sizing and toggleable animations.
- **Dual-Pane Split View & Tabs**: Browser-style tabs (`⌘T`), side-by-side split view (`⌘\`), List / Grid / Miller Column views (`⌘1`–`⌘3`), and live background folder size calculation.
- **Effortless Move & Copy**: Keyboard-first **Move To… (`⌘⇧M`)** and **Copy To… (`⌘⇧C`)** destination picker with live path autocomplete, persistent clipboard bar with **Move Here (`⌘⌥V`)** / **Copy Here (`⌘V`)**, 1-click Undo Move, and drag-and-drop onto sidebar folders.
- **Instant Navigation & Deep Search**: Type-to-select typeahead, local folder filter (`⌘F` / `/`), recursive **Deep Search** across subfolders (`⌘⇧F`), Go to Folder (`⌘⇧G` / `⌘L`), and Command Palette (`⌘K`).
- **Developer Tools**: Auto-detected **Project Strip** (Node, Rust, Swift, Go, Python, Flutter, Make, Docker) with 1-click script runner, integrated **Quick Terminal Drawer (`⌘J`)**, Git branch & dirty-count badge, smart **Open With** submenu for installed IDEs/apps, Copy Relative Path, Copy SHA-256 Hash, and 1-click Code Copy in the Inspector.
- **Smart Storage Cleanup & Memory Monitor**: Scans stale build artifacts (`node_modules`, `target`, `.next`, `Pods`, `.venv`), developer caches, app caches, silent/unused large files, temp/old archives, installers, and SHA-256 duplicates, plus a live macOS RAM pressure & process monitor with app cache purge.
- **Batch Rename (`⌘⇧R`)**: Find & Replace (with Regex), Prefix/Suffix, Sequential Numbering, and Case Transform with live diff and collision detection.

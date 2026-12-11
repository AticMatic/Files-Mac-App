import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  app,
  BrowserWindow,
  clipboard,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  net,
  protocol,
  shell,
  systemPreferences,
} from 'electron';
import * as fsService from './fsService';
import * as cleanupService from './cleanupService';
import * as memoryService from './memoryService';
import * as openWithService from './openWithService';
import * as devService from './devService';
import * as updateService from './updateService';
import type { BatchRenameOperation, FileCategory, ThemeMode } from '../shared/types';

app.setName('Files');
app.setAboutPanelOptions({
  applicationName: 'Files',
  applicationVersion: app.getVersion(),
  copyright: 'Copyright © 2026 Aticmatic',
  credits: 'Open-source macOS File Manager by Aticmatic',
});

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'files-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: false,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
const iconCache = new Map<string, string>();

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 880,
    minHeight: 560,
    title: 'Files',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 18 },
    vibrancy: 'sidebar',
    visualEffectState: 'followWindow',
    backgroundColor: '#00000000',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function buildAppMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'Files',
      submenu: [
        { role: 'about', label: 'About Files' },
        {
          label: 'Check for Updates…',
          click: () => {
            const win = BrowserWindow.getFocusedWindow() || mainWindow;
            if (win && !win.isDestroyed()) {
              win.webContents.send('files:menu-check-updates');
            }
          },
        },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide', label: 'Hide Files' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit', label: 'Quit Files' },
      ],
    },
    {
      label: 'File',
      submenu: [
        {
          label: 'New Window',
          accelerator: 'CmdOrCtrl+N',
          click: () => createWindow(),
        },
        { role: 'close' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        { role: 'front' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerIpcHandlers(): void {
  ipcMain.handle('files:get-environment', () => fsService.getAppEnvironment());

  ipcMain.handle('files:list-directory', (_event, dirPath: string, showHidden: boolean) =>
    fsService.listDirectory(dirPath, showHidden)
  );

  ipcMain.handle('files:get-folder-sizes', (_event, folderPaths: string[]) =>
    fsService.getFolderSizes(folderPaths)
  );

  ipcMain.handle('files:get-git-status', (_event, dirPath: string) =>
    fsService.getGitStatus(dirPath)
  );

  ipcMain.handle('files:get-project-info', (_event, dirPath: string) =>
    devService.getProjectInfo(dirPath)
  );

  ipcMain.handle('files:get-file-hash', (_event, filePath: string) =>
    devService.getFileSha256(filePath)
  );

  ipcMain.handle('files:run-shell-command', (event, cwd: string, command: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) throw new Error('Window not found');
    return devService.runShellCommand(win, cwd, command);
  });

  ipcMain.handle('files:kill-shell-command', (_event, runId: string) => {
    devService.killShellCommand(runId);
  });

  ipcMain.handle(
    'files:get-open-with-apps',
    (_event, targetPath: string, category: FileCategory, isDirectory: boolean) =>
      openWithService.getOpenWithApps(targetPath, category, isDirectory)
  );

  ipcMain.handle('files:open-with-app', (_event, targetPath: string, appPath: string) =>
    openWithService.openWithApp(targetPath, appPath)
  );

  ipcMain.handle(
    'files:get-file-icon',
    async (_event, targetPath: string, isDirectory: boolean, extension: string) => {
      const lowerExt = extension.toLowerCase();
      // Cache .app bundles and custom folders by full path; regular files by extension
      const cacheKey =
        lowerExt === 'app' || (isDirectory && !lowerExt)
          ? isDirectory && targetPath.split('/').length <= 4
            ? `dir:${targetPath}`
            : isDirectory
            ? 'generic:folder'
            : `app:${targetPath}`
          : `ext:${lowerExt || 'none'}`;

      const cached = iconCache.get(cacheKey);
      if (cached) return cached;

      try {
        const img = await app.getFileIcon(targetPath, { size: 'normal' });
        if (!img.isEmpty()) {
          const dataUrl = img.toDataURL();
          iconCache.set(cacheKey, dataUrl);
          return dataUrl;
        }
      } catch {
        // Fallback to renderer icon
      }
      return null;
    }
  );

  ipcMain.handle('files:get-volumes', () => fsService.getVolumes());

  ipcMain.handle('files:get-preview', (_event, filePath: string) =>
    fsService.getFilePreview(filePath)
  );

  ipcMain.handle('files:analyze-folder-size', (_event, dirPath: string, maxDepth?: number) =>
    fsService.analyzeFolderSize(dirPath, maxDepth)
  );

  ipcMain.handle('files:scan-storage-cleanup', () => cleanupService.scanStorageCleanup());

  ipcMain.handle('files:scan-duplicates', (_event, rootPath: string) =>
    cleanupService.scanDuplicates(rootPath)
  );

  ipcMain.handle('files:clean-items', (_event, paths: string[], permanent?: boolean) =>
    cleanupService.cleanItems(paths, permanent)
  );

  ipcMain.handle('files:empty-trash', () => cleanupService.emptyTrash());

  ipcMain.handle('files:get-system-memory', () =>
    memoryService.getSystemMemory(iconCache.size)
  );

  ipcMain.handle('files:reclaim-app-memory', () =>
    memoryService.reclaimAppMemory(() => {
      const count = iconCache.size;
      iconCache.clear();
      return count;
    })
  );

  ipcMain.handle('files:terminate-process', (_event, pid: number) =>
    memoryService.terminateProcess(pid)
  );

  ipcMain.handle('files:quick-look', (event, filePath: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && process.platform === 'darwin') {
      win.previewFile(filePath, path.basename(filePath));
    }
  });

  ipcMain.handle('files:open-path', (_event, targetPath: string) => shell.openPath(targetPath));

  ipcMain.handle('files:reveal-in-finder', (_event, targetPath: string) => {
    shell.showItemInFolder(targetPath);
  });

  ipcMain.handle('files:create-folder', (_event, parentPath: string, name: string) =>
    fsService.createFolder(parentPath, name)
  );

  ipcMain.handle('files:create-file', (_event, parentPath: string, name: string) =>
    fsService.createFile(parentPath, name)
  );

  ipcMain.handle('files:rename-item', (_event, oldPath: string, newName: string) =>
    fsService.renameItem(oldPath, newName)
  );

  ipcMain.handle('files:batch-rename', (_event, operations: BatchRenameOperation[]) =>
    fsService.batchRename(operations)
  );

  ipcMain.handle('files:copy-items', (_event, sources: string[], destinationDir: string) =>
    fsService.copyItems(sources, destinationDir)
  );

  ipcMain.handle('files:move-items', (_event, sources: string[], destinationDir: string) =>
    fsService.moveItems(sources, destinationDir)
  );

  ipcMain.handle('files:duplicate-items', (_event, paths: string[]) =>
    fsService.duplicateItems(paths)
  );

  ipcMain.handle('files:trash-items', (_event, paths: string[]) => fsService.trashItems(paths));

  ipcMain.handle('files:copy-clipboard', (_event, text: string) => {
    clipboard.writeText(text);
  });

  ipcMain.handle(
    'files:search-directory',
    (_event, rootPath: string, query: string, showHidden: boolean) =>
      fsService.searchInDirectory(rootPath, query, showHidden)
  );

  ipcMain.handle('files:open-terminal', (_event, dirPath: string) =>
    fsService.openTerminalAt(dirPath)
  );

  ipcMain.handle('files:get-system-theme', () =>
    nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
  );

  ipcMain.handle('files:get-system-accent', () => {
    try {
      const raw = systemPreferences.getAccentColor(); // rrggbbaa
      if (raw && raw.length >= 6) return `#${raw.slice(0, 6)}`;
    } catch {
      // fallback
    }
    return '#007aff';
  });

  ipcMain.handle('files:set-theme-source', (_event, mode: ThemeMode) => {
    nativeTheme.themeSource = mode;
  });

  ipcMain.handle('files:check-for-updates', () => updateService.checkForUpdates());

  ipcMain.handle(
    'files:download-and-open-update',
    (event, downloadUrl: string, assetName: string) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win) throw new Error('Window not found');
      return updateService.downloadAndOpenUpdate(win, downloadUrl, assetName);
    }
  );

  ipcMain.handle('files:open-external-url', (_event, url: string) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      return shell.openExternal(url);
    }
  });
}

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) {
    const devIconPath = path.join(__dirname, '../../build/icon.png');
    const icon = nativeImage.createFromPath(devIconPath);
    if (!icon.isEmpty()) {
      app.dock.setIcon(icon);
    }
  }

  protocol.handle('files-media', (request) => {
    const url = new URL(request.url);
    const filePath = url.searchParams.get('path');
    if (!filePath) {
      return new Response('Missing path', { status: 400 });
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });

  buildAppMenu();
  registerIpcHandlers();
  createWindow();

  nativeTheme.on('updated', () => {
    const theme = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send('files:system-theme-changed', theme);
    }
  });

  if (process.platform === 'darwin') {
    systemPreferences.subscribeNotification('AppleColorPreferencesChangedNotification', () => {
      try {
        const raw = systemPreferences.getAccentColor();
        if (raw && raw.length >= 6) {
          const hex = `#${raw.slice(0, 6)}`;
          for (const win of BrowserWindow.getAllWindows()) {
            win.webContents.send('files:system-accent-changed', hex);
          }
        }
      } catch {
        // ignore
      }
    });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

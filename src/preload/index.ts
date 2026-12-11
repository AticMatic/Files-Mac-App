import { contextBridge, ipcRenderer } from 'electron';
import type {
  BatchRenameOperation,
  CommandExitEvent,
  CommandOutputChunk,
  FilesAPI,
  UpdateDownloadProgress,
} from '../shared/types';

const filesAPI: FilesAPI = {
  getEnvironment: () => ipcRenderer.invoke('files:get-environment'),
  listDirectory: (dirPath: string, showHidden: boolean) =>
    ipcRenderer.invoke('files:list-directory', dirPath, showHidden),
  getFolderSizes: (folderPaths: string[]) =>
    ipcRenderer.invoke('files:get-folder-sizes', folderPaths),
  getGitStatus: (dirPath: string) => ipcRenderer.invoke('files:get-git-status', dirPath),
  getProjectInfo: (dirPath: string) => ipcRenderer.invoke('files:get-project-info', dirPath),
  getFileHash: (filePath: string) => ipcRenderer.invoke('files:get-file-hash', filePath),
  runShellCommand: (cwd: string, command: string) =>
    ipcRenderer.invoke('files:run-shell-command', cwd, command),
  killShellCommand: (runId: string) => ipcRenderer.invoke('files:kill-shell-command', runId),
  onCommandOutput: (cb: (chunk: CommandOutputChunk) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, chunk: CommandOutputChunk) => cb(chunk);
    ipcRenderer.on('files:command-output', listener);
    return () => ipcRenderer.removeListener('files:command-output', listener);
  },
  onCommandExit: (cb: (event: CommandExitEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, ev: CommandExitEvent) => cb(ev);
    ipcRenderer.on('files:command-exit', listener);
    return () => ipcRenderer.removeListener('files:command-exit', listener);
  },
  getOpenWithApps: (targetPath, category, isDirectory) =>
    ipcRenderer.invoke('files:get-open-with-apps', targetPath, category, isDirectory),
  openWithApp: (targetPath: string, appPath: string) =>
    ipcRenderer.invoke('files:open-with-app', targetPath, appPath),
  getFileIcon: (targetPath: string, isDirectory: boolean, extension: string) =>
    ipcRenderer.invoke('files:get-file-icon', targetPath, isDirectory, extension),
  getVolumes: () => ipcRenderer.invoke('files:get-volumes'),
  getFilePreview: (filePath: string) => ipcRenderer.invoke('files:get-preview', filePath),
  analyzeFolderSize: (dirPath: string, maxDepth?: number) =>
    ipcRenderer.invoke('files:analyze-folder-size', dirPath, maxDepth),
  scanStorageCleanup: () => ipcRenderer.invoke('files:scan-storage-cleanup'),
  scanDuplicates: (rootPath: string) => ipcRenderer.invoke('files:scan-duplicates', rootPath),
  cleanItems: (paths: string[], permanent?: boolean) =>
    ipcRenderer.invoke('files:clean-items', paths, permanent),
  emptyTrash: () => ipcRenderer.invoke('files:empty-trash'),
  getSystemMemory: () => ipcRenderer.invoke('files:get-system-memory'),
  reclaimAppMemory: () => ipcRenderer.invoke('files:reclaim-app-memory'),
  terminateProcess: (pid: number) => ipcRenderer.invoke('files:terminate-process', pid),
  quickLook: (filePath: string) => ipcRenderer.invoke('files:quick-look', filePath),
  openPath: (targetPath: string) => ipcRenderer.invoke('files:open-path', targetPath),
  revealInFinder: (targetPath: string) => ipcRenderer.invoke('files:reveal-in-finder', targetPath),
  createFolder: (parentPath: string, name: string) =>
    ipcRenderer.invoke('files:create-folder', parentPath, name),
  createFile: (parentPath: string, name: string) =>
    ipcRenderer.invoke('files:create-file', parentPath, name),
  renameItem: (oldPath: string, newName: string) =>
    ipcRenderer.invoke('files:rename-item', oldPath, newName),
  batchRename: (operations: BatchRenameOperation[]) =>
    ipcRenderer.invoke('files:batch-rename', operations),
  copyItems: (sources: string[], destinationDir: string) =>
    ipcRenderer.invoke('files:copy-items', sources, destinationDir),
  moveItems: (sources: string[], destinationDir: string) =>
    ipcRenderer.invoke('files:move-items', sources, destinationDir),
  duplicateItems: (paths: string[]) => ipcRenderer.invoke('files:duplicate-items', paths),
  trashItems: (paths: string[]) => ipcRenderer.invoke('files:trash-items', paths),
  copyToClipboard: (text: string) => ipcRenderer.invoke('files:copy-clipboard', text),
  searchInDirectory: (rootPath: string, query: string, showHidden: boolean) =>
    ipcRenderer.invoke('files:search-directory', rootPath, query, showHidden),
  openTerminalAt: (dirPath: string) => ipcRenderer.invoke('files:open-terminal', dirPath),
  getSystemTheme: () => ipcRenderer.invoke('files:get-system-theme'),
  getSystemAccent: () => ipcRenderer.invoke('files:get-system-accent'),
  setThemeSource: (mode) => ipcRenderer.invoke('files:set-theme-source', mode),
  checkForUpdates: () => ipcRenderer.invoke('files:check-for-updates'),
  downloadAndOpenUpdate: (downloadUrl: string, assetName: string) =>
    ipcRenderer.invoke('files:download-and-open-update', downloadUrl, assetName),
  openExternalUrl: (url: string) => ipcRenderer.invoke('files:open-external-url', url),
  onSystemThemeChange: (cb: (theme: 'dark' | 'light') => void) => {
    const listener = (_event: Electron.IpcRendererEvent, theme: 'dark' | 'light') => cb(theme);
    ipcRenderer.on('files:system-theme-changed', listener);
    return () => ipcRenderer.removeListener('files:system-theme-changed', listener);
  },
  onSystemAccentChange: (cb: (hex: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, hex: string) => cb(hex);
    ipcRenderer.on('files:system-accent-changed', listener);
    return () => ipcRenderer.removeListener('files:system-accent-changed', listener);
  },
  onUpdateDownloadProgress: (cb: (progress: UpdateDownloadProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: UpdateDownloadProgress) => cb(progress);
    ipcRenderer.on('files:update-download-progress', listener);
    return () => ipcRenderer.removeListener('files:update-download-progress', listener);
  },
  onMenuCheckUpdates: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('files:menu-check-updates', listener);
    return () => ipcRenderer.removeListener('files:menu-check-updates', listener);
  },
};

contextBridge.exposeInMainWorld('filesAPI', filesAPI);

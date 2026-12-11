export type FileCategory =
  | 'folder'
  | 'image'
  | 'video'
  | 'audio'
  | 'code'
  | 'markdown'
  | 'pdf'
  | 'archive'
  | 'document'
  | 'app'
  | 'other';

export interface FileEntry {
  name: string;
  path: string;
  extension: string;
  isDirectory: boolean;
  isSymlink: boolean;
  isHidden: boolean;
  size: number;
  createdAt: number;
  modifiedAt: number;
  accessedAt: number;
  category: FileCategory;
  kindLabel: string;
  permissions: string;
}

export interface DirectoryListing {
  path: string;
  parentPath: string | null;
  entries: FileEntry[];
  totalCount: number;
  hiddenCount: number;
}

export interface VolumeInfo {
  name: string;
  path: string;
  totalBytes: number;
  freeBytes: number;
  usedBytes: number;
  isInternal: boolean;
}

export interface SidebarLocation {
  id: string;
  name: string;
  path: string;
  icon: string;
  exists: boolean;
}

export interface FilePreviewData {
  path: string;
  kind: 'image' | 'video' | 'audio' | 'pdf' | 'code' | 'markdown' | 'folder' | 'binary';
  mediaUrl?: string;
  textContent?: string;
  language?: string;
  truncated?: boolean;
  lineCount?: number;
  metadata: Record<string, string>;
  folderItemCount?: number;
}

export interface FolderSizeItem {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  percentage: number;
  fileCount: number;
}

export interface FolderSizeReport {
  rootPath: string;
  totalSize: number;
  totalFiles: number;
  totalFolders: number;
  items: FolderSizeItem[];
  elapsedMs: number;
  partial: boolean;
}

export interface BatchRenameOperation {
  oldPath: string;
  newPath: string;
}

export interface BatchRenameResult {
  succeeded: BatchRenameOperation[];
  failed: Array<{ oldPath: string; newPath: string; error: string }>;
}

export interface AppEnvironment {
  homeDir: string;
  username: string;
  platform: string;
  arch: string;
  version: string;
  favorites: SidebarLocation[];
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseName: string;
  releaseNotes: string;
  releaseUrl: string;
  publishedAt: string;
  assetName: string | null;
  downloadUrl: string | null;
  assetSize: number;
}

export interface UpdateDownloadProgress {
  percent: number;
  receivedBytes: number;
  totalBytes: number;
}

export type CleanupCategoryId =
  | 'stale-builds'
  | 'dev-caches'
  | 'app-caches'
  | 'unused-files'
  | 'temp-files'
  | 'installers'
  | 'logs'
  | 'trash';

export interface CleanupItem {
  id: string;
  name: string;
  path: string;
  category: CleanupCategoryId;
  size: number;
  modifiedAt: number;
  lastUsedAt: number;
  daysUnused: number;
  description: string;
  isDirectory: boolean;
  safeToTrash: boolean;
}

export interface CleanupCategorySummary {
  id: CleanupCategoryId;
  title: string;
  subtitle: string;
  totalSize: number;
  itemCount: number;
}

export interface CleanupScanReport {
  categories: CleanupCategorySummary[];
  items: CleanupItem[];
  totalReclaimable: number;
  scannedAt: number;
  elapsedMs: number;
}

export interface DuplicateGroup {
  hash: string;
  size: number;
  wastedBytes: number;
  files: Array<{
    name: string;
    path: string;
    modifiedAt: number;
  }>;
}

export interface DuplicateScanReport {
  rootPath: string;
  groups: DuplicateGroup[];
  totalWastedBytes: number;
  elapsedMs: number;
}

export interface ProcessMemoryInfo {
  pid: number;
  name: string;
  rssBytes: number;
  memPercent: number;
  canTerminate: boolean;
}

export interface SystemMemoryReport {
  totalBytes: number;
  usedBytes: number;
  activeBytes: number;
  wiredBytes: number;
  compressedBytes: number;
  cachedBytes: number;
  freeBytes: number;
  swapUsedBytes: number;
  pressure: 'normal' | 'warning' | 'critical';
  appMemoryBytes: number;
  iconCacheEntries: number;
  topProcesses: ProcessMemoryInfo[];
  sampledAt: number;
}

export interface MemoryReclaimResult {
  clearedIconEntries: number;
  beforeAppBytes: number;
  afterAppBytes: number;
}

export interface OpenWithApp {
  name: string;
  appPath: string;
  bundleId?: string;
}

export interface GitRepoStatus {
  isRepo: boolean;
  branch: string;
  dirtyCount: number;
  repoRoot?: string;
}

export interface ProjectScript {
  name: string;
  command: string;
}

export interface ProjectInfo {
  kind: 'node' | 'rust' | 'python' | 'swift' | 'go' | 'flutter' | 'docker' | 'make';
  label: string;
  name: string;
  scripts: ProjectScript[];
}

export interface CommandOutputChunk {
  runId: string;
  stream: 'stdout' | 'stderr' | 'system';
  data: string;
}

export interface CommandExitEvent {
  runId: string;
  code: number | null;
}

export type SortField = 'name' | 'modifiedAt' | 'size' | 'kindLabel';
export type SortDirection = 'asc' | 'desc';
export type ViewMode = 'list' | 'grid' | 'columns';
export type ThemeMode = 'system' | 'dark' | 'light';

export interface FilesAPI {
  getEnvironment: () => Promise<AppEnvironment>;
  listDirectory: (dirPath: string, showHidden: boolean) => Promise<DirectoryListing>;
  getFolderSizes: (folderPaths: string[]) => Promise<Record<string, number>>;
  getGitStatus: (dirPath: string) => Promise<GitRepoStatus | null>;
  getProjectInfo: (dirPath: string) => Promise<ProjectInfo | null>;
  getFileHash: (filePath: string) => Promise<string>;
  runShellCommand: (cwd: string, command: string) => Promise<{ runId: string }>;
  killShellCommand: (runId: string) => Promise<void>;
  onCommandOutput: (cb: (chunk: CommandOutputChunk) => void) => () => void;
  onCommandExit: (cb: (event: CommandExitEvent) => void) => () => void;
  getOpenWithApps: (targetPath: string, category: FileCategory, isDirectory: boolean) => Promise<OpenWithApp[]>;
  openWithApp: (targetPath: string, appPath: string) => Promise<void>;
  getFileIcon: (targetPath: string, isDirectory: boolean, extension: string) => Promise<string | null>;
  getVolumes: () => Promise<VolumeInfo[]>;
  getFilePreview: (filePath: string) => Promise<FilePreviewData>;
  analyzeFolderSize: (dirPath: string, maxDepth?: number) => Promise<FolderSizeReport>;
  scanStorageCleanup: () => Promise<CleanupScanReport>;
  scanDuplicates: (rootPath: string) => Promise<DuplicateScanReport>;
  cleanItems: (paths: string[], permanent?: boolean) => Promise<{ freedBytes: number; cleaned: number; failed: string[] }>;
  emptyTrash: () => Promise<{ freedBytes: number }>;
  getSystemMemory: () => Promise<SystemMemoryReport>;
  reclaimAppMemory: () => Promise<MemoryReclaimResult>;
  terminateProcess: (pid: number) => Promise<boolean>;
  quickLook: (filePath: string) => Promise<void>;
  openPath: (targetPath: string) => Promise<string>;
  revealInFinder: (targetPath: string) => Promise<void>;
  createFolder: (parentPath: string, name: string) => Promise<FileEntry>;
  createFile: (parentPath: string, name: string) => Promise<FileEntry>;
  renameItem: (oldPath: string, newName: string) => Promise<FileEntry>;
  batchRename: (operations: BatchRenameOperation[]) => Promise<BatchRenameResult>;
  copyItems: (sources: string[], destinationDir: string) => Promise<string[]>;
  moveItems: (sources: string[], destinationDir: string) => Promise<string[]>;
  duplicateItems: (paths: string[]) => Promise<string[]>;
  trashItems: (paths: string[]) => Promise<void>;
  copyToClipboard: (text: string) => Promise<void>;
  searchInDirectory: (rootPath: string, query: string, showHidden: boolean) => Promise<FileEntry[]>;
  openTerminalAt: (dirPath: string) => Promise<void>;
  getSystemTheme: () => Promise<'dark' | 'light'>;
  getSystemAccent: () => Promise<string>;
  setThemeSource: (mode: ThemeMode) => Promise<void>;
  checkForUpdates: () => Promise<UpdateInfo>;
  downloadAndOpenUpdate: (downloadUrl: string, assetName: string) => Promise<{ savedPath: string }>;
  openExternalUrl: (url: string) => Promise<void>;
  onSystemThemeChange: (cb: (theme: 'dark' | 'light') => void) => () => void;
  onSystemAccentChange: (cb: (hex: string) => void) => () => void;
  onUpdateDownloadProgress: (cb: (progress: UpdateDownloadProgress) => void) => () => void;
  onMenuCheckUpdates: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    filesAPI: FilesAPI;
  }
}

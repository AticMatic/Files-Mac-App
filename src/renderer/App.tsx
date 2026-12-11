import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Columns2,
  Columns3,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus,
  Files as FilesIcon,
  FolderInput,
  FolderOpen,
  FolderPlus,
  FolderSearch,
  GitBranch,
  Hash,
  LayoutGrid,
  Link2,
  List,
  Moon,
  Package,
  PanelRight,
  Pencil,
  PieChart,
  Pin,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  Terminal,
  Trash2,
  Type as TypeIcon,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AppEnvironment,
  BatchRenameOperation,
  DirectoryListing,
  FileEntry,
  FolderSizeReport,
  GitRepoStatus,
  OpenWithApp,
  ProjectInfo,
  SortField,
  UpdateDownloadProgress,
  UpdateInfo,
  ViewMode,
  VolumeInfo,
} from '../shared/types';
import { formatBytes, getFolderTitle, sortEntries } from './utils/format';
import { Sidebar } from './components/Sidebar';
import { FilePane, type PaneState } from './components/FilePane';
import { InspectorPanel } from './components/InspectorPanel';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette';
import { BatchRenameModal } from './components/BatchRenameModal';
import { FolderSizeModal } from './components/FolderSizeModal';
import { CleanupMemoryView } from './components/CleanupMemoryView';
import { SettingsModal } from './components/SettingsModal';
import { TransferModal, type TransferMode } from './components/TransferModal';
import { CommandDrawer, type DrawerLine } from './components/CommandDrawer';
import { UpdateModal } from './components/UpdateModal';
import {
  ACCENT_PRESETS,
  loadPreferences,
  savePreferences,
  type UserPreferences,
} from './types/preferences';

interface TabState {
  id: string;
  primary: PaneState;
  secondary: PaneState | null;
  activePane: 'primary' | 'secondary';
}

interface ContextMenuState {
  x: number;
  y: number;
  entry: FileEntry | null;
  paneKey: 'primary' | 'secondary';
}

interface ClipboardState {
  mode: 'copy' | 'cut';
  paths: string[];
}

let idCounter = 1;
const nextId = (prefix: string) => `${prefix}_${idCounter++}`;

function createPane(initialPath: string, viewMode: ViewMode = 'list'): PaneState {
  return {
    id: nextId('pane'),
    path: initialPath,
    history: [initialPath],
    historyIndex: 0,
    selectedPaths: [],
    viewMode,
    sortField: 'name',
    sortDirection: 'asc',
    filter: '',
  };
}

function createTab(initialPath: string): TabState {
  return {
    id: nextId('tab'),
    primary: createPane(initialPath),
    secondary: null,
    activePane: 'primary',
  };
}

export const App: React.FC = () => {
  const [env, setEnv] = useState<AppEnvironment | null>(null);
  const [volumes, setVolumes] = useState<VolumeInfo[]>([]);
  const [tabs, setTabs] = useState<TabState[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>('');
  const [listings, setListings] = useState<Record<string, DirectoryListing>>({});
  const [loadingPanes, setLoadingPanes] = useState<Record<string, boolean>>({});
  const [paneErrors, setPaneErrors] = useState<Record<string, string | null>>({});

  const [showHidden, setShowHidden] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [autoRevealInspector, setAutoRevealInspector] = useState(false);
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [systemTheme, setSystemTheme] = useState<'dark' | 'light'>('dark');
  const [systemAccent, setSystemAccent] = useState<string>('#007aff');
  const [folderSizes, setFolderSizes] = useState<Record<string, number>>({});
  const [gitStatus, setGitStatus] = useState<GitRepoStatus | null>(null);
  const [projectInfo, setProjectInfo] = useState<ProjectInfo | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerLines, setDrawerLines] = useState<DrawerLine[]>([]);
  const [runningRunId, setRunningRunId] = useState<string | null>(null);
  const [lastExitCode, setLastExitCode] = useState<number | null>(null);
  const [contextOpenWithApps, setContextOpenWithApps] = useState<OpenWithApp[]>([]);
  const [deepSearchMode, setDeepSearchMode] = useState(false);
  const [deepSearchResults, setDeepSearchResults] = useState<FileEntry[] | null>(null);
  const [deepSearchLoading, setDeepSearchLoading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateDownloading, setUpdateDownloading] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<UpdateDownloadProgress | null>(null);
  const [pinnedPaths, setPinnedPaths] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('files:pinned') || '[]');
    } catch {
      return [];
    }
  });
  const [recentPaths, setRecentPaths] = useState<string[]>([]);
  const [recentDestinations, setRecentDestinations] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('files:recentDestinations') || '[]');
    } catch {
      return [];
    }
  });
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null);
  const [transferModal, setTransferModal] = useState<{
    mode: TransferMode;
    entries: FileEntry[];
  } | null>(null);
  const [lastMoveUndo, setLastMoveUndo] = useState<{
    movedPaths: string[];
    originDir: string;
  } | null>(null);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [utilityOpen, setUtilityOpen] = useState(false);
  const [goToOpen, setGoToOpen] = useState(false);
  const [goToDraft, setGoToDraft] = useState('');
  const [batchRenameOpen, setBatchRenameOpen] = useState(false);
  const [folderSizeTarget, setFolderSizeTarget] = useState<string | null>(null);
  const [folderSizeReport, setFolderSizeReport] = useState<FolderSizeReport | null>(null);
  const [folderSizeLoading, setFolderSizeLoading] = useState(false);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [typeahead, setTypeahead] = useState<string>('');
  const goToInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const typeaheadTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const ms = toast.startsWith('Moved ') ? 4500 : 2400;
    const t = setTimeout(() => setToast(null), ms);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (goToOpen) {
      setTimeout(() => {
        goToInputRef.current?.focus();
        goToInputRef.current?.select();
      }, 0);
    }
  }, [goToOpen]);

  // Theme & System Accent sync (adopts machine settings by default unless manually overridden)
  useEffect(() => {
    window.filesAPI.getSystemTheme().then(setSystemTheme);
    window.filesAPI.getSystemAccent().then(setSystemAccent);
    const unsubTheme = window.filesAPI.onSystemThemeChange(setSystemTheme);
    const unsubAccent = window.filesAPI.onSystemAccentChange(setSystemAccent);
    return () => {
      unsubTheme();
      unsubAccent();
    };
  }, []);

  const resolvedTheme = preferences.theme === 'system' ? systemTheme : preferences.theme;

  useEffect(() => {
    savePreferences(preferences);
    window.filesAPI.setThemeSource(preferences.theme);

    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.animations = preferences.enableAnimations ? 'on' : 'off';

    if (preferences.accent === 'system') {
      root.style.setProperty('--accent', systemAccent);
      root.style.setProperty('--bg-selected', systemAccent);
    } else {
      const accent = ACCENT_PRESETS[preferences.accent] || ACCENT_PRESETS.blue;
      root.style.setProperty('--accent', resolvedTheme === 'dark' ? accent.dark : accent.light);
      root.style.setProperty(
        '--bg-selected',
        resolvedTheme === 'dark' ? accent.selectedDark : accent.selectedLight
      );
    }

    const rowHeightMap = {
      compact: '24px',
      comfortable: '28px',
      spacious: '34px',
      xl: '40px',
      '2xl': '48px',
    } as const;
    root.style.setProperty('--row-height', rowHeightMap[preferences.rowDensity] || '28px');

    const sidebarWidthMap = {
      compact: '190px',
      default: '216px',
      wide: '248px',
      xl: '282px',
      '2xl': '320px',
    } as const;
    root.style.setProperty('--sidebar-width', sidebarWidthMap[preferences.sidebarWidth] || '216px');

    const gridMinColMap = {
      small: '96px',
      medium: '114px',
      large: '142px',
      xl: '166px',
      '2xl': '196px',
    } as const;
    const gridThumbHMap = {
      small: '46px',
      medium: '62px',
      large: '82px',
      xl: '100px',
      '2xl': '120px',
    } as const;
    root.style.setProperty('--grid-min-col', gridMinColMap[preferences.gridSize] || '114px');
    root.style.setProperty('--grid-thumb-h', gridThumbHMap[preferences.gridSize] || '62px');
    root.style.setProperty('--font-size-base', `${preferences.fontSize}px`);
  }, [preferences, resolvedTheme, systemAccent]);

  useEffect(() => {
    localStorage.setItem('files:pinned', JSON.stringify(pinnedPaths));
  }, [pinnedPaths]);

  useEffect(() => {
    localStorage.setItem('files:recentDestinations', JSON.stringify(recentDestinations));
  }, [recentDestinations]);

  const handleCheckForUpdates = useCallback(async (openModal: boolean) => {
    if (openModal) {
      setSettingsOpen(false);
      setUpdateModalOpen(true);
    }
    setUpdateChecking(true);
    setUpdateError(null);
    try {
      const info = await window.filesAPI.checkForUpdates();
      setUpdateInfo(info);
    } catch (err) {
      if (openModal) {
        const raw = err instanceof Error ? err.message : 'Unable to reach GitHub';
        setUpdateError(raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, ''));
      }
    } finally {
      setUpdateChecking(false);
    }
  }, []);

  const handleDownloadUpdate = useCallback(async () => {
    if (!updateInfo?.downloadUrl || !updateInfo.assetName || updateDownloading) return;
    setUpdateDownloading(true);
    setUpdateProgress({ percent: 0, receivedBytes: 0, totalBytes: updateInfo.assetSize });
    try {
      await window.filesAPI.downloadAndOpenUpdate(updateInfo.downloadUrl, updateInfo.assetName);
      showToast(`Downloaded ${updateInfo.assetName} — installer opened`);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setUpdateDownloading(false);
    }
  }, [updateInfo, updateDownloading, showToast]);

  // Silent startup update check + menu bar listener + download progress listener
  useEffect(() => {
    const unsubProgress = window.filesAPI.onUpdateDownloadProgress(setUpdateProgress);
    const unsubMenu = window.filesAPI.onMenuCheckUpdates(() => handleCheckForUpdates(true));
    let timer: number | null = null;
    if (preferences.autoCheckUpdates) {
      timer = window.setTimeout(() => {
        handleCheckForUpdates(false);
      }, 4000);
    }
    return () => {
      unsubProgress();
      unsubMenu();
      if (timer) window.clearTimeout(timer);
    };
  }, [preferences.autoCheckUpdates, handleCheckForUpdates]);

  // Initial boot
  useEffect(() => {
    window.filesAPI.getEnvironment().then((environment) => {
      setEnv(environment);
      const firstTab = createTab(environment.homeDir);
      setTabs([firstTab]);
      setActiveTabId(firstTab.id);
    });
    window.filesAPI.getVolumes().then(setVolumes);
  }, []);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0] || null,
    [tabs, activeTabId]
  );

  const activePaneKey: 'primary' | 'secondary' =
    activeTab && activeTab.activePane === 'secondary' && activeTab.secondary
      ? 'secondary'
      : 'primary';

  const activePane: PaneState | null = useMemo(() => {
    if (!activeTab) return null;
    return activePaneKey === 'secondary' && activeTab.secondary
      ? activeTab.secondary
      : activeTab.primary;
  }, [activeTab, activePaneKey]);

  const loadPaneDirectory = useCallback(
    async (paneId: string, dirPath: string, hidden: boolean) => {
      setLoadingPanes((prev) => ({ ...prev, [paneId]: true }));
      setPaneErrors((prev) => ({ ...prev, [paneId]: null }));
      try {
        const listing = await window.filesAPI.listDirectory(dirPath, hidden);
        setListings((prev) => ({ ...prev, [paneId]: listing }));

        // Asynchronously compute live folder sizes without blocking directory render
        if (preferences.calculateFolderSizes) {
          const subFolders = listing.entries.filter((e) => e.isDirectory).map((e) => e.path);
          if (subFolders.length > 0) {
            window.filesAPI
              .getFolderSizes(subFolders)
              .then((sizes) => {
                setFolderSizes((prev) => ({ ...prev, ...sizes }));
              })
              .catch(() => {
                // ignore
              });
          }
        }
      } catch (err) {
        setPaneErrors((prev) => ({
          ...prev,
          [paneId]: err instanceof Error ? err.message : String(err),
        }));
      } finally {
        setLoadingPanes((prev) => ({ ...prev, [paneId]: false }));
      }
    },
    [preferences.calculateFolderSizes]
  );

  // Detect Git repository & Developer Project info for active folder
  useEffect(() => {
    if (!activePane || utilityOpen) {
      setGitStatus(null);
      setProjectInfo(null);
      return;
    }
    let cancelled = false;
    window.filesAPI
      .getGitStatus(activePane.path)
      .then((status) => {
        if (!cancelled) setGitStatus(status);
      })
      .catch(() => {
        if (!cancelled) setGitStatus(null);
      });
    window.filesAPI
      .getProjectInfo(activePane.path)
      .then((info) => {
        if (!cancelled) setProjectInfo(info);
      })
      .catch(() => {
        if (!cancelled) setProjectInfo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activePane?.path, utilityOpen]);

  // Subscribe to streaming output from integrated Quick Command Drawer
  useEffect(() => {
    const unsubOut = window.filesAPI.onCommandOutput((chunk) => {
      setDrawerLines((prev) =>
        [...prev, { id: Date.now() + Math.random(), stream: chunk.stream, text: chunk.data }].slice(-400)
      );
    });
    const unsubExit = window.filesAPI.onCommandExit((ev) => {
      setRunningRunId((cur) => (cur === ev.runId ? null : cur));
      setLastExitCode(ev.code);
    });
    return () => {
      unsubOut();
      unsubExit();
    };
  }, []);

  const handleRunDrawerCommand = useCallback(
    async (command: string) => {
      if (!activePane) return;
      if (runningRunId) {
        await window.filesAPI.killShellCommand(runningRunId);
      }
      setDrawerOpen(true);
      setLastExitCode(null);
      setDrawerLines((prev) => [
        ...prev,
        {
          id: Date.now() + Math.random(),
          stream: 'system',
          text: `\n$ ${command}\n`,
        },
      ]);
      try {
        const { runId } = await window.filesAPI.runShellCommand(activePane.path, command);
        setRunningRunId(runId);
      } catch (err) {
        setDrawerLines((prev) => [
          ...prev,
          {
            id: Date.now() + Math.random(),
            stream: 'stderr',
            text: `${err instanceof Error ? err.message : String(err)}\n`,
          },
        ]);
      }
    },
    [activePane, runningRunId]
  );

  const handleCopySha256 = useCallback(
    async (filePath: string) => {
      try {
        showToast('Computing SHA-256…');
        const hash = await window.filesAPI.getFileHash(filePath);
        await window.filesAPI.copyToClipboard(hash);
        showToast(`Copied SHA-256: ${hash.slice(0, 12)}…`);
      } catch {
        showToast('Unable to compute SHA-256');
      }
    },
    [showToast]
  );

  // Load Smart Open With apps when context menu opens on an item
  useEffect(() => {
    if (!contextMenu?.entry) {
      setContextOpenWithApps([]);
      return;
    }
    let cancelled = false;
    const entry = contextMenu.entry;
    window.filesAPI
      .getOpenWithApps(entry.path, entry.category, entry.isDirectory)
      .then((apps) => {
        if (!cancelled) setContextOpenWithApps(apps);
      })
      .catch(() => {
        if (!cancelled) setContextOpenWithApps([]);
      });
    return () => {
      cancelled = true;
    };
  }, [contextMenu?.entry?.path]);

  // Deep recursive search across subfolders when Deep Search is enabled
  useEffect(() => {
    const query = activePane?.filter.trim() || '';
    if (!deepSearchMode || !activePane || query.length === 0) {
      setDeepSearchResults(null);
      setDeepSearchLoading(false);
      return;
    }
    let cancelled = false;
    setDeepSearchLoading(true);
    const timer = setTimeout(() => {
      window.filesAPI
        .searchInDirectory(activePane.path, query, showHidden)
        .then((res) => {
          if (!cancelled) setDeepSearchResults(res);
        })
        .catch(() => {
          if (!cancelled) setDeepSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setDeepSearchLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [deepSearchMode, activePane?.path, activePane?.filter, showHidden]);

  useEffect(() => {
    if (!activeTab) return;
    loadPaneDirectory(activeTab.primary.id, activeTab.primary.path, showHidden);
    if (activeTab.secondary) {
      loadPaneDirectory(activeTab.secondary.id, activeTab.secondary.path, showHidden);
    }
  }, [
    activeTab?.id,
    activeTab?.primary.id,
    activeTab?.primary.path,
    activeTab?.secondary?.id,
    activeTab?.secondary?.path,
    showHidden,
    loadPaneDirectory,
  ]);

  const updatePane = useCallback(
    (paneKey: 'primary' | 'secondary', updater: (pane: PaneState) => PaneState) => {
      setTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== activeTabId) return tab;
          if (paneKey === 'primary') {
            return { ...tab, primary: updater(tab.primary) };
          }
          if (!tab.secondary) return tab;
          return { ...tab, secondary: updater(tab.secondary) };
        })
      );
    },
    [activeTabId]
  );

  const navigatePane = useCallback(
    (paneKey: 'primary' | 'secondary', targetPath: string) => {
      setRenamingPath(null);
      updatePane(paneKey, (pane) => {
        if (pane.path === targetPath) return pane;
        const nextHistory = pane.history.slice(0, pane.historyIndex + 1);
        nextHistory.push(targetPath);
        return {
          ...pane,
          path: targetPath,
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
          selectedPaths: [],
          filter: '',
        };
      });
      setRecentPaths((prev) => [targetPath, ...prev.filter((p) => p !== targetPath)].slice(0, 10));
    },
    [updatePane]
  );

  const navigateActive = useCallback(
    (targetPath: string) => {
      setUtilityOpen(false);
      navigatePane(activePaneKey, targetPath);
    },
    [activePaneKey, navigatePane]
  );

  const trimRendererCaches = useCallback(() => {
    if (!activeTab) return;
    const activeIds = new Set<string>([activeTab.primary.id]);
    if (activeTab.secondary) activeIds.add(activeTab.secondary.id);
    setListings((prev) => {
      const next: Record<string, DirectoryListing> = {};
      for (const id of activeIds) {
        if (prev[id]) next[id] = prev[id];
      }
      return next;
    });
  }, [activeTab]);

  const refreshVisiblePanes = useCallback(() => {
    if (!activeTab) return;
    loadPaneDirectory(activeTab.primary.id, activeTab.primary.path, showHidden);
    if (activeTab.secondary) {
      loadPaneDirectory(activeTab.secondary.id, activeTab.secondary.path, showHidden);
    }
  }, [activeTab, showHidden, loadPaneDirectory]);

  const toggleSplitView = useCallback(() => {
    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== activeTabId) return tab;
        if (tab.secondary) {
          return { ...tab, secondary: null, activePane: 'primary' };
        }
        return {
          ...tab,
          secondary: createPane(tab.primary.path, tab.primary.viewMode),
          activePane: 'secondary',
        };
      })
    );
  }, [activeTabId]);

  const handleNewTab = useCallback(
    (pathOverride?: string) => {
      const startPath = pathOverride || activePane?.path || env?.homeDir || '/';
      const tab = createTab(startPath);
      setTabs((prev) => [...prev, tab]);
      setActiveTabId(tab.id);
    },
    [activePane?.path, env?.homeDir]
  );

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        if (prev.length <= 1) return prev;
        const idx = prev.findIndex((t) => t.id === tabId);
        const next = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId) {
          const fallback = next[Math.max(0, idx - 1)] || next[0];
          setActiveTabId(fallback.id);
        }
        return next;
      });
    },
    [activeTabId]
  );

  const activeListing = activePane ? listings[activePane.id] || null : null;

  const activeSortedEntries = useMemo(() => {
    if (!activePane) return [];
    const showingDeep = deepSearchMode && activePane.filter.trim().length > 0;
    const source = showingDeep ? deepSearchResults || [] : activeListing?.entries || [];
    const q = activePane.filter.trim().toLowerCase();
    const filtered =
      !showingDeep && q ? source.filter((e) => e.name.toLowerCase().includes(q)) : source;
    return sortEntries(filtered, activePane.sortField, activePane.sortDirection, preferences.foldersFirst);
  }, [activePane, activeListing, deepSearchMode, deepSearchResults, preferences.foldersFirst]);

  const selectedEntries = useMemo(() => {
    if (!activePane) return [];
    const set = new Set(activePane.selectedPaths);
    const showingDeep = deepSearchMode && activePane.filter.trim().length > 0;
    const source = showingDeep ? deepSearchResults || [] : activeListing?.entries || [];
    return source.filter((e) => set.has(e.path));
  }, [activePane, activeListing, deepSearchMode, deepSearchResults]);

  // Debounce auto-reveal Inspector when unpinned so double-clicking a folder never flashes the panel
  useEffect(() => {
    if (showInspector) {
      setAutoRevealInspector(false);
      return;
    }
    if (selectedEntries.length === 0) {
      setAutoRevealInspector(false);
      return;
    }
    if (autoRevealInspector) return;
    const timer = window.setTimeout(() => {
      setAutoRevealInspector(true);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [showInspector, selectedEntries.length, activePane?.path, autoRevealInspector]);

  const handleOpenEntry = useCallback(
    (paneKey: 'primary' | 'secondary', entry: FileEntry) => {
      if (entry.isDirectory && entry.category !== 'app') {
        navigatePane(paneKey, entry.path);
      } else {
        window.filesAPI.openPath(entry.path);
      }
    },
    [navigatePane]
  );

  const handleCreateFolder = useCallback(
    async (paneKey: 'primary' | 'secondary', dirPath: string) => {
      try {
        const created = await window.filesAPI.createFolder(dirPath, 'Untitled Folder');
        refreshVisiblePanes();
        updatePane(paneKey, (p) => ({ ...p, selectedPaths: [created.path] }));
        setTimeout(() => setRenamingPath(created.path), 60);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to create folder');
      }
    },
    [refreshVisiblePanes, updatePane, showToast]
  );

  const handleCreateFile = useCallback(
    async (paneKey: 'primary' | 'secondary', dirPath: string) => {
      try {
        const created = await window.filesAPI.createFile(dirPath, 'untitled.txt');
        refreshVisiblePanes();
        updatePane(paneKey, (p) => ({ ...p, selectedPaths: [created.path] }));
        setTimeout(() => setRenamingPath(created.path), 60);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to create file');
      }
    },
    [refreshVisiblePanes, updatePane, showToast]
  );

  const handleCommitRename = useCallback(
    async (oldPath: string, newName: string) => {
      setRenamingPath(null);
      try {
        const updated = await window.filesAPI.renameItem(oldPath, newName);
        updatePane(activePaneKey, (p) => ({ ...p, selectedPaths: [updated.path] }));
        refreshVisiblePanes();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Rename failed');
      }
    },
    [activePaneKey, updatePane, refreshVisiblePanes, showToast]
  );

  const handleTrashSelected = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      try {
        await window.filesAPI.trashItems(paths);
        updatePane(activePaneKey, (p) => ({ ...p, selectedPaths: [] }));
        refreshVisiblePanes();
        showToast(`Moved ${paths.length} item${paths.length > 1 ? 's' : ''} to Trash`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to move to Trash');
      }
    },
    [activePaneKey, updatePane, refreshVisiblePanes, showToast]
  );

  const recordDestination = useCallback((destDir: string) => {
    setRecentDestinations((prev) => [destDir, ...prev.filter((d) => d !== destDir)].slice(0, 8));
  }, []);

  const handlePaste = useCallback(
    async (destDir: string, forceMode?: 'copy' | 'move') => {
      if (!clipboard || clipboard.paths.length === 0) return;
      const effectiveMode = forceMode ?? (clipboard.mode === 'cut' ? 'move' : 'copy');
      try {
        if (effectiveMode === 'copy') {
          await window.filesAPI.copyItems(clipboard.paths, destDir);
          showToast(
            `Copied ${clipboard.paths.length} item${clipboard.paths.length > 1 ? 's' : ''} to ${getFolderTitle(destDir)}`
          );
        } else {
          const originDir = clipboard.paths[0].slice(0, clipboard.paths[0].lastIndexOf('/')) || '/';
          const moved = await window.filesAPI.moveItems(clipboard.paths, destDir);
          setLastMoveUndo(moved.length > 0 ? { movedPaths: moved, originDir } : null);
          showToast(
            `Moved ${moved.length} item${moved.length > 1 ? 's' : ''} to ${getFolderTitle(destDir)}`
          );
          setClipboard(null);
        }
        recordDestination(destDir);
        refreshVisiblePanes();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Transfer failed');
      }
    },
    [clipboard, recordDestination, refreshVisiblePanes, showToast]
  );

  const handleExecuteTransfer = useCallback(
    async (mode: TransferMode, destDir: string) => {
      const sourceEntries = transferModal?.entries || selectedEntries;
      const sources = sourceEntries.map((e) => e.path);
      if (sources.length === 0) return;
      try {
        if (mode === 'copy') {
          await window.filesAPI.copyItems(sources, destDir);
          showToast(
            `Copied ${sources.length} item${sources.length > 1 ? 's' : ''} to ${getFolderTitle(destDir)}`
          );
        } else {
          const originDir = sources[0].slice(0, sources[0].lastIndexOf('/')) || '/';
          const moved = await window.filesAPI.moveItems(sources, destDir);
          setLastMoveUndo(moved.length > 0 ? { movedPaths: moved, originDir } : null);
          updatePane(activePaneKey, (p) => ({ ...p, selectedPaths: [] }));
          showToast(
            `Moved ${moved.length} item${moved.length > 1 ? 's' : ''} to ${getFolderTitle(destDir)}`
          );
        }
        recordDestination(destDir);
        refreshVisiblePanes();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Transfer failed');
      }
    },
    [transferModal, selectedEntries, activePaneKey, updatePane, recordDestination, refreshVisiblePanes, showToast]
  );

  const handleUndoLastMove = useCallback(async () => {
    if (!lastMoveUndo) return;
    try {
      await window.filesAPI.moveItems(lastMoveUndo.movedPaths, lastMoveUndo.originDir);
      showToast(`Moved items back to ${getFolderTitle(lastMoveUndo.originDir)}`);
      setLastMoveUndo(null);
      refreshVisiblePanes();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Undo move failed');
    }
  }, [lastMoveUndo, refreshVisiblePanes, showToast]);

  const handleDuplicate = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      try {
        await window.filesAPI.duplicateItems(paths);
        refreshVisiblePanes();
        showToast(`Duplicated ${paths.length} item${paths.length > 1 ? 's' : ''}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Duplicate failed');
      }
    },
    [refreshVisiblePanes, showToast]
  );

  const handleDropFiles = useCallback(
    async (sourcePaths: string[], destDir: string, isCopy: boolean) => {
      try {
        if (isCopy) {
          await window.filesAPI.copyItems(sourcePaths, destDir);
          showToast(`Copied ${sourcePaths.length} item${sourcePaths.length > 1 ? 's' : ''} to ${getFolderTitle(destDir)}`);
        } else {
          const originDir = sourcePaths[0].slice(0, sourcePaths[0].lastIndexOf('/')) || '/';
          const moved = await window.filesAPI.moveItems(sourcePaths, destDir);
          setLastMoveUndo(moved.length > 0 ? { movedPaths: moved, originDir } : null);
          showToast(`Moved ${moved.length} item${moved.length > 1 ? 's' : ''} to ${getFolderTitle(destDir)}`);
        }
        recordDestination(destDir);
        refreshVisiblePanes();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'File transfer failed');
      }
    },
    [recordDestination, refreshVisiblePanes, showToast]
  );

  const handleAnalyzeFolder = useCallback(async (dirPath: string) => {
    setFolderSizeTarget(dirPath);
    setFolderSizeReport(null);
    setFolderSizeLoading(true);
    try {
      const report = await window.filesAPI.analyzeFolderSize(dirPath);
      setFolderSizeReport(report);
    } catch {
      setFolderSizeReport(null);
    } finally {
      setFolderSizeLoading(false);
    }
  }, []);

  const handleBatchRenameApply = useCallback(
    async (operations: BatchRenameOperation[]) => {
      const result = await window.filesAPI.batchRename(operations);
      refreshVisiblePanes();
      if (result.failed.length > 0) {
        showToast(`Renamed ${result.succeeded.length}, ${result.failed.length} failed`);
      } else {
        showToast(`Renamed ${result.succeeded.length} items`);
      }
    },
    [refreshVisiblePanes, showToast]
  );

  const handleCopyPath = useCallback(
    (text: string) => {
      window.filesAPI.copyToClipboard(text);
      showToast('Copied path');
    },
    [showToast]
  );

  const togglePin = useCallback((dirPath: string) => {
    setPinnedPaths((prev) =>
      prev.includes(dirPath) ? prev.filter((p) => p !== dirPath) : [...prev, dirPath]
    );
  }, []);

  // Dismiss context menu on any outside mousedown (capture phase), Escape, blur, or navigation
  useEffect(() => {
    if (!contextMenu) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('.context-menu')) return;
      setContextMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    const onBlur = () => setContextMenu(null);
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [contextMenu]);

  // Also dismiss context menu immediately whenever active folder, tab, or utility view changes
  useEffect(() => {
    setContextMenu(null);
  }, [activePane?.path, activeTabId, utilityOpen]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      const meta = e.metaKey || e.ctrlKey;

      if (meta && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (utilityOpen) setUtilityOpen(false);
        if (e.shiftKey) setDeepSearchMode(true);
        setTimeout(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }, 0);
        return;
      }

      if (meta && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        if (utilityOpen) setUtilityOpen(false);
        setDrawerOpen((v) => !v);
        return;
      }

      if (meta && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      if (meta && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((v) => !v);
        return;
      }

      if (
        paletteOpen ||
        settingsOpen ||
        updateModalOpen ||
        transferModal ||
        goToOpen ||
        batchRenameOpen ||
        folderSizeTarget
      ) {
        if (e.key === 'Escape') {
          setPaletteOpen(false);
          setSettingsOpen(false);
          setUpdateModalOpen(false);
          setTransferModal(null);
          setGoToOpen(false);
          setBatchRenameOpen(false);
          setFolderSizeTarget(null);
        }
        return;
      }

      if (inInput) return;
      if (!activeTab || !activePane) return;

      if (meta && e.key === '\\') {
        e.preventDefault();
        toggleSplitView();
      } else if (meta && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setShowInspector((v) => !v);
      } else if (meta && e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleNewTab();
      } else if (meta && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        handleCloseTab(activeTab.id);
      } else if ((meta && e.key.toLowerCase() === 'l') || (meta && e.shiftKey && e.key.toLowerCase() === 'g')) {
        e.preventDefault();
        setGoToDraft(activePane.path);
        setGoToOpen(true);
      } else if (meta && e.shiftKey && e.key === '.') {
        e.preventDefault();
        setShowHidden((v) => !v);
      } else if (meta && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleCreateFolder(activePaneKey, activePane.path);
      } else if (meta && e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleCreateFile(activePaneKey, activePane.path);
      } else if (meta && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        if (selectedEntries.length > 0) setBatchRenameOpen(true);
      } else if (meta && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        refreshVisiblePanes();
      } else if (meta && e.key === '[') {
        e.preventDefault();
        if (activePane.historyIndex > 0) {
          updatePane(activePaneKey, (p) => {
            const idx = p.historyIndex - 1;
            return { ...p, historyIndex: idx, path: p.history[idx], selectedPaths: [] };
          });
        }
      } else if (meta && e.key === ']') {
        e.preventDefault();
        if (activePane.historyIndex < activePane.history.length - 1) {
          updatePane(activePaneKey, (p) => {
            const idx = p.historyIndex + 1;
            return { ...p, historyIndex: idx, path: p.history[idx], selectedPaths: [] };
          });
        }
      } else if (meta && e.key === 'ArrowUp') {
        e.preventDefault();
        if (activeListing?.parentPath) navigatePane(activePaneKey, activeListing.parentPath);
      } else if (meta && e.key === 'ArrowDown') {
        e.preventDefault();
        if (selectedEntries.length === 1) handleOpenEntry(activePaneKey, selectedEntries[0]);
      } else if (meta && e.key === '1') {
        e.preventDefault();
        updatePane(activePaneKey, (p) => ({ ...p, viewMode: 'list' }));
      } else if (meta && e.key === '2') {
        e.preventDefault();
        updatePane(activePaneKey, (p) => ({ ...p, viewMode: 'grid' }));
      } else if (meta && e.key === '3') {
        e.preventDefault();
        updatePane(activePaneKey, (p) => ({ ...p, viewMode: 'columns' }));
      } else if (meta && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        updatePane(activePaneKey, (p) => ({
          ...p,
          selectedPaths: activeSortedEntries.map((item) => item.path),
        }));
      } else if (meta && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        if (selectedEntries.length > 0) {
          setTransferModal({ mode: 'move', entries: selectedEntries });
        }
      } else if (meta && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        if (selectedEntries.length > 0) {
          setTransferModal({ mode: 'copy', entries: selectedEntries });
        }
      } else if (meta && e.key.toLowerCase() === 'c') {
        if (activePane.selectedPaths.length > 0) {
          e.preventDefault();
          setClipboard({ mode: 'copy', paths: activePane.selectedPaths });
          showToast(`Copied ${activePane.selectedPaths.length} item${activePane.selectedPaths.length > 1 ? 's' : ''}`);
        }
      } else if (meta && e.key.toLowerCase() === 'x') {
        if (activePane.selectedPaths.length > 0) {
          e.preventDefault();
          setClipboard({ mode: 'cut', paths: activePane.selectedPaths });
          showToast(`Cut ${activePane.selectedPaths.length} item${activePane.selectedPaths.length > 1 ? 's' : ''}`);
        }
      } else if (meta && e.altKey && e.key.toLowerCase() === 'v') {
        // Native macOS Finder "Move Item Here" (⌘⌥V)
        if (clipboard) {
          e.preventDefault();
          handlePaste(activePane.path, 'move');
        }
      } else if (meta && e.key.toLowerCase() === 'v') {
        if (clipboard) {
          e.preventDefault();
          handlePaste(activePane.path);
        }
      } else if (meta && e.key.toLowerCase() === 'd') {
        if (activePane.selectedPaths.length > 0) {
          e.preventDefault();
          handleDuplicate(activePane.selectedPaths);
        }
      } else if (meta && e.key === 'Backspace') {
        if (activePane.selectedPaths.length > 0) {
          e.preventDefault();
          handleTrashSelected(activePane.selectedPaths);
        }
      } else if (e.key === ' ' && selectedEntries.length === 1) {
        e.preventDefault();
        window.filesAPI.quickLook(selectedEntries[0].path);
      } else if (e.key === 'Enter' && selectedEntries.length === 1) {
        e.preventDefault();
        setRenamingPath(selectedEntries[0].path);
      } else if (e.key === 'Tab' && activeTab.secondary) {
        e.preventDefault();
        setTabs((prev) =>
          prev.map((t) =>
            t.id === activeTab.id
              ? { ...t, activePane: t.activePane === 'primary' ? 'secondary' : 'primary' }
              : t
          )
        );
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (activeSortedEntries.length === 0) return;
        e.preventDefault();
        const currentPath = activePane.selectedPaths[activePane.selectedPaths.length - 1];
        const idx = activeSortedEntries.findIndex((item) => item.path === currentPath);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx =
          idx === -1
            ? e.key === 'ArrowDown'
              ? 0
              : activeSortedEntries.length - 1
            : Math.max(0, Math.min(activeSortedEntries.length - 1, idx + delta));
        updatePane(activePaneKey, (p) => ({
          ...p,
          selectedPaths: [activeSortedEntries[nextIdx].path],
        }));
      } else if (e.key === '/' && !meta && !e.altKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (
        !meta &&
        !e.altKey &&
        !e.ctrlKey &&
        e.key.length === 1 &&
        /[a-zA-Z0-9._-]/.test(e.key)
      ) {
        // Native macOS Finder Type-to-Select (typeahead jump)
        if (activeSortedEntries.length === 0) return;
        e.preventDefault();
        const nextBuffer = (typeahead + e.key).toLowerCase();
        setTypeahead(nextBuffer);
        if (typeaheadTimerRef.current) window.clearTimeout(typeaheadTimerRef.current);
        typeaheadTimerRef.current = window.setTimeout(() => setTypeahead(''), 950);

        const match =
          activeSortedEntries.find((item) => item.name.toLowerCase().startsWith(nextBuffer)) ||
          activeSortedEntries.find((item) => item.name.toLowerCase().includes(nextBuffer));
        if (match) {
          updatePane(activePaneKey, (p) => ({
            ...p,
            selectedPaths: [match.path],
          }));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    activePane,
    activePaneKey,
    activeListing,
    activeSortedEntries,
    selectedEntries,
    utilityOpen,
    typeahead,
    paletteOpen,
    settingsOpen,
    transferModal,
    goToOpen,
    batchRenameOpen,
    folderSizeTarget,
    clipboard,
    toggleSplitView,
    handleNewTab,
    handleCloseTab,
    handleCreateFolder,
    handleCreateFile,
    refreshVisiblePanes,
    updatePane,
    navigatePane,
    handleOpenEntry,
    handlePaste,
    handleDuplicate,
    handleTrashSelected,
    showToast,
  ]);

  const paletteCommands = useMemo<PaletteCommand[]>(() => {
    if (!activeTab || !activePane) return [];
    return [
      {
        id: 'split',
        label: activeTab.secondary ? 'Close Dual-Pane Split View' : 'Open Dual-Pane Split View',
        shortcut: '⌘\\',
        run: toggleSplitView,
      },
      {
        id: 'inspector',
        label: showInspector ? 'Hide Preview Inspector' : 'Show Preview Inspector',
        shortcut: '⌘I',
        run: () => setShowInspector((v) => !v),
      },
      {
        id: 'goto',
        label: 'Go to Folder…',
        shortcut: '⌘⇧G',
        run: () => {
          setGoToDraft(activePane.path);
          setGoToOpen(true);
        },
      },
      {
        id: 'cleanup',
        label: utilityOpen ? 'Return to Files' : 'Open Cleanup & Memory',
        subtitle: 'Free disk space, find duplicates, and inspect macOS RAM',
        run: () => setUtilityOpen((v) => !v),
      },
      {
        id: 'analyze',
        label: 'Analyze Current Folder Size',
        subtitle: activePane.path,
        run: () => handleAnalyzeFolder(activePane.path),
      },
      {
        id: 'move-to',
        label: 'Move Selected To…',
        subtitle: selectedEntries.length > 0 ? `${selectedEntries.length} selected` : 'Select items first',
        shortcut: '⌘⇧M',
        run: () => {
          if (selectedEntries.length > 0) setTransferModal({ mode: 'move', entries: selectedEntries });
          else showToast('Select one or more items first');
        },
      },
      {
        id: 'copy-to',
        label: 'Copy Selected To…',
        subtitle: selectedEntries.length > 0 ? `${selectedEntries.length} selected` : 'Select items first',
        shortcut: '⌘⇧C',
        run: () => {
          if (selectedEntries.length > 0) setTransferModal({ mode: 'copy', entries: selectedEntries });
          else showToast('Select one or more items first');
        },
      },
      {
        id: 'batch-rename',
        label: 'Batch Rename Selected Items',
        subtitle:
          selectedEntries.length > 0 ? `${selectedEntries.length} selected` : 'Select items first',
        shortcut: '⌘⇧R',
        run: () => {
          if (selectedEntries.length > 0) setBatchRenameOpen(true);
          else showToast('Select one or more items first');
        },
      },
      {
        id: 'new-folder',
        label: 'New Folder',
        shortcut: '⌘⇧N',
        run: () => handleCreateFolder(activePaneKey, activePane.path),
      },
      {
        id: 'new-file',
        label: 'New File',
        shortcut: '⌘⌥N',
        run: () => handleCreateFile(activePaneKey, activePane.path),
      },
      {
        id: 'new-tab',
        label: 'New Tab',
        shortcut: '⌘T',
        run: () => handleNewTab(),
      },
      {
        id: 'hidden',
        label: showHidden ? 'Hide Hidden Files' : 'Show Hidden Files',
        shortcut: '⌘⇧.',
        run: () => setShowHidden((v) => !v),
      },
      {
        id: 'pin',
        label: pinnedPaths.includes(activePane.path)
          ? 'Unpin Current Folder'
          : 'Pin Current Folder to Sidebar',
        run: () => togglePin(activePane.path),
      },
      {
        id: 'drawer',
        label: drawerOpen ? 'Hide Integrated Terminal Drawer' : 'Open Integrated Terminal Drawer',
        shortcut: '⌘J',
        run: () => setDrawerOpen((v) => !v),
      },
      {
        id: 'terminal',
        label: 'Open in External macOS Terminal',
        run: () => window.filesAPI.openTerminalAt(activePane.path),
      },
      {
        id: 'check-updates',
        label: updateInfo?.hasUpdate
          ? `Update Available: Files v${updateInfo.latestVersion}…`
          : 'Check for Updates…',
        subtitle: `Current version v${env?.version || '0.1.1'}`,
        run: () => handleCheckForUpdates(true),
      },
      {
        id: 'settings',
        label: 'Settings & Customization…',
        subtitle: 'Theme, accent color, row density, layout options',
        shortcut: '⌘,',
        run: () => setSettingsOpen(true),
      },
      {
        id: 'theme',
        label: `Use ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} Appearance`,
        run: () =>
          setPreferences((prev) => ({
            ...prev,
            theme: resolvedTheme === 'dark' ? 'light' : 'dark',
          })),
      },
    ];
  }, [
    activeTab,
    activePane,
    activePaneKey,
    showInspector,
    showHidden,
    utilityOpen,
    selectedEntries.length,
    pinnedPaths,
    resolvedTheme,
    toggleSplitView,
    handleAnalyzeFolder,
    handleCreateFolder,
    handleNewTab,
    togglePin,
    showToast,
  ]);

  const gridIconPxMap = {
    small: 36,
    medium: 48,
    large: 64,
    xl: 80,
    '2xl': 96,
  } as const;
  const listIconPxMap = {
    compact: 15,
    comfortable: 18,
    spacious: 21,
    xl: 24,
    '2xl': 28,
  } as const;
  const gridIconPx = gridIconPxMap[preferences.gridSize] || 48;
  const listIconPx = listIconPxMap[preferences.rowDensity] || 18;

  const renderPane = (pane: PaneState, paneKey: 'primary' | 'secondary') => {
    const listing = listings[pane.id] || null;
    const isFocused = activePaneKey === paneKey;
    return (
      <FilePane
        key={pane.id}
        pane={pane}
        listing={listing}
        loading={Boolean(loadingPanes[pane.id])}
        error={paneErrors[pane.id] || null}
        isActive={isFocused}
        isSplit={Boolean(activeTab?.secondary)}
        showHidden={showHidden}
        showPathBar={preferences.showPathBar}
        alternatingRows={preferences.alternatingRows}
        foldersFirst={preferences.foldersFirst}
        calculateFolderSizes={preferences.calculateFolderSizes}
        folderSizes={folderSizes}
        gridIconPx={gridIconPx}
        listIconPx={listIconPx}
        deepSearchActive={isFocused && deepSearchMode}
        deepSearchResults={isFocused ? deepSearchResults : null}
        deepSearchLoading={isFocused && deepSearchLoading}
        onEnableDeepSearch={() => setDeepSearchMode(true)}
        onExitDeepSearch={() => {
          setDeepSearchMode(false);
          updatePane(paneKey, (p) => ({ ...p, filter: '' }));
        }}
        renamingPath={isFocused ? renamingPath : null}
        onFocus={() => {
          if (activeTab && activeTab.activePane !== paneKey) {
            setTabs((prev) =>
              prev.map((t) => (t.id === activeTab.id ? { ...t, activePane: paneKey } : t))
            );
          }
        }}
        onNavigate={(p) => navigatePane(paneKey, p)}
        onRefresh={() => loadPaneDirectory(pane.id, pane.path, showHidden)}
        onSelect={(paths) => updatePane(paneKey, (p) => ({ ...p, selectedPaths: paths }))}
        onOpenEntry={(entry) => handleOpenEntry(paneKey, entry)}
        onChangeSort={(field: SortField) =>
          updatePane(paneKey, (p) => ({
            ...p,
            sortField: field,
            sortDirection:
              p.sortField === field && p.sortDirection === 'asc' ? 'desc' : 'asc',
          }))
        }
        onStartRename={setRenamingPath}
        onCommitRename={handleCommitRename}
        onContextMenu={(e, entry) => {
          e.preventDefault();
          setContextMenu({ x: e.clientX, y: e.clientY, entry, paneKey });
        }}
        onDropFiles={handleDropFiles}
      />
    );
  };

  if (!env || !activeTab || !activePane) {
    return <div className="app-shell" />;
  }

  const selectedBytes = selectedEntries.reduce((sum, e) => sum + (e.isDirectory ? 0 : e.size), 0);
  const canGoBack = activePane.historyIndex > 0;
  const canGoForward = activePane.historyIndex < activePane.history.length - 1;

  return (
    <div className="app-shell">
      {/* Full-Height Native macOS Vibrancy Sidebar */}
      <Sidebar
        favorites={env.favorites}
        pinnedPaths={pinnedPaths}
        recentPaths={recentPaths}
        volumes={volumes}
        activePath={activePane.path}
        utilityActive={utilityOpen}
        onNavigate={navigateActive}
        onDropFiles={handleDropFiles}
        onOpenUtility={() => setUtilityOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onUnpin={(p) => setPinnedPaths((prev) => prev.filter((item) => item !== p))}
      />

      {/* Right Main Column */}
      <div className="main-column">
        {/* Single Unified 52px Native Toolbar (Context-Aware) */}
        <header className="unified-toolbar">
          <div className="toolbar-left nodrag">
            {!utilityOpen && (
              <div className="nav-capsule" role="group" aria-label="History navigation">
                <button
                  className="nav-capsule-btn"
                  disabled={!canGoBack}
                  title="Back (⌘[)"
                  onClick={() =>
                    updatePane(activePaneKey, (p) => {
                      if (p.historyIndex <= 0) return p;
                      const idx = p.historyIndex - 1;
                      return { ...p, historyIndex: idx, path: p.history[idx], selectedPaths: [] };
                    })
                  }
                >
                  <ChevronLeft size={16} strokeWidth={2.2} />
                </button>
                <span className="nav-capsule-sep" />
                <button
                  className="nav-capsule-btn"
                  disabled={!canGoForward}
                  title="Forward (⌘])"
                  onClick={() =>
                    updatePane(activePaneKey, (p) => {
                      if (p.historyIndex >= p.history.length - 1) return p;
                      const idx = p.historyIndex + 1;
                      return { ...p, historyIndex: idx, path: p.history[idx], selectedPaths: [] };
                    })
                  }
                >
                  <ChevronRight size={16} strokeWidth={2.2} />
                </button>
              </div>
            )}

            <button
              className="toolbar-title-btn"
              title={utilityOpen ? 'Return to Files' : 'Click or press ⌘⇧G to Go to Folder'}
              onClick={() => {
                if (utilityOpen) {
                  setUtilityOpen(false);
                } else {
                  setGoToDraft(activePane.path);
                  setGoToOpen(true);
                }
              }}
            >
              {utilityOpen ? 'Cleanup & Memory' : getFolderTitle(activePane.path)}
            </button>

            {!utilityOpen && gitStatus?.isRepo && (
              <span
                className="git-badge"
                title={`Git branch: ${gitStatus.branch}${
                  gitStatus.dirtyCount > 0 ? ` (${gitStatus.dirtyCount} uncommitted changes)` : ' (clean)'
                }`}
              >
                <GitBranch size={11} />
                <span>{gitStatus.branch}</span>
                {gitStatus.dirtyCount > 0 && (
                  <span className="git-dirty-dot">• {gitStatus.dirtyCount}</span>
                )}
              </span>
            )}
          </div>

          <div className="toolbar-right nodrag">
            {!utilityOpen && (
              <>
                {/* Quick Developer Tools */}
                <button
                  className="toolbar-btn"
                  onClick={() => handleCreateFolder(activePaneKey, activePane.path)}
                  title="New Folder (⌘⇧N)"
                >
                  <FolderPlus size={15} strokeWidth={1.75} />
                </button>
                <button
                  className="toolbar-btn"
                  onClick={() => handleCreateFile(activePaneKey, activePane.path)}
                  title="New File (⌘⌥N)"
                >
                  <FilePlus size={15} strokeWidth={1.75} />
                </button>
                <button
                  className={`toolbar-btn ${drawerOpen ? 'active' : ''}`}
                  onClick={() => setDrawerOpen((v) => !v)}
                  title="Toggle Integrated Terminal Drawer (⌘J)"
                >
                  <Terminal size={15} strokeWidth={1.75} />
                </button>
                <button
                  className={`toolbar-btn ${showHidden ? 'active' : ''}`}
                  onClick={() => setShowHidden((v) => !v)}
                  title={showHidden ? 'Hide Hidden Files (⌘⇧.)' : 'Show Hidden Files (⌘⇧.)'}
                >
                  {showHidden ? (
                    <Eye size={15} strokeWidth={1.75} />
                  ) : (
                    <EyeOff size={15} strokeWidth={1.75} />
                  )}
                </button>

                <div className="toolbar-divider" />

                <div className="segmented-control" role="group" aria-label="View mode">
                  <button
                    className={`segmented-btn ${activePane.viewMode === 'list' ? 'active' : ''}`}
                    onClick={() => updatePane(activePaneKey, (p) => ({ ...p, viewMode: 'list' }))}
                    title="List View (⌘1)"
                  >
                    <List size={14} strokeWidth={1.8} />
                  </button>
                  <button
                    className={`segmented-btn ${activePane.viewMode === 'grid' ? 'active' : ''}`}
                    onClick={() => updatePane(activePaneKey, (p) => ({ ...p, viewMode: 'grid' }))}
                    title="Icon View (⌘2)"
                  >
                    <LayoutGrid size={14} strokeWidth={1.8} />
                  </button>
                  <button
                    className={`segmented-btn ${activePane.viewMode === 'columns' ? 'active' : ''}`}
                    onClick={() => updatePane(activePaneKey, (p) => ({ ...p, viewMode: 'columns' }))}
                    title="Column View (⌘3)"
                  >
                    <Columns3 size={14} strokeWidth={1.8} />
                  </button>
                </div>

                <div className="toolbar-divider" />

                <button
                  className={`toolbar-btn ${activeTab.secondary ? 'active' : ''}`}
                  onClick={toggleSplitView}
                  title="Dual-Pane Split View (⌘\)"
                >
                  <Columns2 size={16} strokeWidth={1.7} />
                </button>

                <button
                  className={`toolbar-btn ${showInspector ? 'active' : ''}`}
                  onClick={() => setShowInspector((v) => !v)}
                  title={
                    showInspector
                      ? 'Unpin Preview Inspector — auto-opens on selection (⌘I)'
                      : 'Pin Preview Inspector Open (⌘I)'
                  }
                >
                  <PanelRight size={16} strokeWidth={1.7} />
                </button>

                <div className={`toolbar-search ${deepSearchMode ? 'deep' : ''}`}>
                  <Search size={13} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                  <input
                    ref={searchInputRef}
                    value={activePane.filter}
                    onChange={(e) => {
                      const val = e.target.value;
                      updatePane(activePaneKey, (p) => ({ ...p, filter: val }));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setDeepSearchMode(false);
                        updatePane(activePaneKey, (p) => ({ ...p, filter: '' }));
                        (e.target as HTMLInputElement).blur();
                      } else if (e.key === 'Enter' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        if (activeSortedEntries.length > 0) {
                          updatePane(activePaneKey, (p) => ({
                            ...p,
                            selectedPaths: [activeSortedEntries[0].path],
                          }));
                          if (e.key === 'Enter' && activeSortedEntries.length === 1) {
                            handleOpenEntry(activePaneKey, activeSortedEntries[0]);
                          }
                        }
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    placeholder={deepSearchMode ? 'Deep search… (⌘⇧F)' : 'Search (⌘F)'}
                    aria-label={deepSearchMode ? 'Deep search subfolders' : 'Filter current folder'}
                  />
                  {activePane.filter && (
                    <button
                      onClick={() => {
                        setDeepSearchMode(false);
                        updatePane(activePaneKey, (p) => ({ ...p, filter: '' }));
                      }}
                      style={{ color: 'var(--text-tertiary)', display: 'inline-flex' }}
                      title="Clear search"
                    >
                      <X size={12} />
                    </button>
                  )}
                  <button
                    className={`search-mode-btn ${deepSearchMode ? 'active' : ''}`}
                    onClick={() => {
                      setDeepSearchMode((v) => !v);
                      searchInputRef.current?.focus();
                    }}
                    title={
                      deepSearchMode
                        ? 'Deep Search ON — searching subfolders (⌘⇧F)'
                        : 'Enable Deep Search across subfolders (⌘⇧F)'
                    }
                  >
                    <FolderSearch size={13} />
                  </button>
                </div>

                <div className="toolbar-divider" />
              </>
            )}

            {/* Update Available Pill (only shown when a newer GitHub Release exists) */}
            {updateInfo?.hasUpdate && (
              <button
                className="mac-btn primary"
                style={{ height: 24, padding: '0 9px', fontSize: 11.5 }}
                onClick={() => setUpdateModalOpen(true)}
                title={`Update available: Files v${updateInfo.latestVersion}`}
              >
                <Download size={11.5} /> v{updateInfo.latestVersion}
              </button>
            )}

            {/* Quick Appearance Toggle (Always accessible in Topbar) */}
            <button
              className="toolbar-btn"
              onClick={() =>
                setPreferences((prev) => ({
                  ...prev,
                  theme: resolvedTheme === 'dark' ? 'light' : 'dark',
                }))
              }
              title={`Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} Appearance`}
              aria-label="Toggle appearance"
            >
              {resolvedTheme === 'dark' ? (
                <Sun size={15} strokeWidth={1.75} />
              ) : (
                <Moon size={15} strokeWidth={1.75} />
              )}
            </button>

            <button
              className="toolbar-btn"
              onClick={() => setSettingsOpen(true)}
              title="Settings & Customization (⌘,)"
            >
              <SlidersHorizontal size={15} strokeWidth={1.75} />
            </button>
          </div>
        </header>

        {/* Native Tab Bar — shown only when 2+ tabs are open and viewing files */}
        {!utilityOpen && tabs.length > 1 && (
          <div className="tabbar">
            {tabs.map((tab) => {
              const isCurrent = tab.id === activeTab.id;
              const title = getFolderTitle(tab.primary.path);
              return (
                <div
                  key={tab.id}
                  className={`tab-item ${isCurrent ? 'active' : ''}`}
                  onClick={() => setActiveTabId(tab.id)}
                  onMouseDown={(e) => {
                    if (e.button === 1) handleCloseTab(tab.id);
                  }}
                >
                  <button
                    className="tab-close"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCloseTab(tab.id);
                    }}
                    aria-label="Close tab"
                  >
                    <X size={11} />
                  </button>
                  <span className="tab-title">
                    {tab.secondary ? `${title} | ${getFolderTitle(tab.secondary.path)}` : title}
                  </span>
                </div>
              );
            })}
            <button className="tab-add-btn" onClick={() => handleNewTab()} title="New Tab (⌘T)">
              <Plus size={14} />
            </button>
          </div>
        )}

        {/* Developer Project Strip (auto-appears inside Node, Rust, Swift, Go, Python, Flutter, Make, Docker projects) */}
        {!utilityOpen && projectInfo && (
          <div className="project-strip">
            <div className="project-strip-group">
              <span className="project-kind-badge">
                <Package size={11.5} style={{ color: 'var(--accent)' }} />
                <span>{projectInfo.label}</span>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>
                  {projectInfo.name}
                </span>
              </span>
              {projectInfo.scripts.map((sc) => (
                <button
                  key={sc.name}
                  className="project-script-btn"
                  onClick={() => handleRunDrawerCommand(sc.command)}
                  title={`Run: ${sc.command}`}
                >
                  <Play size={9.5} />
                  <span>{sc.name}</span>
                </button>
              ))}
            </div>
            <div className="project-strip-group">
              {gitStatus?.isRepo && (
                <button
                  className="project-script-btn"
                  onClick={() => handleRunDrawerCommand('git status -sb')}
                  title="Run git status -sb"
                >
                  <GitBranch size={10.5} />
                  <span>git status</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Workspace Content + Optional Inspector */}
        <div className="workspace-body">
          {utilityOpen ? (
            <CleanupMemoryView
              homeDir={env.homeDir}
              currentDir={activePane.path}
              showIcons={preferences.showMenuIcons}
              onNavigateFolder={navigateActive}
              onTrimRendererCaches={trimRendererCaches}
              onNotify={showToast}
            />
          ) : (
            <>
              <main className="panes-container">
                {renderPane(activeTab.primary, 'primary')}
                {activeTab.secondary && renderPane(activeTab.secondary, 'secondary')}
              </main>

              {(showInspector || (autoRevealInspector && selectedEntries.length > 0)) && (
                <InspectorPanel
                  selectedEntries={selectedEntries}
                  currentDir={activePane.path}
                  showIcons={preferences.showMenuIcons}
                  onQuickLook={(p) => window.filesAPI.quickLook(p)}
                  onOpen={(entry) => handleOpenEntry(activePaneKey, entry)}
                  onReveal={(p) => window.filesAPI.revealInFinder(p)}
                  onCopyPath={handleCopyPath}
                  onAnalyzeFolder={handleAnalyzeFolder}
                  onBatchRename={() => setBatchRenameOpen(true)}
                  onOpenTransfer={(mode) => setTransferModal({ mode, entries: selectedEntries })}
                  onOpenTerminal={(p) => window.filesAPI.openTerminalAt(p)}
                />
              )}
            </>
          )}
        </div>

        {/* Integrated Quick Command Drawer (⌘J) */}
        {!utilityOpen && drawerOpen && (
          <CommandDrawer
            cwd={activePane.path}
            lines={drawerLines}
            runningRunId={runningRunId}
            lastExitCode={lastExitCode}
            onRun={handleRunDrawerCommand}
            onStop={() => {
              if (runningRunId) window.filesAPI.killShellCommand(runningRunId);
            }}
            onClear={() => {
              setDrawerLines([]);
              setLastExitCode(null);
            }}
            onCopyOutput={() => {
              window.filesAPI.copyToClipboard(drawerLines.map((l) => l.text).join(''));
              showToast('Copied terminal output');
            }}
            onOpenExternalTerminal={() => window.filesAPI.openTerminalAt(activePane.path)}
            onClose={() => setDrawerOpen(false)}
          />
        )}

        {/* Persistent Clipboard Action Bar (Paste Here / Move Here / Pick Destination) */}
        {!utilityOpen && clipboard && clipboard.paths.length > 0 && (
          <div className="clipboard-bar">
            <span>
              <strong>{clipboard.paths.length}</strong> item{clipboard.paths.length > 1 ? 's' : ''}{' '}
              {clipboard.mode === 'cut' ? 'cut' : 'copied'} — navigate anywhere and paste or move
            </span>
            <div className="clipboard-bar-actions">
              <button
                className="mac-btn primary"
                onClick={() => handlePaste(activePane.path, 'move')}
                title="Move items into this folder (⌘⌥V)"
              >
                {preferences.showMenuIcons && <FolderInput size={12.5} />}
                Move Here
              </button>
              <button
                className="mac-btn"
                onClick={() => handlePaste(activePane.path, 'copy')}
                title="Copy items into this folder (⌘V)"
              >
                {preferences.showMenuIcons && <Copy size={12.5} />}
                Copy Here
              </button>
              <button
                className="mac-btn"
                onClick={() => {
                  const fakeEntries: FileEntry[] = clipboard.paths.map((p) => ({
                    name: p.split('/').pop() || p,
                    path: p,
                    extension: '',
                    isDirectory: false,
                    isSymlink: false,
                    isHidden: false,
                    size: 0,
                    createdAt: 0,
                    modifiedAt: 0,
                    accessedAt: 0,
                    category: 'other',
                    kindLabel: 'Item',
                    permissions: '',
                  }));
                  setTransferModal({
                    mode: clipboard.mode === 'cut' ? 'move' : 'copy',
                    entries: fakeEntries,
                  });
                }}
              >
                Choose Folder…
              </button>
              <button className="toolbar-btn" onClick={() => setClipboard(null)} title="Clear">
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        {/* Quiet Native Status Strip (hidden in Cleanup & Memory or if disabled in Settings) */}
        {!utilityOpen && preferences.showStatusBar && (
          <footer className="statusbar">
            <span>
              {selectedEntries.length > 0
                ? `${selectedEntries.length} of ${activeListing?.totalCount ?? 0} selected${
                    selectedBytes > 0 ? `, ${formatBytes(selectedBytes)}` : ''
                  }`
                : `${activeListing?.totalCount ?? 0} items`}
            </span>
            {clipboard && (
              <span style={{ color: 'var(--accent)' }}>
                {clipboard.paths.length} ready to paste
              </span>
            )}
          </footer>
        )}
      </div>

      {/* Native macOS Context Menu */}
      {contextMenu && (
        <div
          className="context-menu"
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 220),
            top: Math.min(contextMenu.y, window.innerHeight - 310),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.entry ? (
            <>
              <button
                className="context-menu-item"
                onClick={() => {
                  handleOpenEntry(contextMenu.paneKey, contextMenu.entry!);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <ExternalLink size={13.5} strokeWidth={1.75} />}
                  <span>Open</span>
                </span>
              </button>
              {contextOpenWithApps.length > 0 && (
                <div
                  className={`context-submenu-trigger ${
                    contextMenu.x > window.innerWidth - 430 ? 'flip-left' : ''
                  }`}
                >
                  <button className="context-menu-item" type="button">
                    <span className="menu-item-left">
                      {preferences.showMenuIcons && <AppWindow size={13.5} strokeWidth={1.75} />}
                      <span>Open With</span>
                    </span>
                    <ChevronRight size={13} style={{ opacity: 0.65 }} />
                  </button>
                  <div className="context-submenu">
                    {contextOpenWithApps.map((app) => (
                      <button
                        key={app.appPath}
                        className="context-menu-item"
                        onClick={() => {
                          window.filesAPI.openWithApp(contextMenu.entry!.path, app.appPath);
                          setContextMenu(null);
                        }}
                      >
                        <span className="menu-item-left">
                          {preferences.showMenuIcons && <AppWindow size={13} strokeWidth={1.75} />}
                          <span>{app.name}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <button
                className="context-menu-item"
                onClick={() => {
                  window.filesAPI.quickLook(contextMenu.entry!.path);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <Eye size={13.5} strokeWidth={1.75} />}
                  <span>Quick Look</span>
                </span>
                <span className="kbd">Space</span>
              </button>
              {contextMenu.entry.isDirectory && (
                <button
                  className="context-menu-item"
                  onClick={() => {
                    handleNewTab(contextMenu.entry!.path);
                    setContextMenu(null);
                  }}
                >
                  <span className="menu-item-left">
                    {preferences.showMenuIcons && <Plus size={13.5} strokeWidth={1.75} />}
                    <span>Open in New Tab</span>
                  </span>
                </button>
              )}
              <div className="context-menu-sep" />
              <button
                className="context-menu-item"
                onClick={() => {
                  setRenamingPath(contextMenu.entry!.path);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <Pencil size={13.5} strokeWidth={1.75} />}
                  <span>Rename</span>
                </span>
                <span className="kbd">↵</span>
              </button>
              {selectedEntries.length > 1 && (
                <button
                  className="context-menu-item"
                  onClick={() => {
                    setBatchRenameOpen(true);
                    setContextMenu(null);
                  }}
                >
                  <span className="menu-item-left">
                    {preferences.showMenuIcons && <Wand2 size={13.5} strokeWidth={1.75} />}
                    <span>Rename {selectedEntries.length} Items…</span>
                  </span>
                  <span className="kbd">⌘⇧R</span>
                </button>
              )}
              <button
                className="context-menu-item"
                onClick={() => {
                  setTransferModal({ mode: 'move', entries: selectedEntries });
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <FolderInput size={13.5} strokeWidth={1.75} />}
                  <span>Move To…</span>
                </span>
                <span className="kbd">⌘⇧M</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  setTransferModal({ mode: 'copy', entries: selectedEntries });
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <Copy size={13.5} strokeWidth={1.75} />}
                  <span>Copy To…</span>
                </span>
                <span className="kbd">⌘⇧C</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  setClipboard({ mode: 'copy', paths: activePane.selectedPaths });
                  showToast(`Copied ${activePane.selectedPaths.length} item(s)`);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <Copy size={13.5} strokeWidth={1.75} />}
                  <span>Copy</span>
                </span>
                <span className="kbd">⌘C</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  handleDuplicate(activePane.selectedPaths);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <FilesIcon size={13.5} strokeWidth={1.75} />}
                  <span>Duplicate</span>
                </span>
                <span className="kbd">⌘D</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  handleCopyPath(contextMenu.entry!.path);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <Link2 size={13.5} strokeWidth={1.75} />}
                  <span>Copy Path</span>
                </span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  const baseRoot = gitStatus?.repoRoot || activePane.path;
                  const rel = contextMenu.entry!.path.startsWith(baseRoot + '/')
                    ? contextMenu.entry!.path.slice(baseRoot.length + 1)
                    : contextMenu.entry!.name;
                  window.filesAPI.copyToClipboard(rel);
                  showToast(`Copied: ${rel}`);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <Link2 size={13.5} strokeWidth={1.75} />}
                  <span>Copy Relative Path</span>
                </span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  window.filesAPI.copyToClipboard(contextMenu.entry!.name);
                  showToast('Copied name');
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <TypeIcon size={13.5} strokeWidth={1.75} />}
                  <span>Copy Name</span>
                </span>
              </button>
              {!contextMenu.entry.isDirectory && (
                <button
                  className="context-menu-item"
                  onClick={() => {
                    handleCopySha256(contextMenu.entry!.path);
                    setContextMenu(null);
                  }}
                >
                  <span className="menu-item-left">
                    {preferences.showMenuIcons && <Hash size={13.5} strokeWidth={1.75} />}
                    <span>Copy SHA-256 Hash</span>
                  </span>
                </button>
              )}
              <div className="context-menu-sep" />
              {contextMenu.entry.isDirectory && (
                <>
                  <button
                    className="context-menu-item"
                    onClick={() => {
                      togglePin(contextMenu.entry!.path);
                      setContextMenu(null);
                    }}
                  >
                    <span className="menu-item-left">
                      {preferences.showMenuIcons && <Pin size={13.5} strokeWidth={1.75} />}
                      <span>
                        {pinnedPaths.includes(contextMenu.entry.path)
                          ? 'Remove from Sidebar'
                          : 'Add to Sidebar'}
                      </span>
                    </span>
                  </button>
                  <button
                    className="context-menu-item"
                    onClick={() => {
                      handleAnalyzeFolder(contextMenu.entry!.path);
                      setContextMenu(null);
                    }}
                  >
                    <span className="menu-item-left">
                      {preferences.showMenuIcons && <PieChart size={13.5} strokeWidth={1.75} />}
                      <span>Analyze Folder Size…</span>
                    </span>
                  </button>
                  <button
                    className="context-menu-item"
                    onClick={() => {
                      window.filesAPI.openTerminalAt(contextMenu.entry!.path);
                      setContextMenu(null);
                    }}
                  >
                    <span className="menu-item-left">
                      {preferences.showMenuIcons && <Terminal size={13.5} strokeWidth={1.75} />}
                      <span>New Terminal at Folder</span>
                    </span>
                  </button>
                </>
              )}
              <button
                className="context-menu-item"
                onClick={() => {
                  window.filesAPI.revealInFinder(contextMenu.entry!.path);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <FolderOpen size={13.5} strokeWidth={1.75} />}
                  <span>Show in Finder</span>
                </span>
              </button>
              <div className="context-menu-sep" />
              <button
                className="context-menu-item danger"
                onClick={() => {
                  handleTrashSelected(activePane.selectedPaths);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <Trash2 size={13.5} strokeWidth={1.75} />}
                  <span>Move to Trash</span>
                </span>
                <span className="kbd">⌘⌫</span>
              </button>
            </>
          ) : (
            <>
              <button
                className="context-menu-item"
                onClick={() => {
                  handleCreateFolder(contextMenu.paneKey, activePane.path);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <FolderPlus size={13.5} strokeWidth={1.75} />}
                  <span>New Folder</span>
                </span>
                <span className="kbd">⌘⇧N</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  handleCreateFile(contextMenu.paneKey, activePane.path);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <FilePlus size={13.5} strokeWidth={1.75} />}
                  <span>New File</span>
                </span>
                <span className="kbd">⌘⌥N</span>
              </button>
              {clipboard && (
                <button
                  className="context-menu-item"
                  onClick={() => {
                    handlePaste(activePane.path);
                    setContextMenu(null);
                  }}
                >
                  <span className="menu-item-left">
                    {preferences.showMenuIcons && <ClipboardPaste size={13.5} strokeWidth={1.75} />}
                    <span>Paste {clipboard.paths.length} Item(s)</span>
                  </span>
                  <span className="kbd">⌘V</span>
                </button>
              )}
              <div className="context-menu-sep" />
              <button
                className="context-menu-item"
                onClick={() => {
                  handleAnalyzeFolder(activePane.path);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <PieChart size={13.5} strokeWidth={1.75} />}
                  <span>Analyze Folder Size…</span>
                </span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  window.filesAPI.openTerminalAt(activePane.path);
                  setContextMenu(null);
                }}
              >
                <span className="menu-item-left">
                  {preferences.showMenuIcons && <Terminal size={13.5} strokeWidth={1.75} />}
                  <span>New Terminal Here</span>
                </span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Go to Folder Sheet (⌘⇧G / ⌘L) */}
      {goToOpen && (
        <div className="modal-backdrop" onClick={() => setGoToOpen(false)}>
          <div className="modal-card" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '14px 16px 6px', fontSize: 13, fontWeight: 600 }}>
              Go to Folder
            </div>
            <div style={{ padding: '6px 16px 14px' }}>
              <input
                ref={goToInputRef}
                className="inline-rename-input"
                style={{ width: '100%', height: 32, fontFamily: 'var(--font-mono)', fontSize: 12.5 }}
                value={goToDraft}
                onChange={(e) => setGoToDraft(e.target.value)}
                placeholder="/Users/… or ~/Downloads"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setGoToOpen(false);
                    if (goToDraft.trim()) navigateActive(goToDraft.trim());
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setGoToOpen(false);
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Command Palette (⌘K) */}
      {paletteOpen && (
        <CommandPalette
          commands={paletteCommands}
          favorites={env.favorites}
          currentDir={activePane.path}
          showHidden={showHidden}
          onNavigate={navigateActive}
          onOpenFile={(entry) => handleOpenEntry(activePaneKey, entry)}
          onClose={() => setPaletteOpen(false)}
        />
      )}

      {/* Batch Rename Sheet (⌘⇧R) */}
      {batchRenameOpen && selectedEntries.length > 0 && (
        <BatchRenameModal
          entries={selectedEntries}
          onClose={() => setBatchRenameOpen(false)}
          onApply={handleBatchRenameApply}
        />
      )}

      {/* Smart Folder Size Breakdown Sheet */}
      {folderSizeTarget && (
        <FolderSizeModal
          targetPath={folderSizeTarget}
          report={folderSizeReport}
          loading={folderSizeLoading}
          onClose={() => setFolderSizeTarget(null)}
          onNavigate={navigateActive}
        />
      )}

      {/* Move To / Copy To Destination Picker (⌘⇧M / ⌘⇧C) */}
      {transferModal && transferModal.entries.length > 0 && (
        <TransferModal
          mode={transferModal.mode}
          entries={transferModal.entries}
          homeDir={env.homeDir}
          currentDir={activePane.path}
          otherPaneDir={
            activeTab.secondary
              ? activePaneKey === 'primary'
                ? activeTab.secondary.path
                : activeTab.primary.path
              : null
          }
          favorites={env.favorites}
          pinnedPaths={pinnedPaths}
          recentDestinations={recentDestinations}
          subfolders={(activeListing?.entries || []).filter((e) => e.isDirectory)}
          onClose={() => setTransferModal(null)}
          onExecute={handleExecuteTransfer}
        />
      )}

      {/* Settings & Customization Sheet (⌘,) */}
      {settingsOpen && (
        <SettingsModal
          preferences={preferences}
          systemAccent={systemAccent}
          appVersion={env.version}
          showHidden={showHidden}
          updateAvailableVersion={updateInfo?.hasUpdate ? updateInfo.latestVersion : null}
          onCheckForUpdates={() => handleCheckForUpdates(true)}
          onChange={setPreferences}
          onToggleHidden={setShowHidden}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Software Update Sheet */}
      {updateModalOpen && (
        <UpdateModal
          updateInfo={updateInfo}
          checking={updateChecking}
          error={updateError}
          downloading={updateDownloading}
          progress={updateProgress}
          onCheckAgain={() => handleCheckForUpdates(true)}
          onDownload={handleDownloadUpdate}
          onClose={() => setUpdateModalOpen(false)}
        />
      )}

      {typeahead && (
        <div className="toast" style={{ fontFamily: 'var(--font-mono)' }}>
          {typeahead}
        </div>
      )}
      {!typeahead && toast && (
        <div className="toast" style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          <span>{toast}</span>
          {lastMoveUndo && toast.startsWith('Moved ') && (
            <button
              className="mac-btn"
              style={{ height: 20, padding: '0 7px', fontSize: 11 }}
              onClick={handleUndoLastMove}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
};

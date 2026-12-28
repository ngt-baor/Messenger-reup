import { app, BrowserWindow, dialog } from 'electron';
import { autoUpdater } from 'electron-updater';
import { IPC_CHANNELS, type UpdateTrayState } from '../shared/ipcContracts';

export class AutoUpdaterManager {
  private isManualCheck = false;
  private isDownloadActive = false;
  private pendingVersion = '';
  private pendingReleaseNotes = '';
  private trayState: UpdateTrayState = {
    available: false,
    downloaded: false,
    downloading: false,
    version: '',
    releaseNotes: '',
    error: '',
  };

  private getMainWindow: () => BrowserWindow | null;
  private onStateChanged: () => void;
  private onBeforeQuitForUpdate: () => void;
  private onRestoreView: () => void;
  private onHideViewForProgress: () => void;

  constructor(opts: {
    getMainWindow: () => BrowserWindow | null;
    onStateChanged: () => void;
    onBeforeQuitForUpdate: () => void;
    onRestoreView: () => void;
    onHideViewForProgress: () => void;
  }) {
    this.getMainWindow = opts.getMainWindow;
    this.onStateChanged = opts.onStateChanged;
    this.onBeforeQuitForUpdate = opts.onBeforeQuitForUpdate;
    this.onRestoreView = opts.onRestoreView;
    this.onHideViewForProgress = opts.onHideViewForProgress;
  }

  getState(): UpdateTrayState {
    return {
      ...this.trayState,
      downloading: this.isDownloadActive,
    };
  }

  private setTrayState(patch: Partial<UpdateTrayState>): void {
    this.trayState = {
      ...this.trayState,
      ...patch,
      downloading: this.isDownloadActive,
    };
    this.onStateChanged();
  }

  private showUpdateProgress(state: {
    phase: 'downloading' | 'downloaded' | 'installing' | 'error';
    percent?: number;
    transferred?: number;
    total?: number;
    bytesPerSecond?: number;
    message?: string;
  }): void {
    const win = this.getMainWindow();
    if (!win || win.isDestroyed()) return;

    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    this.onHideViewForProgress();

    win.webContents.send(IPC_CHANNELS.EVT_UPDATE_PROGRESS, {
      visible: true,
      version: this.pendingVersion,
      releaseNotes: this.pendingReleaseNotes,
      ...state,
    });

    if (state.phase === 'error') {
      win.setProgressBar(1, { mode: 'error' });
    } else if (Number.isFinite(state.percent)) {
      win.setProgressBar(Math.max(0, Math.min(100, state.percent!)) / 100, { mode: 'normal' });
    } else {
      win.setProgressBar(0.01, { mode: 'indeterminate' });
    }
  }

  async startUpdateDownload(): Promise<void> {
    if (!this.trayState.available || this.isDownloadActive) return;
    this.isDownloadActive = true;
    this.showUpdateProgress({
      phase: 'downloading',
      percent: 0,
      transferred: 0,
      total: 0,
      bytesPerSecond: 0,
    });
    try {
      await autoUpdater.downloadUpdate();
    } catch (error) {
      this.isDownloadActive = false;
      const msg = error instanceof Error ? error.message : 'Không thể tải bản cập nhật.';
      this.setTrayState({ error: msg });
      this.showUpdateProgress({
        phase: 'error',
        message: `${msg} Ứng dụng vẫn giữ phiên bản hiện tại.`,
      });
    }
  }

  installDownloadedUpdate(): void {
    if (!this.trayState.downloaded) return;
    this.showUpdateProgress({ phase: 'installing', percent: 100 });
    this.onBeforeQuitForUpdate();
    autoUpdater.quitAndInstall();
    setTimeout(() => app.exit(0), 5000).unref();
  }

  closeUpdateProgress(): void {
    if (this.isDownloadActive) return;
    const win = this.getMainWindow();
    if (!win || win.isDestroyed()) return;
    win.setProgressBar(-1);
    win.webContents.send(IPC_CHANNELS.EVT_UPDATE_PROGRESS, { visible: false });
    this.onRestoreView();
  }

  handleInstallLater(): void {
    this.closeUpdateProgress();
    this.setTrayState({ downloaded: !!this.trayState.downloaded });
  }

  checkForUpdates(manual = false): Promise<unknown> {
    this.isManualCheck = manual;
    return autoUpdater.checkForUpdates();
  }

  handleSettingsAction(): Promise<unknown> | void {
    if (this.trayState.downloaded) {
      this.installDownloadedUpdate();
      return;
    }
    if (this.trayState.available) {
      return this.startUpdateDownload();
    }
    return this.checkForUpdates(true);
  }

  setup(): void {
    autoUpdater.autoDownload = false;

    (autoUpdater as unknown as NodeJS.EventEmitter).on('before-quit-for-update', () => {
      this.onBeforeQuitForUpdate();
    });

    autoUpdater.on('update-available', async (info) => {
      this.pendingVersion = info.version || '';
      this.pendingReleaseNotes = Array.isArray(info.releaseNotes)
        ? info.releaseNotes.map((item) => (typeof item === 'string' ? item : item.note)).join('\n')
        : info.releaseNotes || '';
      this.setTrayState({
        available: true,
        downloaded: false,
        version: this.pendingVersion,
        releaseNotes: this.pendingReleaseNotes,
        error: '',
      });
      const result = await dialog.showMessageBox({
        type: 'info',
        title: 'Có bản cập nhật mới',
        message: `Đã có bản cập nhật mới v${info.version}. Bạn có muốn tải xuống và cài đặt không?`,
        buttons: ['Tải xuống', 'Cài sau'],
      });
      if (result.response === 0) {
        void this.startUpdateDownload();
      }
    });

    autoUpdater.on('update-not-available', () => {
      this.setTrayState({
        available: false,
        downloaded: false,
        version: '',
        releaseNotes: '',
        error: '',
      });
      if (this.isManualCheck) {
        void dialog.showMessageBox({
          title: 'Không có cập nhật',
          message: 'Bạn đang sử dụng phiên bản mới nhất.',
        });
        this.isManualCheck = false;
      }
    });

    autoUpdater.on('download-progress', (progress) => {
      if (!this.isDownloadActive) return;
      this.showUpdateProgress({
        phase: 'downloading',
        percent: progress.percent,
        transferred: progress.transferred,
        total: progress.total,
        bytesPerSecond: progress.bytesPerSecond,
      });
    });

    autoUpdater.on('update-downloaded', () => {
      this.isDownloadActive = false;
      this.setTrayState({
        available: true,
        downloaded: true,
        version: this.pendingVersion,
        releaseNotes: this.pendingReleaseNotes,
        error: '',
      });
      this.showUpdateProgress({ phase: 'downloaded', percent: 100 });
    });

    autoUpdater.on('error', (err) => {
      const errorMessage = err == null ? 'Lỗi không xác định' : (err.stack || err).toString();
      if (this.isDownloadActive) {
        this.isDownloadActive = false;
        this.setTrayState({ error: errorMessage });
        this.showUpdateProgress({
          phase: 'error',
          message: `${errorMessage} Ứng dụng vẫn giữ phiên bản hiện tại.`,
        });
      }
      if (this.isManualCheck) {
        if (
          errorMessage.includes('No published versions on GitHub') ||
          errorMessage.includes('404 Not Found')
        ) {
          void dialog.showMessageBox({
            type: 'info',
            title: 'Thông tin cập nhật',
            message: 'Chưa có bản cập nhật nào được phát hành. Bạn đang sử dụng phiên bản mới nhất!',
          });
        } else {
          dialog.showErrorBox('Lỗi cập nhật', errorMessage);
        }
        this.isManualCheck = false;
      }
    });

    setTimeout(() => {
      void autoUpdater.checkForUpdates().catch(() => undefined);
    }, 5000);
  }
}

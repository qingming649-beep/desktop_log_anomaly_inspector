import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import * as path from 'path';
import { LogParser } from './utils/logParser';
import { LogExporter } from './utils/logExporter';
import { ParsedResult, LogEntry, DuplicateError } from './types';

const isDev = process.env.NODE_ENV === 'development' || 
              process.argv.some(arg => arg.includes('--dev') || arg.includes('--inspect')) ||
              !app.isPackaged;

let mainWindow: BrowserWindow | null = null;

function serializeForIPC(result: ParsedResult): any {
  return {
    ...result,
    entries: result.entries.map(entry => ({
      ...entry,
      timestamp: entry.timestamp.toISOString()
    })),
    duplicateErrors: result.duplicateErrors.map(de => ({
      ...de,
      firstOccurrence: de.firstOccurrence.toISOString(),
      lastOccurrence: de.lastOccurrence.toISOString(),
      entries: de.entries.map(entry => ({
        ...entry,
        timestamp: entry.timestamp.toISOString()
      }))
    }))
  };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    title: '日志异常排查工具'
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

const logParser = new LogParser();
const logExporter = new LogExporter();

ipcMain.handle('select-log-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Log Files', extensions: ['log', 'txt'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });
  return result.filePaths;
});

ipcMain.handle('parse-log-files', async (_, filePaths: string[]) => {
  const result = logParser.parseFiles(filePaths);
  return serializeForIPC(result);
});

ipcMain.handle('export-summary', async (_, data: any, format: 'json' | 'csv') => {
  const result = await dialog.showSaveDialog(mainWindow!, {
    title: '导出异常摘要',
    filters: [
      { name: format === 'json' ? 'JSON 文件' : 'CSV 文件', extensions: [format] }
    ],
    defaultPath: `log-summary.${format}`
  });

  if (result.canceled || !result.filePath) {
    return { success: false };
  }

  return logExporter.export(data, result.filePath, format);
});

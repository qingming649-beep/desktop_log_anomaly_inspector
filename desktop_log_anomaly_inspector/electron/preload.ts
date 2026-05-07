import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  selectLogFiles: () => ipcRenderer.invoke('select-log-files'),
  parseLogFiles: (filePaths: string[]) => ipcRenderer.invoke('parse-log-files', filePaths),
  exportSummary: (data: any, format: 'json' | 'csv') => ipcRenderer.invoke('export-summary', data, format)
});

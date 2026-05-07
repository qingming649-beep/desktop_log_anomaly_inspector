export interface LogEntry {
  id: string;
  timestamp: string;
  timestampStr: string;
  level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL';
  serviceName: string;
  message: string;
  stackTrace: string[];
  rawLine: string;
  isMultiLine: boolean;
  isTimeout: boolean;
  timeoutDuration?: number;
}

export interface ParsedResult {
  entries: LogEntry[];
  services: string[];
  errorCount: number;
  warnCount: number;
  timeoutCount: number;
  duplicateErrors: DuplicateError[];
}

export interface DuplicateError {
  message: string;
  count: number;
  firstOccurrence: string;
  lastOccurrence: string;
  entries: LogEntry[];
}

export interface FilterOptions {
  keyword: string;
  serviceName: string;
  logLevel: string;
  showOnlyErrors: boolean;
  showOnlyTimeouts: boolean;
}

declare global {
  interface Window {
    electronAPI: {
      selectLogFiles: () => Promise<string[]>;
      parseLogFiles: (filePaths: string[]) => Promise<ParsedResult>;
      exportSummary: (data: ParsedResult, format: 'json' | 'csv') => Promise<{ success: boolean; error?: string }>;
    };
  }
}

export interface LogEntry {
  id: string;
  timestamp: Date;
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
  firstOccurrence: Date;
  lastOccurrence: Date;
  entries: LogEntry[];
}

export interface FilterOptions {
  keyword: string;
  serviceName: string;
  logLevel: string;
  startDate: Date | null;
  endDate: Date | null;
}

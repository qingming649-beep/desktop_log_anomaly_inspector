import * as fs from 'fs';
import * as path from 'path';
import { LogEntry, ParsedResult, DuplicateError } from '../types';

const LOG_LEVEL_PATTERN = /\b(DEBUG|INFO|WARN|WARNING|ERROR|FATAL)\b/i;
const TIMESTAMP_PATTERNS = [
  /(\d{4}[-/]\d{2}[-/]\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)/,
  /(\d{2}:\d{2}:\d{2}(?:\.\d+)?)/
];
const SERVICE_NAME_PATTERN = /\[([^\]]+)\]|\b(\w+)(?:Service|ServiceImpl|Controller|Handler)\b/i;
const TIMEOUT_PATTERN = /(?:timeout|timed?\s*out|Connection\s+timeout|Read\s+timeout|Socket\s+timeout)/i;
const TIMEOUT_DURATION_PATTERN = /(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds?|minutes?|m)/i;
const STACK_TRACE_START = /(?:Exception|Error|Caused by:|Traceback\s+\(most\s+recent\s+call\s+last\):|at\s+\w+\.\w+\()/i;
const STACK_TRACE_LINE = /(?:^\s*at\s+\w+|^\s+File\s+"[^"]+",\s+line\s+\d+|^\s+\w+Error:|^\s+\w+Exception:)/i;
const INDENTED_LINE = /^\s+/;

export class LogParser {
  private entries: LogEntry[] = [];
  private currentEntry: LogEntry | null = null;
  private fileCount = 0;

  parseFiles(filePaths: string[]): ParsedResult {
    this.entries = [];
    this.currentEntry = null;
    this.fileCount = filePaths.length;

    for (const filePath of filePaths) {
      this.parseFile(filePath);
    }

    if (this.currentEntry) {
      this.entries.push(this.currentEntry);
      this.currentEntry = null;
    }

    return this.buildResult();
  }

  private parseFile(filePath: string): void {
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split(/\r?\n/);
    const baseName = path.basename(filePath, path.extname(filePath));

    for (const line of lines) {
      this.parseLine(line, baseName);
    }
  }

  private parseLine(line: string, defaultService: string): void {
    if (line.trim() === '') {
      if (this.currentEntry && this.currentEntry.isMultiLine) {
        this.currentEntry.stackTrace.push(line);
      }
      return;
    }

    const timestampMatch = this.extractTimestamp(line);
    const levelMatch = this.extractLogLevel(line);
    const isNewEntry = timestampMatch !== null || levelMatch !== null;

    if (isNewEntry) {
      if (this.currentEntry) {
        this.entries.push(this.currentEntry);
      }

      const serviceName = this.extractServiceName(line, defaultService);
      const isTimeout = TIMEOUT_PATTERN.test(line);
      const timeoutDuration = this.extractTimeoutDuration(line);

      this.currentEntry = {
        id: this.generateId(),
        timestamp: timestampMatch?.date || new Date(),
        timestampStr: timestampMatch?.str || '',
        level: levelMatch || 'INFO',
        serviceName,
        message: this.extractMessage(line),
        stackTrace: [],
        rawLine: line,
        isMultiLine: false,
        isTimeout,
        timeoutDuration
      };
    } else if (this.currentEntry) {
      const isStackTraceLine = STACK_TRACE_LINE.test(line) || 
                               STACK_TRACE_START.test(line) ||
                               INDENTED_LINE.test(line);

      if (isStackTraceLine) {
        this.currentEntry.isMultiLine = true;
        this.currentEntry.stackTrace.push(line);
      } else {
        this.currentEntry.message += '\n' + line;
      }
    }
  }

  private extractTimestamp(line: string): { date: Date; str: string } | null {
    for (const pattern of TIMESTAMP_PATTERNS) {
      const match = line.match(pattern);
      if (match) {
        const timestampStr = match[1];
        const date = this.parseTimestamp(timestampStr);
        if (date) {
          return { date, str: timestampStr };
        }
      }
    }
    return null;
  }

  private parseTimestamp(str: string): Date | null {
    try {
      let normalized = str.replace(/\//g, '-');
      
      if (!normalized.includes('T') && normalized.includes(' ')) {
        normalized = normalized.replace(' ', 'T');
      }

      if (/^\d{2}:\d{2}:\d{2}/.test(normalized)) {
        const today = new Date().toISOString().split('T')[0];
        normalized = `${today}T${normalized}`;
      }

      const date = new Date(normalized);
      if (!isNaN(date.getTime())) {
        return date;
      }
    } catch {
      return null;
    }
    return null;
  }

  private extractLogLevel(line: string): LogEntry['level'] | null {
    const match = line.match(LOG_LEVEL_PATTERN);
    if (!match) return null;

    const level = match[1].toUpperCase();
    switch (level) {
      case 'DEBUG': return 'DEBUG';
      case 'INFO': return 'INFO';
      case 'WARN':
      case 'WARNING': return 'WARN';
      case 'ERROR': return 'ERROR';
      case 'FATAL': return 'FATAL';
      default: return 'INFO';
    }
  }

  private extractServiceName(line: string, defaultService: string): string {
    const match = line.match(SERVICE_NAME_PATTERN);
    if (match) {
      return match[1] || match[2] || defaultService;
    }
    return defaultService;
  }

  private extractMessage(line: string): string {
    const withoutTimestamp = line.replace(TIMESTAMP_PATTERNS[0], '').replace(TIMESTAMP_PATTERNS[1], '');
    const withoutLevel = withoutTimestamp.replace(LOG_LEVEL_PATTERN, '');
    const withoutService = withoutLevel.replace(SERVICE_NAME_PATTERN, '');
    return withoutService.trim().replace(/^\s*[-|]\s*/, '');
  }

  private extractTimeoutDuration(line: string): number | undefined {
    const match = line.match(TIMEOUT_DURATION_PATTERN);
    if (!match) return undefined;

    const value = parseFloat(match[1]);
    const unit = match[2].toLowerCase();

    switch (unit) {
      case 'ms':
      case 'millisecond':
      case 'milliseconds':
        return value;
      case 's':
      case 'sec':
      case 'second':
      case 'seconds':
        return value * 1000;
      case 'm':
      case 'min':
      case 'minute':
      case 'minutes':
        return value * 60 * 1000;
      default:
        return value;
    }
  }

  private generateId(): string {
    return `entry-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private buildResult(): ParsedResult {
    const sortedEntries = [...this.entries].sort((a, b) => 
      a.timestamp.getTime() - b.timestamp.getTime()
    );

    const services = [...new Set(sortedEntries.map(e => e.serviceName))];
    const errorCount = sortedEntries.filter(e => e.level === 'ERROR' || e.level === 'FATAL').length;
    const warnCount = sortedEntries.filter(e => e.level === 'WARN').length;
    const timeoutCount = sortedEntries.filter(e => e.isTimeout).length;
    const duplicateErrors = this.findDuplicateErrors(sortedEntries);

    return {
      entries: sortedEntries,
      services,
      errorCount,
      warnCount,
      timeoutCount,
      duplicateErrors
    };
  }

  private findDuplicateErrors(entries: LogEntry[]): DuplicateError[] {
    const errorEntries = entries.filter(e => e.level === 'ERROR' || e.level === 'FATAL');
    const messageMap = new Map<string, LogEntry[]>();

    for (const entry of errorEntries) {
      const normalizedMessage = this.normalizeMessage(entry.message);
      if (!messageMap.has(normalizedMessage)) {
        messageMap.set(normalizedMessage, []);
      }
      messageMap.get(normalizedMessage)!.push(entry);
    }

    const duplicates: DuplicateError[] = [];
    for (const [message, entryList] of messageMap) {
      if (entryList.length > 1) {
        const sorted = [...entryList].sort((a, b) => 
          a.timestamp.getTime() - b.timestamp.getTime()
        );
        duplicates.push({
          message: sorted[0].message,
          count: sorted.length,
          firstOccurrence: sorted[0].timestamp,
          lastOccurrence: sorted[sorted.length - 1].timestamp,
          entries: sorted
        });
      }
    }

    return duplicates.sort((a, b) => b.count - a.count);
  }

  private normalizeMessage(message: string): string {
    let normalized = message.toLowerCase();
    normalized = normalized.replace(/\d+/g, '{num}');
    normalized = normalized.replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi, '{uuid}');
    normalized = normalized.replace(/\s+/g, ' ');
    return normalized.trim();
  }
}

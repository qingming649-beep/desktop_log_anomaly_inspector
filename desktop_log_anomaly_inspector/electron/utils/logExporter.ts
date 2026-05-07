import * as fs from 'fs';
import { ParsedResult, LogEntry, DuplicateError } from '../types';

export class LogExporter {
  export(data: ParsedResult, filePath: string, format: 'json' | 'csv'): { success: boolean; error?: string } {
    try {
      let content: string;

      if (format === 'json') {
        content = this.exportAsJson(data);
      } else {
        content = this.exportAsCsv(data);
      }

      fs.writeFileSync(filePath, content, 'utf-8');
      return { success: true };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  private exportAsJson(data: ParsedResult): string {
    const exportData = {
      summary: {
        totalEntries: data.entries.length,
        errorCount: data.errorCount,
        warnCount: data.warnCount,
        timeoutCount: data.timeoutCount,
        services: data.services,
        duplicateErrorCount: data.duplicateErrors.length
      },
      duplicateErrors: data.duplicateErrors.map(de => ({
        message: de.message,
        count: de.count,
        firstOccurrence: de.firstOccurrence.toISOString(),
        lastOccurrence: de.lastOccurrence.toISOString(),
        sampleEntries: de.entries.slice(0, 5).map(e => this.simplifyEntry(e))
      })),
      allErrors: data.entries
        .filter(e => e.level === 'ERROR' || e.level === 'FATAL')
        .map(e => this.simplifyEntry(e)),
      timeouts: data.entries
        .filter(e => e.isTimeout)
        .map(e => this.simplifyEntry(e))
    };

    return JSON.stringify(exportData, null, 2);
  }

  private exportAsCsv(data: ParsedResult): string {
    const lines: string[] = [];
    
    lines.push('=== 异常摘要 ===');
    lines.push(`总日志数,${data.entries.length}`);
    lines.push(`错误数,${data.errorCount}`);
    lines.push(`警告数,${data.warnCount}`);
    lines.push(`超时数,${data.timeoutCount}`);
    lines.push(`服务列表,${data.services.join('; ')}`);
    lines.push(`重复异常数,${data.duplicateErrors.length}`);
    lines.push('');

    if (data.duplicateErrors.length > 0) {
      lines.push('=== 重复异常详情 ===');
      lines.push('出现次数,首次时间,最后时间,异常消息');
      for (const de of data.duplicateErrors) {
        const line = [
          de.count,
          de.firstOccurrence.toISOString(),
          de.lastOccurrence.toISOString(),
          `"${de.message.replace(/"/g, '""')}"`
        ].join(',');
        lines.push(line);
      }
      lines.push('');
    }

    lines.push('=== 所有错误日志 ===');
    lines.push('时间,级别,服务,消息,是否超时,超时时间(ms)');
    
    const errors = data.entries.filter(e => e.level === 'ERROR' || e.level === 'FATAL');
    for (const entry of errors) {
      const line = [
        entry.timestamp.toISOString(),
        entry.level,
        entry.serviceName,
        `"${entry.message.replace(/"/g, '""')}"`,
        entry.isTimeout ? '是' : '否',
        entry.timeoutDuration || ''
      ].join(',');
      lines.push(line);
    }

    if (data.timeoutCount > 0) {
      lines.push('');
      lines.push('=== 超时异常 ===');
      lines.push('时间,级别,服务,消息,超时时间(ms)');
      
      const timeouts = data.entries.filter(e => e.isTimeout);
      for (const entry of timeouts) {
        const line = [
          entry.timestamp.toISOString(),
          entry.level,
          entry.serviceName,
          `"${entry.message.replace(/"/g, '""')}"`,
          entry.timeoutDuration || ''
        ].join(',');
        lines.push(line);
      }
    }

    return lines.join('\n');
  }

  private simplifyEntry(entry: LogEntry): any {
    return {
      timestamp: entry.timestamp.toISOString(),
      timestampStr: entry.timestampStr,
      level: entry.level,
      serviceName: entry.serviceName,
      message: entry.message,
      isTimeout: entry.isTimeout,
      timeoutDuration: entry.timeoutDuration,
      hasStackTrace: entry.stackTrace.length > 0
    };
  }
}

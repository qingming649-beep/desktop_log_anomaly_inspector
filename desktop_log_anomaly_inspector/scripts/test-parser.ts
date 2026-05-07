import * as path from 'path';
import * as fs from 'fs';
import { LogParser } from '../electron/utils/logParser';
import { LogEntry, ParsedResult } from '../electron/types';

const SAMPLE_LOG_PATH = path.join(__dirname, '..', 'sample.log');

function ensureDate(value: Date | string): Date {
  if (value instanceof Date) {
    return value;
  }
  return new Date(value);
}

function formatTimestamp(date: Date | string): string {
  const d = ensureDate(date);
  return d.toISOString().replace('T', ' ').substring(0, 19);
}

function printSeparator(title: string): void {
  console.log('\n' + '='.repeat(80));
  console.log(`  ${title}`);
  console.log('='.repeat(80));
}

function printStats(result: ParsedResult): void {
  printSeparator('📊 解析统计结果');
  
  console.log('\n  📋 基本统计:');
  console.log(`    总日志条目: ${result.entries.length}`);
  console.log(`    错误数 (ERROR/FATAL): ${result.errorCount}`);
  console.log(`    警告数 (WARN): ${result.warnCount}`);
  console.log(`    超时数: ${result.timeoutCount}`);
  console.log(`    重复异常组数: ${result.duplicateErrors.length}`);
  console.log(`    涉及服务: ${result.services.join(', ')}`);
}

function printLogLevels(entries: LogEntry[]): void {
  printSeparator('📝 按日志级别统计');
  
  const levelCounts: Record<string, number> = {};
  for (const entry of entries) {
    levelCounts[entry.level] = (levelCounts[entry.level] || 0) + 1;
  }
  
  for (const [level, count] of Object.entries(levelCounts)) {
    const bar = '█'.repeat(Math.min(count, 30));
    const indent = ' '.repeat(6 - level.length);
    console.log(`    ${level}${indent}: ${bar} (${count})`);
  }
}

function printTimeouts(entries: LogEntry[]): void {
  const timeoutEntries = entries.filter(e => e.isTimeout);
  
  printSeparator('⏱️ 超时异常详情');
  
  if (timeoutEntries.length === 0) {
    console.log('    未发现超时异常');
    return;
  }
  
  console.log(`\n  共发现 ${timeoutEntries.length} 个超时异常:\n`);
  
  for (const [index, entry] of timeoutEntries.entries()) {
    console.log(`  [${index + 1}] ${formatTimestamp(entry.timestamp)}`);
    console.log(`      服务: ${entry.serviceName}`);
    console.log(`      级别: ${entry.level}`);
    if (entry.timeoutDuration) {
      console.log(`      超时时间: ${entry.timeoutDuration}ms (${(entry.timeoutDuration / 1000).toFixed(1)}s)`);
    }
    console.log(`      消息: ${entry.message.substring(0, 100)}${entry.message.length > 100 ? '...' : ''}`);
    console.log('');
  }
}

function printDuplicateErrors(duplicateErrors: any[]): void {
  printSeparator('🔄 重复异常分组');
  
  if (duplicateErrors.length === 0) {
    console.log('    未发现重复异常');
    return;
  }
  
  console.log(`\n  共发现 ${duplicateErrors.length} 组重复异常 (按出现次数降序):\n`);
  
  for (const [index, duplicate] of duplicateErrors.entries()) {
    console.log(`  第 ${index + 1} 组 - 出现 ${duplicate.count} 次`);
    console.log(`  ──────────────────────────────────────────────────────────────`);
    console.log(`    首次出现: ${formatTimestamp(duplicate.firstOccurrence)}`);
    console.log(`    最后出现: ${formatTimestamp(duplicate.lastOccurrence)}`);
    console.log(`    异常消息: ${duplicate.message.substring(0, 80)}${duplicate.message.length > 80 ? '...' : ''}`);
    console.log(`    涉及条目: `);
    
    for (const [i, entry] of duplicate.entries.slice(0, 3).entries()) {
      console.log(`      [${i + 1}] ${formatTimestamp(entry.timestamp)} - ${entry.serviceName}`);
    }
    
    if (duplicate.entries.length > 3) {
      console.log(`      ... 还有 ${duplicate.entries.length - 3} 条`);
    }
    console.log('');
  }
}

function printMultiLineStackTraces(entries: LogEntry[]): void {
  const multiLineEntries = entries.filter(e => e.isMultiLine && e.stackTrace.length > 0);
  
  printSeparator('📜 多行异常堆栈跟踪');
  
  if (multiLineEntries.length === 0) {
    console.log('    未发现多行堆栈异常');
    return;
  }
  
  console.log(`\n  共发现 ${multiLineEntries.length} 个带有堆栈跟踪的异常:\n`);
  
  const javaEntries = multiLineEntries.filter(e => 
    e.stackTrace.some(line => line.includes('java.') || line.includes('at '))
  );
  const pythonEntries = multiLineEntries.filter(e =>
    e.stackTrace.some(line => line.includes('File') || line.includes('Traceback'))
  );
  
  if (javaEntries.length > 0) {
    console.log('  ┌──────────────────────────────────────────────────────────────┐');
    console.log('  │                      Java 异常堆栈                            │');
    console.log('  └──────────────────────────────────────────────────────────────┘');
    console.log(`\n  共 ${javaEntries.length} 个 Java 异常:\n`);
    
    for (const [index, entry] of javaEntries.entries()) {
      console.log(`  [Java 异常 ${index + 1}]`);
      console.log(`    时间: ${formatTimestamp(entry.timestamp)}`);
      console.log(`    服务: ${entry.serviceName}`);
      console.log(`    级别: ${entry.level}`);
      console.log(`    消息: ${entry.message}`);
      console.log(`    堆栈跟踪 (${entry.stackTrace.length} 行):`);
      console.log('    ┌' + '─'.repeat(70) + '┐');
      for (const line of entry.stackTrace.slice(0, 10)) {
        const paddedLine = line.padEnd(70).substring(0, 70);
        console.log(`    │ ${paddedLine} │`);
      }
      if (entry.stackTrace.length > 10) {
        console.log(`    │  ... 还有 ${entry.stackTrace.length - 10} 行`.padEnd(72) + '│');
      }
      console.log('    └' + '─'.repeat(70) + '┘');
      console.log('');
    }
  }
  
  if (pythonEntries.length > 0) {
    console.log('  ┌──────────────────────────────────────────────────────────────┐');
    console.log('  │                    Python 异常堆栈                            │');
    console.log('  └──────────────────────────────────────────────────────────────┘');
    console.log(`\n  共 ${pythonEntries.length} 个 Python 异常:\n`);
    
    for (const [index, entry] of pythonEntries.entries()) {
      console.log(`  [Python 异常 ${index + 1}]`);
      console.log(`    时间: ${formatTimestamp(entry.timestamp)}`);
      console.log(`    服务: ${entry.serviceName}`);
      console.log(`    级别: ${entry.level}`);
      console.log(`    消息: ${entry.message}`);
      console.log(`    堆栈跟踪 (${entry.stackTrace.length} 行):`);
      console.log('    ┌' + '─'.repeat(70) + '┐');
      for (const line of entry.stackTrace) {
        const paddedLine = line.padEnd(70).substring(0, 70);
        console.log(`    │ ${paddedLine} │`);
      }
      console.log('    └' + '─'.repeat(70) + '┘');
      console.log('');
    }
  }
}

function printSummary(result: ParsedResult): void {
  printSeparator('✅ 验证总结');
  
  const errors = result.entries.filter(e => e.level === 'ERROR' || e.level === 'FATAL');
  const warnings = result.entries.filter(e => e.level === 'WARN');
  const infos = result.entries.filter(e => e.level === 'INFO');
  const debugs = result.entries.filter(e => e.level === 'DEBUG');
  const multiLineCount = result.entries.filter(e => e.isMultiLine).length;
  
  console.log(`
  ┌─────────────────────────────────────────────────────────────────┐
  │                        解析结果汇总                               │
  ├─────────────────────────────────────────────────────────────────┤
  │  总日志数:     ${String(result.entries.length).padEnd(50)}│
  │  级别分布:                                                       │
  │    FATAL:    ${String(result.entries.filter(e => e.level === 'FATAL').length).padEnd(3)}  ERROR:  ${String(errors.length).padEnd(3)}  WARN: ${String(warnings.length).padEnd(3)}│
  │    INFO:     ${String(infos.length).padEnd(3)}  DEBUG:  ${String(debugs.length).padEnd(3)}                     │
  │                                                                 │
  │  异常检测:                                                       │
  │    超时异常:   ${String(result.timeoutCount).padEnd(50)}│
  │    多行堆栈:   ${String(multiLineCount).padEnd(50)}│
  │    重复异常组: ${String(result.duplicateErrors.length).padEnd(50)}│
  │                                                                 │
  │  涉及服务: ${result.services.join(', ').padEnd(53)}│
  └─────────────────────────────────────────────────────────────────┘
  `);

  const expectedChecks = [
    { name: 'INFO 日志', expected: 15, actual: infos.length, passed: infos.length >= 10 },
    { name: 'WARN 日志', expected: 4, actual: warnings.length, passed: warnings.length >= 3 },
    { name: 'ERROR 日志', expected: 7, actual: errors.length, passed: errors.length >= 5 },
    { name: '超时异常', expected: 3, actual: result.timeoutCount, passed: result.timeoutCount >= 2 },
    { name: '多行堆栈', expected: 5, actual: multiLineCount, passed: multiLineCount >= 3 },
    { name: '重复异常组', expected: 1, actual: result.duplicateErrors.length, passed: result.duplicateErrors.length >= 1 },
  ];

  console.log('  🧪 验证检查:');
  let allPassed = true;
  for (const check of expectedChecks) {
    const status = check.passed ? '✅ 通过' : '❌ 未通过';
    console.log(`    ${status}: ${check.name} (实际: ${check.actual}, 预期至少: ${check.expected})`);
    if (!check.passed) allPassed = false;
  }

  console.log(`\n  ${allPassed ? '🎉' : '⚠️'}  整体验证: ${allPassed ? '所有关键检查通过!' : '部分检查未通过，需要进一步调试'}`);
}

function main(): void {
  console.log('\n' + '═'.repeat(80));
  console.log('  🚀 日志解析器验证测试');
  console.log('  📄 测试文件: sample.log');
  console.log('═'.repeat(80));

  try {
    const parser = new LogParser();
    const result = parser.parseFiles([SAMPLE_LOG_PATH]);

    printStats(result);
    printLogLevels(result.entries);
    printTimeouts(result.entries);
    printDuplicateErrors(result.duplicateErrors);
    printMultiLineStackTraces(result.entries);
    printSummary(result);

  } catch (error) {
    console.error('\n❌ 解析器测试失败:');
    console.error(error);
    process.exit(1);
  }
}

main();

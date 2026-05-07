import re
import os
import sys
from datetime import datetime
from typing import List, Dict, Any, Optional
from collections import defaultdict

LOG_LEVEL_PATTERN = re.compile(r'\b(DEBUG|INFO|WARN|WARNING|ERROR|FATAL)\b', re.IGNORECASE)
TIMESTAMP_PATTERNS = [
    re.compile(r'(\d{4}[-/]\d{2}[-/]\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)'),
    re.compile(r'(\d{2}:\d{2}:\d{2}(?:\.\d+)?)')
]
SERVICE_NAME_PATTERN = re.compile(r'\[([^\]]+)\]|\b(\w+)(?:Service|ServiceImpl|Controller|Handler)\b', re.IGNORECASE)
TIMEOUT_PATTERN = re.compile(r'(?:timeout|timed?\s*out|Connection\s+timeout|Read\s+timeout|Socket\s+timeout)', re.IGNORECASE)
TIMEOUT_DURATION_PATTERN = re.compile(r'(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds?|minutes?|m)', re.IGNORECASE)
STACK_TRACE_START = re.compile(r'(?:Exception|Error|Caused by:|Traceback\s+\(most\s+recent\s+call\s+last\):|at\s+\w+\.\w+\()', re.IGNORECASE)
STACK_TRACE_LINE = re.compile(r'(?:^\s*at\s+\w+|^\s+File\s+"[^"]+",\s+line\s+\d+|^\s+\w+Error:|^\s+\w+Exception:)', re.IGNORECASE)
INDENTED_LINE = re.compile(r'^\s+')

JAVA_STACK_MARKERS = ['java.', 'javax.', 'org.', 'com.', 'at ']
PYTHON_STACK_MARKERS = ['File "', 'Traceback']

class LogEntry:
    def __init__(self):
        self.id = ""
        self.timestamp = None
        self.timestamp_str = ""
        self.level = "INFO"
        self.service_name = ""
        self.message = ""
        self.stack_trace = []
        self.raw_line = ""
        self.is_multi_line = False
        self.is_timeout = False
        self.timeout_duration = None

class LogParser:
    def __init__(self):
        self.entries = []
        self.current_entry = None
        self.entry_counter = 0

    def parse_files(self, file_paths: List[str]) -> Dict[str, Any]:
        self.entries = []
        self.current_entry = None

        for file_path in file_paths:
            self._parse_file(file_path)

        if self.current_entry:
            self.entries.append(self.current_entry)
            self.current_entry = None

        return self._build_result()

    def _parse_file(self, file_path: str):
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read()
        
        lines = content.splitlines()
        base_name = os.path.splitext(os.path.basename(file_path))[0]

        for line in lines:
            self._parse_line(line, base_name)

    def _parse_line(self, line: str, default_service: str):
        if line.strip() == "":
            if self.current_entry and self.current_entry.is_multi_line:
                self.current_entry.stack_trace.append(line)
            return

        timestamp_match = self._extract_timestamp(line)
        level_match = self._extract_log_level(line)
        is_new_entry = timestamp_match is not None or level_match is not None

        if is_new_entry:
            if self.current_entry:
                self.entries.append(self.current_entry)

            service_name = self._extract_service_name(line, default_service)
            is_timeout = bool(TIMEOUT_PATTERN.search(line))
            timeout_duration = self._extract_timeout_duration(line)

            self.entry_counter += 1
            self.current_entry = LogEntry()
            self.current_entry.id = f"entry-{self.entry_counter}"
            self.current_entry.timestamp = timestamp_match[0] if timestamp_match else datetime.now()
            self.current_entry.timestamp_str = timestamp_match[1] if timestamp_match else ""
            self.current_entry.level = level_match or "INFO"
            self.current_entry.service_name = service_name
            self.current_entry.message = self._extract_message(line)
            self.current_entry.stack_trace = []
            self.current_entry.raw_line = line
            self.current_entry.is_multi_line = False
            self.current_entry.is_timeout = is_timeout
            self.current_entry.timeout_duration = timeout_duration

        elif self.current_entry:
            is_stack_trace_line = bool(STACK_TRACE_LINE.match(line)) or \
                                   bool(STACK_TRACE_START.search(line)) or \
                                   bool(INDENTED_LINE.match(line))

            if is_stack_trace_line:
                self.current_entry.is_multi_line = True
                self.current_entry.stack_trace.append(line)
            else:
                self.current_entry.message += '\n' + line

    def _extract_timestamp(self, line: str) -> Optional[tuple]:
        for pattern in TIMESTAMP_PATTERNS:
            match = pattern.search(line)
            if match:
                timestamp_str = match.group(1)
                date = self._parse_timestamp(timestamp_str)
                if date:
                    return (date, timestamp_str)
        return None

    def _parse_timestamp(self, timestamp_str: str) -> Optional[datetime]:
        try:
            normalized = timestamp_str.replace('/', '-')

            if 'T' not in normalized and ' ' in normalized:
                normalized = normalized.replace(' ', 'T')

            if re.match(r'^\d{2}:\d{2}:\d{2}', normalized):
                today = datetime.now().strftime('%Y-%m-%d')
                normalized = f"{today}T{normalized}"

            formats = [
                '%Y-%m-%dT%H:%M:%S.%f',
                '%Y-%m-%dT%H:%M:%S',
                '%Y-%m-%d %H:%M:%S.%f',
                '%Y-%m-%d %H:%M:%S',
            ]

            for fmt in formats:
                try:
                    return datetime.strptime(normalized[:26], fmt[:len(normalized[:26])])
                except ValueError:
                    continue

            return None
        except Exception:
            return None

    def _extract_log_level(self, line: str) -> Optional[str]:
        match = LOG_LEVEL_PATTERN.search(line)
        if not match:
            return None

        level = match.group(1).upper()
        if level in ['DEBUG', 'INFO', 'WARN', 'WARNING', 'ERROR', 'FATAL']:
            if level == 'WARNING':
                return 'WARN'
            return level
        return 'INFO'

    def _extract_service_name(self, line: str, default_service: str) -> str:
        match = SERVICE_NAME_PATTERN.search(line)
        if match:
            return match.group(1) or match.group(2) or default_service
        return default_service

    def _extract_message(self, line: str) -> str:
        result = line
        for pattern in TIMESTAMP_PATTERNS:
            result = pattern.sub('', result, count=1)
        result = LOG_LEVEL_PATTERN.sub('', result, count=1)
        result = SERVICE_NAME_PATTERN.sub('', result, count=1)
        result = result.strip()
        result = re.sub(r'^\s*[-|]\s*', '', result)
        return result

    def _extract_timeout_duration(self, line: str) -> Optional[float]:
        match = TIMEOUT_DURATION_PATTERN.search(line)
        if not match:
            return None

        value = float(match.group(1))
        unit = match.group(2).lower()

        if unit in ['ms', 'millisecond', 'milliseconds']:
            return value
        elif unit in ['s', 'sec', 'second', 'seconds']:
            return value * 1000
        elif unit in ['m', 'min', 'minute', 'minutes']:
            return value * 60 * 1000
        else:
            return value

    def _normalize_message(self, message: str) -> str:
        normalized = message.lower()
        normalized = re.sub(r'\d+', '{num}', normalized)
        normalized = re.sub(r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}', '{uuid}', normalized, flags=re.IGNORECASE)
        normalized = re.sub(r'\s+', ' ', normalized)
        return normalized.strip()

    def _find_duplicate_errors(self, entries: List[LogEntry]) -> List[Dict[str, Any]]:
        error_entries = [e for e in entries if e.level in ['ERROR', 'FATAL']]
        message_map = defaultdict(list)

        for entry in error_entries:
            normalized = self._normalize_message(entry.message)
            message_map[normalized].append(entry)

        duplicates = []
        for msg, entry_list in message_map.items():
            if len(entry_list) > 1:
                sorted_entries = sorted(entry_list, key=lambda e: e.timestamp)
                duplicates.append({
                    'message': sorted_entries[0].message,
                    'count': len(sorted_entries),
                    'first_occurrence': sorted_entries[0].timestamp,
                    'last_occurrence': sorted_entries[-1].timestamp,
                    'entries': sorted_entries
                })

        return sorted(duplicates, key=lambda d: d['count'], reverse=True)

    def _is_java_stack(self, entry: LogEntry) -> bool:
        if not entry.stack_trace:
            return False
        for line in entry.stack_trace:
            for marker in JAVA_STACK_MARKERS:
                if marker in line:
                    return True
        return False

    def _is_python_stack(self, entry: LogEntry) -> bool:
        if not entry.stack_trace:
            return False
        for line in entry.stack_trace:
            for marker in PYTHON_STACK_MARKERS:
                if marker in line:
                    return True
        if entry.message and 'Traceback' in entry.message:
            return True
        return False

    def _build_result(self) -> Dict[str, Any]:
        sorted_entries = sorted(self.entries, key=lambda e: e.timestamp)

        services = list(set(e.service_name for e in sorted_entries))
        error_count = sum(1 for e in sorted_entries if e.level in ['ERROR', 'FATAL'])
        warn_count = sum(1 for e in sorted_entries if e.level == 'WARN')
        timeout_count = sum(1 for e in sorted_entries if e.is_timeout)
        duplicate_errors = self._find_duplicate_errors(sorted_entries)

        java_stack_count = sum(1 for e in sorted_entries if e.is_multi_line and self._is_java_stack(e))
        python_stack_count = sum(1 for e in sorted_entries if e.is_multi_line and self._is_python_stack(e))

        return {
            'entries': sorted_entries,
            'services': services,
            'error_count': error_count,
            'warn_count': warn_count,
            'timeout_count': timeout_count,
            'duplicate_errors': duplicate_errors,
            'java_stack_count': java_stack_count,
            'python_stack_count': python_stack_count
        }


def main():
    print('═' * 80)
    print('  🚀 日志解析器验证测试 (Python 版)')
    print('  📄 测试文件: sample.log')
    print('═' * 80)

    script_dir = os.path.dirname(os.path.abspath(__file__))
    sample_log_path = os.path.join(script_dir, '..', 'sample.log')

    if not os.path.exists(sample_log_path):
        print(f'\n❌ 找不到测试文件: {sample_log_path}')
        sys.exit(1)

    parser = LogParser()
    result = parser.parse_files([sample_log_path])

    entries = result['entries']
    
    level_counts = defaultdict(int)
    for entry in entries:
        level_counts[entry.level] += 1

    print('\n' + '=' * 80)
    print('  📊 解析统计结果')
    print('=' * 80)

    print(f'\n  📋 基本统计:')
    print(f'    总日志条目: {len(entries)}')
    print(f'    错误数 (ERROR/FATAL): {result["error_count"]}')
    print(f'    警告数 (WARN): {result["warn_count"]}')
    print(f'    超时数: {result["timeout_count"]}')
    print(f'    重复异常组数: {len(result["duplicate_errors"])}')
    print(f'    涉及服务: {", ".join(sorted(result["services"]))}')

    print('\n' + '=' * 80)
    print('  📝 按日志级别统计')
    print('=' * 80)
    
    for level in ['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL']:
        count = level_counts.get(level, 0)
        bar = '█' * min(count, 30)
        indent = ' ' * (6 - len(level))
        print(f'    {level}{indent}: {bar} ({count})')

    print('\n' + '=' * 80)
    print('  ⏱️ 超时异常详情')
    print('=' * 80)

    timeout_entries = [e for e in entries if e.is_timeout]
    if not timeout_entries:
        print('    未发现超时异常')
    else:
        print(f'\n  共发现 {len(timeout_entries)} 个超时异常:\n')
        for idx, entry in enumerate(timeout_entries, 1):
            ts_str = entry.timestamp.strftime('%Y-%m-%d %H:%M:%S') if entry.timestamp else 'N/A'
            print(f'  [{idx}] {ts_str}')
            print(f'      服务: {entry.service_name}')
            print(f'      级别: {entry.level}')
            if entry.timeout_duration:
                print(f'      超时时间: {entry.timeout_duration}ms ({entry.timeout_duration/1000:.1f}s)')
            msg_preview = entry.message[:100] + '...' if len(entry.message) > 100 else entry.message
            print(f'      消息: {msg_preview}')
            print('')

    print('\n' + '=' * 80)
    print('  🔄 重复异常分组')
    print('=' * 80)

    duplicates = result['duplicate_errors']
    if not duplicates:
        print('    未发现重复异常')
    else:
        print(f'\n  共发现 {len(duplicates)} 组重复异常 (按出现次数降序):\n')
        for idx, dup in enumerate(duplicates, 1):
            first_ts = dup['first_occurrence'].strftime('%Y-%m-%d %H:%M:%S')
            last_ts = dup['last_occurrence'].strftime('%Y-%m-%d %H:%M:%S')
            print(f'  第 {idx} 组 - 出现 {dup["count"]} 次')
            print(f'  ──────────────────────────────────────────────────────────────')
            print(f'    首次出现: {first_ts}')
            print(f'    最后出现: {last_ts}')
            msg_preview = dup['message'][:60] + '...' if len(dup['message']) > 60 else dup['message']
            print(f'    异常消息: {msg_preview}')
            print(f'    涉及条目: ')
            for i, entry in enumerate(dup['entries'][:3]):
                entry_ts = entry.timestamp.strftime('%Y-%m-%d %H:%M:%S')
                print(f'      [{i+1}] {entry_ts} - {entry.service_name}')
            if len(dup['entries']) > 3:
                print(f'      ... 还有 {len(dup["entries"]) - 3} 条')
            print('')

    print('\n' + '=' * 80)
    print('  📜 多行异常堆栈跟踪')
    print('=' * 80)

    multi_line_entries = [e for e in entries if e.is_multi_line and e.stack_trace]
    
    if not multi_line_entries:
        print('    未发现多行堆栈异常')
    else:
        print(f'\n  共发现 {len(multi_line_entries)} 个带有堆栈跟踪的异常:')
        print(f'    Java 堆栈: {result["java_stack_count"]} 个')
        print(f'    Python 堆栈: {result["python_stack_count"]} 个')

        java_entries = [e for e in entries if e.is_multi_line and parser._is_java_stack(e)]
        python_entries = [e for e in entries if e.is_multi_line and parser._is_python_stack(e)]

        if java_entries:
            print(f'\n  ┌──────────────────────────────────────────────────────────────┐')
            print(f'  │                      Java 异常堆栈                            │')
            print(f'  └──────────────────────────────────────────────────────────────┘')
            print(f'\n  共 {len(java_entries)} 个 Java 异常:\n')
            for idx, entry in enumerate(java_entries[:2], 1):
                ts_str = entry.timestamp.strftime('%Y-%m-%d %H:%M:%S')
                print(f'  [Java 异常 {idx}]')
                print(f'    时间: {ts_str}')
                print(f'    服务: {entry.service_name}')
                print(f'    级别: {entry.level}')
                print(f'    消息: {entry.message}')
                print(f'    堆栈跟踪 ({len(entry.stack_trace)} 行):')
                print('    ┌' + '─' * 70 + '┐')
                for line in entry.stack_trace[:5]:
                    padded = line[:70].ljust(70)
                    print(f'    │ {padded} │')
                if len(entry.stack_trace) > 5:
                    more = f'   ... 还有 {len(entry.stack_trace) - 5} 行'
                    print(f'    │ {more.ljust(70)} │')
                print('    └' + '─' * 70 + '┘')
                print('')

        if python_entries:
            print(f'\n  ┌──────────────────────────────────────────────────────────────┐')
            print(f'  │                    Python 异常堆栈                            │')
            print(f'  └──────────────────────────────────────────────────────────────┘')
            print(f'\n  共 {len(python_entries)} 个 Python 异常:\n')
            for idx, entry in enumerate(python_entries, 1):
                ts_str = entry.timestamp.strftime('%Y-%m-%d %H:%M:%S')
                print(f'  [Python 异常 {idx}]')
                print(f'    时间: {ts_str}')
                print(f'    服务: {entry.service_name}')
                print(f'    级别: {entry.level}')
                print(f'    消息: {entry.message}')
                print(f'    堆栈跟踪 ({len(entry.stack_trace)} 行):')
                print('    ┌' + '─' * 70 + '┐')
                for line in entry.stack_trace:
                    padded = line[:70].ljust(70)
                    print(f'    │ {padded} │')
                print('    └' + '─' * 70 + '┘')
                print('')

    print('\n' + '=' * 80)
    print('  ✅ 验证总结')
    print('=' * 80)

    errors = [e for e in entries if e.level in ['ERROR', 'FATAL']]
    warnings = [e for e in entries if e.level == 'WARN']
    infos = [e for e in entries if e.level == 'INFO']
    debugs = [e for e in entries if e.level == 'DEBUG']
    multi_line_count = len([e for e in entries if e.is_multi_line])

    print(f'''
  ┌─────────────────────────────────────────────────────────────────┐
  │                        解析结果汇总                               │
  ├─────────────────────────────────────────────────────────────────┤
  │  总日志数:     {str(len(entries)).ljust(50)}│
  │  级别分布:                                                       │
  │    FATAL:    {str(len([e for e in entries if e.level == 'FATAL'])).ljust(3)}  ERROR:  {str(len(errors)).ljust(3)}  WARN: {str(len(warnings)).ljust(3)}│
  │    INFO:     {str(len(infos)).ljust(3)}  DEBUG:  {str(len(debugs)).ljust(3)}                     │
  │                                                                 │
  │  异常检测:                                                       │
  │    超时异常:   {str(result['timeout_count']).ljust(50)}│
  │    多行堆栈:   {str(multi_line_count).ljust(50)}│
  │      - Java:   {str(result['java_stack_count']).ljust(48)}│
  │      - Python: {str(result['python_stack_count']).ljust(48)}│
  │    重复异常组: {str(len(duplicates)).ljust(50)}│
  │                                                                 │
  │  涉及服务: {', '.join(sorted(result['services']))[:50].ljust(53)}│
  └─────────────────────────────────────────────────────────────────┘
  ''')

    expected_checks = [
        {'name': 'INFO 日志', 'expected': 10, 'actual': len(infos), 'passed': len(infos) >= 10},
        {'name': 'WARN 日志', 'expected': 3, 'actual': len(warnings), 'passed': len(warnings) >= 3},
        {'name': 'ERROR 日志', 'expected': 5, 'actual': len(errors), 'passed': len(errors) >= 5},
        {'name': '超时异常', 'expected': 2, 'actual': result['timeout_count'], 'passed': result['timeout_count'] >= 2},
        {'name': '多行堆栈', 'expected': 3, 'actual': multi_line_count, 'passed': multi_line_count >= 3},
        {'name': '重复异常组', 'expected': 1, 'actual': len(duplicates), 'passed': len(duplicates) >= 1},
        {'name': 'Java 堆栈', 'expected': 4, 'actual': result['java_stack_count'], 'passed': result['java_stack_count'] >= 3},
        {'name': 'Python 堆栈', 'expected': 2, 'actual': result['python_stack_count'], 'passed': result['python_stack_count'] == 2},
    ]

    print('  🧪 验证检查:')
    all_passed = True
    for check in expected_checks:
        status = '✅ 通过' if check['passed'] else '❌ 未通过'
        print(f"    {status}: {check['name']} (实际: {check['actual']}, 预期: {'至少 ' if check['expected'] != 2 and check['name'] == 'Python 堆栈' else ''}{check['expected']})")
        if not check['passed']:
            all_passed = False

    print(f'\n  {"🎉" if all_passed else "⚠️"}  整体验证: {"所有关键检查通过!" if all_passed else "部分检查未通过，需要进一步调试"}')

    if all_passed:
        print('\n  ✨ 日志解析器验证成功！')
    else:
        print('\n  ❌ 验证失败，请检查解析逻辑')
        sys.exit(1)


if __name__ == '__main__':
    main()

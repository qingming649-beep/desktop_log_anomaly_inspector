import { LogEntry } from '../types';

interface TimelineViewProps {
  entries: LogEntry[];
  selectedEntry: LogEntry | null;
  onSelectEntry: (entry: LogEntry) => void;
}

export default function TimelineView({ entries, selectedEntry, onSelectEntry }: TimelineViewProps) {
  if (entries.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon">📭</div>
        <h3>没有找到匹配的日志</h3>
        <p>尝试调整筛选条件</p>
      </div>
    );
  }

  return (
    <div className="timeline-view">
      <div className="timeline-header">
        <span className="timeline-count">{entries.length} 条日志</span>
      </div>
      <div className="timeline-list">
        {entries.map((entry, index) => (
          <TimelineItem 
            key={entry.id}
            entry={entry}
            isSelected={selectedEntry?.id === entry.id}
            isFirst={index === 0}
            isLast={index === entries.length - 1}
            onClick={() => onSelectEntry(entry)}
          />
        ))}
      </div>
    </div>
  );
}

interface TimelineItemProps {
  entry: LogEntry;
  isSelected: boolean;
  isFirst: boolean;
  isLast: boolean;
  onClick: () => void;
}

function TimelineItem({ entry, isSelected, isFirst, isLast, onClick }: TimelineItemProps) {
  const levelColors: Record<string, string> = {
    'DEBUG': 'level-debug',
    'INFO': 'level-info',
    'WARN': 'level-warn',
    'ERROR': 'level-error',
    'FATAL': 'level-fatal'
  };

  const levelLabels: Record<string, string> = {
    'DEBUG': 'D',
    'INFO': 'I',
    'WARN': 'W',
    'ERROR': 'E',
    'FATAL': 'F'
  };

  return (
    <div 
      className={`timeline-item ${levelColors[entry.level]} ${isSelected ? 'selected' : ''}`}
      onClick={onClick}
    >
      <div className="timeline-line">
        <div className="timeline-dot"></div>
        {!isLast && <div className="timeline-connector"></div>}
      </div>
      
      <div className="timeline-content">
        <div className="timeline-header-row">
          <span className={`level-badge ${levelColors[entry.level]}`}>
            {levelLabels[entry.level]}
          </span>
          <span className="timestamp">{entry.timestampStr}</span>
          <span className="service-badge">{entry.serviceName}</span>
          {entry.isTimeout && (
            <span className="timeout-badge">⏱️ 超时</span>
          )}
          {entry.isMultiLine && (
            <span className="multiline-badge">📜 多栈</span>
          )}
        </div>
        
        <div className="timeline-message">
          {entry.message.length > 200 ? entry.message.substring(0, 200) + '...' : entry.message}
        </div>
        
        <div className="timeline-tags">
          {entry.timeoutDuration && (
            <span className="duration-tag">
              超时时间: {entry.timeoutDuration}ms
            </span>
          )}
          {entry.stackTrace.length > 0 && (
            <span className="stack-tag">
              堆栈: {entry.stackTrace.length} 行
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

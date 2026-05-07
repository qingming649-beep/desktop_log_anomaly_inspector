import { useState } from 'react';
import { DuplicateError, LogEntry } from '../types';

interface DuplicateErrorsPanelProps {
  duplicateErrors: DuplicateError[];
  onSelectEntry: (entry: LogEntry) => void;
}

export default function DuplicateErrorsPanel({ duplicateErrors, onSelectEntry }: DuplicateErrorsPanelProps) {
  if (duplicateErrors.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon success">✅</div>
        <h3>没有发现重复异常</h3>
        <p>所有错误都是唯一的</p>
      </div>
    );
  }

  return (
    <div className="duplicates-panel">
      <div className="duplicates-header">
        <h3>发现 {duplicateErrors.length} 个重复异常</h3>
        <span className="duplicates-subtitle">按出现次数降序排列</span>
      </div>
      
      <div className="duplicates-list">
        {duplicateErrors.map((duplicate, index) => (
          <DuplicateErrorCard 
            key={index}
            duplicate={duplicate}
            onSelectEntry={onSelectEntry}
          />
        ))}
      </div>
    </div>
  );
}

interface DuplicateErrorCardProps {
  duplicate: DuplicateError;
  onSelectEntry: (entry: LogEntry) => void;
}

function DuplicateErrorCard({ duplicate, onSelectEntry }: DuplicateErrorCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="duplicate-card">
      <div 
        className="duplicate-card-header"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="duplicate-count">
          <span className="count-number">{duplicate.count}</span>
          <span className="count-label">次</span>
        </div>
        
        <div className="duplicate-info">
          <div className="duplicate-message">
            {duplicate.message.length > 150 ? duplicate.message.substring(0, 150) + '...' : duplicate.message}
          </div>
          <div className="duplicate-meta">
            <span className="meta-item">
              📅 首次: {formatTimestamp(duplicate.firstOccurrence)}
            </span>
            <span className="meta-item">
              📅 最后: {formatTimestamp(duplicate.lastOccurrence)}
            </span>
            <span className="meta-item">
              👆 点击展开查看详情
            </span>
          </div>
        </div>
        
        <div className={`expand-icon ${expanded ? 'expanded' : ''}`}>
          ▼
        </div>
      </div>
      
      {expanded && (
        <div className="duplicate-card-content">
          <div className="duplicate-samples">
            <h4>相关日志条目 (共 {duplicate.entries.length} 条)</h4>
            <div className="sample-list">
              {duplicate.entries.map((entry, idx) => (
                <div 
                  key={idx}
                  className="sample-item"
                  onClick={() => onSelectEntry(entry)}
                >
                  <span className="sample-time">{entry.timestampStr}</span>
                  <span className="sample-service">{entry.serviceName}</span>
                  <span className="sample-preview">
                    {entry.message.length > 100 ? entry.message.substring(0, 100) + '...' : entry.message}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatTimestamp(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return isoString;
  }
}

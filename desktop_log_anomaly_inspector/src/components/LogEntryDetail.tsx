import { LogEntry } from '../types';

interface LogEntryDetailProps {
  entry: LogEntry;
  onClose: () => void;
}

export default function LogEntryDetail({ entry, onClose }: LogEntryDetailProps) {
  const levelColors: Record<string, string> = {
    'DEBUG': 'level-debug',
    'INFO': 'level-info',
    'WARN': 'level-warn',
    'ERROR': 'level-error',
    'FATAL': 'level-fatal'
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      alert('已复制到剪贴板');
    });
  };

  const getFullContent = () => {
    let content = `[${entry.level}] ${entry.timestampStr} - ${entry.serviceName}\n`;
    content += `消息: ${entry.message}\n`;
    if (entry.stackTrace.length > 0) {
      content += `\n堆栈跟踪:\n${entry.stackTrace.join('\n')}\n`;
    }
    return content;
  };

  return (
    <div className="detail-panel">
      <div className="detail-header">
        <h3>日志详情</h3>
        <div className="detail-actions">
          <button 
            className="icon-btn"
            onClick={() => copyToClipboard(getFullContent())}
            title="复制全部"
          >
            📋 复制
          </button>
          <button 
            className="icon-btn"
            onClick={onClose}
            title="关闭"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="detail-content">
        <div className="detail-section">
          <h4>基本信息</h4>
          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">级别</span>
              <span className={`detail-value ${levelColors[entry.level]}`}>{entry.level}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">时间</span>
              <span className="detail-value">{entry.timestampStr}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">服务</span>
              <span className="detail-value">{entry.serviceName}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">ID</span>
              <span className="detail-value code">{entry.id}</span>
            </div>
          </div>
        </div>

        {(entry.isTimeout || entry.timeoutDuration) && (
          <div className="detail-section highlight">
            <h4>⏱️ 超时信息</h4>
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">是否超时</span>
                <span className="detail-value error">{entry.isTimeout ? '是' : '否'}</span>
              </div>
              {entry.timeoutDuration && (
                <div className="detail-item">
                  <span className="detail-label">超时时间</span>
                  <span className="detail-value">{entry.timeoutDuration} ms</span>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="detail-section">
          <div className="section-header">
            <h4>消息内容</h4>
            <button 
              className="small-btn"
              onClick={() => copyToClipboard(entry.message)}
            >
              📋
            </button>
          </div>
          <div className="message-box">
            <pre>{entry.message}</pre>
          </div>
        </div>

        {entry.stackTrace.length > 0 && (
          <div className="detail-section">
            <div className="section-header">
              <h4>📜 堆栈跟踪 ({entry.stackTrace.length} 行)</h4>
              <button 
                className="small-btn"
                onClick={() => copyToClipboard(entry.stackTrace.join('\n'))}
              >
                📋
              </button>
            </div>
            <div className="stack-box">
              <pre>{entry.stackTrace.join('\n')}</pre>
            </div>
          </div>
        )}

        <div className="detail-section">
          <div className="section-header">
            <h4>原始日志行</h4>
            <button 
              className="small-btn"
              onClick={() => copyToClipboard(entry.rawLine)}
            >
              📋
            </button>
          </div>
          <div className="raw-box">
            <pre>{entry.rawLine}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}

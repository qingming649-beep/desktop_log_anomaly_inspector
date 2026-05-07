interface StatsPanelProps {
  totalEntries: number;
  errorCount: number;
  warnCount: number;
  timeoutCount: number;
  duplicateCount: number;
  filteredCount: number;
}

export default function StatsPanel({ 
  totalEntries, 
  errorCount, 
  warnCount, 
  timeoutCount, 
  duplicateCount,
  filteredCount 
}: StatsPanelProps) {
  return (
    <div className="stats-panel">
      <div className="stat-card">
        <div className="stat-icon total">📋</div>
        <div className="stat-info">
          <div className="stat-value">{filteredCount}</div>
          <div className="stat-label">显示条目</div>
        </div>
        <div className="stat-subtext">共 {totalEntries} 条</div>
      </div>
      
      <div className="stat-card">
        <div className="stat-icon error">❌</div>
        <div className="stat-info">
          <div className="stat-value">{errorCount}</div>
          <div className="stat-label">错误</div>
        </div>
        {errorCount > 0 && (
          <div className="stat-badge error">需关注</div>
        )}
      </div>
      
      <div className="stat-card">
        <div className="stat-icon warn">⚠️</div>
        <div className="stat-info">
          <div className="stat-value">{warnCount}</div>
          <div className="stat-label">警告</div>
        </div>
      </div>
      
      <div className="stat-card">
        <div className="stat-icon timeout">⏱️</div>
        <div className="stat-info">
          <div className="stat-value">{timeoutCount}</div>
          <div className="stat-label">超时</div>
        </div>
        {timeoutCount > 0 && (
          <div className="stat-badge timeout">需关注</div>
        )}
      </div>
      
      <div className="stat-card">
        <div className="stat-icon duplicate">🔄</div>
        <div className="stat-info">
          <div className="stat-value">{duplicateCount}</div>
          <div className="stat-label">重复异常</div>
        </div>
        {duplicateCount > 0 && (
          <div className="stat-badge duplicate">需关注</div>
        )}
      </div>
    </div>
  );
}

interface HeaderProps {
  onSelectFiles: () => void;
  onExport: (format: 'json' | 'csv') => void;
  hasData: boolean;
  isLoading: boolean;
}

export default function Header({ onSelectFiles, onExport, hasData, isLoading }: HeaderProps) {
  return (
    <header className="header">
      <div className="header-content">
        <div className="logo">
          <span className="logo-icon">🔍</span>
          <h1>日志异常排查工具</h1>
        </div>
        <div className="header-actions">
          <button 
            className="primary-btn"
            onClick={onSelectFiles}
            disabled={isLoading}
          >
            📂 导入日志文件
          </button>
          {hasData && (
            <>
              <button 
                className="secondary-btn"
                onClick={() => onExport('json')}
              >
                📤 导出 JSON
              </button>
              <button 
                className="secondary-btn"
                onClick={() => onExport('csv')}
              >
                📊 导出 CSV
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

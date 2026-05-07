import { useState } from 'react';
import { ParsedResult, LogEntry, FilterOptions } from './types';
import Header from './components/Header';
import StatsPanel from './components/StatsPanel';
import FilterPanel from './components/FilterPanel';
import TimelineView from './components/TimelineView';
import DuplicateErrorsPanel from './components/DuplicateErrorsPanel';
import LogEntryDetail from './components/LogEntryDetail';
import './App.css';

function App() {
  const [parsedResult, setParsedResult] = useState<ParsedResult | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<LogEntry | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [filters, setFilters] = useState<FilterOptions>({
    keyword: '',
    serviceName: '',
    logLevel: '',
    showOnlyErrors: false,
    showOnlyTimeouts: false
  });
  const [activeTab, setActiveTab] = useState<'timeline' | 'duplicates'>('timeline');

  const handleSelectFiles = async () => {
    try {
      setIsLoading(true);
      const filePaths = await window.electronAPI.selectLogFiles();
      
      if (filePaths.length > 0) {
        const result = await window.electronAPI.parseLogFiles(filePaths);
        setParsedResult(result);
        setSelectedEntry(null);
        setFilters({
          keyword: '',
          serviceName: '',
          logLevel: '',
          showOnlyErrors: false,
          showOnlyTimeouts: false
        });
      }
    } catch (error) {
      console.error('Error selecting files:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExport = async (format: 'json' | 'csv') => {
    if (!parsedResult) return;
    
    try {
      const result = await window.electronAPI.exportSummary(parsedResult, format);
      if (result.success) {
        alert(`导出成功！`);
      } else {
        alert(`导出失败: ${result.error}`);
      }
    } catch (error) {
      console.error('Error exporting:', error);
      alert('导出失败');
    }
  };

  const filteredEntries = parsedResult ? applyFilters(parsedResult.entries, filters) : [];

  return (
    <div className="app">
      <Header 
        onSelectFiles={handleSelectFiles}
        onExport={handleExport}
        hasData={parsedResult !== null}
        isLoading={isLoading}
      />
      
      <main className="main-content">
        {!parsedResult && (
          <div className="welcome-screen">
            <div className="welcome-content">
              <h1>日志异常排查工具</h1>
              <p>导入服务日志文件，自动识别错误级别、接口超时、重复异常、多行异常堆栈</p>
              <button 
                className="primary-btn large"
                onClick={handleSelectFiles}
                disabled={isLoading}
              >
                {isLoading ? '加载中...' : '选择日志文件'}
              </button>
              <div className="features">
                <div className="feature">
                  <span className="feature-icon">📊</span>
                  <h3>智能解析</h3>
                  <p>自动识别日志格式、时间戳、错误级别</p>
                </div>
                <div className="feature">
                  <span className="feature-icon">🔍</span>
                  <h3>异常检测</h3>
                  <p>识别多行堆栈、接口超时、重复异常</p>
                </div>
                <div className="feature">
                  <span className="feature-icon">📈</span>
                  <h3>时间线展示</h3>
                  <p>按时间顺序展示所有日志事件</p>
                </div>
                <div className="feature">
                  <span className="feature-icon">📤</span>
                  <h3>导出报告</h3>
                  <p>导出 JSON 或 CSV 格式的异常摘要</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {parsedResult && (
          <div className="dashboard">
            <StatsPanel 
              totalEntries={parsedResult.entries.length}
              errorCount={parsedResult.errorCount}
              warnCount={parsedResult.warnCount}
              timeoutCount={parsedResult.timeoutCount}
              duplicateCount={parsedResult.duplicateErrors.length}
              filteredCount={filteredEntries.length}
            />

            <FilterPanel 
              services={parsedResult.services}
              filters={filters}
              onFilterChange={setFilters}
            />

            <div className="tab-bar">
              <button 
                className={`tab-btn ${activeTab === 'timeline' ? 'active' : ''}`}
                onClick={() => setActiveTab('timeline')}
              >
                时间线视图 ({filteredEntries.length})
              </button>
              <button 
                className={`tab-btn ${activeTab === 'duplicates' ? 'active' : ''}`}
                onClick={() => setActiveTab('duplicates')}
              >
                重复异常 ({parsedResult.duplicateErrors.length})
              </button>
            </div>

            <div className="content-area">
              {activeTab === 'timeline' && (
                <TimelineView 
                  entries={filteredEntries}
                  selectedEntry={selectedEntry}
                  onSelectEntry={setSelectedEntry}
                />
              )}
              {activeTab === 'duplicates' && (
                <DuplicateErrorsPanel 
                  duplicateErrors={parsedResult.duplicateErrors}
                  onSelectEntry={setSelectedEntry}
                />
              )}

              {selectedEntry && (
                <LogEntryDetail 
                  entry={selectedEntry}
                  onClose={() => setSelectedEntry(null)}
                />
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function applyFilters(entries: LogEntry[], filters: FilterOptions): LogEntry[] {
  return entries.filter(entry => {
    if (filters.keyword) {
      const keyword = filters.keyword.toLowerCase();
      const matchesMessage = entry.message.toLowerCase().includes(keyword);
      const matchesService = entry.serviceName.toLowerCase().includes(keyword);
      const matchesStack = entry.stackTrace.some(line => line.toLowerCase().includes(keyword));
      if (!matchesMessage && !matchesService && !matchesStack) return false;
    }

    if (filters.serviceName && entry.serviceName !== filters.serviceName) {
      return false;
    }

    if (filters.logLevel && entry.level !== filters.logLevel) {
      return false;
    }

    if (filters.showOnlyErrors && entry.level !== 'ERROR' && entry.level !== 'FATAL') {
      return false;
    }

    if (filters.showOnlyTimeouts && !entry.isTimeout) {
      return false;
    }

    return true;
  });
}

export default App;

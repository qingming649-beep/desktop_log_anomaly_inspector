import { FilterOptions } from '../types';

interface FilterPanelProps {
  services: string[];
  filters: FilterOptions;
  onFilterChange: (filters: FilterOptions) => void;
}

export default function FilterPanel({ services, filters, onFilterChange }: FilterPanelProps) {
  const handleChange = (key: keyof FilterOptions, value: string | boolean) => {
    onFilterChange({ ...filters, [key]: value });
  };

  const handleClear = () => {
    onFilterChange({
      keyword: '',
      serviceName: '',
      logLevel: '',
      showOnlyErrors: false,
      showOnlyTimeouts: false
    });
  };

  const hasActiveFilters = 
    filters.keyword || 
    filters.serviceName || 
    filters.logLevel || 
    filters.showOnlyErrors || 
    filters.showOnlyTimeouts;

  return (
    <div className="filter-panel">
      <div className="filter-section">
        <label className="filter-label">关键词搜索</label>
        <input
          type="text"
          className="filter-input"
          placeholder="输入关键词搜索消息、服务名、堆栈..."
          value={filters.keyword}
          onChange={(e) => handleChange('keyword', e.target.value)}
        />
      </div>

      <div className="filter-section">
        <label className="filter-label">服务名</label>
        <select
          className="filter-select"
          value={filters.serviceName}
          onChange={(e) => handleChange('serviceName', e.target.value)}
        >
          <option value="">全部服务</option>
          {services.map(service => (
            <option key={service} value={service}>{service}</option>
          ))}
        </select>
      </div>

      <div className="filter-section">
        <label className="filter-label">日志级别</label>
        <select
          className="filter-select"
          value={filters.logLevel}
          onChange={(e) => handleChange('logLevel', e.target.value)}
        >
          <option value="">全部级别</option>
          <option value="DEBUG">DEBUG</option>
          <option value="INFO">INFO</option>
          <option value="WARN">WARN</option>
          <option value="ERROR">ERROR</option>
          <option value="FATAL">FATAL</option>
        </select>
      </div>

      <div className="filter-section">
        <label className="filter-label">快速筛选</label>
        <div className="filter-toggles">
          <label className="toggle-label">
            <input
              type="checkbox"
              checked={filters.showOnlyErrors}
              onChange={(e) => handleChange('showOnlyErrors', e.target.checked)}
            />
            <span className="toggle-text">仅显示错误</span>
          </label>
          <label className="toggle-label">
            <input
              type="checkbox"
              checked={filters.showOnlyTimeouts}
              onChange={(e) => handleChange('showOnlyTimeouts', e.target.checked)}
            />
            <span className="toggle-text">仅显示超时</span>
          </label>
        </div>
      </div>

      {hasActiveFilters && (
        <button 
          className="clear-filter-btn"
          onClick={handleClear}
        >
          清除筛选
        </button>
      )}
    </div>
  );
}

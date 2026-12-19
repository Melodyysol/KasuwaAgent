import { useState } from 'react';
import { Search, Calendar, MessageCircle } from 'lucide-react';
import { formatDateTime } from '../../lib/format';
import type { AgentLog } from '../../types';

interface CustomerHistoryProps {
  agentLogs: AgentLog[];
  orders: any[];
  quotations: any[];
}

// Date range options
const DATE_RANGES = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7', label: 'Last 7 days' },
  { value: 'last30', label: 'Last 30 days' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
];

export function CustomerHistory({ agentLogs }: CustomerHistoryProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDateRange, setSelectedDateRange] = useState<string>('all');

  // Filter logs based on search term and date range
  const filteredLogs = agentLogs.filter(log => {
    // Check search term
    const matchesSearch = searchTerm === '' || 
      log.customerMessage.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.agentReply.toLowerCase().includes(searchTerm.toLowerCase());
    
    // Check date range
    if (selectedDateRange === 'all') return matchesSearch;
    
    const logDate = new Date(log.createdAt);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    switch (selectedDateRange) {
      case 'today':
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        return matchesSearch && logDate >= today && logDate < tomorrow;
      
      case 'yesterday':
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        return matchesSearch && logDate >= yesterday && logDate < today;
      
      case 'last7':
        const weekAgo = new Date(today);
        weekAgo.setDate(weekAgo.getDate() - 7);
        return matchesSearch && logDate >= weekAgo;
      
      case 'last30':
        const monthAgo = new Date(today);
        monthAgo.setDate(monthAgo.getDate() - 30);
        return matchesSearch && logDate >= monthAgo;
      
      case 'thisMonth':
        const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const firstOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        return matchesSearch && logDate >= firstOfMonth && logDate < firstOfNextMonth;
      
      case 'lastMonth':
        const firstOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const firstOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        return matchesSearch && logDate >= firstOfLastMonth && logDate < firstOfThisMonth;
      
      default:
        return matchesSearch;
    }
  });

  return (
    <div className="space-y-5">
      {/* Search and Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search customer messages or AI replies..."
              className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <select
            value={selectedDateRange}
            onChange={(e) => setSelectedDateRange(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-600 focus:outline-none cursor-pointer"
          >
            {DATE_RANGES.map((range) => (
              <option key={range.value} value={range.value}>
                {range.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Customer History List */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="border-b border-slate-200 p-5">
          <h2 className="text-lg font-bold text-slate-900">Customer Conversation History</h2>
          <p className="mt-1 text-sm text-slate-600">
            {filteredLogs.length} conversation{filteredLogs.length !== 1 ? 's' : ''} found
          </p>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center">
            <MessageCircle className="mx-auto h-12 w-12 text-slate-300" />
            <h3 className="mt-4 text-sm font-semibold text-slate-900">
              {searchTerm || selectedDateRange !== 'all' ? 'No conversations match your filters' : 'No customer conversations yet'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {searchTerm || selectedDateRange !== 'all'
                ? 'Try adjusting your search terms or date filter'
                : 'AI assistant interactions will appear here after customers send messages'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredLogs.map((log) => (
              <div key={log.id} className="p-5">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  <time className="text-xs text-slate-500">
                    {formatDateTime(log.createdAt)}
                  </time>
                </div>
                
                <div className="mt-2">
                  <p className="text-sm font-medium text-slate-900">Customer Message:</p>
                  <p className="mt-1 text-sm text-slate-700">{log.customerMessage}</p>
                </div>
                
                <div className="mt-2">
                  <p className="text-sm font-medium text-slate-900">AI Response:</p>
                  <p className="mt-1 text-sm text-slate-700">{log.agentReply}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
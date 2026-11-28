import React, { useState, useEffect } from 'react';
import { AuditLogEntry, User } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import {
  ShieldAlert,
  Download,
  Filter,
  Eye,
  Calendar,
  Clock
} from 'lucide-react';

interface Props {
  currentUser: User;
}

export const AuditPage: React.FC<Props> = ({ currentUser }) => {
  const { t, formatDate, language } = useI18n();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  useEffect(() => {
    loadLogs();
  }, [actionFilter, entityFilter, actorFilter]);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await api.getAuditLogs({
        action: actionFilter || undefined,
        entityType: entityFilter || undefined,
        actorEmail: actorFilter || undefined,
        limit: 100,
      });
      setLogs(res.logs);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      const res = await api.exportAuditLogs();
      const blob = new Blob([JSON.stringify(res.logs, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ortho_audit_export_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 rtl:space-x-reverse">
            <ShieldAlert className="w-5 h-5 text-purple-700" />
            <h2 className="font-bold text-base text-slate-900">{t('audit_title')}</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {t('audit_subtitle')}
          </p>
        </div>

        <button
          onClick={handleExport}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center space-x-1.5 rtl:space-x-reverse shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>{t('btn_export_audit')}</span>
        </button>
      </div>

      {/* Filter Row */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">{t('filter_action')}</label>
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="e.g. DECRYPT, CANCEL, RESCHEDULE"
            className="w-full px-3 py-1.5 border border-slate-200 rounded-xl bg-slate-50 outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">{t('entity_type')}</label>
          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-xl bg-slate-50 outline-none"
          >
            <option value="">{t('all')}</option>
            <option value="PATIENT">PATIENT</option>
            <option value="APPOINTMENT">APPOINTMENT</option>
            <option value="SURGERY">SURGERY</option>
            <option value="AUTH">AUTH</option>
            <option value="USER_PERMISSION">USER_PERMISSION</option>
            <option value="AVAILABILITY_RULE">AVAILABILITY_RULE</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">{t('actor_email')}</label>
          <input
            type="text"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            placeholder="e.g. doctor@ortho.local"
            className="w-full px-3 py-1.5 border border-slate-200 rounded-xl bg-slate-50 outline-none"
          />
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left rtl:text-right text-xs text-slate-600">
            <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-6 py-3">{t('timestamp')}</th>
                <th className="px-6 py-3">{t('actor')}</th>
                <th className="px-6 py-3">{t('action')}</th>
                <th className="px-6 py-3">{t('entity')}</th>
                <th className="px-6 py-3">{t('sanitized_details')}</th>
                <th className="px-6 py-3 text-right rtl:text-left">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">...</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">—</td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-6 py-3.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {formatDate(log.created_at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </td>

                    <td className="px-6 py-3.5 font-medium text-slate-900">
                      {log.actor_email}
                    </td>

                    <td className="px-6 py-3.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                        log.action.includes('DECRYPT') ? 'bg-red-100 text-red-800' :
                        log.action.includes('CANCEL') ? 'bg-amber-100 text-amber-800' :
                        log.action.includes('CREATED') ? 'bg-emerald-100 text-emerald-800' :
                        'bg-slate-100 text-slate-800'
                      }`}>
                        {log.action}
                      </span>
                    </td>

                    <td className="px-6 py-3.5 font-semibold text-slate-700">
                      {log.entity_type} {log.entity_id ? `(${log.entity_id.slice(0, 8)}...)` : ''}
                    </td>

                    <td className="px-6 py-3.5 font-mono text-[11px] text-slate-600 max-w-xs truncate">
                      {log.sanitized_change_data ? (
                        <button
                          onClick={() => setSelectedLog(log)}
                          className="text-brand-600 hover:underline truncate"
                        >
                          {JSON.stringify(log.sanitized_change_data)}
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>

                    <td className="px-6 py-3.5 text-right rtl:text-left font-mono text-[11px] text-slate-400">
                      {log.client_ip || '127.0.0.1'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payload Modal */}
      {selectedLog && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 text-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900 flex items-center justify-between">
              <span>{t('sanitized_details')}</span>
              <span className="font-mono text-xs font-normal text-slate-400">{selectedLog.action}</span>
            </h3>

            <div className="bg-slate-950 text-emerald-400 p-4 rounded-xl font-mono text-[11px] overflow-x-auto max-h-80" dir="ltr">
              <pre>{JSON.stringify(selectedLog.sanitized_change_data, null, 2)}</pre>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium"
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

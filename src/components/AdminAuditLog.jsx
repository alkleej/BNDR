import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';

const PAGE_SIZE = 50;
const actionLabels = { approved: 'اعتماد تسليم', needs_revision: 'طلب تعديل', rejected: 'رفض تسليم', teacher_archived: 'أرشفة معلم', teacher_restored: 'استعادة معلم', teacher_created: 'إنشاء حساب معلم', teacher_updated: 'تعديل بيانات معلم', task_created: 'إنشاء تكليف', task_updated: 'تعديل تكليف', task_activated: 'إعادة تفعيل تكليف', task_deactivated: 'إيقاف تكليف', technical_visit_created: 'إنشاء موعد زيارة', technical_visit_accepted: 'قبول موعد زيارة', technical_visit_declined: 'الاعتذار عن زيارة', technical_visit_feedback_added: 'إضافة تغذية راجعة للزيارة' };
const entityLabels = { submission: 'تسليم', profile: 'حساب معلم', task: 'تكليف', service: 'خدمة', visit: 'زيارة فنية' };
const time = (value) => value ? new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';

export default function AdminAuditLog({ actorNames = {}, entityNames = {} }) {
  const [filters, setFilters] = useState({ action: 'all', entity: 'all', from: '', to: '' });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [actors, setActors] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadPage = useCallback(async () => {
    if (!supabase) return;
    setLoading(true); setError('');
    let query = supabase.from('audit_logs').select('id,actor_id,action,entity_type,entity_id,details,created_at', { count: 'exact' }).order('created_at', { ascending: false }).order('id', { ascending: false }).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (applied.action !== 'all') query = query.eq('action', applied.action);
    if (applied.entity !== 'all') query = query.eq('entity_type', applied.entity);
    if (applied.from) query = query.gte('created_at', new Date(`${applied.from}T00:00:00`).toISOString());
    if (applied.to) query = query.lte('created_at', new Date(`${applied.to}T23:59:59.999`).toISOString());
    const { data, error: queryError, count } = await query;
    if (queryError) { setRows([]); setTotal(0); setError('تعذر تحميل سجل التدقيق؛ يلزم حساب إدارة نشط وتطبيق سياسات RLS الحالية.'); setLoading(false); return; }
    const entries = data || [];
    setRows(entries); setTotal(count || 0);
    const actorIds = [...new Set(entries.map((entry) => entry.actor_id).filter((id) => id && !actorNames[id]))];
    if (actorIds.length) {
      const { data: profiles, error: profileError } = await supabase.from('profiles').select('id,full_name').in('id', actorIds);
      if (!profileError) setActors(Object.fromEntries((profiles || []).map((profile) => [profile.id, profile.full_name || 'الإدارة'])));
    }
    setLoading(false);
  }, [applied, page, actorNames]);
  useEffect(() => { loadPage(); }, [loadPage]);

  function apply(event) { event.preventDefault(); setPage(0); setApplied({ ...filters }); }
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return <section className="panel admin-audit-panel">
    <div className="panel-heading"><div><span className="eyebrow">سجل التدقيق</span><h2>من اتخذ الإجراء ومتى؟</h2><p>يعرض السجل ما تحفظه إجراءات النظام، وتظل قراءته محكومة بسياسة الإدارة النشطة.</p></div><button type="button" className="icon-button" onClick={loadPage} aria-label="تحديث السجل"><RefreshCw size={17} className={loading ? 'spin' : ''} /></button></div>
    <form className="admin-audit-filters" onSubmit={apply}><label>الإجراء<select value={filters.action} onChange={(event) => setFilters({ ...filters, action: event.target.value })}><option value="all">كل الإجراءات</option>{Object.entries(actionLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>نوع السجل<select value={filters.entity} onChange={(event) => setFilters({ ...filters, entity: event.target.value })}><option value="all">كل الأنواع</option><option value="submission">التسليمات</option><option value="profile">حسابات المعلمين</option><option value="task">التكليفات</option><option value="service">الخدمات</option><option value="visit">الزيارات الفنية</option></select></label><label>من<input type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} /></label><label>إلى<input type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} /></label><button className="button button-primary button-small" type="submit">تطبيق المرشحات</button></form>
    {error && <div className="notice notice-error">{error}</div>}
    {loading ? <div className="loading-state"><span className="loader" /> جارٍ تحميل سجل التدقيق…</div> : !rows.length ? <div className="empty-state"><h3>لا توجد أحداث مطابقة</h3><p>وسّع نطاق التاريخ أو أزل بعض المرشحات.</p></div> : <div className="responsive-table"><table className="admin-audit-table"><thead><tr><th>الإجراء</th><th>النوع</th><th>العنصر</th><th>منفذ الإجراء</th><th>التاريخ والوقت</th><th>الملاحظة</th></tr></thead><tbody>{rows.map((entry) => <tr key={entry.id}><td><strong>{actionLabels[entry.action] || 'إجراء مسجل'}</strong></td><td>{entityLabels[entry.entity_type] || 'عنصر'}</td><td>{entityNames[entry.entity_id] || entry.details?.title || `${entityLabels[entry.entity_type] || 'عنصر'} محفوظ`}</td><td>{actorNames[entry.actor_id] || actors[entry.actor_id] || (entry.actor_id ? 'مستخدم مسجل' : 'حساب غير متاح')}</td><td>{time(entry.created_at)}</td><td>{typeof entry.details?.note === 'string' ? entry.details.note : typeof entry.details?.response_note === 'string' ? entry.details.response_note : '—'}</td></tr>)}</tbody></table></div>}
    <div className="admin-audit-pagination"><span>{total ? `عرض ${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, total)} من ${total}` : '0 نتيجة'}</span><div><button type="button" className="button button-secondary button-small" disabled={page === 0 || loading} onClick={() => setPage((current) => Math.max(0, current - 1))}><ChevronRight size={15} /> السابق</button><span>صفحة {page + 1} من {totalPages}</span><button type="button" className="button button-secondary button-small" disabled={page + 1 >= totalPages || loading} onClick={() => setPage((current) => current + 1)}>التالي <ChevronLeft size={15} /></button></div></div>
  </section>;
}

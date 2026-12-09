import {
  Activity, AlertCircle, CalendarClock, CheckCheck, Clock3, FileText, RefreshCw, Users,
} from 'lucide-react';

const actions = {
  approved: 'اعتماد تسليم',
  needs_revision: 'طلب تعديل',
  rejected: 'رفض تسليم',
  teacher_archived: 'أرشفة معلم',
  teacher_restored: 'استعادة معلم',
  teacher_created: 'إنشاء حساب معلم',
  teacher_updated: 'تعديل بيانات معلم',
  task_created: 'نشر تكليف',
  task_updated: 'تعديل تكليف',
  task_activated: 'إعادة تفعيل تكليف',
  task_deactivated: 'إيقاف تكليف',
};

function dateTime(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function Metric({ icon: Icon, label, value, tone, onClick }) {
  const content = <><span className={`admin-metric-icon ${tone}`}><Icon size={18} /></span><span className="admin-metric-copy"><small>{label}</small><strong>{value ?? '—'}</strong></span></>;
  return onClick ? <button type="button" className="admin-metric-card clickable" onClick={onClick}>{content}</button> : <article className="admin-metric-card">{content}</article>;
}

export default function AdminDashboard({ summary, activities = [], actorNames = {}, entityNames = {}, onOpenSubmissions, onOpenTasks, onRefresh, refreshing = false }) {
  return <div className="admin-dashboard">
    <section className="admin-summary-note">
      <div><span className="eyebrow">ملخص البوابة</span><strong>متابعة فعلية للمعلمين والتسليمات والتكليفات</strong><p>الأرقام تُقرأ من قاعدة البيانات. لكل حساب إدارة مستقل الصلاحيات نفسها، ولا توجد صلاحية مشرف.</p></div>
      <button className="button button-secondary button-small" type="button" onClick={onRefresh}><RefreshCw size={15} className={refreshing ? 'spin' : ''} /> تحديث</button>
    </section>

    <section className="admin-metrics-grid" aria-label="مؤشرات الإدارة">
      <Metric icon={Users} label="المعلمون النشطون" value={summary?.teachers} tone="teal" />
      <Metric icon={Clock3} label="بانتظار المراجعة" value={summary?.pending} tone="amber" onClick={() => onOpenSubmissions('pending')} />
      <Metric icon={CheckCheck} label="معتمدة" value={summary?.approved} tone="green" onClick={() => onOpenSubmissions('approved')} />
      <Metric icon={AlertCircle} label="معادة للتعديل" value={summary?.needsRevision} tone="plum" onClick={() => onOpenSubmissions('needs_revision')} />
      <Metric icon={FileText} label="مرفوضة" value={summary?.rejected} tone="slate" onClick={() => onOpenSubmissions('rejected')} />
      <Metric icon={CalendarClock} label="متأخرة عن الموعد" value={summary?.overdue} tone="red" onClick={onOpenTasks} />
    </section>

    <section className="panel admin-action-required" aria-label="يتطلب إجراء">
      <div><span className="eyebrow">يتطلب إجراء</span><h2>{Number(summary?.pending || 0) + Number(summary?.overdue || 0)} عنصرًا يحتاج متابعة</h2><p>يتطابق تعريف التأخر مع دالة قاعدة البيانات: تكليف نشط تجاوز موعده ولم يُسلّم فيه عمل في الموعد أو قبله.</p></div>
      <div className="admin-action-links"><button type="button" className="button button-primary" onClick={() => onOpenSubmissions('pending')}>مراجعة {summary?.pending ?? 0} تسليم</button><button type="button" className="button button-secondary" onClick={onOpenTasks}>متابعة {summary?.overdue ?? 0} التزام متأخر</button></div>
    </section>

    <section className="panel admin-activity-panel">
      <div className="panel-heading"><div><span className="eyebrow">آخر ما حدث</span><h2>سجل النشاطات</h2></div><span className="soft-icon"><Activity size={17} /></span></div>
      {!activities.length ? <div className="admin-activity-empty"><Activity size={21} /><strong>لا توجد نشاطات مسجلة بعد</strong><span>ستظهر قرارات المراجعة وإجراءات الحسابات والتكليفات هنا.</span></div> : <div className="admin-activity-list">{activities.map((entry) => {
        const action = actions[entry.action] || entry.action || 'تحديث';
        const title = entityNames[entry.entity_id] || entry.details?.title || (entry.entity_type === 'submission' ? 'تسليم' : entry.entity_type === 'profile' ? 'حساب معلم' : 'عنصر');
        return <article className="admin-activity-row" key={entry.id}>
          <span className={`admin-activity-dot ${entry.action === 'approved' ? 'success' : ['rejected', 'teacher_archived', 'task_deactivated'].includes(entry.action) ? 'warning' : ''}`} />
          <div className="admin-activity-copy"><strong>{action}: {title}</strong><small>{actorNames[entry.actor_id] || 'الإدارة'} · {dateTime(entry.created_at)}</small>
            {entry.details?.note && <p>{entry.details.note}</p>}
          </div>
        </article>;
      })}</div>}
    </section>
  </div>;
}

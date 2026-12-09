import { useMemo, useState } from 'react';
import { Download, Printer, RefreshCw } from 'lucide-react';

const dateText = (value) => value ? new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(value)) : '—';
const esc = (value) => {
  let text = String(value ?? '');
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
};

export default function AdminReports({ teachers = [], tasks = [], assignees = [], submissions = [], services = [] }) {
  const [teacherId, setTeacherId] = useState('all');
  const [serviceId, setServiceId] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const reportRows = useMemo(() => {
    const now = Date.now();
    const activeTeachers = teachers.filter((teacher) => teacher.is_active);
    const rows = [];
    tasks.filter((task) => {
      if (!task.due_at) return false;
      const due = new Date(task.due_at).getTime();
      return (!from || due >= new Date(`${from}T00:00:00`).getTime()) && (!to || due <= new Date(`${to}T23:59:59.999`).getTime());
    }).forEach((task) => {
      if (serviceId !== 'all' && (task.service_id || 'general') !== serviceId) return;
      const assignedRows = assignees.filter((row) => row.task_id === task.id);
      const targets = task.is_all_teachers
        ? activeTeachers.filter((teacher) => !task.assigned_subject || teacher.subject === task.assigned_subject)
        : assignedRows.map((row) => teachers.find((teacher) => teacher.id === row.user_id)).filter(Boolean);
      targets.filter((teacher) => teacherId === 'all' || teacher.id === teacherId).forEach((teacher) => {
        const taskSubmissions = submissions.filter((item) => item.task_id === task.id && item.teacher_id === teacher.id && item.status !== 'draft' && (item.submitted_at || item.created_at));
        const firstSubmission = taskSubmissions.sort((a, b) => new Date(a.submitted_at || a.created_at) - new Date(b.submitted_at || b.created_at))[0];
        const due = new Date(task.due_at).getTime();
        const submitted = firstSubmission ? new Date(firstSubmission.submitted_at || firstSubmission.created_at).getTime() : null;
        const status = submitted == null ? (task.is_active && due < now ? 'overdue' : 'outstanding') : submitted <= due ? 'on_time' : 'late';
        rows.push({ teacher_id: teacher.id, teacher: teacher.full_name || 'معلم', subject: teacher.subject || '—', service_id: task.service_id || 'general', service: services.find((item) => item.id === task.service_id)?.title || 'تكليف عام', task: task.title || 'تكليف', due: task.due_at, submitted: firstSubmission?.submitted_at || firstSubmission?.created_at || '', status });
      });
    });
    return rows.sort((a, b) => new Date(a.due) - new Date(b.due) || a.teacher.localeCompare(b.teacher, 'ar'));
  }, [teachers, tasks, assignees, submissions, services, teacherId, serviceId, from, to]);

  const summary = useMemo(() => reportRows.reduce((acc, row) => {
    acc.total += 1;
    if (row.status === 'on_time') acc.onTime += 1;
    if (row.status === 'late') acc.late += 1;
    if (row.status === 'overdue') acc.overdue += 1;
    if (row.status === 'outstanding') acc.outstanding += 1;
    return acc;
  }, { total: 0, onTime: 0, late: 0, overdue: 0, outstanding: 0 }), [reportRows]);
  const groupedRows = useMemo(() => Object.values(reportRows.reduce((groups, row) => {
    const key = `${row.teacher_id}:${row.service_id}`;
    groups[key] ||= { teacher_id: row.teacher_id, teacher: row.teacher, service: row.service, total: 0, completed: 0, onTime: 0, late: 0 };
    const group = groups[key]; group.total += 1;
    if (row.status === 'on_time' || row.status === 'late') group.completed += 1;
    if (row.status === 'on_time') group.onTime += 1;
    if (row.status === 'late' || row.status === 'overdue') group.late += 1;
    return groups;
  }, {})), [reportRows]);

  function exportCsv() {
    const headers = ['المعلم', 'التخصص', 'الخدمة', 'التكليف', 'الموعد النهائي', 'تاريخ أول تسليم', 'الحالة'];
    const status = { on_time: 'منجز في الموعد', late: 'منجز متأخر', overdue: 'لم يسلّم بعد - متأخر', outstanding: 'لم يحل الموعد بعد' };
    const body = reportRows.map((row) => [row.teacher, row.subject, row.service, row.task, row.due, row.submitted, status[row.status]]);
    const csv = `\uFEFF${[headers, ...body].map((line) => line.map(esc).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `schoolportal-follow-up-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  return <section className="panel admin-report-panel">
    <div className="panel-heading"><div><span className="eyebrow">تقرير الالتزامات</span><h2>الإنجاز والتأخر حسب المعلم والخدمة والفترة</h2><p>تُحسب الحالة من أول تسليم غير مسودة مرتبط مباشرة بالتكليف. التكليفات العامة التاريخية تعتمد نطاق المعلمين النشطين حاليًا لعدم وجود لقطة تاريخية للمستهدفين.</p></div><RefreshCw size={18} /></div>
    <div className="admin-report-filters">
      <label>المعلم<select value={teacherId} onChange={(event) => setTeacherId(event.target.value)}><option value="all">كل المعلمين</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name}</option>)}</select></label>
      <label>الخدمة<select value={serviceId} onChange={(event) => setServiceId(event.target.value)}><option value="all">كل الخدمات</option><option value="general">تكليف عام</option>{services.map((service) => <option key={service.id} value={service.id}>{service.title}</option>)}</select></label>
      <label>الموعد من<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label>إلى<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      <button type="button" className="button button-secondary button-small" onClick={exportCsv} disabled={!reportRows.length}><Download size={15} /> تصدير CSV</button><button type="button" className="button button-secondary button-small" onClick={() => window.print()}><Printer size={15} /> طباعة</button>
    </div>
    <div className="admin-report-summary"><span>الالتزامات <b>{summary.total}</b></span><span>في الموعد <b>{summary.onTime}</b></span><span>تسليم متأخر <b>{summary.late}</b></span><span>لم يسلّم ومتأخر <b>{summary.overdue}</b></span><span>الموعد لم يحل <b>{summary.outstanding}</b></span></div>
    {groupedRows.length > 0 && <div className="responsive-table"><table className="admin-report-table"><caption>ملخص الإنجاز حسب المعلم والخدمة</caption><thead><tr><th>المعلم</th><th>الخدمة</th><th>عدد الالتزامات</th><th>المنجز</th><th>في الموعد</th><th>متأخر/غير منجز</th><th>نسبة الإنجاز</th></tr></thead><tbody>{groupedRows.map((row) => <tr key={`${row.teacher_id}:${row.service}`}><td>{row.teacher}</td><td>{row.service}</td><td>{row.total}</td><td>{row.completed}</td><td>{row.onTime}</td><td>{row.late}</td><td>{row.total ? `${Math.round(row.completed / row.total * 100)}%` : '—'}</td></tr>)}</tbody></table></div>}
    {!reportRows.length ? <div className="empty-state"><h3>لا توجد نتائج ضمن المرشحات</h3><p>تحقق من نطاق المواعيد أو الخدمة أو المعلم.</p></div> : <div className="responsive-table"><table className="admin-report-table"><thead><tr><th>المعلم</th><th>التخصص</th><th>الخدمة</th><th>التكليف</th><th>الموعد</th><th>أول تسليم</th><th>الحالة</th></tr></thead><tbody>{reportRows.map((row, index) => <tr key={`${row.teacher_id}:${row.task}:${row.due}:${index}`}><td>{row.teacher}</td><td>{row.subject}</td><td>{row.service}</td><td>{row.task}</td><td>{dateText(row.due)}</td><td>{dateText(row.submitted)}</td><td><span className={`report-state ${row.status}`}>{({ on_time: 'منجز في الموعد', late: 'منجز متأخر', overdue: 'لم يسلّم - متأخر', outstanding: 'لم يحل الموعد' })[row.status]}</span></td></tr>)}</tbody></table></div>}
  </section>;
}

import { useMemo, useState } from 'react';
import { ArrowLeft, UserRound } from 'lucide-react';

const when = (value) => value ? new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';

export default function TeacherFollowUp({ teachers = [], tasks = [], assignees = [], submissions = [], services = [], onOpenSubmission }) {
  const [teacherId, setTeacherId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const selected = teachers.find((teacher) => teacher.id === teacherId);
  const teacherSubmissions = useMemo(() => submissions.filter((item) => item.teacher_id === teacherId && item.status !== 'draft'), [submissions, teacherId]);
  const assignedTasks = useMemo(() => tasks.filter((task) => task.is_all_teachers
    ? (selected?.is_active && (!task.assigned_subject || task.assigned_subject === selected?.subject))
    : assignees.some((row) => row.task_id === task.id && row.user_id === teacherId)), [tasks, assignees, selected, teacherId]);
  const taskRows = useMemo(() => assignedTasks.map((task) => {
    const matching = teacherSubmissions.filter((item) => item.task_id === task.id);
    const first = matching.sort((a, b) => new Date(a.submitted_at || a.created_at) - new Date(b.submitted_at || b.created_at))[0];
    const late = first && task.due_at && new Date(first.submitted_at || first.created_at) > new Date(task.due_at);
    const missed = !first && task.is_active && task.due_at && new Date(task.due_at) < new Date();
    return { task, first, state: first ? (late ? 'late' : 'done') : (missed ? 'missed' : 'open') };
  }), [assignedTasks, teacherSubmissions]);
  const visibleTasks = taskRows.filter((row) => statusFilter === 'all' || row.state === statusFilter);
  return <section className="teacher-follow-up">
    <div className="panel follow-up-picker"><div><span className="eyebrow">ملف المتابعة</span><h2>اختر المعلم</h2><p>تعرض المهام العامة التاريخية وفق المعلمين النشطين حاليًا؛ لا توجد لقطة محفوظة لنطاقها عند الإنشاء.</p></div><label>المعلم<select value={teacherId} onChange={(event) => setTeacherId(event.target.value)}><option value="">اختر من سجل المعلمين</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name} · {teacher.is_active ? 'نشط' : 'مؤرشف'}</option>)}</select></label></div>
    {!selected ? <div className="empty-state"><span><UserRound size={20} /></span><h3>ابدأ باختيار معلم</h3><p>سيظهر هنا ملفه المهني وتسليماته والتزاماته.</p></div> : <>
      <section className="panel follow-up-profile"><span className="profile-large">{(selected.full_name || 'م').slice(0, 1)}</span><div><span className="eyebrow">بيانات المعلم</span><h2>{selected.full_name || '—'}</h2><p>{selected.subject || 'التخصص غير مسجل'} · {selected.department || 'القسم غير مسجل'}</p><small>رقم الدخول: {selected.login_id || '—'} · الحساب: {selected.is_active ? 'نشط' : 'مؤرشف'}</small></div></section>
      <section className="panel follow-up-section"><div className="panel-heading"><div><span className="eyebrow">التكليفات</span><h2>الالتزامات والتسليم</h2></div><label className="follow-up-filter">الحالة<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">الكل</option><option value="missed">لم يسلّم ومتأخر</option><option value="open">لم يحل الموعد</option><option value="late">سلّم متأخرًا</option><option value="done">سلّم في الموعد</option></select></label></div>
        {!visibleTasks.length ? <div className="empty-state"><h3>لا توجد تكليفات مطابقة</h3><p>غيّر التصفية أو راجع سجل التكليفات.</p></div> : <div className="responsive-table"><table className="follow-up-table"><thead><tr><th>التكليف</th><th>الخدمة</th><th>الموعد</th><th>التسليم</th><th>الحالة</th></tr></thead><tbody>{visibleTasks.map(({ task, first, state }) => <tr key={task.id}><td>{task.title}<small>{task.is_all_teachers ? 'تكليف عام · نطاقه الحالي تقديري' : 'موجّه للمعلم'}</small></td><td>{services.find((item) => item.id === task.service_id)?.title || 'تكليف عام'}</td><td>{when(task.due_at)}</td><td>{first ? <button className="text-button" type="button" onClick={() => onOpenSubmission?.(first)}>{first.title || 'فتح التسليم'} <ArrowLeft size={14} /></button> : '—'}</td><td><span className={`report-state ${state}`}>{({ missed: 'لم يسلّم - متأخر', open: 'لم يحل الموعد', late: 'سلّم متأخرًا', done: 'سلّم في الموعد' })[state]}</span></td></tr>)}</tbody></table></div>}
      </section>
      <section className="panel follow-up-section"><div className="panel-heading"><div><span className="eyebrow">سجل الأعمال</span><h2>{teacherSubmissions.length} تسليم</h2></div></div>{!teacherSubmissions.length ? <div className="empty-state"><h3>لا توجد تسليمات مرسلة</h3></div> : <div className="responsive-table"><table className="follow-up-table"><thead><tr><th>العمل</th><th>الخدمة</th><th>تاريخ الإرسال</th><th>الحالة</th></tr></thead><tbody>{teacherSubmissions.map((item) => <tr key={item.id}><td>{item.title || 'عمل بلا عنوان'}</td><td>{services.find((service) => service.id === item.service_id)?.title || '—'}</td><td>{when(item.submitted_at || item.created_at)}</td><td>{item.status === 'approved' ? 'معتمد' : item.status === 'needs_revision' ? 'مطلوب تعديل' : item.status === 'rejected' ? 'مرفوض' : 'بانتظار المراجعة'}</td></tr>)}</tbody></table></div>}</section>
    </>}
  </section>;
}

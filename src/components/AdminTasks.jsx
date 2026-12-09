import { useMemo, useState } from 'react';
import {
  CalendarClock, Check, ClipboardList, Pause, Play, Plus, Users, UserCheck,
} from 'lucide-react';

function formatDate(value, withTime = false) {
  if (!value) return 'بلا موعد';
  return new Intl.DateTimeFormat('ar-SA', withTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' }).format(new Date(value));
}

export default function AdminTasks({
  tasks = [], teachers = [], services = [], assignees = [], acknowledgements = [], submissions = [],
  busy = false, onCreateTask, onSetActive, initialFilter = 'active',
}) {
  const [audience, setAudience] = useState('all');
  const [selectedTeachers, setSelectedTeachers] = useState([]);
  const [saving, setSaving] = useState(false);
  const [listFilter, setListFilter] = useState(initialFilter);

  const visibleTasks = useMemo(() => tasks.filter((task) => {
    if (listFilter === 'all') return true;
    if (listFilter === 'inactive') return !task.is_active;
    if (listFilter === 'overdue') {
      if (!task.is_active || !task.due_at || new Date(task.due_at) >= new Date()) return false;
      const assigned = task.is_all_teachers ? teachers.filter((teacher) => !task.assigned_subject || teacher.subject === task.assigned_subject).map((teacher) => teacher.id) : assignees.filter((row) => row.task_id === task.id).map((row) => row.user_id);
      return assigned.some((id) => !submissions.some((item) => item.task_id === task.id && item.teacher_id === id && item.status !== 'draft' && new Date(item.submitted_at || item.created_at) <= new Date(task.due_at)));
    }
    return task.is_active;
  }), [tasks, listFilter, teachers, assignees, submissions]);

  function toggleTeacher(id) {
    setSelectedTeachers((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id]);
  }

  async function createTask(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (audience === 'selected' && selectedTeachers.length === 0) return;
    setSaving(true);
    const success = await onCreateTask({
      title: String(form.get('title') || '').trim(),
      description: String(form.get('description') || '').trim(),
      service_id: String(form.get('service_id') || '') || null,
      due_at: new Date(String(form.get('due_at'))).toISOString(),
      is_all_teachers: audience === 'all',
      teacher_ids: audience === 'all' ? [] : selectedTeachers,
    });
    setSaving(false);
    if (success) {
      formElement.reset();
      setAudience('all');
      setSelectedTeachers([]);
    }
  }

  return <div className="admin-task-manager">
    <section className="panel admin-task-create">
      <div className="panel-heading">
        <div><span className="eyebrow">تكليف جديد</span><h2>أنشئ تكليفًا بموعد واضح</h2></div>
        <span className="soft-icon"><Plus size={17} /></span>
      </div>
      <form className="admin-task-form" onSubmit={createTask}>
        <div className="admin-task-form-grid">
          <label>عنوان التكليف<input name="title" maxLength="160" required placeholder="مثال: تسليم خطة توزيع المنهج" /></label>
          <label>الفئة أو الخدمة<select name="service_id" defaultValue=""><option value="">تكليف عام</option>{services.map((service) => <option key={service.id} value={service.id}>{service.title}</option>)}</select></label>
          <label>الموعد النهائي<input name="due_at" type="datetime-local" required min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)} /></label>
          <label className="admin-task-description">الوصف<textarea name="description" rows="3" maxLength="3000" placeholder="اشرح المطلوب وما ينبغي إرفاقه" /></label>
        </div>
        <fieldset className="admin-task-audience">
          <legend>المعلمون المعنيون</legend>
          <div className="admin-audience-options">
            <label className={`admin-audience-option ${audience === 'all' ? 'selected' : ''}`}>
              <input type="radio" name="audience" checked={audience === 'all'} onChange={() => setAudience('all')} />
              <Users size={17} /><span><strong>جميع المعلمين</strong><small>يشمل المعلمين النشطين الحاليين والجدد</small></span>
            </label>
            <label className={`admin-audience-option ${audience === 'selected' ? 'selected' : ''}`}>
              <input type="radio" name="audience" checked={audience === 'selected'} onChange={() => setAudience('selected')} />
              <UserCheck size={17} /><span><strong>معلمون محددون</strong><small>اختر حسابًا أو أكثر</small></span>
            </label>
          </div>
          {audience === 'selected' && <div className="admin-teacher-picker">
            {teachers.length ? teachers.map((teacher) => <label className="admin-teacher-choice" key={teacher.id}>
              <input type="checkbox" checked={selectedTeachers.includes(teacher.id)} onChange={() => toggleTeacher(teacher.id)} />
              <span><strong>{teacher.full_name || 'معلم'}</strong><small dir="ltr">{teacher.login_id || '—'}{teacher.subject ? ` · ${teacher.subject}` : ''}</small></span>
            </label>) : <p className="muted-text">لا توجد حسابات معلمين نشطة لإسناد التكليف.</p>}
          </div>}
        </fieldset>
        <div className="admin-task-submit-row"><small>إيقاف التكليف لاحقًا يخفيه عن المعلمين ويحفظ سجله وتسليماته.</small><button className="button button-primary" type="submit" disabled={saving || busy || (audience === 'selected' && selectedTeachers.length === 0)}><Plus size={16} />{saving ? 'جارٍ النشر…' : 'نشر التكليف'}</button></div>
      </form>
    </section>

    <section className="panel admin-task-list-panel">
      <div className="panel-heading admin-task-list-heading">
        <div><span className="eyebrow">المتابعة</span><h2>التكليفات ومواعيدها</h2></div>
        <select aria-label="تصفية التكليفات" value={listFilter} onChange={(event) => setListFilter(event.target.value)}><option value="active">النشطة</option><option value="overdue">تتطلب متابعة متأخرة</option><option value="inactive">المتوقفة</option><option value="all">الكل</option></select>
      </div>
      {!visibleTasks.length ? <div className="admin-task-empty"><ClipboardList size={22} /><strong>{listFilter === 'inactive' ? 'لا توجد تكليفات متوقفة' : 'لا توجد تكليفات بعد'}</strong><span>أنشئ تكليفًا لتحديد المطلوب والموعد ومتابعة التسليم.</span></div> : <div className="admin-task-cards">
        {visibleTasks.map((task) => {
          const assignedRows = assignees.filter((row) => row.task_id === task.id);
          const assignedIds = task.is_all_teachers
            ? teachers.filter((teacher) => !task.assigned_subject || teacher.subject === task.assigned_subject).map((teacher) => teacher.id)
            : assignedRows.map((row) => row.user_id).filter((id) => teachers.some((teacher) => teacher.id === id));
          const submittedIds = new Set(submissions.filter((item) => item.task_id === task.id && item.status !== 'draft').map((item) => item.teacher_id));
          const submittedByDueIds = new Set(submissions.filter((item) => item.task_id === task.id && item.status !== 'draft' && task.due_at && new Date(item.submitted_at || item.created_at) <= new Date(task.due_at)).map((item) => item.teacher_id));
          const acknowledgedIds = new Set(acknowledgements.filter((item) => item.task_id === task.id).map((item) => item.user_id));
          const outstanding = Math.max(0, assignedIds.filter((id) => !submittedByDueIds.has(id)).length);
          const lateSubmitted = assignedIds.filter((id) => submittedIds.has(id) && !submittedByDueIds.has(id)).length;
          const isOverdue = Boolean(task.is_active && task.due_at && new Date(task.due_at).getTime() < Date.now() && outstanding > 0);
          const service = services.find((item) => item.id === task.service_id);
          return <article className={`admin-task-card ${isOverdue ? 'overdue' : ''}`} key={task.id}>
            <div className="admin-task-card-main">
              <span className="admin-task-icon"><ClipboardList size={19} /></span>
              <div className="admin-task-card-copy">
                <div className="admin-task-title-line"><h3>{task.title}</h3><span className={`admin-task-state ${task.is_active ? 'active' : 'inactive'}`}>{task.is_active ? 'نشط' : 'متوقف'}</span></div>
                <p>{task.description || 'لا يوجد وصف إضافي.'}</p>
                <div className="admin-task-meta"><span>{service?.title || 'تكليف عام'}</span><span className={isOverdue ? 'late' : ''}><CalendarClock size={14} /> {formatDate(task.due_at, true)}</span><span><Users size={14} /> {task.is_all_teachers ? (task.assigned_subject ? `معلمو ${task.assigned_subject}` : 'جميع المعلمين') : `${assignedIds.length} معلم محدد`}</span></div>
                <div className="admin-task-progress"><span><Check size={14} /> سلّم في الموعد {submittedByDueIds.size} من {assignedIds.length}</span><span>تسليم متأخر {lateSubmitted}</span><span>تأكيد اطلاع {acknowledgedIds.size}</span><strong className={isOverdue ? 'late' : ''}>{isOverdue ? `${outstanding} لم يسلّم في الموعد (متأخر)` : `${Math.max(0, assignedIds.length - submittedIds.size)} لم يسلّم بعد`}</strong></div>
                {!task.is_all_teachers && assignedIds.length > 0 && <details className="admin-assignee-details"><summary>عرض المعلمين المكلّفين</summary><div>{assignedIds.map((id) => {
                  const teacher = teachers.find((item) => item.id === id);
                  return <span key={id} className={submittedIds.has(id) ? 'submitted' : ''}>{teacher?.full_name || 'معلم'} · {submittedIds.has(id) ? 'سلّم' : 'لم يسلّم'}</span>;
                })}</div></details>}
              </div>
            </div>
            <button className="button button-secondary button-small" type="button" disabled={busy} onClick={() => onSetActive(task.id, !task.is_active)}>{task.is_active ? <Pause size={14} /> : <Play size={14} />}{task.is_active ? 'إيقاف' : 'إعادة تفعيل'}</button>
          </article>;
        })}
      </div>}
    </section>
  </div>;
}

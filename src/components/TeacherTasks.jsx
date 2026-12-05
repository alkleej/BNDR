import { useMemo, useState } from 'react';
import { ArrowLeft, CalendarDays, Check, ClipboardList, FilePlus2, History } from 'lucide-react';

const arDate = (date) => new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(date);

function weekStartOf(dateLike) {
  const match = typeof dateLike === 'string' && dateLike.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(dateLike);
  date.setHours(0, 0, 0, 0);
  const day = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - day);
  return date;
}

function weekKey(dateLike) {
  const date = weekStartOf(dateLike);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function taskWeek(task) {
  return task.due_at ? weekKey(task.due_at) : weekKey(task.created_at);
}

function TaskCards({ tasks, submissions, acknowledgements, userId, serviceNames = {}, onOpenTask, onAcknowledge, compact = false }) {
  if (!tasks.length) return <div className="teacher-task-empty">لا توجد مهام في هذا الأسبوع.</div>;
  return <div className={`teacher-task-cards ${compact ? 'compact' : ''}`}>
    {tasks.map((task) => {
      const acknowledged = acknowledgements.some((item) => item.task_id === task.id && item.user_id === userId);
      const delivered = submissions.some((item) => item.task_id === task.id && item.status !== 'draft');
      const overdue = task.is_active && task.due_at && new Date(task.due_at) < new Date() && !delivered;
      return <article className="teacher-task-row" key={task.id}>
        <span className="teacher-task-icon"><ClipboardList size={18} /></span>
        <div className="teacher-task-copy">
          <strong>{task.title}</strong>
          <p>{task.description || 'راجع تفاصيل التكليف وقدّم العمل المرتبط به.'}</p>
          <small>{serviceNames[task.service_id] || 'تكليف عام'} · {task.due_at ? `آخر موعد: ${arDate(new Date(task.due_at))}` : 'دون موعد نهائي'}</small>
          <span className={`teacher-task-state ${delivered ? 'complete' : overdue ? 'late' : acknowledged ? 'seen' : 'pending'}`}>{delivered ? 'تم التسليم' : overdue ? 'متأخرة' : acknowledged ? 'تم الاطلاع' : 'تحتاج إلى الاطلاع'}</span>
        </div>
        <div className="teacher-task-actions">
          {task.is_active && !acknowledged && <button className="button button-secondary" onClick={() => onAcknowledge(task.id)}>تأكيد الاطلاع</button>}
          {task.is_active && <button className="button button-primary" onClick={() => onOpenTask(task)}><FilePlus2 size={15} /> تسليم</button>}
        </div>
      </article>;
    })}
  </div>;
}

export function TeacherWeeklyTasks({ tasks, submissions, acknowledgements, userId, serviceNames, onOpenTasks, onOpenTask, onAcknowledge }) {
  const today = new Date();
  const start = weekStartOf(today);
  const currentKey = weekKey(today);
  const currentTasks = tasks.filter((task) => taskWeek(task) === currentKey && task.is_active).slice(0, 3);
  return <section className="teacher-week-preview">
    <div className="teacher-week-heading"><div><span className="eyebrow"><CalendarDays size={14} /> مهام هذا الأسبوع</span><h2>{arDate(start)} – {arDate(new Date(start.getTime() + 6 * 86400000))}</h2></div><button className="text-button" onClick={onOpenTasks}>كل المهام <ArrowLeft size={15} /></button></div>
    <TaskCards tasks={currentTasks} submissions={submissions} acknowledgements={acknowledgements} userId={userId} serviceNames={serviceNames} onOpenTask={onOpenTask} onAcknowledge={onAcknowledge} compact />
  </section>;
}

export default function TeacherTasksView({ tasks, submissions, acknowledgements, userId, serviceNames, onOpenTask, onAcknowledge }) {
  const groups = useMemo(() => {
    const map = new Map();
    for (const task of tasks) {
      const key = taskWeek(task);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(task);
    }
    return [...map.entries()].sort(([left], [right]) => right.localeCompare(left));
  }, [tasks]);
  const currentKey = weekKey(new Date());
  const [selectedWeek, setSelectedWeek] = useState(currentKey);
  const available = groups.some(([key]) => key === selectedWeek) ? selectedWeek : (groups[0]?.[0] || currentKey);
  const selectedTasks = (groups.find(([key]) => key === available)?.[1] || []).sort((a, b) => new Date(a.due_at || a.created_at) - new Date(b.due_at || b.created_at));
  const currentGroup = available === currentKey;
  const selectedDate = weekStartOf(available);
  const futureGroup = selectedDate > weekStartOf(new Date());
  return <div className="teacher-week-page">
    <div className="teacher-week-controls"><label><History size={16} /><span>الأسبوع</span><select value={available} onChange={(event) => setSelectedWeek(event.target.value)}>
      {!groups.length && <option value={currentKey}>الأسبوع الحالي</option>}
      {groups.map(([key]) => { const date = weekStartOf(key); return <option key={key} value={key}>{key === currentKey ? 'الأسبوع الحالي' : `أسبوع ${arDate(date)}`}</option>; })}
    </select></label><span className={`teacher-week-chip ${currentGroup ? 'current' : 'archived'}`}>{currentGroup ? 'الأسبوع الحالي' : futureGroup ? 'أسبوع قادم' : 'سجل سابق'}</span></div>
    <div className="teacher-week-heading teacher-week-page-heading"><div><span className="eyebrow"><CalendarDays size={14} /> {currentGroup ? 'المهام المسندة هذا الأسبوع' : futureGroup ? 'المهام القادمة' : 'المهام السابقة'}</span><h2>{arDate(selectedDate)} – {arDate(new Date(selectedDate.getTime() + 6 * 86400000))}</h2></div><span className="teacher-week-count">{selectedTasks.length} مهمة</span></div>
    <TaskCards tasks={selectedTasks} submissions={submissions} acknowledgements={acknowledgements} userId={userId} serviceNames={serviceNames} onOpenTask={onOpenTask} onAcknowledge={onAcknowledge} />
  </div>;
}

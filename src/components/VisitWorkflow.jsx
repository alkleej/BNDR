import { useState } from 'react';
import { CalendarDays, Check, Clock3, MessageSquareText, Send, UserRound, X } from 'lucide-react';

const responseLabels = {
  pending: 'بانتظار رد المعلم',
  accepted: 'قبل الزيارة',
  declined: 'اعتذر عن الزيارة',
};

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'full', timeStyle: 'short' }).format(new Date(value));
}

export default function VisitWorkflow({
  isAdmin, visits = [], teachers = [], teacherNames = {}, busy = false,
  onCreate, onRespond, onFeedback,
}) {
  const [savingVisit, setSavingVisit] = useState(false);
  const [savingId, setSavingId] = useState('');

  async function createVisit(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSavingVisit(true);
    const success = await onCreate({
      title: String(form.get('title') || '').trim(),
      description: String(form.get('description') || '').trim(),
      teacher_id: String(form.get('teacher_id') || ''),
      scheduled_at: new Date(String(form.get('scheduled_at'))).toISOString(),
    });
    setSavingVisit(false);
    if (success) formElement.reset();
  }

  async function submitFeedback(event, visitId) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSavingId(visitId);
    const success = await onFeedback(visitId, String(form.get('feedback') || '').trim());
    setSavingId('');
    if (success) formElement.reset();
  }

  async function respond(visitId, response) {
    setSavingId(visitId);
    await onRespond(visitId, response);
    setSavingId('');
  }

  const minDate = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  return <div className="visit-workflow">
    {isAdmin && <section className="panel visit-create-panel">
      <div className="panel-heading"><div><span className="eyebrow">موعد زيارة جديد</span><h2>حدد المعلم والموعد والهدف</h2></div><span className="soft-icon"><CalendarDays size={17} /></span></div>
      <form className="form-stack visit-form" onSubmit={createVisit}>
        <label>عنوان الزيارة<input name="title" maxLength="160" required placeholder="مثال: زيارة صفية لمتابعة استراتيجيات التعلم" /></label>
        <label>المعلم المستهدف<select name="teacher_id" required defaultValue=""><option value="" disabled>اختر معلمًا</option>{teachers.filter((teacher) => teacher.is_active).map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name || 'معلم'}{teacher.subject ? ` — ${teacher.subject}` : ''}</option>)}</select></label>
        <label>موعد الزيارة<input name="scheduled_at" type="datetime-local" min={minDate} required /></label>
        <label>هدف الزيارة<textarea name="description" rows="3" maxLength="2000" required placeholder="اكتب الهدف والمحاور التي ستتناولها الزيارة" /></label>
        <div className="visit-form-footer"><small>يصل الموعد للمعلم المختار، ويستطيع قبوله أو الاعتذار عنه.</small><button className="button button-primary" type="submit" disabled={savingVisit || busy || !teachers.some((teacher) => teacher.is_active)}><Send size={15} />{savingVisit ? 'جارٍ الإرسال…' : 'إرسال الموعد'}</button></div>
      </form>
    </section>}

    <section className="visit-list-section">
      <div className="section-heading visit-list-heading"><div><span className="eyebrow">المواعيد والمتابعة</span><h2>{isAdmin ? 'الزيارات المرسلة للمعلمين' : 'مواعيد زياراتك الفنية'}</h2></div><span className="visit-count">{visits.length} زيارة</span></div>
      {visits.length ? <div className="visit-cards">{visits.map((visit) => {
        const feedbackAlreadyAdded = Boolean(visit.feedback_note);
        const response = visit.response_status || 'pending';
        return <article className="panel visit-card" key={visit.id}>
          <div className="visit-card-top"><span className="visit-card-icon"><CalendarDays size={18} /></span><div className="visit-card-title"><h3>{visit.title}</h3><span className={`visit-response-badge ${response}`}>{responseLabels[response] || responseLabels.pending}</span></div></div>
          <div className="visit-meta"><span><UserRound size={14} />{isAdmin ? (teacherNames[visit.teacher_id] || 'معلم') : 'الإدارة'}</span><span><Clock3 size={14} />{formatDate(visit.scheduled_at)}</span></div>
          <div className="visit-purpose"><strong>هدف الزيارة</strong><p>{visit.description || 'لم يُضف هدف للزيارة.'}</p></div>
          {visit.response_note && <div className="visit-response-note"><strong>{response === 'declined' ? 'سبب الاعتذار' : 'ملاحظة المعلم'}</strong><p>{visit.response_note}</p></div>}
          {isAdmin && response === 'accepted' && <div className="visit-feedback-block">{feedbackAlreadyAdded ? <div className="visit-feedback-saved"><MessageSquareText size={16} /><div><strong>تغذية الإدارة الراجعة</strong><p>{visit.feedback_note}</p><small>{visit.feedback_at ? formatDate(visit.feedback_at) : ''}</small></div></div> : <form className="visit-feedback-form" onSubmit={(event) => submitFeedback(event, visit.id)}><label>التغذية الراجعة بعد قبول الزيارة<textarea name="feedback" rows="3" maxLength="2000" required placeholder="اكتب الملاحظات والتوصيات بعد الزيارة" /></label><button className="button button-secondary" type="submit" disabled={savingId === visit.id || busy}><MessageSquareText size={15} />{savingId === visit.id ? 'جارٍ الحفظ…' : 'حفظ التغذية الراجعة'}</button></form>}</div>}
          {!isAdmin && response === 'pending' && visit.status !== 'cancelled' && <div className="visit-response-actions"><button className="button button-primary" onClick={() => respond(visit.id, 'accepted')} disabled={savingId === visit.id || busy}><Check size={15} /> قبول الزيارة</button><button className="button button-secondary" onClick={() => respond(visit.id, 'declined')} disabled={savingId === visit.id || busy}><X size={15} /> الاعتذار</button></div>}
          {!isAdmin && visit.feedback_note && <div className="visit-feedback-saved"><MessageSquareText size={16} /><div><strong>تغذية الإدارة الراجعة</strong><p>{visit.feedback_note}</p><small>{visit.feedback_at ? formatDate(visit.feedback_at) : ''}</small></div></div>}
        </article>;
      })}</div> : <div className="panel visit-empty"><CalendarDays size={22} /><strong>{isAdmin ? 'لا توجد زيارات مرسلة' : 'لا توجد زيارات موجهة إليك'}</strong><p>{isAdmin ? 'أنشئ موعدًا وحدد المعلم وهدف الزيارة.' : 'ستظهر هنا المواعيد التي ترسلها الإدارة إليك.'}</p></div>}
    </section>
  </div>;
}

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, FileText, LoaderCircle, Printer, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { supabase } from '../lib/supabaseClient';

const visitFields = [
  ['visit_date', 'تاريخ الزيارة'],
  ['visited_teacher_name', 'المعلم المُزار'],
  ['visit_grade', 'الصف'],
  ['visit_section', 'الشعبة'],
  ['visit_period', 'الحصة'],
  ['visit_lesson_topic', 'موضوع الدرس'],
];
const visitSections = [
  ['observation_areas', 'مجالات الملاحظة'],
  ['visit_strengths', 'الممارسات المتميزة'],
  ['teacher_benefits', 'أوجه الاستفادة'],
  ['recommendations', 'التوصيات المقترحة'],
];
const rubricItems = [
  ['lesson_objectives', 'وضوح أهداف الدرس', 'محددة وقابلة للملاحظة'],
  ['lesson_preparation', 'الإعداد والتنظيم', 'جاهزية المواد وتسلسلها'],
  ['subject_knowledge', 'التمكن من المحتوى', 'دقة المعرفة وربطها'],
  ['lesson_opening', 'التمهيد للدرس', 'جذب الانتباه وربط التعلم السابق'],
  ['explanation_clarity', 'وضوح الشرح', 'لغة مناسبة وأمثلة داعمة'],
  ['teaching_strategy', 'تنوع الاستراتيجيات', 'اختيار ملائم لنواتج التعلم'],
  ['student_engagement', 'مشاركة المتعلمين', 'فرص تفاعل ومبادرة'],
  ['questioning', 'طرح الأسئلة', 'أسئلة متنوعة ومحفزة للتفكير'],
  ['learning_resources', 'توظيف مصادر التعلم', 'استخدام هادف وفعّال'],
  ['classroom_management', 'إدارة الصف', 'بيئة منظمة وآمنة ومحفزة'],
  ['differentiation', 'مراعاة الفروق الفردية', 'دعم احتياجات المتعلمين'],
  ['formative_assessment', 'التقويم أثناء التعلم', 'متابعة الفهم وتقديم تغذية راجعة'],
  ['time_management', 'إدارة وقت الحصة', 'توازن الوقت بين مراحل الدرس'],
  ['lesson_closure', 'إغلاق الدرس', 'تلخيص التعلم والتحقق من تحقق الأهداف'],
];
const ratingLabels = { 1: 'بحاجة إلى دعم', 2: 'نامٍ', 3: 'متمكن', 4: 'متقدم', 5: 'متميز' };
const submissionStatus = { submitted: 'بانتظار المراجعة', in_review: 'قيد المراجعة', approved: 'معتمد', needs_revision: 'مطلوب تعديل', rejected: 'مرفوض' };
const reviewableStatuses = new Set(['submitted', 'in_review', 'needs_revision', 'rejected']);

function dateLabel(value) {
  if (!value) return '—';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(date);
}

function dateTimeLabel(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function valueText(value) {
  if (Array.isArray(value)) return value.length ? value.join('، ') : '—';
  if (value === null || value === undefined || value === '') return '—';
  return String(value);
}

export default function TeacherVisitReport({ submission, files = [], teacherName = '', teacherProfile = {}, onReview, onClose }) {
  const [signedPhotos, setSignedPhotos] = useState([]);
  const [loadingPhotos, setLoadingPhotos] = useState(true);
  const [photoError, setPhotoError] = useState('');
  const formData = submission?.form_data || {};
  const scores = useMemo(() => rubricItems.map(([key, label, description]) => {
    const score = Number(formData[`visit_rubric_${key}`]);
    return { key, label, description, score: Number.isInteger(score) && score >= 1 && score <= 5 ? score : null };
  }), [formData]);
  const ratedScores = scores.filter((item) => item.score !== null);
  const average = ratedScores.length ? (ratedScores.reduce((total, item) => total + item.score, 0) / ratedScores.length).toFixed(2) : '—';

  useEffect(() => {
    let cancelled = false;
    async function loadPhotos() {
      setLoadingPhotos(true);
      setPhotoError('');
      if (!files.length) {
        setSignedPhotos([]);
        setLoadingPhotos(false);
        return;
      }
      const results = await Promise.all(files.map(async (file) => {
        const { data, error } = await supabase.storage.from('works').createSignedUrl(file.storage_key, 600);
        return { ...file, signedUrl: error ? '' : data?.signedUrl || '' };
      }));
      if (cancelled) return;
      setSignedPhotos(results);
      setPhotoError(results.some((item) => !item.signedUrl) ? 'لم نتمكن من تحميل صورة أو أكثر. يمكنك فتح المرفق من صندوق المراجعة.' : '');
      setLoadingPhotos(false);
    }
    loadPhotos().catch(() => {
      if (cancelled) return;
      setPhotoError('تعذر تحميل صور الزيارة.');
      setSignedPhotos([]);
      setLoadingPhotos(false);
    });
    return () => { cancelled = true; };
  }, [files, submission?.id]);

  useEffect(() => () => document.body.classList.remove('printing-visit-report'), []);

  function review(action) {
    onClose?.();
    onReview?.(submission.id, action);
  }

  function printReport() {
    document.body.classList.add('printing-visit-report');
    const cleanup = () => document.body.classList.remove('printing-visit-report');
    window.addEventListener('afterprint', cleanup, { once: true });
    window.setTimeout(cleanup, 60_000);
    window.print();
  }

  const status = submissionStatus[submission?.status] || 'مسودة';
  const generatedAt = dateTimeLabel(new Date().toISOString());

  return <>
    <div className="modal-backdrop visit-report-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal-card visit-report-modal" role="dialog" aria-modal="true" aria-label="تقرير الزيارة الصفية">
        <header className="modal-header"><div><h2>تقرير الزيارة الصفية</h2><p>{submission?.title || 'زيارة صفية'} · {status}</p></div><button className="icon-button" type="button" onClick={onClose} aria-label="إغلاق"><X size={18} /></button></header>
        <div className="visit-report-actions"><button type="button" className="button button-primary" onClick={printReport} disabled={loadingPhotos}><Printer size={16} /> طباعة / حفظ PDF</button><span>من نافذة الطباعة اختر «حفظ كملف PDF».</span></div>
        <article className="visit-report-preview">
          <div className="visit-report-heading"><div><span className="eyebrow">بوابة تسليم أعمال المعلمين</span><h3>تقرير زيارة صفية</h3><p>{submission?.title || 'زيارة صفية'}</p></div><span className="visit-report-status">{status}</span></div>
          <section className="visit-report-section"><h4>بيانات الزيارة</h4><dl className="visit-report-details">
            {visitFields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{key === 'visit_date' ? dateLabel(formData[key]) : valueText(formData[key])}</dd></div>)}
            <div><dt>المعلم مقدم التقرير</dt><dd>{teacherName || '—'}</dd></div>
            {teacherProfile.subject && <div><dt>التخصص</dt><dd>{teacherProfile.subject}</dd></div>}
            {teacherProfile.department && <div><dt>القسم</dt><dd>{teacherProfile.department}</dd></div>}
            <div><dt>تاريخ الإرسال</dt><dd>{dateTimeLabel(submission?.submitted_at || submission?.created_at)}</dd></div>
          </dl></section>
          {visitSections.map(([key, title]) => <section className="visit-report-section" key={key}><h4>{title}</h4><p className="visit-report-text">{valueText(formData[key])}</p></section>)}
          <section className="visit-report-section"><div className="visit-report-rubric-heading"><div><h4>سلم تقدير الزيارة</h4><p>1 بحاجة إلى دعم · 2 نامٍ · 3 متمكن · 4 متقدم · 5 متميز</p></div><strong>المتوسط: {average} / 5</strong></div><div className="visit-report-rubric">{scores.map((item, index) => <div className="visit-report-score" key={item.key}><b>{String(index + 1).padStart(2, '0')}</b><span>{item.label}<small>{item.description}</small></span><strong>{item.score ?? '—'}<small>{item.score ? ratingLabels[item.score] : 'غير مسجل'}</small></strong></div>)}</div></section>
          {formData.description && <section className="visit-report-section"><h4>ملاحظات إضافية</h4><p className="visit-report-text">{valueText(formData.description)}</p></section>}
          <section className="visit-report-section visit-report-photos-section"><h4>شواهد وصور الزيارة ({files.length})</h4>{loadingPhotos ? <div className="visit-report-loading"><LoaderCircle size={17} className="spin" /> جارٍ تحميل الصور…</div> : <>
            {photoError && <div className="visit-report-photo-error"><AlertCircle size={15} />{photoError}</div>}
            {signedPhotos.length ? <div className="visit-report-photos">{signedPhotos.map((photo, index) => <figure key={photo.id}><div>{photo.signedUrl ? <img src={photo.signedUrl} alt={`شاهد الزيارة ${index + 1}`} /> : <span><FileText size={20} />تعذر عرض الصورة</span>}</div><figcaption>{photo.file_name || `شاهد ${index + 1}`}</figcaption></figure>)}</div> : <p className="visit-report-text">لا توجد صور مرفقة.</p>}
          </>}</section>
          {submission?.review_note && <section className="visit-report-section"><h4>ملاحظة الإدارة</h4><p className="visit-report-text">{submission.review_note}</p></section>}
          <footer className="visit-report-footer"><span>أُعد التقرير: {generatedAt}</span><span>وثيقة متابعة مهنية خاصة بالمدرسة</span></footer>
        </article>
        {reviewableStatuses.has(submission?.status) && <div className="visit-report-review-actions"><button className="mini-action approve" type="button" onClick={() => review('approved')}><Check size={14} />اعتماد الزيارة</button><button className="mini-action revise" type="button" onClick={() => review('needs_revision')}>طلب تعديل</button><button className="mini-action reject" type="button" onClick={() => review('rejected')}><X size={14} />رفض</button></div>}
      </section>
    </div>
    {createPortal(<article className="visit-report-print" dir="rtl">
      <header className="visit-print-header"><div><small>بوابة تسليم أعمال المعلمين</small><h1>تقرير زيارة صفية</h1><p>{submission?.title || 'زيارة صفية'}</p></div><span>{status}</span></header>
      <section className="visit-print-section"><h2>بيانات الزيارة</h2><dl className="visit-print-details">
        {visitFields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{key === 'visit_date' ? dateLabel(formData[key]) : valueText(formData[key])}</dd></div>)}
        <div><dt>المعلم مقدم التقرير</dt><dd>{teacherName || '—'}</dd></div>
        {teacherProfile.subject && <div><dt>التخصص</dt><dd>{teacherProfile.subject}</dd></div>}
        {teacherProfile.department && <div><dt>القسم</dt><dd>{teacherProfile.department}</dd></div>}
        <div><dt>تاريخ الإرسال</dt><dd>{dateTimeLabel(submission?.submitted_at || submission?.created_at)}</dd></div>
      </dl></section>
      {visitSections.map(([key, title]) => <section className="visit-print-section" key={`print-${key}`}><h2>{title}</h2><p>{valueText(formData[key])}</p></section>)}
      <section className="visit-print-section"><div className="visit-print-rubric-heading"><h2>سلم تقدير الزيارة</h2><strong>المتوسط: {average} / 5</strong></div><p className="visit-print-scale">1 بحاجة إلى دعم · 2 نامٍ · 3 متمكن · 4 متقدم · 5 متميز</p><table className="visit-print-rubric"><thead><tr><th>#</th><th>بند التقييم</th><th>الدرجة</th><th>الوصف</th></tr></thead><tbody>{scores.map((item, index) => <tr key={`print-score-${item.key}`}><td>{index + 1}</td><td><strong>{item.label}</strong><small>{item.description}</small></td><td>{item.score ?? '—'}</td><td>{item.score ? ratingLabels[item.score] : 'غير مسجل'}</td></tr>)}</tbody></table></section>
      {formData.description && <section className="visit-print-section"><h2>ملاحظات إضافية</h2><p>{valueText(formData.description)}</p></section>}
      <section className="visit-print-section"><h2>شواهد وصور الزيارة</h2>{signedPhotos.length ? <div className="visit-print-photos">{signedPhotos.filter((photo) => photo.signedUrl).map((photo, index) => <figure key={`print-photo-${photo.id}`}><img src={photo.signedUrl} alt={`شاهد الزيارة ${index + 1}`} /><figcaption>{photo.file_name || `شاهد ${index + 1}`}</figcaption></figure>)}</div> : <p>لا توجد صور مرفقة.</p>}</section>
      {submission?.review_note && <section className="visit-print-section"><h2>ملاحظة الإدارة</h2><p>{submission.review_note}</p></section>}
      <footer className="visit-print-footer"><span>تاريخ التقرير: {generatedAt}</span><span>وثيقة متابعة مهنية خاصة بالمدرسة</span></footer>
    </article>, document.body)}
  </>;
}

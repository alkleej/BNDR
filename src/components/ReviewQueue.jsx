import { useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Download, Eye, FileText, LoaderCircle, X } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import TeacherVisitReport from './TeacherVisitReport';

const statusLabels = {
  draft: 'مسودة',
  submitted: 'بانتظار المراجعة',
  in_review: 'قيد المراجعة',
  approved: 'معتمد',
  needs_revision: 'مطلوب تعديل',
  rejected: 'مرفوض',
};
const reviewableStatuses = new Set(['submitted', 'in_review', 'needs_revision', 'rejected']);
const formFieldLabels = {
  achievement_submission_type: 'طريقة توثيق الإنجاز', achievement_url: 'رابط شاهد الإنجاز',
  curriculum_period: 'الفصل أو الفترة الدراسية', academic_year: 'السنة الدراسية',
  remedial_diagnosis: 'تشخيص جوانب الاحتياج', remedial_plan: 'الخطة العلاجية', remedial_implementation: 'التنفيذ', remedial_impact: 'الأثر والنتائج',
  assessment_tool_type: 'نوع أداة التقويم', assessment_target_group: 'الفئة المستهدفة', assessment_purpose: 'غرض الاستخدام', assessment_evidence_summary: 'ملخص الشاهد',
  model_lesson_grade: 'صف الدرس', model_lesson_subject: 'مادة الدرس', model_lesson_topic: 'موضوع الدرس', model_lesson_objectives: 'أهداف التعلم', model_lesson_strategy: 'استراتيجية التدريس', model_lesson_reflection: 'انعكاس أو أثر الدرس',
  community_meeting_date: 'تاريخ اللقاء', community_meeting_topic: 'موضوع اللقاء', community_meeting_objectives: 'أهداف اللقاء', community_meeting_actions: 'القرارات والإجراءات', community_meeting_impact: 'أثر اللقاء',
  visit_date: 'تاريخ الزيارة', visited_teacher_name: 'المعلم المُزار', visit_grade: 'صف الزيارة', visit_section: 'الشعبة', visit_period: 'الحصة', visit_lesson_topic: 'موضوع الدرس',
  observation_areas: 'مجالات الملاحظة', visit_strengths: 'ممارسات متميزة', teacher_benefits: 'أوجه الاستفادة', recommendations: 'التوصيات', description: 'ملاحظات إضافية',
};

function dateLabel(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(value));
}

export default function ReviewQueue({ items, filesBySubmission, teacherNames = {}, teacherProfiles = {}, serviceNames = {}, taskNames = {}, tasks = [], versionGroups = {}, reviewHistoryBySubmission = {}, latestRevisionByParent = {}, communityAcknowledgements = [], acknowledgementLoadError = false, fileLoadError = false, onAcknowledge, acknowledgingId = '', communityLog = false, isStaff, onReview, onResubmit, compact = false }) {
  const [sortMode, setSortMode] = useState('submitted_desc');
  const [previewSubmission, setPreviewSubmission] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [signedUrl, setSignedUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const previewRequest = useRef(0);
  const [visitReportSubmission, setVisitReportSubmission] = useState(null);
  const acknowledgementBySubmission = Object.fromEntries(communityAcknowledgements.map((entry) => [entry.submission_id, entry]));
  const sortedItems = useMemo(() => [...items].sort((left, right) => {
    if (sortMode === 'due_asc') return new Date(tasks.find((task) => task.id === left.task_id)?.due_at || '9999-12-31') - new Date(tasks.find((task) => task.id === right.task_id)?.due_at || '9999-12-31');
    return new Date(right.submitted_at || right.created_at) - new Date(left.submitted_at || left.created_at);
  }), [items, sortMode, tasks]);

  async function openFile(file) {
    const requestId = ++previewRequest.current;
    setSelectedFile(file);
    setSignedUrl('');
    setPreviewError('');
    setPreviewLoading(true);
    try {
      const { data, error } = await supabase.storage.from('works').createSignedUrl(file.storage_key, 120);
      if (requestId !== previewRequest.current) return;
      setPreviewLoading(false);
      if (error || !data?.signedUrl) {
        setPreviewError('تعذرت معاينة الملف. تحقق من صلاحية الحساب وسياسة الوصول للملفات الخاصة.');
        return;
      }
      setSignedUrl(data.signedUrl);
    } catch {
      if (requestId !== previewRequest.current) return;
      setPreviewLoading(false);
      setPreviewError('تعذرت معاينة الملف. تحقق من الاتصال وصلاحية الوصول للملف الخاص.');
    }
  }

  function closePreview() {
    previewRequest.current += 1;
    setPreviewSubmission(null);
    setSelectedFile(null);
    setSignedUrl('');
    setPreviewLoading(false);
    setPreviewError('');
  }

  if (!items.length) {
    return <div className="empty-state"><span><FileText size={20} /></span><h3>لا توجد تسليمات</h3><p>ستظهر الأعمال هنا فور إرسالها من المعلمين.</p></div>;
  }

  return <>
    {isStaff && <div className="review-sort-toolbar"><span>{items.length} تسليم في القائمة</span><label>الترتيب<select value={sortMode} onChange={(event) => setSortMode(event.target.value)}><option value="submitted_desc">الأحدث تسليمًا</option><option value="due_asc">الأقرب موعدًا</option></select></label></div>}
    <div className={`responsive-table review-queue ${compact ? 'review-queue-compact' : ''}`}>
      <table><thead><tr><th>العمل</th>{isStaff && <th>المعلم</th>}<th>الحالة</th><th>تاريخ الإرسال</th><th>المرفقات</th>{onAcknowledge && !isStaff && <th>الاطلاع</th>}{isStaff && <th>إجراءات</th>}</tr></thead>
        <tbody>{sortedItems.map((item) => {
          const files = filesBySubmission[item.id] || [];
          const isVisitReport = Boolean(item.form_data?.visit_date && item.form_data?.visited_teacher_name);
          return <tr key={item.id}>
            <td>
              <strong>{item.title || 'عمل بدون عنوان'}</strong>
              {communityLog && <small className="review-context-line">{item.form_data?.community_meeting_date ? `تاريخ اللقاء: ${dateLabel(item.form_data.community_meeting_date)}` : ''}{item.form_data?.community_meeting_topic ? ` · ${item.form_data.community_meeting_topic}` : ''}</small>}
              {(serviceNames[item.service_id] || taskNames[item.task_id]) && <small className="review-context-line">{serviceNames[item.service_id] || 'عمل عام'}{taskNames[item.task_id] ? ` · التكليف: ${taskNames[item.task_id]}` : ''}</small>}
              {item.revision_of && <small className="review-revision-badge">نسخة معادة بعد طلب التعديل</small>}
              {item.review_note && <small className="review-note-inline">آخر ملاحظة: {item.review_note}</small>}
              {isStaff && item.form_data && Object.keys(item.form_data).length > 0 && <details className="teacher-form-data"><summary>تفاصيل النموذج للمراجع</summary><dl>{Object.entries(item.form_data).filter(([, value]) => value !== '' && value != null).map(([key, value]) => <div key={key}><dt>{formFieldLabels[key] || key.replaceAll('_', ' ')}</dt><dd>{Array.isArray(value) ? value.join('، ') : typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd></div>)}</dl></details>}
              {isStaff && isVisitReport && <button type="button" className="mini-action visit-report-open" onClick={() => setVisitReportSubmission(item)}><FileText size={14} /> معاينة تقرير الزيارة / PDF</button>}
              {latestRevisionByParent[item.id] && <small className="review-resubmitted-note">أُعيد التسليم بتاريخ {dateLabel(latestRevisionByParent[item.id].submitted_at || latestRevisionByParent[item.id].created_at)}</small>}
              {versionGroups[item.id]?.length > 0 && <details className="review-history-details"><summary>تسلسل النسخ والقرارات ({versionGroups[item.id].length})</summary><div className="review-history-list">{versionGroups[item.id].map((version) => <span key={`v:${version.id}`}><strong>نسخة: {statusLabels[version.status] || version.status}</strong><small>{dateLabel(version.submitted_at || version.created_at)} · {version.id === item.id ? 'هذا التسليم' : version.revision_of ? 'نسخة لاحقة' : 'الأصل'}</small>{version.review_note && <em>ملاحظة: {version.review_note}</em>}{(reviewHistoryBySubmission[version.id] || []).map((entry) => <small key={entry.id}>{statusLabels[entry.action] || entry.action} · {entry.actor_name || 'الإدارة'} · {dateLabel(entry.created_at)}{entry.details?.note ? ` — ${entry.details.note}` : ''}</small>)}</span>)}</div></details>}
              {!versionGroups[item.id]?.length && reviewHistoryBySubmission[item.id]?.length > 0 && <details className="review-history-details"><summary>سجل المراجعة ({reviewHistoryBySubmission[item.id].length})</summary><div className="review-history-list">{reviewHistoryBySubmission[item.id].map((entry) => <span key={entry.id}><strong>{statusLabels[entry.action] || entry.action}</strong><small>{entry.actor_name || 'الإدارة'} · {dateLabel(entry.created_at)}</small>{entry.details?.note && <em>{entry.details.note}</em>}</span>)}</div></details>}
              {!isStaff && item.status === 'needs_revision' && <button type="button" className="mini-action revise review-resubmit-button" onClick={() => onResubmit?.(item)}>إعادة التسليم بعد التعديل</button>}
            </td>
            {isStaff && <td>{teacherNames[item.teacher_id] || '—'}{teacherProfiles[item.teacher_id] && <small className="review-context-line">{[teacherProfiles[item.teacher_id].subject, teacherProfiles[item.teacher_id].department].filter(Boolean).join(' · ')}</small>}{tasks.find((task) => task.id === item.task_id)?.due_at && <small className="review-context-line">الموعد: {dateLabel(tasks.find((task) => task.id === item.task_id).due_at)}</small>}</td>}
            <td><span className={`status-badge status-${item.status || 'draft'}`}><span />{statusLabels[item.status] || statusLabels.draft}</span></td>
            <td>{dateLabel(item.submitted_at || item.created_at)}</td>
            <td>{fileLoadError ? <span className="muted-text">تعذر تحميل الملفات</span> : files.length ? <button type="button" className="mini-action review-preview" onClick={() => { previewRequest.current += 1; setPreviewSubmission(item); setSelectedFile(null); setSignedUrl(''); setPreviewLoading(false); setPreviewError(''); }}><Eye size={14} /> معاينة ({files.length})</button> : <span className="muted-text">لا يوجد ملف</span>}</td>
            {onAcknowledge && !isStaff && <td>{acknowledgementLoadError ? <span className="muted-text">تعذر تحميل الحالة</span> : (() => { const acknowledgement = acknowledgementBySubmission[item.id]; return acknowledgement ? <span className="community-ack-state"><Check size={13} /> تم الاطلاع<small>{dateLabel(acknowledgement.acknowledged_at)}</small></span> : <button type="button" className="mini-action review-preview" disabled={acknowledgingId === item.id} onClick={() => onAcknowledge(item.id)}>{acknowledgingId === item.id ? 'جارٍ الحفظ…' : 'تأكيد الاطلاع'}</button>; })()}</td>}
            {isStaff && <td><div className="review-actions">{reviewableStatuses.has(item.status) ? <>
              <button type="button" className="mini-action approve" onClick={() => onReview(item.id, 'approved')}><Check size={13} /> اعتماد</button>
              <button type="button" className="mini-action revise" onClick={() => onReview(item.id, 'needs_revision')}>طلب تعديل</button>
              <button type="button" className="mini-action reject" onClick={() => onReview(item.id, 'rejected')}><X size={13} /> رفض</button>
            </> : <span className="muted-text">لا إجراء</span>}</div></td>}
          </tr>;
        })}</tbody>
      </table>
    </div>

    {previewSubmission && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closePreview(); }}>
      <section className="modal-card review-preview-modal" role="dialog" aria-modal="true" aria-label={`مرفقات ${previewSubmission.title}`}>
        <header className="modal-header"><div><h2>معاينة ملفات التسليم</h2><p>{previewSubmission.title}</p></div><button className="icon-button" type="button" onClick={closePreview} aria-label="إغلاق"><X size={18} /></button></header>
        <div className="preview-file-list">{(filesBySubmission[previewSubmission.id] || []).map((file) => <button type="button" key={file.id} className={`preview-file-option ${selectedFile?.id === file.id ? 'selected' : ''}`} onClick={() => openFile(file)}><FileText size={16} /><span><strong>{file.file_name}</strong><small>{file.mime_type || 'نوع غير محدد'} · {file.size_bytes ? `${(file.size_bytes / 1024 / 1024).toFixed(2)} ميغابايت` : 'الحجم غير متاح'}</small></span><Eye size={15} /></button>)}</div>
        {previewLoading && <div className="preview-loading"><LoaderCircle size={19} className="spin" /> جارٍ طلب رابط آمن قصير العمر…</div>}
        {previewError && <div className="notice notice-error preview-error"><AlertCircle size={17} /><span>{previewError}</span></div>}
        {signedUrl && selectedFile && <div className="preview-content">
          <div className="preview-content-heading"><strong>{selectedFile.file_name}</strong><a className="mini-action review-download" href={signedUrl} target="_blank" rel="noreferrer"><Download size={14} /> فتح أو تنزيل</a></div>
          {selectedFile.mime_type?.startsWith('image/') ? <img key={`${selectedFile.id}:${signedUrl}`} className="preview-image" src={signedUrl} alt={`معاينة ${selectedFile.file_name}`} /> : selectedFile.mime_type === 'application/pdf' || selectedFile.file_name.toLowerCase().endsWith('.pdf') ? <iframe key={`${selectedFile.id}:${signedUrl}`} className="preview-pdf" title={`معاينة ${selectedFile.file_name}`} src={signedUrl} /> : <div className="preview-office-note"><FileText size={22} /><p>المعاينة المباشرة لهذا النوع غير مدعومة في المتصفح. استخدم «فتح أو تنزيل» لعرض الملف في جهازك.</p></div>}
          <small className="signed-url-note">الرابط مؤقت وينتهي خلال دقيقتين، ولا يجعل الملف عامًا.</small>
        </div>}
      </section>
    </div>}
    {visitReportSubmission && <TeacherVisitReport submission={visitReportSubmission} files={filesBySubmission[visitReportSubmission.id] || []} teacherName={teacherNames[visitReportSubmission.teacher_id] || ''} teacherProfile={teacherProfiles[visitReportSubmission.teacher_id] || {}} onReview={onReview} onClose={() => setVisitReportSubmission(null)} />}
  </>;
}

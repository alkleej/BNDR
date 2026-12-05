import { createContext, useContext, useState } from 'react';
import {
  BookOpen, CalendarDays, ClipboardCheck, FileText, Image, Info,
  NotebookPen, Paperclip, UsersRound,
} from 'lucide-react';
import './teacher-workspace.css';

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

const observationOptions = [
  'التخطيط للدرس', 'تنفيذ التعلم', 'إدارة الصف', 'التفاعل الصفي',
  'التقويم والتغذية الراجعة', 'توظيف مصادر التعلم', 'مراعاة الفروق الفردية',
];
const strengthOptions = [
  'وضوح الشرح', 'تنوع الاستراتيجيات', 'مشاركة المتعلمين', 'إدارة صف فاعلة',
  'أسئلة محفزة للتفكير', 'توظيف التقنية ومصادر التعلم', 'تقويم بنّاء',
];
const benefitOptions = [
  'تطوير التخطيط', 'تنويع استراتيجيات التدريس', 'تحسين إدارة الصف',
  'تطوير أساليب التقويم', 'تعزيز مشاركة المتعلمين', 'تبادل الخبرات المهنية',
];
const recommendationOptions = [
  'تنويع فرص مشاركة المتعلمين', 'تعزيز التقويم التكويني',
  'توظيف مصادر تعلم إضافية', 'مراعاة الفروق الفردية',
  'تطوير إدارة الوقت', 'تبادل ممارسة متميزة',
];

const InitialDataContext = createContext({});

function Field({ label, name, hint, required = false, type = 'text', ...props }) {
  const initialData = useContext(InitialDataContext);
  return <label className="tw-field">
    <span className="tw-field-label">{label}{required && <i aria-hidden="true">*</i>}</span>
    <input name={name} type={type} required={required} defaultValue={initialData[name] ?? ''} {...props} />
    {hint && <small className="tw-hint">{hint}</small>}
  </label>;
}

function TextArea({ label, name, hint, required = false, rows = 4, ...props }) {
  const initialData = useContext(InitialDataContext);
  return <label className="tw-field">
    <span className="tw-field-label">{label}{required && <i aria-hidden="true">*</i>}</span>
    <textarea name={name} rows={rows} required={required} defaultValue={initialData[name] ?? ''} {...props} />
    {hint && <small className="tw-hint">{hint}</small>}
  </label>;
}

function SelectField({ label, name, options, hint, required = false, placeholder = 'اختر…' }) {
  const initialData = useContext(InitialDataContext);
  return <label className="tw-field">
    <span className="tw-field-label">{label}{required && <i aria-hidden="true">*</i>}</span>
    <select name={name} required={required} defaultValue={initialData[name] ?? ''}>
      <option value="" disabled>{placeholder}</option>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    {hint && <small className="tw-hint">{hint}</small>}
  </label>;
}

function validateFiles(event, { maxCount = 1, maxBytes = 15 * 1024 * 1024 } = {}) {
  const input = event.currentTarget;
  const files = Array.from(input.files || []);
  let message = '';
  if (files.length > maxCount) message = `يمكن اختيار ${maxCount} ملف${maxCount > 1 ? 'ات كحد أقصى' : ' واحد فقط'}.`;
  else if (files.some((file) => file.size > maxBytes)) message = `حجم الملف الواحد أكبر من الحد المسموح (${Math.round(maxBytes / (1024 * 1024))}MB).`;
  input.setCustomValidity(message);
  if (message) input.reportValidity();
}

function FileField({ label, name, accept, hint, required = false, maxCount = 1, maxBytes }) {
  const validation = maxBytes ? { maxCount, maxBytes } : { maxCount };
  return <label className="tw-field tw-file-field">
    <span className="tw-field-label">{label}{required && <i aria-hidden="true">*</i>}</span>
    <span className="tw-file-control"><Paperclip size={17} aria-hidden="true" /><input
      name={name}
      type="file"
      accept={accept}
      required={required}
      multiple={maxCount > 1}
      onChange={(event) => validateFiles(event, validation)}
    /></span>
    {hint && <small className="tw-hint">{hint}</small>}
  </label>;
}

function CheckGroup({ title, name, options, hint }) {
  const initialData = useContext(InitialDataContext);
  const selectedValues = Array.isArray(initialData[name]) ? initialData[name].map(String) : [];
  return <fieldset className="tw-check-group">
    <legend>{title}</legend>
    {hint && <p className="tw-hint tw-group-hint">{hint}</p>}
    <div className="tw-check-grid">
      {options.map((option) => <label className="tw-check-option" key={option}>
        <input type="checkbox" name={name} value={option} defaultChecked={selectedValues.includes(option)} />
        <span>{option}</span>
      </label>)}
    </div>
  </fieldset>;
}

function ServiceHeading({ icon: Icon, title, description }) {
  return <div className="tw-section-heading">
    <span className="tw-section-icon"><Icon size={18} aria-hidden="true" /></span>
    <div><h3>{title}</h3>{description && <p>{description}</p>}</div>
  </div>;
}

function AchievementFields({ initialData }) {
  const [mode, setMode] = useState(initialData.achievement_submission_type || 'link');
  return <>
    <ServiceHeading icon={FileText} title="توثيق الإنجاز" description="أرفق شاهد الإنجاز أو أدخل رابطًا مباشرًا إليه." />
    <fieldset className="tw-choice-group">
      <legend>طريقة إرفاق الشاهد <i aria-hidden="true">*</i></legend>
      <label><input type="radio" name="achievement_submission_type" value="link" required checked={mode === 'link'} onChange={() => setMode('link')} /> رابط</label>
      <label><input type="radio" name="achievement_submission_type" value="file" checked={mode === 'file'} onChange={() => setMode('file')} /> ملف</label>
    </fieldset>
    {mode === 'link'
      ? <Field label="رابط الشاهد" name="achievement_url" type="url" required placeholder="https://…" hint="يمكن إدخال رابط ملف PDF؛ الحد الأقصى لحجم ملف PDF هو 15MB." />
      : <FileField label="ملف الشاهد" name="achievement_file" accept=".pdf,application/pdf" required hint="ملف PDF فقط، بحد أقصى 15MB." />}
  </>;
}

function CurriculumFields() {
  return <>
    <ServiceHeading icon={BookOpen} title="الخطط المنهجية" description="حدد الفترة الدراسية وأرفق الخطة ذات الصلة." />
    <div className="tw-grid tw-grid-2">
      <SelectField label="الفصل / الفترة الدراسية" name="curriculum_period" required options={[
        { value: 'first', label: 'الفصل الأول' }, { value: 'second', label: 'الفصل الثاني' },
        { value: 'third', label: 'الفصل الثالث' }, { value: 'semester_1', label: 'الفترة الأولى' },
        { value: 'semester_2', label: 'الفترة الثانية' }, { value: 'other', label: 'أخرى' },
      ]} />
      <Field label="السنة الدراسية" name="academic_year" required placeholder="مثال: 2025–2026" />
    </div>
    <FileField label="ملف الخطة" name="curriculum_plan_file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required hint="ملف PDF أو Word واحد لكل خطة؛ يمكن تقديم ثلاث خطط كحد أقصى، وبحد أقصى 15MB للملف." />
  </>;
}

function RemedialFields() {
  const parts = [
    ['تشخيص جوانب الاحتياج', 'remedial_diagnosis', 'صف المهارة أو الفجوة التعليمية التي جرى تحديدها.'],
    ['الخطة العلاجية', 'remedial_plan', 'اذكر الأهداف والإجراءات والمدة المقترحة.'],
    ['التنفيذ', 'remedial_implementation', 'وضح ما نُفذ من إجراءات ومتى.'],
    ['الأثر والنتائج', 'remedial_impact', 'لخص مؤشرات التقدم أو ما يحتاج إلى متابعة.'],
  ];
  return <>
    <ServiceHeading icon={ClipboardCheck} title="البرامج العلاجية" description="وثّق مراحل البرنامج من التشخيص إلى قياس الأثر." />
    <div className="tw-grid">
      {parts.map(([label, name, hint]) => <TextArea key={name} label={label} name={name} hint={hint} required rows={3} />)}
    </div>
    <FileField label="شاهد البرنامج" name="remedial_evidence_file" accept=".pdf,application/pdf" required hint="ملف PDF واحد، بحد أقصى 15MB." />
  </>;
}

function AssessmentFields() {
  return <>
    <ServiceHeading icon={ClipboardCheck} title="أدوات التقويم" description="بيّن الأداة والفئة والغرض، وأرفق وصفًا موجزًا للشاهد." />
    <div className="tw-grid tw-grid-2">
      <SelectField label="نوع الأداة" name="assessment_tool_type" required options={[
        { value: 'measurement_tool', label: 'أداة قياس' }, { value: 'survey', label: 'استبانة' },
        { value: 'rating_scale', label: 'سلم تقدير' }, { value: 'results_analysis', label: 'تحليل نتائج' },
        { value: 'other', label: 'أخرى' },
      ]} />
      <Field label="الفئة المستهدفة" name="assessment_target_group" required placeholder="مثال: طلبة الصف…" />
      <TextArea label="غرض الاستخدام" name="assessment_purpose" required rows={3} placeholder="ما المهارة أو ناتج التعلم المراد تقويمه؟" />
      <TextArea label="ملخص الشاهد" name="assessment_evidence_summary" required rows={3} placeholder="لخص طريقة التطبيق أو أبرز ما أظهرته النتائج." />
    </div>
    <FileField label="ملف أداة التقويم" name="assessment_evidence_file" accept=".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required hint="أرفق شاهدًا واحدًا بصيغة PDF أو Word أو Excel، بحد أقصى 15MB." />
  </>;
}

function CharterFields() {
  return <>
    <ServiceHeading icon={NotebookPen} title="ميثاق المعلم" />
    <div className="tw-notice" role="status">
      <Info size={19} aria-hidden="true" />
      <p>يظهر محتوى الميثاق وخيار الاعتراف بالاطلاع وفق النسخة المنشورة. ويؤكد التسجيل الاطلاع على تلك النسخة؛ سيقوم التطبيق المضيف بربط المحتوى والتسجيل بمصدره المعتمد.</p>
    </div>
  </>;
}

function ModelLessonFields() {
  return <>
    <ServiceHeading icon={BookOpen} title="الدروس النموذجية" description="سجل عناصر الدرس وأرفق شاهدًا داعمًا." />
    <div className="tw-grid tw-grid-2">
      <Field label="الصف" name="model_lesson_grade" required />
      <Field label="المادة" name="model_lesson_subject" required />
      <Field label="موضوع الدرس" name="model_lesson_topic" required />
      <TextArea label="أهداف التعلم" name="model_lesson_objectives" required rows={3} />
      <TextArea label="استراتيجية التدريس" name="model_lesson_strategy" required rows={3} />
      <TextArea label="انعكاس أو أثر الدرس" name="model_lesson_reflection" required rows={3} hint="ما أثر الدرس؟ وما الذي تعلمته أو ستطوره لاحقًا؟" />
    </div>
    <FileField label="شاهد الدرس" name="model_lesson_evidence" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required hint="ملف PDF أو صورة JPG/PNG، بحد أقصى 15MB." />
  </>;
}

function LearningCommunityFields() {
  return <>
    <ServiceHeading icon={UsersRound} title="مجتمعات التعلم المهنية" description="وثّق اللقاء ومخرجاته دون إدراج أسماء أو قائمة أعضاء." />
    <div className="tw-grid tw-grid-2">
      <Field label="تاريخ اللقاء" name="community_meeting_date" type="date" required />
      <Field label="موضوع اللقاء" name="community_meeting_topic" required />
      <TextArea label="أهداف اللقاء" name="community_meeting_objectives" required rows={3} />
      <TextArea label="القرارات والإجراءات" name="community_meeting_actions" required rows={3} />
      <TextArea label="الأثر" name="community_meeting_impact" required rows={3} />
    </div>
    <FileField label="تقرير اللقاء" name="community_report_file" accept=".pdf,application/pdf" required hint="تقرير PDF واحد، بحد أقصى 15MB." />
  </>;
}

function TeacherVisitFields() {
  const initialData = useContext(InitialDataContext);
  return <>
    <ServiceHeading icon={CalendarDays} title="الزيارات الصفية" description="أدخل بيانات الزيارة، ثم قيّم الممارسة وفق سلم 1–5." />
    <div className="tw-grid tw-grid-2">
      <Field label="تاريخ الزيارة" name="visit_date" type="date" required />
      <Field label="اسم المعلم المُزار" name="visited_teacher_name" required />
      <Field label="الصف" name="visit_grade" required />
      <Field label="الشعبة" name="visit_section" required />
      <Field label="الحصة" name="visit_period" required placeholder="مثال: الثالثة" />
      <Field label="موضوع الدرس" name="visit_lesson_topic" required />
    </div>
    <FileField label="صور الزيارة" name="visit_photos" accept=".jpg,.jpeg,.png,image/jpeg,image/png" required maxCount={4} maxBytes={5 * 1024 * 1024} hint="اختر من صورة إلى 4 صور JPG/PNG؛ الحد الأقصى 5MB لكل صورة." />

    <div className="tw-subsection">
      <h4>مجالات الملاحظة والممارسات</h4>
      <CheckGroup title="مجالات الملاحظة" name="observation_areas" options={observationOptions} />
      <CheckGroup title="ممارسات متميزة" name="visit_strengths" options={strengthOptions} />
      <CheckGroup title="أوجه الاستفادة" name="teacher_benefits" options={benefitOptions} />
      <CheckGroup title="توصيات مقترحة" name="recommendations" options={recommendationOptions} />
    </div>

    <div className="tw-subsection">
      <div className="tw-rubric-title"><h4>سلم تقدير الزيارة</h4><p>اختر درجة واحدة لكل بند: 1 بحاجة إلى دعم، 2 نامٍ، 3 متمكن، 4 متقدم، 5 متميز.</p></div>
      <div className="tw-rubric-scale" aria-label="وصف درجات التقييم">
        <span>1 · بحاجة إلى دعم</span><span>2 · نامٍ</span><span>3 · متمكن</span><span>4 · متقدم</span><span>5 · متميز</span>
      </div>
      <div className="tw-rubric-list">
        {rubricItems.map(([name, title, description], index) => <fieldset className="tw-rubric-row" key={name}>
          <legend><b>{String(index + 1).padStart(2, '0')}</b><span><strong>{title}</strong><small>{description}</small></span></legend>
          <div className="tw-rubric-options" role="radiogroup" aria-label={title}>
            {[1, 2, 3, 4, 5].map((score) => <label key={score} title={`${score} من 5`}>
              <input type="radio" name={`visit_rubric_${name}`} value={score} required={score === 1} defaultChecked={String(initialData[`visit_rubric_${name}`] ?? '') === String(score)} />
              <span>{score}</span>
            </label>)}
          </div>
        </fieldset>)}
      </div>
    </div>
  </>;
}

const serviceFields = {
  achievement: AchievementFields,
  'curriculum-plans': CurriculumFields,
  'remedial-programs': RemedialFields,
  'assessment-tools': AssessmentFields,
  'teaching-charter': CharterFields,
  'model-lessons': ModelLessonFields,
  'learning-communities': LearningCommunityFields,
  'teacher-visits': TeacherVisitFields,
};

export default function TeacherServiceFields({ serviceOptions, selectedServiceId, onServiceChange, serviceSlug, initialData = {} }) {
  const services = Array.isArray(serviceOptions) ? serviceOptions : [];
  const selectedService = services.find((service) => String(service.id) === String(selectedServiceId));
  const slug = selectedService?.slug || selectedService?.service_slug || serviceSlug || '';
  const Fields = serviceFields[slug];
  const serviceLabel = selectedService?.title || selectedService?.name || '';

  return <section className="teacher-service-fields" dir="rtl" aria-label="حقول خدمات المعلم">
    {!selectedServiceId && <label className="tw-field tw-service-select">
      <span className="tw-field-label">اختر الخدمة<i aria-hidden="true">*</i></span>
      <select name="service_id" value={selectedServiceId || ''} required onChange={(event) => onServiceChange?.(event.target.value)}>
        <option value="" disabled>اختر الخدمة التي تريد توثيقها…</option>
        {services.map((service) => <option key={service.id} value={service.id}>{service.title || service.name}</option>)}
      </select>
      <small className="tw-hint">ستظهر الحقول التابعة بعد اختيار الخدمة.</small>
    </label>}
    {selectedServiceId && Fields && <div className="tw-service-content" key={`${selectedServiceId}-${slug}`}>
      {serviceLabel && <div className="tw-selected-service"><span><Image size={15} aria-hidden="true" /></span><div><small>الخدمة المحددة</small><strong>{serviceLabel}</strong></div></div>}
      <InitialDataContext.Provider value={initialData}>
        {slug === 'achievement'
          ? <Fields key={`${selectedServiceId}-${slug}`} initialData={initialData} />
          : <Fields initialData={initialData} />}
      </InitialDataContext.Provider>
    </div>}
    {selectedServiceId && !Fields && <div className="tw-notice" role="status"><Info size={19} aria-hidden="true" /><p>تم اختيار الخدمة{serviceLabel ? ` «${serviceLabel}»` : ''}، لكن لا توجد حقول مخصصة لها في هذا المكوّن.</p></div>}
  </section>;
}

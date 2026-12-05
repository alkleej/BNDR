import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Check, Copy, FilePlus2, KeyRound, LockKeyhole, Pencil, Plus, Search, ShieldCheck, UserRound, Users, X } from 'lucide-react';

const emptyForm = { login_id: '', full_name: '', subject: '', department: '', phone_number: '' };

function dateLabel(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(value));
}

export default function TeacherAdmin({ teachers, loading, creating, updating, archivingId, credentials, onCreate, onUpdate, onSetActive, onDismissCredentials }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [copied, setCopied] = useState('');

  const visibleTeachers = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return teachers.filter((teacher) => {
      if (statusFilter === 'active' && !teacher.is_active) return false;
      if (statusFilter === 'archived' && teacher.is_active) return false;
      return !term || [teacher.full_name, teacher.login_id, teacher.subject, teacher.department, teacher.phone_number]
        .some((value) => String(value || '').toLocaleLowerCase().includes(term));
    });
  }, [teachers, query, statusFilter]);

  function openCreate() {
    setForm(emptyForm);
    setDialog({ mode: 'create' });
  }

  function openEdit(teacher) {
    setForm({ login_id: teacher.login_id || '', full_name: teacher.full_name || '', subject: teacher.subject || '', department: teacher.department || '', phone_number: teacher.phone_number || '' });
    setDialog({ mode: 'edit', teacher });
  }

  async function submit(event) {
    event.preventDefault();
    const saved = dialog.mode === 'create'
      ? await onCreate(form)
      : await onUpdate(dialog.teacher.id, form);
    if (saved) setDialog(null);
  }

  async function copyValue(label, value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(''), 1600);
    } catch {
      setCopied('failed');
    }
  }

  async function changeStatus(teacher) {
    if (teacher.is_active && !window.confirm(`أرشفة حساب ${teacher.full_name}؟ سيتوقف دخوله، وستبقى تسليماته وملفاته محفوظة ويمكن استعادة الحساب لاحقًا.`)) return;
    await onSetActive(teacher.id, !teacher.is_active);
  }

  const activeCount = teachers.filter((teacher) => teacher.is_active).length;
  const archivedCount = teachers.length - activeCount;

  return <section className="page-section teacher-admin-page">
    <div className="page-title-row"><div><div className="eyebrow">إدارة الحسابات</div><h1>المعلمون</h1><p>إدارة بيانات المعلمين وأرقام الدخول، مع أرشفة قابلة للاستعادة تحفظ الأعمال السابقة.</p></div><button className="button button-primary" onClick={openCreate}><Plus size={17} /> إنشاء حساب معلم</button></div>

    <div className="teacher-security-note"><span><ShieldCheck size={18} /></span><p><strong>رقم دخول تختاره الإدارة</strong> أدخل رقمًا فريدًا من 10 أرقام للبوابة؛ يبقى ثابتًا بعد الإنشاء. لا تستخدم السجل المدني. كلمة المرور المؤقتة تُنشأ خادميًا وتظهر مرة واحدة فقط.</p></div>

    <section className="panel teacher-directory">
      <div className="teacher-directory-heading"><div className="panel-heading"><div><span className="eyebrow">سجل الحسابات</span><h2>{statusFilter === 'active' ? `${activeCount} معلم نشط` : statusFilter === 'archived' ? `${archivedCount} معلم مؤرشف` : `${teachers.length} معلم`}</h2></div><span className="soft-icon"><Users size={17} /></span></div><label className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث بالاسم أو رقم الدخول أو التخصص" /></label></div>
      <div className="teacher-filter-row" role="group" aria-label="تصفية المعلمين"><button type="button" className={statusFilter === 'active' ? 'teacher-filter active' : 'teacher-filter'} onClick={() => setStatusFilter('active')}>النشطون ({activeCount})</button><button type="button" className={statusFilter === 'archived' ? 'teacher-filter active' : 'teacher-filter'} onClick={() => setStatusFilter('archived')}>المؤرشفون ({archivedCount})</button><button type="button" className={statusFilter === 'all' ? 'teacher-filter active' : 'teacher-filter'} onClick={() => setStatusFilter('all')}>الكل ({teachers.length})</button></div>
      {loading ? <div className="loading-state teacher-loading"><span className="loader" /> جارٍ تحميل حسابات المعلمين…</div> : visibleTeachers.length === 0 ? <div className="empty-state"><span><UserRound size={20} /></span><h3>{teachers.length ? 'لا توجد نتائج مطابقة' : 'لم تُنشأ حسابات معلمين بعد'}</h3><p>{teachers.length ? 'جرّب البحث باسم مختلف أو غيّر التصفية.' : 'أنشئ الحساب بإدخال رقم دخول تختاره الإدارة والبيانات المهنية.'}</p>{!teachers.length && <button className="button button-primary" onClick={openCreate}><FilePlus2 size={16} /> إنشاء أول حساب</button>}</div> : <div className="responsive-table"><table className="teacher-table"><thead><tr><th>المعلم</th><th>رقم الدخول</th><th>التخصص</th><th>القسم</th><th>رقم التواصل</th><th>الحالة</th><th>تاريخ الإنشاء</th><th>إجراء</th></tr></thead><tbody>{visibleTeachers.map((teacher) => <tr key={teacher.id}><td><strong className="teacher-name">{teacher.full_name || '—'}</strong></td><td><span className="teacher-login-id" dir="ltr">{teacher.login_id || 'غير مرتبط'}</span></td><td>{teacher.subject || '—'}</td><td>{teacher.department || '—'}</td><td dir="ltr">{teacher.phone_number || '—'}</td><td><span className={`teacher-state ${teacher.is_active ? 'active' : 'inactive'}`}>{teacher.is_active ? 'نشط' : 'مؤرشف'}</span></td><td>{dateLabel(teacher.created_at)}</td><td><div className="teacher-row-actions"><button className="mini-action teacher-edit" onClick={() => openEdit(teacher)}><Pencil size={13} /> تعديل البيانات</button><button className={`mini-action ${teacher.is_active ? 'teacher-archive' : 'teacher-restore'}`} disabled={archivingId === teacher.id} onClick={() => changeStatus(teacher)}>{teacher.is_active ? <><Archive size={13} /> أرشفة</> : <><ArchiveRestore size={13} /> استعادة</>}</button></div></td></tr>)}</tbody></table></div>}
    </section>

    {dialog && <Dialog title={dialog.mode === 'create' ? 'إنشاء حساب معلم' : 'تعديل بيانات المعلم'} onClose={() => setDialog(null)}>
      <p className="modal-intro">{dialog.mode === 'create' ? 'اختر رقم دخول فريدًا من 10 أرقام؛ سيبقى معرف المعلم الثابت للبوابة.' : `رقم الدخول الثابت: ${dialog.teacher.login_id || 'غير مرتبط'}. لا يُغيّر بعد إنشاء الحساب.`}</p>
      <form className="form-stack teacher-form" onSubmit={submit}>
        {dialog.mode === 'create' && <label>رقم الدخول (10 أرقام)<input autoFocus name="login_id" type="text" inputMode="numeric" pattern="[0-9]{10}" minLength="10" maxLength="10" autoComplete="off" value={form.login_id} onChange={(event) => setForm({ ...form, login_id: event.target.value.replace(/\D/g, '').slice(0, 10) })} placeholder="مثال: 1234567890" dir="ltr" required /></label>}
        <label>اسم المعلم<input autoFocus={dialog.mode === 'edit'} value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} required minLength="2" maxLength="120" placeholder="الاسم الكامل" /></label>
        <label>التخصص<input value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} required minLength="2" maxLength="80" placeholder="مثال: الرياضيات" /></label>
        <label>القسم أو المرحلة <span className="optional-label">اختياري</span><input value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} maxLength="100" placeholder="مثال: المرحلة المتوسطة" /></label>
        <label>رقم التواصل <span className="optional-label">اختياري</span><input inputMode="tel" value={form.phone_number} onChange={(event) => setForm({ ...form, phone_number: event.target.value })} maxLength="24" placeholder="05xxxxxxxx" dir="ltr" /></label>
        <button className="button button-primary full-width" type="submit" disabled={creating || updating}>{creating || updating ? <><span className="loader button-loader" /> جارٍ الحفظ…</> : dialog.mode === 'create' ? <><Plus size={16} /> إنشاء الحساب</> : <><Check size={16} /> حفظ التعديلات</>}</button>
      </form>
      {dialog.mode === 'create' && <div className="modal-footnote"><LockKeyhole size={15} /> رقم دخول البوابة ليس السجل المدني. لن يُقبل الرقم إذا كان مستخدمًا من قبل.</div>}
    </Dialog>}

    {credentials && <Dialog title="تم إنشاء حساب المعلم" onClose={onDismissCredentials}>
      <div className="credential-warning"><KeyRound size={18} /><p>انسخ بيانات الدخول وسلّمها للمعلم عبر قناة آمنة. لن تظهر كلمة المرور مرة أخرى بعد إغلاق هذه النافذة.</p></div>
      <div className="credential-person"><span className="avatar">{(credentials.full_name || 'م').slice(0, 1)}</span><strong>{credentials.full_name}</strong><small>{credentials.subject}</small></div>
      <CredentialLine label="رقم الدخول" value={credentials.login_id} copied={copied === 'رقم الدخول'} onCopy={() => copyValue('رقم الدخول', credentials.login_id)} />
      <CredentialLine label="كلمة المرور المؤقتة" value={credentials.temporary_password} copied={copied === 'كلمة المرور المؤقتة'} onCopy={() => copyValue('كلمة المرور المؤقتة', credentials.temporary_password)} />
      {copied === 'failed' && <p className="copy-error">تعذر النسخ تلقائيًا؛ حدّد النص وانسخه يدويًا.</p>}
      <div className="credential-actions"><button className="button button-secondary" onClick={onDismissCredentials}>أغلقتُ البيانات</button><span>تذكير: لا تُرسلها في قناة عامة.</span></div>
    </Dialog>}
  </section>;
}

function CredentialLine({ label, value, copied, onCopy }) {
  return <div className="credential-line"><div><small>{label}</small><strong dir="ltr">{value}</strong></div><button className="icon-button" onClick={onCopy} aria-label={`نسخ ${label}`} title={`نسخ ${label}`}>{copied ? <Check size={16} /> : <Copy size={16} />}</button></div>;
}

function Dialog({ title, onClose, children }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal-card teacher-modal" role="dialog" aria-modal="true" aria-label={title}><header className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="إغلاق"><X size={18} /></button></header>{children}</section></div>;
}

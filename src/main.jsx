import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertCircle, ArrowDownToLine, ArrowLeft, Bell, BookOpenCheck,
  BriefcaseBusiness, CalendarDays, Check, CheckCheck, ChevronDown, ClipboardList,
  Clock3, FileCheck2, FilePlus2, FileText, LayoutDashboard,
  LockKeyhole, LogOut, Menu, MessageSquareText, RefreshCw, Search, ShieldCheck,
  Stethoscope, UserPlus, Users, X,
} from 'lucide-react';
import { getSupabaseConfigError, supabase, supabaseConfigured } from './lib/supabaseClient';
import TeacherAdmin from './components/TeacherAdmin';
import ReviewQueue from './components/ReviewQueue';
import './styles.css';
import './components/admin-workflows.css';
import { createRoot } from 'react-dom/client';

const services = [
  { slug: 'achievement', title: 'ملف الإنجاز', description: 'اجمع شواهدك المهنية في سجل مرتب.', icon: BriefcaseBusiness, color: 'mint' },
  { slug: 'curriculum-plans', title: 'خطط توزيع المنهج', description: 'ارفع خطة توزيع المنهج وتابع اعتمادها.', icon: CalendarDays, color: 'blue' },
  { slug: 'remedial-programs', title: 'البرامج العلاجية', description: 'وثّق التدخلات وخطط دعم الطلاب.', icon: Stethoscope, color: 'gold' },
  { slug: 'assessment-tools', title: 'أدوات التقويم المتنوعة', description: 'شارك أدوات القياس والتقويم.', icon: ClipboardList, color: 'plum' },
  { slug: 'teaching-charter', title: 'ميثاق أخلاقيات التعليم', description: 'اطّلع على الميثاق وأكّد قراءته.', icon: ShieldCheck, color: 'mint' },
  { slug: 'model-lessons', title: 'الدروس النموذجية', description: 'اعرض خبراتك الصفية ودروسك.', icon: BookOpenCheck, color: 'blue' },
  { slug: 'learning-communities', title: 'مجتمعات التعلم المهنية', description: 'شارك في التعلم والتطوير التعاوني.', icon: Users, color: 'gold' },
  { slug: 'teacher-visits', title: 'تبادل زيارات المعلمين', description: 'نظّم الزيارات الفنية وتابعها.', icon: Activity, color: 'plum' },
];
const navItems = [
  { id: 'overview', label: 'الرئيسية', icon: LayoutDashboard },
  { id: 'services', label: 'الخدمات', icon: BriefcaseBusiness },
  { id: 'submissions', label: 'تسليماتي', icon: FileCheck2 },
  { id: 'tasks', label: 'المهام الأسبوعية', icon: ClipboardList },
  { id: 'visits', label: 'الزيارات الفنية', icon: CalendarDays },
];
const statusLabels = { draft: 'مسودة', submitted: 'بانتظار المراجعة', in_review: 'قيد المراجعة', approved: 'معتمد', needs_revision: 'مطلوب تعديل', rejected: 'مرفوض' };
const roleLabels = { teacher: 'معلم', supervisor: 'مشرف', admin: 'إدارة' };
const appBaseUrl = import.meta.env.BASE_URL;
const authAliasDomain = 'accounts.schoolportal.invalid';

function authAliasForLoginId(loginId) {
  return `${loginId}@${authAliasDomain}`;
}

function dateLabel(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(value));
}

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loginId, setLoginId] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPageState] = useState('overview');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submissions, setSubmissions] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [visits, setVisits] = useState([]);
  const [adminSummary, setAdminSummary] = useState(null);
  const [teacherNames, setTeacherNames] = useState({});
  const [teachers, setTeachers] = useState([]);
  const [creatingTeacher, setCreatingTeacher] = useState(false);
  const [updatingTeacher, setUpdatingTeacher] = useState(false);
  const [teacherCredentials, setTeacherCredentials] = useState(null);
  const [submissionFiles, setSubmissionFiles] = useState([]);
  const [archivingTeacherId, setArchivingTeacherId] = useState('');
  const [reviewDialog, setReviewDialog] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  function setPage(nextPage) {
    setPageState(nextPage);
    if (nextPage !== 'teachers') setTeacherCredentials(null);
  }
  const [showSubmission, setShowSubmission] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadProfile = useCallback(async (userId) => {
    if (!supabase || !userId) { setProfile(null); return; }
    const [profileResult, loginIdResult] = await Promise.all([
      supabase.from('profiles').select('id,full_name,role,subject,department,is_active').eq('id', userId).maybeSingle(),
      supabase.from('account_login_ids').select('login_id').eq('user_id', userId).maybeSingle(),
    ]);
    if (profileResult.error) { setError('تعذر تحميل بيانات الحساب. تحقق من الاتصال وسياسات RLS.'); return null; }
    if (!profileResult.data || profileResult.data.is_active !== true) {
      setProfile(null);
      setLoginId('');
      setError(profileResult.data ? 'هذا الحساب مؤرشف؛ تم إنهاء الجلسة. تواصل مع الإدارة لاستعادته.' : 'لا يوجد ملف نشط مرتبط بهذا الحساب؛ تم إنهاء الجلسة.');
      await supabase.auth.signOut();
      return null;
    }
    if (loginIdResult.error) setError('تعذر تحميل رقم الدخول المرتبط بالحساب.');
    setProfile(profileResult.data);
    setLoginId(loginIdResult.data?.login_id || '');
    return profileResult.data;
  }, []);

  const loadWorkspace = useCallback(async (user, role) => {
    if (!supabase || !user) return;
    setRefreshing(true);
    setError('');
    const summaryRequest = role === 'admin' ? Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'teacher').eq('is_active', true),
      supabase.from('submissions').select('id', { count: 'exact', head: true }).in('status', ['submitted', 'in_review']),
      supabase.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'approved'),
      supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('is_active', true),
    ]) : Promise.resolve(null);
    const [subRes, annRes, taskRes, visitRes, summaryResults] = await Promise.all([
      supabase.from('submissions').select('id,title,status,submitted_at,created_at,service_id,teacher_id,review_note').order('created_at', { ascending: false }).limit(50),
      supabase.from('announcements').select('id,title,body,starts_at').eq('is_published', true).order('starts_at', { ascending: false }).limit(6),
      supabase.from('tasks').select('id,title,description,due_at,created_at').eq('is_active', true).order('due_at', { ascending: true }).limit(10),
      supabase.from('visits').select('id,title,scheduled_at,status,teacher_id').order('scheduled_at', { ascending: true }).limit(10),
      summaryRequest,
    ]);
    if (subRes.error) setError('تعذر تحميل التسليمات. راجع migration وصلاحيات RLS.');
    setSubmissions(subRes.data || []);
    const submissionIds = (subRes.data || []).map((item) => item.id);
    if (submissionIds.length) {
      const { data: fileRows, error: filesError } = await supabase.from('submission_files')
        .select('id,submission_id,storage_key,file_name,mime_type,size_bytes,created_at')
        .in('submission_id', submissionIds).order('created_at', { ascending: false }).limit(500);
      if (filesError) setError('تعذر تحميل مرفقات التسليمات. تحقق من صلاحيات المراجعة وسياسة الملفات.');
      setSubmissionFiles(fileRows || []);
    } else setSubmissionFiles([]);
    setAnnouncements(annRes.data || []);
    setTasks(taskRes.data || []);
    setVisits(visitRes.data || []);
    if (role === 'admin') {
      const [teachers, pending, approved, activeTasks] = summaryResults || [];
      const summaryError = [teachers, pending, approved, activeTasks].find((result) => result?.error);
      if (summaryError) {
        setAdminSummary(null);
        setError('تعذر تحميل مؤشرات الإدارة؛ تحقق من صلاحيات RLS.');
      } else {
        setAdminSummary({ teachers: teachers.count || 0, pending: pending.count || 0, approved: approved.count || 0, tasks: activeTasks.count || 0 });
      }
      const teacherIds = [...new Set((subRes.data || []).map((item) => item.teacher_id).filter(Boolean))];
      if (teacherIds.length) {
        const { data: teacherRows, error: teacherError } = await supabase.from('profiles').select('id,full_name').in('id', teacherIds);
        if (teacherError) setError('تعذر تحميل أسماء أصحاب الأعمال.');
        setTeacherNames(Object.fromEntries((teacherRows || []).map((row) => [row.id, row.full_name || 'معلم'])));
      } else setTeacherNames({});
      const { data: profileRows, error: profilesError } = await supabase.from('profiles')
        .select('id,full_name,subject,department,phone_number,is_active,created_at')
        .eq('role', 'teacher').order('created_at', { ascending: false }).limit(500);
      if (profilesError) {
        setTeachers([]);
        setError('تعذر تحميل سجل المعلمين. تحقق من صلاحية الإدارة وسياسات RLS.');
      } else if (profileRows?.length) {
        const { data: loginRows, error: loginError } = await supabase.from('account_login_ids')
          .select('user_id,login_id').in('user_id', profileRows.map((row) => row.id));
        if (loginError) setError('تعذر تحميل أرقام الدخول المرتبطة بالحسابات.');
        const loginByUser = Object.fromEntries((loginRows || []).map((row) => [row.user_id, row.login_id]));
        setTeachers(profileRows.map((row) => ({ ...row, login_id: loginByUser[row.id] || '' })));
      } else setTeachers([]);
    } else {
      setAdminSummary(null);
      setTeachers([]);
      if (role === 'supervisor') {
        const teacherIds = [...new Set((subRes.data || []).map((item) => item.teacher_id).filter(Boolean))];
        if (teacherIds.length) {
          const { data: teacherRows, error: teacherError } = await supabase.from('profiles').select('id,full_name').in('id', teacherIds);
          if (teacherError) setError('تعذر تحميل أسماء أصحاب الأعمال ضمن نطاق الإشراف.');
          setTeacherNames(Object.fromEntries((teacherRows || []).map((row) => [row.id, row.full_name || 'معلم'])));
        } else setTeacherNames({});
      } else setTeacherNames({});
    }
    setRefreshing(false);
  }, []);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      setSession(data.session);
      const loadedProfile = await loadProfile(data.session.user.id);
      if (loadedProfile?.is_active) await loadWorkspace(data.session.user, loadedProfile.role);
    }
  }, [loadProfile, loadWorkspace]);

  useEffect(() => {
    if (!supabase) { setLoading(false); return undefined; }
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session) {
        const loadedProfile = await loadProfile(data.session.user.id);
        if (loadedProfile?.is_active) await loadWorkspace(data.session.user, loadedProfile.role);
      }
      if (mounted) setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        queueMicrotask(() => {
          loadProfile(nextSession.user.id).then((loadedProfile) => loadedProfile?.is_active ? loadWorkspace(nextSession.user, loadedProfile.role) : null);
        });
      } else {
        setProfile(null); setLoginId(''); setSubmissions([]); setSubmissionFiles([]); setTasks([]); setVisits([]); setAnnouncements([]); setAdminSummary(null); setTeacherNames({}); setTeachers([]); setTeacherCredentials(null);
      }
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, [loadProfile, loadWorkspace]);

  const isStaff = profile?.role === 'admin' || profile?.role === 'supervisor';
  const visibleSubmissions = useMemo(() => submissions.filter((item) => `${item.title || ''} ${statusLabels[item.status] || item.status}`.toLowerCase().includes(search.toLowerCase())), [submissions, search]);
  const filesBySubmission = useMemo(() => submissionFiles.reduce((map, file) => {
    map[file.submission_id] ||= [];
    map[file.submission_id].push(file);
    return map;
  }, {}), [submissionFiles]);
  const pendingCount = submissions.filter((item) => ['submitted', 'in_review'].includes(item.status)).length;

  async function signIn(event) {
    event.preventDefault(); setError(''); setNotice('');
    if (!supabase) return setError('إعداد الاتصال بـ Supabase غير مكتمل.');
    const form = new FormData(event.currentTarget);
    const enteredLoginId = String(form.get('login_id') || '').trim();
    if (!/^\d{10}$/.test(enteredLoginId)) return setError('أدخل رقم دخول مكوّنًا من 10 أرقام.');
    const { error: authError } = await supabase.auth.signInWithPassword({ email: authAliasForLoginId(enteredLoginId), password: form.get('password') });
    if (authError) setError('تعذر تسجيل الدخول. تحقق من رقم الدخول وكلمة المرور أو تواصل مع الإدارة.');
    else { setShowLogin(false); setNotice('تم تسجيل الدخول بنجاح.'); }
  }

  async function signOut() {
    setTeacherCredentials(null);
    if (supabase) await supabase.auth.signOut();
    setPage('overview'); setNotice('تم تسجيل الخروج.');
  }

  async function createSubmission(event) {
    event.preventDefault(); setError('');
    if (!supabase || !session?.user) return;
    const form = new FormData(event.currentTarget);
    const file = form.get('file');
    const { data: serviceRow, error: serviceError } = await supabase.from('services')
      .select('id').eq('slug', form.get('service_id')).single();
    if (serviceError || !serviceRow) return setError('الخدمة غير متاحة حاليًا. تحقق من تحميل قائمة الخدمات في قاعدة البيانات.');
    const { data: row, error: insertError } = await supabase.from('submissions').insert({
      teacher_id: session.user.id,
      service_id: serviceRow.id,
      title: String(form.get('title') || '').trim(),
      status: 'draft',
      form_data: { description: String(form.get('description') || '').trim() },
    }).select('id').single();
    if (insertError || !row) return setError('تعذر إنشاء التسليم. تأكد من تطبيق migration وصلاحيات الحساب.');
    if (file instanceof File && file.size > 0) {
      const safeName = file.name.normalize('NFKC').replace(/[^\p{L}\p{N}._-]+/gu, '-').slice(-100);
      const storageKey = `${session.user.id}/${row.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from('works').upload(storageKey, file, { contentType: file.type || 'application/octet-stream', upsert: false });
      if (uploadError) {
        setError('أُنشئت المسودة لكن تعذر رفع الملف؛ تحقق من نوع الملف وحجمه وسياسة Storage.');
        setShowSubmission(false); await refresh(); return;
      }
      const { error: fileError } = await supabase.from('submission_files').insert({ submission_id: row.id, uploaded_by: session.user.id, storage_key: storageKey, file_name: file.name, mime_type: file.type || null, size_bytes: file.size });
      if (fileError) {
        setError('رُفع الملف لكن تعذر ربطه بالتسليم. تواصل مع الإدارة قبل إعادة الرفع.');
        setShowSubmission(false); await refresh(); return;
      }
    }
    const { error: submitError } = await supabase.from('submissions').update({ status: 'submitted', submitted_at: new Date().toISOString() }).eq('id', row.id);
    if (submitError) return setError('حُفظت المسودة لكن تعذر إرسالها للمراجعة.');
    setShowSubmission(false); setNotice('تم إرسال العمل للمراجعة.'); await refresh();
  }

  async function reviewSubmission(id, status) {
    if (!supabase) return;
    setReviewNote('');
    setReviewDialog({ id, status });
  }

  async function submitReview(event) {
    event.preventDefault();
    if (!supabase || !reviewDialog) return;
    const note = reviewNote.trim();
    if (reviewDialog.status !== 'approved' && !note) {
      setError(reviewDialog.status === 'rejected' ? 'اكتب سبب الرفض قبل المتابعة.' : 'اكتب التعديل المطلوب قبل إعادة العمل للمعلم.');
      return;
    }
    setReviewing(true);
    setError('');
    const { error: reviewError } = await supabase.rpc('review_submission', {
      p_submission_id: reviewDialog.id,
      p_status: reviewDialog.status,
      p_note: note || null,
    });
    setReviewing(false);
    if (reviewError) {
      const message = reviewError.message || '';
      setError(message.includes('review_not_authorized') || message.includes('Not authorized')
        ? 'ليس لديك صلاحية مراجعة هذا التسليم.'
        : message.includes('submission_not_reviewable') || message.includes('not available')
          ? 'حالة هذا التسليم لا تسمح بالمراجعة الآن؛ حدّث القائمة.'
          : 'تعذرت المراجعة. تحقق من دور الحساب واتصال قاعدة البيانات.');
      return;
    }
    const successMessage = reviewDialog.status === 'approved' ? 'تم اعتماد العمل.' : reviewDialog.status === 'rejected' ? 'تم رفض العمل مع حفظ السبب.' : 'أُعيد العمل للمعلم للتعديل.';
    setReviewDialog(null);
    setReviewNote('');
    setNotice(successMessage);
    await refresh();
  }

  async function createTeacher(values) {
    if (!supabase || profile?.role !== 'admin' || !profile.is_active) return false;
    setCreatingTeacher(true); setError('');
    try {
      const { data, error: functionError } = await supabase.functions.invoke('admin-create-teacher', { body: values });
      let errorCode = data?.error;
      if (functionError?.context?.clone) {
        try { errorCode ||= (await functionError.context.clone().json()).error; } catch { /* response body may already be consumed */ }
      }
      if (functionError || errorCode || !data?.login_id || !data?.temporary_password) {
        if (errorCode === 'login_id_already_in_use') {
          setError('رقم الدخول مستخدم بالفعل. اختر رقمًا آخر لمعلمك؛ لم يُنشأ حساب بهذا الطلب.');
          return false;
        }
        if (errorCode === 'invalid_login_id') {
          setError('رقم الدخول يجب أن يتكون من 10 أرقام بالضبط.');
          return false;
        }
        setError('تعذر تأكيد إنشاء الحساب. حدّث السجل قبل إعادة المحاولة لتجنب إنشاء حساب مكرر.');
        return false;
      }
      setTeacherCredentials(data);
      setNotice('تم إنشاء الحساب. احفظ كلمة المرور المؤقتة الآن؛ لن تظهر مرة أخرى بعد إغلاق النافذة.');
      try { await refresh(); } catch { setError('تم إنشاء الحساب، لكن تعذر تحديث السجل. حدّث الصفحة قبل محاولة إنشاء حساب آخر.'); }
      return true;
    } catch {
      setError('تعذر تأكيد نتيجة الطلب. حدّث سجل المعلمين قبل إعادة المحاولة لتجنب إنشاء حساب مكرر.');
      return false;
    } finally {
      setCreatingTeacher(false);
    }
  }

  async function updateTeacher(teacherId, values) {
    if (!supabase || profile?.role !== 'admin' || !profile.is_active) return false;
    setUpdatingTeacher(true); setError('');
    try {
      const { error: updateError } = await supabase.rpc('admin_update_teacher', {
        p_teacher_id: teacherId,
        p_full_name: values.full_name,
        p_subject: values.subject,
        p_department: values.department || null,
        p_phone_number: values.phone_number || null,
      });
      if (updateError) { setError('تعذر تعديل البيانات. تحقق من تطبيق migration 004 وأن الحساب مدير نشط.'); return false; }
      setNotice('تم تحديث بيانات المعلم.');
      try { await refresh(); } catch { setError('تم حفظ البيانات، لكن تعذر تحديث السجل. أعد تحميل الصفحة.'); }
      return true;
    } catch {
      setError('تعذر الاتصال بعملية تحديث بيانات المعلم.');
      return false;
    } finally {
      setUpdatingTeacher(false);
    }
  }

  async function setTeacherActive(teacherId, isActive) {
    if (!supabase || profile?.role !== 'admin' || !profile.is_active) return false;
    setArchivingTeacherId(teacherId);
    setError('');
    try {
      const { error: statusError } = await supabase.rpc('admin_set_teacher_active', {
        p_teacher_id: teacherId,
        p_is_active: isActive,
      });
      if (statusError) {
        setError(isActive ? 'تعذرت استعادة حساب المعلم.' : 'تعذرت أرشفة حساب المعلم.');
        return false;
      }
      setNotice(isActive ? 'تمت استعادة حساب المعلم.' : 'تمت أرشفة الحساب مع الاحتفاظ بالتسليمات والملفات.');
      await refresh();
      return true;
    } catch {
      setError('تعذر الاتصال بإجراء الأرشفة.');
      return false;
    } finally {
      setArchivingTeacherId('');
    }
  }

  const pageTitle = page === 'submissions' && isStaff ? 'مراجعة التسليمات' : ({ overview: 'الرئيسية', services: 'الخدمات', submissions: 'تسليماتي', tasks: 'المهام الأسبوعية', visits: 'الزيارات الفنية', admin: 'لوحة الإدارة', teachers: 'إدارة المعلمين', profile: 'بياناتي' }[page] || 'الرئيسية');

  return (
    <div className="app-shell" dir="rtl">
      {mobileNav && <button className="scrim" aria-label="إغلاق القائمة" onClick={() => setMobileNav(false)} />}
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup"><div className="brand-mark"><img src={`${appBaseUrl}schoolportal-logo.svg`} alt="" width="43" height="43" style={{ display: 'block', borderRadius: 14 }} /></div><div><strong>بوابة المعلم</strong><span>إدارة الأعمال التعليمية</span></div><button className="icon-button close-nav" onClick={() => setMobileNav(false)} aria-label="إغلاق"><X size={18} /></button></div>
        <div className="side-label">القائمة الرئيسية</div>
        <nav className="side-nav" aria-label="التنقل الرئيسي">
          {navItems.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-link ${page === id ? 'active' : ''}`} onClick={() => { setPage(id); setMobileNav(false); }}><Icon size={18} /><span>{label}</span>{id === 'submissions' && pendingCount > 0 && <em>{pendingCount}</em>}</button>)}
          {isStaff && <button className={`nav-link ${page === 'admin' ? 'active' : ''}`} onClick={() => { setPage('admin'); setMobileNav(false); }}><ShieldCheck size={18} /><span>لوحة الإدارة</span></button>}
          {profile?.role === 'admin' && <button className={`nav-link ${page === 'teachers' ? 'active' : ''}`} onClick={() => { setPage('teachers'); setMobileNav(false); }}><UserPlus size={18} /><span>إدارة المعلمين</span></button>}
        </nav>
        <div className="sidebar-bottom"><div className="privacy-note"><LockKeyhole size={16} /><p>ملفاتك محفوظة في مساحة خاصة ولا تظهر إلا للمخولين.</p></div>
          {session ? <button className="nav-link" onClick={signOut}><LogOut size={18} /><span>تسجيل الخروج</span></button> : <button className="nav-link" onClick={() => setShowLogin(true)}><LogOut size={18} /><span>دخول الموظفين</span></button>}
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="فتح القائمة"><Menu size={20} /></button><div className="breadcrumb"><span>بوابة تسليم أعمال المعلمين</span><ArrowLeft size={14} /><strong>{pageTitle}</strong></div><div className="top-actions"><button className="icon-button" onClick={refresh} aria-label="تحديث البيانات" title="تحديث البيانات"><RefreshCw size={18} className={refreshing ? 'spin' : ''} /></button><button className="icon-button notification-button" aria-label="التنبيهات"><Bell size={18} />{pendingCount > 0 && <i />}</button>{session ? <button className="profile-chip" onClick={() => setPage('profile')}><span className="avatar">{(profile?.full_name || loginId || 'م').slice(0, 1)}</span><span className="profile-meta"><strong>{profile?.full_name || 'حسابي'}</strong><small>{roleLabels[profile?.role] || 'مستخدم'}</small></span><ChevronDown size={15} /></button> : <button className="button button-primary button-small" onClick={() => setShowLogin(true)}>دخول الموظفين</button>}</div></header>

        <div className="content-wrap">
          {!supabaseConfigured && <div className="notice notice-warn"><AlertCircle size={18} /><span>الواجهة جاهزة، لكن متغيرات Supabase غير مضافة بعد ({getSupabaseConfigError()}). سجّل الدخول بعد إكمال إعداد الربط.</span></div>}
          {error && <div className="notice notice-error"><AlertCircle size={18} /><span>{error}</span><button onClick={() => setError('')} aria-label="إخفاء"><X size={16} /></button></div>}
          {notice && <div className="notice notice-success"><Check size={18} /><span>{notice}</span><button onClick={() => setNotice('')} aria-label="إخفاء"><X size={16} /></button></div>}
          {loading ? <div className="loading-state"><span className="loader" /> جارٍ التحقق من الجلسة…</div> : <>
            {page === 'overview' && <>
              <section className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> بوابتك المهنية في مكان واحد</div><h1>{session ? `أهلًا ${profile?.full_name || 'بك'}` : 'مساحة واحدة لأعمالك التعليمية'}</h1><p>{session ? 'تابع تسليماتك ومهامك القادمة بكل وضوح.' : 'سلّم أعمالك وتابع مراجعتها، وابقَ على اطلاع بالمهام والزيارات.'}</p></div><div className="welcome-actions">{session ? <button className="button button-primary" onClick={() => setShowSubmission(true)}><FilePlus2 size={17} /> تسليم عمل جديد</button> : <button className="button button-primary" onClick={() => setShowLogin(true)}>دخول الموظفين <ArrowLeft size={16} /></button>}</div></section>
              <section className="stats-grid" aria-label="ملخص التسليمات"><StatCard icon={FileText} label="إجمالي التسليمات" value={session ? submissions.length : '—'} tone="teal" /><StatCard icon={Clock3} label="بانتظار المراجعة" value={session ? pendingCount : '—'} tone="amber" /><StatCard icon={CheckCheck} label="أعمال معتمدة" value={session ? submissions.filter((item) => item.status === 'approved').length : '—'} tone="green" /><StatCard icon={CalendarDays} label="مهام قادمة" value={session ? tasks.length : '—'} tone="blue" /></section>
              <section className="section-block"><div className="section-heading"><div><div className="eyebrow">ابدأ من هنا</div><h2>خدمات البوابة</h2></div><button className="text-button" onClick={() => setPage('services')}>عرض كل الخدمات <ArrowLeft size={15} /></button></div><div className="services-grid">{services.slice(0, 4).map((item) => <ServiceCard key={item.slug} service={item} onClick={() => session ? setShowSubmission(true) : setShowLogin(true)} />)}</div></section>
              <section className="dashboard-columns"><div className="panel"><div className="panel-heading"><div><span className="eyebrow">آخر التحديثات</span><h2>التسليمات الأخيرة</h2></div><button className="icon-button" onClick={() => setPage('submissions')} aria-label="عرض التسليمات"><ArrowLeft size={17} /></button></div>{session ? <SubmissionList items={submissions.slice(0, 4)} onReview={reviewSubmission} isStaff={isStaff} /> : <EmptyState icon={LockKeyhole} title="سجّل دخولك لمتابعة أعمالك" body="ستظهر هنا حالة التسليمات وملاحظات المراجعة الخاصة بحسابك." action="دخول الموظفين" onClick={() => setShowLogin(true)} />}</div><div className="panel announcement-panel"><div className="panel-heading"><div><span className="eyebrow">إشعارات البوابة</span><h2>الإعلانات</h2></div><span className="soft-icon"><Bell size={17} /></span></div>{announcements.length ? announcements.slice(0, 4).map((item) => <article className="announcement-item" key={item.id}><span className="announcement-mark" /><div><h3>{item.title}</h3><p>{item.body}</p><small>{dateLabel(item.starts_at)}</small></div></article>) : <EmptyState icon={Bell} title="لا توجد إعلانات جديدة" body="ستظهر إعلانات الجهة هنا عند نشرها." />}</div></section>
            </>}
            {page === 'services' && <PageSection title="الخدمات" subtitle="اختر الخدمة المناسبة وقدّم عملك بخطوات واضحة."><div className="services-grid all-services">{services.map((item) => <ServiceCard key={item.slug} service={item} onClick={() => session ? setShowSubmission(true) : setShowLogin(true)} />)}</div></PageSection>}
            {page === 'submissions' && <PageSection title={isStaff ? 'مراجعة التسليمات' : 'تسليماتي'} subtitle={isStaff ? 'استعرض المرفقات واتخذ قرار الاعتماد أو الرفض أو طلب التعديل.' : 'تتبّع حالة الأعمال وملاحظات الإدارة.'}><div className="toolbar"><label className="search-field"><Search size={17} /><input placeholder="ابحث في التسليمات" value={search} onChange={(event) => setSearch(event.target.value)} /></label>{session && profile?.role === 'teacher' && <button className="button button-primary" onClick={() => setShowSubmission(true)}><FilePlus2 size={17} /> تسليم عمل جديد</button>}</div>{session ? <div className="panel table-panel"><ReviewQueue items={visibleSubmissions} filesBySubmission={filesBySubmission} teacherNames={teacherNames} onReview={reviewSubmission} isStaff={isStaff} /></div> : <EmptyState icon={LockKeyhole} title="تحتاج إلى تسجيل الدخول" body="سجّل الدخول بحسابك المؤسسي لعرض التسليمات." action="دخول الموظفين" onClick={() => setShowLogin(true)} />}</PageSection>}
            {page === 'tasks' && <PageSection title="المهام الأسبوعية" subtitle="المهام المنشورة لك ومواعيدها النهائية.">{session ? tasks.length ? <div className="task-list">{tasks.map((task) => <article className="task-card" key={task.id}><span className="task-icon"><ClipboardList size={19} /></span><div className="task-copy"><h3>{task.title}</h3><p>{task.description || 'راجع تفاصيل المهمة لدى الإدارة.'}</p><small><CalendarDays size={14} /> الموعد النهائي: {dateLabel(task.due_at)}</small></div><button className="button button-secondary" onClick={async () => { const { error: ackError } = await supabase.from('task_acknowledgements').upsert({ task_id: task.id, user_id: session.user.id }, { onConflict: 'task_id,user_id' }); if (ackError) setError('تعذر تأكيد الاطلاع.'); else setNotice('تم تأكيد الاطلاع على المهمة.'); }}>تأكيد الاطلاع</button></article>)}</div> : <EmptyState icon={ClipboardList} title="لا توجد مهام منشورة" body="ستظهر هنا المهام الأسبوعية التي تنشرها الإدارة." /> : <LoginPrompt onClick={() => setShowLogin(true)} />}</PageSection>}
            {page === 'visits' && <PageSection title="الزيارات الفنية" subtitle="تابع مواعيد الزيارات وإشعاراتها.">{session ? visits.length ? <div className="task-list">{visits.map((visit) => <article className="task-card" key={visit.id}><span className="task-icon"><CalendarDays size={19} /></span><div className="task-copy"><h3>{visit.title}</h3><p>حالة الزيارة: {visit.status || 'مجدولة'}</p><small><CalendarDays size={14} /> {dateLabel(visit.scheduled_at)}</small></div><button className="button button-secondary" onClick={async () => { const { error: ackError } = await supabase.from('visit_acknowledgements').upsert({ visit_id: visit.id, user_id: session.user.id }, { onConflict: 'visit_id,user_id' }); if (ackError) setError('تعذر تأكيد الاطلاع على الزيارة.'); else setNotice('تم تأكيد الاطلاع على الزيارة.'); }}>تأكيد الاطلاع</button></article>)}</div> : <EmptyState icon={CalendarDays} title="لا توجد زيارات مجدولة" body="عند جدولة زيارة فنية ستظهر تفاصيلها هنا." /> : <LoginPrompt onClick={() => setShowLogin(true)} />}</PageSection>}
            {page === 'admin' && <PageSection title="لوحة الإدارة" subtitle="مؤشرات حية للأعمال والحسابات، مع متابعة واضحة لما يحتاج إلى إجراء.">{profile?.role === 'admin' || profile?.role === 'supervisor' ? <>
              <div className="admin-summary-note"><div><span className="eyebrow">ملخص البوابة</span><strong>الأرقام تُقرأ من قاعدة البيانات مباشرة</strong><p>لا تُعرض بيانات تجريبية؛ ستتغير المؤشرات عند إضافة المعلمين وإرسال الأعمال.</p></div><button className="button button-secondary button-small" onClick={refresh}><RefreshCw size={15} className={refreshing ? 'spin' : ''} /> تحديث</button></div>
              {profile.role === 'admin' && <div className="stats-grid admin-stats"><StatCard icon={Users} label="حسابات المعلمين" value={adminSummary ? adminSummary.teachers : '—'} tone="teal" /><StatCard icon={Clock3} label="بانتظار المراجعة" value={adminSummary ? adminSummary.pending : '—'} tone="amber" /><StatCard icon={CheckCheck} label="أعمال معتمدة" value={adminSummary ? adminSummary.approved : '—'} tone="green" /><StatCard icon={ClipboardList} label="المهام النشطة" value={adminSummary ? adminSummary.tasks : '—'} tone="blue" /></div>}
              {profile.role === 'admin' && <div className="dashboard-columns admin-columns"><section className="panel"><div className="panel-heading"><div><span className="eyebrow">خطوة البدء</span><h2>حالة تجهيز البوابة</h2></div><span className="soft-icon"><Activity size={17} /></span></div><div className="admin-checklist"><AdminCheck complete={Boolean(adminSummary?.teachers)} title="إضافة حسابات المعلمين" detail={adminSummary ? (adminSummary.teachers ? `${adminSummary.teachers} حساب معلم نشط` : 'لا توجد حسابات معلمين حتى الآن.') : 'جارٍ تحميل عدد الحسابات.'} /><AdminCheck complete={adminSummary ? !adminSummary.pending : false} title="متابعة قائمة المراجعة" detail={adminSummary ? (adminSummary.pending ? `${adminSummary.pending} عمل بانتظار المراجعة` : 'لا توجد أعمال معلّقة للمراجعة.') : 'جارٍ تحميل عدد الأعمال.'} /><AdminCheck complete={Boolean(adminSummary?.tasks)} title="نشر المهام الأسبوعية" detail={adminSummary ? (adminSummary.tasks ? `${adminSummary.tasks} مهمة نشطة` : 'لا توجد مهام نشطة منشورة.') : 'لا توجد مهام نشطة منشورة.'} /><AdminCheck complete={Boolean(announcements.length)} title="إبقاء المعلمين على اطلاع" detail={announcements.length ? `${announcements.length} إعلانات منشورة` : 'لا توجد إعلانات منشورة حاليًا.'} /></div><p className="admin-footnote">إنشاء الحسابات والمراجعة تتم عبر إجراءات موثوقة ومقيدة بالدور، دون بيانات وهمية.</p></section><section className="panel"><div className="panel-heading"><div><span className="eyebrow">قائمة العمل</span><h2>الأعمال المرسلة حديثًا</h2></div><button className="text-button" onClick={() => setPage('submissions')}>عرض الكل <ArrowLeft size={15} /></button></div><AdminRecentSubmissions items={submissions.filter((item) => item.status !== 'draft').slice(0, 5)} teacherNames={teacherNames} /></section></div>}
              {profile.role === 'admin' && <section className="panel admin-review-panel"><div className="panel-heading"><div><span className="eyebrow">إجراء مباشر</span><h2>مراجعة الأعمال المرسلة</h2><p>معاينة الملفات من مساحة خاصة، ثم اعتمادها أو رفضها أو إعادتها للتعديل.</p></div><button className="text-button" onClick={() => setPage('submissions')}>سجل المراجعة الكامل <ArrowLeft size={15} /></button></div><ReviewQueue items={submissions.filter((item) => item.status !== 'draft').slice(0, 50)} filesBySubmission={filesBySubmission} teacherNames={teacherNames} onReview={reviewSubmission} isStaff /></section>}
              {profile.role === 'supervisor' && <div className="panel"><div className="panel-heading"><div><span className="eyebrow">إجراءات المراجعة</span><h2>الأعمال المرسلة</h2></div></div><ReviewQueue items={submissions.filter((item) => item.status !== 'draft')} filesBySubmission={filesBySubmission} teacherNames={teacherNames} onReview={reviewSubmission} isStaff /></div>}
            </> : <EmptyState icon={ShieldCheck} title="هذه الصفحة للمشرفين والإدارة" body="صلاحية فتح هذه الصفحة يقررها دور حسابك في قاعدة البيانات." />}</PageSection>}
            {page === 'teachers' && (profile?.role === 'admin' && profile.is_active ? <TeacherAdmin teachers={teachers} loading={refreshing} creating={creatingTeacher} updating={updatingTeacher} archivingId={archivingTeacherId} credentials={teacherCredentials} onCreate={createTeacher} onUpdate={updateTeacher} onSetActive={setTeacherActive} onDismissCredentials={() => setTeacherCredentials(null)} /> : <PageSection title="إدارة المعلمين" subtitle="إدارة الحسابات متاحة للمدير النشط فقط."><EmptyState icon={ShieldCheck} title="غير مصرح" body="يلزم حساب إدارة نشط للوصول إلى سجل المعلمين." /></PageSection>)}
            {page === 'profile' && <PageSection title="بياناتي" subtitle="بيانات حسابك وصلاحياته.">{session ? <div className="panel profile-panel"><div className="profile-large">{(profile?.full_name || loginId || 'م').slice(0, 1)}</div><div><span className="eyebrow">الحساب الحالي</span><h2>{profile?.full_name || 'الاسم غير مسجل'}</h2><p dir="ltr">رقم الدخول: {loginId || 'غير مسجل'}</p><div className="profile-tags"><span>{roleLabels[profile?.role] || 'غير محدد'}</span>{profile?.subject && <span>{profile.subject}</span>}{profile?.department && <span>{profile.department}</span>}</div></div><button className="button button-secondary" onClick={signOut}><LogOut size={16} /> تسجيل الخروج</button></div> : <LoginPrompt onClick={() => setShowLogin(true)} />}</PageSection>}
          </>}
          <footer className="page-footer"><span>بوابة تسليم أعمال المعلمين</span><span>مساحة مهنية آمنة ومنظمة</span></footer>
        </div>
      </main>
      {showLogin && <Modal title="دخول الموظفين" onClose={() => setShowLogin(false)}><p className="modal-intro">استخدم رقم الدخول وكلمة المرور اللذين زودتك بهما الإدارة.</p><form className="form-stack" onSubmit={signIn}><label>رقم الدخول (10 أرقام)<input name="login_id" type="text" inputMode="numeric" pattern="[0-9]{10}" minLength="10" maxLength="10" autoComplete="username" placeholder="أدخل رقم الدخول" dir="ltr" required /></label><label>كلمة المرور<input name="password" type="password" autoComplete="current-password" required /></label><button className="button button-primary full-width" type="submit" disabled={!supabaseConfigured}>تسجيل الدخول</button></form><div className="modal-footnote"><LockKeyhole size={15} /> التسجيل متاح من الإدارة فقط. لاستعادة كلمة المرور، تواصل مع الإدارة.</div></Modal>}
      {reviewDialog && <Modal title={reviewDialog.status === 'approved' ? 'اعتماد التسليم' : reviewDialog.status === 'rejected' ? 'رفض التسليم' : 'إعادة التسليم للتعديل'} onClose={() => setReviewDialog(null)}><p className="modal-intro">{reviewDialog.status === 'approved' ? 'يمكنك إضافة ملاحظة اختيارية للمعلم.' : reviewDialog.status === 'rejected' ? 'اكتب سبب الرفض؛ سيظهر للمعلم مع حالة التسليم.' : 'اكتب التعديلات المطلوبة ليتمكن المعلم من إعادة التسليم.'}</p><form className="form-stack review-note-form" onSubmit={submitReview}><label>ملاحظة المراجعة<textarea autoFocus rows="4" maxLength="1000" value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} required={reviewDialog.status !== 'approved'} placeholder={reviewDialog.status === 'approved' ? 'ملاحظة اختيارية' : 'اكتب توضيحًا مختصرًا'} /></label><div className="review-dialog-actions"><button type="button" className="button button-secondary" onClick={() => setReviewDialog(null)}>إلغاء</button><button className="button button-primary" type="submit" disabled={reviewing}>{reviewing ? 'جارٍ الحفظ…' : reviewDialog.status === 'approved' ? 'تأكيد الاعتماد' : reviewDialog.status === 'rejected' ? 'تأكيد الرفض' : 'إرسال طلب التعديل'}</button></div></form></Modal>}
      {showSubmission && <Modal title="تسليم عمل جديد" onClose={() => setShowSubmission(false)}><p className="modal-intro">اختر الخدمة وأرفق ملف العمل. يحفظ الملف في مساحة خاصة.</p><form className="form-stack" onSubmit={createSubmission}><label>عنوان العمل<input name="title" placeholder="مثال: خطة توزيع المنهج للفصل الأول" required maxLength="160" /></label><label>الخدمة<select name="service_id" required defaultValue=""><option value="" disabled>اختر الخدمة</option>{services.map((item) => <option key={item.slug} value={item.slug}>{item.title}</option>)}</select></label><label>نبذة أو ملاحظات<textarea name="description" rows="3" placeholder="أضف توضيحًا مختصرًا عن العمل" /></label><label>ملف العمل<input name="file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png" /></label><button className="button button-primary full-width" type="submit"><FilePlus2 size={17} /> إرسال للمراجعة</button></form><div className="modal-footnote"><LockKeyhole size={15} /> لا يمكن فتح الملف إلا للمستخدمين المخولين وفق سياسات التخزين.</div></Modal>}
    </div>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('تعذر العثور على عنصر #root لعرض التطبيق.');
createRoot(rootElement).render(<App />);

function StatCard({ icon: Icon, label, value, tone }) { return <article className="stat-card"><span className={`stat-icon ${tone}`}><Icon size={19} /></span><div><span>{label}</span><strong>{value}</strong></div><span className="stat-spark" aria-hidden="true" /></article>; }
function AdminCheck({ complete, title, detail }) { return <div className="admin-check-row"><span className={complete ? 'admin-check-mark complete' : 'admin-check-mark'}>{complete ? <Check size={14} /> : <Clock3 size={14} />}</span><div><strong>{title}</strong><small>{detail}</small></div></div>; }
function AdminRecentSubmissions({ items, teacherNames }) { if (!items.length) return <EmptyState icon={FileText} title="لا توجد أعمال مرسلة بعد" body="يوجد حاليًا سجل غير مرسل أو لا توجد أعمال. ستظهر الأعمال هنا فور إرسالها للمراجعة." />; return <div className="recent-list">{items.map((item) => <article className="recent-item" key={item.id}><span className="recent-file"><FileText size={17} /></span><div className="recent-copy"><strong>{item.title}</strong><small>{teacherNames[item.teacher_id] || 'معلم'} · {dateLabel(item.submitted_at || item.created_at)}</small></div><StatusBadge status={item.status} /></article>)}</div>; }
function ServiceCard({ service, onClick }) { const Icon = service.icon; return <button className="service-card" onClick={onClick}><span className={`service-icon ${service.color}`}><Icon size={21} /></span><span className="service-copy"><strong>{service.title}</strong><small>{service.description}</small></span><ArrowLeft className="service-arrow" size={16} /></button>; }
function PageSection({ title, subtitle, children }) { return <section className="page-section"><div className="page-title-row"><div><div className="eyebrow">بوابة تسليم أعمال المعلمين</div><h1>{title}</h1><p>{subtitle}</p></div></div>{children}</section>; }
function EmptyState({ icon: Icon, title, body, action, onClick }) { return <div className="empty-state"><span><Icon size={20} /></span><h3>{title}</h3><p>{body}</p>{action && <button className="button button-secondary" onClick={onClick}>{action}</button>}</div>; }
function LoginPrompt({ onClick }) { return <div className="panel"><EmptyState icon={LockKeyhole} title="سجّل الدخول للمتابعة" body="المحتوى والملفات مرتبطان بحسابك وصلاحياتك." action="دخول الموظفين" onClick={onClick} /></div>; }
function SubmissionList({ items, onReview, isStaff }) { if (!items.length) return <EmptyState icon={FileText} title="لا توجد تسليمات بعد" body="ابدأ بتسليم عملك الأول، وستظهر حالته هنا." />; return <div className="recent-list">{items.map((item) => <article className="recent-item" key={item.id}><span className="recent-file"><FileText size={17} /></span><div className="recent-copy"><strong>{item.title}</strong><small>{dateLabel(item.submitted_at || item.created_at)}</small></div><StatusBadge status={item.status} />{isStaff && ['submitted', 'in_review'].includes(item.status) && <button className="icon-button" onClick={() => onReview(item.id, 'approved')} title="اعتماد" aria-label="اعتماد"><Check size={16} /></button>}</article>)}</div>; }
function SubmissionTable({ items, onReview, isStaff }) { if (!items.length) return <EmptyState icon={FileText} title="لا توجد نتائج" body="عندما توجد أعمال مرسلة ستظهر في هذا السجل." />; return <div className="responsive-table"><table><thead><tr><th>العمل</th><th>الحالة</th><th>تاريخ الإرسال</th><th>ملاحظات</th>{isStaff && <th>الإجراء</th>}</tr></thead><tbody>{items.map((item) => <tr key={item.id}><td><div className="table-title"><span className="recent-file"><FileText size={16} /></span><strong>{item.title}</strong></div></td><td><StatusBadge status={item.status} /></td><td>{dateLabel(item.submitted_at || item.created_at)}</td><td className="table-note">{item.review_note || '—'}</td>{isStaff && <td><div className="row-actions"><button className="mini-action approve" onClick={() => onReview(item.id, 'approved')} title="اعتماد">اعتماد</button><button className="mini-action revise" onClick={() => onReview(item.id, 'needs_revision')} title="طلب تعديل">طلب تعديل</button></div></td>}</tr>)}</tbody></table></div>; }
function StatusBadge({ status }) { return <span className={`status-badge status-${status || 'draft'}`}><span />{statusLabels[status] || statusLabels.draft}</span>; }
function Modal({ title, onClose, children }) { return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal-card" role="dialog" aria-modal="true" aria-label={title}><header className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="إغلاق"><X size={18} /></button></header>{children}</section></div>; }

export default App;

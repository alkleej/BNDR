import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertCircle, ArrowDownToLine, ArrowLeft, Bell, BookOpenCheck,
  BriefcaseBusiness, CalendarDays, Check, CheckCheck, ChevronDown, ClipboardList,
  Clock3, FileCheck2, FilePlus2, FileText, LayoutDashboard,
  LockKeyhole, LogOut, Menu, MessageSquareText, RefreshCw, Search, ShieldCheck,
  Stethoscope, Users, X,
} from 'lucide-react';
import { getSupabaseConfigError, supabase, supabaseConfigured } from './lib/supabaseClient';
import './styles.css';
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
const statusLabels = { draft: 'مسودة', submitted: 'قيد المراجعة', in_review: 'قيد المراجعة', approved: 'معتمد', needs_revision: 'مطلوب تعديل' };
const roleLabels = { teacher: 'معلم', supervisor: 'مشرف', admin: 'إدارة' };
const appBaseUrl = import.meta.env.BASE_URL;

function dateLabel(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(value));
}

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState('overview');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submissions, setSubmissions] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [visits, setVisits] = useState([]);
  const [showLogin, setShowLogin] = useState(false);
  const [showSubmission, setShowSubmission] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadProfile = useCallback(async (userId) => {
    if (!supabase || !userId) { setProfile(null); return; }
    const { data, error: profileError } = await supabase.from('profiles')
      .select('id,full_name,email,role,subject,department,is_active')
      .eq('id', userId).maybeSingle();
    if (profileError) setError('تعذر تحميل بيانات الحساب. تحقق من تطبيق migration وسياسات RLS.');
    setProfile(data || null);
  }, []);

  const loadWorkspace = useCallback(async (user) => {
    if (!supabase || !user) return;
    setRefreshing(true);
    setError('');
    const [subRes, annRes, taskRes, visitRes] = await Promise.all([
      supabase.from('submissions').select('id,title,status,submitted_at,created_at,service_id,teacher_id,review_note').order('created_at', { ascending: false }).limit(50),
      supabase.from('announcements').select('id,title,body,starts_at').eq('is_published', true).order('starts_at', { ascending: false }).limit(6),
      supabase.from('tasks').select('id,title,description,due_at,created_at').eq('is_active', true).order('due_at', { ascending: true }).limit(10),
      supabase.from('visits').select('id,title,scheduled_at,status,teacher_id').order('scheduled_at', { ascending: true }).limit(10),
    ]);
    if (subRes.error) setError('تعذر تحميل التسليمات. راجع migration وصلاحيات RLS.');
    setSubmissions(subRes.data || []);
    setAnnouncements(annRes.data || []);
    setTasks(taskRes.data || []);
    setVisits(visitRes.data || []);
    setRefreshing(false);
  }, []);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      setSession(data.session);
      await Promise.all([loadProfile(data.session.user.id), loadWorkspace(data.session.user)]);
    }
  }, [loadProfile, loadWorkspace]);

  useEffect(() => {
    if (!supabase) { setLoading(false); return undefined; }
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session) await Promise.all([loadProfile(data.session.user.id), loadWorkspace(data.session.user)]);
      if (mounted) setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        queueMicrotask(() => {
          loadProfile(nextSession.user.id);
          loadWorkspace(nextSession.user);
        });
      } else {
        setProfile(null); setSubmissions([]); setTasks([]); setVisits([]); setAnnouncements([]);
      }
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, [loadProfile, loadWorkspace]);

  const isStaff = profile?.role === 'admin' || profile?.role === 'supervisor';
  const visibleSubmissions = useMemo(() => submissions.filter((item) => `${item.title || ''} ${statusLabels[item.status] || item.status}`.toLowerCase().includes(search.toLowerCase())), [submissions, search]);
  const pendingCount = submissions.filter((item) => ['submitted', 'in_review'].includes(item.status)).length;

  async function signIn(event) {
    event.preventDefault(); setError(''); setNotice('');
    if (!supabase) return setError('إعداد الاتصال بـ Supabase غير مكتمل.');
    const form = new FormData(event.currentTarget);
    const { error: authError } = await supabase.auth.signInWithPassword({ email: form.get('email'), password: form.get('password') });
    if (authError) setError('تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور أو إعدادات Auth.');
    else { setShowLogin(false); setNotice('تم تسجيل الدخول بنجاح.'); }
  }

  async function resetPassword() {
    const email = document.querySelector('#login-email')?.value;
    if (!email) return setError('أدخل بريدك الإلكتروني أولًا لاستعادة كلمة المرور.');
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}${appBaseUrl}` });
    setError(resetError ? 'تعذر إرسال رابط الاستعادة. تحقق من إعدادات البريد.' : 'إذا كان البريد مسجلًا، فستصلك تعليمات استعادة كلمة المرور.');
  }

  async function signOut() {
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
    const note = window.prompt(status === 'approved' ? 'ملاحظة اعتماد (اختياري):' : 'اكتب ملاحظة التعديل المطلوبة:');
    if (note === null) return;
    const { error: reviewError } = await supabase.rpc('review_submission', { p_submission_id: id, p_status: status, p_note: note.trim() || null });
    if (reviewError) setError('تعذرت المراجعة. تأكد أن الدور مخول وسياسة RLS مفعلة.');
    else { setNotice(status === 'approved' ? 'تم اعتماد العمل.' : 'أُعيد العمل للتعديل.'); await refresh(); }
  }

  const pageTitle = { overview: 'الرئيسية', services: 'الخدمات', submissions: 'تسليماتي', tasks: 'المهام الأسبوعية', visits: 'الزيارات الفنية', admin: 'لوحة الإدارة', profile: 'بياناتي' }[page] || 'الرئيسية';

  return (
    <div className="app-shell" dir="rtl">
      {mobileNav && <button className="scrim" aria-label="إغلاق القائمة" onClick={() => setMobileNav(false)} />}
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup"><div className="brand-mark"><img src={`${appBaseUrl}schoolportal-logo.svg`} alt="" width="43" height="43" style={{ display: 'block', borderRadius: 14 }} /></div><div><strong>بوابة المعلم</strong><span>إدارة الأعمال التعليمية</span></div><button className="icon-button close-nav" onClick={() => setMobileNav(false)} aria-label="إغلاق"><X size={18} /></button></div>
        <div className="side-label">القائمة الرئيسية</div>
        <nav className="side-nav" aria-label="التنقل الرئيسي">
          {navItems.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-link ${page === id ? 'active' : ''}`} onClick={() => { setPage(id); setMobileNav(false); }}><Icon size={18} /><span>{label}</span>{id === 'submissions' && pendingCount > 0 && <em>{pendingCount}</em>}</button>)}
          {isStaff && <button className={`nav-link ${page === 'admin' ? 'active' : ''}`} onClick={() => { setPage('admin'); setMobileNav(false); }}><ShieldCheck size={18} /><span>لوحة الإدارة</span></button>}
        </nav>
        <div className="sidebar-bottom"><div className="privacy-note"><LockKeyhole size={16} /><p>ملفاتك محفوظة في مساحة خاصة ولا تظهر إلا للمخولين.</p></div>
          {session ? <button className="nav-link" onClick={signOut}><LogOut size={18} /><span>تسجيل الخروج</span></button> : <button className="nav-link" onClick={() => setShowLogin(true)}><LogOut size={18} /><span>دخول الموظفين</span></button>}
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="فتح القائمة"><Menu size={20} /></button><div className="breadcrumb"><span>بوابة تسليم أعمال المعلمين</span><ArrowLeft size={14} /><strong>{pageTitle}</strong></div><div className="top-actions"><button className="icon-button" onClick={refresh} aria-label="تحديث البيانات" title="تحديث البيانات"><RefreshCw size={18} className={refreshing ? 'spin' : ''} /></button><button className="icon-button notification-button" aria-label="التنبيهات"><Bell size={18} />{pendingCount > 0 && <i />}</button>{session ? <button className="profile-chip" onClick={() => setPage('profile')}><span className="avatar">{(profile?.full_name || session.user.email || 'م').slice(0, 1)}</span><span className="profile-meta"><strong>{profile?.full_name || 'حسابي'}</strong><small>{roleLabels[profile?.role] || 'مستخدم'}</small></span><ChevronDown size={15} /></button> : <button className="button button-primary button-small" onClick={() => setShowLogin(true)}>دخول الموظفين</button>}</div></header>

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
            {page === 'submissions' && <PageSection title="تسليماتي" subtitle="تتبّع حالة الأعمال والملاحظات المرتبطة بها."><div className="toolbar"><label className="search-field"><Search size={17} /><input placeholder="ابحث في التسليمات" value={search} onChange={(event) => setSearch(event.target.value)} /></label>{session && <button className="button button-primary" onClick={() => setShowSubmission(true)}><FilePlus2 size={17} /> تسليم عمل جديد</button>}</div>{session ? <div className="panel table-panel"><SubmissionTable items={visibleSubmissions} onReview={reviewSubmission} isStaff={isStaff} /></div> : <EmptyState icon={LockKeyhole} title="تحتاج إلى تسجيل الدخول" body="سجّل الدخول بحسابك المؤسسي لعرض التسليمات." action="دخول الموظفين" onClick={() => setShowLogin(true)} />}</PageSection>}
            {page === 'tasks' && <PageSection title="المهام الأسبوعية" subtitle="المهام المنشورة لك ومواعيدها النهائية.">{session ? tasks.length ? <div className="task-list">{tasks.map((task) => <article className="task-card" key={task.id}><span className="task-icon"><ClipboardList size={19} /></span><div className="task-copy"><h3>{task.title}</h3><p>{task.description || 'راجع تفاصيل المهمة لدى الإدارة.'}</p><small><CalendarDays size={14} /> الموعد النهائي: {dateLabel(task.due_at)}</small></div><button className="button button-secondary" onClick={async () => { const { error: ackError } = await supabase.from('task_acknowledgements').upsert({ task_id: task.id, user_id: session.user.id }, { onConflict: 'task_id,user_id' }); if (ackError) setError('تعذر تأكيد الاطلاع.'); else setNotice('تم تأكيد الاطلاع على المهمة.'); }}>تأكيد الاطلاع</button></article>)}</div> : <EmptyState icon={ClipboardList} title="لا توجد مهام منشورة" body="ستظهر هنا المهام الأسبوعية التي تنشرها الإدارة." /> : <LoginPrompt onClick={() => setShowLogin(true)} />}</PageSection>}
            {page === 'visits' && <PageSection title="الزيارات الفنية" subtitle="تابع مواعيد الزيارات وإشعاراتها.">{session ? visits.length ? <div className="task-list">{visits.map((visit) => <article className="task-card" key={visit.id}><span className="task-icon"><CalendarDays size={19} /></span><div className="task-copy"><h3>{visit.title}</h3><p>حالة الزيارة: {visit.status || 'مجدولة'}</p><small><CalendarDays size={14} /> {dateLabel(visit.scheduled_at)}</small></div><button className="button button-secondary" onClick={async () => { const { error: ackError } = await supabase.from('visit_acknowledgements').upsert({ visit_id: visit.id, user_id: session.user.id }, { onConflict: 'visit_id,user_id' }); if (ackError) setError('تعذر تأكيد الاطلاع على الزيارة.'); else setNotice('تم تأكيد الاطلاع على الزيارة.'); }}>تأكيد الاطلاع</button></article>)}</div> : <EmptyState icon={CalendarDays} title="لا توجد زيارات مجدولة" body="عند جدولة زيارة فنية ستظهر تفاصيلها هنا." /> : <LoginPrompt onClick={() => setShowLogin(true)} />}</PageSection>}
            {page === 'admin' && <PageSection title="لوحة الإدارة" subtitle="مراجعة الأعمال وإدارة ما يظهر في البوابة.">{profile?.role === 'admin' || profile?.role === 'supervisor' ? <><div className="stats-grid admin-stats"><StatCard icon={Clock3} label="بانتظار المراجعة" value={pendingCount} tone="amber" /><StatCard icon={CheckCheck} label="تم اعتمادها" value={submissions.filter((item) => item.status === 'approved').length} tone="green" /><StatCard icon={Users} label="المهام المنشورة" value={tasks.length} tone="blue" /></div><div className="panel table-panel"><div className="panel-heading"><div><span className="eyebrow">إجراءات المراجعة</span><h2>الأعمال المرسلة</h2></div></div><SubmissionTable items={submissions} onReview={reviewSubmission} isStaff /></div></> : <EmptyState icon={ShieldCheck} title="هذه الصفحة للمشرفين والإدارة" body="صلاحية فتح هذه الصفحة يقررها دور حسابك في قاعدة البيانات." />}</PageSection>}
            {page === 'profile' && <PageSection title="بياناتي" subtitle="بيانات حسابك وصلاحياته.">{session ? <div className="panel profile-panel"><div className="profile-large">{(profile?.full_name || session.user.email || 'م').slice(0, 1)}</div><div><span className="eyebrow">الحساب الحالي</span><h2>{profile?.full_name || 'الاسم غير مسجل'}</h2><p>{session.user.email}</p><div className="profile-tags"><span>{roleLabels[profile?.role] || 'غير محدد'}</span>{profile?.subject && <span>{profile.subject}</span>}{profile?.department && <span>{profile.department}</span>}</div></div><button className="button button-secondary" onClick={signOut}><LogOut size={16} /> تسجيل الخروج</button></div> : <LoginPrompt onClick={() => setShowLogin(true)} />}</PageSection>}
          </>}
          <footer className="page-footer"><span>بوابة تسليم أعمال المعلمين</span><span>مساحة مهنية آمنة ومنظمة</span></footer>
        </div>
      </main>
      {showLogin && <Modal title="دخول الموظفين" onClose={() => setShowLogin(false)}><p className="modal-intro">استخدم بيانات حسابك التي أنشأتها الإدارة.</p><form className="form-stack" onSubmit={signIn}><label>البريد الإلكتروني<input id="login-email" name="email" type="email" autoComplete="username" placeholder="name@school.edu" required /></label><label>كلمة المرور<input name="password" type="password" autoComplete="current-password" required /></label><button className="button button-primary full-width" type="submit" disabled={!supabaseConfigured}>تسجيل الدخول</button></form><button className="text-button reset-link" onClick={resetPassword} disabled={!supabase}>نسيت كلمة المرور؟</button><div className="modal-footnote"><LockKeyhole size={15} /> التسجيل متاح عبر الإدارة فقط؛ لا يوجد إنشاء حساب مدير عام.</div></Modal>}
      {showSubmission && <Modal title="تسليم عمل جديد" onClose={() => setShowSubmission(false)}><p className="modal-intro">اختر الخدمة وأرفق ملف العمل. يحفظ الملف في مساحة خاصة.</p><form className="form-stack" onSubmit={createSubmission}><label>عنوان العمل<input name="title" placeholder="مثال: خطة توزيع المنهج للفصل الأول" required maxLength="160" /></label><label>الخدمة<select name="service_id" required defaultValue=""><option value="" disabled>اختر الخدمة</option>{services.map((item) => <option key={item.slug} value={item.slug}>{item.title}</option>)}</select></label><label>نبذة أو ملاحظات<textarea name="description" rows="3" placeholder="أضف توضيحًا مختصرًا عن العمل" /></label><label>ملف العمل<input name="file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png" /></label><button className="button button-primary full-width" type="submit"><FilePlus2 size={17} /> إرسال للمراجعة</button></form><div className="modal-footnote"><LockKeyhole size={15} /> لا يمكن فتح الملف إلا للمستخدمين المخولين وفق سياسات التخزين.</div></Modal>}
    </div>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('تعذر العثور على عنصر #root لعرض التطبيق.');
createRoot(rootElement).render(<App />);

function StatCard({ icon: Icon, label, value, tone }) { return <article className="stat-card"><span className={`stat-icon ${tone}`}><Icon size={19} /></span><div><span>{label}</span><strong>{value}</strong></div><span className="stat-spark" aria-hidden="true" /></article>; }
function ServiceCard({ service, onClick }) { const Icon = service.icon; return <button className="service-card" onClick={onClick}><span className={`service-icon ${service.color}`}><Icon size={21} /></span><span className="service-copy"><strong>{service.title}</strong><small>{service.description}</small></span><ArrowLeft className="service-arrow" size={16} /></button>; }
function PageSection({ title, subtitle, children }) { return <section className="page-section"><div className="page-title-row"><div><div className="eyebrow">بوابة تسليم أعمال المعلمين</div><h1>{title}</h1><p>{subtitle}</p></div></div>{children}</section>; }
function EmptyState({ icon: Icon, title, body, action, onClick }) { return <div className="empty-state"><span><Icon size={20} /></span><h3>{title}</h3><p>{body}</p>{action && <button className="button button-secondary" onClick={onClick}>{action}</button>}</div>; }
function LoginPrompt({ onClick }) { return <div className="panel"><EmptyState icon={LockKeyhole} title="سجّل الدخول للمتابعة" body="المحتوى والملفات مرتبطان بحسابك وصلاحياتك." action="دخول الموظفين" onClick={onClick} /></div>; }
function SubmissionList({ items, onReview, isStaff }) { if (!items.length) return <EmptyState icon={FileText} title="لا توجد تسليمات بعد" body="ابدأ بتسليم عملك الأول، وستظهر حالته هنا." />; return <div className="recent-list">{items.map((item) => <article className="recent-item" key={item.id}><span className="recent-file"><FileText size={17} /></span><div className="recent-copy"><strong>{item.title}</strong><small>{dateLabel(item.submitted_at || item.created_at)}</small></div><StatusBadge status={item.status} />{isStaff && ['submitted', 'in_review'].includes(item.status) && <button className="icon-button" onClick={() => onReview(item.id, 'approved')} title="اعتماد" aria-label="اعتماد"><Check size={16} /></button>}</article>)}</div>; }
function SubmissionTable({ items, onReview, isStaff }) { if (!items.length) return <EmptyState icon={FileText} title="لا توجد نتائج" body="عندما توجد أعمال مرسلة ستظهر في هذا السجل." />; return <div className="responsive-table"><table><thead><tr><th>العمل</th><th>الحالة</th><th>تاريخ الإرسال</th><th>ملاحظات</th>{isStaff && <th>الإجراء</th>}</tr></thead><tbody>{items.map((item) => <tr key={item.id}><td><div className="table-title"><span className="recent-file"><FileText size={16} /></span><strong>{item.title}</strong></div></td><td><StatusBadge status={item.status} /></td><td>{dateLabel(item.submitted_at || item.created_at)}</td><td className="table-note">{item.review_note || '—'}</td>{isStaff && <td><div className="row-actions"><button className="mini-action approve" onClick={() => onReview(item.id, 'approved')} title="اعتماد">اعتماد</button><button className="mini-action revise" onClick={() => onReview(item.id, 'needs_revision')} title="طلب تعديل">طلب تعديل</button></div></td>}</tr>)}</tbody></table></div>; }
function StatusBadge({ status }) { return <span className={`status-badge status-${status || 'draft'}`}><span />{statusLabels[status] || statusLabels.draft}</span>; }
function Modal({ title, onClose, children }) { return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal-card" role="dialog" aria-modal="true" aria-label={title}><header className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="إغلاق"><X size={18} /></button></header>{children}</section></div>; }

export default App;

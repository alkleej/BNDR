import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertCircle, ArrowDownToLine, ArrowLeft, Bell, BookOpenCheck,
  BriefcaseBusiness, CalendarDays, Check, CheckCheck, ChevronDown, ClipboardList,
  Clock3, FileCheck2, FilePlus2, FileText, LayoutDashboard,
  LockKeyhole, LogOut, Menu, MessageSquareText, RefreshCw, Search, ShieldCheck,
  Stethoscope, UserPlus, UserRound, Users, X,
} from 'lucide-react';
import { getSupabaseConfigError, supabase, supabaseConfigured } from './lib/supabaseClient';
import TeacherAdmin from './components/TeacherAdmin';
import ReviewQueue from './components/ReviewQueue';
import AdminAuditLog from './components/AdminAuditLog';
import AdminReports from './components/AdminReports';
import TeacherFollowUp from './components/TeacherFollowUp';
import AdminDashboard from './components/AdminDashboard';
import AdminAnnouncements from './components/AdminAnnouncements';
import AdminTasks from './components/AdminTasks';
import VisitWorkflow from './components/VisitWorkflow';
import TeacherServiceFields from './components/TeacherServiceFields';
import TeacherTasksView, { TeacherWeeklyTasks } from './components/TeacherTasks';
import SubmissionFilters from './components/SubmissionFilters';
import PublicLanding from './components/PublicLanding';
import { filterSubmissions, makeSubmissionsCsv } from './lib/adminReporting';
import './styles.css';
import './components/admin-workflows.css';
import './components/admin-dashboard.css';
import './components/visit-workflow.css';
import './components/public-landing.css';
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
const roleLabels = { teacher: 'معلم', admin: 'إدارة' };
const appBaseUrl = import.meta.env.BASE_URL;
const authAliasDomain = 'accounts.schoolportal.invalid';

function authAliasForLoginId(loginId) {
  return `${loginId}@${authAliasDomain}`;
}

function dateLabel(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(value));
}

async function loadAllPages(queryForPage, pageSize = 200) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await queryForPage(offset, pageSize);
    if (error) return { data: null, error };
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return { data: rows, error: null };
  }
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
  const [reviewerNames, setReviewerNames] = useState({});
  const [teachers, setTeachers] = useState([]);
  const [serviceOptions, setServiceOptions] = useState([]);
  const [taskAssignees, setTaskAssignees] = useState([]);
  const [taskAcknowledgements, setTaskAcknowledgements] = useState([]);
  const [communityAcknowledgements, setCommunityAcknowledgements] = useState([]);
  const [learningCommunityMeetings, setLearningCommunityMeetings] = useState([]);
  const [communityMeetingFiles, setCommunityMeetingFiles] = useState([]);
  const [communityLogLoadFailed, setCommunityLogLoadFailed] = useState(false);
  const [communityAcknowledgementLoadFailed, setCommunityAcknowledgementLoadFailed] = useState(false);
  const [communityFilesUnavailable, setCommunityFilesUnavailable] = useState(false);
  const [acknowledgingCommunityId, setAcknowledgingCommunityId] = useState('');
  const [reviewLogs, setReviewLogs] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [creatingTeacher, setCreatingTeacher] = useState(false);
  const [updatingTeacher, setUpdatingTeacher] = useState(false);
  const [teacherCredentials, setTeacherCredentials] = useState(null);
  const [submissionFiles, setSubmissionFiles] = useState([]);
  const [submissionBusy, setSubmissionBusy] = useState(false);
  const [currentCharter, setCurrentCharter] = useState(null);
  const [charterAcknowledgement, setCharterAcknowledgement] = useState(null);
  const [archivingTeacherId, setArchivingTeacherId] = useState('');
  const [reviewDialog, setReviewDialog] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [submissionFilesUnavailable, setSubmissionFilesUnavailable] = useState(false);
  const [taskBusy, setTaskBusy] = useState(false);
  const [visitBusy, setVisitBusy] = useState(false);
  const [reportExporting, setReportExporting] = useState(false);
  const [submissionSort, setSubmissionSort] = useState('submitted_desc');
  const [adminTaskFilter, setAdminTaskFilter] = useState('active');
  const [submissionFilters, setSubmissionFilters] = useState({ search: '', status: 'all', serviceId: 'all', teacherId: 'all', from: '', to: '' });
  const [showLogin, setShowLogin] = useState(false);
  function setPage(nextPage) {
    setPageState(nextPage);
    if (nextPage !== 'teachers') setTeacherCredentials(null);
  }
  const [showSubmission, setShowSubmission] = useState(false);
  const [submissionContext, setSubmissionContext] = useState(null);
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
    setSubmissionFilesUnavailable(false);
    const isAdmin = role === 'admin';
    const summaryRequest = isAdmin ? Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'teacher').eq('is_active', true),
      supabase.from('submissions').select('id', { count: 'exact', head: true }).in('status', ['submitted', 'in_review']),
      supabase.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'approved'),
      supabase.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'needs_revision'),
      supabase.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'rejected'),
      supabase.from('submissions').select('id', { count: 'exact', head: true }),
      supabase.rpc('admin_overdue_assignment_count'),
    ]) : Promise.resolve(null);
    const taskRequest = isAdmin
      ? loadAllPages((offset, size) => supabase.from('tasks').select('id,title,description,due_at,created_at,service_id,is_active,is_all_teachers,assigned_subject').order('created_at', { ascending: false }).range(offset, offset + size - 1))
      : supabase.from('tasks').select('id,title,description,due_at,created_at,service_id,is_active,is_all_teachers,assigned_subject').order('created_at', { ascending: false }).limit(500);
    const submissionRequest = isAdmin
      ? loadAllPages((offset, size) => supabase.from('submissions').select('id,title,status,submitted_at,created_at,service_id,teacher_id,review_note,task_id,revision_of,form_data').order('created_at', { ascending: false }).range(offset, offset + size - 1))
      : supabase.from('submissions').select('id,title,status,submitted_at,created_at,service_id,teacher_id,review_note,task_id,revision_of,form_data').order('created_at', { ascending: false }).limit(1000);
    const announcementNow = new Date().toISOString();
    const [subRes, annRes, taskRes, visitRes, serviceRes, summaryResults] = await Promise.all([
      submissionRequest,
      supabase.from('announcements').select('id,title,body,starts_at').eq('is_published', true).lte('starts_at', announcementNow).or(`ends_at.is.null,ends_at.gt.${announcementNow}`).order('starts_at', { ascending: false }).limit(6),
      taskRequest,
      supabase.from('visits').select('id,title,description,scheduled_at,status,teacher_id,response_status,response_note,responded_at,feedback_note,feedback_by,feedback_at').order('scheduled_at', { ascending: true }).limit(500),
      supabase.from('services').select('id,title,slug,is_active').order('sort_order', { ascending: true }).limit(50),
      summaryRequest,
    ]);
    if (subRes.error) setError('تعذر تحميل التسليمات كاملة. راجع migration وصلاحيات RLS ثم حدّث الصفحة.');
    setSubmissions(subRes.data || []);
    if (serviceRes.error) setError('تعذر تحميل فئات الأعمال.');
    setServiceOptions((serviceRes.data || []).filter((service) => service.is_active));
    setCommunityLogLoadFailed(false);
    setCommunityAcknowledgementLoadFailed(false);
    setCommunityFilesUnavailable(false);
    const communityServiceId = (serviceRes.data || []).find((service) => service.slug === 'learning-communities')?.id;
    if (role === 'teacher' && !communityServiceId) {
      setCommunityLogLoadFailed(true);
      if (!serviceRes.error) setError('خدمة مجتمعات التعلم غير متاحة حاليًا؛ تحقق من إعداد الخدمة ثم حدّث الصفحة.');
    }
    const communityRows = [];
    if (role === 'teacher' && communityServiceId) {
      const pageSize = 200;
      for (let offset = 0; ; offset += pageSize) {
        const { data: pageRows, error: communityLoadError } = await supabase.from('submissions')
          .select('id,title,status,submitted_at,created_at,service_id,teacher_id,review_note,task_id,revision_of,form_data')
          .eq('service_id', communityServiceId).neq('status', 'draft')
          .order('created_at', { ascending: true }).order('id', { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (communityLoadError) {
          setError('تعذر تحميل سجل اجتماعات المجتمع كاملًا. حدّث الصفحة وحاول مرة أخرى.');
          setCommunityLogLoadFailed(true);
          communityRows.length = 0;
          break;
        }
        communityRows.push(...(pageRows || []));
        if (!pageRows || pageRows.length < pageSize) break;
      }
    }
    setLearningCommunityMeetings(communityRows);
    const communityReportIds = communityRows.map((item) => item.id);
    const communityAckRows = [];
    for (let offset = 0; offset < communityReportIds.length; offset += 200) {
      const { data: ackBatch, error: communityAckError } = await supabase.from('learning_community_acknowledgements')
        .select('submission_id,user_id,acknowledged_at').in('submission_id', communityReportIds.slice(offset, offset + 200)).eq('user_id', user.id).limit(200);
      if (communityAckError) {
        setError('تعذر تحميل حالة الاطلاع على تقارير المجتمع؛ تحقق من migration 012–013.');
        setCommunityAcknowledgementLoadFailed(true);
        communityAckRows.length = 0;
        break;
      }
      communityAckRows.push(...(ackBatch || []));
    }
    setCommunityAcknowledgements(communityAckRows);
    const communityFileRows = [];
    communityFilePages: for (let offset = 0; offset < communityReportIds.length; offset += 200) {
      const reportBatch = communityReportIds.slice(offset, offset + 200);
      for (let fileOffset = 0; ; fileOffset += 200) {
        const { data: fileBatch, error: communityFilesError } = await supabase.from('submission_files')
          .select('id,submission_id,storage_key,file_name,mime_type,size_bytes,created_at')
          .in('submission_id', reportBatch).order('created_at', { ascending: false }).order('id', { ascending: false })
          .range(fileOffset, fileOffset + 199);
        if (communityFilesError) {
          setError('تعذر تحميل مرفقات سجل الاجتماعات؛ تحقق من صلاحيات الملفات الخاصة.');
          setCommunityFilesUnavailable(true);
          communityFileRows.length = 0;
          break communityFilePages;
        }
        communityFileRows.push(...(fileBatch || []));
        if (!fileBatch || fileBatch.length < 200) break;
      }
    }
    setCommunityMeetingFiles(communityFileRows);
    const submissionIds = (subRes.data || []).map((item) => item.id);
    if (submissionIds.length) {
      const fileRows = [];
      let filesError = null;
      for (let idOffset = 0; idOffset < submissionIds.length; idOffset += 100) {
        const ids = submissionIds.slice(idOffset, idOffset + 100);
        const result = await loadAllPages((offset, size) => supabase.from('submission_files')
          .select('id,submission_id,storage_key,file_name,mime_type,size_bytes,created_at')
          .in('submission_id', ids).order('created_at', { ascending: false }).range(offset, offset + size - 1));
        if (result.error) { filesError = result.error; break; }
        fileRows.push(...(result.data || []));
      }
      if (filesError) setError('تعذر تحميل مرفقات التسليمات كاملة. تحقق من صلاحيات المراجعة وسياسة الملفات.');
      setSubmissionFilesUnavailable(Boolean(filesError));
      setSubmissionFiles(filesError ? [] : fileRows);
    } else { setSubmissionFilesUnavailable(false); setSubmissionFiles([]); }
    setAnnouncements(annRes.data || []);
    setTasks(taskRes.data || []);
    if (taskRes.error) setError('تعذر تحميل التكليفات كاملة؛ تحقق من تطبيق migration 009 وسياسات RLS.');
    const taskIds = (taskRes.data || []).map((item) => item.id);
    if (taskIds.length) {
      const assigneeRows = [];
      const acknowledgementRows = [];
      let taskLinksError = null;
      for (let offset = 0; offset < taskIds.length; offset += 100) {
        const ids = taskIds.slice(offset, offset + 100);
        const [assignees, acknowledgements] = await Promise.all([
          loadAllPages((start, size) => supabase.from('task_assignees').select('task_id,user_id,assigned_at').in('task_id', ids).range(start, start + size - 1)),
          loadAllPages((start, size) => supabase.from('task_acknowledgements').select('task_id,user_id,acknowledged_at').in('task_id', ids).range(start, start + size - 1)),
        ]);
        if (assignees.error || acknowledgements.error) { taskLinksError = assignees.error || acknowledgements.error; break; }
        assigneeRows.push(...(assignees.data || []));
        acknowledgementRows.push(...(acknowledgements.data || []));
      }
      if (taskLinksError) setError('تعذر تحميل جميع المعلمين المكلّفين أو تأكيدات الاطلاع.');
      setTaskAssignees(taskLinksError ? [] : assigneeRows);
      setTaskAcknowledgements(taskLinksError ? [] : acknowledgementRows);
    } else {
      setTaskAssignees([]);
      setTaskAcknowledgements([]);
    }
    setVisits(visitRes.data || []);
    const { data: charterRow, error: charterError } = await supabase.from('charter_versions')
      .select('id,version,title,content,published_at').not('published_at', 'is', null)
      .lte('published_at', new Date().toISOString()).order('published_at', { ascending: false }).limit(1).maybeSingle();
    if (charterError) setError('تعذر تحميل نسخة الميثاق المنشورة؛ تحقق من صلاحيات قراءة الميثاق.');
    setCurrentCharter(charterRow || null);
    if (charterRow) {
      const { data: acknowledgement } = await supabase.from('charter_acknowledgements')
        .select('charter_version_id,user_id,acknowledged_at').eq('charter_version_id', charterRow.id).eq('user_id', user.id).maybeSingle();
      setCharterAcknowledgement(acknowledgement || null);
    } else setCharterAcknowledgement(null);
    if (isAdmin) {
      const [teacherCount, pending, approved, needsRevision, rejected, totalSubmissions, overdue] = summaryResults || [];
      const summaryError = [teacherCount, pending, approved, needsRevision, rejected, totalSubmissions, overdue].find((result) => result?.error);
      if (summaryError) {
        setAdminSummary(null);
        setError('تعذر تحميل مؤشرات الإدارة؛ تحقق من migration 008 وصلاحيات RLS.');
      } else {
        setAdminSummary({
          teachers: teacherCount.count || 0,
          pending: pending.count || 0,
          approved: approved.count || 0,
          needsRevision: needsRevision.count || 0,
          rejected: rejected.count || 0,
          totalSubmissions: totalSubmissions.count || 0,
          overdue: Number(overdue.data) || 0,
        });
      }
      const { data: profileRows, error: profilesError } = await loadAllPages((offset, size) => supabase.from('profiles')
        .select('id,full_name,subject,department,phone_number,is_active,created_at,role')
        .eq('role', 'teacher').order('created_at', { ascending: false }).range(offset, offset + size - 1));
      if (profilesError) {
        setTeachers([]);
        setError('تعذر تحميل سجل المعلمين. تحقق من صلاحية الإدارة وسياسات RLS.');
      } else if (profileRows?.length) {
        const loginRows = [];
        let loginError = null;
        const teacherIds = profileRows.map((row) => row.id);
        for (let offset = 0; offset < teacherIds.length; offset += 200) {
          const { data, error: batchError } = await supabase.from('account_login_ids').select('user_id,login_id').in('user_id', teacherIds.slice(offset, offset + 200));
          if (batchError) { loginError = batchError; break; }
          loginRows.push(...(data || []));
        }
        if (loginError) setError('تعذر تحميل أرقام الدخول المرتبطة بالحسابات.');
        const loginByUser = Object.fromEntries((loginRows || []).map((row) => [row.user_id, row.login_id]));
        setTeachers(profileRows.map((row) => ({ ...row, login_id: loginByUser[row.id] || '' })));
        setTeacherNames(Object.fromEntries(profileRows.map((row) => [row.id, row.full_name || 'معلم'])));
      } else { setTeachers([]); setTeacherNames({}); }

      const { data: activityRows, error: activityError } = await supabase.from('audit_logs')
        .select('id,actor_id,action,entity_type,entity_id,details,created_at').order('created_at', { ascending: false }).limit(12);
      if (activityError) setError('تعذر تحميل سجل النشاطات الإدارية.');
      setRecentActivity(activityRows || []);
      let reviews = [];
      if (submissionIds.length) {
        for (let offset = 0; offset < submissionIds.length; offset += 100) {
          const ids = submissionIds.slice(offset, offset + 100);
          const reviewResult = await loadAllPages((start, size) => supabase.from('audit_logs')
            .select('id,actor_id,action,entity_id,details,created_at').eq('entity_type', 'submission')
            .in('entity_id', ids).order('created_at', { ascending: false }).range(start, start + size - 1));
          if (reviewResult.error) { setError('تعذر تحميل سجل قرارات المراجعة كاملًا.'); reviews = []; break; }
          reviews.push(...(reviewResult.data || []));
        }
      }
      setReviewLogs(reviews);
      const actorIds = [...new Set([...(activityRows || []), ...reviews].map((row) => row.actor_id).filter(Boolean))];
      if (actorIds.length) {
        const { data: actorRows, error: actorsError } = await supabase.from('profiles').select('id,full_name').in('id', actorIds);
        if (actorsError) setError('تعذر تحميل أسماء منفذي النشاطات.');
        setReviewerNames(Object.fromEntries((actorRows || []).map((row) => [row.id, row.full_name || 'الإدارة'])));
      } else setReviewerNames({});
    } else {
      setAdminSummary(null);
      setTeachers([]);
      setTeacherNames({});
      setReviewerNames({});
      setRecentActivity([]);
      setReviewLogs([]);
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
        setPageState('overview'); setProfile(null); setLoginId(''); setSubmissions([]); setSubmissionFiles([]); setTasks([]); setVisits([]); setAnnouncements([]); setAdminSummary(null); setTeacherNames({}); setReviewerNames({}); setTeachers([]); setTaskAssignees([]); setTaskAcknowledgements([]); setCommunityAcknowledgements([]); setLearningCommunityMeetings([]); setCommunityMeetingFiles([]); setCommunityLogLoadFailed(false); setCommunityAcknowledgementLoadFailed(false); setCommunityFilesUnavailable(false); setReviewLogs([]); setRecentActivity([]); setTeacherCredentials(null);
      }
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, [loadProfile, loadWorkspace]);

  useEffect(() => {
    if (session || !supabase) return undefined;
    let active = true;
    supabase.rpc('get_public_announcements').then(({ data, error: announcementsError }) => {
      if (!active) return;
      if (!announcementsError) setAnnouncements(data || []);
    });
    return () => { active = false; };
  }, [session]);

  const isStaff = profile?.role === 'admin';
  const teacherLoginIds = useMemo(() => Object.fromEntries(teachers.map((teacher) => [teacher.id, teacher.login_id || ''])), [teachers]);
  const teacherProfiles = useMemo(() => Object.fromEntries(teachers.map((teacher) => [teacher.id, teacher])), [teachers]);
  const serviceNames = useMemo(() => Object.fromEntries(serviceOptions.map((service) => [service.id, service.title])), [serviceOptions]);
  const communityMeetings = useMemo(() => [...learningCommunityMeetings]
    .sort((left, right) => new Date(right.form_data?.community_meeting_date || right.submitted_at || right.created_at) - new Date(left.form_data?.community_meeting_date || left.submitted_at || left.created_at)), [learningCommunityMeetings]);
  const communityFilesBySubmission = useMemo(() => communityMeetingFiles.reduce((map, file) => {
    map[file.submission_id] ||= [];
    map[file.submission_id].push(file);
    return map;
  }, {}), [communityMeetingFiles]);
  const unacknowledgedCommunityCount = communityAcknowledgementLoadFailed ? 0 : communityMeetings.filter((item) => !communityAcknowledgements.some((ack) => ack.submission_id === item.id)).length;
  const taskNames = useMemo(() => Object.fromEntries(tasks.map((task) => [task.id, task.title])), [tasks]);
  const adminEntityNames = useMemo(() => Object.fromEntries([...submissions.map((row) => [row.id, row.title || 'تسليم']), ...tasks.map((row) => [row.id, row.title || 'تكليف']), ...teachers.map((row) => [row.id, row.full_name || 'معلم']), ...visits.map((row) => [row.id, row.title || 'زيارة فنية'])]), [submissions, tasks, teachers, visits]);
  const visibleSubmissions = useMemo(() => isStaff
    ? filterSubmissions(submissions, submissionFilters, { teacherNames, teacherLoginIds, serviceNames, taskNames, statusLabels })
    : submissions.filter((item) => `${item.title || ''} ${statusLabels[item.status] || item.status} ${item.review_note || ''}`.toLocaleLowerCase('ar').includes(search.toLocaleLowerCase('ar'))),
  [isStaff, submissions, submissionFilters, teacherNames, teacherLoginIds, serviceNames, taskNames, search]);
  const latestServiceSubmission = useMemo(() => submissions.reduce((latest, item) => {
    const existing = latest[item.service_id];
    if (!existing || new Date(item.created_at).getTime() > new Date(existing.created_at).getTime()) latest[item.service_id] = item;
    return latest;
  }, {}), [submissions]);
  const latestRevisionByParent = useMemo(() => submissions.reduce((latest, item) => {
    if (!item.revision_of) return latest;
    const current = latest[item.revision_of];
    if (!current || new Date(item.created_at).getTime() > new Date(current.created_at).getTime()) latest[item.revision_of] = item;
    return latest;
  }, {}), [submissions]);
  const reviewHistoryBySubmission = useMemo(() => {
    const grouped = reviewLogs.reduce((map, entry) => {
      map[entry.entity_id] ||= [];
      map[entry.entity_id].push({ ...entry, actor_name: reviewerNames[entry.actor_id] || 'الإدارة' });
      return map;
    }, {});
    Object.values(grouped).forEach((entries) => entries.sort((left, right) => new Date(left.created_at) - new Date(right.created_at)));
    return grouped;
  }, [reviewLogs, reviewerNames]);
  const versionGroups = useMemo(() => {
    const byId = Object.fromEntries(submissions.map((item) => [item.id, item]));
    const groups = {};
    submissions.forEach((item) => {
      let root = item;
      const visited = new Set([item.id]);
      while (root.revision_of && byId[root.revision_of] && !visited.has(root.revision_of)) {
        visited.add(root.revision_of);
        root = byId[root.revision_of];
      }
      groups[root.id] ||= [];
      groups[root.id].push(item);
    });
    return Object.values(groups).reduce((map, group) => {
      const ordered = group.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      ordered.forEach((item) => { map[item.id] = ordered; });
      return map;
    }, {});
  }, [submissions]);
  const activityEntityNames = useMemo(() => Object.fromEntries([
    ...submissions.map((item) => [item.id, item.title || 'تسليم']),
    ...tasks.map((item) => [item.id, item.title || 'تكليف']),
    ...teachers.map((item) => [item.id, item.full_name || 'معلم']),
  ]), [submissions, tasks, teachers]);
  const filesBySubmission = useMemo(() => submissionFiles.reduce((map, file) => {
    map[file.submission_id] ||= [];
    map[file.submission_id].push(file);
    return map;
  }, {}), [submissionFiles]);
  const pendingCount = submissions.filter((item) => ['submitted', 'in_review'].includes(item.status)).length;
  const unacknowledgedTaskCount = session ? tasks.filter((task) => task.is_active && !taskAcknowledgements.some((item) => item.task_id === task.id && item.user_id === session.user.id)).length : 0;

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

  function openSubmission(context = null) {
    setSubmissionContext(context || { serviceId: '', serviceSlug: '' });
    setShowSubmission(true);
  }

  function openTeacherService(item) {
    if (item.slug === 'teaching-charter') { setPage('charter'); return; }
    if (item.slug === 'learning-communities') { setPage('community-log'); return; }
    const service = serviceOptions.find((row) => row.slug === item.slug);
    const prior = service ? latestServiceSubmission[service.id] : null;
    if (item.slug === 'achievement' && prior?.status === 'needs_revision') {
      setPage('submissions');
      setNotice('يوجد طلب تعديل على ملف الإنجاز؛ افتح التسليم المعاد واستخدم «إعادة التسليم بعد التعديل» لحفظ النسخة الجديدة ضمن سجل المراجعة.');
      return;
    }
    if (item.slug === 'achievement' && prior && !window.confirm('يوجد تسليم سابق لملف الإنجاز. ستُسجل هذه كنسخة جديدة مع الاحتفاظ بالتسليم السابق وملفاته وسجل مراجعته دون استبدالها. هل تريد المتابعة؟')) return;
    openSubmission({ serviceId: service?.id || '', serviceSlug: item.slug, serviceTitle: item.title, replacesSubmissionId: item.slug === 'achievement' ? prior?.id : null });
  }

  async function acknowledgeCharter() {
    if (!supabase || !session?.user || !currentCharter) return;
    const { error: acknowledgementError } = await supabase.from('charter_acknowledgements').insert({
      charter_version_id: currentCharter.id,
      user_id: session.user.id,
    });
    if (acknowledgementError && !String(acknowledgementError.code || '').includes('23505')) {
      setError('تعذر تسجيل الاطلاع على الميثاق. تحقق من الاتصال والصلاحيات.');
      return;
    }
    setNotice('تم تسجيل اطلاعك على النسخة الحالية من الميثاق.');
    await refresh();
  }

  async function acknowledgeCommunityReport(submissionId) {
    if (!supabase || !session?.user || profile?.role !== 'teacher' || !profile.is_active) return;
    setAcknowledgingCommunityId(submissionId);
    setError('');
    try {
      const { data, error: acknowledgementError } = await supabase.from('learning_community_acknowledgements')
        .insert({ submission_id: submissionId, user_id: session.user.id })
        .select('submission_id,user_id,acknowledged_at').single();
      if (acknowledgementError && acknowledgementError.code !== '23505') {
        setError('تعذر تسجيل الاطلاع على تقرير المجتمع. تحقق من الاتصال والصلاحيات.');
        return;
      }
      if (data) setCommunityAcknowledgements((current) => current.some((item) => item.submission_id === submissionId) ? current : [...current, data]);
      else await refresh();
      setNotice('تم تسجيل اطلاعك على تقرير اللقاء وتاريخه.');
    } catch {
      setError('تعذر تسجيل الاطلاع على تقرير المجتمع. حدّث الصفحة وحاول مرة أخرى.');
    } finally {
      setAcknowledgingCommunityId('');
    }
  }

  function closeSubmission() {
    setShowSubmission(false);
    setSubmissionContext(null);
  }

  async function createSubmission(event) {
    event.preventDefault();
    setError('');
    setSubmissionBusy(true);
    try {
      if (!supabase || !session?.user) return setError('انتهت الجلسة؛ سجّل الدخول ثم أعد المحاولة.');
      const form = new FormData(event.currentTarget);
      const serviceId = submissionContext?.serviceId || String(form.get('service_id') || '');
      const serviceMeta = serviceOptions.find((service) => service.id === serviceId);
      const serviceSlug = serviceMeta?.slug || submissionContext?.serviceSlug || '';
      const files = [...form.values()].filter((value) => value instanceof File && value.size > 0);
      const uploadRules = {
        'curriculum-plans': { maxFiles: 1, maxBytes: 15 * 1024 * 1024, extensions: /\.(pdf|doc|docx)$/i, error: 'ارفع خطة بصيغة PDF أو Word فقط.' },
        'remedial-programs': { maxFiles: 1, maxBytes: 15 * 1024 * 1024, extensions: /\.pdf$/i, error: 'شاهد البرنامج العلاجي يجب أن يكون PDF.' },
        'assessment-tools': { maxFiles: 1, maxBytes: 15 * 1024 * 1024, extensions: /\.(pdf|doc|docx|xls|xlsx)$/i, error: 'صيغة مرفق التقويم يجب أن تكون PDF أو Word أو Excel.' },
        'model-lessons': { maxFiles: 1, maxBytes: 15 * 1024 * 1024, extensions: /\.(pdf|jpe?g|png)$/i, error: 'شاهد الدرس يجب أن يكون PDF أو صورة JPG/PNG.' },
        'learning-communities': { maxFiles: 1, maxBytes: 15 * 1024 * 1024, extensions: /\.pdf$/i, error: 'تقرير المجتمع يجب أن يكون PDF.' },
        'teacher-visits': { maxFiles: 4, maxBytes: 5 * 1024 * 1024, extensions: /\.(jpe?g|png)$/i, error: 'صور الزيارة يجب أن تكون JPG أو PNG؛ بحد أقصى أربع صور و5MB للصورة.' },
      };
      const rule = uploadRules[serviceSlug] || { maxFiles: 1, maxBytes: 15 * 1024 * 1024, extensions: /\.pdf$/i, error: 'صيغة الشاهد يجب أن تكون PDF.' };
      const achievementMode = String(form.get('achievement_submission_type') || '');
      if (serviceSlug === 'achievement' && !['link', 'file'].includes(achievementMode)) return setError('اختر طريقة توثيق الإنجاز: رابط أو ملف PDF.');
      if (serviceSlug === 'achievement' && achievementMode === 'link') {
        if (files.length) return setError('اختر طريقة واحدة لشاهد ملف الإنجاز: الرابط أو ملف PDF.');
        const url = String(form.get('achievement_url') || '').trim();
        try { if (new URL(url).protocol !== 'https:') throw new Error('https_required'); } catch { return setError('أدخل رابطًا آمنًا يبدأ بـ https:// لشاهد ملف الإنجاز.'); }
      } else {
        const maxFiles = serviceSlug === 'achievement' ? 1 : rule.maxFiles;
        if (files.length > maxFiles) return setError(`يسمح لهذا النموذج بحد أقصى ${maxFiles} ${maxFiles === 1 ? 'ملف' : 'ملفات'}.`);
        if (files.some((file) => file.size > rule.maxBytes)) return setError(`حجم الملف يتجاوز الحد المسموح (${Math.round(rule.maxBytes / (1024 * 1024))} ميجابايت لكل ملف).`);
        if (files.some((file) => !rule.extensions.test(file.name))) return setError(rule.error);
      }
      if (serviceSlug === 'achievement' && achievementMode === 'file' && files.length !== 1) return setError('أرفق ملف PDF واحدًا لشاهد ملف الإنجاز.');
      if (serviceSlug === 'curriculum-plans' && !submissionContext?.revisionOf) {
        const planCount = submissions.filter((item) => item.service_id === serviceId && !item.revision_of && item.status !== 'draft').length;
        if (planCount >= 3) return setError('وصلت إلى الحد الأقصى لخطط توزيع المنهج (3 خطط). تواصل مع الإدارة إذا كنت تحتاج تحديث خطة سابقة.');
      }
      const { data: serviceRow, error: serviceError } = await supabase.from('services').select('id').eq('id', serviceId).single();
      if (serviceError || !serviceRow) return setError('الخدمة غير متاحة حاليًا. تحقق من تحميل قائمة الخدمات في قاعدة البيانات.');
      const formData = {};
      for (const key of new Set([...form.keys()])) {
        if (['file', 'files', 'service_id', 'title'].includes(key)) continue;
        const values = form.getAll(key).filter((value) => !(value instanceof File)).map((value) => String(value).trim()).filter(Boolean);
        if (values.length) formData[key] = values.length === 1 ? values[0] : values;
      }
      formData.description = String(form.get('description') || '').trim();
      const { data: row, error: insertError } = await supabase.from('submissions').insert({
        teacher_id: session.user.id,
        service_id: serviceRow.id,
        title: String(form.get('title') || '').trim(),
        status: 'draft',
        form_data: formData,
        task_id: submissionContext?.taskId || null,
        revision_of: submissionContext?.revisionOf || null,
      }).select('id').single();
      if (insertError || !row) {
        const message = insertError?.message || '';
        return setError(message.includes('curriculum_plan_limit') || message.includes('plan_limit_reached')
          ? 'وصلت إلى الحد الأقصى لخطط توزيع المنهج (3 خطط). تواصل مع الإدارة إذا كنت تحتاج استبدال خطة.'
          : 'تعذر إنشاء التسليم. تحقق من الاتصال وصلاحيات الحساب والمهاجرات المطبقة.');
      }
      for (const file of files) {
        const safeExtension = file.name.match(/\.[a-zA-Z0-9]{1,10}$/)?.[0].toLowerCase() || '';
        const storageKey = `${session.user.id}/${row.id}/${crypto.randomUUID()}${safeExtension}`;
        const { error: uploadError } = await supabase.storage.from('works').upload(storageKey, file, { contentType: file.type || 'application/octet-stream', upsert: false });
        if (uploadError) {
          setError('أُنشئت المسودة لكن تعذر رفع الملف؛ تحقق من النوع والحجم وقواعد التخزين الخاصة.');
          closeSubmission(); await refresh(); return;
        }
        const { error: fileError } = await supabase.from('submission_files').insert({ submission_id: row.id, uploaded_by: session.user.id, storage_key: storageKey, file_name: file.name, mime_type: file.type || null, size_bytes: file.size });
        if (fileError) {
          setError('رُفع الملف لكن تعذر ربطه بالتسليم. تواصل مع الإدارة قبل إعادة الرفع.');
          closeSubmission(); await refresh(); return;
        }
      }
      const { error: submitError } = await supabase.from('submissions').update({ status: 'submitted', submitted_at: new Date().toISOString() }).eq('id', row.id);
      if (submitError) {
        const planLimitReached = String(submitError.message || '').includes('curriculum_plan_limit');
        setError(planLimitReached ? 'اكتمل الحد الأقصى لخطط المنهج بالتزامن مع هذا الإرسال؛ حُفظت المسودة ومرفقاتها دون استهلاك حصة إضافية.' : 'حُفظت المسودة لكن تعذر إرسالها للمراجعة.');
        await refresh();
        return;
      }
      closeSubmission();
      setNotice(submissionContext?.revisionOf ? 'تم إرسال النسخة المعدلة مع حفظ التسليم السابق وسجله.' : submissionContext?.replacesSubmissionId ? 'تم إرسال نسخة جديدة، مع الاحتفاظ بالتسليم السابق وملفاته وسجل مراجعته.' : submissionContext?.taskId ? 'تم تسليم العمل المرتبط بالتكليف.' : 'تم إرسال العمل للمراجعة.');
      await refresh();
    } catch {
      setError('تعذر إكمال الإرسال بسبب خطأ غير متوقع. راجع الاتصال وحاول مرة أخرى؛ وإذا أُنشئت مسودة فتأكد من سجل التسليمات أولًا.');
    } finally {
      setSubmissionBusy(false);
    }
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

  function changeSubmissionFilter(key, value) {
    setSubmissionFilters((current) => ({ ...current, [key]: value }));
  }

  function resetSubmissionFilters() {
    setSubmissionFilters({ search: '', status: 'all', serviceId: 'all', teacherId: 'all', from: '', to: '' });
  }

  async function createTask(values) {
    if (!supabase || profile?.role !== 'admin' || !profile.is_active) return false;
    setTaskBusy(true);
    setError('');
    try {
      const { error: createError } = await supabase.rpc('admin_create_task', {
        p_title: values.title,
        p_description: values.description,
        p_service_id: values.service_id,
        p_due_at: values.due_at,
        p_is_all_teachers: values.is_all_teachers,
        p_teacher_ids: values.teacher_ids,
      });
      if (createError) {
        const message = createError.message || '';
        setError(message.includes('task_recipients_required') ? 'اختر معلمًا واحدًا على الأقل أو حدد جميع المعلمين.' : message.includes('invalid_task_details') ? 'أدخل عنوانًا وموعدًا نهائيًا مستقبليًا للتكليف.' : 'تعذر نشر التكليف. تحقق من صلاحية الإدارة والمهاجرة 007.');
        return false;
      }
      setNotice('نُشر التكليف وحُفظ إسناده في سجل النشاطات.');
      await refresh();
      return true;
    } catch {
      setError('تعذر الاتصال بإجراء نشر التكليف.');
      return false;
    } finally {
      setTaskBusy(false);
    }
  }

  async function setTaskActive(taskId, isActive) {
    if (!supabase || profile?.role !== 'admin' || !profile.is_active) return false;
    setTaskBusy(true);
    setError('');
    try {
      const { error: updateError } = await supabase.rpc('admin_set_task_active', { p_task_id: taskId, p_is_active: isActive });
      if (updateError) {
        setError('تعذر تحديث حالة التكليف. تحقق من صلاحية الإدارة والمهاجرة 007.');
        return false;
      }
      setNotice(isActive ? 'أعيد تفعيل التكليف.' : 'أوقف التكليف مع الاحتفاظ بسجله والتسليمات المرتبطة.');
      await refresh();
      return true;
    } catch {
      setError('تعذر الاتصال بإجراء تحديث التكليف.');
      return false;
    } finally {
      setTaskBusy(false);
    }
  }

  async function createTechnicalVisit(values) {
    if (!supabase || profile?.role !== 'admin' || !profile.is_active) return false;
    setVisitBusy(true);
    setError('');
    try {
      const { error: createError } = await supabase.rpc('admin_create_technical_visit', {
        p_title: values.title,
        p_objective: values.description,
        p_teacher_id: values.teacher_id,
        p_scheduled_at: values.scheduled_at,
      });
      if (createError) {
        const message = createError.message || '';
        setError(message.includes('invalid_visit_teacher') ? 'المعلم المختار غير نشط أو لم يعد متاحًا.' : message.includes('invalid_visit_details') ? 'أدخل عنوانًا وهدفًا واضحين وحدد موعدًا مستقبليًا.' : 'تعذر إرسال موعد الزيارة. تحقق من صلاحية الإدارة وتطبيق migration 016.');
        return false;
      }
      setNotice('أُرسل موعد الزيارة للمعلم وحُفظ في سجل الإجراءات.');
      await refresh();
      return true;
    } catch {
      setError('تعذر الاتصال بإجراء إنشاء موعد الزيارة.');
      return false;
    } finally {
      setVisitBusy(false);
    }
  }

  async function respondToTechnicalVisit(visitId, response) {
    if (!supabase || profile?.role !== 'teacher' || !profile.is_active) return false;
    setVisitBusy(true);
    setError('');
    try {
      const { error: responseError } = await supabase.rpc('teacher_respond_technical_visit', {
        p_visit_id: visitId,
        p_response: response,
        p_note: null,
      });
      if (responseError) {
        setError(responseError.message?.includes('visit_not_available_for_response') ? 'سبق الرد على هذا الموعد أو لم يعد متاحًا.' : 'تعذر حفظ ردك على الزيارة. تحقق من الصلاحية وتطبيق migration 016.');
        return false;
      }
      setNotice(response === 'accepted' ? 'تم قبول موعد الزيارة.' : 'تم تسجيل الاعتذار عن الزيارة.');
      await refresh();
      return true;
    } catch {
      setError('تعذر الاتصال بإجراء الرد على الزيارة.');
      return false;
    } finally {
      setVisitBusy(false);
    }
  }

  async function addTechnicalVisitFeedback(visitId, feedback) {
    if (!supabase || profile?.role !== 'admin' || !profile.is_active) return false;
    setVisitBusy(true);
    setError('');
    try {
      const { error: feedbackError } = await supabase.rpc('admin_add_technical_visit_feedback', {
        p_visit_id: visitId,
        p_feedback: feedback,
      });
      if (feedbackError) {
        setError(feedbackError.message?.includes('visit_not_ready_for_feedback') ? 'لا تُضاف التغذية الراجعة إلا بعد قبول المعلم، وتُسجل مرة واحدة.' : 'تعذر حفظ التغذية الراجعة. تحقق من صلاحية الإدارة وتطبيق migration 016.');
        return false;
      }
      setNotice('حُفظت التغذية الراجعة للزيارة في سجلها.');
      await refresh();
      return true;
    } catch {
      setError('تعذر الاتصال بإجراء حفظ التغذية الراجعة.');
      return false;
    } finally {
      setVisitBusy(false);
    }
  }

  async function exportAdminReport() {
    if (!supabase || profile?.role !== 'admin' || !profile.is_active) return;
    setReportExporting(true);
    setError('');
    try {
      const allRows = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error: reportError } = await supabase.from('submissions')
          .select('id,title,status,submitted_at,created_at,service_id,teacher_id,review_note,task_id,revision_of,form_data')
          .order('created_at', { ascending: false }).range(offset, offset + pageSize - 1);
        if (reportError) throw reportError;
        allRows.push(...(data || []));
        if (!data || data.length < pageSize) break;
      }
      const teacherIds = [...new Set(allRows.map((row) => row.teacher_id).filter(Boolean))];
      const taskIds = [...new Set(allRows.map((row) => row.task_id).filter(Boolean))];
      const [profileRows, serviceRows, taskRows] = await Promise.all([
        teacherIds.length ? supabase.from('profiles').select('id,full_name,subject').in('id', teacherIds) : Promise.resolve({ data: [], error: null }),
        supabase.from('services').select('id,title').limit(100),
        taskIds.length ? supabase.from('tasks').select('id,title').in('id', taskIds) : Promise.resolve({ data: [], error: null }),
      ]);
      if (profileRows.error || serviceRows.error || taskRows.error) throw profileRows.error || serviceRows.error || taskRows.error;
      let loginRows = [];
      for (let offset = 0; offset < teacherIds.length; offset += 500) {
        const ids = teacherIds.slice(offset, offset + 500);
        const { data, error: loginError } = await supabase.from('account_login_ids').select('user_id,login_id').in('user_id', ids);
        if (loginError) throw loginError;
        loginRows.push(...(data || []));
      }
      const profilesById = Object.fromEntries((profileRows.data || []).map((row) => [row.id, row]));
      const loginsById = Object.fromEntries(loginRows.map((row) => [row.user_id, row.login_id]));
      const serviceLookup = Object.fromEntries((serviceRows.data || []).map((row) => [row.id, row.title]));
      const taskLookup = Object.fromEntries((taskRows.data || []).map((row) => [row.id, row.title]));
      const teacherLookup = Object.fromEntries(Object.entries(profilesById).map(([id, row]) => [id, row.full_name || 'معلم']));
      const loginLookup = Object.fromEntries(Object.entries(loginsById));
      const filteredRows = filterSubmissions(allRows, submissionFilters, {
        teacherNames: teacherLookup,
        teacherLoginIds: loginLookup,
        serviceNames: serviceLookup,
        taskNames: taskLookup,
        statusLabels,
      });
      const reportRows = filteredRows.map((row) => ({
        teacher_name: profilesById[row.teacher_id]?.full_name || 'معلم',
        login_id: loginsById[row.teacher_id] || '',
        subject: profilesById[row.teacher_id]?.subject || '',
        service_title: serviceLookup[row.service_id] || '',
        title: row.title || '',
        task_title: taskLookup[row.task_id] || '',
        status_label: statusLabels[row.status] || row.status,
        submitted_at: row.submitted_at || row.created_at ? new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.submitted_at || row.created_at)) : '',
        review_note: row.review_note || '',
      }));
      const blob = new Blob([makeSubmissionsCsv(reportRows)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `schoolportal-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setNotice(`تم تجهيز تقرير CSV يضم ${reportRows.length} تسليم مطابق للفلاتر.`);
    } catch {
      setError('تعذر تجهيز التقرير الكامل. تحقق من صلاحية قراءة بيانات الإدارة ثم حاول مرة أخرى.');
    } finally {
      setReportExporting(false);
    }
  }

  const pageTitle = page === 'submissions' && isStaff ? 'صندوق المراجعة' : ({ overview: 'الرئيسية', services: isStaff ? 'أدوات الإدارة' : 'الخدمات', submissions: 'تسليماتي', tasks: isStaff ? 'إدارة التكليفات' : 'المهام الأسبوعية', visits: 'الزيارات الفنية', 'community-log': 'سجل مجتمعات التعلم', charter: 'ميثاق أخلاقيات التعليم', admin: 'لوحة الإدارة', teachers: 'إدارة المعلمين', 'teacher-follow-up': 'ملف متابعة المعلم', 'admin-reports': 'تقارير المتابعة', 'audit-log': 'سجل التدقيق', profile: 'بياناتي' }[page] || 'الرئيسية');
  const serviceHistory = submissionContext?.serviceId ? submissions.filter((item) => item.service_id === submissionContext.serviceId).sort((left, right) => new Date(right.created_at) - new Date(left.created_at)).slice(0, 4) : [];
  const curriculumPlanCount = submissionContext?.serviceSlug === 'curriculum-plans' ? submissions.filter((item) => item.service_id === submissionContext.serviceId && !item.revision_of && item.status !== 'draft').length : 0;

  return (
    <div className={`app-shell ${!session ? 'public-mode' : ''}`} dir="rtl">
      {mobileNav && <button className="scrim" aria-label="إغلاق القائمة" onClick={() => setMobileNav(false)} />}
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup"><div className="brand-mark"><img src={`${appBaseUrl}schoolportal-logo.svg`} alt="" width="43" height="43" style={{ display: 'block', borderRadius: 14 }} /></div><div><strong>بوابة ثانوية الخليج</strong><span>إدارة أعمال المعلمين</span></div><button className="icon-button close-nav" onClick={() => setMobileNav(false)} aria-label="إغلاق"><X size={18} /></button></div>
        <div className="side-label">القائمة الرئيسية</div>
        <nav className="side-nav" aria-label="التنقل الرئيسي">
          {navItems.filter(({ id }) => !(isStaff && id === 'services')).map(({ id, label, icon: Icon }) => <button key={id} className={`nav-link ${page === id ? 'active' : ''}`} onClick={() => { setPage(id); setMobileNav(false); }}><Icon size={18} /><span>{label}</span>{id === 'submissions' && pendingCount > 0 && <em>{pendingCount}</em>}</button>)}
          {profile?.role === 'teacher' && <button className={`nav-link ${page === 'community-log' ? 'active' : ''}`} onClick={() => { setPage('community-log'); setMobileNav(false); }}><Users size={18} /><span>سجل مجتمعات التعلم</span>{unacknowledgedCommunityCount > 0 && <em>{unacknowledgedCommunityCount}</em>}</button>}
          {isStaff && <button className={`nav-link ${page === 'admin' ? 'active' : ''}`} onClick={() => { setPage('admin'); setMobileNav(false); }}><ShieldCheck size={18} /><span>لوحة الإدارة</span></button>}
          {profile?.role === 'admin' && <>
            <button className={`nav-link ${page === 'teachers' ? 'active' : ''}`} onClick={() => { setPage('teachers'); setMobileNav(false); }}><UserPlus size={18} /><span>إدارة المعلمين</span></button>
            <button className={`nav-link ${page === 'teacher-follow-up' ? 'active' : ''}`} onClick={() => { setPage('teacher-follow-up'); setMobileNav(false); }}><Users size={18} /><span>ملفات متابعة المعلمين</span></button>
            <button className={`nav-link ${page === 'admin-reports' ? 'active' : ''}`} onClick={() => { setPage('admin-reports'); setMobileNav(false); }}><FileText size={18} /><span>تقارير المتابعة</span></button>
            <button className={`nav-link ${page === 'audit-log' ? 'active' : ''}`} onClick={() => { setPage('audit-log'); setMobileNav(false); }}><Activity size={18} /><span>سجل التدقيق</span></button>
          </>}
        </nav>
        <div className="sidebar-bottom"><div className="privacy-note"><LockKeyhole size={16} /><p>ملفاتك محفوظة في مساحة خاصة ولا تظهر إلا للمخولين.</p></div>
          {session ? <button className="nav-link" onClick={signOut}><LogOut size={18} /><span>تسجيل الخروج</span></button> : <button className="nav-link" onClick={() => setShowLogin(true)}><LogOut size={18} /><span>دخول الموظفين</span></button>}
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="فتح القائمة"><Menu size={20} /></button><div className="breadcrumb"><span>بوابة ثانوية الخليج</span><ArrowLeft size={14} /><strong>{pageTitle}</strong></div><div className="top-actions">{session && <button className="icon-button" onClick={refresh} aria-label="تحديث البيانات" title="تحديث البيانات"><RefreshCw size={18} className={refreshing ? 'spin' : ''} /></button>}{session && <><button className={`header-shortcut ${page === 'tasks' ? 'active' : ''}`} onClick={() => setPage('tasks')} aria-label="قائمة المهام" title="قائمة المهام"><ClipboardList size={18} /><span>المهام</span>{unacknowledgedTaskCount > 0 && <em>{unacknowledgedTaskCount}</em>}</button><button className={`header-shortcut ${page === 'profile' ? 'active' : ''}`} onClick={() => setPage('profile')} aria-label="بياناتي" title="بياناتي"><UserRound size={18} /><span>بياناتي</span></button></>}{session ? <button className="profile-chip" onClick={() => setPage('profile')}><span className="avatar">{(profile?.full_name || loginId || 'م').slice(0, 1)}</span><span className="profile-meta"><strong>{profile?.full_name || 'حسابي'}</strong><small>{roleLabels[profile?.role] || 'مستخدم'}</small></span><ChevronDown size={15} /></button> : <button className="button button-primary button-small" onClick={() => setShowLogin(true)}>دخول الموظفين</button>}</div></header>

        <div className="content-wrap">
          {!supabaseConfigured && <div className="notice notice-warn"><AlertCircle size={18} /><span>الواجهة جاهزة، لكن متغيرات Supabase غير مضافة بعد ({getSupabaseConfigError()}). سجّل الدخول بعد إكمال إعداد الربط.</span></div>}
          {error && <div className="notice notice-error"><AlertCircle size={18} /><span>{error}</span><button onClick={() => setError('')} aria-label="إخفاء"><X size={16} /></button></div>}
          {notice && <div className="notice notice-success"><Check size={18} /><span>{notice}</span><button onClick={() => setNotice('')} aria-label="إخفاء"><X size={16} /></button></div>}
          {loading ? <div className="loading-state"><span className="loader" /> جارٍ التحقق من الجلسة…</div> : <>
            {!session && page === 'overview' && <PublicLanding announcements={announcements} onLogin={() => setShowLogin(true)} />}
            {page === 'overview' && session && <>
              <section className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> {isStaff ? 'مساحة المتابعة الإدارية' : 'بوابتك المهنية في مكان واحد'}</div><h1>{session ? `أهلًا ${profile?.full_name || 'بك'}` : 'مساحة واحدة لأعمالك التعليمية'}</h1><p>{isStaff ? 'تابع التسليمات والتكليفات وحسابات المعلمين من أدوات الإدارة.' : session ? 'تابع تسليماتك ومهامك القادمة بكل وضوح.' : 'سلّم أعمالك وتابع مراجعتها، وابقَ على اطلاع بالمهام والزيارات.'}</p></div><div className="welcome-actions">{isStaff ? <button className="button button-primary" onClick={() => setPage('admin')}><ShieldCheck size={17} /> فتح لوحة الإدارة</button> : session ? <button className="button button-primary" onClick={() => openSubmission()}><FilePlus2 size={17} /> تسليم عمل جديد</button> : <button className="button button-primary" onClick={() => setShowLogin(true)}>دخول الموظفين <ArrowLeft size={16} /></button>}</div></section>
              <section className="stats-grid" aria-label="ملخص التسليمات"><StatCard icon={FileText} label="إجمالي التسليمات" value={session ? submissions.length : '—'} tone="teal" /><StatCard icon={Clock3} label="بانتظار المراجعة" value={session ? pendingCount : '—'} tone="amber" /><StatCard icon={CheckCheck} label="أعمال معتمدة" value={session ? submissions.filter((item) => item.status === 'approved').length : '—'} tone="green" /><StatCard icon={CalendarDays} label="مهام قادمة" value={session ? tasks.filter((task) => task.is_active && (!task.due_at || new Date(task.due_at) >= new Date())).length : '—'} tone="blue" /></section>
              {session && !isStaff && <TeacherWeeklyTasks tasks={tasks} submissions={submissions} acknowledgements={taskAcknowledgements} userId={session.user.id} onOpenTasks={() => setPage('tasks')} onOpenTask={(task) => openSubmission({ taskId: task.id, serviceId: task.service_id, title: task.title })} onAcknowledge={async (taskId) => { const { error: ackError } = await supabase.from('task_acknowledgements').upsert({ task_id: taskId, user_id: session.user.id }, { onConflict: 'task_id,user_id' }); if (ackError) setError('تعذر تأكيد الاطلاع.'); else { setNotice('تم تأكيد الاطلاع على المهمة.'); await refresh(); } }} />}
              {!isStaff ? <section className="section-block"><div className="section-heading"><div><div className="eyebrow">ابدأ من هنا</div><h2>خدمات البوابة</h2></div><button className="text-button" onClick={() => setPage('services')}>عرض كل الخدمات <ArrowLeft size={15} /></button></div><div className="services-grid">{services.map((item) => { const serviceId = serviceOptions.find((service) => service.slug === item.slug)?.id; const latest = latestServiceSubmission[serviceId]; const statusLabel = item.slug === 'teaching-charter' ? (charterAcknowledgement ? 'تم الاطلاع' : currentCharter ? 'بانتظار الاطلاع' : 'لم تنشر نسخة') : latest ? (statusLabels[latest.status] || 'قيد المتابعة') : session ? 'لم يبدأ بعد' : ''; return <ServiceCard key={item.slug} service={item} statusLabel={statusLabel} onClick={() => session ? openTeacherService(item) : setShowLogin(true)} />; })}</div></section> : <section className="section-block"><div className="section-heading"><div><div className="eyebrow">إدارة البوابة</div><h2>اختصارات إدارية</h2></div></div><div className="admin-home-shortcuts"><button className="button button-primary" onClick={() => setPage('admin')}><ShieldCheck size={16} /> لوحة الإدارة</button><button className="button button-secondary" onClick={() => setPage('submissions')}><FileText size={16} /> مراجعة التسليمات</button><button className="button button-secondary" onClick={() => setPage('teachers')}><Users size={16} /> إدارة المعلمين</button><button className="button button-secondary" onClick={() => setPage('admin-reports')}><FileText size={16} /> تقارير المتابعة</button></div></section>}
              <section className="dashboard-columns"><div className="panel"><div className="panel-heading"><div><span className="eyebrow">آخر التحديثات</span><h2>التسليمات الأخيرة</h2></div><button className="icon-button" onClick={() => setPage('submissions')} aria-label="عرض التسليمات"><ArrowLeft size={17} /></button></div>{session ? <SubmissionList items={submissions.slice(0, 4)} onReview={reviewSubmission} isStaff={isStaff} /> : <EmptyState icon={LockKeyhole} title="سجّل دخولك لمتابعة أعمالك" body="ستظهر هنا حالة التسليمات وملاحظات المراجعة الخاصة بحسابك." action="دخول الموظفين" onClick={() => setShowLogin(true)} />}</div><div className="panel announcement-panel"><div className="panel-heading"><div><span className="eyebrow">إشعارات البوابة</span><h2>الإعلانات</h2></div><span className="soft-icon"><Bell size={17} /></span></div>{announcements.length ? announcements.slice(0, 4).map((item) => <article className="announcement-item" key={item.id}><span className="announcement-mark" /><div><h3>{item.title}</h3><p>{item.body}</p><small>{dateLabel(item.starts_at)}</small></div></article>) : <EmptyState icon={Bell} title="لا توجد إعلانات جديدة" body="ستظهر إعلانات الجهة هنا عند نشرها." />}</div></section>
            </>}
            {page === 'services' && (isStaff ? <PageSection title="أدوات الإدارة" subtitle="هذه المساحة مخصصة لمتابعة أعمال المعلمين، وليست لتسليم خدمات المعلم."><div className="admin-home-shortcuts"><button className="button button-primary" onClick={() => setPage('admin')}><ShieldCheck size={16} /> لوحة الإدارة</button><button className="button button-secondary" onClick={() => setPage('submissions')}><FileText size={16} /> صندوق المراجعة</button><button className="button button-secondary" onClick={() => setPage('tasks')}><ClipboardList size={16} /> إدارة التكليفات</button><button className="button button-secondary" onClick={() => setPage('teachers')}><Users size={16} /> إدارة المعلمين</button></div></PageSection> : <PageSection title="الخدمات" subtitle="اختر الخدمة المناسبة وقدّم عملك بخطوات واضحة."><div className="services-grid all-services">{services.map((item) => { const serviceId = serviceOptions.find((service) => service.slug === item.slug)?.id; const latest = latestServiceSubmission[serviceId]; const statusLabel = item.slug === 'teaching-charter' ? (charterAcknowledgement ? 'تم الاطلاع' : currentCharter ? 'بانتظار الاطلاع' : 'لم تنشر نسخة') : latest ? (statusLabels[latest.status] || 'قيد المتابعة') : session ? 'لم يبدأ بعد' : ''; return <ServiceCard key={item.slug} service={item} statusLabel={statusLabel} onClick={() => session ? openTeacherService(item) : setShowLogin(true)} />; })}</div></PageSection>)}
            {page === 'submissions' && <PageSection title={isStaff ? 'صندوق المراجعة' : 'تسليماتي'} subtitle={isStaff ? 'راجع الأعمال الجديدة والمعادة، وافتح بيانات المعلم والتكليف والمرفقات من القائمة.' : 'تتبّع حالة الأعمال وملاحظات الإدارة.'}>
              {isStaff ? <SubmissionFilters filters={submissionFilters} onChange={changeSubmissionFilter} onReset={resetSubmissionFilters} teachers={teachers} services={serviceOptions} resultCount={visibleSubmissions.length} totalCount={adminSummary?.totalSubmissions ?? submissions.length} onExport={exportAdminReport} onPrint={() => window.print()} exporting={reportExporting} /> : <div className="toolbar"><label className="search-field"><Search size={17} /><input placeholder="ابحث في تسليماتك" value={search} onChange={(event) => setSearch(event.target.value)} /></label>{session && <button className="button button-primary" onClick={() => openSubmission()}><FilePlus2 size={17} /> تسليم عمل جديد</button>}</div>}
              {session ? <>
                <div className="panel table-panel"><ReviewQueue items={visibleSubmissions} filesBySubmission={filesBySubmission} teacherNames={teacherNames} teacherProfiles={teacherProfiles} tasks={tasks} versionGroups={versionGroups} serviceNames={serviceNames} taskNames={taskNames} reviewHistoryBySubmission={reviewHistoryBySubmission} latestRevisionByParent={latestRevisionByParent} onReview={reviewSubmission} onResubmit={(item) => openSubmission({ revisionOf: item.id, taskId: item.task_id, serviceId: item.service_id, title: item.title, formData: item.form_data || {} })} isStaff={isStaff} /></div>
                {isStaff && <div className="admin-print-report"><h1>تقرير تسليمات المعلمين</h1><p>عدد النتائج: {visibleSubmissions.length} · تاريخ إعداد التقرير: {dateLabel(new Date().toISOString())}</p><table><thead><tr><th>المعلم</th><th>رقم الدخول</th><th>التخصص</th><th>الفئة / الخدمة</th><th>التسليم</th><th>الحالة</th><th>تاريخ الإرسال</th><th>ملاحظة الإدارة</th></tr></thead><tbody>{visibleSubmissions.map((item) => <tr key={item.id}><td>{teacherNames[item.teacher_id] || 'معلم'}</td><td dir="ltr">{teacherLoginIds[item.teacher_id] || ''}</td><td>{teachers.find((teacher) => teacher.id === item.teacher_id)?.subject || ''}</td><td>{serviceNames[item.service_id] || ''}</td><td>{item.title}</td><td>{statusLabels[item.status] || item.status}</td><td>{dateLabel(item.submitted_at || item.created_at)}</td><td>{item.review_note || ''}</td></tr>)}</tbody></table></div>}
              </> : <EmptyState icon={LockKeyhole} title="تحتاج إلى تسجيل الدخول" body="سجّل الدخول بحسابك المؤسسي لعرض التسليمات." action="دخول الموظفين" onClick={() => setShowLogin(true)} />}
            </PageSection>}
            {page === 'tasks' && <PageSection title={isStaff ? 'إدارة التكليفات' : 'المهام الأسبوعية'} subtitle={isStaff ? 'أنشئ التكليفات وحدد المعلمين والمواعيد وتابع التسليمات.' : 'مهام الأسبوع الحالي وسجل التكليفات السابقة الخاصة بحسابك.'}>{session ? isStaff ? <AdminTasks tasks={tasks} teachers={teachers.filter((teacher) => teacher.is_active)} services={serviceOptions} assignees={taskAssignees} acknowledgements={taskAcknowledgements} submissions={submissions} busy={taskBusy} initialFilter={adminTaskFilter} onCreateTask={createTask} onSetActive={setTaskActive} /> : <TeacherTasksView tasks={tasks} submissions={submissions} acknowledgements={taskAcknowledgements} userId={session.user.id} serviceNames={serviceNames} onOpenTask={(task) => openSubmission({ taskId: task.id, serviceId: task.service_id, title: task.title })} onAcknowledge={async (taskId) => { const { error: ackError } = await supabase.from('task_acknowledgements').upsert({ task_id: taskId, user_id: session.user.id }, { onConflict: 'task_id,user_id' }); if (ackError) setError('تعذر تأكيد الاطلاع.'); else { setNotice('تم تأكيد الاطلاع على المهمة.'); await refresh(); } }} /> : <LoginPrompt onClick={() => setShowLogin(true)} />}</PageSection>}
            {page === 'visits' && <PageSection title="الزيارات الفنية" subtitle={isStaff ? 'أنشئ موعدًا لمعلم محدد، ثم أضف التغذية الراجعة بعد قبول الزيارة.' : 'راجع هدف الزيارة وأرسل قبولك أو اعتذارك عن الموعد.'}>{session ? profile?.role === 'admin' || profile?.role === 'teacher' ? <VisitWorkflow isAdmin={isStaff} visits={visits} teachers={teachers} teacherNames={teacherNames} busy={visitBusy} onCreate={createTechnicalVisit} onRespond={respondToTechnicalVisit} onFeedback={addTechnicalVisitFeedback} /> : <EmptyState icon={ShieldCheck} title="الزيارات متاحة للمعلمين والإدارة" body="هذا الحساب لا يملك دورًا مسموحًا بعرض الزيارات." /> : <LoginPrompt onClick={() => setShowLogin(true)} />}</PageSection>}
            {page === 'admin' && <PageSection title="لوحة الإدارة" subtitle="مؤشرات الأعمال ومواعيدها وسجل أحدث الإجراءات.">{profile?.role === 'admin' && profile.is_active ? <><AdminDashboard summary={adminSummary} activities={recentActivity} actorNames={reviewerNames} entityNames={adminEntityNames} onOpenSubmissions={(status) => { setSubmissionFilters({ ...submissionFilters, status }); setPage('submissions'); }} onOpenTasks={() => { setAdminTaskFilter('overdue'); setPage('tasks'); }} onRefresh={refresh} refreshing={refreshing} /><AdminAnnouncements userId={session.user.id} /><section className="panel admin-recent-panel"><div className="panel-heading"><div><span className="eyebrow">الأعمال الحديثة</span><h2>آخر التسليمات</h2><p>عاين المرفق أو أرسل قرار المراجعة وملاحظته من هنا.</p></div><button className="text-button" onClick={() => setPage('submissions')}>عرض سجل التسليمات <ArrowLeft size={15} /></button></div><ReviewQueue items={submissions.filter((item) => item.status !== 'draft').slice(0, 5)} filesBySubmission={filesBySubmission} fileLoadError={submissionFilesUnavailable} teacherNames={teacherNames} teacherProfiles={teacherProfiles} tasks={tasks} versionGroups={versionGroups} serviceNames={serviceNames} taskNames={taskNames} reviewHistoryBySubmission={reviewHistoryBySubmission} latestRevisionByParent={latestRevisionByParent} isStaff={isStaff} onReview={reviewSubmission} compact /></section></> : <EmptyState icon={ShieldCheck} title="هذه الصفحة للإدارة" body="يلزم حساب إدارة نشط للوصول إلى المؤشرات." />}</PageSection>}
            {page === 'teachers' && (profile?.role === 'admin' && profile.is_active ? <TeacherAdmin teachers={teachers} loading={refreshing} creating={creatingTeacher} updating={updatingTeacher} archivingId={archivingTeacherId} credentials={teacherCredentials} onCreate={createTeacher} onUpdate={updateTeacher} onSetActive={setTeacherActive} onDismissCredentials={() => setTeacherCredentials(null)} /> : <PageSection title="إدارة المعلمين" subtitle="إدارة الحسابات متاحة للمدير النشط فقط."><EmptyState icon={ShieldCheck} title="غير مصرح" body="يلزم حساب إدارة نشط للوصول إلى سجل المعلمين." /></PageSection>)}
            {page === 'teacher-follow-up' && <PageSection title="ملف متابعة المعلم" subtitle="بيانات المعلم وتسليماته والتزاماته في مكان واحد.">{profile?.role === 'admin' && profile.is_active ? <TeacherFollowUp teachers={teachers} tasks={tasks} assignees={taskAssignees} submissions={submissions} services={serviceOptions} onOpenSubmission={(item) => { setSubmissionFilters({ ...submissionFilters, teacherId: item.teacher_id }); setPage('submissions'); }} /> : <EmptyState icon={ShieldCheck} title="غير مصرح" body="يلزم حساب إدارة نشط." />}</PageSection>}
            {page === 'admin-reports' && <PageSection title="تقارير المتابعة" subtitle="ملخص الإنجاز والتأخر حسب المعلم والخدمة وفترة الموعد.">{profile?.role === 'admin' && profile.is_active ? <AdminReports teachers={teachers} tasks={tasks} assignees={taskAssignees} submissions={submissions} services={serviceOptions} /> : <EmptyState icon={ShieldCheck} title="غير مصرح" body="يلزم حساب إدارة نشط." />}</PageSection>}
            {page === 'audit-log' && <PageSection title="سجل التدقيق" subtitle="سجل زمني للإجراءات الإدارية المسجلة في قاعدة البيانات.">{profile?.role === 'admin' && profile.is_active ? <AdminAuditLog actorNames={reviewerNames} entityNames={adminEntityNames} /> : <EmptyState icon={ShieldCheck} title="غير مصرح" body="يلزم حساب إدارة نشط." />}</PageSection>}
            {page === 'profile' && <PageSection title="بياناتي" subtitle="بيانات حسابك وصلاحياته.">{session ? <div className="panel profile-panel"><div className="profile-large">{(profile?.full_name || loginId || 'م').slice(0, 1)}</div><div><span className="eyebrow">الحساب الحالي</span><h2>{profile?.full_name || 'الاسم غير مسجل'}</h2><p dir="ltr">رقم الدخول: {loginId || 'غير مسجل'}</p><div className="profile-tags"><span>{roleLabels[profile?.role] || 'غير محدد'}</span>{profile?.subject && <span>{profile.subject}</span>}{profile?.department && <span>{profile.department}</span>}</div></div><button className="button button-secondary" onClick={signOut}><LogOut size={16} /> تسجيل الخروج</button></div> : <LoginPrompt onClick={() => setShowLogin(true)} />}</PageSection>}
            {page === 'community-log' && <PageSection title="سجل اجتماعات مجتمعات التعلم المهنية" subtitle="راجع لقاءاتك وتقاريرها وحالة المراجعة، وسجّل اطلاعك على كل تقرير.">{session && profile?.role === 'teacher' ? <><div className="community-log-toolbar"><p>تظهر هنا تقاريرك المرسلة فقط، مرتبة من الأحدث حسب تاريخ اللقاء، مع تفاصيل الأهداف والقرارات والأثر.</p><button className="button button-primary" onClick={() => { const service = serviceOptions.find((item) => item.slug === 'learning-communities'); if (!service) return setError('خدمة مجتمعات التعلم غير متاحة حاليًا.'); openSubmission({ serviceId: service.id, serviceSlug: service.slug, serviceTitle: service.title }); }}><FilePlus2 size={17} /> تسجيل اجتماع جديد</button></div>{communityLogLoadFailed ? <EmptyState icon={AlertCircle} title="تعذر تحميل سجل الاجتماعات" body="حدث خطأ أثناء جلب السجل؛ استخدم زر التحديث وحاول مرة أخرى." /> : communityMeetings.length ? <div className="panel table-panel"><ReviewQueue items={communityMeetings} filesBySubmission={communityFilesBySubmission} serviceNames={serviceNames} communityAcknowledgements={communityAcknowledgements} acknowledgementLoadError={communityAcknowledgementLoadFailed} fileLoadError={communityFilesUnavailable} onAcknowledge={acknowledgeCommunityReport} acknowledgingId={acknowledgingCommunityId} communityLog isStaff={false} /></div> : <EmptyState icon={Users} title="لا توجد تقارير اجتماعات مرسلة" body="عند إرسال تقرير مجتمع التعلم سيظهر هنا سجل اللقاء ومرفقه وحالة الاطلاع." action="تسجيل اجتماع جديد" onClick={() => { const service = serviceOptions.find((item) => item.slug === 'learning-communities'); if (!service) return setError('خدمة مجتمعات التعلم غير متاحة حاليًا.'); openSubmission({ serviceId: service.id, serviceSlug: service.slug, serviceTitle: service.title }); }} />}</> : session ? <EmptyState icon={ShieldCheck} title="سجل المعلم" body="هذه الصفحة مخصصة لحسابات المعلمين." /> : <LoginPrompt onClick={() => setShowLogin(true)} />}</PageSection>}
            {page === 'charter' && <PageSection title="ميثاق أخلاقيات مهنة التعليم" subtitle="اقرأ النسخة المنشورة وسجّل اطلاعك عليها.">{!session ? <LoginPrompt onClick={() => setShowLogin(true)} /> : currentCharter ? <div className="charter-layout"><article className="panel charter-content"><div className="panel-heading"><div><span className="eyebrow">{currentCharter.version ? `النسخة ${currentCharter.version}` : 'النسخة الحالية'}</span><h2>{currentCharter.title || 'ميثاق أخلاقيات مهنة التعليم'}</h2></div><FileText size={19} /></div><div className="charter-text">{currentCharter.content}</div></article><aside className="panel charter-ack"><span className={`charter-status ${charterAcknowledgement ? 'acknowledged' : ''}`}>{charterAcknowledgement ? 'تم الاطلاع' : 'بانتظار الاطلاع'}</span>{charterAcknowledgement ? <p>سُجّل اطلاعك على النسخة الحالية بتاريخ {dateLabel(charterAcknowledgement.acknowledged_at)}.</p> : <><p>بعد قراءة محتوى الميثاق، أكد اطلاعك لتسجيل التاريخ على هذه النسخة.</p><button className="button button-primary full-width" onClick={acknowledgeCharter}><Check size={16} /> أؤكد الاطلاع</button></>}</aside></div> : <div className="panel"><EmptyState icon={FileText} title="لم تُنشر نسخة من الميثاق بعد" body="ستظهر النسخة هنا عندما تنشرها الإدارة." /></div>}</PageSection>}
          </>}
          <footer className="page-footer"><span>بوابة ثانوية الخليج</span><span>مساحة مهنية آمنة ومنظمة</span></footer>
        </div>
      </main>
      {showLogin && <Modal title="دخول الموظفين" onClose={() => setShowLogin(false)}><p className="modal-intro">استخدم رقم الدخول وكلمة المرور اللذين زودتك بهما الإدارة.</p><form className="form-stack" onSubmit={signIn}><label>رقم الدخول (10 أرقام)<input name="login_id" type="text" inputMode="numeric" pattern="[0-9]{10}" minLength="10" maxLength="10" autoComplete="username" placeholder="أدخل رقم الدخول" dir="ltr" required /></label><label>كلمة المرور<input name="password" type="password" autoComplete="current-password" required /></label><button className="button button-primary full-width" type="submit" disabled={!supabaseConfigured}>تسجيل الدخول</button></form><div className="modal-footnote"><LockKeyhole size={15} /> التسجيل متاح من الإدارة فقط. لاستعادة كلمة المرور، تواصل مع الإدارة.</div></Modal>}
      {reviewDialog && <Modal title={reviewDialog.status === 'approved' ? 'اعتماد التسليم' : reviewDialog.status === 'rejected' ? 'رفض التسليم' : 'إعادة التسليم للتعديل'} onClose={() => setReviewDialog(null)}><p className="modal-intro">{reviewDialog.status === 'approved' ? 'يمكنك إضافة ملاحظة اختيارية للمعلم.' : reviewDialog.status === 'rejected' ? 'اكتب سبب الرفض؛ سيظهر للمعلم مع حالة التسليم.' : 'اكتب التعديلات المطلوبة ليتمكن المعلم من إعادة التسليم.'}</p><form className="form-stack review-note-form" onSubmit={submitReview}><label>ملاحظة المراجعة<textarea autoFocus rows="4" maxLength="1000" value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} required={reviewDialog.status !== 'approved'} placeholder={reviewDialog.status === 'approved' ? 'ملاحظة اختيارية' : 'اكتب توضيحًا مختصرًا'} /></label><div className="review-dialog-actions"><button type="button" className="button button-secondary" onClick={() => setReviewDialog(null)}>إلغاء</button><button className="button button-primary" type="submit" disabled={reviewing}>{reviewing ? 'جارٍ الحفظ…' : reviewDialog.status === 'approved' ? 'تأكيد الاعتماد' : reviewDialog.status === 'rejected' ? 'تأكيد الرفض' : 'إرسال طلب التعديل'}</button></div></form></Modal>}
      {showSubmission && <Modal title={submissionContext?.serviceTitle ? `تسليم: ${submissionContext.serviceTitle}` : submissionContext?.revisionOf ? 'إعادة التسليم بعد التعديل' : 'تسليم عمل جديد'} onClose={closeSubmission}><p className="modal-intro">أكمل حقول الخدمة وأرفق الشواهد المطلوبة. تُحفظ البيانات والمرفقات في مساحة خاصة مرتبطة بحسابك.</p>{submissionContext?.serviceSlug === 'curriculum-plans' && <div className="teacher-plan-counter">الخطط المسجلة: <strong>{curriculumPlanCount} / 3</strong> · يُحفظ كل تسليم كسجل مستقل.{curriculumPlanCount >= 3 && !submissionContext?.revisionOf && <p>اكتمل الحد الأقصى. استخدم إعادة التسليم من سجل طلب التعديل أو تواصل مع الإدارة.</p>}</div>}{serviceHistory.length > 0 && <section className="teacher-existing-submissions"><strong>سجل الخدمة السابق</strong>{serviceHistory.map((item) => <div key={item.id}><span><b>{item.title || 'تسليم سابق'}</b><small>{dateLabel(item.submitted_at || item.created_at)} · {(filesBySubmission[item.id] || []).length} مرفق</small></span><StatusBadge status={item.status} /></div>)}</section>}<form className="form-stack teacher-submission-form" onSubmit={createSubmission}><label>عنوان العمل<input name="title" placeholder="اكتب عنوانًا واضحًا" defaultValue={submissionContext?.title || ''} required maxLength="160" /></label><TeacherServiceFields serviceOptions={serviceOptions.filter((service) => service.slug !== 'teaching-charter')} selectedServiceId={submissionContext?.serviceId || ''} serviceSlug={submissionContext?.serviceSlug || ''} onServiceChange={(serviceId) => { const selected = serviceOptions.find((service) => service.id === serviceId); setSubmissionContext((current) => ({ ...current, serviceId, serviceSlug: selected?.slug || '', serviceTitle: selected?.title || '' })); }} initialData={submissionContext?.formData || { description: submissionContext?.description || '' }} /><label>ملاحظات إضافية (اختياري)<textarea name="description" rows="3" maxLength="1000" defaultValue={submissionContext?.formData?.description || submissionContext?.description || ''} placeholder="أي توضيح إضافي للمراجع" /></label><button className="button button-primary full-width" type="submit" disabled={submissionBusy || !serviceOptions.length || (submissionContext?.serviceSlug === 'curriculum-plans' && curriculumPlanCount >= 3 && !submissionContext?.revisionOf)}><FilePlus2 size={17} /> {submissionBusy ? 'جارٍ رفع العمل…' : 'إرسال للمراجعة'}</button></form><div className="modal-footnote"><LockKeyhole size={15} /> الملفات خاصة، وحدود الحجم والنوع مطبقة قبل الرفع. عند طلب تعديل، تبقى النسخة السابقة محفوظة.</div></Modal>}
    </div>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('تعذر العثور على عنصر #root لعرض التطبيق.');
createRoot(rootElement).render(<App />);

function StatCard({ icon: Icon, label, value, tone }) { return <article className="stat-card"><span className={`stat-icon ${tone}`}><Icon size={19} /></span><div><span>{label}</span><strong>{value}</strong></div><span className="stat-spark" aria-hidden="true" /></article>; }
function AdminCheck({ complete, title, detail }) { return <div className="admin-check-row"><span className={complete ? 'admin-check-mark complete' : 'admin-check-mark'}>{complete ? <Check size={14} /> : <Clock3 size={14} />}</span><div><strong>{title}</strong><small>{detail}</small></div></div>; }
function ServiceCard({ service, onClick, statusLabel = '' }) { const Icon = service.icon; return <button className="service-card" onClick={onClick}><span className={`service-icon ${service.color}`}><Icon size={21} /></span><span className="service-copy"><strong>{service.title}</strong><small>{service.description}</small>{statusLabel && <em className="service-status-label">{statusLabel}</em>}</span><ArrowLeft className="service-arrow" size={16} /></button>; }
function PageSection({ title, subtitle, children }) { return <section className="page-section"><div className="page-title-row"><div><div className="eyebrow">بوابة ثانوية الخليج</div><h1>{title}</h1><p>{subtitle}</p></div></div>{children}</section>; }
function EmptyState({ icon: Icon, title, body, action, onClick }) { return <div className="empty-state"><span><Icon size={20} /></span><h3>{title}</h3><p>{body}</p>{action && <button className="button button-secondary" onClick={onClick}>{action}</button>}</div>; }
function LoginPrompt({ onClick }) { return <div className="panel"><EmptyState icon={LockKeyhole} title="سجّل الدخول للمتابعة" body="المحتوى والملفات مرتبطان بحسابك وصلاحياتك." action="دخول الموظفين" onClick={onClick} /></div>; }
function SubmissionList({ items, onReview, isStaff }) { if (!items.length) return <EmptyState icon={FileText} title="لا توجد تسليمات بعد" body="ابدأ بتسليم عملك الأول، وستظهر حالته هنا." />; return <div className="recent-list">{items.map((item) => <article className="recent-item" key={item.id}><span className="recent-file"><FileText size={17} /></span><div className="recent-copy"><strong>{item.title}</strong><small>{dateLabel(item.submitted_at || item.created_at)}</small></div><StatusBadge status={item.status} />{isStaff && ['submitted', 'in_review'].includes(item.status) && <button className="icon-button" onClick={() => onReview(item.id, 'approved')} title="اعتماد" aria-label="اعتماد"><Check size={16} /></button>}</article>)}</div>; }
function SubmissionTable({ items, onReview, isStaff }) { if (!items.length) return <EmptyState icon={FileText} title="لا توجد نتائج" body="عندما توجد أعمال مرسلة ستظهر في هذا السجل." />; return <div className="responsive-table"><table><thead><tr><th>العمل</th><th>الحالة</th><th>تاريخ الإرسال</th><th>ملاحظات</th>{isStaff && <th>الإجراء</th>}</tr></thead><tbody>{items.map((item) => <tr key={item.id}><td><div className="table-title"><span className="recent-file"><FileText size={16} /></span><strong>{item.title}</strong></div></td><td><StatusBadge status={item.status} /></td><td>{dateLabel(item.submitted_at || item.created_at)}</td><td className="table-note">{item.review_note || '—'}</td>{isStaff && <td><div className="row-actions"><button className="mini-action approve" onClick={() => onReview(item.id, 'approved')} title="اعتماد">اعتماد</button><button className="mini-action revise" onClick={() => onReview(item.id, 'needs_revision')} title="طلب تعديل">طلب تعديل</button></div></td>}</tr>)}</tbody></table></div>; }
function StatusBadge({ status }) { return <span className={`status-badge status-${status || 'draft'}`}><span />{statusLabels[status] || statusLabels.draft}</span>; }
function Modal({ title, onClose, children }) { return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal-card" role="dialog" aria-modal="true" aria-label={title}><header className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="إغلاق"><X size={18} /></button></header>{children}</section></div>; }

export default App;

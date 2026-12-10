import { useCallback, useEffect, useState } from 'react';
import { Bell, CalendarClock, Pause, Play, Plus, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';

function localDateTimeValue(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function dateTimeLabel(value) {
  if (!value) return 'بلا تاريخ انتهاء';
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function statusFor(item) {
  if (!item.is_published) return { label: 'مسودة / متوقف', className: 'paused' };
  const now = Date.now();
  if (new Date(item.starts_at).getTime() > now) return { label: 'مجدول', className: 'scheduled' };
  if (item.ends_at && new Date(item.ends_at).getTime() <= now) return { label: 'انتهى', className: 'ended' };
  return { label: 'منشور', className: 'published' };
}

export default function AdminAnnouncements({ userId }) {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAnnouncements = useCallback(async () => {
    if (!supabase) {
      setError('تعذر الاتصال بقاعدة البيانات.');
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from('announcements')
      .select('id,title,body,starts_at,ends_at,is_published,created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    setLoading(false);
    if (loadError) {
      setError('تعذر تحميل الإعلانات. تحقق من صلاحية الإدارة وسياسات الإعلانات في Supabase.');
      return;
    }
    setAnnouncements(data || []);
    setError('');
  }, []);

  useEffect(() => { loadAnnouncements(); }, [loadAnnouncements]);

  async function createAnnouncement(event) {
    event.preventDefault();
    if (!userId) {
      setError('تعذر تحديد حساب المدير الذي سينشئ الإعلان.');
      return;
    }
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const title = String(form.get('title') || '').trim();
    const body = String(form.get('body') || '').trim();
    const isPublished = form.get('is_published') === 'on';
    if (!title || !body) {
      setError('أدخل عنوانًا ونصًا غير فارغين للإعلان.');
      return;
    }
    const startsAt = new Date(String(form.get('starts_at') || ''));
    const endsAtValue = String(form.get('ends_at') || '').trim();
    const endsAt = endsAtValue ? new Date(endsAtValue) : null;
    if (Number.isNaN(startsAt.getTime())) {
      setError('أدخل موعدًا صحيحًا لبدء الإعلان.');
      return;
    }
    if (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt)) {
      setError('يجب أن يكون موعد انتهاء الإعلان بعد موعد بدايته.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    const { error: insertError } = await supabase.from('announcements').insert({
      title,
      body,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt?.toISOString() || null,
      is_published: isPublished,
      created_by: userId,
    });
    setSaving(false);
    if (insertError) {
      setError('تعذر حفظ الإعلان. تحقق من صلاحية الإدارة واتصال Supabase.');
      return;
    }
    formElement.reset();
    setNotice(isPublished ? 'حُفظ الإعلان منشورًا؛ سيظهر للمعلمين والزوار بعد موعد بدايته وحتى موعد انتهائه.' : 'حُفظ الإعلان كمسودة؛ لن يظهر للمعلمين أو الزوار حتى نشره.');
    await loadAnnouncements();
  }

  async function togglePublished(item) {
    setUpdatingId(item.id);
    setError('');
    setNotice('');
    const { error: updateError } = await supabase.from('announcements')
      .update({ is_published: !item.is_published })
      .eq('id', item.id);
    setUpdatingId('');
    if (updateError) {
      setError('تعذر تحديث حالة الإعلان.');
      return;
    }
    setNotice(item.is_published ? 'تم إيقاف نشر الإعلان مع الاحتفاظ بسجله.' : 'تم تفعيل نشر الإعلان.');
    await loadAnnouncements();
  }

  return <section className="panel admin-announcements-panel">
    <div className="panel-heading">
      <div><span className="eyebrow">التواصل مع المعلمين</span><h2>إدارة الإعلانات</h2><p>أضف إعلانًا، أو حدد موعد ظهوره، ويمكنك إيقاف نشره مع الاحتفاظ بسجله.</p></div>
      <span className="soft-icon"><Bell size={17} /></span>
    </div>

    {error && <div className="admin-announcement-message error" role="alert">{error}</div>}
    {notice && <div className="admin-announcement-message success" role="status">{notice}</div>}

    <form className="admin-announcement-form" onSubmit={createAnnouncement}>
      <label>عنوان الإعلان<input name="title" required maxLength="160" placeholder="مثال: موعد تسليم الخطط الدراسية" /></label>
      <label>يبدأ الظهور<input name="starts_at" type="datetime-local" required defaultValue={localDateTimeValue()} /></label>
      <label className="wide">نص الإعلان<textarea name="body" required rows="3" maxLength="3000" placeholder="اكتب تفاصيل الإعلان للمعلمين" /></label>
      <label>ينتهي الإعلان (اختياري)<input name="ends_at" type="datetime-local" /></label>
      <label className="admin-announcement-publish"><input type="checkbox" name="is_published" defaultChecked /><span><strong>نشر الإعلان</strong><small>أزل العلامة لحفظه كمسودة</small></span></label>
      <div className="admin-announcement-submit"><small>الإعلانات المنتهية أو غير المنشورة لا تظهر للمعلمين.</small><button className="button button-primary" type="submit" disabled={saving}><Plus size={16} />{saving ? 'جارٍ الحفظ…' : 'حفظ الإعلان'}</button></div>
    </form>

    <div className="admin-announcements-list-heading"><h3>الإعلانات المحفوظة</h3><button className="button button-secondary button-small" type="button" onClick={loadAnnouncements} disabled={loading}><RefreshCw size={14} className={loading ? 'spin' : ''} /> تحديث</button></div>
    {loading ? <div className="admin-announcements-empty">جارٍ تحميل الإعلانات…</div> : announcements.length ? <div className="admin-announcements-list">{announcements.map((item) => {
      const status = statusFor(item);
      return <article className="admin-announcement-row" key={item.id}>
        <div className="admin-announcement-copy"><div className="admin-announcement-title"><h4>{item.title}</h4><span className={`admin-announcement-status ${status.className}`}>{status.label}</span></div><p>{item.body}</p><small><CalendarClock size={13} /> يبدأ: {dateTimeLabel(item.starts_at)} · ينتهي: {dateTimeLabel(item.ends_at)}</small></div>
        <button className="button button-secondary button-small" type="button" disabled={updatingId === item.id} onClick={() => togglePublished(item)}>{item.is_published ? <Pause size={14} /> : <Play size={14} />}{updatingId === item.id ? 'جارٍ التحديث…' : item.is_published ? 'إيقاف النشر' : 'نشر'}</button>
      </article>;
    })}</div> : <div className="admin-announcements-empty"><Bell size={19} /><strong>لا توجد إعلانات بعد</strong><span>استخدم النموذج أعلاه لإضافة أول إعلان.</span></div>}
  </section>;
}

import { Bell, LockKeyhole, LogIn, Megaphone } from 'lucide-react';

function dateLabel(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(value));
}

export default function PublicLanding({ announcements = [], onLogin }) {
  return <main className="public-landing" dir="rtl">
    <section className="public-hero">
      <img className="public-hero-logo" src={`${import.meta.env.BASE_URL}schoolportal-logo.svg`} alt="" width="66" height="66" />
      <span className="public-eyebrow">بوابة التعليم والمتابعة</span>
      <h1>بوابة ثانوية الخليج</h1>
      <p>منصة المدرسة لتسليم أعمال المعلمين ومتابعتها، والاطلاع على الإعلانات والمستجدات.</p>
      <button className="button button-primary public-login-button" onClick={onLogin}><LogIn size={17} /> دخول الموظفين</button>
      <small className="public-login-help"><LockKeyhole size={13} /> بيانات الدخول من إدارة المدرسة</small>
    </section>

    <section className="public-announcements" aria-labelledby="public-announcements-title">
      <div className="public-announcements-heading"><span className="public-announcements-icon"><Megaphone size={19} /></span><div><span className="public-eyebrow">آخر المستجدات</span><h2 id="public-announcements-title">إعلانات المدرسة</h2></div></div>
      {announcements.length ? <div className="public-announcement-list">{announcements.map((announcement) => <article className="public-announcement" key={announcement.id}>
        <div className="public-announcement-title"><Bell size={16} /><h3>{announcement.title}</h3></div>
        <p>{announcement.body}</p>
        <time dateTime={announcement.starts_at}>{dateLabel(announcement.starts_at)}</time>
      </article>)}</div> : <div className="public-announcements-empty"><Bell size={18} /><p>لا توجد إعلانات منشورة حاليًا.</p></div>}
    </section>
    <footer className="public-footer"><span>بوابة ثانوية الخليج</span><span>تواصل مع إدارة المدرسة للمساعدة</span></footer>
  </main>;
}

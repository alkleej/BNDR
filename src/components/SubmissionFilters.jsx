import { FileDown, Printer, RotateCcw, Search } from 'lucide-react';

const statuses = [
  ['pending', 'بانتظار إجراء المراجعة'],
  ['submitted', 'بانتظار المراجعة'],
  ['in_review', 'قيد المراجعة'],
  ['approved', 'معتمد'],
  ['needs_revision', 'مطلوب تعديل'],
  ['rejected', 'مرفوض'],
  ['draft', 'مسودة'],
];

export default function SubmissionFilters({
  filters, onChange, onReset, teachers = [], services = [], resultCount = 0, totalCount = 0,
  onExport, onPrint, exporting = false,
}) {
  return <section className="admin-submission-tools no-print" aria-label="بحث وفلاتر التسليمات">
    <div className="admin-filter-grid">
      <label className="search-field admin-filter-search"><Search size={17} /><input value={filters.search} onChange={(event) => onChange('search', event.target.value)} placeholder="العنوان أو المعلم أو رقم الدخول" /></label>
      <label>حالة التسليم<select value={filters.status} onChange={(event) => onChange('status', event.target.value)}><option value="all">كل الحالات</option>{statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>الفئة / الخدمة<select value={filters.serviceId} onChange={(event) => onChange('serviceId', event.target.value)}><option value="all">كل الخدمات</option>{services.map((service) => <option key={service.id} value={service.id}>{service.title}</option>)}</select></label>
      <label>المعلم<select value={filters.teacherId} onChange={(event) => onChange('teacherId', event.target.value)}><option value="all">كل المعلمين</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name || 'معلم'}{teacher.login_id ? ` · ${teacher.login_id}` : ''}</option>)}</select></label>
      <label>من تاريخ<input type="date" value={filters.from} onChange={(event) => onChange('from', event.target.value)} /></label>
      <label>إلى تاريخ<input type="date" value={filters.to} onChange={(event) => onChange('to', event.target.value)} /></label>
    </div>
    <div className="admin-filter-footer">
      <span>يعرض {resultCount} من {totalCount} تسليم</span>
      <div className="admin-filter-actions">
        <button type="button" className="button button-secondary button-small" onClick={onReset}><RotateCcw size={14} /> مسح الفلاتر</button>
        <button type="button" className="button button-secondary button-small" onClick={onPrint}><Printer size={14} /> طباعة / PDF</button>
        <button type="button" className="button button-primary button-small" onClick={onExport} disabled={exporting}><FileDown size={14} />{exporting ? 'جارٍ تجهيز التقرير…' : 'تصدير CSV'}</button>
      </div>
    </div>
  </section>;
}

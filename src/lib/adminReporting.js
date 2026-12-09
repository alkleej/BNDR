export function filterSubmissions(items, filters, lookups = {}) {
  const { teacherNames = {}, teacherLoginIds = {}, serviceNames = {}, taskNames = {}, statusLabels = {} } = lookups;
  const search = String(filters.search || '').trim().toLocaleLowerCase('ar');
  const from = filters.from ? new Date(`${filters.from}T00:00:00`) : null;
  const to = filters.to ? new Date(`${filters.to}T23:59:59.999`) : null;

  return items.filter((item) => {
    if (filters.status === 'pending' && !['submitted', 'in_review'].includes(item.status)) return false;
    if (filters.status !== 'all' && filters.status !== 'pending' && item.status !== filters.status) return false;
    if (filters.serviceId !== 'all' && item.service_id !== filters.serviceId) return false;
    if (filters.teacherId !== 'all' && item.teacher_id !== filters.teacherId) return false;
    const timestamp = item.submitted_at || item.created_at;
    const date = timestamp ? new Date(timestamp) : null;
    if (from && (!date || date < from)) return false;
    if (to && (!date || date > to)) return false;
    if (!search) return true;
    const haystack = [
      item.title,
      statusLabels[item.status],
      teacherNames[item.teacher_id],
      teacherLoginIds[item.teacher_id],
      serviceNames[item.service_id],
      taskNames[item.task_id],
      item.review_note,
    ].filter(Boolean).join(' ').toLocaleLowerCase('ar');
    return haystack.includes(search);
  });
}

function csvCell(value) {
  let text = value == null ? '' : String(value);
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function makeSubmissionsCsv(rows) {
  const headers = ['اسم المعلم', 'رقم الدخول', 'التخصص', 'الفئة / الخدمة', 'عنوان التسليم', 'التكليف المرتبط', 'الحالة', 'تاريخ الإرسال', 'ملاحظة المراجعة'];
  const body = rows.map((row) => [
    row.teacher_name,
    row.login_id,
    row.subject,
    row.service_title,
    row.title,
    row.task_title,
    row.status_label,
    row.submitted_at,
    row.review_note,
  ]);
  return `\uFEFF${[headers, ...body].map((line) => line.map(csvCell).join(',')).join('\r\n')}`;
}

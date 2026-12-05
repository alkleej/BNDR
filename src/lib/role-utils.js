export const STAFF_ROLES = new Set(['admin', 'supervisor']);

export function canReview(profile) {
  return Boolean(profile?.is_active && STAFF_ROLES.has(profile.role));
}

export function roleLabel(role) {
  return ({ teacher: 'معلم', supervisor: 'مشرف', admin: 'إدارة' })[role] || 'غير محدد';
}

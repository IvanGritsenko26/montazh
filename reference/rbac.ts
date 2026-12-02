// RBAC по спеке: director | accountant | supplier | installer | foreman.
// Фаза 1: активные роли в UI — director и foreman (deliverables фазы 1).
// Остальные роли существуют в системе (могут войти и смотреть read-only),
// их функционал появляется в фазах 2–4.

export type Role = 'director' | 'accountant' | 'supplier' | 'installer' | 'foreman'

export const ROLE_LABELS: Record<Role, string> = {
  director: 'Директор',
  accountant: 'Бухгалтер',
  supplier: 'Снабженец',
  installer: 'Монтажник',
  foreman: 'Прораб',
}

export const ROLES: Role[] = ['director', 'accountant', 'supplier', 'installer', 'foreman']

/** Создание/редактирование объектов и ведомости — прораб и директор */
export function canManageObjects(role: string): boolean {
  return role === 'director' || role === 'foreman'
}

/** Смена статуса объектов — прораб и директор */
export function canChangeObjectStatus(role: string): boolean {
  return role === 'director' || role === 'foreman'
}

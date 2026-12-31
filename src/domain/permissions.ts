import { ModuleKey, PermissionAction, RoleId } from '../types/domain';

export interface RoleMeta {
  id: RoleId;
  label: string;
  shortLabel: string;
  description: string;
  defaultActorName: string;
}

export const DEMO_ROLES: RoleMeta[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    description: 'Full cross-branch administration, configuration, backup/restore, and reset access.',
    defaultActorName: 'Aravind Natarajan (Demo)',
  },
  {
    id: 'business_admin',
    label: 'Business Administrator',
    shortLabel: 'Business Admin',
    description: 'Manages projects, schedules, assets, approvals, billing, and reports.',
    defaultActorName: 'Meera Sundaram (Demo)',
  },
  {
    id: 'project_coordinator',
    label: 'Project Coordinator',
    shortLabel: 'Coordinator',
    description: 'Creates client projects, schedules assignments, and tracks logs.',
    defaultActorName: 'Karthik Balaji (Demo)',
  },
  {
    id: 'pilot_demo',
    label: 'Pilot Demo',
    shortLabel: 'Pilot Demo',
    description: 'Views schedules, logs manual post-event flight entries, and checks asset status.',
    defaultActorName: 'Prakash Rajendran (Demo)',
  },
  {
    id: 'equipment_custodian',
    label: 'Equipment Custodian',
    shortLabel: 'Custodian',
    description: 'Maintains drone asset records, service dates, custody, and equipment holds.',
    defaultActorName: 'Senthil Kumar (Demo)',
  },
  {
    id: 'review_user',
    label: 'Review User',
    shortLabel: 'Reviewer',
    description: 'Reviews flight logs, deliverables, inspection observations, and holds.',
    defaultActorName: 'Divya Krishnan (Demo)',
  },
  {
    id: 'billing',
    label: 'Billing',
    shortLabel: 'Billing',
    description: 'Manages invoices, line items, recorded hours reconciliation, payments, and reports.',
    defaultActorName: 'Lakshmi Narayanan (Demo)',
  },
  {
    id: 'employee',
    label: 'Employee (Read-Only)',
    shortLabel: 'Employee',
    description: 'Standard read-only demo view across operational records and local assistant.',
    defaultActorName: 'Vigneshwaran S (Demo)',
  },
];

const ALL_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'approve',
  'review',
  'archive',
  'export',
  'configure',
];

type Matrix = Record<RoleId, Partial<Record<ModuleKey, PermissionAction[]>>>;

export const PERMISSIONS_MATRIX: Matrix = {
  super_admin: {
    dashboard: ['view', 'export'],
    projects: ALL_ACTIONS,
    registry: ALL_ACTIONS,
    schedule: ALL_ACTIONS,
    flightLogs: ALL_ACTIONS,
    reviews: ALL_ACTIONS,
    billing: ALL_ACTIONS,
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit', 'archive'],
    settings: ['view', 'edit', 'configure', 'export'],
  },
  business_admin: {
    dashboard: ['view', 'export'],
    projects: ['view', 'create', 'edit', 'approve', 'review', 'archive', 'export'],
    registry: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    schedule: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    flightLogs: ['view', 'create', 'edit', 'review', 'approve', 'archive', 'export'],
    reviews: ['view', 'create', 'edit', 'review', 'approve', 'archive', 'export'],
    billing: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit', 'archive'],
    settings: ['view', 'edit', 'export'],
  },
  project_coordinator: {
    dashboard: ['view'],
    projects: ['view', 'create', 'edit', 'export'],
    registry: ['view'],
    schedule: ['view', 'create', 'edit', 'export'],
    flightLogs: ['view', 'create', 'edit'],
    reviews: ['view', 'create'],
    billing: ['view'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
  },
  pilot_demo: {
    dashboard: ['view'],
    projects: ['view'],
    registry: ['view'],
    schedule: ['view'],
    flightLogs: ['view', 'create', 'edit'],
    reviews: ['view'],
    assistant: ['view'],
    communications: ['view'],
  },
  equipment_custodian: {
    dashboard: ['view'],
    projects: ['view'],
    registry: ['view', 'create', 'edit', 'archive', 'export'],
    schedule: ['view'],
    flightLogs: ['view'],
    reviews: ['view', 'create', 'edit', 'review'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create'],
  },
  review_user: {
    dashboard: ['view'],
    projects: ['view'],
    registry: ['view'],
    schedule: ['view'],
    flightLogs: ['view', 'review', 'approve', 'export'],
    reviews: ['view', 'create', 'edit', 'review', 'approve', 'export'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create'],
  },
  billing: {
    dashboard: ['view'],
    projects: ['view'],
    flightLogs: ['view'],
    billing: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
  },
  employee: {
    dashboard: ['view'],
    projects: ['view'],
    registry: ['view'],
    schedule: ['view'],
    flightLogs: ['view'],
    reviews: ['view'],
    reports: ['view'],
    assistant: ['view'],
  },
};

export function can(role: RoleId, module: ModuleKey, action: PermissionAction): boolean {
  const allowed = PERMISSIONS_MATRIX[role]?.[module];
  return Boolean(allowed && allowed.includes(action));
}

export function getRoleMeta(role: RoleId): RoleMeta {
  return DEMO_ROLES.find((r) => r.id === role) ?? DEMO_ROLES[0];
}

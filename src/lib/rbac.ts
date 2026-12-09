import type { TenantRole } from "@/components/tenant/TenantProvider";

export type RbacAction =
  | "view_dashboard"
  | "process_pos"
  | "manage_catalog"
  | "manage_inventory"
  | "manage_customers"
  | "view_reports"
  | "manage_staff"
  | "manage_business_settings"
  | "delete_records";

const ROLE_PERMISSIONS: Record<TenantRole, Record<RbacAction, boolean>> = {
  owner: {
    view_dashboard: true,
    process_pos: true,
    manage_catalog: true,
    manage_inventory: true,
    manage_customers: true,
    view_reports: true,
    manage_staff: true,
    manage_business_settings: true,
    delete_records: true,
  },
  manager: {
    view_dashboard: true,
    process_pos: true,
    manage_catalog: true,
    manage_inventory: true,
    manage_customers: true,
    view_reports: true,
    manage_staff: true,
    manage_business_settings: false,
    delete_records: true,
  },
  cashier: {
    view_dashboard: true,
    process_pos: true,
    manage_catalog: false,
    manage_inventory: false,
    manage_customers: true,
    view_reports: false,
    manage_staff: false,
    manage_business_settings: false,
    delete_records: false,
  },
  staff: {
    view_dashboard: true,
    process_pos: false,
    manage_catalog: false,
    manage_inventory: true,
    manage_customers: false,
    view_reports: false,
    manage_staff: false,
    manage_business_settings: false,
    delete_records: false,
  },
};

export function canPerform(
  role: TenantRole | null | undefined,
  action: RbacAction
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.[action] ?? false;
}

export function getRoleLabel(role: TenantRole | null | undefined): string {
  switch (role) {
    case "owner":
      return "Owner";
    case "manager":
      return "Manager";
    case "cashier":
      return "Cashier";
    case "staff":
      return "Staff";
    default:
      return "Member";
  }
}

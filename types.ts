
export type Language = 'fr' | 'ar';

export type UserRole = 'superadmin' | 'admin' | 'user';

export type Permission = 
  | 'view_dashboard'
  | 'view_cotisations'
  | 'edit_cotisations'
  | 'import_export_cotisations'
  | 'view_users'
  | 'edit_users'
  | 'view_treasury'
  | 'edit_treasury'
  | 'use_whatsapp'
  | 'view_settings'
  | 'edit_settings'
  | 'manage_system_users' // Superadmin only
  | 'customize_ui'; // Superadmin only

export interface SystemUser {
  id: string;
  username: string;
  password?: string;
  role: UserRole;
  permissions: Permission[];
}

export interface Member {
  id: string;
  name: string;
  phone: string;
  joinDate: string; // ISO string
}

export interface Payment {
  id: string;
  userId: string;
  year: number;
  month: number; // 1-12
  amount: number;
  date: string; // ISO string
}

export type TransactionType = 'entrée' | 'sortie';

export interface Transaction {
  id: string;
  date: string; // ISO string
  description: string;
  amount: number;
  type: TransactionType;
}

export interface WhatsAppGroup {
    id: string;
    name: string;
    number: string;
}

export interface Settings {
  associationName: string;
  monthlyFee: number;
  currency: '€' | '$' | '£' | 'MRU';
  tabNames: {
      dashboard: string;
      cotisations: string;
      users: string;
      treasury: string;
      whatsapp: string;
      settings: string;
  }
}

export interface AppData {
  members: Member[];
  payments: Payment[];
  transactions: Transaction[];
  settings: Settings;
  systemUsers: SystemUser[];
  whatsAppGroups: WhatsAppGroup[];
}

export interface DashboardStats {
  totalMembers: number;
  payingMembers: number;
  nonPayingMembers: number;
  lateMembers: number;
  monthlyContributions: number;
  pendingContributions: number;
  totalTreasury: number;
  evolutionData: { month: string; amount: number }[];
  statusData: { name: string; value: number }[];
}

export type ActiveSection = 'dashboard' | 'cotisations' | 'users' | 'treasury' | 'whatsapp' | 'settings';
import type { Timestamp } from 'firebase/firestore';

export type PartnerLabel = 'Him' | 'Her';

export type Priority = 'Low' | 'Medium' | 'High';

export const PRIORITIES: Priority[] = ['High', 'Medium', 'Low'];

export type WishCategory =
  | 'Fashion'
  | 'Beauty'
  | 'Technology'
  | 'Accessories'
  | 'Books'
  | 'Travel'
  | 'Food & Drinks'
  | 'Experiences'
  | 'Other';

export const WISH_CATEGORIES: WishCategory[] = [
  'Fashion',
  'Beauty',
  'Technology',
  'Accessories',
  'Books',
  'Travel',
  'Food & Drinks',
  'Experiences',
  'Other',
];

export type SecretGiftStatus = 'Planning' | 'Preparing' | 'Ready' | 'Gifted';

export const SECRET_GIFT_STATUSES: SecretGiftStatus[] = [
  'Planning',
  'Preparing',
  'Ready',
  'Gifted',
];

export type DreamStatus = 'Wishlist' | 'Planned' | 'Completed';

export const DREAM_STATUSES: DreamStatus[] = ['Wishlist', 'Planned', 'Completed'];

export type AppTab =
  | 'home'
  | 'his-wishes'
  | 'her-wishes'
  | 'secret-gifts'
  | 'dreams'
  | 'love-notes'
  | 'memories'
  | 'settings';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface UserProfile {
  uid: string;
  displayName: string;
  nickname: string;
  avatarUrl: string;
  partnerLabel: PartnerLabel;
  coupleId: string | null;
  reminderEmail?: string;
  dreamRemindersEnabled?: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Couple {
  id: string;
  memberIds: string[];
  createdBy: string;
  lastUsedInviteCode: string | null;
  activeInviteCode: string | null;
  reminderDaysBefore?: number[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Invitation {
  code: string;
  coupleId: string;
  createdBy: string;
  expiresAt: Timestamp;
  used: boolean;
  usedBy: string | null;
  usedAt: Timestamp | null;
  createdAt: Timestamp | null;
}

export interface Wish {
  id: string;
  coupleId: string;
  ownerId: string;
  name: string;
  description: string;
  imageUrl: string;
  productUrl: string;
  estimatedPrice: number;
  category: WishCategory;
  priority: Priority;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WishSnapshot {
  name: string;
  imageUrl: string;
  estimatedPrice: number;
  productUrl: string;
}

export interface SecretGift {
  id: string;
  coupleId: string;
  wishId: string | null;
  wishSnapshot: WishSnapshot;
  personalNote: string;
  plannedBudget: number;
  status: SecretGiftStatus;
  expectedGiftDate: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ExpenseBeneficiary = 'Him' | 'Her' | 'Both';

export const EXPENSE_BENEFICIARIES: ExpenseBeneficiary[] = ['Him', 'Her', 'Both'];

export interface DreamExpense {
  id: string;
  title: string;
  amount: number;
  paidBy: PartnerLabel;
  forWhom: ExpenseBeneficiary;
  date: string;
  note: string;
  createdAtMs: number;
}

export interface SharedDream {
  id: string;
  coupleId: string;
  createdBy: string;
  title: string;
  description: string;
  imageUrl: string;
  targetDate: string;
  priority: Priority;
  status: DreamStatus;
  cost: number;
  expenses: DreamExpense[];
  completedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ActivityCategory =
  | 'Attraction'
  | 'Food'
  | 'Transport'
  | 'Accommodation'
  | 'Shopping'
  | 'Entertainment'
  | 'Other';

export const ACTIVITY_CATEGORIES: ActivityCategory[] = [
  'Attraction',
  'Food',
  'Transport',
  'Accommodation',
  'Shopping',
  'Entertainment',
  'Other',
];

export type ActivityStatus = 'Planned' | 'Done' | 'Skipped';

export const ACTIVITY_STATUSES: ActivityStatus[] = ['Planned', 'Done', 'Skipped'];

export interface ActivityLocation {
  id: string;
  name: string;
  address: string;
  mapsUrl: string;
  note?: string;
  isSelected?: boolean;
}

export interface SharedDreamActivity {
  id: string;
  dreamId: string;
  coupleId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  category: ActivityCategory;
  locationName: string;
  address: string;
  mapsUrl: string;
  locations: ActivityLocation[];
  notes: string;
  estimatedCost: number;
  currencyCode: string;
  status: ActivityStatus;
  sortOrder: number;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface LoveNoteEnvelope {
  id: string;
  coupleId: string;
  senderId: string;
  recipientId: string;
  title: string;
  unlockAt: Timestamp | null;
  isRead: boolean;
  readAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface LoveNote extends LoveNoteEnvelope {
  content: string;
}

export interface Memory {
  id: string;
  coupleId: string;
  createdBy: string;
  imageUrl: string;
  caption: string;
  memoryDate: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

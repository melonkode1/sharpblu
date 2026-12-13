import { Timestamp } from 'firebase/firestore';

export type UserRole = 'customer' | 'provider' | 'admin';

export interface UserProfile {
  uid: string;
  email: string;
  name?: string;
  role: UserRole;
  profilePic?: string;
  active?: boolean;
  engaged?: boolean;
  location?: {
    lat: number;
    lng: number;
    address: string;
  };
  createdAt?: Timestamp;
}

export interface Service {
  id: string;
  providerId: string;
  providerName?: string;
  name: string;
  category: string;
  subCategory?: string;
  description?: string;
  price: number;
  radius: number;
  active: boolean;
  createdAt?: Timestamp;
  featured?: boolean;
  featuredReason?: string;
  visitingCharge?: number;
  priceBreakup?: { label: string; amount: number }[];
  sessionType?: 'Personal' | 'Group';
  durationDays?: number;
  subjects?: string[];
}

export interface ServiceTemplate {
  id: string;
  name: string;
  category: string;
  subCategory?: string;
  description?: string;
  basePrice: number;
  baseVisitingCharge?: number;
  createdAt?: Timestamp;
}

export type BookingStatus = 'pending' | 'accepted' | 'rejected' | 'arrived' | 'in-progress' | 'completed' | 'payment-pending' | 'cancelled';

export interface Booking {
  id: string;
  customerId: string;
  customerName?: string;
  providerId?: string;
  providerName?: string;
  serviceId?: string;
  serviceName?: string;
  category: string;
  subCategory?: string;
  location: {
    lat: number;
    lng: number;
    address: string;
  };
  status: BookingStatus;
  timestamp: Timestamp;
  paymentStatus: 'unpaid' | 'paid';
  totalAmount: number;
  rejectedBy?: string[];
  cancellationReason?: string;
  otp?: string;
  otpVerified?: boolean;
  customerLiveLocation?: {
    lat: number;
    lng: number;
  };
  providerLocation?: {
    lat: number;
    lng: number;
  };
}

export interface Category {
  id: string;
  name: string;
  icon: string;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'booking_update' | 'payment_received' | 'system';
  read: boolean;
  timestamp: Timestamp;
  link?: string;
}

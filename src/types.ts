export type StudioView = 'analyze' | 'specification' | 'preview' | 'history';

export type BookingStatus = 'confirmed' | 'rescheduled' | 'completed' | 'cancelled';

export interface GroundingSource {
  name: string;
  url: string;
  reviewSnippets?: string[];
}

export interface ServiceItem {
  id: string;
  name: string;
  category: string;
  description: string;
  durationMinutes: number;
  price: number;
  currency: string;
  source: 'listed' | 'suggested';
}

export interface DaySchedule {
  day: string;
  open: string;
  close: string;
  closed: boolean;
}

export interface ReviewSnippet {
  author: string;
  rating: number;
  text: string;
  source: 'grounded' | 'summary';
}

export interface BrandIdentity {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  surfaceColor: string;
  tone: string;
  displayFont: string;
  bodyFont: string;
  tagline: string;
  heroSummary: string;
  visualDirection: string[];
  photoCategory: 'salon' | 'clinic' | 'studio';
}

export interface BusinessProfile {
  id: string;
  inputQuery: string;
  analyzedAt: string;
  name: string;
  category: string;
  address: string;
  city: string;
  phone: string;
  whatsapp: string;
  website: string;
  googleMapsUrl: string;
  rating: number | null;
  reviewCount: number | null;
  priceLevel: string;
  highlights: string[];
  currency: string;
  currencySymbol: string;
  slotIntervalMinutes: number;
  services: ServiceItem[];
  hours: DaySchedule[];
  reviews: ReviewSnippet[];
  brand: BrandIdentity;
  recommendedStack: string;
  databaseSummary: string;
  groundingSources: GroundingSource[];
  groundedNotes: string;
}

export interface BookingRecord {
  id: string;
  reference: string;
  businessId: string;
  serviceId: string;
  serviceName: string;
  servicePrice: number;
  currencySymbol: string;
  durationMinutes: number;
  date: string;
  timeSlot: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  notes: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
}

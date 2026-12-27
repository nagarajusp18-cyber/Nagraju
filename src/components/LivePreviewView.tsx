import { useMemo, useState, type FormEvent } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Download,
  ExternalLink,
  MapPin,
  MessageCircle,
  Monitor,
  Phone,
  Search,
  Smartphone,
  X,
} from 'lucide-react';
import type { BookingRecord, BookingStatus, BusinessProfile, ServiceItem } from '../types';
import { buildWhatsAppLink, PREVIEW_IMAGE_MAP } from '../lib/promptBuilder';
import {
  exportBookingsToCsv,
  generateBookingReference,
  generateTimeSlotsForDate,
  getNextOpenDates,
} from '../lib/storage';

interface LivePreviewViewProps {
  profile: BusinessProfile;
  bookings: BookingRecord[];
  onCreateBooking: (booking: BookingRecord) => void;
  onUpdateBooking: (id: string, patch: Partial<BookingRecord>) => void;
}

type PreviewMode = 'customer' | 'admin';
type DeviceMode = 'desktop' | 'mobile';

function getReadableTextColor(hex: string): string {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return '#FFFFFF';
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#111318' : '#FFFFFF';
}

const STATUS_STYLES: Record<BookingStatus, { label: string; color: string }> = {
  confirmed: { label: 'Confirmed', color: 'text-[#15803D]' },
  rescheduled: { label: 'Rescheduled', color: 'text-[#B45309]' },
  completed: { label: 'Completed', color: 'text-[#475467]' },
  cancelled: { label: 'Cancelled', color: 'text-[#DC2626]' },
};

export function LivePreviewView({
  profile,
  bookings,
  onCreateBooking,
  onUpdateBooking,
}: LivePreviewViewProps) {
  const [previewMode, setPreviewMode] = useState<PreviewMode>('customer');
  const [deviceMode, setDeviceMode] = useState<DeviceMode>('desktop');
  const [imageFailed, setImageFailed] = useState(false);

  // Customer site state
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    profile.services[0]?.id ?? ''
  );

  const upcomingDates = useMemo(
    () => getNextOpenDates(profile.hours, 14),
    [profile.hours]
  );

  const firstOpenDate = upcomingDates.find((d) => !d.closed)?.date ?? upcomingDates[0]?.date ?? '';
  const [selectedDate, setSelectedDate] = useState<string>(firstOpenDate);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);

  // Self-service booking lookup / reschedule / cancel
  const [lookupRef, setLookupRef] = useState('');
  const [lookupResult, setLookupResult] = useState<BookingRecord | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>(firstOpenDate);
  const [rescheduleSlot, setRescheduleSlot] = useState<string>('');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  // Admin state
  const [adminFilter, setAdminFilter] = useState<'all' | BookingStatus>('all');
  const [adminSearch, setAdminSearch] = useState('');

  const businessBookings = useMemo(
    () => bookings.filter((b) => b.businessId === profile.id),
    [bookings, profile.id]
  );

  const categories = useMemo(() => {
    const set = new Set(profile.services.map((s) => s.category));
    return ['All', ...Array.from(set)];
  }, [profile.services]);

  const filteredServices = useMemo(() => {
    if (selectedCategory === 'All') return profile.services;
    return profile.services.filter((s) => s.category === selectedCategory);
  }, [profile.services, selectedCategory]);

  const activeService: ServiceItem | undefined =
    profile.services.find((s) => s.id === selectedServiceId) ?? profile.services[0];

  const availableSlots = useMemo(() => {
    if (!activeService || !selectedDate) return [];
    return generateTimeSlotsForDate(
      profile.hours,
      selectedDate,
      profile.slotIntervalMinutes,
      activeService.durationMinutes
    );
  }, [profile.hours, selectedDate, profile.slotIntervalMinutes, activeService]);

  const bookedSlotsForDate = useMemo(() => {
    const set = new Set<string>();
    for (const b of businessBookings) {
      if (b.date === selectedDate && b.status !== 'cancelled') {
        set.add(b.timeSlot);
      }
    }
    return set;
  }, [businessBookings, selectedDate]);

  const rescheduleSlots = useMemo(() => {
    if (!rescheduleTarget || !rescheduleDate) return [];
    return generateTimeSlotsForDate(
      profile.hours,
      rescheduleDate,
      profile.slotIntervalMinutes,
      rescheduleTarget.durationMinutes
    );
  }, [profile.hours, rescheduleDate, profile.slotIntervalMinutes, rescheduleTarget]);

  const rescheduleTaken = useMemo(() => {
    const set = new Set<string>();
    for (const b of businessBookings) {
      if (
        rescheduleTarget &&
        b.id !== rescheduleTarget.id &&
        b.date === rescheduleDate &&
        b.status !== 'cancelled'
      ) {
        set.add(b.timeSlot);
      }
    }
    return set;
  }, [businessBookings, rescheduleDate, rescheduleTarget]);

  const accentText = getReadableTextColor(profile.brand.accentColor);
  const primaryText = getReadableTextColor(profile.brand.primaryColor);
  const heroPhoto = PREVIEW_IMAGE_MAP[profile.brand.photoCategory] ?? PREVIEW_IMAGE_MAP.studio;

  const handleBookSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!activeService) {
      setFormError('Please select a service.');
      return;
    }
    if (!selectedDate) {
      setFormError('Please choose an available date.');
      return;
    }
    if (!selectedSlot) {
      setFormError('Please pick a time slot.');
      return;
    }
    if (bookedSlotsForDate.has(selectedSlot)) {
      setFormError('That time slot was just booked. Please select another time.');
      return;
    }
    if (customerName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (customerPhone.trim().length < 6) {
      setFormError('Please enter a valid phone or WhatsApp number.');
      return;
    }
    if (customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }

    const now = new Date().toISOString();
    const record: BookingRecord = {
      id: `bk-${Date.now()}`,
      reference: generateBookingReference(),
      businessId: profile.id,
      serviceId: activeService.id,
      serviceName: activeService.name,
      servicePrice: activeService.price,
      currencySymbol: profile.currencySymbol,
      durationMinutes: activeService.durationMinutes,
      date: selectedDate,
      timeSlot: selectedSlot,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim(),
      notes: notes.trim(),
      status: 'confirmed',
      createdAt: now,
      updatedAt: now,
    };

    onCreateBooking(record);
    setConfirmedBooking(record);
    setSelectedSlot('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setNotes('');
  };

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    const cleaned = lookupRef.trim().toUpperCase();
    const found = businessBookings.find((b) => b.reference.toUpperCase() === cleaned);
    if (!found) {
      setLookupResult(null);
      setLookupError('No appointment found with that reference ID.');
      return;
    }
    setLookupResult(found);
  };

  const handleApplyReschedule = () => {
    if (!rescheduleTarget || !rescheduleDate || !rescheduleSlot) return;
    if (rescheduleTaken.has(rescheduleSlot)) return;
    const patch: Partial<BookingRecord> = {
      date: rescheduleDate,
      timeSlot: rescheduleSlot,
      status: 'rescheduled',
      updatedAt: new Date().toISOString(),
    };
    onUpdateBooking(rescheduleTarget.id, patch);
    if (confirmedBooking?.id === rescheduleTarget.id) {
      setConfirmedBooking({ ...confirmedBooking, ...patch });
    }
    if (lookupResult?.id === rescheduleTarget.id) {
      setLookupResult({ ...lookupResult, ...patch });
    }
    setRescheduleTarget(null);
    setRescheduleSlot('');
  };

  const handleConfirmCancel = (id: string) => {
    const patch: Partial<BookingRecord> = {
      status: 'cancelled',
      updatedAt: new Date().toISOString(),
    };
    onUpdateBooking(id, patch);
    if (confirmedBooking?.id === id) {
      setConfirmedBooking({ ...confirmedBooking, ...patch });
    }
    if (lookupResult?.id === id) {
      setLookupResult({ ...lookupResult, ...patch });
    }
    setConfirmCancelId(null);
  };

  // Admin analytics
  const adminStats = useMemo(() => {
    const total = businessBookings.length;
    const active = businessBookings.filter(
      (b) => b.status === 'confirmed' || b.status === 'rescheduled'
    ).length;
    const cancelled = businessBookings.filter((b) => b.status === 'cancelled').length;
    const revenue = businessBookings
      .filter((b) => b.status !== 'cancelled')
      .reduce((sum, b) => sum + b.servicePrice, 0);
    return { total, active, cancelled, revenue };
  }, [businessBookings]);

  const filteredAdminBookings = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return businessBookings.filter((b) => {
      if (adminFilter !== 'all' && b.status !== adminFilter) return false;
      if (!q) return true;
      return (
        b.customerName.toLowerCase().includes(q) ||
        b.reference.toLowerCase().includes(q) ||
        b.serviceName.toLowerCase().includes(q)
      );
    });
  }, [businessBookings, adminFilter, adminSearch]);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="max-w-[1360px] mx-auto px-5 md:px-8 py-6 md:py-8 space-y-5 animate-settle">
      {/* Studio Preview Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#EAECF0] rounded-lg">
          <button
            type="button"
            onClick={() => setPreviewMode('customer')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              previewMode === 'customer'
                ? 'bg-white text-[#111318] shadow-[0_1px_2px_rgba(16,24,40,0.06)]'
                : 'text-[#475467] hover:text-[#111318]'
            }`}
          >
            Customer Website
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('admin')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              previewMode === 'admin'
                ? 'bg-white text-[#111318] shadow-[0_1px_2px_rgba(16,24,40,0.06)]'
                : 'text-[#475467] hover:text-[#111318]'
            }`}
          >
            Admin Dashboard ({businessBookings.length})
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:inline-flex items-center gap-1 p-1 bg-[#EAECF0] rounded-lg">
            <button
              type="button"
              onClick={() => setDeviceMode('desktop')}
              aria-label="Desktop preview width"
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                deviceMode === 'desktop'
                  ? 'bg-white text-[#111318] shadow-[0_1px_2px_rgba(16,24,40,0.06)]'
                  : 'text-[#475467] hover:text-[#111318]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setDeviceMode('mobile')}
              aria-label="Mobile preview width"
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                deviceMode === 'mobile'
                  ? 'bg-white text-[#111318] shadow-[0_1px_2px_rgba(16,24,40,0.06)]'
                  : 'text-[#475467] hover:text-[#111318]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              Mobile
            </button>
          </div>
          {profile.googleMapsUrl && (
            <a
              href={profile.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-[#475467] hover:text-[#1D4ED8] inline-flex items-center gap-1 whitespace-nowrap"
            >
              Maps Listing
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {/* Preview Frame */}
      <div
        className={`mx-auto transition-[max-width] duration-200 ${
          deviceMode === 'mobile' ? 'max-w-[400px]' : 'w-full'
        }`}
      >
        <div
          className="border border-[#D0D5DD] rounded-xl overflow-hidden shadow-[0_8px_30px_rgba(16,24,40,0.06)]"
          style={{ backgroundColor: profile.brand.surfaceColor }}
        >
          {/* Simulated Browser Address Chrome */}
          <div className="h-9 px-4 bg-[#F2F4F7] border-b border-[#E4E7EC] flex items-center justify-between text-[11px] text-[#667085]">
            <span className="font-mono truncate">
              {profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.com
              {previewMode === 'admin' ? '/admin' : ''}
            </span>
            <span className="shrink-0 ml-3">
              {previewMode === 'admin' ? 'Admin Console' : 'Interactive Booking Site'}
            </span>
          </div>

          {previewMode === 'customer' ? (
            <div>
              {/* Customer Site Top Bar */}
              <div className="px-5 md:px-10 h-16 bg-white/95 border-b border-[#EAECF0] flex items-center justify-between gap-4">
                <span
                  className="font-display font-bold text-base md:text-lg tracking-tight whitespace-nowrap truncate"
                  style={{ color: profile.brand.primaryColor }}
                >
                  {profile.name}
                </span>
                {deviceMode === 'desktop' && (
                  <div className="hidden md:flex items-center gap-6 text-xs font-medium text-[#475467]">
                    <button
                      type="button"
                      onClick={() => scrollToSection('preview-services')}
                      className="hover:text-[#111318] whitespace-nowrap cursor-pointer"
                    >
                      Services
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection('preview-reviews')}
                      className="hover:text-[#111318] whitespace-nowrap cursor-pointer"
                    >
                      Reviews
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection('preview-hours')}
                      className="hover:text-[#111318] whitespace-nowrap cursor-pointer"
                    >
                      Hours
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection('preview-manage')}
                      className="hover:text-[#111318] whitespace-nowrap cursor-pointer"
                    >
                      Manage Booking
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => scrollToSection('preview-book')}
                  className="px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90"
                  style={{ backgroundColor: profile.brand.accentColor, color: accentText }}
                >
                  Book Now
                </button>
              </div>

              {/* Hero Section */}
              <section className="px-5 md:px-10 py-10 md:py-14 bg-white border-b border-[#EAECF0]">
                <div
                  className={`grid gap-8 items-stretch ${
                    deviceMode === 'mobile' ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
                  }`}
                >
                  <div
                    className={`${
                      deviceMode === 'mobile' ? '' : 'lg:col-span-6'
                    } flex flex-col justify-center space-y-5`}
                  >
                    <p className="text-xs font-medium text-[#667085]">
                      {profile.category}
                      {profile.city ? ` · ${profile.city}` : ''}
                    </p>
                    <h1
                      className="font-display font-bold tracking-tight leading-[1.08]"
                      style={{
                        color: profile.brand.primaryColor,
                        fontSize: deviceMode === 'mobile' ? '1.85rem' : 'clamp(2rem, 3.2vw, 2.9rem)',
                        textWrap: 'balance',
                      }}
                    >
                      {profile.brand.tagline}
                    </h1>
                    <p className="text-sm md:text-[15px] leading-relaxed text-[#475467] max-w-[48ch]">
                      {profile.brand.heroSummary}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => scrollToSection('preview-book')}
                        className="h-11 px-5 rounded-md text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90"
                        style={{ backgroundColor: profile.brand.primaryColor, color: primaryText }}
                      >
                        Reserve Appointment
                      </button>
                      {(profile.whatsapp || profile.phone) && (
                        <a
                          href={buildWhatsAppLink(
                            profile.whatsapp || profile.phone,
                            `Hi ${profile.name}, I would like to inquire about booking an appointment.`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-11 px-4 rounded-md border border-[#D0D5DD] text-sm font-medium text-[#111318] inline-flex items-center gap-2 hover:border-[#111318] transition-colors"
                        >
                          <MessageCircle className="w-4 h-4" aria-hidden="true" />
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                  <div className={deviceMode === 'mobile' ? '' : 'lg:col-span-6'}>
                    <div className="h-full min-h-[220px] md:min-h-[320px] rounded-xl overflow-hidden bg-[#EAECF0]">
                      {!imageFailed ? (
                        <img
                          src={heroPhoto}
                          alt={`${profile.name} interior preview`}
                          referrerPolicy="no-referrer"
                          onError={() => setImageFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#F1F5F9] to-[#CBD5E1] flex items-center justify-center p-6 text-sm text-[#475467]">
                          {profile.name}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Proof Strip */}
                <div
                  className={`grid gap-6 pt-8 mt-8 border-t border-[#EAECF0] ${
                    deviceMode === 'mobile' ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-4'
                  }`}
                >
                  <div>
                    <p className="text-xs text-[#667085]">Google Rating</p>
                    <p className="font-display text-xl font-bold text-[#111318] tabular-nums mt-0.5">
                      {profile.rating ? `${profile.rating.toFixed(1)} / 5` : 'Verified'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#667085]">Customer Reviews</p>
                    <p className="font-display text-xl font-bold text-[#111318] tabular-nums mt-0.5">
                      {profile.reviewCount ? profile.reviewCount.toLocaleString() : 'Active'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#667085]">Bookable Services</p>
                    <p className="font-display text-xl font-bold text-[#111318] tabular-nums mt-0.5">
                      {profile.services.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#667085]">Slot Interval</p>
                    <p className="font-display text-xl font-bold text-[#111318] tabular-nums mt-0.5">
                      {profile.slotIntervalMinutes} min
                    </p>
                  </div>
                </div>
              </section>

              {/* Services Catalog */}
              <section id="preview-services" className="px-5 md:px-10 py-12 space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2
                      className="font-display text-2xl font-bold tracking-tight"
                      style={{ color: profile.brand.primaryColor }}
                    >
                      Services &amp; Pricing
                    </h2>
                    <p className="text-sm text-[#667085] mt-1">
                      Select any service below to jump straight into available times.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAECF0] rounded-lg">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          selectedCategory === cat
                            ? 'bg-white text-[#111318] shadow-sm'
                            : 'text-[#475467] hover:text-[#111318]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className={`grid gap-4 ${
                    deviceMode === 'mobile' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
                  }`}
                >
                  {filteredServices.map((svc) => {
                    const isSelected = activeService?.id === svc.id;
                    return (
                      <div
                        key={svc.id}
                        className="bg-white border rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors"
                        style={{
                          borderColor: isSelected ? profile.brand.accentColor : '#E4E7EC',
                        }}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-4">
                            <h3 className="font-display text-base font-semibold text-[#111318]">
                              {svc.name}
                            </h3>
                            <span className="font-mono text-sm font-semibold text-[#111318] tabular-nums shrink-0">
                              {profile.currencySymbol}
                              {svc.price.toLocaleString()}
                            </span>
                          </div>
                          <p className="text-xs text-[#667085]">
                            {svc.category} · {svc.durationMinutes} min
                            {svc.source === 'suggested' ? ' · Starting rate' : ''}
                          </p>
                          <p className="text-sm leading-relaxed text-[#475467] pt-1">
                            {svc.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedServiceId(svc.id);
                            setSelectedSlot('');
                            setConfirmedBooking(null);
                            scrollToSection('preview-book');
                          }}
                          className="self-start text-xs font-semibold underline underline-offset-4 cursor-pointer transition-opacity hover:opacity-80"
                          style={{ color: profile.brand.accentColor }}
                        >
                          Select &amp; Book
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Online Appointment Booking System */}
              <section
                id="preview-book"
                className="px-5 md:px-10 py-12 bg-white border-y border-[#EAECF0]"
              >
                <div className="max-w-4xl mx-auto space-y-6">
                  <div>
                    <h2
                      className="font-display text-2xl font-bold tracking-tight"
                      style={{ color: profile.brand.primaryColor }}
                    >
                      Book an Appointment
                    </h2>
                    <p className="text-sm text-[#667085] mt-1">
                      Closed days and booked slots are disabled automatically based on {profile.name}&apos;s live schedule.
                    </p>
                  </div>

                  {confirmedBooking ? (
                    <div className="border border-[#BBF7D0] bg-[#F0FDF4] rounded-xl p-6 space-y-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-[#15803D]">
                            Appointment {STATUS_STYLES[confirmedBooking.status].label}
                          </p>
                          <h3 className="font-display text-xl font-bold text-[#111318]">
                            {confirmedBooking.serviceName}
                          </h3>
                          <p className="text-xs text-[#475467] font-mono tabular-nums">
                            Reference: {confirmedBooking.reference}
                          </p>
                        </div>
                        <span className="font-mono text-lg font-semibold text-[#111318] tabular-nums">
                          {confirmedBooking.currencySymbol}
                          {confirmedBooking.servicePrice.toLocaleString()}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-[#DCFCE7] text-sm">
                        <div>
                          <p className="text-xs text-[#667085]">Date</p>
                          <p className="font-medium text-[#111318] tabular-nums mt-0.5">
                            {confirmedBooking.date}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#667085]">Time</p>
                          <p className="font-medium text-[#111318] tabular-nums mt-0.5">
                            {confirmedBooking.timeSlot}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#667085]">Guest</p>
                          <p className="font-medium text-[#111318] mt-0.5">
                            {confirmedBooking.customerName}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {(profile.whatsapp || profile.phone) && (
                          <a
                            href={buildWhatsAppLink(
                              profile.whatsapp || profile.phone,
                              `Hi ${profile.name}, confirming my booking ${confirmedBooking.reference} for ${confirmedBooking.serviceName} on ${confirmedBooking.date} at ${confirmedBooking.timeSlot}. Name: ${confirmedBooking.customerName}.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-10 px-4 rounded-md bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#166534] transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            Send on WhatsApp
                          </a>
                        )}
                        {confirmedBooking.status !== 'cancelled' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRescheduleTarget(confirmedBooking);
                                setRescheduleDate(confirmedBooking.date);
                                setRescheduleSlot('');
                              }}
                              className="h-10 px-4 rounded-md bg-white border border-[#D0D5DD] text-xs font-medium text-[#111318] hover:border-[#111318] cursor-pointer"
                            >
                              Reschedule
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(confirmedBooking.id)}
                              className="h-10 px-4 rounded-md bg-white border border-[#FECACA] text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              Cancel Booking
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmedBooking(null)}
                          className="h-10 px-3 text-xs font-medium text-[#475467] hover:text-[#111318] cursor-pointer"
                        >
                          Book Another
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleBookSubmit} className="space-y-6">
                      {/* Step 1: Service */}
                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-[#111318] flex items-center gap-1.5">
                          <span className="font-mono text-[#667085]">01.</span> Choose Service
                        </label>
                        <select
                          value={activeService?.id ?? ''}
                          onChange={(e) => {
                            setSelectedServiceId(e.target.value);
                            setSelectedSlot('');
                          }}
                          className="w-full h-11 px-3 text-sm bg-white border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                        >
                          {profile.services.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} — {s.durationMinutes} min ({profile.currencySymbol}
                              {s.price.toLocaleString()})
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Step 2: Date Picker */}
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[#111318] flex items-center gap-1.5">
                          <span className="font-mono text-[#667085]">02.</span> Choose Date
                        </p>
                        <div className="flex gap-2 overflow-x-auto pb-1">
                          {upcomingDates.map((d) => {
                            const active = selectedDate === d.date;
                            return (
                              <button
                                key={d.date}
                                type="button"
                                disabled={d.closed}
                                onClick={() => {
                                  setSelectedDate(d.date);
                                  setSelectedSlot('');
                                }}
                                className={`min-w-[66px] px-2.5 py-2.5 rounded-lg border text-center transition-colors shrink-0 ${
                                  d.closed
                                    ? 'border-[#EAECF0] bg-[#F8F9FB] text-[#98A2B3] cursor-not-allowed line-through'
                                    : active
                                    ? 'border-transparent cursor-pointer'
                                    : 'border-[#D0D5DD] bg-white text-[#111318] hover:border-[#111318] cursor-pointer'
                                }`}
                                style={
                                  active && !d.closed
                                    ? {
                                        backgroundColor: profile.brand.primaryColor,
                                        color: primaryText,
                                      }
                                    : undefined
                                }
                              >
                                <span className="block text-[10px] opacity-80">{d.dayShort}</span>
                                <span className="block font-mono text-sm font-semibold tabular-nums">
                                  {d.dayNum}
                                </span>
                                <span className="block text-[10px] opacity-75">
                                  {d.closed ? 'Closed' : d.label.split(' ')[0]}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Step 3: Time Slot Picker */}
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[#111318] flex items-center gap-1.5">
                          <span className="font-mono text-[#667085]">03.</span> Select Time Slot
                        </p>
                        {availableSlots.length === 0 ? (
                          <p className="text-xs text-[#667085] py-3">
                            No slots available on this date. Choose another open day.
                          </p>
                        ) : (
                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                            {availableSlots.map((slot) => {
                              const taken = bookedSlotsForDate.has(slot);
                              const active = selectedSlot === slot;
                              return (
                                <button
                                  key={slot}
                                  type="button"
                                  disabled={taken}
                                  onClick={() => setSelectedSlot(slot)}
                                  className={`h-10 px-2 rounded-md border font-mono text-xs tabular-nums transition-colors ${
                                    taken
                                      ? 'border-[#EAECF0] bg-[#F8F9FB] text-[#98A2B3] line-through cursor-not-allowed'
                                      : active
                                      ? 'border-transparent font-semibold cursor-pointer'
                                      : 'border-[#D0D5DD] bg-white text-[#111318] hover:border-[#111318] cursor-pointer'
                                  }`}
                                  style={
                                    active && !taken
                                      ? {
                                          backgroundColor: profile.brand.accentColor,
                                          color: accentText,
                                        }
                                      : undefined
                                  }
                                >
                                  {slot}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Step 4: Customer Details */}
                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-[#111318] flex items-center gap-1.5">
                          <span className="font-mono text-[#667085]">04.</span> Customer Details
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            required
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="Full name *"
                            className="h-11 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                          />
                          <input
                            type="tel"
                            required
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value)}
                            placeholder="Phone / WhatsApp number *"
                            className="h-11 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                          />
                          <input
                            type="email"
                            value={customerEmail}
                            onChange={(e) => setCustomerEmail(e.target.value)}
                            placeholder="Email address (optional)"
                            className="h-11 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Notes or specialist preference (optional)"
                            className="h-11 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                          />
                        </div>
                      </div>

                      {formError && (
                        <p role="alert" className="text-xs font-medium text-[#DC2626]">
                          {formError}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#EAECF0]">
                        <div className="text-xs text-[#475467] tabular-nums">
                          {activeService ? (
                            <span>
                              {activeService.name} · {selectedDate}
                              {selectedSlot ? ` · ${selectedSlot}` : ''} ·{' '}
                              <strong className="text-[#111318] font-mono">
                                {profile.currencySymbol}
                                {activeService.price.toLocaleString()}
                              </strong>
                            </span>
                          ) : null}
                        </div>
                        <button
                          type="submit"
                          className="h-11 px-6 rounded-md text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90"
                          style={{ backgroundColor: profile.brand.accentColor, color: accentText }}
                        >
                          Confirm Booking
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </section>

              {/* Reviews & Highlights + Hours & Location */}
              <section
                id="preview-reviews"
                className="px-5 md:px-10 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10"
              >
                <div className={deviceMode === 'mobile' ? 'space-y-5' : 'lg:col-span-7 space-y-5'}>
                  <h2
                    className="font-display text-2xl font-bold tracking-tight"
                    style={{ color: profile.brand.primaryColor }}
                  >
                    Customer Highlights
                  </h2>
                  {profile.highlights.length > 0 && (
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[#344054]">
                      {profile.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <Check className="w-4 h-4 mt-0.5 shrink-0 text-[#15803D]" aria-hidden="true" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="space-y-4 pt-2">
                    {profile.reviews.map((r, i) => (
                      <blockquote
                        key={i}
                        className="bg-white border border-[#E4E7EC] rounded-lg p-5 space-y-2"
                      >
                        <p className="text-sm leading-relaxed text-[#344054]">
                          &ldquo;{r.text}&rdquo;
                        </p>
                        <footer className="text-xs text-[#667085] tabular-nums">
                          <strong className="text-[#111318] font-medium">{r.author}</strong> ·{' '}
                          {r.rating.toFixed(1)} / 5
                        </footer>
                      </blockquote>
                    ))}
                  </div>
                </div>

                <div
                  id="preview-hours"
                  className={deviceMode === 'mobile' ? 'space-y-5' : 'lg:col-span-5 space-y-5'}
                >
                  <h2
                    className="font-display text-2xl font-bold tracking-tight"
                    style={{ color: profile.brand.primaryColor }}
                  >
                    Hours &amp; Location
                  </h2>
                  <div className="bg-white border border-[#E4E7EC] rounded-lg divide-y divide-[#EAECF0] text-sm">
                    {profile.hours.map((h) => (
                      <div key={h.day} className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="font-medium text-[#111318]">{h.day}</span>
                        <span className="font-mono text-xs tabular-nums text-[#475467]">
                          {h.closed ? 'Closed' : `${h.open} – ${h.close}`}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 text-xs text-[#475467]">
                    {profile.address && (
                      <p className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#667085]" aria-hidden="true" />
                        <span>{profile.address}</span>
                      </p>
                    )}
                    {profile.phone && (
                      <p className="flex items-center gap-2 font-mono tabular-nums">
                        <Phone className="w-3.5 h-3.5 shrink-0 text-[#667085]" aria-hidden="true" />
                        <span>{profile.phone}</span>
                      </p>
                    )}
                    {profile.googleMapsUrl && (
                      <a
                        href={profile.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium underline underline-offset-4 pt-1"
                        style={{ color: profile.brand.accentColor }}
                      >
                        Get Directions on Google Maps
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              </section>

              {/* Self-Service Manage Booking Lookup */}
              <section
                id="preview-manage"
                className="px-5 md:px-10 py-10 bg-white border-t border-[#EAECF0]"
              >
                <div className="max-w-xl space-y-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#111318]">
                      Manage an Existing Booking
                    </h2>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Enter your reference ID (e.g. MS-4821) to reschedule or cancel.
                    </p>
                  </div>
                  <form onSubmit={handleLookup} className="flex gap-2">
                    <input
                      type="text"
                      value={lookupRef}
                      onChange={(e) => setLookupRef(e.target.value)}
                      placeholder="Booking reference (MS-XXXX)"
                      className="flex-1 h-10 px-3 text-sm font-mono border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-md bg-[#111318] text-white text-xs font-semibold cursor-pointer hover:bg-[#1D4ED8] transition-colors"
                    >
                      Find Booking
                    </button>
                  </form>
                  {lookupError && <p className="text-xs text-[#DC2626]">{lookupError}</p>}
                  {lookupResult && (
                    <div className="border border-[#E4E7EC] rounded-lg p-4 space-y-3 text-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-[#111318]">{lookupResult.serviceName}</p>
                          <p className="text-xs text-[#667085] tabular-nums">
                            {lookupResult.reference} · {lookupResult.date} · {lookupResult.timeSlot}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold ${STATUS_STYLES[lookupResult.status].color}`}
                        >
                          {STATUS_STYLES[lookupResult.status].label}
                        </span>
                      </div>
                      {lookupResult.status !== 'cancelled' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleTarget(lookupResult);
                              setRescheduleDate(lookupResult.date);
                              setRescheduleSlot('');
                            }}
                            className="h-8 px-3 rounded border border-[#D0D5DD] text-xs font-medium text-[#111318] hover:border-[#111318] cursor-pointer"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(lookupResult.id)}
                            className="h-8 px-3 rounded border border-[#FECACA] text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* Quiet Preview Footer */}
              <footer className="px-5 md:px-10 py-6 border-t border-[#EAECF0] bg-[#F8F9FB] flex flex-wrap items-center justify-between gap-3 text-xs text-[#667085]">
                <span>© {new Date().getFullYear()} {profile.name}</span>
                <span>{profile.city || profile.address}</span>
              </footer>
            </div>
          ) : (
            /* Admin Dashboard Preview */
            <div className="bg-[#F8F9FB] p-5 md:p-8 space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs text-[#667085]">{profile.name}</p>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[#111318]">
                    Appointments Admin
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={businessBookings.length === 0}
                  onClick={() => exportBookingsToCsv(businessBookings, profile.name)}
                  className="h-9 px-3.5 rounded-md bg-white border border-[#D0D5DD] text-xs font-medium text-[#111318] inline-flex items-center gap-1.5 hover:border-[#111318] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Export CSV
                </button>
              </div>

              {/* Admin Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Bookings', value: String(adminStats.total) },
                  { label: 'Active Upcoming', value: String(adminStats.active) },
                  {
                    label: 'Booked Revenue',
                    value: `${profile.currencySymbol}${adminStats.revenue.toLocaleString()}`,
                  },
                  { label: 'Cancelled', value: String(adminStats.cancelled) },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="bg-white border border-[#E4E7EC] rounded-lg p-4 space-y-1"
                  >
                    <p className="text-xs text-[#667085]">{m.label}</p>
                    <p className="font-display text-2xl font-bold text-[#111318] tabular-nums">
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Search & Status Filter */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAECF0] rounded-lg">
                  {(['all', 'confirmed', 'rescheduled', 'completed', 'cancelled'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setAdminFilter(st)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                          adminFilter === st
                            ? 'bg-white text-[#111318] shadow-sm'
                            : 'text-[#475467] hover:text-[#111318]'
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>
                <div className="relative flex-1 sm:flex-none sm:w-64">
                  <Search
                    className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={adminSearch}
                    onChange={(e) => setAdminSearch(e.target.value)}
                    placeholder="Search name or MS-ID"
                    className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              {/* Admin Table */}
              <div className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
                {filteredAdminBookings.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <p className="font-display text-base font-semibold text-[#111318]">
                      {businessBookings.length === 0
                        ? 'No appointments booked yet'
                        : 'No bookings match your filter'}
                    </p>
                    <p className="text-xs text-[#667085] max-w-sm mx-auto">
                      {businessBookings.length === 0
                        ? 'Switch to the Customer Website view to book an appointment and see it appear here immediately.'
                        : 'Try clearing your search term or selecting a different status filter.'}
                    </p>
                    {businessBookings.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setPreviewMode('customer')}
                        className="px-4 py-2 text-xs font-semibold rounded-md bg-[#111318] text-white cursor-pointer"
                      >
                        Go to Customer Booking
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#F8F9FB] border-b border-[#E4E7EC] font-medium text-[#475467]">
                        <tr>
                          <th className="px-4 py-3">Ref</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Service</th>
                          <th className="px-4 py-3">Date &amp; Time</th>
                          <th className="px-4 py-3 text-right">Price</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAECF0]">
                        {filteredAdminBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-[#F8F9FB]">
                            <td className="px-4 py-3 font-mono text-[#111318] whitespace-nowrap">
                              {b.reference}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-[#111318]">{b.customerName}</p>
                              <p className="text-[11px] text-[#667085] font-mono tabular-nums">
                                {b.customerPhone}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-[#344054]">
                              <p>{b.serviceName}</p>
                              <p className="text-[11px] text-[#667085] tabular-nums">
                                {b.durationMinutes} min
                              </p>
                            </td>
                            <td className="px-4 py-3 font-mono tabular-nums text-[#344054] whitespace-nowrap">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-[#98A2B3]" aria-hidden="true" />
                                {b.date}
                              </span>
                              <span className="block text-[11px] text-[#667085] mt-0.5 inline-flex items-center gap-1">
                                <Clock className="w-3 h-3 text-[#98A2B3]" aria-hidden="true" />
                                {b.timeSlot}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-medium text-[#111318] tabular-nums whitespace-nowrap">
                              {b.currencySymbol}
                              {b.servicePrice.toLocaleString()}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className={`font-semibold ${STATUS_STYLES[b.status].color}`}>
                                {STATUS_STYLES[b.status].label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2.5">
                                {b.customerPhone && (
                                  <a
                                    href={buildWhatsAppLink(
                                      b.customerPhone,
                                      `Hi ${b.customerName}, this is a reminder from ${profile.name} about your ${b.serviceName} appointment (${b.reference}) on ${b.date} at ${b.timeSlot}.`
                                    )}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[#15803D] hover:underline font-medium"
                                  >
                                    WhatsApp
                                  </a>
                                )}
                                {b.status !== 'cancelled' && b.status !== 'completed' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRescheduleTarget(b);
                                        setRescheduleDate(b.date);
                                        setRescheduleSlot('');
                                      }}
                                      className="text-[#1D4ED8] hover:underline font-medium cursor-pointer"
                                    >
                                      Reschedule
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateBooking(b.id, {
                                          status: 'completed',
                                          updatedAt: new Date().toISOString(),
                                        })
                                      }
                                      className="text-[#344054] hover:underline font-medium cursor-pointer"
                                    >
                                      Complete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmCancelId(b.id)}
                                      className="text-[#DC2626] hover:underline font-medium cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Inline Reschedule Modal */}
      {rescheduleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl border border-[#E4E7EC] max-w-lg w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#111318]">
                  Reschedule Appointment
                </h3>
                <p className="text-xs text-[#667085] mt-0.5">
                  {rescheduleTarget.reference} · {rescheduleTarget.serviceName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                aria-label="Close reschedule dialog"
                className="p-1 text-[#667085] hover:text-[#111318] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#475467]">New Date</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {upcomingDates.map((d) => (
                  <button
                    key={d.date}
                    type="button"
                    disabled={d.closed}
                    onClick={() => {
                      setRescheduleDate(d.date);
                      setRescheduleSlot('');
                    }}
                    className={`min-w-[60px] px-2 py-2 rounded-md border text-center shrink-0 text-xs ${
                      d.closed
                        ? 'border-[#EAECF0] text-[#98A2B3] line-through cursor-not-allowed'
                        : rescheduleDate === d.date
                        ? 'bg-[#111318] text-white border-[#111318] cursor-pointer'
                        : 'border-[#D0D5DD] text-[#111318] hover:border-[#111318] cursor-pointer'
                    }`}
                  >
                    <span className="block text-[10px] opacity-80">{d.dayShort}</span>
                    <span className="block font-mono font-semibold tabular-nums">{d.dayNum}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#475467]">New Time Slot</p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto">
                {rescheduleSlots.map((slot) => {
                  const taken = rescheduleTaken.has(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={taken}
                      onClick={() => setRescheduleSlot(slot)}
                      className={`h-9 rounded border font-mono text-xs tabular-nums ${
                        taken
                          ? 'border-[#EAECF0] text-[#98A2B3] line-through cursor-not-allowed'
                          : rescheduleSlot === slot
                          ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] cursor-pointer'
                          : 'border-[#D0D5DD] text-[#111318] hover:border-[#111318] cursor-pointer'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EAECF0]">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="h-9 px-4 rounded-md border border-[#D0D5DD] text-xs font-medium text-[#475467] hover:text-[#111318] cursor-pointer"
              >
                Keep Current Time
              </button>
              <button
                type="button"
                disabled={!rescheduleSlot}
                onClick={handleApplyReschedule}
                className="h-9 px-4 rounded-md bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Save New Time
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Cancel Confirmation Modal */}
      {confirmCancelId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl border border-[#E4E7EC] max-w-sm w-full p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-bold text-[#111318]">
              Cancel this appointment?
            </h3>
            <p className="text-sm text-[#475467]">
              This will mark the booking as cancelled and immediately release the time slot for other guests.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCancelId(null)}
                className="h-9 px-4 rounded-md border border-[#D0D5DD] text-xs font-medium text-[#344054] cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={() => handleConfirmCancel(confirmCancelId)}
                className="h-9 px-4 rounded-md bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C] cursor-pointer"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

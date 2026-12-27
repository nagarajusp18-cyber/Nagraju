import type { BusinessProfile, DaySchedule } from '../types';

export const PREVIEW_IMAGE_MAP: Record<BusinessProfile['brand']['photoCategory'], string> = {
  salon: '/src/assets/images/preview_salon_wellness_1798353542250.jpg',
  clinic: '/src/assets/images/preview_clinic_dental_1798353543805.jpg',
  studio: '/src/assets/images/preview_studio_service_1798353545759.jpg',
};

export function formatScheduleSummary(hours: DaySchedule[]): string {
  return hours
    .map((d) =>
      d.closed ? `- **${d.day}:** Closed` : `- **${d.day}:** ${d.open} – ${d.close}`
    )
    .join('\n');
}

export function cleanPhoneForWhatsApp(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = cleanPhoneForWhatsApp(phone);
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildWebsitePrompt(profile: BusinessProfile): string {
  const closedDays = profile.hours.filter((h) => h.closed).map((h) => h.day);
  const closedDaysText =
    closedDays.length > 0 ? closedDays.join(', ') : 'Open daily (no fixed weekly closed days)';

  const servicesTable = profile.services
    .map(
      (s) =>
        `| ${s.name} | ${s.category} | ${s.durationMinutes} min | ${profile.currencySymbol}${s.price.toLocaleString()} | ${s.source === 'listed' ? 'Listed on profile' : 'Suggested starting rate'} |`
    )
    .join('\n');

  const servicesDetail = profile.services
    .map(
      (s, i) =>
        `${i + 1}. **${s.name}** (${s.category} · ${s.durationMinutes} min · ${profile.currencySymbol}${s.price.toLocaleString()}) — ${s.description}`
    )
    .join('\n');

  const reviewsBlock =
    profile.reviews.length > 0
      ? profile.reviews
          .map(
            (r) =>
              `- **${r.author}** (${r.rating}/5): "${r.text}"`
          )
          .join('\n')
      : `- Highlight verified Google Maps sentiment (${profile.rating ? `${profile.rating}/5` : 'customer reviews'} across ${profile.reviewCount ?? 'verified'} reviews).`;

  const highlightsBlock = profile.highlights.map((h) => `- ${h}`).join('\n');
  const visualBlock = profile.brand.visualDirection.map((v) => `- ${v}`).join('\n');

  const waDigits = cleanPhoneForWhatsApp(profile.whatsapp || profile.phone);
  const waSample = `https://wa.me/${waDigits || 'PHONE_NUMBER'}?text=Hi%20${encodeURIComponent(profile.name)}%2C%20I%20would%20like%20to%20confirm%20my%20appointment.`;

  const sourcesBlock =
    profile.groundingSources.length > 0
      ? profile.groundingSources
          .map((src) => `- [${src.name || src.url}](${src.url})`)
          .join('\n')
      : profile.googleMapsUrl
      ? `- [Google Maps Profile](${profile.googleMapsUrl})`
      : '- Verified from user-supplied profile query';

  return `# Production Specification: ${profile.name} Appointment Booking Website

Build a complete, responsive, production-ready online appointment booking website and admin dashboard for **${profile.name}**, customized strictly around the verified business profile below.

---

## 1. Business Identity
- **Business Name:** ${profile.name}
- **Category:** ${profile.category}
- **Address:** ${profile.address}
- **City / Region:** ${profile.city}
- **Phone:** ${profile.phone || 'To be confirmed by client'}
- **WhatsApp:** ${profile.whatsapp || profile.phone || 'To be confirmed by client'}
- **Website:** ${profile.website || 'Primary domain to be connected'}
- **Google Maps Profile:** ${profile.googleMapsUrl || 'Reference link attached'}
- **Rating & Reviews:** ${profile.rating ? `${profile.rating} / 5` : 'Pending'}${profile.reviewCount ? ` (${profile.reviewCount.toLocaleString()} reviews)` : ''}
- **Price Tier:** ${profile.priceLevel || 'Standard'}

### Source References
${sourcesBlock}

---

## 2. Visual Identity & Branding System
- **Tone & Positioning:** ${profile.brand.tone}
- **Primary Color:** \`${profile.brand.primaryColor}\` (Headings, high-contrast ink, primary CTAs)
- **Secondary Color:** \`${profile.brand.secondaryColor}\` (Structural UI accents, dark sections)
- **Accent Color:** \`${profile.brand.accentColor}\` (Interactive highlights, active tabs, booking focus states)
- **Canvas / Surface:** \`${profile.brand.surfaceColor}\` (Clean editorial background with hairline dividers)
- **Display Font:** ${profile.brand.displayFont}
- **Body Font:** ${profile.brand.bodyFont}
- **Numbers / Time Slots / Pricing:** Tabular numerals (\`font-variant-numeric: tabular-nums\`) for crisp alignment.
- **Photography & Media Direction:**
${visualBlock}

---

## 3. Business Timings & Availability Rules
${formatScheduleSummary(profile.hours)}

- **Closed Days:** ${closedDaysText}
- **Default Slot Interval:** ${profile.slotIntervalMinutes} minutes
- **Scheduling Rules:** Automatically block closed days on the date picker, hide or disable slots in the past for same-day bookings, prevent double-booking by checking existing confirmed/rescheduled appointments for the same date and overlapping duration, and enforce a configurable lead time (default 60 minutes).

---

## 4. Services & Pricing Catalog

| Service | Category | Duration | Price (${profile.currency}) | Pricing Source |
| :--- | :--- | :--- | :--- | :--- |
${servicesTable}

### Service Descriptions
${servicesDetail}

> **Note for Implementation:** Any item marked *Suggested starting rate* should be easily editable inside the admin dashboard before launch.

---

## 5. Customer Experience & Social Proof
### Core Highlights
${highlightsBlock}

### Customer Review Signals
${reviewsBlock}

---

## 6. Website Architecture & Features to Build

### A. Homepage & Business Introduction
- Clean single-row top navigation: **${profile.name}** wordmark on the left, concise links (\`Services\`, \`Hours\`, \`Reviews\`, \`Location\`) in the center, and a single primary **Book Appointment** action button on the right.
- Full-width split hero featuring the headline **"${profile.brand.tagline}"**, concise intro paragraph ("${profile.brand.heroSummary}"), real rating/location proof strip underneath, and crisp editorial interior/service photography.
- Dedicated sections for categorized services, verified customer highlights, weekly opening hours table, clickable Google Maps directions link, and quiet footer with contact details.

### B. Online Appointment Booking System
- Guided 4-step interactive booking drawer/page:
  1. **Select Service:** Filter by category, view duration and price, pick one service.
  2. **Choose Date & Time Slot:** Calendar picker honoring actual opening hours and closed days (${closedDaysText}). Dynamic ${profile.slotIntervalMinutes}-minute slot grid disabling already-booked times in real time.
  3. **Customer Details:** Full name, phone number (WhatsApp-compatible), email address, optional notes/requests with inline client + server validation.
  4. **Booking Confirmation:** Instant reference ID (e.g., \`BK-4821\`), summary card, downloadable \`.ics\` calendar invite, direct WhatsApp confirmation button, and self-service **Reschedule** / **Cancel** links.

### C. Self-Service Cancellation & Rescheduling
- Customers can look up an appointment using their Booking Reference ID + phone number or email.
- **Reschedule:** Opens available dates/slots respecting opening hours, checks conflicts atomically, updates status to \`rescheduled\`, and refreshes confirmation.
- **Cancel:** Prompts an explicit inline confirmation dialog, marks status \`cancelled\`, and immediately releases the time slot for new bookings.

### D. Admin Dashboard
- Protected admin route (\`/admin\`) displaying:
  - Daily & monthly overview metrics (Total Bookings, Confirmed Today, Projected Revenue in ${profile.currencySymbol}, Cancelled Count) in tabular numerals.
  - Filterable, searchable appointment table (\`All\`, \`Confirmed\`, \`Rescheduled\`, \`Completed\`, \`Cancelled\`) by date, status, or customer name/reference.
  - Quick actions per appointment: **Confirm**, **Reschedule**, **Mark Completed**, **Cancel**, and **Send WhatsApp Reminder**.
  - Service catalog CRUD to edit prices, durations, categories, and visibility.
  - Opening hours manager to adjust daily hours, closed days, and holiday blocks.
  - CSV export for appointment records.

### E. WhatsApp Integration
- Floating/contextual WhatsApp CTA and post-booking confirmation button using pre-filled deep links:
  - Format: \`${waSample}\`
- One-click admin reminder templates for confirmed bookings, 24-hour reminders, reschedules, and cancellations.

### F. Motion, Accessibility & Mobile Responsiveness
- Mobile-first layout designed for thumb-friendly booking on phones (\`>= 44px\` touch targets) while keeping full architectural presence on desktop (\`1440px\`).
- Smooth, GPU-composited transitions (\`transform\` and \`opacity\`, \`150ms–220ms\` settle curves), respecting \`prefers-reduced-motion\`.
- WCAG AA contrast ratios, keyboard-accessible date/slot controls, and clear error/empty/loading states.

---

## 7. Database Schema & Backend Architecture

- **Recommended Stack:** ${profile.recommendedStack}
- **Data Persistence:** ${profile.databaseSummary}

### Core Entities
1. **\`services\`**: \`id\`, \`name\`, \`category\`, \`description\`, \`duration_minutes\`, \`price\`, \`currency\`, \`active\`, \`sort_order\`
2. **\`business_hours\`**: \`day_of_week\` (0–6), \`open_time\`, \`close_time\`, \`is_closed\`, \`slot_interval_minutes\`
3. **\`appointments\`**: \`id\`, \`reference_code\` (unique), \`service_id\` (FK), \`appointment_date\`, \`time_slot\`, \`duration_minutes\`, \`customer_name\`, \`customer_phone\`, \`customer_email\`, \`notes\`, \`status\` (\`confirmed\` | \`rescheduled\` | \`completed\` | \`cancelled\`), \`created_at\`, \`updated_at\`
4. **\`blocked_dates\`**: \`id\`, \`date\`, \`reason\`, \`all_day\`, \`start_time\`, \`end_time\`

### API Endpoints
- \`GET /api/services\` — List active services & categories
- \`GET /api/availability?date=YYYY-MM-DD&serviceId=...\` — Return computed open time slots after checking business hours, closed days, blocked dates, and active appointments
- \`POST /api/appointments\` — Validate slot conflict atomically, create appointment, return booking confirmation & WhatsApp payload
- \`GET /api/appointments/lookup?reference=...&phone=...\` — Fetch booking for customer self-service
- \`PATCH /api/appointments/:id/reschedule\` — Atomically move booking to a new open slot
- \`PATCH /api/appointments/:id/cancel\` — Cancel booking and release slot
- \`GET /api/admin/appointments\` / \`PATCH /api/admin/appointments/:id\` — Admin management endpoints behind authentication
- \`PUT /api/admin/services/:id\` / \`PUT /api/admin/hours\` — Manage services and business timings

---

## 8. Acceptance Criteria Before Launch
- Closed days (${closedDaysText}) are strictly unbookable across both customer UI and backend API.
- Concurrent booking requests for the same slot return \`409 Conflict\` with an actionable message to choose another time.
- WhatsApp links pre-populate the customer name, service, date, time, and reference code cleanly.
- All prices use ${profile.currencySymbol} (${profile.currency}) consistently with tabular numeric alignment.
- Admin dashboard supports full confirmation, rescheduling, cancellation, search, filtering, and CSV export.
`;
}

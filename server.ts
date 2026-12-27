import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MAPS_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'maps.google.com',
  'www.google.com',
  'google.com',
  'maps.google.co.in',
  'www.google.co.in',
  'maps.google.co.uk',
  'www.google.co.uk',
  'maps.google.ca',
  'www.google.ca',
  'maps.google.com.au',
  'www.google.com.au',
]);

function isAllowedMapsUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return ALLOWED_MAPS_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function extractHintsFromMapsUrl(rawUrl: string): {
  placeHint: string;
  latitude?: number;
  longitude?: number;
  cid?: string;
} {
  let placeHint = '';
  let latitude: number | undefined;
  let longitude: number | undefined;
  let cid: string | undefined;

  try {
    const u = new URL(rawUrl);
    const decodedPath = decodeURIComponent(u.pathname);

    // Match /maps/place/Business+Name/@lat,lng
    const placeMatch = decodedPath.match(/\/place\/([^/]+)/i);
    if (placeMatch?.[1]) {
      placeHint = placeMatch[1].replace(/\+/g, ' ').trim();
    }

    // Match /maps/search/Query
    if (!placeHint) {
      const searchMatch = decodedPath.match(/\/search\/([^/]+)/i);
      if (searchMatch?.[1]) {
        placeHint = searchMatch[1].replace(/\+/g, ' ').trim();
      }
    }

    // Query parameter fallback
    if (!placeHint) {
      const q = u.searchParams.get('q') || u.searchParams.get('query');
      if (q) placeHint = q.trim();
    }

    // Extract coordinates @lat,lng
    const coordMatch = rawUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lng = Number(coordMatch[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        latitude = lat;
        longitude = lng;
      }
    }

    // Alternate !3dlat!4dlng coordinates
    if (latitude === undefined || longitude === undefined) {
      const altCoord = rawUrl.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
      if (altCoord) {
        const lat = Number(altCoord[1]);
        const lng = Number(altCoord[2]);
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
          latitude = lat;
          longitude = lng;
        }
      }
    }

    const cidParam = u.searchParams.get('cid');
    if (cidParam && /^\d+$/.test(cidParam)) {
      cid = cidParam;
    }
  } catch {
    // Ignore parse errors
  }

  return { placeHint, latitude, longitude, cid };
}

async function resolveShortMapsUrl(rawUrl: string): Promise<string> {
  if (!isAllowedMapsUrl(rawUrl)) {
    return rawUrl;
  }

  let current = rawUrl;
  for (let hop = 0; hop < 4; hop++) {
    if (!isAllowedMapsUrl(current)) break;
    let parsedHost = '';
    try {
      parsedHost = new URL(current).hostname.toLowerCase();
    } catch {
      break;
    }

    // Only follow redirect for short links or google maps URLs lacking /place/
    const isShort = parsedHost === 'maps.app.goo.gl' || parsedHost === 'goo.gl';
    if (!isShort && current.includes('/place/')) {
      break;
    }
    if (!isShort) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; MapSpec/1.0)',
        },
      });
      const location = res.headers.get('location');
      if (location && res.status >= 300 && res.status < 400) {
        const nextUrl = new URL(location, current).toString();
        if (isAllowedMapsUrl(nextUrl)) {
          current = nextUrl;
          continue;
        }
      }
      break;
    } catch {
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  return current;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    (err as Error & { statusCode?: number }).statusCode = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractGroundingSources(interaction: Record<string, unknown>): Array<{
  name: string;
  url: string;
  reviewSnippets?: string[];
}> {
  const placesByUrl = new Map<
    string,
    { name: string; url: string; reviewSnippets?: string[] }
  >();

  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as Record<string, unknown>;

    if (s.type === 'google_maps_result' && Array.isArray(s.result)) {
      for (const res of s.result) {
        if (!res || typeof res !== 'object') continue;
        const places = (res as Record<string, unknown>).places;
        if (!Array.isArray(places)) continue;
        for (const place of places) {
          if (!place || typeof place !== 'object') continue;
          const p = place as Record<string, unknown>;
          const url = typeof p.url === 'string' ? p.url : '';
          if (!url) continue;
          const snippets = Array.isArray(p.review_snippets)
            ? p.review_snippets
                .map((sn) => {
                  if (typeof sn === 'string') return sn;
                  if (sn && typeof sn === 'object') {
                    const obj = sn as Record<string, unknown>;
                    return String(obj.text || obj.snippet || '');
                  }
                  return '';
                })
                .filter(Boolean)
            : undefined;
          placesByUrl.set(url, {
            name: typeof p.name === 'string' && p.name ? p.name : 'Google Maps Place',
            url,
            reviewSnippets: snippets && snippets.length > 0 ? snippets : undefined,
          });
        }
      }
    } else if (s.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (!block || typeof block !== 'object') continue;
        const b = block as Record<string, unknown>;
        if (b.type === 'text' && Array.isArray(b.annotations)) {
          for (const ann of b.annotations) {
            if (!ann || typeof ann !== 'object') continue;
            const a = ann as Record<string, unknown>;
            const url = typeof a.url === 'string' ? a.url : '';
            if (!url || placesByUrl.has(url)) continue;
            if (a.type === 'place_citation') {
              const snippets = Array.isArray(a.review_snippets)
                ? a.review_snippets.map((sn) => (typeof sn === 'string' ? sn : JSON.stringify(sn))).filter(Boolean)
                : undefined;
              placesByUrl.set(url, {
                name: typeof a.name === 'string' && a.name ? a.name : 'Google Maps Place',
                url,
                reviewSnippets: snippets && snippets.length > 0 ? snippets : undefined,
              });
            } else if (a.type === 'url_citation') {
              placesByUrl.set(url, {
                name: typeof a.title === 'string' && a.title ? a.title : url,
                url,
              });
            }
          }
        }
      }
    }
  }

  return Array.from(placesByUrl.values());
}

const PROFILE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Exact official business name.' },
    category: { type: 'string', description: 'Primary business category, e.g. Hair Salon, Dental Clinic, Auto Detailing Studio.' },
    address: { type: 'string', description: 'Full street address if grounded, otherwise best known location string.' },
    city: { type: 'string', description: 'City and country/region.' },
    phone: { type: 'string', description: 'Public business phone number if found, else empty string.' },
    whatsapp: { type: 'string', description: 'WhatsApp-formatted phone number if available or same as public phone, else empty string.' },
    website: { type: 'string', description: 'Official website URL if found, else empty string.' },
    googleMapsUrl: { type: 'string', description: 'Canonical Google Maps place URL.' },
    rating: { type: 'number', description: 'Numeric rating out of 5 if found, or 0 if unavailable.' },
    reviewCount: { type: 'integer', description: 'Total review count if found, or 0 if unavailable.' },
    priceLevel: { type: 'string', description: 'Short price tier like $$, $$$, Mid-range, Premium.' },
    currency: { type: 'string', description: '3-letter ISO currency code matching the business location, e.g. USD, INR, GBP, EUR, JPY, AED.' },
    currencySymbol: { type: 'string', description: 'Currency symbol matching currency, e.g. $, ₹, £, €, ¥.' },
    slotIntervalMinutes: { type: 'integer', description: 'Recommended booking slot interval: 15, 30, 45, or 60.' },
    highlights: {
      type: 'array',
      items: { type: 'string' },
      description: '4 to 6 concrete customer highlights and strengths grounded in the listing.',
    },
    services: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          category: { type: 'string' },
          description: { type: 'string' },
          durationMinutes: { type: 'integer' },
          price: { type: 'number' },
          source: { type: 'string', description: 'Either "listed" if mentioned in the profile data, or "suggested" if inferred for the booking template.' },
        },
        required: ['name', 'category', 'description', 'durationMinutes', 'price', 'source'],
      },
      description: '6 to 8 core services offered by this business with realistic durations and prices.',
    },
    hours: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          day: { type: 'string', description: 'Monday through Sunday.' },
          open: { type: 'string', description: '24-hour HH:MM or 12-hour format like 09:00 AM.' },
          close: { type: 'string', description: 'Closing time like 07:00 PM.' },
          closed: { type: 'boolean' },
        },
        required: ['day', 'open', 'close', 'closed'],
      },
      description: 'All 7 days Monday through Sunday in order.',
    },
    reviews: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          author: { type: 'string', description: 'Reviewer name if grounded, or "Verified Google Review" / "Customer Feedback Summary".' },
          rating: { type: 'number' },
          text: { type: 'string' },
          source: { type: 'string', description: '"grounded" if from real Maps snippets, or "summary" if summarizing sentiment.' },
        },
        required: ['author', 'rating', 'text', 'source'],
      },
      description: '3 to 4 review snippets grounded strictly in the Maps output.',
    },
    brand: {
      type: 'object',
      properties: {
        primaryColor: { type: 'string', description: 'Hex color for dark headings and primary brand ink suited to this business.' },
        secondaryColor: { type: 'string', description: 'Hex color for dark structural accents.' },
        accentColor: { type: 'string', description: 'Hex color for high-intent CTAs and active booking highlights.' },
        surfaceColor: { type: 'string', description: 'Soft neutral light canvas hex color (#FFFFFF to #F8F8F7 range).' },
        tone: { type: 'string', description: 'Concise description of brand voice and visual personality.' },
        displayFont: { type: 'string', description: 'Recommended Google Font display typeface suited to the brand.' },
        bodyFont: { type: 'string', description: 'Recommended Google Font body typeface.' },
        tagline: { type: 'string', description: 'Specific, restrained 5-8 word headline for the business homepage hero.' },
        heroSummary: { type: 'string', description: '2 concise sentences explaining what the business delivers and how easy it is to book.' },
        visualDirection: {
          type: 'array',
          items: { type: 'string' },
          description: '3 to 4 concrete photography and layout notes covering interior, exterior, and service shots.',
        },
        photoCategory: {
          type: 'string',
          description: 'Choose strictly one: "salon" (beauty, hair, spa, wellness, barbershop, nails), "clinic" (dental, medical, physio, dermatology, health), or "studio" (auto, fitness, coaching, photography, consulting, other).',
        },
      },
      required: [
        'primaryColor',
        'secondaryColor',
        'accentColor',
        'surfaceColor',
        'tone',
        'displayFont',
        'bodyFont',
        'tagline',
        'heroSummary',
        'visualDirection',
        'photoCategory',
      ],
    },
    recommendedStack: { type: 'string', description: 'Recommended production tech stack for this booking site.' },
    databaseSummary: { type: 'string', description: 'Short summary of database & backend setup for appointments, conflict prevention, and notifications.' },
    groundedNotes: { type: 'string', description: 'Brief transparent note explaining which details came directly from Google Maps and which were suggested as editable booking defaults.' },
  },
  required: [
    'name',
    'category',
    'address',
    'city',
    'phone',
    'whatsapp',
    'website',
    'googleMapsUrl',
    'rating',
    'reviewCount',
    'priceLevel',
    'currency',
    'currencySymbol',
    'slotIntervalMinutes',
    'highlights',
    'services',
    'hours',
    'reviews',
    'brand',
    'recommendedStack',
    'databaseSummary',
    'groundedNotes',
  ],
};

function ensureSevenDays(hours: unknown): Array<{ day: string; open: string; close: string; closed: boolean }> {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const list = Array.isArray(hours) ? hours : [];
  return days.map((dayName) => {
    const match = list.find(
      (item) =>
        item &&
        typeof item === 'object' &&
        String((item as Record<string, unknown>).day || '').toLowerCase().startsWith(dayName.toLowerCase().slice(0, 3))
    ) as Record<string, unknown> | undefined;
    if (match) {
      return {
        day: dayName,
        open: typeof match.open === 'string' && match.open ? match.open : '09:00 AM',
        close: typeof match.close === 'string' && match.close ? match.close : '06:00 PM',
        closed: Boolean(match.closed),
      };
    }
    return {
      day: dayName,
      open: '09:00 AM',
      close: '06:00 PM',
      closed: dayName === 'Sunday',
    };
  });
}

function sanitizeHex(hex: unknown, fallback: string): string {
  if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return hex.trim();
  }
  return fallback;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.post('/api/analyze', async (req, res) => {
  try {
    const rawInput = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
    const optionalWhatsApp = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim() : '';
    const optionalCurrency = typeof req.body?.currency === 'string' ? req.body.currency.trim() : '';

    if (!rawInput || rawInput.length < 3) {
      res.status(400).json({ error: 'Please paste a Google Maps business link or enter a business name and city.' });
      return;
    }

    if (rawInput.length > 1500) {
      res.status(400).json({ error: 'Input is too long. Please paste a single Google Maps link or business name.' });
      return;
    }

    const ai = getAiClient();

    const looksLikeUrl = /^https?:\/\//i.test(rawInput);
    let resolvedUrl = rawInput;
    let hints: { placeHint: string; latitude?: number; longitude?: number; cid?: string } = {
      placeHint: '',
    };

    if (looksLikeUrl) {
      resolvedUrl = await resolveShortMapsUrl(rawInput);
      hints = extractHintsFromMapsUrl(resolvedUrl);
    }

    const lookupQuery = hints.placeHint
      ? `${hints.placeHint}${hints.latitude && hints.longitude ? ` near ${hints.latitude.toFixed(4)}, ${hints.longitude.toFixed(4)}` : ''}`
      : rawInput;

    // Step 1: Google Maps Grounding via Interactions API (NO JSON response_format)
    const mapsTool: Record<string, unknown> = { type: 'google_maps' };
    if (hints.latitude !== undefined && hints.longitude !== undefined) {
      mapsTool.latitude = hints.latitude;
      mapsTool.longitude = hints.longitude;
    }

    const groundingPrompt = `Look up this real business on Google Maps and report every verifiable detail you find:
Input: ${lookupQuery}
${looksLikeUrl ? `Original link: ${resolvedUrl}` : ''}

Provide clearly:
1. Official business name, category, full street address, city/country.
2. Public phone number and website if listed.
3. Weekly opening hours and closed days.
4. Rating, review count, and price tier if available.
5. Core services, treatments, or offerings mentioned in the listing or reviews.
6. Customer review highlights, atmosphere, interior/visual feel, and what customers praise most.
Be strictly factual about what appears in Google Maps and state clearly when a detail (like individual service prices) is not explicitly listed.`;

    const mapsInteraction = await ai.interactions.create({
      model: 'gemini-helium',
      input: groundingPrompt,
      tools: [mapsTool as { type: 'google_maps' }],
      store: false,
    });

    const groundedText = mapsInteraction.output_text?.trim() || '';
    const groundingSources = extractGroundingSources(
      mapsInteraction as unknown as Record<string, unknown>
    );

    if (!groundedText && groundingSources.length === 0) {
      res.status(404).json({
        error: 'Could not locate details for that business on Google Maps. Try adding the business name and city.',
      });
      return;
    }

    const sourceSummary = groundingSources
      .map(
        (s) =>
          `- Name: ${s.name}\n  URL: ${s.url}${s.reviewSnippets?.length ? `\n  Review snippets: ${s.reviewSnippets.join(' | ')}` : ''}`
      )
      .join('\n');

    // Step 2: Structured synthesis into BusinessProfile JSON (no grounding tool here)
    const synthesisPrompt = `Convert the following Google Maps grounded business research into a clean structured JSON profile for building an appointment booking website.

User input: ${rawInput}
Resolved Maps URL: ${looksLikeUrl ? resolvedUrl : 'N/A'}
${optionalWhatsApp ? `Client-supplied WhatsApp override: ${optionalWhatsApp}` : ''}
${optionalCurrency ? `Preferred currency override: ${optionalCurrency}` : ''}

Grounded Google Maps Research:
${groundedText}

Grounded Place Sources:
${sourceSummary || 'None returned'}

Rules:
- Keep EVERY verifiable fact (name, address, phone, website, hours, rating, reviewCount, Google Maps URL) faithful to the grounded research. Do not fabricate phone numbers or websites if missing (leave empty string "").
- If individual service prices are not listed in the grounded research, provide realistic starting rates for the business's category and city, and mark their source as "suggested". Mark services confirmed by the listing as "listed".
- Infer a refined, high-taste, domain-authentic brand palette (no neon/purple defaults, no cliché templates). Keep surfaceColor very light neutral (#F8F8F7 to #FFFFFF).
- Choose photoCategory strictly from: "salon", "clinic", or "studio".
- Include all 7 days Monday–Sunday in hours.
- For reviews, use real snippets from the grounded research when present (source: "grounded"); otherwise synthesize honest sentiment summaries from the grounded research (source: "summary").
- Keep groundedNotes concise and transparent about which items came directly from Google Maps vs. which prices/slots are suggested editable defaults.`;

    const structuredInteraction = await ai.interactions.create({
      model: 'gemini-helium',
      input: synthesisPrompt,
      system_instruction:
        'You are a principal product designer and booking systems architect. Output strictly valid JSON matching the requested schema. Be factual, grounded, and refined.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: PROFILE_JSON_SCHEMA,
      },
      store: false,
    });

    const jsonText = structuredInteraction.output_text?.trim() || '{}';
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      res.status(502).json({
        error: 'The profile analysis returned an unreadable format. Please try again.',
      });
      return;
    }

    const currency = typeof parsed.currency === 'string' && parsed.currency ? parsed.currency.toUpperCase() : 'USD';
    const currencySymbol = typeof parsed.currencySymbol === 'string' && parsed.currencySymbol ? parsed.currencySymbol : '$';
    const rawBrand = (parsed.brand && typeof parsed.brand === 'object' ? parsed.brand : {}) as Record<string, unknown>;
    const photoCatRaw = String(rawBrand.photoCategory || 'studio').toLowerCase();
    const photoCategory: 'salon' | 'clinic' | 'studio' =
      photoCatRaw === 'salon' || photoCatRaw === 'clinic' ? photoCatRaw : 'studio';

    const rawPhone = typeof parsed.phone === 'string' ? parsed.phone : '';
    const rawWhatsapp = optionalWhatsApp || (typeof parsed.whatsapp === 'string' && parsed.whatsapp ? parsed.whatsapp : rawPhone);

    const primaryMapsUrl =
      groundingSources.find((s) => s.url.includes('google.com/maps') || s.url.includes('maps.google'))?.url ||
      (looksLikeUrl ? resolvedUrl : '') ||
      (typeof parsed.googleMapsUrl === 'string' ? parsed.googleMapsUrl : '');

    const rawServices = Array.isArray(parsed.services) ? parsed.services : [];
    const services = rawServices.map((s, idx) => {
      const item = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
      return {
        id: `svc-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
        name: typeof item.name === 'string' && item.name ? item.name : `Service ${idx + 1}`,
        category: typeof item.category === 'string' && item.category ? item.category : 'Signature',
        description: typeof item.description === 'string' ? item.description : 'Personalized session tailored to your needs.',
        durationMinutes: Number(item.durationMinutes) > 0 ? Math.round(Number(item.durationMinutes)) : 45,
        price: Number(item.price) >= 0 ? Number(item.price) : 50,
        currency,
        source: (item.source === 'listed' ? 'listed' : 'suggested') as 'listed' | 'suggested',
      };
    });

    const rawReviews = Array.isArray(parsed.reviews) ? parsed.reviews : [];
    const reviews = rawReviews
      .map((r) => {
        const item = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
        return {
          author: typeof item.author === 'string' && item.author ? item.author : 'Customer Feedback',
          rating: Number(item.rating) > 0 ? Math.min(5, Number(item.rating)) : 5,
          text: typeof item.text === 'string' ? item.text : '',
          source: (item.source === 'grounded' ? 'grounded' : 'summary') as 'grounded' | 'summary',
        };
      })
      .filter((r) => r.text.length > 0);

    const profile = {
      id: `biz-${crypto.randomUUID()}`,
      inputQuery: rawInput,
      analyzedAt: new Date().toISOString(),
      name: typeof parsed.name === 'string' && parsed.name ? parsed.name : hints.placeHint || rawInput,
      category: typeof parsed.category === 'string' && parsed.category ? parsed.category : 'Local Service Business',
      address: typeof parsed.address === 'string' ? parsed.address : '',
      city: typeof parsed.city === 'string' ? parsed.city : '',
      phone: rawPhone,
      whatsapp: rawWhatsapp,
      website: typeof parsed.website === 'string' ? parsed.website : '',
      googleMapsUrl: primaryMapsUrl,
      rating: Number(parsed.rating) > 0 ? Math.min(5, Number(parsed.rating)) : null,
      reviewCount: Number(parsed.reviewCount) > 0 ? Math.round(Number(parsed.reviewCount)) : null,
      priceLevel: typeof parsed.priceLevel === 'string' ? parsed.priceLevel : '',
      highlights: Array.isArray(parsed.highlights)
        ? parsed.highlights.map((h) => String(h)).filter(Boolean)
        : [],
      currency,
      currencySymbol,
      slotIntervalMinutes: [15, 30, 45, 60].includes(Number(parsed.slotIntervalMinutes))
        ? Number(parsed.slotIntervalMinutes)
        : 30,
      services,
      hours: ensureSevenDays(parsed.hours),
      reviews,
      brand: {
        primaryColor: sanitizeHex(rawBrand.primaryColor, '#18181B'),
        secondaryColor: sanitizeHex(rawBrand.secondaryColor, '#27272A'),
        accentColor: sanitizeHex(rawBrand.accentColor, '#1D4ED8'),
        surfaceColor: sanitizeHex(rawBrand.surfaceColor, '#F8F9FB'),
        tone: typeof rawBrand.tone === 'string' && rawBrand.tone ? rawBrand.tone : 'Calm, modern, and hospitality-driven',
        displayFont: typeof rawBrand.displayFont === 'string' && rawBrand.displayFont ? rawBrand.displayFont : 'Bricolage Grotesque',
        bodyFont: typeof rawBrand.bodyFont === 'string' && rawBrand.bodyFont ? rawBrand.bodyFont : 'DM Sans',
        tagline: typeof rawBrand.tagline === 'string' && rawBrand.tagline ? rawBrand.tagline : 'Book your next visit in minutes',
        heroSummary:
          typeof rawBrand.heroSummary === 'string' && rawBrand.heroSummary
            ? rawBrand.heroSummary
            : 'Explore our services, view real-time availability, and confirm your appointment online with instant WhatsApp updates.',
        visualDirection: Array.isArray(rawBrand.visualDirection)
          ? rawBrand.visualDirection.map((v) => String(v)).filter(Boolean)
          : [],
        photoCategory,
      },
      recommendedStack:
        typeof parsed.recommendedStack === 'string' && parsed.recommendedStack
          ? parsed.recommendedStack
          : 'React + TypeScript + Tailwind CSS, Node.js/Express API, PostgreSQL or Firestore',
      databaseSummary:
        typeof parsed.databaseSummary === 'string' && parsed.databaseSummary
          ? parsed.databaseSummary
          : 'Relational appointments table with unique slot conflict protection, service catalog CRUD, and admin authentication.',
      groundingSources,
      groundedNotes:
        typeof parsed.groundedNotes === 'string'
          ? parsed.groundedNotes
          : 'Business identity and availability signals are grounded in Google Maps. Suggested pricing can be refined directly before building.',
    };

    res.json({ profile });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unable to analyze the Google Maps profile right now.';
    const statusCode =
      typeof (err as { statusCode?: number; status?: number })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    console.error('[MapSpec /api/analyze]', err);
    res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({ error: message });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MapSpec server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

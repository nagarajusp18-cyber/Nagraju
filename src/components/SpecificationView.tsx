import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Plus,
  Trash2,
} from 'lucide-react';
import type { BusinessProfile, DaySchedule, ServiceItem } from '../types';
import { buildWebsitePrompt } from '../lib/promptBuilder';
import { MarkdownViewer } from './MarkdownViewer';

interface SpecificationViewProps {
  profile: BusinessProfile;
  onUpdateProfile: (next: BusinessProfile) => void;
  onOpenPreview: () => void;
}

type SpecTab = 'rendered' | 'markdown' | 'edit';

export function SpecificationView({
  profile,
  onUpdateProfile,
  onOpenPreview,
}: SpecificationViewProps) {
  const [activeTab, setActiveTab] = useState<SpecTab>('rendered');
  const [copied, setCopied] = useState(false);

  const markdown = useMemo(() => buildWebsitePrompt(profile), [profile]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback
      const ta = document.createElement('textarea');
      ta.value = markdown;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-booking-spec.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const updateField = <K extends keyof BusinessProfile>(
    key: K,
    value: BusinessProfile[K]
  ) => {
    onUpdateProfile({ ...profile, [key]: value });
  };

  const updateBrand = <K extends keyof BusinessProfile['brand']>(
    key: K,
    value: BusinessProfile['brand'][K]
  ) => {
    onUpdateProfile({
      ...profile,
      brand: { ...profile.brand, [key]: value },
    });
  };

  const updateHour = (idx: number, patch: Partial<DaySchedule>) => {
    const nextHours = profile.hours.map((h, i) => (i === idx ? { ...h, ...patch } : h));
    onUpdateProfile({ ...profile, hours: nextHours });
  };

  const updateService = (idx: number, patch: Partial<ServiceItem>) => {
    const nextServices = profile.services.map((s, i) =>
      i === idx ? { ...s, ...patch } : s
    );
    onUpdateProfile({ ...profile, services: nextServices });
  };

  const addService = () => {
    const newSvc: ServiceItem = {
      id: `svc-${Date.now()}`,
      name: 'New Service',
      category: 'Signature',
      description: 'Describe what this appointment includes.',
      durationMinutes: 45,
      price: 50,
      currency: profile.currency,
      source: 'suggested',
    };
    onUpdateProfile({ ...profile, services: [...profile.services, newSvc] });
  };

  const removeService = (idx: number) => {
    onUpdateProfile({
      ...profile,
      services: profile.services.filter((_, i) => i !== idx),
    });
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-8 md:py-10 animate-settle">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Sticky Business Summary Sidebar */}
        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-24 space-y-6">
          <div className="bg-white border border-[#E4E7EC] rounded-lg p-5 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs text-[#667085]">{profile.category}</p>
              <h2 className="font-display text-xl font-bold tracking-tight text-[#111318] leading-snug">
                {profile.name}
              </h2>
              {profile.rating && (
                <p className="text-xs text-[#475467] tabular-nums">
                  {profile.rating.toFixed(1)} / 5
                  {profile.reviewCount ? ` · ${profile.reviewCount.toLocaleString()} reviews` : ''}
                  {profile.priceLevel ? ` · ${profile.priceLevel}` : ''}
                </p>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-[#EAECF0] text-xs text-[#475467]">
              {profile.address && <p>{profile.address}</p>}
              {profile.phone && (
                <p className="font-mono text-[#111318] tabular-nums">{profile.phone}</p>
              )}
              {profile.website && (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline break-all"
                >
                  {profile.website.replace(/^https?:\/\//, '')}
                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                </a>
              )}
            </div>

            {/* Color Palette Swatches */}
            <div className="pt-3 border-t border-[#EAECF0] space-y-2">
              <p className="text-xs font-medium text-[#475467]">Brand Palette</p>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: 'Primary', hex: profile.brand.primaryColor },
                  { label: 'Second', hex: profile.brand.secondaryColor },
                  { label: 'Accent', hex: profile.brand.accentColor },
                  { label: 'Surface', hex: profile.brand.surfaceColor },
                ].map((sw) => (
                  <div key={sw.label} className="space-y-1">
                    <div
                      className="h-7 rounded border border-[#D0D5DD]"
                      style={{ backgroundColor: sw.hex }}
                      title={sw.hex}
                    />
                    <p className="font-mono text-[10px] text-[#667085] uppercase">{sw.hex}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[#EAECF0] space-y-2">
              <button
                type="button"
                onClick={handleCopy}
                className="w-full h-10 px-4 rounded-md bg-[#111318] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Copied Prompt
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy Full Prompt
                  </>
                )}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="h-9 px-3 rounded-md bg-white border border-[#D0D5DD] text-[#344054] text-xs font-medium flex items-center justify-center gap-1.5 hover:border-[#111318] hover:text-[#111318] transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download .md
                </button>
                <button
                  type="button"
                  onClick={onOpenPreview}
                  className="h-9 px-3 rounded-md bg-[#EFF4FF] border border-[#C7D7FE] text-[#1D4ED8] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#E0EAFF] transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  Live Site
                </button>
              </div>
            </div>
          </div>

          {/* Grounded Google Maps Sources */}
          <div className="bg-white border border-[#E4E7EC] rounded-lg p-5 space-y-3">
            <h3 className="text-xs font-semibold text-[#111318]">
              Google Maps Sources
            </h3>
            {profile.groundingSources.length > 0 ? (
              <ul className="space-y-2 text-xs">
                {profile.groundingSources.map((src) => (
                  <li key={src.url}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-start gap-1.5 text-[#1D4ED8] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
                      <span>{src.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : profile.googleMapsUrl ? (
              <a
                href={profile.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-[#1D4ED8] hover:underline"
              >
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                Open on Google Maps
              </a>
            ) : (
              <p className="text-xs text-[#667085]">No external Maps URL attached.</p>
            )}
            <p className="text-xs leading-relaxed text-[#667085] pt-2 border-t border-[#EAECF0]">
              {profile.groundedNotes}
            </p>
          </div>
        </aside>

        {/* Right Main Specification Panel */}
        <section className="lg:col-span-8 xl:col-span-9 space-y-5">
          {/* Interactive Segmented Tab Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex items-center gap-1 p-1 bg-[#EAECF0] rounded-lg">
              {([
                { id: 'rendered', label: 'Rendered Spec' },
                { id: 'markdown', label: 'Raw Markdown' },
                { id: 'edit', label: 'Edit Profile' },
              ] as Array<{ id: SpecTab; label: string }>).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-white text-[#111318] shadow-[0_1px_2px_rgba(16,24,40,0.06)]'
                      : 'text-[#475467] hover:text-[#111318]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-[#667085] tabular-nums">
              {profile.services.length} services · {markdown.split(/\s+/).length.toLocaleString()} words
            </p>
          </div>

          {activeTab === 'rendered' && (
            <article className="bg-white border border-[#E4E7EC] rounded-lg p-6 md:p-9">
              <MarkdownViewer markdown={markdown} />
            </article>
          )}

          {activeTab === 'markdown' && (
            <div className="bg-[#111318] text-[#E4E7EC] rounded-lg p-5 md:p-6 overflow-x-auto">
              <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
                {markdown}
              </pre>
            </div>
          )}

          {activeTab === 'edit' && (
            <div className="bg-white border border-[#E4E7EC] rounded-lg divide-y divide-[#EAECF0]">
              {/* Identity */}
              <div className="p-6 space-y-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#111318]">
                    01. Business Identity &amp; WhatsApp
                  </h3>
                  <p className="text-xs text-[#667085] mt-0.5">
                    Edits immediately update the generated prompt and live booking preview.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475467]">Business Name</span>
                    <input
                      type="text"
                      value={profile.name}
                      onChange={(e) => updateField('name', e.target.value)}
                      className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475467]">Category</span>
                    <input
                      type="text"
                      value={profile.category}
                      onChange={(e) => updateField('category', e.target.value)}
                      className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 md:col-span-2">
                    <span className="text-xs font-medium text-[#475467]">Street Address</span>
                    <input
                      type="text"
                      value={profile.address}
                      onChange={(e) => updateField('address', e.target.value)}
                      className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475467]">Phone</span>
                    <input
                      type="text"
                      value={profile.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                      className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475467]">WhatsApp Number</span>
                    <input
                      type="text"
                      value={profile.whatsapp}
                      onChange={(e) => updateField('whatsapp', e.target.value)}
                      placeholder="+1 555 000 0000"
                      className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475467]">Currency Symbol</span>
                    <input
                      type="text"
                      value={profile.currencySymbol}
                      onChange={(e) => updateField('currencySymbol', e.target.value)}
                      className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475467]">Slot Interval (minutes)</span>
                    <select
                      value={profile.slotIntervalMinutes}
                      onChange={(e) => updateField('slotIntervalMinutes', Number(e.target.value))}
                      className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] bg-white focus:border-[#1D4ED8] focus:outline-none"
                    >
                      <option value={15}>15 minutes</option>
                      <option value={30}>30 minutes</option>
                      <option value={45}>45 minutes</option>
                      <option value={60}>60 minutes</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Branding */}
              <div className="p-6 space-y-4">
                <h3 className="font-display text-base font-semibold text-[#111318]">
                  02. Branding &amp; Hero Copy
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="space-y-1 md:col-span-2">
                    <span className="text-xs font-medium text-[#475467]">Homepage Tagline</span>
                    <input
                      type="text"
                      value={profile.brand.tagline}
                      onChange={(e) => updateBrand('tagline', e.target.value)}
                      className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 md:col-span-2">
                    <span className="text-xs font-medium text-[#475467]">Hero Summary</span>
                    <textarea
                      rows={2}
                      value={profile.brand.heroSummary}
                      onChange={(e) => updateBrand('heroSummary', e.target.value)}
                      className="w-full p-3 text-sm border border-[#D0D5DD] rounded-md text-[#111318] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475467]">Primary Color</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={profile.brand.primaryColor}
                        onChange={(e) => updateBrand('primaryColor', e.target.value)}
                        className="w-10 h-10 rounded border border-[#D0D5DD] cursor-pointer"
                      />
                      <input
                        type="text"
                        value={profile.brand.primaryColor}
                        onChange={(e) => updateBrand('primaryColor', e.target.value)}
                        className="flex-1 h-10 px-3 font-mono text-xs border border-[#D0D5DD] rounded-md text-[#111318]"
                      />
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475467]">Accent Color</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={profile.brand.accentColor}
                        onChange={(e) => updateBrand('accentColor', e.target.value)}
                        className="w-10 h-10 rounded border border-[#D0D5DD] cursor-pointer"
                      />
                      <input
                        type="text"
                        value={profile.brand.accentColor}
                        onChange={(e) => updateBrand('accentColor', e.target.value)}
                        className="flex-1 h-10 px-3 font-mono text-xs border border-[#D0D5DD] rounded-md text-[#111318]"
                      />
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#475467]">Preview Photography Style</span>
                    <select
                      value={profile.brand.photoCategory}
                      onChange={(e) =>
                        updateBrand('photoCategory', e.target.value as 'salon' | 'clinic' | 'studio')
                      }
                      className="w-full h-10 px-3 text-sm border border-[#D0D5DD] rounded-md bg-white text-[#111318]"
                    >
                      <option value="salon">Salon, Spa &amp; Wellness</option>
                      <option value="clinic">Clinic, Dental &amp; Healthcare</option>
                      <option value="studio">Studio, Automotive &amp; General</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Services */}
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="font-display text-base font-semibold text-[#111318]">
                    03. Services &amp; Pricing
                  </h3>
                  <button
                    type="button"
                    onClick={addService}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF4FF] rounded-md hover:bg-[#E0EAFF] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add Service
                  </button>
                </div>
                <div className="space-y-3">
                  {profile.services.map((svc, idx) => (
                    <div
                      key={svc.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2.5 p-3.5 rounded-lg bg-[#F8F9FB] border border-[#EAECF0] items-center"
                    >
                      <input
                        type="text"
                        value={svc.name}
                        onChange={(e) => updateService(idx, { name: e.target.value })}
                        aria-label="Service name"
                        className="md:col-span-4 h-9 px-2.5 text-sm bg-white border border-[#D0D5DD] rounded text-[#111318]"
                      />
                      <input
                        type="text"
                        value={svc.category}
                        onChange={(e) => updateService(idx, { category: e.target.value })}
                        aria-label="Service category"
                        className="md:col-span-3 h-9 px-2.5 text-xs bg-white border border-[#D0D5DD] rounded text-[#344054]"
                      />
                      <input
                        type="number"
                        min={10}
                        step={5}
                        value={svc.durationMinutes}
                        onChange={(e) => updateService(idx, { durationMinutes: Number(e.target.value) })}
                        aria-label="Duration minutes"
                        className="md:col-span-2 h-9 px-2.5 font-mono text-xs bg-white border border-[#D0D5DD] rounded text-[#111318] tabular-nums"
                      />
                      <input
                        type="number"
                        min={0}
                        value={svc.price}
                        onChange={(e) => updateService(idx, { price: Number(e.target.value) })}
                        aria-label="Service price"
                        className="md:col-span-2 h-9 px-2.5 font-mono text-xs bg-white border border-[#D0D5DD] rounded text-[#111318] tabular-nums"
                      />
                      <div className="md:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeService(idx)}
                          aria-label={`Remove ${svc.name}`}
                          className="p-2 text-[#667085] hover:text-[#DC2626] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Timings */}
              <div className="p-6 space-y-4">
                <h3 className="font-display text-base font-semibold text-[#111318]">
                  04. Business Timings
                </h3>
                <div className="divide-y divide-[#EAECF0]">
                  {profile.hours.map((h, idx) => (
                    <div
                      key={h.day}
                      className="py-2.5 grid grid-cols-12 gap-3 items-center text-sm"
                    >
                      <span className="col-span-4 sm:col-span-3 font-medium text-[#111318]">
                        {h.day}
                      </span>
                      <label className="col-span-4 sm:col-span-3 inline-flex items-center gap-2 text-xs text-[#475467] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={h.closed}
                          onChange={(e) => updateHour(idx, { closed: e.target.checked })}
                          className="rounded border-[#D0D5DD] text-[#1D4ED8]"
                        />
                        Closed
                      </label>
                      {!h.closed ? (
                        <div className="col-span-12 sm:col-span-6 flex items-center gap-2">
                          <input
                            type="text"
                            value={h.open}
                            onChange={(e) => updateHour(idx, { open: e.target.value })}
                            aria-label={`${h.day} opening time`}
                            className="flex-1 h-9 px-2.5 font-mono text-xs border border-[#D0D5DD] rounded text-[#111318]"
                          />
                          <span className="text-xs text-[#98A2B3]">to</span>
                          <input
                            type="text"
                            value={h.close}
                            onChange={(e) => updateHour(idx, { close: e.target.value })}
                            aria-label={`${h.day} closing time`}
                            className="flex-1 h-9 px-2.5 font-mono text-xs border border-[#D0D5DD] rounded text-[#111318]"
                          />
                        </div>
                      ) : (
                        <span className="col-span-12 sm:col-span-6 text-xs text-[#98A2B3]">
                          Blocked on booking calendar
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

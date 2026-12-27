import { useState, type FormEvent } from 'react';
import { ArrowRight, Link2, Loader2, SlidersHorizontal, AlertCircle, Check } from 'lucide-react';

interface AnalyzeViewProps {
  isAnalyzing: boolean;
  analysisStage: number;
  error: string | null;
  onAnalyze: (input: string, whatsapp?: string, currency?: string) => void;
  onClearError: () => void;
}

const HERO_IMAGE = '/src/assets/images/hero_studio_workspace_1798353544567.jpg';

const ANALYSIS_STAGES = [
  'Resolving Google Maps link and coordinates',
  'Fetching verified business profile, hours, and reviews',
  'Extracting services, pricing structure, and brand direction',
  'Compiling booking website specification and live preview',
];

const ANALYSIS_PILLARS = [
  {
    num: '01.',
    title: 'Business Identity',
    detail: 'Name, category, street address, phone, website, and verified Maps URL.',
  },
  {
    num: '02.',
    title: 'Services & Pricing',
    detail: 'Structured treatment menu with durations, categories, and clear rate tags.',
  },
  {
    num: '03.',
    title: 'Business Timings',
    detail: 'Weekly schedule and closed days enforced inside the live slot picker.',
  },
  {
    num: '04.',
    title: 'Photos & Visuals',
    detail: 'Interior, exterior, and service photography direction tuned to the venue.',
  },
  {
    num: '05.',
    title: 'Branding System',
    detail: 'Category-matched color palette, typography pairing, and restrained voice.',
  },
  {
    num: '06.',
    title: 'Reviews & Trust',
    detail: 'Customer highlights and grounded review snippets adjacent to booking.',
  },
];

const SAMPLE_LOOKUPS = [
  { label: 'Toni & Guy Indiranagar, Bengaluru', query: 'Toni & Guy Indiranagar Bengaluru' },
  { label: 'Third Space Soho, London', query: 'Third Space Soho London' },
  { label: 'Drybar Flatiron, New York', query: 'Drybar Flatiron New York' },
];

export function AnalyzeView({
  isAnalyzing,
  analysisStage,
  error,
  onAnalyze,
  onClearError,
}: AnalyzeViewProps) {
  const [input, setInput] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [whatsapp, setWhatsapp] = useState('');
  const [currency, setCurrency] = useState('');
  const [imageFailed, setImageFailed] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isAnalyzing) return;
    onAnalyze(input.trim(), whatsapp.trim() || undefined, currency.trim() || undefined);
  };

  return (
    <div className="animate-settle">
      {/* Primary Hero Split */}
      <section className="max-w-[1280px] mx-auto px-5 md:px-8 pt-10 pb-12 md:pt-14 md:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left column: Focal Headline + Google Maps Input */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <p className="text-xs font-medium tracking-wide text-[#1D4ED8]">
                Google Maps to Booking Specification
              </p>
              <h1
                className="font-display text-[#111318] font-bold tracking-tight leading-[1.08]"
                style={{ fontSize: 'clamp(2.15rem, 3.8vw, 3.4rem)', textWrap: 'balance' }}
              >
                Paste a Maps link. Get a full booking spec and live site.
              </h1>
              <p className="text-[15px] md:text-base leading-relaxed text-[#475467] max-w-[54ch]">
                Analyze any real Google Maps business profile to produce a complete, ready-to-build appointment booking prompt—paired with an interactive preview styled for that business.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="bg-white border border-[#D0D5DD] rounded-lg p-1.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] focus-within:border-[#1D4ED8] focus-within:ring-2 focus-within:ring-[#1D4ED8]/15 transition-all">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center gap-2.5 flex-1 px-3 py-2 min-w-0">
                    <Link2 className="w-4 h-4 text-[#667085] shrink-0" aria-hidden="true" />
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => {
                        setInput(e.target.value);
                        if (error) onClearError();
                      }}
                      placeholder="Paste Google Maps URL or business name + city"
                      aria-label="Google Maps business link or business name and city"
                      disabled={isAnalyzing}
                      className="w-full bg-transparent text-sm text-[#111318] placeholder:text-[#98A2B3] focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isAnalyzing || input.trim().length < 3}
                    className="h-11 px-5 rounded-md bg-[#111318] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] disabled:bg-[#98A2B3] disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        Analyzing
                      </>
                    ) : (
                      <>
                        Analyze Profile
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#667085]">
                <button
                  type="button"
                  onClick={() => setShowOptions((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 font-medium text-[#475467] hover:text-[#111318] transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  {showOptions ? 'Hide optional overrides' : 'Optional WhatsApp & currency override'}
                </button>
                <span>Supports maps.app.goo.gl &amp; google.com/maps</span>
              </div>

              {showOptions && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#475467]">WhatsApp Number (optional)</span>
                    <input
                      type="text"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="+1 555 234 5678"
                      disabled={isAnalyzing}
                      className="w-full h-10 px-3 text-sm bg-white border border-[#D0D5DD] rounded-md text-[#111318] placeholder:text-[#98A2B3] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#475467]">Preferred Currency (optional)</span>
                    <input
                      type="text"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      placeholder="USD, INR, GBP, EUR"
                      disabled={isAnalyzing}
                      className="w-full h-10 px-3 text-sm bg-white border border-[#D0D5DD] rounded-md text-[#111318] placeholder:text-[#98A2B3] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </label>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B]"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {isAnalyzing && (
                <div className="pt-2 space-y-2.5 border-t border-[#E4E7EC]">
                  <p className="text-xs font-medium text-[#475467]">
                    Analyzing business listing with live Google Maps grounding
                  </p>
                  <ol className="space-y-1.5">
                    {ANALYSIS_STAGES.map((stage, idx) => {
                      const done = idx < analysisStage;
                      const current = idx === analysisStage;
                      return (
                        <li
                          key={stage}
                          className={`flex items-center gap-2 text-xs transition-colors ${
                            done
                              ? 'text-[#15803D]'
                              : current
                              ? 'text-[#111318] font-medium'
                              : 'text-[#98A2B3]'
                          }`}
                        >
                          {done ? (
                            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : current ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[#1D4ED8]" aria-hidden="true" />
                          ) : (
                            <span className="w-3.5 h-3.5 shrink-0 text-center font-mono text-[10px]">
                              {idx + 1}
                            </span>
                          )}
                          <span>{stage}</span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}

              {!isAnalyzing && (
                <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#667085]">
                  <span>Try a real lookup:</span>
                  {SAMPLE_LOOKUPS.map((sample) => (
                    <button
                      key={sample.query}
                      type="button"
                      onClick={() => {
                        setInput(sample.query);
                        onAnalyze(sample.query, whatsapp.trim() || undefined, currency.trim() || undefined);
                      }}
                      className="text-[#111318] underline decoration-[#D0D5DD] underline-offset-4 hover:decoration-[#1D4ED8] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              )}
            </form>
          </div>

          {/* Right column: Full-height editorial studio photograph */}
          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] sm:min-h-[360px] lg:min-h-[440px] rounded-xl overflow-hidden bg-[#EAECF0] border border-[#E4E7EC]">
              {!imageFailed ? (
                <img
                  src={HERO_IMAGE}
                  alt="Architectural studio workspace drafting a booking website layout"
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#F1F5F9] via-[#E2E8F0] to-[#CBD5E1] flex items-center justify-center p-8 text-center">
                  <div className="space-y-2 max-w-xs">
                    <p className="font-display text-lg font-semibold text-[#111318]">
                      Grounded Booking Blueprints
                    </p>
                    <p className="text-xs text-[#475467]">
                      Turn verified business hours, services, and reviews into a production specification.
                    </p>
                  </div>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/25 to-transparent flex items-end p-5 md:p-6">
                <p className="text-xs md:text-sm text-white/95 font-medium leading-snug max-w-md">
                  Every specification pairs verified Google Maps data with a live booking site and admin desk preview.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6-Pillar Analysis Strip */}
      <section className="border-y border-[#E4E7EC] bg-white">
        <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#111318]">
              What MapSpec extracts and builds
            </h2>
            <p className="text-sm text-[#667085] max-w-md">
              Six profile pillars mapped directly into an 11-module website specification, ready to hand off or inspect live.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-8">
            {ANALYSIS_PILLARS.map((pillar) => (
              <div key={pillar.num} className="space-y-2 pt-4 border-t border-[#EAECF0]">
                <h3 className="font-display text-base font-semibold text-[#111318]">
                  <span className="font-mono text-xs font-medium text-[#1D4ED8] mr-2 tabular-nums">
                    {pillar.num}
                  </span>
                  {pillar.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#475467]">
                  {pillar.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

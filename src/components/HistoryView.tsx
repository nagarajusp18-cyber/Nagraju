import { ArrowUpRight, Trash2 } from 'lucide-react';
import type { BusinessProfile } from '../types';

interface HistoryViewProps {
  profiles: BusinessProfile[];
  activeProfileId: string | null;
  onSelectProfile: (id: string, target: 'specification' | 'preview') => void;
  onDeleteProfile: (id: string) => void;
  onNewAnalysis: () => void;
}

export function HistoryView({
  profiles,
  activeProfileId,
  onSelectProfile,
  onDeleteProfile,
  onNewAnalysis,
}: HistoryViewProps) {
  return (
    <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-10 space-y-6 animate-settle">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[#111318]">
            Saved Analyses
          </h1>
          <p className="text-sm text-[#667085]">
            Reopen any client specification or launch its interactive booking website preview.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewAnalysis}
          className="h-10 px-4 rounded-md bg-[#111318] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          Analyze Another Business
        </button>
      </div>

      {profiles.length === 0 ? (
        <div className="bg-white border border-[#E4E7EC] rounded-lg p-12 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-[#111318]">
            No analyzed profiles yet
          </p>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            Paste a client&apos;s Google Maps link to generate their tailored booking specification and save it here automatically.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onNewAnalysis}
              className="px-4 py-2 text-xs font-semibold bg-[#1D4ED8] text-white rounded-md hover:bg-[#1E40AF] transition-colors cursor-pointer"
            >
              Analyze First Profile
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-[#F8F9FB] border-b border-[#E4E7EC] text-xs font-medium text-[#475467]">
                <tr>
                  <th className="px-5 py-3">Business</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">City</th>
                  <th className="px-5 py-3 text-right">Services</th>
                  <th className="px-5 py-3">Analyzed</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {profiles.map((p) => {
                  const isCurrent = p.id === activeProfileId;
                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-[#F8F9FB] transition-colors ${
                        isCurrent ? 'bg-[#F8FAFF]' : ''
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            className="w-3 h-3 rounded-sm border border-black/10 shrink-0"
                            style={{ backgroundColor: p.brand.accentColor }}
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-medium text-[#111318]">{p.name}</p>
                            {p.rating && (
                              <p className="text-xs text-[#667085] tabular-nums">
                                {p.rating.toFixed(1)} / 5
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#475467]">{p.category}</td>
                      <td className="px-5 py-3.5 text-xs text-[#475467]">{p.city || '—'}</td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-[#111318] tabular-nums">
                        {p.services.length}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#667085] tabular-nums whitespace-nowrap">
                        {new Date(p.analyzedAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onSelectProfile(p.id, 'specification')}
                            className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                          >
                            Spec
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectProfile(p.id, 'preview')}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#111318] hover:text-[#1D4ED8] cursor-pointer"
                          >
                            Preview
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProfile(p.id)}
                            aria-label={`Delete ${p.name}`}
                            className="p-1 text-[#98A2B3] hover:text-[#DC2626] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

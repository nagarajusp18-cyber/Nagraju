import type { StudioView } from '../types';

interface TopBarProps {
  activeView: StudioView;
  hasProfile: boolean;
  historyCount: number;
  onNavigate: (view: StudioView) => void;
  onNewAnalysis: () => void;
}

export function TopBar({
  activeView,
  hasProfile,
  historyCount,
  onNavigate,
  onNewAnalysis,
}: TopBarProps) {
  const links: Array<{ id: StudioView; label: string; disabled?: boolean }> = [
    { id: 'analyze', label: 'Analyze' },
    { id: 'specification', label: 'Specification', disabled: !hasProfile },
    { id: 'preview', label: 'Live Preview', disabled: !hasProfile },
    { id: 'history', label: historyCount > 0 ? `History (${historyCount})` : 'History' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F8F9FB]/95 backdrop-blur-sm border-b border-[#E4E7EC]">
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('analyze')}
          className="font-display text-lg font-bold tracking-tight text-[#111318] whitespace-nowrap shrink-0 cursor-pointer"
        >
          MapSpec
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {links.map((link) => {
            const isActive = activeView === link.id;
            return (
              <button
                key={link.id}
                type="button"
                disabled={link.disabled}
                onClick={() => onNavigate(link.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:text-[#98A2B3] ${
                  isActive
                    ? 'text-[#111318]'
                    : 'text-[#667085] hover:text-[#111318]'
                }`}
              >
                {link.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#1D4ED8]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewAnalysis}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Analysis
          </button>
        </div>
      </div>

      {/* Compact mobile single-line nav */}
      <div className="md:hidden border-t border-[#E4E7EC] px-5 flex items-center gap-5 overflow-x-auto">
        {links.map((link) => {
          const isActive = activeView === link.id;
          return (
            <button
              key={link.id}
              type="button"
              disabled={link.disabled}
              onClick={() => onNavigate(link.id)}
              className={`py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer disabled:text-[#98A2B3] ${
                isActive
                  ? 'border-[#1D4ED8] text-[#111318]'
                  : 'border-transparent text-[#667085]'
              }`}
            >
              {link.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}

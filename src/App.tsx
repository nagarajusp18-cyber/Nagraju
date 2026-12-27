/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import type { BookingRecord, BusinessProfile, StudioView } from './types';
import { loadBookings, loadProfiles, saveBookings, saveProfiles } from './lib/storage';
import { TopBar } from './components/TopBar';
import { AnalyzeView } from './components/AnalyzeView';
import { SpecificationView } from './components/SpecificationView';
import { LivePreviewView } from './components/LivePreviewView';
import { HistoryView } from './components/HistoryView';

export default function App() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>(() => loadProfiles());
  const [activeProfileId, setActiveProfileId] = useState<string | null>(() => {
    const initial = loadProfiles();
    return initial[0]?.id ?? null;
  });
  const [bookings, setBookings] = useState<BookingRecord[]>(() => loadBookings());
  const [activeView, setActiveView] = useState<StudioView>('analyze');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStage, setAnalysisStage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const stageTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveProfiles(profiles);
  }, [profiles]);

  useEffect(() => {
    saveBookings(bookings);
  }, [bookings]);

  useEffect(() => {
    return () => {
      if (stageTimerRef.current !== null) {
        window.clearInterval(stageTimerRef.current);
      }
    };
  }, []);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null;

  const handleAnalyze = async (input: string, whatsapp?: string, currency?: string) => {
    setError(null);
    setIsAnalyzing(true);
    setAnalysisStage(0);

    if (stageTimerRef.current !== null) {
      window.clearInterval(stageTimerRef.current);
    }
    stageTimerRef.current = window.setInterval(() => {
      setAnalysisStage((prev) => (prev < 3 ? prev + 1 : prev));
    }, 2400);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, whatsapp, currency }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.profile) {
        throw new Error(
          typeof payload?.error === 'string' && payload.error
            ? payload.error
            : 'Unable to analyze that Google Maps business profile right now.'
        );
      }

      const newProfile = payload.profile as BusinessProfile;
      setAnalysisStage(3);
      setProfiles((prev) => [newProfile, ...prev]);
      setActiveProfileId(newProfile.id);
      setActiveView('specification');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong while analyzing the business profile.'
      );
    } finally {
      if (stageTimerRef.current !== null) {
        window.clearInterval(stageTimerRef.current);
        stageTimerRef.current = null;
      }
      setIsAnalyzing(false);
    }
  };

  const handleUpdateProfile = (next: BusinessProfile) => {
    setProfiles((prev) => prev.map((p) => (p.id === next.id ? next : p)));
  };

  const handleDeleteProfile = (id: string) => {
    setProfiles((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      if (activeProfileId === id) {
        setActiveProfileId(remaining[0]?.id ?? null);
        if (remaining.length === 0) {
          setActiveView('analyze');
        }
      }
      return remaining;
    });
    setBookings((prev) => prev.filter((b) => b.businessId !== id));
  };

  const handleCreateBooking = (booking: BookingRecord) => {
    setBookings((prev) => [booking, ...prev]);
  };

  const handleUpdateBooking = (id: string, patch: Partial<BookingRecord>) => {
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FB] text-[#111318]">
      <TopBar
        activeView={activeView}
        hasProfile={Boolean(activeProfile)}
        historyCount={profiles.length}
        onNavigate={(view) => {
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onNewAnalysis={() => {
          setError(null);
          setActiveView('analyze');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <main className="flex-1">
        {activeView === 'analyze' && (
          <AnalyzeView
            isAnalyzing={isAnalyzing}
            analysisStage={analysisStage}
            error={error}
            onAnalyze={handleAnalyze}
            onClearError={() => setError(null)}
          />
        )}

        {activeView === 'specification' && activeProfile && (
          <SpecificationView
            profile={activeProfile}
            onUpdateProfile={handleUpdateProfile}
            onOpenPreview={() => {
              setActiveView('preview');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeView === 'preview' && activeProfile && (
          <LivePreviewView
            key={activeProfile.id}
            profile={activeProfile}
            bookings={bookings}
            onCreateBooking={handleCreateBooking}
            onUpdateBooking={handleUpdateBooking}
          />
        )}

        {activeView === 'history' && (
          <HistoryView
            profiles={profiles}
            activeProfileId={activeProfile?.id ?? null}
            onSelectProfile={(id, target) => {
              setActiveProfileId(id);
              setActiveView(target);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onDeleteProfile={handleDeleteProfile}
            onNewAnalysis={() => {
              setActiveView('analyze');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white">
        <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#667085]">
          <span className="font-display font-semibold text-[#111318]">MapSpec</span>
          <span>Google Maps grounded booking website specifications &amp; live previews</span>
        </div>
      </footer>
    </div>
  );
}

import React from 'react';
import { Megaphone } from 'lucide-react';
import {
  AnnouncementConfig,
  getActiveAnnouncementItems,
} from '../../services/portalDataService';

interface AnnouncementTickerProps {
  config: AnnouncementConfig;
  compact?: boolean;
}

export function AnnouncementTicker({ config, compact = false }: AnnouncementTickerProps) {
  const activeItems = getActiveAnnouncementItems(config);
  if (activeItems.length === 0) return null;

  return (
    <div className="no-print space-y-2" role="status" aria-live="polite">
      {activeItems.map((item) => (
        <div
          key={item.id}
          className="bg-amber-50 border border-amber-300/90 rounded-xl shadow-xs overflow-hidden flex items-center"
        >
          <div
            className={`shrink-0 flex items-center gap-1.5 bg-amber-600 text-white font-bold tracking-wide uppercase ${
              compact ? 'px-3 py-2 text-[11px]' : 'px-3.5 py-2.5 text-xs'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5 shrink-0" />
            <span>{item.label.trim() || 'Pengumuman'}</span>
          </div>
          <div
            className={`portal-marquee-container flex-1 overflow-hidden px-3 ${
              compact ? 'py-1.5' : 'py-2'
            }`}
          >
            <div
              className={`portal-marquee-track font-medium text-amber-950 ${
                compact ? 'text-xs' : 'text-xs sm:text-sm'
              }`}
            >
              <span className="pr-16">{item.message.trim()}</span>
              <span className="pr-16" aria-hidden="true">
                {item.message.trim()}
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

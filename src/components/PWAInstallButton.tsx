import React, { useState } from 'react';
import { Download, Monitor, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
  variant?: 'default' | 'hero';
  label?: string;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
  variant = 'default',
  label = 'App herunterladen',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Already running as an installed standalone desktop/mobile program
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'hero'
      ? 'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-sky-500/70 bg-sky-600 hover:bg-sky-500 text-sm font-semibold text-white shadow-sm transition-colors whitespace-nowrap'
      : `inline-flex items-center justify-center gap-1.5 rounded-md border border-amber-500/60 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 font-sans font-semibold transition-colors whitespace-nowrap ${
          compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        }`;

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="App als eigenständiges Programm auf PC, Mac oder Smartphone herunterladen und installieren"
        className={`${buttonClasses} ${fullWidth ? 'w-full' : ''} ${className}`}
      >
        <Download className={variant === 'hero' ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4 font-sans text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="BF Köln App-Icon"
                  className="w-10 h-10 rounded-lg border border-slate-300 dark:border-slate-700 shrink-0"
                />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                    BF Köln als Programm installieren
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Eigenes Fenster, Desktop-Symbol &amp; Taskleiste
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe && (
              <div className="rounded-lg border border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                <strong>Hinweis:</strong> In der eingebetteten Vorschau blockiert der Browser den Direkt-Install-Dialog. Öffne die App zuerst über die direkte App-URL in einem normalen Browser-Tab (Chrome oder Edge) und klicke dort auf <strong>„App herunterladen“</strong>.
              </div>
            )}

            {isIOS ? (
              <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                  <Smartphone className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Installation auf iPhone / iPad (Safari)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 pl-1">
                  <li>
                    Tippe unten in Safari auf das <strong>Teilen-Symbol</strong> (Quadrat mit Pfeil nach oben).
                  </li>
                  <li>
                    Scrolle nach unten und wähle <strong>„Zum Home-Bildschirm“</strong>.
                  </li>
                  <li>
                    Tippe oben rechts auf <strong>„Hinzufügen“</strong> – die App startet danach im eigenen Fenster.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                    <Monitor className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Windows &amp; macOS (Chrome / Microsoft Edge)</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1 pl-1">
                    <li>
                      Öffne die App in <strong>Google Chrome</strong> oder <strong>Microsoft Edge</strong>.
                    </li>
                    <li>
                      Klicke oben rechts in der Adressleiste auf das <strong>Installieren-Symbol</strong> (Monitor mit Pfeil) oder im Browser-Menü (⋮) auf <strong>„BF Köln installieren“</strong>.
                    </li>
                    <li>
                      Die App erscheint danach mit eigenem Symbol auf dem <strong>Desktop</strong>, im <strong>Startmenü</strong> und in der <strong>Taskleiste</strong>.
                    </li>
                  </ol>
                </div>

                <div className="space-y-1 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                    <Smartphone className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>Smartphone (Android / iOS)</span>
                  </div>
                  <p>
                    Android (Chrome): Menü (⋮) → <strong>„App installieren“</strong>. iPhone/iPad (Safari): <strong>Teilen</strong> → <strong>„Zum Home-Bildschirm“</strong>.
                  </p>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold text-slate-900 dark:text-white transition-colors"
              >
                Verstanden
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-[65] flex items-center gap-2 rounded-lg border border-amber-400/70 bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline-Modus – zwischengespeicherte Daten aktiv</span>
    </div>
  );
};

import React from 'react';

export const ChristmasHeroBanner: React.FC = () => {
  return (
    <section className="max-w-lg mx-auto rounded-xl border border-amber-500/40 bg-white dark:bg-slate-900 overflow-hidden shadow-lg">
      <img
        src="/assets/aistudio/image_ee7c89e3_cb7852ca.jpg"
        alt="Frohe Weihnachten wünscht Werner – Feuerwehr Stadt Köln"
        referrerPolicy="no-referrer"
        className="w-full h-auto block object-contain"
      />
      <div className="px-5 py-3.5 text-center border-t border-amber-500/25 bg-gradient-to-b from-amber-50/70 via-white to-amber-50/40 dark:from-red-950/35 dark:via-slate-900 dark:to-slate-950/80">
        <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-amber-50/95 leading-relaxed">
          Ich wünsche allen Kollegen und Kolleginnen der Berufsfeuerwehr Köln und des Unfallklinikums Köln eine besinnliche Weihnachtszeit.
        </p>
        <p className="mt-1.5 text-xs sm:text-sm font-bold text-amber-700 dark:text-amber-400 tracking-wide">
          Euer Werner Prinz
        </p>
      </div>
    </section>
  );
};

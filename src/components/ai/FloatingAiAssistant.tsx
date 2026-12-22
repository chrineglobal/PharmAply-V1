import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';
import { AiPharmacistModal } from './AiPharmacistModal';
import { useTranslation } from 'react-i18next';

interface FloatingAiAssistantProps {
  className?: string;
}

export function FloatingAiAssistant({ className = '' }: FloatingAiAssistantProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [initialQuery, setInitialQuery] = useState<string | undefined>(undefined);
  const location = useLocation();
  const hideFab =
    location.pathname.startsWith('/patient/consult') ||
    location.pathname.startsWith('/freelance') ||
    location.pathname.includes('/messages');

  React.useEffect(() => {
    const handleGlobalOpen = (e: any) => {
      const query = e.detail?.query;
      setInitialQuery(query);
      setIsOpen(true);
    };

    window.addEventListener('open-ai-pharmacist', handleGlobalOpen);
    return () => window.removeEventListener('open-ai-pharmacist', handleGlobalOpen);
  }, []);

  const handleOpen = (query?: string) => {
    setInitialQuery(query);
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
    setInitialQuery(undefined);
  };

  return (
    <>
      {/* Floating Action Button */}
      {!hideFab && (
      <div 
        className={`fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-40 flex items-center gap-2 group ${className}`}
      >
        {/* Tooltip / Label visible on desktop hover */}
        <div className="hidden sm:flex items-center px-3.5 py-1.5 rounded-full bg-[#0A3D3B] dark:bg-white text-white dark:text-[#0A3D3B] text-xs font-bold shadow-lg opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none translate-x-1 group-hover:translate-x-0">
          <span>{t('ai_support.fab_tooltip', 'Aide & Support IA')}</span>
        </div>

        <button
          onClick={() => handleOpen()}
          aria-label={t('ai_support.fab_aria', "Ouvrir l'aide et le support client PharmAply")}
          className="relative w-14 h-14 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white shadow-xl hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center border-2 border-white/80 dark:border-[#38B794]/60 focus:outline-none focus:ring-4 focus:ring-[#38B794]/40"
        >
          <HelpCircle className="w-6 h-6 text-white" />
        </button>
      </div>
      )}

      {/* Modal Assistant */}
      <AiPharmacistModal
        isOpen={isOpen}
        onClose={handleClose}
        initialQuery={initialQuery}
      />
    </>
  );
}

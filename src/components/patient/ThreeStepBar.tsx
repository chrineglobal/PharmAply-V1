import React from 'react';
import { Search, ShoppingBag, PackageCheck, Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export interface ThreeStepBarProps {
  activeStep: 1 | 2 | 3;
  orderId?: string | null;
  cartCount?: number;
  variant?: 'default' | 'compact' | 'inverse';
  className?: string;
}

/**
 * Barre de progression ergonomique du parcours en 3 clics :
 * 1. Recherche → 2. Commander → 3. Recevoir
 */
export function ThreeStepBar({
  activeStep,
  orderId,
  cartCount = 0,
  variant = 'default',
  className = '',
}: ThreeStepBarProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const steps = [
    {
      num: 1 as const,
      label: t('three_step.step_1', 'Recherche'),
      icon: Search,
      onClick: () => navigate('/patient/search'),
    },
    {
      num: 2 as const,
      label: t('three_step.step_2', 'Commander'),
      icon: ShoppingBag,
      onClick: () => navigate(cartCount > 0 ? '/patient/cart' : '/patient/search'),
    },
    {
      num: 3 as const,
      label: t('three_step.step_3', 'Recevoir'),
      icon: PackageCheck,
      onClick: () => navigate(orderId ? `/patient/tracking/${orderId}` : '/patient/orders'),
    },
  ];

  const isInverse = variant === 'inverse';
  const isCompact = variant === 'compact';

  return (
    <nav
      aria-label={t('three_step.aria_label', 'Parcours en 3 clics')}
      className={`w-full ${
        isInverse
          ? 'bg-white/15 border border-white/20 backdrop-blur-sm'
          : 'bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250]'
      } rounded-2xl ${isCompact ? 'p-1.5' : 'p-2'} ${className}`}
    >
      <ol className="grid grid-cols-3 gap-1.5 items-center">
        {steps.map((step) => {
          const Icon = step.icon;
          const isCompleted = activeStep > step.num;
          const isActive = activeStep === step.num;

          return (
            <li key={step.num} className="min-w-0">
              <button
                type="button"
                onClick={step.onClick}
                aria-current={isActive ? 'step' : undefined}
                className={`w-full min-h-[40px] px-2 py-1.5 rounded-xl flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] text-[11px] sm:text-xs font-bold ${
                  isInverse
                    ? isActive
                      ? 'bg-white text-[#0A3D3B] shadow-sm'
                      : isCompleted
                      ? 'bg-[#D7F1EA]/90 text-[#0A3D3B]'
                      : 'text-white/90 hover:bg-white/10'
                    : isActive
                    ? 'bg-[#0E7673] text-white shadow-sm'
                    : isCompleted
                    ? 'bg-[#D7F1EA] dark:bg-[#0E4A47] text-[#0A3D3B] dark:text-[#D7F1EA]'
                    : 'text-[#5C807F] dark:text-[#9FC8C7] hover:bg-[#F5FAFA] dark:hover:bg-[#062625]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[10px] font-extrabold tabular-nums ${
                    isInverse
                      ? isActive
                        ? 'bg-[#0E7673] text-white'
                        : isCompleted
                        ? 'bg-[#0E7673] text-white'
                        : 'bg-white/25 text-white'
                      : isActive
                      ? 'bg-white/20 text-white'
                      : isCompleted
                      ? 'bg-[#0E7673] text-white'
                      : 'bg-[#E7F1F1] dark:bg-[#062625] text-[#5C807F] dark:text-[#9FC8C7]'
                  }`}
                >
                  {isCompleted ? <Check size={11} strokeWidth={3} /> : step.num}
                </span>
                <Icon size={13} className="hidden xs:inline shrink-0 opacity-90" />
                <span className="truncate">{step.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

import { NavLink } from "react-router-dom";
import { Home, ClipboardList, User, Package, Settings, History, MapPin, ScanLine, Stethoscope, BarChart2, MessageCircle, Wallet } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { useTranslation } from "react-i18next";

interface BottomNavProps {
  role: "patient" | "pharmacist" | "freelance" | "delivery" | "admin";
}

export function BottomNav({ role }: BottomNavProps) {
  const { t } = useTranslation();

  const patientLinks = [
    { to: "/patient", icon: Home, label: t('nav.home', 'Accueil'), badge: 0 },
    { to: "/patient/orders", icon: ClipboardList, label: t('nav.orders', 'Commandes'), badge: 0 },
    { to: "/patient/prescription-upload", icon: ScanLine, label: t('nav.scan', 'Scanner'), badge: 0, isCenter: true },
    { to: "/patient/consult", icon: Stethoscope, label: t('nav.consult', 'Pharmacien'), badge: 0 },
    { to: "/patient/profile", icon: User, label: t('nav.profile', 'Profil'), badge: 0 },
  ];

  const pharmacistLinks = [
    { to: "/pharmacist", icon: Home, label: t('nav.home', 'Accueil') },
    { to: "/pharmacist/orders", icon: ClipboardList, label: t('nav.orders', 'Commandes') },
    { to: "/pharmacist/inventory", icon: Package, label: t('nav.inventory', 'Inventaire') },
    { to: "/pharmacist/reports", icon: BarChart2, label: t('nav.reports', 'Rapports') },
    { to: "/pharmacist/profile", icon: User, label: t('nav.profile', 'Profil') },
  ];

  const deliveryLinks = [
    { to: "/delivery", icon: Home, label: t('nav.home', 'Accueil') },
    { to: "/delivery/deliveries", icon: MapPin, label: t('nav.deliveries', 'Livraison') },
    { to: "/delivery/history", icon: History, label: t('nav.history', 'Historique') },
    { to: "/delivery/profile", icon: User, label: t('nav.profile', 'Profil') },
  ];

  const adminLinks = [
    { to: "/admin", icon: Home, label: t('nav.home', "Tableau de bord") },
    { to: "/admin/users", icon: User, label: t('nav.users', "Utilisateurs") },
    { to: "/admin/finances", icon: BarChart2, label: t('nav.finances', "Finances") },
    { to: "/admin/settings", icon: Settings, label: t('nav.settings', "Paramètres") },
  ];

  const freelanceLinks = [
    { to: "/freelance", icon: Home, label: t('nav.home', 'Accueil') },
    { to: "/freelance/messages", icon: MessageCircle, label: t('nav.consults', 'Consults') },
    { to: "/freelance/rates", icon: Wallet, label: t('nav.rates', 'Tarifs') },
    { to: "/freelance/profile", icon: User, label: t('nav.profile', 'Profil') },
  ];

  const links =
    role === "patient"
      ? patientLinks
      : role === "pharmacist"
      ? pharmacistLinks
      : role === "freelance"
      ? freelanceLinks
      : role === "delivery"
      ? deliveryLinks
      : adminLinks;

  const isDeliveryDock = role === "delivery";

  return (
    <div
      className={cn(
        "h-[4.5rem] backdrop-blur-xl border-t flex items-center justify-around px-2 sm:px-6 z-40 pb-[env(safe-area-inset-bottom)] transition-colors shrink-0 relative",
        isDeliveryDock
          ? "bg-white/95 dark:bg-[#13201F]/95 border-[#DCE7E5] dark:border-white/10 shadow-[0_-6px_24px_rgba(0,0,0,0.08)] dark:shadow-[0_-8px_28px_rgba(0,0,0,0.45)]"
          : "bg-white/95 dark:bg-[#0A3D3B]/95 border-[#CFE4E3] dark:border-[#145250] shadow-sm"
      )}
    >
      {links.map((link) => {
        const Icon = link.icon;
        const isCenter = (link as any).isCenter;

        if (isCenter) {
          return (
            <NavLink
              key={link.to}
              to={link.to}
              className="group relative flex flex-col items-center justify-center w-16 h-full transition-all duration-300 z-50"
            >
              <div className="absolute -top-6 flex items-center justify-center">
                <div 
                  className="rounded-full w-14 h-14 flex items-center justify-center text-white bg-[#0E7673] hover:bg-[#0A5A58] transition-all active:scale-95 border-4 border-white dark:border-[#062625] shadow-[0_8px_20px_rgba(14,118,115,0.40)]"
                >
                  <Icon size={24} strokeWidth={2.5} />
                </div>
              </div>
              <span className="font-headline text-[10px] font-bold text-[#0E7673] dark:text-[#38B794] mt-6 transition-colors">
                {link.label}
              </span>
            </NavLink>
          );
        }

        if (isDeliveryDock) {
          return (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/delivery"}
              aria-label={link.label}
              className="group relative flex flex-col items-center justify-center min-w-[56px] h-full transition-all duration-200"
            >
              {({ isActive }) => (
                <>
                  <div
                    className={cn(
                      "w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200",
                      isActive
                        ? "bg-[#38B794] text-[#062625] shadow-[0_4px_14px_rgba(56,183,148,0.45)]"
                        : "bg-[#EEF4F3] dark:bg-white/10 text-[#5C807F] dark:text-[#CFE4E3] group-hover:bg-[#E0ECEA] dark:group-hover:bg-white/15"
                    )}
                  >
                    <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                  </div>
                  <span
                    className={cn(
                      "text-[10px] mt-0.5 leading-none whitespace-nowrap",
                      isActive
                        ? "font-bold text-[#0E7673] dark:text-[#38B794]"
                        : "font-medium text-[#5C807F] dark:text-[#9FC8C7]"
                    )}
                  >
                    {link.label}
                  </span>
                </>
              )}
            </NavLink>
          );
        }

        return (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === "/patient" || link.to === "/pharmacist" || link.to === "/freelance" || link.to === "/delivery" || link.to === "/admin"}
            className={({ isActive }) =>
              cn(
                "group relative flex flex-col items-center justify-center w-16 h-full transition-all duration-300",
                isActive 
                  ? "font-bold text-[#0E7673] dark:text-[#38B794]" 
                  : "text-[#6EADAB] dark:text-[#6EADAB] hover:text-[#0E7673] dark:hover:text-[#E7F1F1]"
              )
            }
          >
            {({ isActive }) => (
              <>
                <div 
                  className={cn(
                    "flex items-center justify-center transition-all duration-300 rounded-full relative z-10",
                    isActive ? "h-8 w-14 mb-1 bg-[#E7F1F1] dark:bg-[#062625]" : "h-8 w-8 mb-0.5 group-hover:bg-[#E7F1F1]/60 dark:group-hover:bg-[#062625]/60"
                  )}
                >
                   <Icon 
                     size={20} 
                     strokeWidth={isActive ? 2.5 : 2} 
                     className={cn("transition-all duration-300", isActive ? "scale-105 text-[#0E7673] dark:text-[#38B794]" : "scale-100")} 
                   />
                   {(link as any).badge > 0 && (
                     <span 
                       className="absolute -top-1 -right-1 text-white text-[10px] font-bold px-1.5 py-0.5 min-w-[18px] text-center rounded-full bg-[#0E7673] border border-white dark:border-[#0A3D3B]"
                     >
                       {(link as any).badge}
                     </span>
                   )}
                </div>
                <span 
                  className={cn(
                    "font-headline transition-all duration-300", 
                    isActive ? "text-[11px] font-bold tracking-wide text-[#0E7673] dark:text-[#38B794]" : "text-[10px] font-medium"
                  )}
                >
                  {link.label}
                </span>
              </>
            )}
          </NavLink>
        );
      })}
    </div>
  );
}

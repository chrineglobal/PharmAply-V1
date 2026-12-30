import { Navigate, Outlet, useLocation } from "react-router-dom";
import { BottomNav } from "./BottomNav";
import { RoleSidebar } from "./RoleSidebar";
import { motion, AnimatePresence } from "motion/react";
import { DPMLAlertBanner } from "../DPMLAlerts";
import { OfflineIndicator } from "../pwa/OfflineIndicator";
import { useAuth } from "../AuthProvider";
import { cn } from "../../lib/utils";
import { useTranslation } from "react-i18next";

interface RoleLayoutProps {
  role: "patient" | "pharmacist" | "freelance" | "delivery" | "admin";
}

const ROLE_TO_DB_ROLE: Record<RoleLayoutProps["role"], string> = {
  patient: "patient",
  pharmacist: "pharmacy",
  freelance: "freelance_pharmacist",
  delivery: "driver",
  admin: "admin",
};

const DB_ROLE_TO_HOME: Record<string, string> = {
  patient: "/patient",
  pharmacy: "/pharmacist",
  freelance_pharmacist: "/freelance",
  driver: "/delivery",
  admin: "/admin",
};

export function RoleLayout({ role }: RoleLayoutProps) {
  const location = useLocation();
  const { user, role: activeRole, loading, isImpersonating } = useAuth();
  const { t } = useTranslation();

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-full bg-[#F5FAFA] dark:bg-[#062625] text-[#0E7673] dark:text-[#38B794] gap-3">
        <div className="w-10 h-10 rounded-full border-3 border-[#CFE4E3] dark:border-[#145250] border-t-[#0E7673] dark:border-t-[#38B794] animate-spin" />
        <p className="text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7]">
          {t("common.loading", "Chargement...")}
        </p>
      </div>
    );
  }

  // Strictly block unauthenticated access to every private workspace
  if (!user) {
    return <Navigate to="/" replace />;
  }

  const expectedDbRole = ROLE_TO_DB_ROLE[role];
  const isAuthorized =
    activeRole === expectedDbRole ||
    (activeRole === "admin" && (role === "admin" || isImpersonating));

  // Redirect users strictly back to their own isolated workspace if role mismatches
  if (!isAuthorized) {
    const safeHome = activeRole ? DB_ROLE_TO_HOME[activeRole] || "/" : "/";
    return <Navigate to={safeHome} replace />;
  }

  return (
    <div className={cn(
       "flex-1 flex flex-col md:flex-row relative h-full overflow-hidden w-full max-w-full",
       role === 'pharmacist' ? "bg-white dark:bg-[#0A3D3B]" : "bg-white dark:bg-[#062625]"
    )}>
      {/* Desktop Sidebar */}
      {role === 'pharmacist' && (
        <div className="hidden md:block w-64 lg:w-72 bg-white dark:bg-[#0A3D3B] border-r border-[#CFE4E3] dark:border-[#145250] shrink-0">
          <RoleSidebar role={role} />
        </div>
      )}
      
      {/* Main Content Area */}
      <div className={cn(
         "flex-1 flex flex-col relative h-full overflow-hidden w-full max-w-full mx-auto",
         role === 'pharmacist' ? "bg-[#F5FAFA] dark:bg-[#062625] md:rounded-tl-3xl md:rounded-bl-3xl" : "md:max-w-7xl"
      )}>
        <OfflineIndicator />
        <div className="z-50 px-4 pt-2 pb-0 w-full">
           <DPMLAlertBanner />
        </div>
        <div className="flex-1 overflow-x-hidden overflow-y-auto relative overscroll-x-none">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="flex-1 flex flex-col h-full"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </div>
        
        {/* Bottom Navigation always visible */}
        <div className={role === 'pharmacist' ? "block md:hidden pb-[env(safe-area-inset-bottom)] shrink-0 bg-white dark:bg-[#0A3D3B] z-30" : "block pb-[env(safe-area-inset-bottom)] shrink-0 z-30"}>
          <BottomNav role={role} />
        </div>
      </div>
    </div>
  );
}

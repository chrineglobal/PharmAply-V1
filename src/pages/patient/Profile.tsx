import React, { useState, useRef } from "react";
import {
  ArrowLeft,
  Bell,
  Camera,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  Globe,
  Heart,
  Loader2,
  LogOut,
  Moon,
  Shield,
  ShoppingBag,
  User,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { auth, storage, ref, uploadBytesResumable, getDownloadURL, signOut } from "../../lib/firebase";
import { useDarkMode } from "../../components/DarkModeProvider";
import { updateUserProfileAndCascade } from "../../lib/userSync";
import toast from "react-hot-toast";

export function PatientProfile() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { isDarkMode, toggleDarkMode } = useDarkMode();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [displayName, setDisplayName] = useState(auth.currentUser?.displayName || "");

  const handleUpdateName = async () => {
    if (auth.currentUser && displayName.trim() !== "") {
      try {
        setUploading(true);
        await updateUserProfileAndCascade(auth.currentUser.uid, {
          displayName: displayName.trim(),
          name: displayName.trim(),
          fullName: displayName.trim(),
        });
        setIsEditing(false);
        toast.success(t("profile_page.profile_updated", "Profil mis à jour avec succès"));
      } catch (e) {
        console.error(e);
        toast.error(t("profile_page.profile_update_error", "Erreur lors de la mise à jour"));
      } finally {
        setUploading(false);
      }
    }
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0] && auth.currentUser) {
      const file = e.target.files[0];
      setUploading(true);
      try {
        const fileRef = ref(storage, `profiles/${auth.currentUser.uid}/${Date.now()}_${file.name}`);
        const uploadTask = await uploadBytesResumable(fileRef, file);
        const url = await getDownloadURL(uploadTask.ref);

        await updateUserProfileAndCascade(auth.currentUser.uid, {
          photoURL: url,
          photoUrl: url,
        });
        toast.success(t("profile_page.photo_updated", "Photo de profil mise à jour"));
      } catch (err: any) {
        console.error("Profile upload error", err);
        toast.error(err.message || t("profile_page.profile_upload_failed", "Échec du téléchargement de la photo."));
      } finally {
        setUploading(false);
      }
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  const healthRows = [
    {
      icon: FileText,
      label: t("my_prescriptions", "Mes ordonnances"),
      subtitle: t("profile_page.my_prescriptions_sub", "Ordonnances enregistrées"),
      path: "/patient/prescriptions",
    },
    {
      icon: ShoppingBag,
      label: t("profile_page.my_orders", "Mes commandes"),
      subtitle: t("profile_page.my_orders_sub", "Historique & suivi en direct"),
      path: "/patient/orders",
    },
    {
      icon: Clock,
      label: t("profile_page.reminders", "Rappels de prises"),
      subtitle: t("profile_page.reminders_sub", "Calendrier & alertes"),
      path: "/patient/calendar",
    },
  ];

  const settingRows = [
    {
      icon: User,
      label: t("profile_page.my_details", "Mon profil & coordonnées"),
      subtitle: t("profile_page.my_details_sub", "Adresse, quartier & identité"),
      path: "/patient/profile/details",
    },
    {
      icon: CreditCard,
      label: t("payment_methods", "Moyens de paiement"),
      subtitle: t("profile_page.payment_methods_sub", "Orange Money · MTN MoMo"),
      path: "/patient/payment-methods",
    },
    {
      icon: Bell,
      label: t("notifications", "Notifications"),
      subtitle: t("profile_page.notifications_sub", "Suivi de vos réservations"),
      path: "/patient/notifications",
    },
    {
      icon: Heart,
      label: t("profile_page.wishlist", "Favoris"),
      subtitle: t("profile_page.wishlist_sub", "Produits sauvegardés"),
      path: "/patient/wishlist",
    },
    {
      icon: Shield,
      label: t("privacy_security", "Confidentialité & sécurité"),
      subtitle: t("profile_page.privacy_sub", "Protection des données"),
      path: "/patient/privacy",
    },
  ];

  return (
    <div className="flex-1 bg-[#F5FAFA] dark:bg-[#062625] flex flex-col h-full overflow-hidden transition-colors duration-200">
      {/* Light Figma Header */}
      <div className="px-5 pt-10 pb-3 flex items-center justify-between bg-[#F5FAFA] dark:bg-[#062625] shrink-0">
        <button
          type="button"
          onClick={() => navigate("/patient")}
          aria-label={t("common.back", "Retour")}
          className="w-9 h-9 rounded-full bg-[#E7F1F1] dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white flex items-center justify-center hover:bg-[#D7F1EA] transition"
        >
          <ArrowLeft size={18} />
        </button>
        <h1 className="font-bold text-[#0A3D3B] dark:text-white text-lg">
          {t("profile_page.title", "Mon compte")}
        </h1>
        <div className="w-9" />
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-28 space-y-5">
        {/* Teal Pill User Card matching Figma Screenshot 3 Frame 8 */}
        <div className="bg-[#0E7673] rounded-[26px] p-4 flex items-center gap-3.5 text-white shadow-sm">
          <div className="relative shrink-0">
            <div className="w-14 h-14 bg-white/20 rounded-full overflow-hidden border-2 border-white/50">
              {auth.currentUser?.photoURL ? (
                <img
                  src={auth.currentUser.photoURL}
                  alt="Photo de profil"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-white">
                  <User size={26} />
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              aria-label={t("profile_page.change_photo", "Changer la photo")}
              className="absolute -bottom-0.5 -right-0.5 w-6 h-6 bg-white text-[#0E7673] rounded-full flex items-center justify-center border border-[#0E7673]/20 shadow-sm disabled:opacity-50"
            >
              {uploading ? <Loader2 size={11} className="animate-spin" /> : <Camera size={11} />}
            </button>
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              accept="image/*"
              onChange={handleImageChange}
            />
          </div>

          <div className="flex-1 min-w-0">
            {isEditing ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="bg-white/15 text-white placeholder-white/60 rounded-lg px-2.5 py-1 text-sm font-bold w-full max-w-[140px] outline-none border border-white/40"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleUpdateName}
                  disabled={uploading}
                  className="bg-white text-[#0E7673] rounded-full px-3 py-1 text-xs font-bold shrink-0"
                >
                  {t("common.ok", "OK")}
                </button>
              </div>
            ) : (
              <>
                <h2 className="font-bold text-white text-base truncate">
                  {auth.currentUser?.displayName || t("common.user", "Utilisateur")}
                </h2>
                <p className="text-xs text-white/80 truncate">{auth.currentUser?.email}</p>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (isEditing) {
                setIsEditing(false);
                setDisplayName(auth.currentUser?.displayName || "");
              } else {
                setIsEditing(true);
              }
            }}
            className="bg-white/15 hover:bg-white/25 text-white text-xs font-bold px-3.5 py-1.5 rounded-full transition shrink-0"
          >
            {isEditing ? t("common.cancel", "Annuler") : t("common.edit", "Modifier")}
          </button>
        </div>

        {/* Section Ma santé */}
        <div>
          <h3 className="text-xs font-bold text-[#0A3D3B] dark:text-[#9FC8C7] mb-2.5 px-1">
            {t("profile_page.section_health", "Ma santé")}
          </h3>
          <div className="space-y-2.5">
            {healthRows.map((row) => {
              const Icon = row.icon;
              return (
                <button
                  key={row.path}
                  type="button"
                  onClick={() => navigate(row.path)}
                  className="w-full bg-[#E7F1F1] dark:bg-[#0A3D3B] hover:bg-[#D7F1EA] dark:hover:bg-[#0E4A47] rounded-2xl px-4 py-3.5 flex items-center gap-3.5 transition text-left"
                >
                  <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#062625] text-[#0E7673] dark:text-[#38B794] flex items-center justify-center shrink-0">
                    <Icon size={17} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm text-[#0A3D3B] dark:text-white leading-tight">
                      {row.label}
                    </p>
                    <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] mt-0.5 truncate">
                      {row.subtitle}
                    </p>
                  </div>
                  <ChevronRight size={17} className="text-[#5C807F] dark:text-[#9FC8C7] shrink-0" />
                </button>
              );
            })}

            {/* Language Row */}
            <div className="w-full bg-[#E7F1F1] dark:bg-[#0A3D3B] rounded-2xl px-4 py-3 flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#062625] text-[#0E7673] dark:text-[#38B794] flex items-center justify-center shrink-0">
                <Globe size={17} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-[#0A3D3B] dark:text-white leading-tight">
                  {t("language", "Langue / Language")}
                </p>
                <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] mt-0.5">
                  Français · English · العربية
                </p>
              </div>
              <select
                value={i18n.language}
                onChange={(e) => i18n.changeLanguage(e.target.value)}
                className="bg-white dark:bg-[#062625] text-[#0A3D3B] dark:text-white text-xs font-bold rounded-xl px-2.5 py-1.5 outline-none border border-[#CFE4E3] dark:border-[#145250]"
              >
                <option value="fr">FR</option>
                <option value="en">EN</option>
                <option value="ar">AR</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section Paramètres */}
        <div>
          <h3 className="text-xs font-bold text-[#0A3D3B] dark:text-[#9FC8C7] mb-2.5 px-1">
            {t("profile_page.section_settings", "Paramètres")}
          </h3>
          <div className="space-y-2.5">
            {settingRows.map((row) => {
              const Icon = row.icon;
              return (
                <button
                  key={row.path}
                  type="button"
                  onClick={() => navigate(row.path)}
                  className="w-full bg-[#E7F1F1] dark:bg-[#0A3D3B] hover:bg-[#D7F1EA] dark:hover:bg-[#0E4A47] rounded-2xl px-4 py-3.5 flex items-center gap-3.5 transition text-left"
                >
                  <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#062625] text-[#0E7673] dark:text-[#38B794] flex items-center justify-center shrink-0">
                    <Icon size={17} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm text-[#0A3D3B] dark:text-white leading-tight">
                      {row.label}
                    </p>
                    <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] mt-0.5 truncate">
                      {row.subtitle}
                    </p>
                  </div>
                  <ChevronRight size={17} className="text-[#5C807F] dark:text-[#9FC8C7] shrink-0" />
                </button>
              );
            })}

            {/* Dark Mode Toggle Row */}
            <div className="w-full bg-[#E7F1F1] dark:bg-[#0A3D3B] rounded-2xl px-4 py-3.5 flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#062625] text-[#0E7673] dark:text-[#38B794] flex items-center justify-center shrink-0">
                <Moon size={17} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-[#0A3D3B] dark:text-white leading-tight">
                  {t("dark_mode", "Mode sombre")}
                </p>
                <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] mt-0.5">
                  {t("profile_page.dark_mode_sub", "Thème teal profond")}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label={t("profile_page.toggle_dark", "Basculer le mode sombre")}
                className={`w-12 h-6 rounded-full transition-colors relative shrink-0 ${
                  isDarkMode ? "bg-[#38B794]" : "bg-[#CFE4E3]"
                }`}
              >
                <div
                  className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-transform shadow-sm ${
                    isDarkMode ? "translate-x-6" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Logout */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-3.5 px-4 rounded-2xl flex items-center gap-2.5 text-red-600 dark:text-red-400 font-bold text-sm hover:bg-red-50 dark:hover:bg-red-900/15 transition"
          >
            <LogOut size={18} />
            <span>{t("logout", "Se déconnecter")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

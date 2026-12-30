import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Loader2,
  LogOut,
  MessageCircle,
  Phone,
  Video,
  Stethoscope,
  ShieldCheck,
} from "lucide-react";
import {
  auth,
  db,
  storage,
  doc,
  ref,
  uploadBytesResumable,
  getDownloadURL,
  serverTimestamp,
  signOut,
  updateDoc,
} from "../../lib/firebase";
import { useAuth } from "../../components/AuthProvider";
import { UserAvatar } from "../../components/common/UserAvatar";
import { updateUserProfileAndCascade } from "../../lib/userSync";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";

const compressPhotoToDataUrl = (file: File, maxSize = 360): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read_failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("img_failed"));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("canvas_failed"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

const SPECIALTY_KEYS = [
  { key: "specialties.general", fallback: "Conseil pharmaceutique général" },
  { key: "specialties.clinical", fallback: "Pharmacie clinique" },
  { key: "specialties.pediatrics", fallback: "Pédiatrie & Nourrissons" },
  { key: "specialties.maternity", fallback: "Grossesse & Maternité" },
  { key: "specialties.chronic", fallback: "Maladies chroniques (Diabète / HTA)" },
  { key: "specialties.dermo", fallback: "Dermocosmétique & Soins" },
  { key: "specialties.nutrition", fallback: "Nutrition & Compléments" },
  { key: "specialties.phytotherapy", fallback: "Phytothérapie" },
];

const LANGUAGES_LIST = ["Français", "English", "العربية", "Douala", "Ewondo", "Fulfulde"];

export function FreelanceProfileAndRates() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, userData, refreshUser } = useAuth();
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [localPhotoPreview, setLocalPhotoPreview] = useState<string>("");

  const [form, setForm] = useState({
    name: "",
    phone: "",
    city: "",
    specialty: SPECIALTY_KEYS[0].fallback,
    experienceYears: "3",
    orderLicenseNumber: "",
    bio: "",
    languages: ["Français"],
    messageFee: "1000",
    callFee: "2500",
    videoFee: "4000",
    isOnline: true,
  });

  useEffect(() => {
    if (!userData) return;
    setForm({
      name: userData.name || userData.fullName || userData.displayName || "",
      phone: userData.phone || "",
      city: userData.city || "",
      specialty: userData.specialty || SPECIALTY_KEYS[0].fallback,
      experienceYears: String(userData.experienceYears ?? 1),
      orderLicenseNumber: userData.orderLicenseNumber || "",
      bio: userData.bio || "",
      languages:
        Array.isArray(userData.languages) && userData.languages.length > 0
          ? userData.languages
          : ["Français"],
      messageFee: String(userData.messageFee ?? userData.consultationFee ?? 1000),
      callFee: String(userData.callFee ?? 2500),
      videoFee: String(userData.videoFee ?? 4000),
      isOnline:
        typeof userData.isOnline === "boolean" ? userData.isOnline : true,
    });
  }, [userData]);

  const toggleLanguage = (lang: string) => {
    setForm((prev) => {
      const exists = prev.languages.includes(lang);
      const next = exists
        ? prev.languages.filter((l) => l !== lang)
        : [...prev.languages, lang];
      return { ...prev, languages: next.length > 0 ? next : ["Français"] };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    setSaving(true);
    try {
      const messageFee = Math.max(0, Number(form.messageFee) || 0);
      const callFee = Math.max(0, Number(form.callFee) || 0);
      const videoFee = Math.max(0, Number(form.videoFee) || 0);

      await updateDoc(doc(db, "users", user.uid), {
        name: form.name.trim(),
        fullName: form.name.trim(),
        displayName: form.name.trim(),
        phone: form.phone.trim(),
        city: form.city.trim(),
        specialty: form.specialty,
        experienceYears: Number(form.experienceYears) || 1,
        orderLicenseNumber: form.orderLicenseNumber.trim(),
        bio: form.bio.trim(),
        languages: form.languages,
        messageFee,
        callFee,
        videoFee,
        consultationFee: messageFee,
        isOnline: form.isOnline,
        availabilityStatus: form.isOnline ? "available" : "offline",
        verified: Boolean(
          userData?.diplomaUrl || form.orderLicenseNumber.trim()
        ),
        updatedAt: serverTimestamp(),
      });
      refreshUser();
      toast.success(
        t("pharmacist_space.saved_toast", "Profil et tarifs mis à jour !")
      );
    } catch {
      toast.error(
        t("pharmacist_space.save_error_toast", "Erreur lors de la sauvegarde.")
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.uid) return;
    setUploadingPhoto(true);
    try {
      let url = "";
      try {
        const fileRef = ref(
          storage,
          `profiles/${user.uid}/avatar_${Date.now()}_${file.name}`
        );
        const snap = await uploadBytesResumable(fileRef, file);
        url = await getDownloadURL(snap.ref);
      } catch (storageErr) {
        console.warn("Storage upload fallback to compressed image:", storageErr);
        url = await compressPhotoToDataUrl(file);
      }

      if (!url) throw new Error("photo_empty");
      setLocalPhotoPreview(url);
      await updateUserProfileAndCascade(user.uid, {
        photoURL: url,
        photoUrl: url,
      });
      await updateDoc(doc(db, "users", user.uid), {
        photoURL: url,
        photoUrl: url,
        avatar_url: url,
        avatar: url,
        updatedAt: serverTimestamp(),
      });
      refreshUser();
      toast.success(
        t("profile_page.photo_updated", "Photo de profil mise à jour")
      );
    } catch {
      toast.error(
        t("profile_page.profile_upload_failed", "Échec du téléchargement de la photo.")
      );
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/", { replace: true });
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#F5FAFA] dark:bg-[#081F1D] overflow-hidden">
      {/* Header matching reference */}
      <div className="px-4 sm:px-6 pt-5 pb-3 flex items-center gap-3 shrink-0 bg-[#F5FAFA] dark:bg-[#081F1D]">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={t("common.back", "Retour")}
          className="w-11 h-11 rounded-full bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#245A55] flex items-center justify-center text-[#0A3D3B] dark:text-white shrink-0"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold text-[#0A3D3B] dark:text-white truncate">
            {t("pharmacist_space.profile_rates_title", "Profil & Tarifs")}
          </h1>
          <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
            {t("pharmacist_space.visible_to_patients", "Visible directement par les patients")}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-3 space-y-5 max-w-xl mx-auto w-full pb-28"
      >
        {/* Profile Header Card with editable photo */}
        <div className="bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-3xl p-4 flex items-center gap-4">
          <label className="relative shrink-0 cursor-pointer group">
            <UserAvatar
              userId={user?.uid}
              photoUrl={
                localPhotoPreview ||
                userData?.photoURL ||
                userData?.photoUrl ||
                userData?.avatar_url ||
                userData?.avatar ||
                user?.photoURL
              }
              name={form.name || t("auth.pharmacist", "Pharmacien")}
              sizeClassName="w-16 h-16"
              textSizeClassName="text-xl"
              className="border-2 border-[#38B794]/60"
            />
            <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#0E7673] dark:bg-[#8CE043] text-white dark:text-[#062625] border-2 border-white dark:border-[#0E2B28] flex items-center justify-center shadow-sm group-hover:scale-105 transition">
              {uploadingPhoto ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Camera size={12} />
              )}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={uploadingPhoto}
              onChange={handlePhotoChange}
            />
          </label>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="text-base font-extrabold text-[#0A3D3B] dark:text-white truncate">
                {form.name || t("auth.pharmacist", "Pharmacien")}
              </p>
              {userData?.verified && (
                <ShieldCheck
                  size={16}
                  className="text-[#0E7673] dark:text-[#8CE043] shrink-0"
                />
              )}
            </div>
            <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] truncate mt-0.5">
              {user?.email}
            </p>
          </div>
        </div>

        {/* Consultation Rates Sliders inspired by reference */}
        <div className="bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-3xl p-5 space-y-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0E7673] dark:text-[#8CE043]">
            {t("pharmacist_space.rates_section", "Tarifs de consultation (XAF)")}
          </h2>

          {[
            {
              key: "messageFee" as const,
              icon: MessageCircle,
              label: t("pharmacist_reg.rate_message", "Message"),
              max: 10000,
              tile: "bg-[#E7F8D8] dark:bg-[#173620] text-[#0E7673] dark:text-[#8CE043]",
            },
            {
              key: "callFee" as const,
              icon: Phone,
              label: t("pharmacist_reg.rate_audio", "Audio"),
              max: 15000,
              tile: "bg-[#E0F2FE] dark:bg-[#112A3B] text-[#0284C7] dark:text-[#38BDF8]",
            },
            {
              key: "videoFee" as const,
              icon: Video,
              label: t("pharmacist_reg.rate_video", "Vidéo"),
              max: 25000,
              tile: "bg-[#FFE4EB] dark:bg-[#3A1421] text-[#E11D48] dark:text-[#FF4F79]",
            },
          ].map((rate) => {
            const Icon = rate.icon;
            return (
              <div key={rate.key} className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${rate.tile}`}
                    >
                      <Icon size={16} />
                    </div>
                    <span className="text-xs font-extrabold text-[#0A3D3B] dark:text-white">
                      {rate.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-[#F5FAFA] dark:bg-[#081F1D] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-xl px-3 py-1.5">
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={form[rate.key]}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, [rate.key]: e.target.value }))
                      }
                      className="w-20 bg-transparent text-right text-sm font-black text-[#0A3D3B] dark:text-white outline-none tabular-nums"
                    />
                    <span className="text-[10px] font-bold text-[#6EADAB]">XAF</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={rate.max}
                  step={500}
                  value={Math.min(rate.max, Number(form[rate.key]) || 0)}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, [rate.key]: e.target.value }))
                  }
                  className="w-full h-2 rounded-full appearance-none cursor-pointer bg-[#E7F1F1] dark:bg-[#194540] accent-[#0E7673] dark:accent-[#8CE043]"
                />
              </div>
            );
          })}
        </div>

        {/* Professional Info */}
        <div className="bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-3xl p-5 space-y-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0E7673] dark:text-[#8CE043] flex items-center gap-1.5">
            <Stethoscope size={14} />{" "}
            {t("pharmacist_space.pro_info", "Informations professionnelles")}
          </h2>

          <div>
            <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
              {t("pharmacist_space.display_name", "Nom affiché")}
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full min-h-[46px] rounded-2xl px-4 bg-[#F5FAFA] dark:bg-[#081F1D] border border-[#CFE4E3] dark:border-[#1B4A46] text-sm font-bold text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673] dark:focus:border-[#8CE043]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
                {t("pharmacist_space.phone", "Téléphone")}
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) =>
                  setForm((p) => ({ ...p, phone: e.target.value }))
                }
                className="w-full min-h-[46px] rounded-2xl px-3.5 bg-[#F5FAFA] dark:bg-[#081F1D] border border-[#CFE4E3] dark:border-[#1B4A46] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673] dark:focus:border-[#8CE043]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
                {t("pharmacist_space.city", "Ville")}
              </label>
              <input
                type="text"
                value={form.city}
                onChange={(e) =>
                  setForm((p) => ({ ...p, city: e.target.value }))
                }
                className="w-full min-h-[46px] rounded-2xl px-3.5 bg-[#F5FAFA] dark:bg-[#081F1D] border border-[#CFE4E3] dark:border-[#1B4A46] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673] dark:focus:border-[#8CE043]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
              {t("pharmacist_space.specialty", "Spécialité")}
            </label>
            <select
              value={form.specialty}
              onChange={(e) =>
                setForm((p) => ({ ...p, specialty: e.target.value }))
              }
              className="w-full min-h-[46px] rounded-2xl px-4 bg-[#F5FAFA] dark:bg-[#081F1D] border border-[#CFE4E3] dark:border-[#1B4A46] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673] dark:focus:border-[#8CE043]"
            >
              {SPECIALTY_KEYS.map((sp) => (
                <option key={sp.key} value={sp.fallback}>
                  {t(sp.key, sp.fallback)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
                {t("pharmacist_space.experience_years", "Années d'expérience")}
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={form.experienceYears}
                onChange={(e) =>
                  setForm((p) => ({ ...p, experienceYears: e.target.value }))
                }
                className="w-full min-h-[46px] rounded-2xl px-3.5 bg-[#F5FAFA] dark:bg-[#081F1D] border border-[#CFE4E3] dark:border-[#1B4A46] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673] dark:focus:border-[#8CE043] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
                {t("pharmacist_space.license_number", "N° d'Ordre")}
              </label>
              <input
                type="text"
                value={form.orderLicenseNumber}
                onChange={(e) =>
                  setForm((p) => ({ ...p, orderLicenseNumber: e.target.value }))
                }
                className="w-full min-h-[46px] rounded-2xl px-3.5 bg-[#F5FAFA] dark:bg-[#081F1D] border border-[#CFE4E3] dark:border-[#1B4A46] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673] dark:focus:border-[#8CE043]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5">
              {t("pharmacist_space.languages", "Langues")}
            </label>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES_LIST.map((lang) => {
                const selected = form.languages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => toggleLanguage(lang)}
                    className={`min-h-[38px] px-4 rounded-2xl text-xs font-bold border transition ${
                      selected
                        ? "bg-[#0E7673] dark:bg-[#8CE043] border-[#0E7673] dark:border-[#8CE043] text-white dark:text-[#062625]"
                        : "bg-[#F5FAFA] dark:bg-[#081F1D] text-[#5C807F] dark:text-[#9FC8C7] border-[#CFE4E3] dark:border-[#1B4A46]"
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
              {t("pharmacist_space.bio", "Présentation / Bio")}
            </label>
            <textarea
              rows={3}
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
              className="w-full rounded-2xl p-3.5 bg-[#F5FAFA] dark:bg-[#081F1D] border border-[#CFE4E3] dark:border-[#1B4A46] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673] dark:focus:border-[#8CE043] resize-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[54px] rounded-full bg-[#0E7673] dark:bg-[#8CE043] hover:bg-[#0A5A58] dark:hover:bg-[#7ED321] text-white dark:text-[#062625] font-extrabold text-sm flex items-center justify-center gap-2 transition shadow-md disabled:opacity-60"
        >
          <span>
            {saving
              ? t("common.saving", "Enregistrement...")
              : t("pharmacist_space.save_changes", "Enregistrer les modifications")}
          </span>
          <ArrowRight size={16} />
        </button>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full min-h-[48px] rounded-full bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 font-bold text-xs flex items-center justify-center gap-2 border border-red-200 dark:border-red-900/50"
        >
          <LogOut size={15} />
          <span>{t("pharmacist_space.logout", "Se déconnecter")}</span>
        </button>
      </form>
    </div>
  );
}

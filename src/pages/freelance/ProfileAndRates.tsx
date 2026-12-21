import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Save,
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
  doc,
  serverTimestamp,
  signOut,
  updateDoc,
} from "../../lib/firebase";
import { useAuth } from "../../components/AuthProvider";
import { UserAvatar } from "../../components/common/UserAvatar";
import toast from "react-hot-toast";

const SPECIALTIES = [
  "Conseil pharmaceutique général",
  "Pharmacie clinique",
  "Pédiatrie & Nourrissons",
  "Grossesse & Maternité",
  "Maladies chroniques (Diabète / HTA)",
  "Dermocosmétique & Soins",
  "Nutrition & Compléments",
  "Phytothérapie",
];

const LANGUAGES_LIST = ["Français", "English", "Douala", "Ewondo", "Fulfulde"];

export function FreelanceProfileAndRates() {
  const navigate = useNavigate();
  const { user, userData, refreshUser } = useAuth();
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    city: "",
    specialty: SPECIALTIES[0],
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
      specialty: userData.specialty || SPECIALTIES[0],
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
      toast.success("Profil et tarifs mis à jour !");
    } catch (err) {
      console.error(err);
      toast.error("Erreur lors de la sauvegarde.");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#F5FAFA] dark:bg-[#062625] overflow-hidden">
      <div className="px-4 sm:px-5 pt-4 pb-3 bg-white dark:bg-[#0A3D3B] border-b border-[#CFE4E3] dark:border-[#145250] flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Retour"
          className="w-10 h-10 rounded-full bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] flex items-center justify-center text-[#0A3D3B] dark:text-white"
        >
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-base font-extrabold text-[#0A3D3B] dark:text-white">
            Profil & Tarifs
          </h1>
          <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
            Visible directement par les patients
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 max-w-lg mx-auto w-full pb-8"
      >
        {/* Profile Header Card */}
        <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-4 flex items-center gap-3.5">
          <UserAvatar
            userId={user?.uid}
            photoUrl={userData?.photoURL || user?.photoURL}
            name={form.name || "Pharmacien"}
            sizeClassName="w-14 h-14"
            textSizeClassName="text-lg"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-extrabold text-[#0A3D3B] dark:text-white truncate">
                {form.name || "Pharmacien Freelance"}
              </p>
              {userData?.verified && (
                <ShieldCheck size={15} className="text-[#0E7673] dark:text-[#38B794] shrink-0" />
              )}
            </div>
            <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] truncate">
              {user?.email}
            </p>
          </div>
        </div>

        {/* Consultation Rates */}
        <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-4 space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#0E7673] dark:text-[#38B794]">
            Tarifs de consultation (XAF)
          </h2>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250]">
              <div className="flex items-center gap-1 text-[10px] font-bold text-[#0E7673] dark:text-[#38B794] mb-1">
                <MessageCircle size={12} /> Message
              </div>
              <input
                type="number"
                min={0}
                step={100}
                value={form.messageFee}
                onChange={(e) =>
                  setForm((p) => ({ ...p, messageFee: e.target.value }))
                }
                className="w-full bg-transparent text-sm font-extrabold text-[#0A3D3B] dark:text-white outline-none tabular-nums"
              />
            </div>
            <div className="p-3 rounded-2xl bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250]">
              <div className="flex items-center gap-1 text-[10px] font-bold text-[#0E7673] dark:text-[#38B794] mb-1">
                <Phone size={12} /> Audio
              </div>
              <input
                type="number"
                min={0}
                step={100}
                value={form.callFee}
                onChange={(e) =>
                  setForm((p) => ({ ...p, callFee: e.target.value }))
                }
                className="w-full bg-transparent text-sm font-extrabold text-[#0A3D3B] dark:text-white outline-none tabular-nums"
              />
            </div>
            <div className="p-3 rounded-2xl bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250]">
              <div className="flex items-center gap-1 text-[10px] font-bold text-[#0E7673] dark:text-[#38B794] mb-1">
                <Video size={12} /> Vidéo
              </div>
              <input
                type="number"
                min={0}
                step={100}
                value={form.videoFee}
                onChange={(e) =>
                  setForm((p) => ({ ...p, videoFee: e.target.value }))
                }
                className="w-full bg-transparent text-sm font-extrabold text-[#0A3D3B] dark:text-white outline-none tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Professional Info */}
        <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-4 space-y-3.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#0E7673] dark:text-[#38B794] flex items-center gap-1.5">
            <Stethoscope size={14} /> Informations professionnelles
          </h2>

          <div>
            <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
              Nom affiché
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full rounded-xl px-3.5 py-2.5 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
                Téléphone
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) =>
                  setForm((p) => ({ ...p, phone: e.target.value }))
                }
                className="w-full rounded-xl px-3 py-2.5 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
                Ville
              </label>
              <input
                type="text"
                value={form.city}
                onChange={(e) =>
                  setForm((p) => ({ ...p, city: e.target.value }))
                }
                className="w-full rounded-xl px-3 py-2.5 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
              Spécialité
            </label>
            <select
              value={form.specialty}
              onChange={(e) =>
                setForm((p) => ({ ...p, specialty: e.target.value }))
              }
              className="w-full rounded-xl px-3.5 py-2.5 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
            >
              {SPECIALTIES.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
                Années d'expérience
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={form.experienceYears}
                onChange={(e) =>
                  setForm((p) => ({ ...p, experienceYears: e.target.value }))
                }
                className="w-full rounded-xl px-3 py-2.5 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1">
                N° d'Ordre
              </label>
              <input
                type="text"
                value={form.orderLicenseNumber}
                onChange={(e) =>
                  setForm((p) => ({ ...p, orderLicenseNumber: e.target.value }))
                }
                className="w-full rounded-xl px-3 py-2.5 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5">
              Langues
            </label>
            <div className="flex flex-wrap gap-1.5">
              {LANGUAGES_LIST.map((lang) => {
                const selected = form.languages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => toggleLanguage(lang)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                      selected
                        ? "bg-[#0E7673] text-white"
                        : "bg-[#F5FAFA] dark:bg-[#062625] text-[#5C807F] dark:text-[#9FC8C7] border border-[#CFE4E3] dark:border-[#145250]"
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
              Présentation / Bio
            </label>
            <textarea
              rows={3}
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
              className="w-full rounded-xl p-3 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673] resize-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3.5 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-sm disabled:opacity-60"
        >
          <Save size={16} />
          <span>{saving ? "Enregistrement..." : "Enregistrer les modifications"}</span>
        </button>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-3 rounded-full bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 font-bold text-xs flex items-center justify-center gap-2 border border-red-200 dark:border-red-800/40"
        >
          <LogOut size={15} />
          <span>Se déconnecter</span>
        </button>
      </form>
    </div>
  );
}

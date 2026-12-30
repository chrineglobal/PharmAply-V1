import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  MessageCircle,
  Phone,
  Video,
  MapPin,
  ShieldCheck,
  Sparkles,
  ShoppingCart,
  ChevronRight,
  Stethoscope,
  UserCheck,
  Globe,
  Clock,
} from "lucide-react";
import { collection, query, where, onSnapshot } from "../../lib/firebase";
import { db } from "../../lib/firebase";
import { useAuth } from "../../components/AuthProvider";
import { useCart } from "../../components/CartProvider";
import { UserAvatar } from "../../components/common/UserAvatar";
import {
  ConsultCallModal,
  ConsultCallSession,
} from "../../components/consultation/ConsultCallModal";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";

interface FreelancePharmacistProfile {
  id: string; // uid
  name: string;
  formattedName: string;
  photoUrl: string;
  city: string;
  phone: string;
  specialty: string;
  bio: string;
  experienceYears: number;
  orderLicenseNumber: string;
  languages: string[];
  messageFee: number;
  callFee: number;
  videoFee: number;
  isOnline: boolean;
  verified: boolean;
  supportsMessage: boolean;
  supportsAudio: boolean;
  supportsVideo: boolean;
}

function formatDoctorName(name: string, fallback = "Pharmacien"): string {
  const cleaned = (name || "").trim();
  if (!cleaned) return fallback;
  if (/^dr\.?\s/i.test(cleaned)) return cleaned;
  return `Dr. ${cleaned}`;
}

export function ConsultPharmacist() {
  const navigate = useNavigate();
  const { user, userData } = useAuth();
  const { cartCount } = useCart();
  const { t } = useTranslation();

  const [pharmacists, setPharmacists] = useState<FreelancePharmacistProfile[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<
    "all" | "online" | "video" | "audio" | "message"
  >("all");
  const [activeCall, setActiveCall] = useState<ConsultCallSession | null>(null);

  // Live subscription to independent freelance pharmacists ONLY (never pharmacies/officines)
  useEffect(() => {
    const q = query(
      collection(db, "users"),
      where("role", "==", "freelance_pharmacist")
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: FreelancePharmacistProfile[] = snap.docs
          .map((d) => {
            const p = d.data() as any;
            const status = String(p.status || "").toLowerCase();
            if (["suspended", "rejected", "disabled"].includes(status)) {
              return null;
            }
            const rawName = p.name || p.fullName || p.displayName || "";
            return {
              id: d.id,
              name: rawName || "Pharmacien",
              formattedName: formatDoctorName(rawName),
              photoUrl: p.photoURL || p.photoUrl || p.avatar_url || p.avatar || p.profilePhoto || p.imageUrl || "",
              city: p.city || "",
              phone: p.phone || "",
              specialty: p.specialty || "Conseil pharmaceutique général",
              bio: p.bio || "",
              experienceYears: Number(p.experienceYears) || 1,
              orderLicenseNumber: p.orderLicenseNumber || "",
              languages:
                Array.isArray(p.languages) && p.languages.length > 0
                  ? p.languages
                  : ["Français"],
              messageFee: Number(p.messageFee ?? p.consultationFee ?? 0),
              callFee: Number(p.callFee ?? 0),
              videoFee: Number(p.videoFee ?? 0),
              isOnline:
                typeof p.isOnline === "boolean"
                  ? p.isOnline
                  : p.availabilityStatus !== "offline",
              verified: Boolean(
                p.verified || p.diplomaUrl || p.orderLicenseNumber
              ),
              supportsMessage: p.supportsMessage !== false,
              supportsAudio: p.supportsAudio !== false,
              supportsVideo: p.supportsVideo !== false,
            };
          })
          .filter(Boolean) as FreelancePharmacistProfile[];

        setPharmacists(list);
        setLoading(false);
      },
      (err) => {
        console.error("Error loading freelance pharmacists:", err);
        setLoading(false);
        toast.error(t("consult.load_error", "Impossible de charger les pharmaciens."));
      }
    );

    return () => unsub();
  }, []);

  const filteredList = useMemo(() => {
    const filtered = pharmacists.filter((item) => {
      if (activeFilter === "online" && !item.isOnline) return false;
      if (activeFilter === "video" && !item.supportsVideo) return false;
      if (activeFilter === "audio" && !item.supportsAudio) return false;
      if (activeFilter === "message" && !item.supportsMessage) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.formattedName.toLowerCase().includes(q) ||
          item.specialty.toLowerCase().includes(q) ||
          item.city.toLowerCase().includes(q) ||
          item.bio.toLowerCase().includes(q) ||
          item.languages.some((l) => l.toLowerCase().includes(q))
        );
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      if (a.verified !== b.verified) return a.verified ? -1 : 1;
      return a.messageFee - b.messageFee;
    });
  }, [pharmacists, activeFilter, searchQuery]);

  const onlineCount = useMemo(
    () => pharmacists.filter((p) => p.isOnline).length,
    [pharmacists]
  );

  const ensureAuthenticated = () => {
    if (!user?.uid) {
      toast.error(
        t("consult.login_required", "Connectez-vous pour consulter un pharmacien.")
      );
      navigate("/");
      return false;
    }
    return true;
  };

  const handleStartMessage = (item: FreelancePharmacistProfile) => {
    if (!ensureAuthenticated() || !user?.uid) return;
    const threadId = `consult_${item.id}_${user.uid}`;
    navigate(`/patient/messages/${threadId}`, {
      state: {
        consultPartner: {
          id: threadId,
          type: "patient",
          title: item.formattedName,
          subtitle: item.specialty,
          roleBadge: t("auth.pharmacist", "Pharmacien"),
          phone: item.phone,
          photoUrl: item.photoUrl,
          partnerId: item.id,
          partnerType: "pharmacist",
          pharmacistId: item.id,
          patientId: user.uid,
          messageFee: item.messageFee,
          callFee: item.callFee,
          videoFee: item.videoFee,
        },
      },
    });
  };

  const handleStartCall = (
    item: FreelancePharmacistProfile,
    mode: "audio" | "video"
  ) => {
    if (!ensureAuthenticated() || !user?.uid) return;
    const threadId = `consult_${item.id}_${user.uid}`;
    setActiveCall({
      roomId: threadId,
      mode,
      direction: "outgoing",
      callerId: user.uid,
      callerName:
        userData?.name || user?.displayName || "Patient PharmAply",
      callerPhoto: userData?.photoURL || user?.photoURL || "",
      calleeId: item.id,
      calleeName: item.formattedName,
      calleePhoto: item.photoUrl,
      fee: mode === "video" ? item.videoFee : item.callFee,
    });
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#F5FAFA] dark:bg-[#062625] overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 pt-4 pb-3 bg-white dark:bg-[#0A3D3B] border-b border-[#CFE4E3] dark:border-[#145250] shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label={t("common.back", "Retour")}
              className="w-10 h-10 rounded-full bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] flex items-center justify-center text-[#0A3D3B] dark:text-white hover:bg-[#E7F1F1] transition shrink-0"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-[#0A3D3B] dark:text-white truncate leading-tight">
                {t("consult.title", "Pharmaciens")}
              </h1>
              <p className="text-[11px] font-medium text-[#5C807F] dark:text-[#9FC8C7] flex items-center gap-1.5 mt-0.5">
                <span className="inline-block w-2 h-2 rounded-full bg-[#38B794] shrink-0" />
                <span className="truncate">
                  {onlineCount > 0
                    ? t(onlineCount > 1 ? "consult.online_count_plural" : "consult.online_count", {
                        count: onlineCount,
                        defaultValue: `${onlineCount} pharmacien(s) disponible(s) en ligne`,
                      })
                    : t("consult.subtitle_default", "Consultez par message, appel ou vidéo")}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/patient/cart")}
            aria-label={t("cart.title", "Panier")}
            className="relative w-10 h-10 rounded-full bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] flex items-center justify-center text-[#0A3D3B] dark:text-white hover:bg-[#E7F1F1] transition shrink-0"
          >
            <ShoppingCart size={18} />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-white dark:border-[#0A3D3B] tabular-nums">
                {cartCount}
              </span>
            )}
          </button>
        </div>

        {/* Search */}
        <div className="relative mt-3">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6EADAB]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("consult.search_placeholder", "Rechercher par nom, spécialité, langue ou ville...")}
            className="w-full h-11 pl-10 pr-4 rounded-full bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] focus:border-[#0E7673] dark:focus:border-[#38B794] text-sm text-[#0A3D3B] dark:text-white placeholder-[#6EADAB] outline-none transition"
          />
        </div>

        {/* Filters */}
        <div className="flex gap-2 overflow-x-auto hide-scrollbar pt-3 pb-0.5">
          {[
            { id: "all", label: t("consult.filter_all", "Tous") },
            { id: "online", label: t("consult.filter_online", "En ligne") },
            { id: "video", label: t("consult.filter_video", "Vidéo") },
            { id: "audio", label: t("consult.filter_audio", "Appel") },
            { id: "message", label: t("consult.filter_message", "Message") },
          ].map((f) => {
            const isActive = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id as any)}
                className={`px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-bold whitespace-nowrap transition ${
                  isActive
                    ? "bg-[#0E7673] text-white shadow-sm"
                    : "bg-[#F5FAFA] dark:bg-[#062625] text-[#0A3D3B] dark:text-[#CFE4E3] border border-[#CFE4E3] dark:border-[#145250] hover:bg-[#E7F1F1]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
        {/* App Support shortcut banner */}
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(
              new CustomEvent("open-ai-pharmacist", {
                detail: {
                  query: t(
                    "consult.help_banner_query",
                    "Comment fonctionne la consultation avec un pharmacien sur l'application ?"
                  ),
                },
              })
            );
          }}
          className="w-full rounded-2xl p-3.5 bg-gradient-to-r from-[#0E7673] to-[#0A5A58] text-white flex items-center justify-between gap-3 text-left shadow-sm active:scale-[0.99] transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Sparkles size={20} className="text-[#D7F1EA]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold leading-tight">
                {t("consult.help_banner_title", "Besoin d'aide avec l'application ?")}
              </p>
              <p className="text-[11px] text-[#D7F1EA] mt-0.5 truncate">
                {t("consult.help_banner_desc", "Aide à l'utilisation & support client 24h/24")}
              </p>
            </div>
          </div>
          <ChevronRight size={18} className="text-[#D7F1EA] shrink-0" />
        </button>

        {/* Section title */}
        <div className="flex items-center justify-between px-0.5 pt-1">
          <h2 className="text-sm font-extrabold text-[#0A3D3B] dark:text-white flex items-center gap-2">
            <Stethoscope size={16} className="text-[#0E7673] dark:text-[#38B794]" />
            <span>{t("consult.section_title", "Pharmaciens disponibles")}</span>
          </h2>
          {!loading && (
            <span className="text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] tabular-nums">
              {filteredList.length}
            </span>
          )}
        </div>

        {/* Loading */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-4 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-[#E7F1F1] dark:bg-[#062625]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-2/3 bg-[#E7F1F1] dark:bg-[#062625] rounded-full" />
                    <div className="h-3 w-1/2 bg-[#E7F1F1] dark:bg-[#062625] rounded-full" />
                  </div>
                </div>
                <div className="h-10 w-full bg-[#E7F1F1] dark:bg-[#062625] rounded-full mt-4" />
              </div>
            ))}
          </div>
        ) : filteredList.length === 0 ? (
          <div className="bg-white dark:bg-[#0A3D3B] border border-dashed border-[#9FC8C7] dark:border-[#145250] rounded-3xl p-8 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E7F1F1] dark:bg-[#062625] flex items-center justify-center text-[#0E7673] dark:text-[#38B794]">
              <UserCheck size={26} />
            </div>
            <h3 className="font-extrabold text-sm text-[#0A3D3B] dark:text-white">
              {searchQuery.trim() || activeFilter !== "all"
                ? t("consult.empty_filtered", "Aucun pharmacien ne correspond à votre filtre")
                : t("consult.empty_default", "Aucun pharmacien inscrit pour le moment")}
            </h3>
            <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] max-w-xs mx-auto leading-relaxed">
              {t("consult.empty_desc")}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {(searchQuery.trim() || activeFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setActiveFilter("all");
                  }}
                  className="px-4 py-2.5 rounded-full bg-[#E7F1F1] dark:bg-[#062625] text-[#0E7673] dark:text-[#38B794] text-xs font-bold"
                >
                  {t("common.reset", "Réinitialiser")}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate("/freelance-registration")}
                className="px-4 py-2.5 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white text-xs font-bold transition"
              >
                {t("consult.become_pharmacist", "Devenir pharmacien")}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5 pb-4">
            {filteredList.map((item) => (
              <div
                key={item.id}
                className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-4 shadow-sm hover:border-[#0E7673] dark:hover:border-[#38B794] transition"
              >
                <div className="flex items-start gap-3">
                  {/* Avatar */}
                  <div className="relative shrink-0">
                    <UserAvatar
                      userId={item.id}
                      photoUrl={item.photoUrl}
                      name={item.name}
                      sizeClassName="w-14 h-14"
                      textSizeClassName="text-lg"
                      className="rounded-2xl"
                    />
                    <span
                      title={item.isOnline ? "En ligne" : "Hors ligne"}
                      className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-[#0A3D3B] ${
                        item.isOnline ? "bg-[#38B794]" : "bg-[#9FC8C7]"
                      }`}
                    />
                  </div>

                  {/* Profile details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-extrabold text-[#0A3D3B] dark:text-white truncate">
                            {item.formattedName}
                          </h3>
                          {item.verified && (
                            <ShieldCheck
                              size={14}
                              className="text-[#0E7673] dark:text-[#38B794] shrink-0"
                            />
                          )}
                        </div>
                        <p className="text-xs font-semibold text-[#0E7673] dark:text-[#38B794] truncate">
                          {item.specialty}
                        </p>
                      </div>

                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${
                          item.isOnline
                            ? "bg-[#D7F1EA] text-[#0A3D3B] dark:bg-[#0E7673]/30 dark:text-[#D7F1EA]"
                            : "bg-[#F5FAFA] text-[#5C807F] dark:bg-[#062625] dark:text-[#9FC8C7]"
                        }`}
                      >
                        {item.isOnline ? t("common.online", "En ligne") : t("common.offline", "Hors ligne")}
                      </span>
                    </div>

                    {item.bio && (
                      <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] mt-1.5 line-clamp-2 leading-relaxed">
                        {item.bio}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
                      {item.city && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={11} className="text-[#0E7673] dark:text-[#38B794]" />
                          <span>{item.city}</span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} className="text-[#0E7673] dark:text-[#38B794]" />
                        <span>{t("common.years_exp", { count: item.experienceYears, defaultValue: `${item.experienceYears} ans d'exp.` })}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Globe size={11} className="text-[#0E7673] dark:text-[#38B794]" />
                        <span>{item.languages.join(", ")}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3 Consultation Modes + Transparent Rates */}
                <div className="grid grid-cols-3 gap-2 mt-3.5 pt-3 border-t border-[#E7F1F1] dark:border-[#145250]">
                  <button
                    type="button"
                    onClick={() => handleStartMessage(item)}
                    className="rounded-xl py-2.5 px-2 bg-[#E7F1F1] dark:bg-[#062625] hover:bg-[#D7F1EA] text-[#0A3D3B] dark:text-white flex flex-col items-center gap-0.5 transition active:scale-95"
                  >
                    <MessageCircle
                      size={16}
                      className="text-[#0E7673] dark:text-[#38B794]"
                    />
                    <span className="text-[11px] font-bold">{t("consult.mode_message", "Message")}</span>
                    <span className="text-[10px] font-extrabold text-[#0E7673] dark:text-[#38B794] tabular-nums">
                      {item.messageFee > 0
                        ? `${item.messageFee.toLocaleString()} XAF`
                        : t("common.free", "Gratuit")}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStartCall(item, "audio")}
                    className="rounded-xl py-2.5 px-2 bg-[#E7F1F1] dark:bg-[#062625] hover:bg-[#D7F1EA] text-[#0A3D3B] dark:text-white flex flex-col items-center gap-0.5 transition active:scale-95"
                  >
                    <Phone
                      size={16}
                      className="text-[#0E7673] dark:text-[#38B794]"
                    />
                    <span className="text-[11px] font-bold">{t("consult.mode_audio", "Appel")}</span>
                    <span className="text-[10px] font-extrabold text-[#0E7673] dark:text-[#38B794] tabular-nums">
                      {item.callFee > 0
                        ? `${item.callFee.toLocaleString()} XAF`
                        : t("common.free", "Gratuit")}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStartCall(item, "video")}
                    className="rounded-xl py-2.5 px-2 bg-[#0E7673] hover:bg-[#0A5A58] text-white flex flex-col items-center gap-0.5 transition active:scale-95 shadow-sm"
                  >
                    <Video size={16} />
                    <span className="text-[11px] font-bold">{t("consult.mode_video", "Vidéo")}</span>
                    <span className="text-[10px] font-extrabold text-[#D7F1EA] tabular-nums">
                      {item.videoFee > 0
                        ? `${item.videoFee.toLocaleString()} XAF`
                        : t("common.free", "Gratuit")}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live WebRTC Audio / Video Call Modal */}
      <ConsultCallModal
        session={activeCall}
        onClose={() => setActiveCall(null)}
      />
    </div>
  );
}

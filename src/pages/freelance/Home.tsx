import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  MessageCircle,
  Phone,
  Video,
  Power,
  Settings,
  Users,
  Stethoscope,
  ChevronRight,
  ArrowRight,
  Clock,
  ShieldCheck,
} from "lucide-react";
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "../../lib/firebase";
import { db } from "../../lib/firebase";
import { useAuth } from "../../components/AuthProvider";
import { UserAvatar } from "../../components/common/UserAvatar";
import {
  ConsultCallModal,
  ConsultCallSession,
} from "../../components/consultation/ConsultCallModal";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";

interface ConsultThreadSummary {
  id: string;
  patientId: string;
  patientName: string;
  patientPhoto?: string;
  lastMessage: string;
  createdAt?: number;
}

export function FreelanceHome() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { user, userData, refreshUser } = useAuth();
  const [isOnline, setIsOnline] = useState<boolean>(
    userData?.isOnline !== undefined ? Boolean(userData.isOnline) : true
  );
  const [savingStatus, setSavingStatus] = useState(false);
  const [activeTab, setActiveTab] = useState<"queue" | "rates">("queue");
  const [threads, setThreads] = useState<ConsultThreadSummary[]>([]);
  const [incomingCall, setIncomingCall] = useState<ConsultCallSession | null>(
    null
  );
  const [activeCall, setActiveCall] = useState<ConsultCallSession | null>(null);

  useEffect(() => {
    if (typeof userData?.isOnline === "boolean") {
      setIsOnline(userData.isOnline);
    }
  }, [userData?.isOnline]);

  // Listen strictly to patient consultation messages targeting THIS pharmacist
  useEffect(() => {
    if (!user?.uid) {
      setThreads([]);
      return;
    }
    const q = query(
      collection(db, "messages"),
      where("pharmacistId", "==", user.uid)
    );
    const unsub = onSnapshot(q, (snap) => {
      const map = new Map<string, ConsultThreadSummary>();
      snap.docs.forEach((d) => {
        const m = d.data() as any;
        if (m.pharmacistId !== user.uid) return;
        if (!m.relatedId || !String(m.relatedId).startsWith("consult_")) return;
        const existing = map.get(m.relatedId);
        const ts = m.createdAt?.toMillis
          ? m.createdAt.toMillis()
          : m.createdAt?.seconds
          ? m.createdAt.seconds * 1000
          : m.createdAt
          ? new Date(m.createdAt).getTime()
          : 0;
        const prevTs = existing?.createdAt || 0;
        if (!existing || ts >= prevTs) {
          map.set(m.relatedId, {
            id: m.relatedId,
            patientId: m.patientId || "",
            patientName:
              m.patientName ||
              (m.senderId !== user.uid ? m.senderName : "Patient") ||
              "Patient",
            patientPhoto: m.senderId !== user.uid ? m.senderPhoto : "",
            lastMessage:
              m.text ||
              t("pharmacist_ui.new_consult_request", "Nouvelle demande de consultation"),
            createdAt: ts,
          });
        }
      });
      const list = Array.from(map.values()).sort(
        (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
      );
      setThreads(list);
    });
    return () => unsub();
  }, [user?.uid, t]);

  // Listen strictly to incoming call notifications for THIS pharmacist
  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, "notifications"),
      where("userId", "==", user.uid)
    );
    const unsub = onSnapshot(q, (snap) => {
      const now = Date.now();
      const recentCall = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .find((n) => {
          if (n.userId !== user.uid) return false;
          if (
            n.type !== "incoming_audio_call" &&
            n.type !== "incoming_video_call"
          ) {
            return false;
          }
          if (n.isRead) return false;
          const ts = n.createdAt?.toMillis
            ? n.createdAt.toMillis()
            : n.createdAt?.seconds
            ? n.createdAt.seconds * 1000
            : n.createdAt
            ? new Date(n.createdAt).getTime()
            : 0;
          return now - ts < 90_000;
        });

      if (recentCall && !activeCall) {
        setIncomingCall({
          roomId: recentCall.roomId,
          mode: recentCall.mode === "video" ? "video" : "audio",
          direction: "incoming",
          callerId: recentCall.callerId,
          callerName: recentCall.callerName || "Patient",
          callerPhoto: recentCall.callerPhoto || "",
          calleeId: user.uid,
          calleeName: userData?.name || t("auth.pharmacist", "Pharmacien"),
          calleePhoto: userData?.photoURL || "",
        });
      }
    });
    return () => unsub();
  }, [user?.uid, activeCall, userData?.name, userData?.photoURL, t]);

  const handleToggleOnline = async () => {
    if (!user?.uid || savingStatus) return;
    const next = !isOnline;
    setIsOnline(next);
    setSavingStatus(true);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        isOnline: next,
        availabilityStatus: next ? "available" : "offline",
        updatedAt: serverTimestamp(),
      });
      refreshUser();
      toast.success(
        next
          ? t(
              "pharmacist_space.status_online_toast",
              "Vous êtes maintenant visible et disponible pour les patients."
            )
          : t("pharmacist_space.status_offline_toast", "Vous êtes maintenant hors ligne.")
      );
    } catch {
      setIsOnline(!next);
      toast.error(
        t(
          "pharmacist_space.status_error_toast",
          "Impossible de modifier votre disponibilité."
        )
      );
    } finally {
      setSavingStatus(false);
    }
  };

  const displayName = userData?.name || user?.displayName || t("auth.pharmacist", "Pharmacien");
  const formattedName = /^dr\.?\s/i.test(displayName)
    ? displayName
    : `Dr. ${displayName}`;

  const msgFee = Number(userData?.messageFee ?? userData?.consultationFee ?? 0);
  const callFee = Number(userData?.callFee ?? 0);
  const videoFee = Number(userData?.videoFee ?? 0);

  const formatTime = (ts?: number) => {
    if (!ts) return "--:--";
    try {
      return new Intl.DateTimeFormat(i18n.language || "fr", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(ts));
    } catch {
      return "--:--";
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#F5FAFA] dark:bg-[#081F1D] overflow-y-auto">
      {/* Sleek Modern Top Header */}
      <div className="px-4 sm:px-6 pt-5 pb-4 shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              userId={user?.uid}
              photoUrl={userData?.photoURL || user?.photoURL}
              name={displayName}
              sizeClassName="w-12 h-12"
              textSizeClassName="text-base"
              className="border-2 border-[#38B794]/60"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] truncate">
                  {t("pharmacist_space.title", "Espace Pharmacien")}
                </p>
                {userData?.verified && (
                  <ShieldCheck size={13} className="text-[#38B794] shrink-0" />
                )}
              </div>
              <h1 className="text-lg font-extrabold text-[#0A3D3B] dark:text-white truncate">
                {formattedName}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/freelance/rates")}
            aria-label={t("pharmacist_space.configure_rates", "Configurer mes tarifs")}
            className="w-11 h-11 rounded-full bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] hover:border-[#38B794] flex items-center justify-center text-[#0A3D3B] dark:text-white shrink-0 transition"
          >
            <Settings size={18} />
          </button>
        </div>

        {/* Vibrant Availability Hero Card inspired by reference */}
        <button
          type="button"
          onClick={handleToggleOnline}
          disabled={savingStatus}
          className={`mt-5 w-full rounded-[1.75rem] p-5 flex items-center justify-between gap-4 transition-all active:scale-[0.99] text-left shadow-sm ${
            isOnline
              ? "bg-gradient-to-br from-[#7DD62B] to-[#38B794] text-[#062625]"
              : "bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] text-[#0A3D3B] dark:text-white"
          }`}
        >
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`w-13 h-13 rounded-2xl flex items-center justify-center shrink-0 ${
                isOnline
                  ? "bg-white/25 text-white"
                  : "bg-[#F5FAFA] dark:bg-[#143935] text-[#6EADAB]"
              }`}
            >
              <Power size={24} strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <p className="text-base font-extrabold truncate">
                {isOnline
                  ? t("pharmacist_space.available_online", "Disponible en ligne")
                  : t("pharmacist_space.offline", "Hors ligne")}
              </p>
              <p
                className={`text-xs truncate mt-0.5 ${
                  isOnline ? "text-[#062625]/80 font-medium" : "text-[#5C807F] dark:text-[#9FC8C7]"
                }`}
              >
                {isOnline
                  ? t("pharmacist_space.visible_desc", "Les patients peuvent vous consulter maintenant")
                  : t("pharmacist_space.offline_desc", "Activez pour recevoir des consultations")}
              </p>
            </div>
          </div>

          <div
            className={`w-13 h-8 rounded-full p-1 transition-colors shrink-0 flex items-center ${
              isOnline ? "bg-[#062625]/20 justify-end" : "bg-[#CFE4E3] dark:bg-[#1B4A46] justify-start"
            }`}
          >
            <span
              className={`w-6 h-6 rounded-full shadow-sm transition-transform ${
                isOnline ? "bg-white" : "bg-[#5C807F] dark:bg-[#6EADAB]"
              }`}
            />
          </div>
        </button>

        {/* Quiet Inline KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-3xl p-4">
            <div className="w-10 h-10 rounded-xl bg-[#E7F8D8] dark:bg-[#173620] text-[#0E7673] dark:text-[#8CE043] flex items-center justify-center mb-2.5">
              <Users size={18} />
            </div>
            <p className="text-2xl font-black text-[#0A3D3B] dark:text-white tabular-nums leading-none">
              {threads.length}
            </p>
            <p className="text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mt-1.5">
              {t("pharmacist_space.patients_in_chat", "Patients en discussion")}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-3xl p-4">
            <div className="w-10 h-10 rounded-xl bg-[#E7F1F1] dark:bg-[#143935] text-[#0E7673] dark:text-[#38B794] flex items-center justify-center mb-2.5">
              <Stethoscope size={18} />
            </div>
            <p className="text-sm font-extrabold text-[#0A3D3B] dark:text-white line-clamp-2 leading-snug min-h-[2.25rem]">
              {userData?.specialty || t("specialties.general", "Conseil pharmaceutique général")}
            </p>
            <p className="text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mt-1">
              {t("pharmacist_space.displayed_specialty", "Spécialité affichée")}
            </p>
          </div>
        </div>

        {/* Underline Segmented Tabs matching reference */}
        <div className="grid grid-cols-2 mt-5 border-b border-[#CFE4E3] dark:border-[#1B4A46]">
          <button
            type="button"
            onClick={() => setActiveTab("queue")}
            className={`pb-3 text-xs sm:text-sm font-extrabold relative transition ${
              activeTab === "queue"
                ? "text-[#0A3D3B] dark:text-white"
                : "text-[#5C807F] dark:text-[#7DA8A6]"
            }`}
          >
            {t("pharmacist_space.recent_consults", "Consultations")}
            {activeTab === "queue" && (
              <span className="absolute bottom-0 left-4 right-4 h-[3px] rounded-full bg-[#0E7673] dark:bg-[#8CE043]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("rates")}
            className={`pb-3 text-xs sm:text-sm font-extrabold relative transition ${
              activeTab === "rates"
                ? "text-[#0A3D3B] dark:text-white"
                : "text-[#5C807F] dark:text-[#7DA8A6]"
            }`}
          >
            {t("pharmacist_space.my_rates", "Mes tarifs")}
            {activeTab === "rates" && (
              <span className="absolute bottom-0 left-4 right-4 h-[3px] rounded-full bg-[#0E7673] dark:bg-[#8CE043]" />
            )}
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="px-4 sm:px-6 pb-24 flex-1">
        {activeTab === "queue" ? (
          threads.length === 0 ? (
            <div className="bg-white dark:bg-[#0E2B28] border border-dashed border-[#9FC8C7] dark:border-[#245A55] rounded-3xl p-8 text-center space-y-2 mt-2">
              <div className="w-14 h-14 rounded-2xl bg-[#E7F8D8] dark:bg-[#173620] text-[#0E7673] dark:text-[#8CE043] flex items-center justify-center mx-auto mb-1">
                <MessageCircle size={24} />
              </div>
              <p className="text-sm font-extrabold text-[#0A3D3B] dark:text-white">
                {t("pharmacist_space.no_requests_title", "Aucune demande pour le moment")}
              </p>
              <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] max-w-xs mx-auto leading-relaxed">
                {t(
                  "pharmacist_space.no_requests_desc",
                  "Restez en ligne pour recevoir vos premières consultations patient par message, appel ou vidéo."
                )}
              </p>
            </div>
          ) : (
            <div className="relative space-y-3.5 mt-2">
              {/* Vertical dashed timeline rail */}
              <div className="absolute top-6 bottom-6 left-[27px] w-px border-l-2 border-dashed border-[#CFE4E3] dark:border-[#245A55] pointer-events-none" />
              {threads.map((th) => (
                <div key={th.id} className="flex items-start gap-3.5 relative">
                  <div className="w-14 shrink-0 pt-3 flex justify-center z-10">
                    <span className="px-2 py-1 rounded-full text-[11px] font-extrabold tabular-nums bg-[#F5FAFA] dark:bg-[#081F1D] text-[#0A3D3B] dark:text-[#9FC8C7] border border-[#CFE4E3] dark:border-[#245A55]">
                      {formatTime(th.createdAt)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/freelance/messages/${th.id}`)}
                    className="flex-1 min-w-0 bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] hover:border-[#38B794] rounded-3xl p-3.5 flex items-center gap-3 text-left transition shadow-sm active:scale-[0.99]"
                  >
                    <UserAvatar
                      userId={th.patientId}
                      photoUrl={th.patientPhoto}
                      name={th.patientName}
                      sizeClassName="w-12 h-12"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-extrabold text-[#0A3D3B] dark:text-white truncate">
                        {th.patientName}
                      </p>
                      <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] truncate mt-0.5">
                        {th.lastMessage}
                      </p>
                    </div>
                    <div className="w-9 h-9 rounded-full bg-[#F5FAFA] dark:bg-[#163B37] text-[#0E7673] dark:text-[#8CE043] flex items-center justify-center shrink-0">
                      <ChevronRight size={16} />
                    </div>
                  </button>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-3 mt-2">
            {[
              {
                icon: MessageCircle,
                label: t("pharmacist_reg.rate_message", "Message"),
                desc: t("pharmacist_ui.rate_msg_desc", "Échange écrit sécurisé"),
                amount: msgFee,
                tileClass: "bg-[#E7F8D8] dark:bg-[#173620] text-[#0E7673] dark:text-[#8CE043]",
              },
              {
                icon: Phone,
                label: t("consult.mode_audio", "Appel"),
                desc: t("pharmacist_ui.rate_audio_desc", "Consultation vocale en direct"),
                amount: callFee,
                tileClass: "bg-[#E0F2FE] dark:bg-[#112A3B] text-[#0284C7] dark:text-[#38BDF8]",
              },
              {
                icon: Video,
                label: t("pharmacist_reg.rate_video", "Vidéo"),
                desc: t("pharmacist_ui.rate_video_desc", "Téléconsultation face à face"),
                amount: videoFee,
                tileClass: "bg-[#FFE4EB] dark:bg-[#3A1421] text-[#E11D48] dark:text-[#FF4F79]",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-3xl p-4 flex items-center gap-3.5 shadow-sm"
                >
                  <div
                    className={`w-13 h-13 rounded-2xl flex items-center justify-center shrink-0 ${item.tileClass}`}
                  >
                    <Icon size={22} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-extrabold text-[#0A3D3B] dark:text-white">
                      {item.label}
                    </p>
                    <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] truncate">
                      {item.desc}
                    </p>
                  </div>
                  <p className="text-sm font-black text-[#0A3D3B] dark:text-white tabular-nums shrink-0">
                    {item.amount.toLocaleString()} XAF
                  </p>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => navigate("/freelance/rates")}
              className="w-full min-h-[52px] mt-2 rounded-full bg-[#0E7673] dark:bg-[#8CE043] text-white dark:text-[#062625] font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition active:scale-[0.99]"
            >
              <span>{t("pharmacist_space.configure_rates", "Configurer mes tarifs")}</span>
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>

      {/* Full-Screen Incoming Call Alert inspired by reference Take Now screen */}
      {incomingCall && !activeCall && (
        <div className="fixed inset-0 z-[60] bg-gradient-to-b from-[#7DD62B] to-[#38B794] flex flex-col justify-between px-6 py-12 text-white">
          <div className="flex items-center justify-center gap-2 text-xs font-extrabold uppercase tracking-wider">
            <Clock size={14} />
            <span>
              {incomingCall.mode === "video"
                ? t("pharmacist_space.incoming_video", "Appel vidéo entrant")
                : t("pharmacist_space.incoming_audio", "Appel audio entrant")}
            </span>
          </div>

          <div className="flex flex-col items-center text-center space-y-5">
            <div className="w-44 h-44 rounded-full border-2 border-dashed border-white/60 flex items-center justify-center bg-white/15">
              <UserAvatar
                userId={incomingCall.callerId}
                photoUrl={incomingCall.callerPhoto}
                name={incomingCall.callerName}
                sizeClassName="w-32 h-32"
                textSizeClassName="text-3xl"
                className="border-4 border-white"
              />
            </div>
            <h2 className="text-3xl font-black">{incomingCall.callerName}</h2>
            <p className="text-sm text-white/90">
              {incomingCall.mode === "video"
                ? t("pharmacist_ui.video_ready", "Souhaite démarrer une consultation vidéo")
                : t("pharmacist_ui.audio_ready", "Souhaite démarrer une consultation audio")}
            </p>
          </div>

          <div className="max-w-sm w-full mx-auto space-y-3">
            <button
              type="button"
              onClick={() => {
                setActiveCall(incomingCall);
                setIncomingCall(null);
              }}
              className="w-full min-h-[56px] rounded-full bg-white text-[#0A3D3B] font-extrabold text-base flex items-center justify-center gap-2 shadow-xl active:scale-95 transition"
            >
              {incomingCall.mode === "video" ? <Video size={20} /> : <Phone size={20} />}
              <span>{t("pharmacist_space.answer", "Répondre")}</span>
            </button>
            <button
              type="button"
              onClick={() => setIncomingCall(null)}
              className="w-full min-h-[48px] rounded-full bg-white/20 hover:bg-white/30 text-white font-bold text-sm transition"
            >
              {t("pharmacist_space.decline", "Refuser")}
            </button>
          </div>
        </div>
      )}

      {/* Active WebRTC Call Modal */}
      <ConsultCallModal
        session={activeCall}
        onClose={() => setActiveCall(null)}
      />
    </div>
  );
}

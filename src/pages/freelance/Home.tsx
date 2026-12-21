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
  Bell,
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
import toast from "react-hot-toast";

interface ConsultThreadSummary {
  id: string;
  patientId: string;
  patientName: string;
  patientPhoto?: string;
  lastMessage: string;
  createdAt?: any;
}

export function FreelanceHome() {
  const navigate = useNavigate();
  const { user, userData, refreshUser } = useAuth();
  const [isOnline, setIsOnline] = useState<boolean>(
    userData?.isOnline !== undefined ? Boolean(userData.isOnline) : true
  );
  const [savingStatus, setSavingStatus] = useState(false);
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

  // Listen to patient consultation messages targeting this freelance pharmacist
  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, "messages"),
      where("pharmacistId", "==", user.uid)
    );
    const unsub = onSnapshot(q, (snap) => {
      const map = new Map<string, ConsultThreadSummary>();
      snap.docs.forEach((d) => {
        const m = d.data() as any;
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
            patientName: m.patientName || (m.senderId !== user.uid ? m.senderName : "Patient") || "Patient",
            patientPhoto: m.senderId !== user.uid ? m.senderPhoto : "",
            lastMessage: m.text || "Nouvelle demande de consultation",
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
  }, [user?.uid]);

  // Listen for incoming audio/video call notifications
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
          calleeName: userData?.name || "Pharmacien",
          calleePhoto: userData?.photoURL || "",
        });
      }
    });
    return () => unsub();
  }, [user?.uid, activeCall, userData?.name, userData?.photoURL]);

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
          ? "Vous êtes maintenant visible et disponible pour les patients."
          : "Vous êtes maintenant hors ligne."
      );
    } catch (err) {
      console.error(err);
      setIsOnline(!next);
      toast.error("Impossible de modifier votre disponibilité.");
    } finally {
      setSavingStatus(false);
    }
  };

  const displayName = userData?.name || user?.displayName || "Pharmacien";
  const formattedName = /^dr\.?\s/i.test(displayName)
    ? displayName
    : `Dr. ${displayName}`;

  const msgFee = Number(userData?.messageFee ?? userData?.consultationFee ?? 0);
  const callFee = Number(userData?.callFee ?? 0);
  const videoFee = Number(userData?.videoFee ?? 0);

  return (
    <div className="flex-1 flex flex-col h-full bg-[#F5FAFA] dark:bg-[#062625] overflow-y-auto">
      {/* Top Header */}
      <div className="bg-[#0E7673] text-white px-5 pt-6 pb-8 rounded-b-[2rem] shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              userId={user?.uid}
              photoUrl={userData?.photoURL || user?.photoURL}
              name={displayName}
              sizeClassName="w-12 h-12"
              textSizeClassName="text-base"
              className="border-2 border-white/60"
            />
            <div className="min-w-0">
              <p className="text-[11px] text-[#D7F1EA] font-medium">
                Espace Pharmacien Freelance
              </p>
              <h1 className="text-base font-extrabold truncate">
                {formattedName}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/freelance/rates")}
            aria-label="Configurer mes tarifs"
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition"
          >
            <Settings size={18} />
          </button>
        </div>

        {/* Live Availability Toggle */}
        <button
          type="button"
          onClick={handleToggleOnline}
          disabled={savingStatus}
          className={`mt-5 w-full rounded-2xl p-3.5 flex items-center justify-between transition active:scale-[0.99] ${
            isOnline
              ? "bg-white text-[#0A3D3B]"
              : "bg-[#0A3D3B]/60 text-white border border-white/20"
          }`}
        >
          <div className="flex items-center gap-3 text-left">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isOnline
                  ? "bg-[#D7F1EA] text-[#0E7673]"
                  : "bg-white/15 text-[#9FC8C7]"
              }`}
            >
              <Power size={18} />
            </div>
            <div>
              <p className="text-xs font-extrabold">
                {isOnline ? "Disponible en ligne" : "Hors ligne"}
              </p>
              <p
                className={`text-[11px] ${
                  isOnline ? "text-[#5C807F]" : "text-[#D7F1EA]/80"
                }`}
              >
                {isOnline
                  ? "Les patients peuvent vous consulter maintenant"
                  : "Activez pour recevoir des consultations"}
              </p>
            </div>
          </div>
          <span
            className={`w-3.5 h-3.5 rounded-full shrink-0 ${
              isOnline ? "bg-[#38B794] animate-pulse" : "bg-[#6EADAB]"
            }`}
          />
        </button>
      </div>

      <div className="px-4 sm:px-5 py-5 space-y-5 flex-1">
        {/* Incoming Call Alert */}
        {incomingCall && !activeCall && (
          <div className="p-4 rounded-2xl bg-[#0A3D3B] text-white flex items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#38B794] flex items-center justify-center animate-pulse shrink-0">
                {incomingCall.mode === "video" ? (
                  <Video size={18} />
                ) : (
                  <Phone size={18} />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold truncate">
                  {incomingCall.callerName}
                </p>
                <p className="text-[11px] text-[#D7F1EA]">
                  Appel {incomingCall.mode === "video" ? "vidéo" : "audio"} entrant
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIncomingCall(null)}
                className="px-3 py-1.5 rounded-full bg-red-500/90 text-[11px] font-bold"
              >
                Refuser
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveCall(incomingCall);
                  setIncomingCall(null);
                }}
                className="px-3 py-1.5 rounded-full bg-[#38B794] text-[#0A3D3B] text-[11px] font-extrabold"
              >
                Répondre
              </button>
            </div>
          </div>
        )}

        {/* Current Rates Summary */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-extrabold text-[#0A3D3B] dark:text-white">
              Mes tarifs de consultation
            </h2>
            <button
              type="button"
              onClick={() => navigate("/freelance/rates")}
              className="text-xs font-bold text-[#0E7673] dark:text-[#38B794] flex items-center gap-0.5 hover:underline"
            >
              Modifier <ChevronRight size={14} />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-3 text-center shadow-sm">
              <MessageCircle
                size={18}
                className="mx-auto text-[#0E7673] dark:text-[#38B794] mb-1"
              />
              <p className="text-[10px] font-bold text-[#5C807F] dark:text-[#9FC8C7]">
                Message
              </p>
              <p className="text-xs font-extrabold text-[#0A3D3B] dark:text-white mt-0.5 tabular-nums">
                {msgFee.toLocaleString()} XAF
              </p>
            </div>
            <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-3 text-center shadow-sm">
              <Phone
                size={18}
                className="mx-auto text-[#0E7673] dark:text-[#38B794] mb-1"
              />
              <p className="text-[10px] font-bold text-[#5C807F] dark:text-[#9FC8C7]">
                Appel audio
              </p>
              <p className="text-xs font-extrabold text-[#0A3D3B] dark:text-white mt-0.5 tabular-nums">
                {callFee.toLocaleString()} XAF
              </p>
            </div>
            <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-3 text-center shadow-sm">
              <Video
                size={18}
                className="mx-auto text-[#0E7673] dark:text-[#38B794] mb-1"
              />
              <p className="text-[10px] font-bold text-[#5C807F] dark:text-[#9FC8C7]">
                Vidéo
              </p>
              <p className="text-xs font-extrabold text-[#0A3D3B] dark:text-white mt-0.5 tabular-nums">
                {videoFee.toLocaleString()} XAF
              </p>
            </div>
          </div>
        </div>

        {/* Active KPI */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-4 shadow-sm">
            <Users size={18} className="text-[#0E7673] dark:text-[#38B794] mb-2" />
            <p className="text-xl font-extrabold text-[#0A3D3B] dark:text-white tabular-nums">
              {threads.length}
            </p>
            <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
              Patients en discussion
            </p>
          </div>
          <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-4 shadow-sm">
            <Stethoscope size={18} className="text-[#38B794] mb-2" />
            <p className="text-sm font-extrabold text-[#0A3D3B] dark:text-white line-clamp-1">
              {userData?.specialty || "Conseil général"}
            </p>
            <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] mt-1">
              Spécialité affichée
            </p>
          </div>
        </div>

        {/* Active Patient Consultations */}
        <div className="space-y-2.5 pb-4">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-extrabold text-[#0A3D3B] dark:text-white flex items-center gap-1.5">
              <Bell size={15} className="text-[#0E7673] dark:text-[#38B794]" />
              <span>Consultations récentes</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate("/freelance/messages")}
              className="text-xs font-bold text-[#0E7673] dark:text-[#38B794] hover:underline"
            >
              Tout voir
            </button>
          </div>

          {threads.length === 0 ? (
            <div className="bg-white dark:bg-[#0A3D3B] border border-dashed border-[#9FC8C7] dark:border-[#145250] rounded-2xl p-6 text-center space-y-1.5">
              <p className="text-xs font-extrabold text-[#0A3D3B] dark:text-white">
                Aucune demande pour le moment
              </p>
              <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
                Restez en ligne pour recevoir vos premières consultations patient par message, appel ou vidéo.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {threads.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => navigate(`/freelance/messages/${th.id}`)}
                  className="w-full bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-3.5 flex items-center gap-3 text-left hover:border-[#0E7673] transition shadow-sm"
                >
                  <UserAvatar
                    userId={th.patientId}
                    photoUrl={th.patientPhoto}
                    name={th.patientName}
                    sizeClassName="w-11 h-11"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-extrabold text-[#0A3D3B] dark:text-white truncate">
                      {th.patientName}
                    </p>
                    <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] truncate mt-0.5">
                      {th.lastMessage}
                    </p>
                  </div>
                  <ChevronRight size={16} className="text-[#6EADAB] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Active WebRTC Call Modal */}
      <ConsultCallModal
        session={activeCall}
        onClose={() => setActiveCall(null)}
      />
    </div>
  );
}

import React, { useEffect, useRef, useState } from "react";
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  X,
  User,
} from "lucide-react";
import { supabase, addDoc, collection, db, serverTimestamp } from "../../lib/firebase";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";

export interface ConsultCallSession {
  roomId: string;
  mode: "audio" | "video";
  direction: "outgoing" | "incoming";
  callerId: string;
  callerName: string;
  callerPhoto?: string;
  calleeId: string;
  calleeName: string;
  calleePhoto?: string;
  fee?: number;
}

interface ConsultCallModalProps {
  session: ConsultCallSession | null;
  onClose: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ConsultCallModal({ session, onClose }: ConsultCallModalProps) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<
    "connecting" | "ringing" | "connected" | "ended" | "error"
  >("connecting");
  const [errorMsg, setErrorMsg] = useState("");
  const [isMuted, setIsMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [duration, setDuration] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<any>(null);
  const timerRef = useRef<any>(null);

  const cleanup = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
    if (channelRef.current) {
      try {
        supabase.removeChannel(channelRef.current);
      } catch {}
      channelRef.current = null;
    }
  };

  useEffect(() => {
    if (!session) return;

    let cancelled = false;
    setStatus(session.direction === "outgoing" ? "ringing" : "connecting");
    setErrorMsg("");
    setDuration(0);
    setIsMuted(false);
    setIsCamOff(false);

    const startCall = async () => {
      try {
        // 1. Request media permissions
        const constraints: MediaStreamConstraints = {
          audio: true,
          video: session.mode === "video",
        };
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
        } catch (mediaErr: any) {
          if (session.mode === "video") {
            // Fallback to audio-only if camera unavailable
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            setIsCamOff(true);
            toast(t("call_modal.camera_unavailable", "Caméra indisponible — appel en audio uniquement."));
          } else {
            throw mediaErr;
          }
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = stream;
        if (localVideoRef.current && session.mode === "video") {
          localVideoRef.current.srcObject = stream;
        }

        // 2. Setup RTCPeerConnection
        const pc = new RTCPeerConnection(RTC_CONFIG);
        pcRef.current = pc;

        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        pc.ontrack = (event) => {
          const remoteStream = event.streams[0];
          if (session.mode === "video" && remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStream;
          } else if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
          }
          if (!cancelled) {
            setStatus("connected");
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "connected" && !cancelled) {
            setStatus("connected");
          } else if (
            ["disconnected", "failed", "closed"].includes(pc.connectionState) &&
            !cancelled
          ) {
            setStatus("ended");
          }
        };

        // 3. Setup Supabase Realtime Broadcast channel for WebRTC signaling
        const channel = supabase.channel(`call_${session.roomId}`, {
          config: { broadcast: { self: false } },
        });
        channelRef.current = channel;

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            channel.send({
              type: "broadcast",
              event: "ice",
              payload: { candidate: event.candidate },
            });
          }
        };

        channel
          .on("broadcast", { event: "offer" }, async ({ payload }) => {
            if (!pcRef.current || !payload?.sdp) return;
            try {
              await pcRef.current.setRemoteDescription(
                new RTCSessionDescription(payload.sdp)
              );
              const answer = await pcRef.current.createAnswer();
              await pcRef.current.setLocalDescription(answer);
              channel.send({
                type: "broadcast",
                event: "answer",
                payload: { sdp: answer },
              });
              setStatus("connected");
            } catch (e) {
              console.warn("WebRTC offer handle warning:", e);
            }
          })
          .on("broadcast", { event: "answer" }, async ({ payload }) => {
            if (!pcRef.current || !payload?.sdp) return;
            try {
              await pcRef.current.setRemoteDescription(
                new RTCSessionDescription(payload.sdp)
              );
              setStatus("connected");
            } catch (e) {
              console.warn("WebRTC answer handle warning:", e);
            }
          })
          .on("broadcast", { event: "ice" }, async ({ payload }) => {
            if (!pcRef.current || !payload?.candidate) return;
            try {
              await pcRef.current.addIceCandidate(
                new RTCIceCandidate(payload.candidate)
              );
            } catch {}
          })
          .on("broadcast", { event: "ready" }, async () => {
            // Peer answered and joined: outgoing side sends offer
            if (session.direction === "outgoing" && pcRef.current) {
              try {
                const offer = await pcRef.current.createOffer();
                await pcRef.current.setLocalDescription(offer);
                channel.send({
                  type: "broadcast",
                  event: "offer",
                  payload: { sdp: offer },
                });
              } catch (e) {
                console.warn("Offer creation warning:", e);
              }
            }
          })
          .on("broadcast", { event: "hangup" }, () => {
            if (!cancelled) {
              toast(t("call_modal.call_ended_toast", "Appel terminé."));
              setStatus("ended");
              cleanup();
              setTimeout(() => onClose(), 600);
            }
          })
          .subscribe(async (subStatus: string) => {
            if (subStatus !== "SUBSCRIBED" || cancelled) return;

            if (session.direction === "outgoing") {
              // Notify callee via notifications + global incoming call event
              try {
                await addDoc(collection(db, "notifications"), {
                  userId: session.calleeId,
                  type:
                    session.mode === "video"
                      ? "incoming_video_call"
                      : "incoming_audio_call",
                  title:
                    session.mode === "video"
                      ? t("call_modal.incoming_video_title", "Appel vidéo de {{name}}", { name: session.callerName })
                      : t("call_modal.incoming_audio_title", "Appel audio de {{name}}", { name: session.callerName }),
                  message:
                    session.mode === "video"
                      ? t("call_modal.incoming_video_msg", "Demande de consultation vidéo en direct.")
                      : t("call_modal.incoming_audio_msg", "Demande de consultation audio en direct."),
                  roomId: session.roomId,
                  callerId: session.callerId,
                  callerName: session.callerName,
                  callerPhoto: session.callerPhoto || "",
                  mode: session.mode,
                  targetUrl: `/freelance/messages/${session.roomId}`,
                  isRead: false,
                  createdAt: serverTimestamp(),
                });
              } catch (e) {
                console.warn("Call notification warning:", e);
              }
            } else {
              // Callee joined — tell caller we are ready to receive offer
              channel.send({
                type: "broadcast",
                event: "ready",
                payload: { from: session.calleeId },
              });
            }
          });
      } catch (err: any) {
        console.error("Call setup error:", err);
        if (!cancelled) {
          setStatus("error");
          setErrorMsg(
            err?.name === "NotAllowedError"
              ? t("call_modal.permission_error", "Autorisez l'accès au microphone/caméra dans votre navigateur pour lancer l'appel.")
              : t("call_modal.start_error", "Impossible de démarrer l'appel. Vérifiez votre micro ou caméra.")
          );
        }
      }
    };

    startCall();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [session?.roomId]);

  useEffect(() => {
    if (status === "connected") {
      timerRef.current = setInterval(() => {
        setDuration((d) => d + 1);
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [status]);

  if (!session) return null;

  const peerName =
    session.direction === "outgoing" ? session.calleeName : session.callerName;
  const peerPhoto =
    session.direction === "outgoing" ? session.calleePhoto : session.callerPhoto;

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    stream.getAudioTracks().forEach((t) => (t.enabled = !t.enabled));
    setIsMuted((m) => !m);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length === 0) return;
    videoTracks.forEach((t) => (t.enabled = !t.enabled));
    setIsCamOff((c) => !c);
  };

  const handleHangup = () => {
    try {
      channelRef.current?.send({
        type: "broadcast",
        event: "hangup",
        payload: {},
      });
    } catch {}
    cleanup();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] bg-[#062625] text-white flex flex-col justify-between">
      {/* Hidden audio element for audio-only calls */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Remote video background when in video mode */}
      {session.mode === "video" && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
            status === "connected" ? "opacity-100" : "opacity-0"
          }`}
        />
      )}

      {/* Subtle gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#062625]/85 via-[#062625]/35 to-[#062625]/95 pointer-events-none" />

      {/* Top header */}
      <div className="relative z-10 flex items-center justify-between px-5 pt-8 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[#D7F1EA]">
            {session.mode === "video" ? (
              <Video size={12} />
            ) : (
              <Phone size={12} />
            )}
            <span>
              {session.mode === "video"
                ? t("call_modal.video_consult", "Consultation vidéo")
                : t("call_modal.audio_consult", "Consultation audio")}
            </span>
          </span>
          {session.fee && session.fee > 0 ? (
            <p className="text-[11px] text-[#9FC8C7] mt-1.5 font-medium">
              {t("call_modal.rate_label", "Tarif")} : {Number(session.fee).toLocaleString()} XAF
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={handleHangup}
          aria-label={t("call_modal.close", "Fermer")}
          className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
        >
          <X size={18} />
        </button>
      </div>

      {/* Center peer avatar & call state */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
        {(session.mode === "audio" || status !== "connected") && (
          <>
            <div className="relative mb-5">
              {status === "ringing" && (
                <div className="absolute inset-0 -m-3 rounded-full bg-[#38B794]/25 animate-ping" />
              )}
              <div className="w-28 h-28 rounded-full border-4 border-[#38B794]/70 bg-[#0A3D3B] overflow-hidden flex items-center justify-center shadow-2xl">
                {peerPhoto ? (
                  <img
                    src={peerPhoto}
                    alt={peerName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User size={44} className="text-[#9FC8C7]" />
                )}
              </div>
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">
              {peerName}
            </h2>
          </>
        )}

        <p className="text-sm font-medium text-[#D7F1EA] mt-2">
          {status === "ringing" && t("call_modal.ringing", "Appel en cours...")}
          {status === "connecting" && t("call_modal.connecting", "Connexion en cours...")}
          {status === "connected" && formatDuration(duration)}
          {status === "ended" && t("call_modal.ended", "Appel terminé")}
          {status === "error" && (errorMsg || t("call_modal.error", "Erreur d'appel"))}
        </p>
      </div>

      {/* Local video PiP */}
      {session.mode === "video" && !isCamOff && (
        <div className="fixed bottom-28 right-5 z-20 w-24 h-36 rounded-2xl overflow-hidden border-2 border-white/50 shadow-2xl bg-[#0A3D3B]">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />
        </div>
      )}

      {/* Bottom call controls */}
      <div className="relative z-10 px-6 pb-10 pt-4 flex items-center justify-center gap-5">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? t("call_modal.unmute", "Réactiver le micro") : t("call_modal.mute", "Couper le micro")}
          className={`w-14 h-14 rounded-full flex items-center justify-center transition active:scale-95 ${
            isMuted
              ? "bg-white text-[#062625]"
              : "bg-white/15 hover:bg-white/25 text-white"
          }`}
        >
          {isMuted ? <MicOff size={22} /> : <Mic size={22} />}
        </button>

        {session.mode === "video" && (
          <button
            type="button"
            onClick={toggleCamera}
            aria-label={isCamOff ? t("call_modal.cam_on", "Activer la caméra") : t("call_modal.cam_off", "Couper la caméra")}
            className={`w-14 h-14 rounded-full flex items-center justify-center transition active:scale-95 ${
              isCamOff
                ? "bg-white text-[#062625]"
                : "bg-white/15 hover:bg-white/25 text-white"
            }`}
          >
            {isCamOff ? <VideoOff size={22} /> : <Video size={22} />}
          </button>
        )}

        <button
          type="button"
          onClick={handleHangup}
          aria-label={t("call_modal.hangup", "Raccrocher")}
          className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-xl active:scale-95 transition"
        >
          <PhoneOff size={26} />
        </button>
      </div>
    </div>
  );
}

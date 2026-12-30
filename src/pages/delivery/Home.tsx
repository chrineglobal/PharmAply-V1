import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  Star,
  AlertTriangle,
  ChevronRight,
  Power,
  X,
  Navigation,
  Layers,
  LocateFixed,
  Wallet,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  updateDoc,
  doc,
  setDoc,
  addDoc,
  serverTimestamp,
  getDoc,
} from "../../lib/firebase";
import { db, handleFirestoreError, OperationType } from "../../lib/firebase";
import { useAuth } from "../../components/AuthProvider";
import { supabase } from "../../lib/supabase";
import { formatCurrency, parseDate, sortByDateDesc } from "../../lib/utils";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "../../components/common/UserAvatar";
import { LiveDeliveryMap } from "../../components/delivery/LiveDeliveryMap";
import { SlideToConfirm } from "../../components/delivery/SlideToConfirm";

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  if (!lat1 || !lng1 || !lat2 || !lng2) return 0;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function DeliveryHome() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, userData } = useAuth();

  const [isOnline, setIsOnline] = useState<boolean>(() => {
    try {
      return localStorage.getItem("driver_is_online") === "true";
    } catch {
      return false;
    }
  });
  const [forceSatellite, setForceSatellite] = useState(false);
  const [lockOnDriver, setLockOnDriver] = useState(true);
  const [orders, setOrders] = useState<any[]>([]);
  const [currentRequest, setCurrentRequest] = useState<any>(null);
  const [activeOrder, setActiveOrder] = useState<any>(null);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [todaysEarnings, setTodaysEarnings] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [driverRating, setDriverRating] = useState<number | null>(null);
  const [driverProfile, setDriverProfile] = useState<any>(null);
  const [processing, setProcessing] = useState(false);
  const [driverPos, setDriverPos] = useState<[number, number] | null>(null);

  const rejectedOrderIds = useRef<Set<string>>(new Set());
  const userOnlineIntent = useRef<boolean | null>(null);
  const lastUserToggleTime = useRef<number>(0);

  // Real browser GPS position
  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDriverPos([position.coords.latitude, position.coords.longitude]);
      },
      () => {},
      { timeout: 6000, enableHighAccuracy: true }
    );
  }, []);

  // Driver profile + saved real coordinates + KYC self-healing
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, "drivers", user.uid), async (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();

      // Use driver's last saved real GPS position until live watch updates
      const savedLat = Number(data.lat ?? data.latitude);
      const savedLng = Number(data.lng ?? data.longitude);
      if (!isNaN(savedLat) && !isNaN(savedLng) && savedLat !== 0 && savedLng !== 0) {
        setDriverPos((prev) => prev ?? [savedLat, savedLng]);
      }

      const remoteOnline =
        typeof data.isOnline === "boolean"
          ? data.isOnline
          : typeof data.is_online === "boolean"
          ? data.is_online
          : null;

      if (remoteOnline !== null) {
        const recentlyToggled = Date.now() - lastUserToggleTime.current < 8000;
        if (
          !recentlyToggled ||
          userOnlineIntent.current === null ||
          userOnlineIntent.current === remoteOnline
        ) {
          setIsOnline(remoteOnline);
          try {
            localStorage.setItem("driver_is_online", remoteOnline ? "true" : "false");
            localStorage.setItem(
              `driver_is_online_${user.uid}`,
              remoteOnline ? "true" : "false"
            );
          } catch {}
        }
      }

      if (data.status === "pending_verification" || !data.status) {
        try {
          const uSnap = await getDoc(doc(db, "users", user.uid));
          if (uSnap.exists()) {
            const uData = uSnap.data();
            if (uData.status === "approved" || uData.kyc_status === "approved") {
              data.status = "approved";
              data.kyc_status = "approved";
              await updateDoc(doc(db, "drivers", user.uid), {
                status: "approved",
                kyc_status: "approved",
              });
            }
          }
        } catch {}
      }

      setDriverProfile((prev: any) => ({ ...prev, ...data }));
    });

    const kycSub = supabase
      .channel(`driver-kyc-${user.uid}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "drivers",
          filter: `id=eq.${user.uid}`,
        },
        (payload) => {
          const d = payload.new?.data;
          if (d && (d.kyc_status === "approved" || d.status === "approved")) {
            setDriverProfile((prev: any) => ({
              ...prev,
              status: "approved",
              kyc_status: "approved",
            }));
          }
        }
      )
      .subscribe();

    return () => {
      unsub();
      supabase.removeChannel(kycSub);
    };
  }, [user]);

  // Real unread notifications badge
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "notifications"),
      where("userId", "==", user.uid)
    );
    const unsub = onSnapshot(q, (snap: any) => {
      let count = 0;
      snap.forEach((d: any) => {
        if (!d.data()?.isRead) count += 1;
      });
      setUnreadNotifs(count);
    });
    return () => unsub();
  }, [user]);

  // Live geolocation broadcast while online
  useEffect(() => {
    if (!isOnline || !user || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        setDriverPos([latitude, longitude]);
        try {
          await updateDoc(doc(db, "drivers", user.uid), {
            lat: latitude,
            lng: longitude,
            isOnline: true,
            is_online: true,
            updatedAt: serverTimestamp(),
          });
        } catch {}
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [isOnline, user]);

  // Listen for real unassigned ready delivery orders while online
  useEffect(() => {
    if (!user || !isOnline) {
      setCurrentRequest(null);
      setOrders([]);
      return;
    }

    const q = query(collection(db, "orders"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const allOrders = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        const readyOrders = sortByDateDesc(
          allOrders.filter((o: any) => {
            const status = (o.status || "").toLowerCase();
            const isReady =
              status === "ready" ||
              status === "ready_for_pickup" ||
              status === "ready_for_delivery";
            const method = (
              o.deliveryMethod ||
              o.delivery_method ||
              o.delivery_mode ||
              "delivery"
            ).toLowerCase();
            const isDelivery = method !== "pickup" && method !== "retrait";
            const driverId = o.driverId || o.driver_id;
            const unassigned = !driverId || driverId === user.uid;
            const notRejected = !rejectedOrderIds.current.has(o.id);
            return isReady && isDelivery && unassigned && notRejected;
          })
        );

        setOrders(readyOrders);

        setCurrentRequest((prev: any) => {
          if (prev) {
            const stillValid = readyOrders.find((o) => o.id === prev.id);
            if (stillValid) return { ...prev, ...stillValid };
            if (rejectedOrderIds.current.has(prev.id)) {
              return readyOrders.length > 0 ? readyOrders[0] : null;
            }
            const assignedToMe = allOrders.find(
              (o: any) =>
                o.id === prev.id &&
                (o.driverId === user.uid || o.driver_id === user.uid)
            );
            if (assignedToMe) return null;
            const assignedToOther = allOrders.find(
              (o: any) =>
                o.id === prev.id &&
                (o.driverId || o.driver_id) &&
                o.driverId !== user.uid &&
                o.driver_id !== user.uid
            );
            if (assignedToOther) {
              return readyOrders.length > 0 ? readyOrders[0] : null;
            }
            return prev;
          }
          return readyOrders.length > 0 ? readyOrders[0] : null;
        });
      },
      (err) => console.error("Orders onSnapshot error:", err)
    );

    return () => unsubscribe();
  }, [isOnline, user]);

  // Fetch real driver stats & active order
  useEffect(() => {
    if (!user) return;
    const fetchDriverOrders = async () => {
      try {
        const q = query(collection(db, "orders"), where("driverId", "==", user.uid));
        const snapshot = await getDocs(q);
        const all = sortByDateDesc(
          snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as any[]
        );

        const active = all.find((o) =>
          [
            "driver_assigned",
            "out_for_delivery",
            "preparing",
            "delivering",
            "en_route_to_pharmacy",
          ].includes((o.status || "").toLowerCase())
        );
        setActiveOrder(active || null);

        const delivered = all.filter(
          (o) => (o.status || "").toLowerCase() === "delivered"
        );
        setCompletedCount(delivered.length);

        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const earnedToday = delivered.reduce((acc, o) => {
          const dt = parseDate(o.deliveredAt || o.updatedAt || o.createdAt);
          if (dt && dt >= startOfDay) {
            return (
              acc +
              Number(
                o.deliveryFee || o.delivery_fee || (o.total ? o.total * 0.1 : 0) || 0
              )
            );
          }
          return acc;
        }, 0);
        setTodaysEarnings(earnedToday);

        const rated = delivered.filter(
          (d) =>
            (typeof d.driverRating === "number" && d.driverRating > 0) ||
            (typeof d.rating === "number" && d.rating > 0)
        );
        if (rated.length > 0) {
          const sum = rated.reduce(
            (acc, d) => acc + Number(d.driverRating ?? d.rating),
            0
          );
          setDriverRating(parseFloat((sum / rated.length).toFixed(1)));
        } else {
          setDriverRating(null);
        }
      } catch (e) {
        console.error(e);
      }
    };
    fetchDriverOrders();
  }, [user, currentRequest]);

  const toggleOnlineStatus = async (status: boolean) => {
    userOnlineIntent.current = status;
    lastUserToggleTime.current = Date.now();
    setIsOnline(status);
    try {
      localStorage.setItem("driver_is_online", status ? "true" : "false");
      if (user) {
        localStorage.setItem(
          `driver_is_online_${user.uid}`,
          status ? "true" : "false"
        );
      }
    } catch {}
    if (!user) return;
    try {
      await setDoc(
        doc(db, "drivers", user.uid),
        {
          isOnline: status,
          is_online: status,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      toast.success(
        status
          ? t("driver_ui.now_online", "Vous êtes maintenant en ligne")
          : t("driver_ui.now_offline", "Vous êtes hors ligne")
      );
    } catch (err) {
      console.error("Error updating online status", err);
    }
  };

  const handleAcceptOrder = async () => {
    if (!currentRequest || !user) return;
    setProcessing(true);
    try {
      await updateDoc(doc(db, "orders", currentRequest.id), {
        status: "driver_assigned",
        driverId: user.uid,
        driverName: driverProfile?.name || userData?.name || user.displayName || "",
        acceptedAt: new Date().toISOString(),
      });

      if (currentRequest.patientId) {
        try {
          await addDoc(collection(db, "notifications"), {
            userId: currentRequest.patientId,
            type: "driver_assigned",
            title: t("driver_ui.notif_assigned_title", "Livreur assigné"),
            message: `${driverProfile?.name || userData?.name || user.displayName || t("driver", "Livreur")} ${t("driver_ui.notif_assigned_body", "se dirige vers la pharmacie.")}`,
            isRead: false,
            relatedId: currentRequest.id,
            createdAt: serverTimestamp(),
          });
        } catch {}
      }

      toast.success(t("driver_ui.order_accepted", "Livraison acceptée !"));
      setProcessing(false);
      navigate("/delivery/deliveries");
    } catch (error) {
      toast.error(
        t("driver_ui.order_accept_error", "Erreur lors de l'acceptation.")
      );
      handleFirestoreError(error, OperationType.UPDATE, `orders/${currentRequest.id}`);
      setProcessing(false);
    }
  };

  const handleRejectOrder = () => {
    if (!currentRequest) return;
    rejectedOrderIds.current.add(currentRequest.id);
    const nextOrders = orders.filter((o) => o.id !== currentRequest.id);
    setOrders(nextOrders);
    setCurrentRequest(nextOrders.length > 0 ? nextOrders[0] : null);
  };

  const isKycBlocked =
    driverProfile?.status === "pending_verification" &&
    driverProfile?.kyc_status !== "approved";

  const driverName =
    driverProfile?.name ||
    userData?.name ||
    user?.displayName ||
    t("driver", "Livreur");

  const driverPhoto =
    driverProfile?.photoURL ||
    driverProfile?.photoUrl ||
    userData?.photoUrl ||
    userData?.photoURL ||
    user?.photoURL ||
    "";

  // Neutral Douala city center only as initial map viewport while awaiting browser GPS permission
  const mapCenter: [number, number] = driverPos ?? [4.0511, 9.7679];

  const requestPickupPos: [number, number] | null = useMemo(() => {
    const lat = Number(
      currentRequest?.pharmacyLat ?? currentRequest?.pharmacyLocation?.lat
    );
    const lng = Number(
      currentRequest?.pharmacyLng ?? currentRequest?.pharmacyLocation?.lng
    );
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) return [lat, lng];
    return null;
  }, [currentRequest]);

  const requestDestPos: [number, number] | null = useMemo(() => {
    const lat = Number(
      currentRequest?.destLat ?? currentRequest?.deliveryLocation?.lat
    );
    const lng = Number(
      currentRequest?.destLng ?? currentRequest?.deliveryLocation?.lng
    );
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) return [lat, lng];
    return null;
  }, [currentRequest]);

  const requestDistanceKm = useMemo(() => {
    if (requestPickupPos && requestDestPos) {
      return haversineKm(
        requestPickupPos[0],
        requestPickupPos[1],
        requestDestPos[0],
        requestDestPos[1]
      );
    }
    return null;
  }, [requestPickupPos, requestDestPos]);

  const requestEtaMin =
    requestDistanceKm !== null && requestDistanceKm > 0
      ? Math.max(1, Math.ceil((requestDistanceKm / 25) * 60))
      : null;

  const requestFee = currentRequest
    ? Number(
        currentRequest.deliveryFee ??
          currentRequest.delivery_fee ??
          (currentRequest.total ? currentRequest.total * 0.1 : 0)
      )
    : 0;

  return (
    <div className="relative w-full h-full flex-1 overflow-hidden bg-[#EDF2F1] dark:bg-[#0D1A19] text-[#0A3D3B] dark:text-white">
      {/* FULLSCREEN LIVE MAP — FOLLOWS PHONE LIGHT/DARK THEME */}
      <div className="absolute inset-0 z-0">
        <LiveDeliveryMap
          center={mapCenter}
          driverPos={mapCenter}
          mode="radar"
          forceSatellite={forceSatellite}
          lockOnDriver={lockOnDriver}
          zoom={14}
          vehicleType={driverProfile?.vehicleType}
          onUserDrag={() => setLockOnDriver(false)}
        />
      </div>

      {/* TOP BAR: Strictly Avatar TOP-LEFT + Notification Bell FAR TOP-RIGHT */}
      <div className="absolute top-0 left-0 right-0 z-[400] px-4 pt-10 pb-2 flex items-center justify-between gap-3 pointer-events-none">
        {/* Top-Left Driver Avatar Chip */}
        <button
          type="button"
          onClick={() => navigate("/delivery/profile")}
          className="pointer-events-auto flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-white/95 dark:bg-[#111E1D]/90 backdrop-blur-md border border-[#DCE7E5] dark:border-white/15 shadow-lg hover:bg-white dark:hover:bg-[#1A2D2B] transition min-w-0 max-w-[235px]"
        >
          <UserAvatar
            userId={user?.uid}
            photoUrl={driverPhoto}
            name={driverName}
            className="w-10 h-10 rounded-full object-cover shrink-0 border-2 border-[#0E7673] dark:border-[#38B794]"
          />
          <div className="min-w-0 text-left">
            <p className="text-xs font-bold text-[#0A3D3B] dark:text-white truncate leading-tight">
              {driverName}
            </p>
            <div className="flex items-center gap-1 text-[10px] text-[#5C807F] dark:text-[#9FC8C7] mt-0.5 tabular-nums">
              <Star size={10} className="text-amber-400 fill-amber-400 shrink-0" />
              <span className="font-bold text-[#0A3D3B] dark:text-white">
                {driverRating !== null ? driverRating.toFixed(1) : "—"}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                {completedCount} {t("driver_ui.deliveries_count", "livraisons")}
              </span>
            </div>
          </div>
        </button>

        {/* Top-Right Notification Bell ONLY */}
        <button
          type="button"
          onClick={() => navigate("/delivery/notifications")}
          aria-label={t("notification", "Notifications")}
          className="pointer-events-auto relative w-11 h-11 rounded-full bg-white/95 dark:bg-[#111E1D]/90 backdrop-blur-md border border-[#DCE7E5] dark:border-white/15 shadow-lg text-[#0A3D3B] dark:text-white flex items-center justify-center hover:bg-white dark:hover:bg-[#1A2D2B] transition shrink-0"
        >
          <Bell size={19} />
          {unreadNotifs > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#38B794] text-[#062625] text-[10px] font-bold flex items-center justify-center border-2 border-white dark:border-[#0D1A19] tabular-nums">
              {unreadNotifs > 9 ? "9+" : unreadNotifs}
            </span>
          )}
        </button>
      </div>

      {/* Right-Edge Map Controls (Satellite & Recenter) */}
      <div className="absolute right-4 top-28 z-[400] flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setForceSatellite((prev) => !prev)}
          aria-label={t("driver_ui.map_style", "Vue satellite")}
          className={`w-10 h-10 rounded-full backdrop-blur-md border shadow-md flex items-center justify-center transition ${
            forceSatellite
              ? "bg-[#0E7673] dark:bg-[#38B794] text-white dark:text-[#062625] border-transparent"
              : "bg-white/95 dark:bg-[#111E1D]/90 text-[#0A3D3B] dark:text-white border-[#DCE7E5] dark:border-white/15"
          }`}
        >
          <Layers size={17} />
        </button>
        <button
          type="button"
          onClick={() => setLockOnDriver(true)}
          aria-label={t("driver_ui.recenter", "Recentrer")}
          className={`w-10 h-10 rounded-full backdrop-blur-md border shadow-md flex items-center justify-center transition ${
            lockOnDriver
              ? "bg-[#0E7673] dark:bg-[#38B794] text-white dark:text-[#062625] border-transparent"
              : "bg-white/95 dark:bg-[#111E1D]/90 text-[#0A3D3B] dark:text-white border-[#DCE7E5] dark:border-white/15"
          }`}
        >
          <LocateFixed size={17} />
        </button>
      </div>

      {/* KYC Warning Banner */}
      {isKycBlocked && (
        <div className="absolute top-28 left-4 right-16 z-[400] rounded-2xl bg-amber-500 text-[#062625] p-3 shadow-lg flex items-start gap-2.5">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div className="text-[11px] leading-snug">
            <p className="font-bold">
              {t("driver_ui.kyc_pending_short", "Vérification KYC en attente")}
            </p>
            <p className="opacity-90">
              {t(
                "driver_ui.kyc_pending_body",
                "Complétez vos documents dans votre profil."
              )}
            </p>
          </div>
        </div>
      )}

      {/* Searching Status Chip */}
      {isOnline && !currentRequest && !isKycBlocked && (
        <div className="absolute top-28 left-4 right-16 z-[400] flex justify-start pointer-events-none">
          <div className="px-3.5 py-2 rounded-full bg-white/95 dark:bg-[#111E1D]/90 backdrop-blur-md border border-[#0E7673]/30 dark:border-[#38B794]/40 text-xs font-bold text-[#0E7673] dark:text-[#38B794] shadow-md whitespace-nowrap truncate max-w-full">
            {t("searching_for_orders", "Recherche de courses...")}
          </div>
        </div>
      )}

      {/* BOTTOM FLOATING CONTROL AREA: Centered Online/Offline CTA */}
      <div className="absolute inset-x-0 bottom-0 z-[400] px-4 pb-5 pt-10 bg-gradient-to-t from-white/95 via-white/60 to-transparent dark:from-[#061413]/95 dark:via-[#061413]/65 pointer-events-none flex flex-col gap-3">
        {activeOrder && (
          <button
            type="button"
            onClick={() => navigate("/delivery/deliveries")}
            className="pointer-events-auto w-full rounded-2xl bg-[#0E7673] hover:bg-[#0A5A58] text-white px-4 py-3 flex items-center justify-between gap-3 shadow-lg transition active:scale-[0.98]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Navigation size={18} className="text-[#38B794]" />
              </div>
              <div className="min-w-0 text-left">
                <p className="text-[11px] text-[#D7F1EA]">
                  {t("driver_ui.active_delivery", "Course en cours")}
                </p>
                <p className="text-sm font-bold truncate">
                  {activeOrder.pharmacyName ||
                    activeOrder.deliveryAddress ||
                    `#${String(activeOrder.id).slice(0, 6)}`}
                </p>
              </div>
            </div>
            <ChevronRight size={18} className="shrink-0 text-[#38B794]" />
          </button>
        )}

        <button
          type="button"
          onClick={() => navigate("/delivery/history")}
          className="pointer-events-auto self-center px-4 py-2 rounded-full bg-white/95 dark:bg-[#111E1D]/90 backdrop-blur-md border border-[#DCE7E5] dark:border-white/15 flex items-center gap-2 text-xs shadow-md hover:bg-[#F5FAFA] dark:hover:bg-[#1A2D2B] transition"
        >
          <Wallet size={14} className="text-[#0E7673] dark:text-[#38B794] shrink-0" />
          <span className="text-[#5C807F] dark:text-[#9FC8C7]">
            {t("today", "Aujourd'hui")}
          </span>
          <span aria-hidden="true" className="text-[#CBD5E1] dark:text-white/30">
            ·
          </span>
          <span className="font-bold text-[#0A3D3B] dark:text-white tabular-nums">
            {formatCurrency(todaysEarnings)}
          </span>
        </button>

        <button
          type="button"
          disabled={isKycBlocked}
          onClick={() => toggleOnlineStatus(!isOnline)}
          className={`pointer-events-auto w-full min-h-[54px] rounded-full font-bold text-base flex items-center justify-center gap-2.5 shadow-xl transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
            isOnline
              ? "bg-white dark:bg-[#132423] text-[#0E7673] dark:text-[#38B794] border-2 border-[#0E7673] dark:border-[#38B794]"
              : "bg-[#0E7673] dark:bg-[#38B794] hover:bg-[#0A5A58] dark:hover:bg-[#2EA181] text-white dark:text-[#062625]"
          }`}
        >
          <Power size={20} strokeWidth={2.5} />
          <span>
            {isOnline
              ? t("driver_ui.go_offline_btn", "Passer hors ligne")
              : t("driver_ui.go_online_btn", "Passer en ligne")}
          </span>
        </button>
      </div>

      {/* INCOMING REAL ORDER OFFER OVERLAY */}
      {isOnline && currentRequest && (
        <div className="absolute inset-0 z-[500] bg-[#F4F8F7] dark:bg-[#0D1A19] text-[#0A3D3B] dark:text-white flex flex-col overflow-hidden animate-fade-in">
          <div className="h-1 w-full bg-[#DCE7E5] dark:bg-white/10 shrink-0">
            <div
              className="h-full bg-[#0E7673] dark:bg-[#38B794] animate-shrink-x"
              style={{ animationDuration: "30s", transformOrigin: "left" }}
            />
          </div>

          <div className="px-5 pt-5 pb-2 text-center shrink-0">
            <h2 className="text-lg font-bold">
              {t("driver_ui.new_order", "Nouvelle course")}
            </h2>
            <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mt-0.5 tabular-nums">
              #{String(currentRequest.id).slice(0, 8).toUpperCase()} ·{" "}
              {t("driver_ui.offer_available", "Course disponible")}
            </p>
          </div>

          <div className="relative flex-1 min-h-[150px] w-full">
            <LiveDeliveryMap
              center={requestPickupPos ?? mapCenter}
              driverPos={requestPickupPos ?? mapCenter}
              targetPos={requestDestPos}
              mode={requestDestPos ? "navigation" : "radar"}
              zoom={14}
              interactive={false}
              vehicleType={driverProfile?.vehicleType}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#F4F8F7] dark:from-[#0D1A19] to-transparent z-[400]"
            />
          </div>

          <div className="w-full px-4 pb-5 space-y-2.5 shrink-0 z-10 overflow-y-auto max-h-[65%]">
            <div className="rounded-3xl bg-white dark:bg-[#1A2A29] border border-[#DCE7E5] dark:border-white/10 p-3.5 space-y-3 shadow-md">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">
                    {currentRequest.pharmacyName || t("pharmacy", "Pharmacie")}
                  </p>
                  {currentRequest.pharmacyAddress && (
                    <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] truncate mt-0.5">
                      {currentRequest.pharmacyAddress}
                    </p>
                  )}
                </div>
                {requestEtaMin !== null && (
                  <span className="text-xs font-bold text-[#0E7673] dark:text-[#38B794] whitespace-nowrap shrink-0 tabular-nums pt-0.5">
                    {requestEtaMin} min
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5 pt-2 border-t border-[#E7F1F1] dark:border-white/10">
                <UserAvatar
                  userId={currentRequest.patientId}
                  photoUrl={currentRequest.patientPhoto}
                  name={currentRequest.patientName || t("customer", "Client")}
                  className="w-9 h-9 rounded-full object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-bold text-xs truncate">
                    {currentRequest.patientName || t("customer", "Client")}
                  </p>
                  <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] truncate">
                    {t("customer", "Client")} · {currentRequest.items?.length || 1}{" "}
                    {t("items", "article(s)")}
                  </p>
                </div>
              </div>

              {(currentRequest.notes || currentRequest.deliveryNotes) && (
                <div className="rounded-2xl bg-[#F4F8F7] dark:bg-[#243735] p-2.5 text-[11px] text-[#0A3D3B] dark:text-[#DCE7E5] leading-relaxed">
                  {currentRequest.notes || currentRequest.deliveryNotes}
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white dark:bg-[#1A2A29] border border-[#DCE7E5] dark:border-white/10 p-3.5 space-y-1.5 text-xs shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5C807F] dark:text-[#9FC8C7]">
                  {t("driver_ui.service", "Service")}
                </span>
                <span className="font-bold capitalize">
                  {currentRequest.deliveryMethod || t("driver_ui.express", "Express")}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5C807F] dark:text-[#9FC8C7] shrink-0">
                  {t("driver_ui.dropoff", "Destination")}
                </span>
                <span className="font-bold truncate text-right">
                  {currentRequest.deliveryAddress || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5C807F] dark:text-[#9FC8C7]">
                  {t("driver_ui.earning_distance", "Gain & Distance")}
                </span>
                <span className="font-bold text-[#0E7673] dark:text-[#38B794] tabular-nums">
                  {formatCurrency(requestFee)}
                  {requestDistanceKm !== null
                    ? ` · ${requestDistanceKm.toFixed(1)} km`
                    : ""}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5C807F] dark:text-[#9FC8C7]">
                  {t("driver_ui.payment", "Paiement")}
                </span>
                <span className="font-bold capitalize">
                  {currentRequest.paymentMethod || "—"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <div className="flex-1 min-w-0">
                <SlideToConfirm
                  label={t("driver_ui.slide_to_accept", "Glisser pour accepter")}
                  onConfirm={handleAcceptOrder}
                  loading={processing}
                  disabled={processing}
                />
              </div>
              <button
                type="button"
                disabled={processing}
                onClick={handleRejectOrder}
                aria-label={t("driver_ui.reject", "Refuser")}
                className="w-14 h-14 shrink-0 rounded-full bg-white dark:bg-[#1F312F] hover:bg-[#E7F1F1] dark:hover:bg-[#29403D] border border-[#DCE7E5] dark:border-white/15 text-[#0A3D3B] dark:text-white flex items-center justify-center shadow-sm transition active:scale-95"
              >
                <X size={22} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

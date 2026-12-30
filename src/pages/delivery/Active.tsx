import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Package,
  MapPin,
  Phone,
  Camera,
  CheckCircle,
  Navigation,
  MessageCircle,
  ArrowLeft,
  Loader2,
  X,
  LocateFixed,
  CornerUpRight,
  Layers,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  collection,
  query,
  where,
  updateDoc,
  doc,
  onSnapshot,
  getDoc,
  serverTimestamp,
  ref,
  uploadBytesResumable,
  getDownloadURL,
} from "../../lib/firebase";
import { db, storage, handleFirestoreError, OperationType } from "../../lib/firebase";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../components/AuthProvider";
import { useTranslation } from "react-i18next";
import { getRoadRoute } from "../../lib/routing";
import {
  LiveDeliveryMap,
  RouteMetrics,
} from "../../components/delivery/LiveDeliveryMap";
import { SlideToConfirm } from "../../components/delivery/SlideToConfirm";
import { UserAvatar } from "../../components/common/UserAvatar";
import { formatCurrency } from "../../lib/utils";
import { useGoogleMapsStatus } from "../../hooks/useGoogleMapsStatus";
import toast from "react-hot-toast";

type DeliveryStage =
  | "to_pharmacy"
  | "at_pharmacy"
  | "to_customer"
  | "at_customer"
  | "completed";

async function geocodeRealAddress(
  address: string,
  googleApiKey?: string
): Promise<[number, number] | null> {
  const cleaned = address?.trim();
  if (!cleaned) return null;

  // Prefer Google Geocoding API directly when configured
  if (googleApiKey) {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(cleaned)}&key=${encodeURIComponent(googleApiKey)}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        const loc = json.results?.[0]?.geometry?.location;
        if (loc && typeof loc.lat === "number" && typeof loc.lng === "number") {
          return [loc.lat, loc.lng];
        }
      }
    } catch {}
  }

  // Fallback: OpenStreetMap Nominatim real geocoding
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(cleaned)}`,
      { headers: { Accept: "application/json" } }
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.[0]?.lat && data?.[0]?.lon) {
        return [parseFloat(data[0].lat), parseFloat(data[0].lon)];
      }
    }
  } catch {}

  return null;
}

export function DeliveryActive() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { apiKey: mapsApiKey, isAvailable: mapsAvailable } = useGoogleMapsStatus();

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [driverPos, setDriverPos] = useState<[number, number] | null>(null);
  const [driverVehicleType, setDriverVehicleType] = useState<string>("motorcycle");
  const [liveSpeedKmh, setLiveSpeedKmh] = useState<number | null>(null);
  const [stage, setStage] = useState<DeliveryStage>("to_pharmacy");

  const [pharmacy, setPharmacy] = useState<any>(null);
  const [patientUser, setPatientUser] = useState<any>(null);
  const [geocodedPharmacyPos, setGeocodedPharmacyPos] = useState<[number, number] | null>(null);
  const [geocodedPatientPos, setGeocodedPatientPos] = useState<[number, number] | null>(null);

  const [routeCoordinates, setRouteCoordinates] = useState<[number, number][]>([]);
  const [routeDistanceText, setRouteDistanceText] = useState<string>("—");
  const [routeEtaMins, setRouteEtaMins] = useState<number | null>(null);
  const [routeStreetName, setRouteStreetName] = useState<string>("");

  const [forceSatellite, setForceSatellite] = useState(false);
  const [lockOnDriver, setLockOnDriver] = useState(true);
  const [sheetExpanded, setSheetExpanded] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [activeCount, setActiveCount] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  // Driver vehicle & last real saved GPS coords
  useEffect(() => {
    if (!user) return;
    getDoc(doc(db, "drivers", user.uid))
      .then((snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        if (d?.vehicleType) setDriverVehicleType(d.vehicleType);
        const sLat = Number(d?.lat ?? d?.latitude);
        const sLng = Number(d?.lng ?? d?.longitude);
        if (!isNaN(sLat) && !isNaN(sLng) && sLat !== 0 && sLng !== 0) {
          setDriverPos((prev) => prev ?? [sLat, sLng]);
        }
      })
      .catch(() => {});
  }, [user]);

  // Real-time browser GPS tracking
  useEffect(() => {
    if (!navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setDriverPos([lat, lng]);
        if (typeof pos.coords.speed === "number" && pos.coords.speed >= 0) {
          setLiveSpeedKmh(Math.round(pos.coords.speed * 3.6));
        } else {
          setLiveSpeedKmh(null);
        }

        if (user && order?.id) {
          updateDoc(doc(db, "drivers", user.uid), {
            lat,
            lng,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      },
      (err) => console.warn("GPS error:", err),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [user, order?.id]);

  // Active order real-time subscription
  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const activeQ = query(
      collection(db, "orders"),
      where("driverId", "==", user.uid),
      where("status", "in", [
        "driver_assigned",
        "out_for_delivery",
        "preparing",
        "ready",
        "ready_for_pickup",
        "delivering",
        "en_route_to_pharmacy",
      ])
    );

    const unsubscribe = onSnapshot(
      activeQ,
      async (snap) => {
        setActiveCount(snap.docs.length);
        if (!snap.empty) {
          const activeDoc = snap.docs[0];
          const orderData: any = { id: activeDoc.id, ...activeDoc.data() };
          setOrder(orderData);

          let currentStage: DeliveryStage = orderData.deliveryStage || "to_pharmacy";
          if (!orderData.deliveryStage) {
            currentStage =
              orderData.status === "out_for_delivery" ||
              orderData.status === "delivering"
                ? "to_customer"
                : "to_pharmacy";
          }
          setStage(currentStage);

          if (orderData.pharmacyId) {
            try {
              const pSnap = await getDoc(doc(db, "pharmacies", orderData.pharmacyId));
              if (pSnap.exists()) setPharmacy({ id: pSnap.id, ...pSnap.data() });
            } catch {}
          }

          if (orderData.patientId) {
            try {
              const uSnap = await getDoc(doc(db, "users", orderData.patientId));
              if (uSnap.exists()) setPatientUser({ id: uSnap.id, ...uSnap.data() });
            } catch {}
          }
        } else {
          setOrder(null);
        }
        setLoading(false);
      },
      (error) => {
        console.error("Active order query error:", error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const isPharmacyStep = stage === "to_pharmacy" || stage === "at_pharmacy";

  // Strictly real stored coordinates (no fake offsets!)
  const storedPharmacyPos: [number, number] | null = useMemo(() => {
    const lat = Number(order?.pharmacyLat ?? pharmacy?.lat ?? pharmacy?.latitude);
    const lng = Number(order?.pharmacyLng ?? pharmacy?.lng ?? pharmacy?.longitude);
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) return [lat, lng];
    return null;
  }, [order, pharmacy]);

  const storedPatientPos: [number, number] | null = useMemo(() => {
    const lat = Number(
      order?.destLat ??
        order?.deliveryLocation?.lat ??
        patientUser?.lat ??
        patientUser?.latitude
    );
    const lng = Number(
      order?.destLng ??
        order?.deliveryLocation?.lng ??
        patientUser?.lng ??
        patientUser?.longitude
    );
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) return [lat, lng];
    return null;
  }, [order, patientUser]);

  // Real address geocoding when stored coordinates are missing
  useEffect(() => {
    if (!order || storedPharmacyPos) return;
    const addr = order.pharmacyAddress || pharmacy?.address || order.pharmacyName;
    if (!addr) return;
    let cancelled = false;
    geocodeRealAddress(addr, mapsAvailable ? mapsApiKey : undefined).then((coords) => {
      if (!cancelled && coords) setGeocodedPharmacyPos(coords);
    });
    return () => {
      cancelled = true;
    };
  }, [order?.id, storedPharmacyPos, pharmacy?.address, mapsAvailable, mapsApiKey]);

  useEffect(() => {
    if (!order || storedPatientPos) return;
    const addr = order.deliveryAddress || patientUser?.address || order.address;
    if (!addr) return;
    let cancelled = false;
    geocodeRealAddress(addr, mapsAvailable ? mapsApiKey : undefined).then((coords) => {
      if (!cancelled && coords) setGeocodedPatientPos(coords);
    });
    return () => {
      cancelled = true;
    };
  }, [order?.id, storedPatientPos, patientUser?.address, mapsAvailable, mapsApiKey]);

  const pharmacyPos = storedPharmacyPos ?? geocodedPharmacyPos;
  const patientPos = storedPatientPos ?? geocodedPatientPos;
  const activeTargetPos = isPharmacyStep ? pharmacyPos : patientPos;

  const handleGoogleRouteCalculated = useCallback((metrics: RouteMetrics) => {
    setRouteCoordinates(metrics.coordinates);
    setRouteDistanceText(
      metrics.distanceMeters < 1000
        ? `${metrics.distanceMeters} m`
        : `${(metrics.distanceMeters / 1000).toFixed(1)} km`
    );
    setRouteEtaMins(Math.max(1, Math.ceil(metrics.durationSeconds / 60)));
    if (metrics.streetName) setRouteStreetName(metrics.streetName);
  }, []);

  // Real OSRM fallback routing ONLY when Google Maps API key is not active
  useEffect(() => {
    if (mapsAvailable || !order || !driverPos || !activeTargetPos) return;
    let mounted = true;
    getRoadRoute(driverPos, activeTargetPos).then((result) => {
      if (!mounted) return;
      setRouteCoordinates(result.coordinates);
      setRouteDistanceText(
        result.distanceMeters < 1000
          ? `${result.distanceMeters} m`
          : `${(result.distanceMeters / 1000).toFixed(1)} km`
      );
      setRouteEtaMins(Math.max(1, Math.ceil(result.durationSeconds / 60)));
      setRouteStreetName(result.summary || "");
    });
    return () => {
      mounted = false;
    };
  }, [
    mapsAvailable,
    order?.id,
    driverPos?.[0],
    driverPos?.[1],
    activeTargetPos?.[0],
    activeTargetPos?.[1],
    isPharmacyStep,
  ]);

  const handleAdvanceStage = async () => {
    if (!order) return;
    setProcessing(true);
    let nextStage: DeliveryStage = stage;

    try {
      if (stage === "to_pharmacy") {
        nextStage = "at_pharmacy";
        await updateDoc(doc(db, "orders", order.id), {
          deliveryStage: nextStage,
          updatedAt: serverTimestamp(),
        });
        toast.success(t("driver_ui.arrived_pharmacy", "Arrivé à la pharmacie !"));
      } else if (stage === "at_pharmacy") {
        nextStage = "to_customer";
        await updateDoc(doc(db, "orders", order.id), {
          status: "out_for_delivery",
          deliveryStage: nextStage,
          outForDeliveryAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        toast.success(
          t("driver_ui.picked_up_toast", "Colis récupéré ! Direction le client.")
        );
      } else if (stage === "to_customer") {
        nextStage = "at_customer";
        await updateDoc(doc(db, "orders", order.id), {
          deliveryStage: nextStage,
          updatedAt: serverTimestamp(),
        });
        toast.success(t("driver_ui.arrived_customer", "Arrivé chez le client !"));
      } else if (stage === "at_customer") {
        if (!proofPreview) {
          toast.error(
            t("driver_ui.proof_required", "Ajoutez une photo preuve de livraison.")
          );
          setProcessing(false);
          return;
        }
        setUploadingProof(true);
        let photoUrl = proofPreview;
        if (proofFile && user) {
          try {
            const fileRef = ref(
              storage,
              `deliveries/proofs/${order.id}_${Date.now()}.jpg`
            );
            const task = uploadBytesResumable(fileRef, proofFile);
            photoUrl = await new Promise((resolve, reject) => {
              task.on("state_changed", null, reject, async () => {
                resolve(await getDownloadURL(task.snapshot.ref));
              });
            });
          } catch {}
        }

        nextStage = "completed";
        await updateDoc(doc(db, "orders", order.id), {
          status: "delivered",
          deliveryStage: nextStage,
          proofOfDeliveryUrl: photoUrl,
          proof_of_delivery_url: photoUrl,
          deliveryProofPhoto: photoUrl,
          deliveryProofUrl: photoUrl,
          proofUrl: photoUrl,
          deliveredAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        try {
          await supabase
            .from("orders")
            .update({
              status: "delivered",
              proof_of_delivery_url: photoUrl,
              updated_at: new Date().toISOString(),
            })
            .eq("id", order.id);
        } catch {}

        toast.success(
          t("driver_ui.delivery_completed", "Livraison validée avec succès !")
        );
        setTimeout(() => navigate("/delivery"), 900);
      }

      setStage(nextStage);
    } catch (error) {
      toast.error(t("driver_ui.update_error", "Erreur lors de la mise à jour."));
      handleFirestoreError(error, OperationType.UPDATE, "orders");
    } finally {
      setProcessing(false);
      setUploadingProof(false);
    }
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofFile(file);
    const reader = new FileReader();
    reader.onload = (evt) => {
      if (evt.target?.result) setProofPreview(evt.target.result as string);
    };
    reader.readAsDataURL(file);
  };

  const mapCenter: [number, number] = driverPos ?? activeTargetPos ?? [4.0511, 9.7679];

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#F4F8F7] dark:bg-[#0D1A19] text-[#0A3D3B] dark:text-[#E7F1F1] p-8">
        <Loader2 size={32} className="animate-spin text-[#0E7673] dark:text-[#38B794] mb-3" />
        <p className="text-sm text-[#5C807F] dark:text-[#9FC8C7]">
          {t("driver_ui.loading_map", "Chargement de la carte GPS...")}
        </p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="relative flex-1 w-full h-full overflow-hidden bg-[#EDF2F1] dark:bg-[#0D1A19] text-[#0A3D3B] dark:text-white">
        <LiveDeliveryMap
          center={mapCenter}
          driverPos={mapCenter}
          mode="radar"
          forceSatellite={forceSatellite}
          zoom={14}
          vehicleType={driverVehicleType}
        />

        <div className="absolute top-10 left-4 right-4 z-[400] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate("/delivery")}
            className="w-11 h-11 rounded-full bg-white/95 dark:bg-[#132423]/90 backdrop-blur-md border border-[#DCE7E5] dark:border-white/15 text-[#0A3D3B] dark:text-white flex items-center justify-center shadow-lg"
            aria-label={t("back", "Retour")}
          >
            <ArrowLeft size={20} />
          </button>
          <button
            type="button"
            onClick={() => setForceSatellite((prev) => !prev)}
            className={`w-11 h-11 rounded-full backdrop-blur-md border shadow-lg flex items-center justify-center transition ${
              forceSatellite
                ? "bg-[#0E7673] dark:bg-[#38B794] text-white dark:text-[#062625] border-transparent"
                : "bg-white/95 dark:bg-[#132423]/90 text-[#0A3D3B] dark:text-white border-[#DCE7E5] dark:border-white/15"
            }`}
            aria-label={t("driver_ui.map_style", "Vue satellite")}
          >
            <Layers size={19} />
          </button>
        </div>

        <div className="absolute inset-x-4 bottom-6 z-[400]">
          <div className="rounded-3xl bg-white/95 dark:bg-[#132423]/95 backdrop-blur-md border border-[#DCE7E5] dark:border-white/10 p-6 text-center shadow-2xl space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E7F1F1] dark:bg-[#38B794]/15 text-[#0E7673] dark:text-[#38B794] flex items-center justify-center">
              <Package size={26} />
            </div>
            <div>
              <h2 className="text-lg font-bold">
                {t("driver_ui.no_active_title", "Aucune livraison active")}
              </h2>
              <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mt-1">
                {t(
                  "driver_ui.no_active_desc",
                  "Passez en ligne depuis l'accueil pour recevoir une nouvelle course."
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/delivery")}
              className="w-full min-h-[48px] rounded-full bg-[#0E7673] dark:bg-[#38B794] text-white dark:text-[#062625] font-bold text-sm transition"
            >
              {t("driver_ui.back_home", "Retour à l'accueil")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const targetName = isPharmacyStep
    ? order.pharmacyName || pharmacy?.name || t("pharmacy", "Pharmacie")
    : order.patientName || patientUser?.name || t("customer", "Client");

  const targetAddress = isPharmacyStep
    ? order.pharmacyAddress || pharmacy?.address || "—"
    : order.deliveryAddress || patientUser?.address || order.address || "—";

  const targetPhone = isPharmacyStep
    ? order.pharmacyPhone || pharmacy?.phone
    : order.patientPhone || patientUser?.phone;

  const targetPhoto = isPharmacyStep
    ? order.pharmacyPhoto || pharmacy?.photoURL || pharmacy?.photoUrl || pharmacy?.logoUrl
    : order.patientPhoto ||
      patientUser?.photoURL ||
      patientUser?.photoUrl ||
      patientUser?.avatar_url;

  const etaClock = (() => {
    if (routeEtaMins === null) return "—";
    const d = new Date(Date.now() + routeEtaMins * 60000);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  })();

  const deliveryFee = Number(
    order.deliveryFee ?? order.delivery_fee ?? (order.total ? order.total * 0.1 : 0)
  );

  const stageProgress =
    stage === "to_pharmacy"
      ? 25
      : stage === "at_pharmacy"
      ? 50
      : stage === "to_customer"
      ? 78
      : stage === "at_customer"
      ? 95
      : 100;

  const stageLabel =
    stage === "to_pharmacy"
      ? t("driver_ui.stage_to_pharmacy", "Vers pharmacie")
      : stage === "at_pharmacy"
      ? t("driver_ui.stage_at_pharmacy", "À la pharmacie")
      : stage === "to_customer"
      ? t("driver_ui.stage_to_customer", "En livraison")
      : t("driver_ui.stage_at_customer", "Chez le client");

  const nextActionLabel =
    stage === "to_pharmacy"
      ? t("driver_ui.btn_arrived_pharmacy", "Arrivé à la pharmacie")
      : stage === "at_pharmacy"
      ? t("driver_ui.btn_picked_up", "Colis récupéré")
      : stage === "to_customer"
      ? t("driver_ui.btn_arrived_customer", "Arrivé chez le client")
      : t("driver_ui.btn_complete", "Glisser pour valider");

  return (
    <div className="relative w-full h-full flex-1 overflow-hidden bg-[#EDF2F1] dark:bg-[#0D1A19] text-[#0A3D3B] dark:text-white flex flex-col">
      {/* 1. FULLSCREEN IN-APP GOOGLE MAPS / THEME-MATCHED LIVE MAP */}
      <div className="absolute inset-0 z-0">
        <LiveDeliveryMap
          center={mapCenter}
          driverPos={mapCenter}
          targetPos={activeTargetPos}
          routeCoords={routeCoordinates}
          vehicleType={driverVehicleType}
          mode={activeTargetPos ? "navigation" : "radar"}
          forceSatellite={forceSatellite}
          lockOnDriver={lockOnDriver}
          zoom={15}
          onUserDrag={() => setLockOnDriver(false)}
          onRouteCalculated={handleGoogleRouteCalculated}
        />
      </div>

      {/* 2. TOP TURN-BY-TURN HUD (IN-APP, NO EXTERNAL APPS) */}
      <div className="absolute top-10 left-3.5 right-3.5 z-[400] pointer-events-none">
        <div className="flex items-start justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-2.5 rounded-2xl bg-white/95 dark:bg-[#111E1D]/90 backdrop-blur-md border border-[#DCE7E5] dark:border-white/15 shadow-lg min-w-0 flex-1">
            <button
              type="button"
              onClick={() => navigate("/delivery")}
              className="w-10 h-10 shrink-0 rounded-xl bg-[#E7F1F1] dark:bg-[#38B794]/15 text-[#0E7673] dark:text-[#38B794] flex items-center justify-center"
              aria-label={t("back", "Retour")}
            >
              <CornerUpRight size={20} strokeWidth={2.5} />
            </button>
            <div className="min-w-0">
              <p className="text-lg font-bold leading-none tabular-nums">
                {routeDistanceText}
              </p>
              <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] truncate mt-1">
                {routeStreetName || targetAddress}
              </p>
            </div>
          </div>

          <div className="pointer-events-auto flex flex-col items-end gap-2 shrink-0">
            <div className="flex items-center rounded-full bg-white/95 dark:bg-[#111E1D]/90 backdrop-blur-md border border-[#DCE7E5] dark:border-white/15 p-1 shadow-lg">
              <span className="px-2 py-0.5 text-[11px] font-bold tabular-nums">
                {liveSpeedKmh !== null ? `${liveSpeedKmh}` : "—"}
              </span>
              <span className="w-8 h-8 rounded-full bg-[#0E7673] dark:bg-white text-white dark:text-[#0A3D3B] text-[11px] font-bold flex items-center justify-center tabular-nums">
                {routeEtaMins ?? "—"}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setForceSatellite((prev) => !prev)}
                aria-label={t("driver_ui.map_style", "Vue satellite")}
                className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center shadow-md transition ${
                  forceSatellite
                    ? "bg-[#0E7673] dark:bg-[#38B794] text-white dark:text-[#062625] border-transparent"
                    : "bg-white/95 dark:bg-[#111E1D]/90 text-[#0A3D3B] dark:text-white border-[#DCE7E5] dark:border-white/15"
                }`}
              >
                <Layers size={16} />
              </button>
              <button
                type="button"
                onClick={() => setLockOnDriver(true)}
                aria-label={t("driver_ui.recenter", "Recentrer")}
                className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center shadow-md transition ${
                  lockOnDriver
                    ? "bg-[#0E7673] dark:bg-[#38B794] text-white dark:text-[#062625] border-transparent"
                    : "bg-white/95 dark:bg-[#111E1D]/90 text-[#0A3D3B] dark:text-white border-[#DCE7E5] dark:border-white/15"
                }`}
              >
                <LocateFixed size={16} />
              </button>
              {activeCount > 1 && (
                <div className="w-9 h-9 rounded-full bg-[#38B794] text-[#062625] font-bold text-xs flex items-center justify-center shadow-md tabular-nums">
                  {activeCount}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. BOTTOM FLOATING TRACKING SHEET (NO GOOGLE MAPS / WAZE BUTTONS) */}
      <div className="mt-auto relative z-[400] w-full px-2.5 pb-3 pointer-events-auto">
        <div className="rounded-3xl bg-white/95 dark:bg-[#13201F]/95 backdrop-blur-xl border border-[#DCE7E5] dark:border-white/10 shadow-[0_-8px_32px_rgba(0,0,0,0.16)] dark:shadow-[0_-12px_40px_rgba(0,0,0,0.5)] p-4 space-y-3.5">
          <button
            type="button"
            onClick={() => setSheetExpanded((prev) => !prev)}
            aria-label={t("driver_ui.toggle_panel", "Afficher ou réduire")}
            className="w-full flex justify-center -mt-1 pb-0.5"
          >
            <span className="w-11 h-1 rounded-full bg-[#CBD5E1] dark:bg-white/25" />
          </button>

          {/* Headline Real ETA / Distance + Stage */}
          <div className="flex items-center justify-between gap-2">
            <p className="text-base font-bold tabular-nums">
              {routeEtaMins !== null ? `${routeEtaMins} min` : "—"}{" "}
              <span className="text-[#5C807F] dark:text-[#9FC8C7] font-normal">·</span>{" "}
              {routeDistanceText}
            </p>
            <span className="text-[11px] font-bold text-[#0E7673] dark:text-amber-300 bg-[#E7F1F1] dark:bg-amber-400/15 px-3 py-1 rounded-full whitespace-nowrap">
              {stageLabel}
            </span>
          </div>

          {sheetExpanded && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
                    {t("earning", "Gain")}
                  </p>
                  <p className="text-sm font-bold truncate tabular-nums mt-0.5">
                    {formatCurrency(deliveryFee)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">ETA</p>
                  <p className="text-sm font-bold truncate tabular-nums mt-0.5">
                    {etaClock}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
                    {isPharmacyStep
                      ? t("pharmacy", "Pharmacie")
                      : t("customer", "Client")}
                  </p>
                  <p className="text-sm font-bold truncate mt-0.5">{targetName}</p>
                </div>
              </div>

              <div className="relative py-1.5">
                <div className="h-1.5 w-full rounded-full bg-[#E7F1F1] dark:bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0E7673] dark:bg-[#38B794] transition-all duration-500"
                    style={{ width: `${stageProgress}%` }}
                  />
                </div>
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#0E7673] dark:bg-white text-white dark:text-[#062625] shadow-md flex items-center justify-center transition-all duration-500"
                  style={{ left: `${stageProgress}%` }}
                >
                  <Navigation size={10} className="fill-current rotate-90" />
                </div>
              </div>
            </>
          )}

          {/* Contact Row + Internal Message & Phone */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <UserAvatar
                userId={isPharmacyStep ? order.pharmacyId : order.patientId}
                photoUrl={targetPhoto}
                name={targetName}
                className="w-10 h-10 rounded-full object-cover shrink-0 border border-[#DCE7E5] dark:border-white/15"
              />
              <div className="min-w-0">
                <p className="font-bold text-sm truncate">{targetName}</p>
                <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] truncate">
                  {targetAddress}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate(`/delivery/messages/${order.id}`)}
                aria-label={t("message", "Message")}
                className="w-10 h-10 rounded-full bg-[#E7F1F1] dark:bg-white/10 hover:bg-[#D7F1EA] dark:hover:bg-white/20 text-[#0A3D3B] dark:text-white flex items-center justify-center transition"
              >
                <MessageCircle size={17} />
              </button>
              {targetPhone && (
                <a
                  href={`tel:${targetPhone}`}
                  aria-label={t("call", "Appeler")}
                  className="w-10 h-10 rounded-full bg-[#E7F1F1] dark:bg-white/10 hover:bg-[#D7F1EA] dark:hover:bg-white/20 text-[#0A3D3B] dark:text-white flex items-center justify-center transition"
                >
                  <Phone size={17} />
                </a>
              )}
            </div>
          </div>

          {sheetExpanded && (
            <>
              {stage === "at_customer" && (
                <div className="rounded-2xl bg-[#F4F8F7] dark:bg-white/5 border border-dashed border-[#0E7673]/40 dark:border-[#38B794]/50 p-3">
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                  {proofPreview ? (
                    <div className="relative rounded-xl overflow-hidden max-h-32 bg-black/90 flex items-center justify-center">
                      <img
                        src={proofPreview}
                        alt={t("driver_ui.proof_alt", "Preuve de livraison")}
                        className="max-h-32 object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setProofPreview(null);
                          setProofFile(null);
                        }}
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center"
                        aria-label={t("remove", "Supprimer")}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full min-h-[44px] rounded-xl bg-[#E7F1F1] dark:bg-[#38B794]/15 text-[#0E7673] dark:text-[#38B794] font-bold text-xs flex items-center justify-center gap-2 transition"
                    >
                      <Camera size={16} />
                      <span>
                        {t("driver_ui.take_proof", "Prendre la photo de livraison")}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {stage === "at_customer" ? (
                <SlideToConfirm
                  label={nextActionLabel}
                  onConfirm={handleAdvanceStage}
                  disabled={processing || !proofPreview || uploadingProof}
                  loading={processing || uploadingProof}
                />
              ) : (
                <button
                  type="button"
                  disabled={processing}
                  onClick={handleAdvanceStage}
                  className="w-full min-h-[50px] rounded-full bg-[#0E7673] dark:bg-[#38B794] hover:bg-[#0A5A58] dark:hover:bg-[#2EA181] text-white dark:text-[#062625] font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.98] disabled:opacity-60"
                >
                  {processing ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : stage === "to_customer" ? (
                    <MapPin size={18} />
                  ) : stage === "at_pharmacy" ? (
                    <Package size={18} />
                  ) : (
                    <CheckCircle size={18} />
                  )}
                  <span>{nextActionLabel}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

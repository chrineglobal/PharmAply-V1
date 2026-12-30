import React, { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  Edit2,
  User,
  Clock,
  ShieldCheck,
  LogOut,
  FileText,
  Globe,
  Car,
  CreditCard,
  Lock,
  Save,
  Camera,
  Loader2,
  Phone,
  Mail,
  MapPin,
  Bike,
  Trash2,
  X,
  Key,
  Eye,
  EyeOff,
  Star,
  Wallet,
  UploadCloud,
  ExternalLink,
  ChevronRight,
  Power,
  SunMoon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { auth, db, storage } from "../../lib/firebase";
import {
  doc,
  getDoc,
  getDocs,
  updateDoc,
  setDoc,
  signOut,
  ref,
  uploadBytesResumable,
  getDownloadURL,
  updateProfile,
  updatePassword,
  collection,
  query,
  where,
} from "../../lib/firebase";
import { useTheme } from "../../components/ThemeProvider";
import { formatCurrency } from "../../lib/utils";
import toast from "react-hot-toast";
import { GooglePlacesAddressInput } from "../../components/GooglePlacesAddressInput";
import { DarkModeToggle } from "../../components/DarkModeToggle";
import driverMotoImg from "../../assets/images/driver_moto_side_1798581407005.jpg";
import driverCarImg from "../../assets/images/driver_car_side_1798581406870.jpg";

interface DriverProfileData {
  id?: string;
  name?: string;
  displayName?: string;
  email?: string;
  phoneNumber?: string;
  phone?: string;
  photoURL?: string;
  photoUrl?: string;
  city?: string;
  operatingZone?: string;
  address?: string;
  bio?: string;
  vehicleType?: "motorcycle" | "car" | "van" | "bicycle";
  vehicleModel?: string;
  vehiclePlate?: string;
  vehicleColor?: string;
  payoutOperator?: string;
  bankName?: string;
  accountNumber?: string;
  beneficiaryName?: string;
  workStartTime?: string;
  workEndTime?: string;
  isOnline?: boolean;
  status?: "approved" | "pending_verification" | "rejected" | string;
  kyc_status?: "approved" | "pending_verification" | "rejected" | string;
  licenseDocUrl?: string;
  cniDocUrl?: string;
  insuranceDocUrl?: string;
}

interface DeliveryStats {
  completedCount: number;
  activeCount: number;
  totalEarnings: number;
  averageRating: number | null;
  totalReviewsCount: number;
}

interface RecentOrderItem {
  id: string;
  status: string;
  earning: number;
  dateMs: number;
}

function parseOrderMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val?.toDate === "function") {
    return val.toDate().getTime();
  }
  if (typeof val?.seconds === "number") {
    return val.seconds * 1000;
  }
  return 0;
}

function formatOrderDate(ms: number, locale: string, todayLabel: string): string {
  if (!ms) return "—";
  const d = new Date(ms);
  const now = new Date();
  const timeStr = d.toLocaleTimeString(locale || "fr", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (isToday) {
    return `${todayLabel}, ${timeStr}`;
  }
  const dateStr = d.toLocaleDateString(locale || "fr", {
    day: "numeric",
    month: "short",
  });
  return `${dateStr}, ${timeStr}`;
}

export function DeliveryProfile() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { primaryColor } = useTheme();
  const brandPrimary = primaryColor || "#0E7673";

  const fileInputRef = useRef<HTMLInputElement>(null);
  const licenseInputRef = useRef<HTMLInputElement>(null);
  const cniInputRef = useRef<HTMLInputElement>(null);
  const insuranceInputRef = useRef<HTMLInputElement>(null);

  const [driver, setDriver] = useState<DriverProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDocKey, setUploadingDocKey] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    try {
      return localStorage.getItem("driver_is_online") === "true";
    } catch {
      return false;
    }
  });
  const [togglingOnline, setTogglingOnline] = useState(false);

  // Real stats & recent history from orders collection
  const [stats, setStats] = useState<DeliveryStats>({
    completedCount: 0,
    activeCount: 0,
    totalEarnings: 0,
    averageRating: null,
    totalReviewsCount: 0,
  });
  const [recentHistory, setRecentHistory] = useState<RecentOrderItem[]>([]);

  // Modals & submenus
  const [isEditingBasic, setIsEditingBasic] = useState(false);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [formData, setFormData] = useState<DriverProfileData>({});
  const [confirmRemovePhotoOpen, setConfirmRemovePhotoOpen] = useState(false);

  // Password change
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const loadDriverAndStats = async () => {
    if (!auth.currentUser) {
      setLoading(false);
      return;
    }
    const userUid = auth.currentUser.uid;

    try {
      const driverDocRef = doc(db, "drivers", userUid);
      const driverSnap = await getDoc(driverDocRef);
      let profileData: DriverProfileData = {};

      if (driverSnap.exists()) {
        profileData = driverSnap.data() as DriverProfileData;
      }

      try {
        const userDocRef = doc(db, "users", userUid);
        const userSnap = await getDoc(userDocRef);
        if (userSnap.exists()) {
          const uData = userSnap.data();
          profileData.name =
            profileData.name ||
            uData.displayName ||
            uData.name ||
            auth.currentUser.displayName ||
            "";
          profileData.email =
            profileData.email || uData.email || auth.currentUser.email || "";
          profileData.phoneNumber =
            profileData.phoneNumber || uData.phoneNumber || uData.phone || "";
          profileData.photoURL =
            profileData.photoURL ||
            profileData.photoUrl ||
            uData.photoUrl ||
            uData.photoURL ||
            auth.currentUser.photoURL ||
            "";

          if (uData.status === "approved" || uData.kyc_status === "approved") {
            profileData.status = "approved";
            profileData.kyc_status = "approved";
          }
        }
      } catch (e) {
        console.warn("Could not load users doc fallback:", e);
      }

      const consolidated: DriverProfileData = {
        id: userUid,
        name: profileData.name || auth.currentUser.displayName || "",
        displayName: profileData.name || auth.currentUser.displayName || "",
        email: profileData.email || auth.currentUser.email || "",
        phoneNumber: profileData.phoneNumber || profileData.phone || "",
        photoURL:
          profileData.photoURL ||
          profileData.photoUrl ||
          auth.currentUser.photoURL ||
          "",
        city: profileData.city || "",
        operatingZone: profileData.operatingZone || "",
        address: profileData.address || "",
        bio: profileData.bio || "",
        vehicleType: profileData.vehicleType || undefined,
        vehicleModel: profileData.vehicleModel || "",
        vehiclePlate: profileData.vehiclePlate || "",
        vehicleColor: profileData.vehicleColor || "",
        payoutOperator: profileData.payoutOperator || profileData.bankName || "",
        bankName: profileData.bankName || profileData.payoutOperator || "",
        accountNumber: profileData.accountNumber || "",
        beneficiaryName: profileData.beneficiaryName || "",
        workStartTime: profileData.workStartTime || "",
        workEndTime: profileData.workEndTime || "",
        isOnline:
          typeof profileData.isOnline === "boolean"
            ? profileData.isOnline
            : undefined,
        status: profileData.status || "pending_verification",
        kyc_status: profileData.kyc_status || profileData.status || "pending_verification",
        licenseDocUrl: profileData.licenseDocUrl || "",
        cniDocUrl: profileData.cniDocUrl || "",
        insuranceDocUrl: profileData.insuranceDocUrl || "",
      };

      setDriver(consolidated);
      setFormData(consolidated);

      if (typeof consolidated.isOnline === "boolean") {
        setIsOnline(consolidated.isOnline);
        try {
          localStorage.setItem(
            "driver_is_online",
            consolidated.isOnline ? "true" : "false"
          );
        } catch {}
      }

      // Fetch real orders for this driver
      try {
        const qAll = query(
          collection(db, "orders"),
          where("driverId", "==", userUid)
        );
        const allSnap = await getDocs(qAll);
        const allOrders = allSnap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as any[];

        const deliveredOrders = allOrders.filter(
          (o) => o.status === "delivered"
        );
        const activeOrders = allOrders.filter((o) =>
          [
            "driver_assigned",
            "delivering",
            "en_route",
            "out_for_delivery",
            "accepted",
            "in_transit",
            "arrived_pharmacy",
            "picked_up",
            "arrived_customer",
          ].includes(o.status)
        );

        const totalEarningsCalculated = deliveredOrders.reduce((acc, order) => {
          const fee =
            order.deliveryFee ??
            order.delivery_fee ??
            (order.total ? Number(order.total) * 0.1 : 0);
          return acc + Number(fee || 0);
        }, 0);

        const ratingsArray: number[] = [];
        deliveredOrders.forEach((o) => {
          const r = o.driverRating ?? o.rating ?? o.note;
          if (typeof r === "number" && r > 0 && r <= 5) {
            ratingsArray.push(r);
          }
        });

        const avgRating =
          ratingsArray.length > 0
            ? parseFloat(
                (
                  ratingsArray.reduce((a, b) => a + b, 0) / ratingsArray.length
                ).toFixed(1)
              )
            : null;

        setStats({
          completedCount: deliveredOrders.length,
          activeCount: activeOrders.length,
          totalEarnings: totalEarningsCalculated,
          averageRating: avgRating,
          totalReviewsCount: ratingsArray.length,
        });

        const historyItems: RecentOrderItem[] = allOrders
          .filter((o) =>
            ["delivered", "cancelled", "canceled", "rejected"].includes(
              o.status
            )
          )
          .map((o) => ({
            id: o.id,
            status: o.status,
            earning: Number(
              o.deliveryFee ??
                o.delivery_fee ??
                (o.total ? Number(o.total) * 0.1 : 0) ??
                0
            ),
            dateMs: parseOrderMs(
              o.deliveredAt || o.completedAt || o.updatedAt || o.createdAt
            ),
          }))
          .sort((a, b) => b.dateMs - a.dateMs)
          .slice(0, 8);

        setRecentHistory(historyItems);
      } catch (statsErr) {
        console.warn("Could not calculate real order stats:", statsErr);
      }
    } catch (err) {
      console.error("Error fetching driver profile:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDriverAndStats();
  }, [activeMenu, isEditingBasic]);

  const handleToggleOnline = async () => {
    if (!auth.currentUser || togglingOnline) return;
    const isKycBlocked =
      driver?.kyc_status === "pending_verification" ||
      driver?.kyc_status === "rejected" ||
      driver?.status === "pending_verification" ||
      driver?.status === "rejected";

    if (!isOnline && isKycBlocked) {
      toast.error(
        t("driver_ui.kyc_pending_body", "Votre profil est en cours de vérification.")
      );
      return;
    }

    const next = !isOnline;
    setTogglingOnline(true);
    setIsOnline(next);
    try {
      localStorage.setItem("driver_is_online", next ? "true" : "false");
    } catch {}

    try {
      await setDoc(
        doc(db, "drivers", auth.currentUser.uid),
        {
          isOnline: next,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      toast.success(
        next
          ? t("driver_ui.now_online", "Vous êtes maintenant en ligne")
          : t("driver_ui.now_offline", "Vous êtes hors ligne")
      );
    } catch (err: any) {
      setIsOnline(!next);
      try {
        localStorage.setItem("driver_is_online", !next ? "true" : "false");
      } catch {}
      toast.error(
        err?.message ||
          t("driver_ui.update_error", "Impossible de mettre à jour le statut")
      );
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast.success(t("logout_success", "Déconnexion réussie"));
      navigate("/");
    } catch (err: any) {
      toast.error(err.message || t("logout_error", "Erreur lors de la déconnexion"));
    }
  };

  const openMenu = (menu: string) => {
    if (driver) {
      setFormData({ ...driver });
    }
    setActiveMenu(menu);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0] || !auth.currentUser) return;
    const file = e.target.files[0];

    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("photo_too_large", "La photo ne doit pas dépasser 5 Mo"));
      return;
    }

    setUploadingPhoto(true);
    const toastId = toast.loading(
      t("uploading_photo", "Téléchargement de la photo...")
    );

    try {
      let finalUrl = "";
      try {
        const fileRef = ref(
          storage,
          `profiles/${auth.currentUser.uid}/${Date.now()}_${file.name}`
        );
        const uploadTask = await uploadBytesResumable(fileRef, file);
        finalUrl = await getDownloadURL(uploadTask.ref);
      } catch (storageErr) {
        console.warn("Storage upload fallback to base64 data URL:", storageErr);
        finalUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
      }

      if (finalUrl) {
        try {
          await updateProfile(auth.currentUser, { photoURL: finalUrl });
        } catch (authErr) {
          console.warn("Auth updateProfile failed:", authErr);
        }

        try {
          await updateDoc(doc(db, "users", auth.currentUser.uid), {
            photoURL: finalUrl,
            photoUrl: finalUrl,
            updatedAt: new Date().toISOString(),
          });
        } catch (e) {
          console.warn("Users doc update failed:", e);
        }

        await setDoc(
          doc(db, "drivers", auth.currentUser.uid),
          {
            photoURL: finalUrl,
            photoUrl: finalUrl,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );

        setDriver((prev) =>
          prev ? { ...prev, photoURL: finalUrl, photoUrl: finalUrl } : null
        );
        setFormData((prev) => ({
          ...prev,
          photoURL: finalUrl,
          photoUrl: finalUrl,
        }));

        toast.success(
          t("photo_updated", "Photo de profil mise à jour avec succès"),
          { id: toastId }
        );
      }
    } catch (err: any) {
      console.error("Photo upload error:", err);
      toast.error(
        t("photo_upload_error", "Impossible de mettre à jour la photo : ") +
          (err.message || ""),
        { id: toastId }
      );
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const confirmRemovePhoto = async () => {
    if (!auth.currentUser) return;
    setConfirmRemovePhotoOpen(false);
    setUploadingPhoto(true);
    const toastId = toast.loading(
      t("removing_photo", "Suppression de la photo...")
    );

    try {
      try {
        await updateProfile(auth.currentUser, { photoURL: "" });
      } catch {}

      try {
        await updateDoc(doc(db, "users", auth.currentUser.uid), {
          photoURL: null,
          photoUrl: null,
        });
      } catch {}

      await setDoc(
        doc(db, "drivers", auth.currentUser.uid),
        {
          photoURL: null,
          photoUrl: null,
        },
        { merge: true }
      );

      setDriver((prev) =>
        prev ? { ...prev, photoURL: undefined, photoUrl: undefined } : null
      );
      setFormData((prev) => ({
        ...prev,
        photoURL: undefined,
        photoUrl: undefined,
      }));

      toast.success(t("photo_removed", "Photo supprimée avec succès"), {
        id: toastId,
      });
    } catch (err: any) {
      toast.error(
        err.message || t("photo_remove_error", "Erreur lors de la suppression"),
        { id: toastId }
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDocUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    docType: "license" | "cni" | "insurance"
  ) => {
    if (!e.target.files || !e.target.files[0] || !auth.currentUser) return;
    const file = e.target.files[0];

    setUploadingDocKey(docType);
    const toastId = toast.loading(
      t("uploading_document", "Téléversement du document...")
    );

    try {
      let finalDocUrl = "";
      try {
        const fileRef = ref(
          storage,
          `kyc/drivers/${auth.currentUser.uid}/${docType}_${Date.now()}_${file.name}`
        );
        const uploadTask = await uploadBytesResumable(fileRef, file);
        finalDocUrl = await getDownloadURL(uploadTask.ref);
      } catch (storageErr) {
        console.warn("Storage upload failed, using local base64 preview:", storageErr);
        finalDocUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
      }

      const docKeyMap = {
        license: "licenseDocUrl",
        cni: "cniDocUrl",
        insurance: "insuranceDocUrl",
      } as const;

      const fieldKey = docKeyMap[docType];

      await setDoc(
        doc(db, "drivers", auth.currentUser.uid),
        {
          [fieldKey]: finalDocUrl,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      setDriver((prev) => (prev ? { ...prev, [fieldKey]: finalDocUrl } : null));
      setFormData((prev) => ({ ...prev, [fieldKey]: finalDocUrl }));

      toast.success(
        t("document_uploaded_success", "Document téléversé avec succès !"),
        { id: toastId }
      );
    } catch (err: any) {
      console.error("Document upload error:", err);
      toast.error(
        t("document_upload_failed", "Échec du téléversement : ") +
          (err.message || ""),
        { id: toastId }
      );
    } finally {
      setUploadingDocKey(null);
      e.target.value = "";
    }
  };

  const handleSave = async (customPayload?: Partial<DriverProfileData>) => {
    if (!auth.currentUser) return;
    const payload = customPayload || formData;
    const toastId = toast.loading(
      t("saving_profile", "Enregistrement en cours...")
    );

    try {
      const cleanPayload: Record<string, any> = {
        ...payload,
        updatedAt: new Date().toISOString(),
      };

      if (cleanPayload.name) {
        cleanPayload.displayName = cleanPayload.name;
      }

      if (cleanPayload.name && cleanPayload.name !== auth.currentUser.displayName) {
        try {
          await updateProfile(auth.currentUser, {
            displayName: cleanPayload.name,
          });
        } catch (e) {
          console.warn("Auth name update failed:", e);
        }
      }

      try {
        await updateDoc(doc(db, "users", auth.currentUser.uid), {
          displayName: cleanPayload.name,
          name: cleanPayload.name,
          phoneNumber: cleanPayload.phoneNumber || cleanPayload.phone,
          phone: cleanPayload.phoneNumber || cleanPayload.phone,
          city: cleanPayload.city,
          address: cleanPayload.address,
        });
      } catch (e) {
        console.warn("User record update failed:", e);
      }

      await setDoc(doc(db, "drivers", auth.currentUser.uid), cleanPayload, {
        merge: true,
      });

      setDriver((prev) =>
        prev ? { ...prev, ...cleanPayload } : cleanPayload
      );
      toast.success(
        t("profile_updated_success", "Profil mis à jour avec succès !"),
        { id: toastId }
      );
      setActiveMenu(null);
      setIsEditingBasic(false);
    } catch (err: any) {
      console.error("Save error:", err);
      toast.error(
        err.message || t("profile_update_failed", "Échec de la mise à jour"),
        { id: toastId }
      );
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      toast.error(
        t(
          "password_too_short",
          "Le mot de passe doit comporter au moins 6 caractères"
        )
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(
        t("passwords_do_not_match", "Les mots de passe ne correspondent pas")
      );
      return;
    }

    setUpdatingPassword(true);
    const toastId = toast.loading(
      t("updating_password", "Mise à jour du mot de passe...")
    );

    try {
      await updatePassword(auth, newPassword);
      toast.success(
        t("password_updated", "Mot de passe modifié avec succès !"),
        { id: toastId }
      );
      setShowPasswordModal(false);
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      toast.error(
        err.message ||
          t("password_change_error", "Impossible de modifier le mot de passe"),
        { id: toastId }
      );
    } finally {
      setUpdatingPassword(false);
    }
  };

  const getVehicleLabel = (type?: string) => {
    if (type === "car") return t("car", "Voiture");
    if (type === "bicycle") return t("bicycle", "Vélo");
    if (type === "van") return t("van", "Camionnette");
    return t("motorcycle", "Moto");
  };

  const uploadedDocsCount = [
    driver?.licenseDocUrl,
    driver?.cniDocUrl,
    driver?.insuranceDocUrl,
  ].filter(Boolean).length;

  const avatarSrc =
    driver?.photoURL || driver?.photoUrl || auth.currentUser?.photoURL || "";

  if (loading) {
    return (
      <div className="flex-1 bg-[#F5F7F7] dark:bg-[#121615] flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-3">
          <Loader2
            className="w-8 h-8 animate-spin"
            style={{ color: brandPrimary }}
          />
          <p className="text-sm font-medium text-[#5A706F] dark:text-[#9CB0AE]">
            {t("loading_profile", "Chargement du profil...")}
          </p>
        </div>
      </div>
    );
  }

  // Submenu Views (Vehicle, Payout, Documents, Working Hours)
  if (activeMenu) {
    return (
      <div className="flex-1 bg-[#F5F7F7] dark:bg-[#121615] flex flex-col h-full overflow-hidden">
        <input
          type="file"
          ref={licenseInputRef}
          className="hidden"
          accept="image/*,.pdf"
          onChange={(e) => handleDocUpload(e, "license")}
        />
        <input
          type="file"
          ref={cniInputRef}
          className="hidden"
          accept="image/*,.pdf"
          onChange={(e) => handleDocUpload(e, "cni")}
        />
        <input
          type="file"
          ref={insuranceInputRef}
          className="hidden"
          accept="image/*,.pdf"
          onChange={(e) => handleDocUpload(e, "insurance")}
        />

        {/* Submenu Header */}
        <div className="px-4 pt-10 pb-3 flex items-center gap-3 bg-white dark:bg-[#1A201F] border-b border-[#E3EAE9] dark:border-white/10 shrink-0">
          <button
            onClick={() => setActiveMenu(null)}
            aria-label={t("back", "Retour")}
            className="w-9 h-9 flex items-center justify-center bg-[#F0F4F3] dark:bg-[#262E2C] text-[#0A2625] dark:text-white rounded-full active:scale-95 transition"
          >
            <ArrowLeft size={18} />
          </button>
          <h1 className="font-bold text-[#0A2625] dark:text-white text-base truncate">
            {activeMenu === "vehicle_details" &&
              t("vehicle_details", "Détails du véhicule")}
            {activeMenu === "payout_methods" &&
              t("payout_methods", "Moyens de retrait")}
            {activeMenu === "driver_documents" &&
              t("driver_documents", "Documents & Permis")}
            {activeMenu === "working_hours" &&
              t("working_hours", "Horaires & Disponibilité")}
          </h1>
        </div>

        {/* Submenu Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {activeMenu === "vehicle_details" && (
            <div className="bg-white dark:bg-[#1C2221] rounded-3xl p-4 border border-[#E3EAE9] dark:border-white/10 space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-[#E3EAE9] dark:border-white/10">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center bg-[#E7F4F1] dark:bg-[#263331] text-[#0E7673] dark:text-[#38B794] shrink-0">
                  <Car size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-[#0A2625] dark:text-white text-sm">
                    {t("vehicle_information", "Informations sur votre véhicule")}
                  </h3>
                  <p className="text-xs text-[#5A706F] dark:text-[#9CB0AE]">
                    {t(
                      "vehicle_info_desc",
                      "Renseignez les détails précis pour les clients et la pharmacie."
                    )}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-2">
                  {t("vehicle_type", "Type de véhicule")}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    {
                      id: "motorcycle",
                      label: t("motorcycle", "Moto / Scooter"),
                      icon: Bike,
                    },
                    { id: "car", label: t("car", "Voiture"), icon: Car },
                    {
                      id: "bicycle",
                      label: t("bicycle", "Vélo / Cargo"),
                      icon: Bike,
                    },
                    { id: "van", label: t("van", "Camionnette"), icon: Car },
                  ].map((v) => {
                    const IconComp = v.icon;
                    const isSelected =
                      (formData.vehicleType || "motorcycle") === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() =>
                          setFormData({ ...formData, vehicleType: v.id as any })
                        }
                        className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left font-bold text-xs transition ${
                          isSelected
                            ? "text-white border-transparent shadow-sm"
                            : "bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-[#E2ECEB] border-[#E3EAE9] dark:border-white/10"
                        }`}
                        style={
                          isSelected ? { backgroundColor: brandPrimary } : undefined
                        }
                      >
                        <IconComp
                          size={16}
                          className={
                            isSelected
                              ? "text-[#4ADE80]"
                              : "text-[#5A706F] dark:text-[#9CB0AE]"
                          }
                        />
                        <span className="truncate">{v.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1.5">
                  {t("vehicle_model", "Marque & Modèle du véhicule")}
                </label>
                <input
                  type="text"
                  value={formData.vehicleModel || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, vehicleModel: e.target.value })
                  }
                  placeholder={t("eg_yamaha", "ex: Yamaha Crypton 110, TVS...")}
                  className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-medium text-base outline-none focus:border-[#0E7673] transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1.5">
                    {t("vehicle_plate", "Plaque")}
                  </label>
                  <input
                    type="text"
                    value={formData.vehiclePlate || ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        vehiclePlate: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="LT 482 AB"
                    className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-bold text-base uppercase tracking-wider outline-none focus:border-[#0E7673] transition"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1.5">
                    {t("vehicle_color", "Couleur")}
                  </label>
                  <input
                    type="text"
                    value={formData.vehicleColor || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, vehicleColor: e.target.value })
                    }
                    placeholder={t("vehicle_color_placeholder", "Noir, Blanc...")}
                    className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-medium text-base outline-none focus:border-[#0E7673] transition"
                  />
                </div>
              </div>
            </div>
          )}

          {activeMenu === "payout_methods" && (
            <div className="bg-white dark:bg-[#1C2221] rounded-3xl p-4 border border-[#E3EAE9] dark:border-white/10 space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-[#E3EAE9] dark:border-white/10">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center bg-[#E7F4F1] dark:bg-[#263331] text-[#0E7673] dark:text-[#38B794] shrink-0">
                  <CreditCard size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-[#0A2625] dark:text-white text-sm">
                    {t("payout_details", "Compte de reversement")}
                  </h3>
                  <p className="text-xs text-[#5A706F] dark:text-[#9CB0AE]">
                    {t(
                      "payout_desc",
                      "Vos gains de livraison seront directement versés sur ce compte."
                    )}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-2">
                  {t("operator_or_bank", "Opérateur de paiement")}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: "MTN Mobile Money", label: "MTN Mobile Money" },
                    { id: "Orange Money", label: "Orange Money" },
                    { id: "Express Union", label: "Express Union" },
                    {
                      id: "Virement Bancaire",
                      label: t("bank_transfer", "Virement bancaire"),
                    },
                  ].map((op) => {
                    const isSelected =
                      (formData.payoutOperator ||
                        formData.bankName ||
                        "MTN Mobile Money") === op.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() =>
                          setFormData({
                            ...formData,
                            payoutOperator: op.id,
                            bankName: op.id,
                          })
                        }
                        className={`p-3 rounded-2xl border text-center font-bold text-xs transition ${
                          isSelected
                            ? "text-white border-transparent shadow-sm"
                            : "bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-[#E2ECEB] border-[#E3EAE9] dark:border-white/10"
                        }`}
                        style={
                          isSelected ? { backgroundColor: brandPrimary } : undefined
                        }
                      >
                        {op.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1.5">
                  {t("account_number_phone", "Numéro de téléphone / Compte")}
                </label>
                <input
                  type="text"
                  value={formData.accountNumber || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, accountNumber: e.target.value })
                  }
                  placeholder={driver?.phoneNumber || "+237 6XX XX XX XX"}
                  className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-bold text-base outline-none focus:border-[#0E7673] transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1.5">
                  {t("beneficiary_name", "Nom complet du titulaire")}
                </label>
                <input
                  type="text"
                  value={formData.beneficiaryName || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      beneficiaryName: e.target.value,
                    })
                  }
                  placeholder={
                    driver?.name ||
                    t("account_holder_placeholder", "Nom sur le compte")
                  }
                  className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-medium text-base outline-none focus:border-[#0E7673] transition"
                />
              </div>
            </div>
          )}

          {activeMenu === "working_hours" && (
            <div className="bg-white dark:bg-[#1C2221] rounded-3xl p-4 border border-[#E3EAE9] dark:border-white/10 space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-[#E3EAE9] dark:border-white/10">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center bg-[#E7F4F1] dark:bg-[#263331] text-[#0E7673] dark:text-[#38B794] shrink-0">
                  <Clock size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-[#0A2625] dark:text-white text-sm">
                    {t("hours_and_zone", "Horaires & Rayon de livraison")}
                  </h3>
                  <p className="text-xs text-[#5A706F] dark:text-[#9CB0AE]">
                    {t(
                      "hours_desc",
                      "Définissez vos plages de disponibilité quotidienne."
                    )}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1.5">
                    {t("start_time", "Heure de début")}
                  </label>
                  <input
                    type="time"
                    value={formData.workStartTime || ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        workStartTime: e.target.value,
                      })
                    }
                    className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-bold text-base outline-none focus:border-[#0E7673] transition"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1.5">
                    {t("end_time", "Heure de fin")}
                  </label>
                  <input
                    type="time"
                    value={formData.workEndTime || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, workEndTime: e.target.value })
                    }
                    className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-bold text-base outline-none focus:border-[#0E7673] transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1.5">
                  {t("operating_zone", "Secteur / Quartiers de couverture")}
                </label>
                <input
                  type="text"
                  value={formData.operatingZone || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, operatingZone: e.target.value })
                  }
                  placeholder={t(
                    "eg_zones",
                    "ex: Akwa, Bonanjo, Deido, Bonapriso..."
                  )}
                  className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-medium text-base outline-none focus:border-[#0E7673] transition"
                />
              </div>
            </div>
          )}

          {activeMenu === "driver_documents" && (
            <div className="bg-white dark:bg-[#1C2221] rounded-3xl p-4 border border-[#E3EAE9] dark:border-white/10 space-y-3">
              <div className="p-3.5 rounded-2xl border border-[#E3EAE9] dark:border-white/10 flex items-start gap-3 bg-[#F5F7F7] dark:bg-[#141817]">
                <ShieldCheck
                  size={22}
                  className="shrink-0 mt-0.5 text-[#0E7673] dark:text-[#38B794]"
                />
                <div className="min-w-0">
                  <p className="font-bold text-sm text-[#0A2625] dark:text-white">
                    {driver?.kyc_status === "approved"
                      ? t("kyc_approved_title", "Statut KYC : Approuvé")
                      : t(
                          "kyc_pending_title",
                          "Statut KYC : En cours de validation"
                        )}
                  </p>
                  <p className="text-xs text-[#5A706F] dark:text-[#9CB0AE] mt-0.5">
                    {t(
                      "kyc_real_upload_desc",
                      "Téléversez vos pièces officielles pour valider vos autorisations."
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    key: "license" as const,
                    title: t("driver_license", "Permis de conduire"),
                    desc: t(
                      "driver_license_desc",
                      "Catégorie A (Moto) ou B (Auto)"
                    ),
                    url: driver?.licenseDocUrl,
                    ref: licenseInputRef,
                  },
                  {
                    key: "cni" as const,
                    title: t("national_id", "Carte d'Identité (CNI)"),
                    desc: t(
                      "national_id_desc",
                      "Recto/Verso ou Passeport valide"
                    ),
                    url: driver?.cniDocUrl,
                    ref: cniInputRef,
                  },
                  {
                    key: "insurance" as const,
                    title: t("vehicle_insurance", "Assurance Véhicule"),
                    desc: t(
                      "vehicle_insurance_desc",
                      "Certificat en cours de validité"
                    ),
                    url: driver?.insuranceDocUrl,
                    ref: insuranceInputRef,
                  },
                ].map((docItem) => {
                  const isUploadingThis = uploadingDocKey === docItem.key;
                  return (
                    <div
                      key={docItem.key}
                      className="p-3.5 rounded-2xl bg-[#F5F7F7] dark:bg-[#141817] border border-[#E3EAE9] dark:border-white/10 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#1C2221] border border-[#E3EAE9] dark:border-white/10 flex items-center justify-center text-[#0E7673] dark:text-[#38B794] shrink-0">
                          <FileText size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-[#0A2625] dark:text-white text-xs truncate">
                            {docItem.title}
                          </p>
                          <p className="text-[11px] text-[#5A706F] dark:text-[#9CB0AE] truncate">
                            {docItem.desc}
                          </p>
                          {docItem.url && (
                            <a
                              href={docItem.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] font-bold underline flex items-center gap-1 mt-0.5 text-[#0E7673] dark:text-[#38B794]"
                            >
                              <ExternalLink size={10} />
                              <span>
                                {t("view_document", "Voir le document")}
                              </span>
                            </a>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isUploadingThis}
                        onClick={() => docItem.ref.current?.click()}
                        className="px-3 py-1.5 rounded-full text-[11px] font-bold transition flex items-center gap-1 text-white shadow-sm disabled:opacity-50 shrink-0"
                        style={{ backgroundColor: brandPrimary }}
                      >
                        {isUploadingThis ? (
                          <Loader2
                            size={12}
                            className="animate-spin text-[#4ADE80]"
                          />
                        ) : (
                          <UploadCloud size={12} className="text-[#4ADE80]" />
                        )}
                        <span>
                          {docItem.url
                            ? t("replace", "Remplacer")
                            : t("upload", "Envoyer")}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-2 pb-10">
            <button
              onClick={() => handleSave()}
              className="w-full flex items-center justify-center gap-2 py-3.5 text-white rounded-full font-bold text-sm transition shadow-sm active:scale-[0.99]"
              style={{ backgroundColor: brandPrimary }}
            >
              <Save size={17} className="text-[#4ADE80]" />
              <span>{t("save_changes", "Enregistrer les modifications")}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-[#F5F7F7] dark:bg-[#121615] flex flex-col h-full overflow-hidden">
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/*"
        onChange={handlePhotoUpload}
      />

      {/* Scrollable body modeled directly on the middle reference screen */}
      <div className="flex-1 overflow-y-auto px-4 pt-6 pb-28 space-y-5">
        {/* Compact Top Utility Row */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate("/delivery")}
            aria-label={t("back", "Retour")}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#1D2322] border border-[#E3EAE9] dark:border-white/10 flex items-center justify-center text-[#0A2625] dark:text-white active:scale-95 transition"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="flex items-center gap-2">
            <DarkModeToggle className="w-9 h-9 bg-white dark:bg-[#1D2322] border border-[#E3EAE9] dark:border-white/10" />
            <button
              onClick={() => setIsEditingBasic(true)}
              aria-label={t("edit", "Modifier")}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#1D2322] border border-[#E3EAE9] dark:border-white/10 flex items-center justify-center text-[#0A2625] dark:text-white active:scale-95 transition"
            >
              <Edit2 size={16} />
            </button>
          </div>
        </div>

        {/* Centered Hero Avatar + Name + Real Rating & Deliveries */}
        <div className="flex flex-col items-center text-center">
          <div className="relative">
            <div className="w-24 h-24 rounded-full overflow-hidden border-[3px] border-white dark:border-[#242D2B] bg-[#E5ECEB] dark:bg-[#232B2A] shadow-md relative">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={t("driver", "Livreur")}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#5A706F] dark:text-[#9CB0AE]">
                  <User size={38} />
                </div>
              )}

              {uploadingPhoto && (
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                  <Loader2 size={22} className="animate-spin text-[#4ADE80]" />
                </div>
              )}
            </div>

            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingPhoto}
              title={t("change_photo", "Changer la photo")}
              className="absolute bottom-0 right-0 w-8 h-8 rounded-full flex items-center justify-center text-white border-2 border-[#F5F7F7] dark:border-[#121615] shadow-sm active:scale-95 transition disabled:opacity-50"
              style={{ backgroundColor: brandPrimary }}
            >
              <Camera size={14} />
            </button>

            {avatarSrc && (
              <button
                onClick={() => setConfirmRemovePhotoOpen(true)}
                disabled={uploadingPhoto}
                title={t("remove_photo", "Supprimer la photo")}
                className="absolute bottom-0 left-0 w-7 h-7 rounded-full flex items-center justify-center bg-white dark:bg-[#1D2322] text-red-500 border border-[#E3EAE9] dark:border-white/10 shadow-sm active:scale-95 transition disabled:opacity-50"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>

          <h1 className="mt-3 font-bold text-[#0A2625] dark:text-white text-xl tracking-tight">
            {driver?.name ||
              auth.currentUser?.displayName ||
              t("unnamed_driver", "Livreur")}
          </h1>

          <div className="mt-1 flex items-center justify-center gap-1.5 text-xs font-medium text-[#5A706F] dark:text-[#9CB0AE]">
            <Star
              size={13}
              className={
                stats.averageRating !== null
                  ? "text-amber-400 fill-amber-400"
                  : "text-[#8DA2A0]"
              }
            />
            <span className="font-semibold text-[#0A2625] dark:text-[#E2ECEB] tabular-nums">
              {stats.averageRating !== null ? stats.averageRating : "—"}
            </span>
            <span>·</span>
            <span className="tabular-nums">
              {stats.completedCount}{" "}
              {t("driver_ui.deliveries_count", "livraisons")}
            </span>
          </div>

          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0E7673] dark:text-[#4ADE80]">
            <ShieldCheck size={13} />
            <span>
              {driver?.kyc_status === "approved"
                ? t("verified_driver", "Livreur vérifié")
                : t("kyc_under_review", "Validation KYC en cours")}
            </span>
          </div>
        </div>

        {/* Dominant Go Online / Go Offline CTA */}
        <button
          onClick={handleToggleOnline}
          disabled={togglingOnline}
          className={`w-full py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition shadow-sm active:scale-[0.98] disabled:opacity-60 ${
            isOnline
              ? "bg-[#1A2423] dark:bg-white text-white dark:text-[#111514]"
              : "bg-[#22C55E] hover:bg-[#16A34A] text-white"
          }`}
        >
          {togglingOnline ? (
            <Loader2 size={17} className="animate-spin" />
          ) : (
            <Power size={17} />
          )}
          <span>
            {isOnline
              ? t("driver_ui.go_offline_btn", "Passer hors ligne")
              : t("driver_ui.go_online_btn", "Passer en ligne")}
          </span>
        </button>

        {/* 3-Column Quick Action Tiles */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            onClick={() => openMenu("vehicle_details")}
            className="bg-white dark:bg-[#1C2221] border border-[#E3EAE9] dark:border-white/10 rounded-2xl py-3.5 px-2 flex flex-col items-center gap-1.5 active:scale-95 transition shadow-xs"
          >
            <div className="w-8 h-8 rounded-full bg-[#F0F4F3] dark:bg-[#262F2D] flex items-center justify-center text-[#0A2625] dark:text-white">
              {driver?.vehicleType === "car" || driver?.vehicleType === "van" ? (
                <Car size={16} />
              ) : (
                <Bike size={16} />
              )}
            </div>
            <span className="text-[11px] font-semibold text-[#0A2625] dark:text-[#E2ECEB] truncate max-w-full">
              {t("vehicle", "Véhicule")}
            </span>
          </button>

          <button
            onClick={() => navigate("/delivery/history")}
            className="bg-white dark:bg-[#1C2221] border border-[#E3EAE9] dark:border-white/10 rounded-2xl py-3.5 px-2 flex flex-col items-center gap-1.5 active:scale-95 transition shadow-xs"
          >
            <div className="w-8 h-8 rounded-full bg-amber-50 dark:bg-amber-500/15 flex items-center justify-center text-amber-500">
              <Wallet size={16} />
            </div>
            <span className="text-[11px] font-semibold text-[#0A2625] dark:text-[#E2ECEB] truncate max-w-full">
              {t("driver_ui.earnings", "Gains")}
            </span>
          </button>

          <button
            onClick={() => openMenu("driver_documents")}
            className="bg-white dark:bg-[#1C2221] border border-[#E3EAE9] dark:border-white/10 rounded-2xl py-3.5 px-2 flex flex-col items-center gap-1.5 active:scale-95 transition shadow-xs"
          >
            <div className="w-8 h-8 rounded-full bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-[#4ADE80]">
              <FileText size={16} />
            </div>
            <span className="text-[11px] font-semibold text-[#0A2625] dark:text-[#E2ECEB] truncate max-w-full">
              {t("documents_short", "Documents")}
            </span>
          </button>
        </div>

        {/* Vehicle Showcase Card (reference style, harmonious in light & dark mode) */}
        <button
          type="button"
          onClick={() => openMenu("vehicle_details")}
          className="w-full text-left bg-white dark:bg-[#1C2221] border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3.5 pl-4 flex items-center justify-between gap-2 shadow-xs overflow-hidden active:scale-[0.99] transition"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-sm text-[#0A2625] dark:text-white truncate">
                {driver?.vehicleModel || getVehicleLabel(driver?.vehicleType)}
              </span>
              <span className="text-[10px] bg-amber-300 text-[#0A2625] px-1.5 py-0.5 rounded font-mono font-bold tracking-wider uppercase shrink-0">
                {driver?.vehiclePlate || t("no_plate", "SANS PLAQUE")}
              </span>
            </div>
            <p className="text-[11px] text-[#5A706F] dark:text-[#9CB0AE] truncate">
              {driver?.operatingZone
                ? `${driver.operatingZone}${
                    driver.workStartTime && driver.workEndTime
                      ? ` · ${driver.workStartTime}-${driver.workEndTime}`
                      : ""
                  }`
                : t("configure_vehicle", "Configurer le véhicule")}
            </p>
            <p className="text-[11px] font-semibold text-[#0E7673] dark:text-[#4ADE80] tabular-nums">
              {stats.totalEarnings > 0
                ? formatCurrency(stats.totalEarnings)
                : formatCurrency(0)}
            </p>
          </div>
          <div className="w-28 h-16 shrink-0 flex items-center justify-end overflow-hidden rounded-xl bg-[#F0F4F3] dark:bg-[#252E2C]">
            <img
              src={
                driver?.vehicleType === "car" || driver?.vehicleType === "van"
                  ? driverCarImg
                  : driverMotoImg
              }
              alt={driver?.vehicleModel || t("vehicle", "Véhicule")}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
          </div>
        </button>

        {/* Horizontal History Strip */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="font-bold text-[#0A2625] dark:text-white text-base">
              {t("history", "Historique")}
            </h2>
            <button
              onClick={() => navigate("/delivery/history")}
              className="text-xs font-semibold text-[#0E7673] dark:text-[#4ADE80] flex items-center gap-0.5"
            >
              <span>{t("driver_ui.see_all", "Voir tout")}</span>
              <ChevronRight size={14} />
            </button>
          </div>

          {recentHistory.length === 0 ? (
            <div className="bg-white dark:bg-[#1C2221] border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-4 text-center">
              <p className="text-xs font-medium text-[#5A706F] dark:text-[#9CB0AE]">
                {t(
                  "no_completed_deliveries_yet",
                  "Aucune livraison terminée pour le moment"
                )}
              </p>
            </div>
          ) : (
            <div className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-1 -mx-4 px-4">
              {recentHistory.map((item) => {
                const isDone = item.status === "delivered";
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(`/delivery/order/${item.id}`)}
                    className="snap-start shrink-0 w-36 text-left bg-white dark:bg-[#1C2221] border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 space-y-2.5 shadow-xs active:scale-95 transition"
                  >
                    <span
                      className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isDone
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-[#4ADE80]"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                      }`}
                    >
                      {isDone
                        ? t("driver_ui.completed", "Terminée")
                        : t("driver_ui.canceled", "Annulée")}
                    </span>
                    <div>
                      <p className="font-bold text-sm text-[#0A2625] dark:text-white tabular-nums truncate">
                        {formatCurrency(item.earning)}
                      </p>
                      <p className="text-[10px] text-[#5A706F] dark:text-[#9CB0AE] truncate mt-0.5">
                        {formatOrderDate(
                          item.dateMs,
                          i18n.language,
                          t("today", "Aujourd'hui")
                        )}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Account Management Rows */}
        <div className="space-y-2.5 pt-1">
          <h3 className="font-bold text-[#5A706F] dark:text-[#9CB0AE] text-[11px] uppercase tracking-wider px-0.5">
            {t("account_management", "Gestion du compte")}
          </h3>

          <div className="bg-white dark:bg-[#1C2221] rounded-2xl border border-[#E3EAE9] dark:border-white/10 divide-y divide-[#EBF1F0] dark:divide-white/5 overflow-hidden">
            <button
              type="button"
              onClick={() => setIsEditingBasic(true)}
              className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5F7F7] dark:hover:bg-[#232B2A] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 bg-[#F0F4F3] dark:bg-[#262F2D] text-[#0E7673] dark:text-[#4ADE80] rounded-xl flex items-center justify-center shrink-0">
                  <User size={17} />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-[#0A2625] dark:text-white text-sm truncate">
                    {t("personal_info", "Informations personnelles")}
                  </p>
                  <p className="text-[11px] text-[#5A706F] dark:text-[#9CB0AE] truncate">
                    {driver?.phoneNumber ||
                      driver?.email ||
                      t("no_phone_configured", "Téléphone non configuré")}
                  </p>
                </div>
              </div>
              <ChevronRight
                size={16}
                className="text-[#8DA2A0] shrink-0"
              />
            </button>

            <button
              type="button"
              onClick={() => openMenu("payout_methods")}
              className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5F7F7] dark:hover:bg-[#232B2A] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 bg-[#F0F4F3] dark:bg-[#262F2D] text-[#0E7673] dark:text-[#4ADE80] rounded-xl flex items-center justify-center shrink-0">
                  <CreditCard size={17} />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-[#0A2625] dark:text-white text-sm truncate">
                    {t("payout_methods", "Moyens de retrait")}
                  </p>
                  <p className="text-[11px] text-[#5A706F] dark:text-[#9CB0AE] truncate">
                    {driver?.payoutOperator || driver?.bankName
                      ? `${driver.payoutOperator || driver.bankName}${
                          driver.accountNumber
                            ? ` · ${driver.accountNumber}`
                            : ""
                        }`
                      : t("add_payout_account", "Ajouter un compte de retrait")}
                  </p>
                </div>
              </div>
              <ChevronRight
                size={16}
                className="text-[#8DA2A0] shrink-0"
              />
            </button>

            <button
              type="button"
              onClick={() => openMenu("driver_documents")}
              className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5F7F7] dark:hover:bg-[#232B2A] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center shrink-0">
                  <FileText size={17} />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-[#0A2625] dark:text-white text-sm truncate">
                    {t("driver_documents", "Documents & Permis")}
                  </p>
                  <p className="text-[11px] text-[#5A706F] dark:text-[#9CB0AE] truncate">
                    {uploadedDocsCount > 0
                      ? `${uploadedDocsCount}/3 ${t(
                          "documents_provided",
                          "documents téléversés"
                        )}`
                      : t("upload_missing_docs", "Permis, CNI, Assurance")}
                  </p>
                </div>
              </div>
              <ChevronRight
                size={16}
                className="text-[#8DA2A0] shrink-0"
              />
            </button>

            <button
              type="button"
              onClick={() => openMenu("working_hours")}
              className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5F7F7] dark:hover:bg-[#232B2A] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 bg-[#F0F4F3] dark:bg-[#262F2D] text-[#0E7673] dark:text-[#4ADE80] rounded-xl flex items-center justify-center shrink-0">
                  <Clock size={17} />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-[#0A2625] dark:text-white text-sm truncate">
                    {t("working_hours", "Horaires de service")}
                  </p>
                  <p className="text-[11px] text-[#5A706F] dark:text-[#9CB0AE] truncate">
                    {driver?.workStartTime && driver?.workEndTime
                      ? `${driver.workStartTime} - ${driver.workEndTime}`
                      : t("no_hours_set", "Non défini")}
                  </p>
                </div>
              </div>
              <ChevronRight
                size={16}
                className="text-[#8DA2A0] shrink-0"
              />
            </button>
          </div>
        </div>

        {/* Preferences & Security */}
        <div className="space-y-2.5">
          <h3 className="font-bold text-[#5A706F] dark:text-[#9CB0AE] text-[11px] uppercase tracking-wider px-0.5">
            {t("preferences_and_security", "Sécurité & Préférences")}
          </h3>

          <div className="bg-white dark:bg-[#1C2221] rounded-2xl border border-[#E3EAE9] dark:border-white/10 divide-y divide-[#EBF1F0] dark:divide-white/5 overflow-hidden">
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 bg-[#F0F4F3] dark:bg-[#262F2D] text-[#0E7673] dark:text-[#4ADE80] rounded-xl flex items-center justify-center shrink-0">
                  <Globe size={17} />
                </div>
                <p className="font-bold text-[#0A2625] dark:text-white text-sm truncate">
                  {t("language", "Langue")}
                </p>
              </div>
              <select
                value={i18n.language?.slice(0, 2) || "fr"}
                onChange={(e) => i18n.changeLanguage(e.target.value)}
                className="bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white text-xs font-bold rounded-full px-3 py-1.5 outline-none border border-[#E3EAE9] dark:border-white/10 cursor-pointer"
              >
                <option value="fr">Français</option>
                <option value="en">English</option>
                <option value="ar">العربية</option>
              </select>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 bg-[#F0F4F3] dark:bg-[#262F2D] text-[#0E7673] dark:text-[#4ADE80] rounded-xl flex items-center justify-center shrink-0">
                  <SunMoon size={17} />
                </div>
                <p className="font-bold text-[#0A2625] dark:text-white text-sm truncate">
                  {t("appearance", "Thème")}
                </p>
              </div>
              <DarkModeToggle className="w-9 h-9 bg-[#F5F7F7] dark:bg-[#141817] border border-[#E3EAE9] dark:border-white/10" />
            </div>

            <button
              type="button"
              onClick={() => setShowPasswordModal(true)}
              className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5F7F7] dark:hover:bg-[#232B2A] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded-xl flex items-center justify-center shrink-0">
                  <Lock size={17} />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-[#0A2625] dark:text-white text-sm truncate">
                    {t("change_password", "Changer de mot de passe")}
                  </p>
                  <p className="text-[11px] text-[#5A706F] dark:text-[#9CB0AE] truncate">
                    {t("secure_your_account", "Sécurisez vos accès")}
                  </p>
                </div>
              </div>
              <Key size={15} className="text-[#8DA2A0] shrink-0" />
            </button>
          </div>
        </div>

        {/* Contact Info Footer Card */}
        {(driver?.phoneNumber || driver?.email || driver?.operatingZone) && (
          <div className="bg-white dark:bg-[#1C2221] rounded-2xl border border-[#E3EAE9] dark:border-white/10 p-3.5 space-y-2 text-xs text-[#5A706F] dark:text-[#9CB0AE]">
            {driver?.phoneNumber && (
              <div className="flex items-center gap-2">
                <Phone size={13} className="shrink-0" />
                <span className="truncate">{driver.phoneNumber}</span>
              </div>
            )}
            {driver?.email && (
              <div className="flex items-center gap-2">
                <Mail size={13} className="shrink-0" />
                <span className="truncate">{driver.email}</span>
              </div>
            )}
            {driver?.operatingZone && (
              <div className="flex items-center gap-2">
                <MapPin size={13} className="shrink-0 text-[#0E7673] dark:text-[#4ADE80]" />
                <span className="truncate">{driver.operatingZone}</span>
              </div>
            )}
          </div>
        )}

        {/* Logout */}
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 py-3.5 bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 rounded-2xl font-bold text-sm active:scale-[0.98] transition"
        >
          <LogOut size={17} />
          <span>{t("logout", "Se déconnecter")}</span>
        </button>
      </div>

      {/* Confirm Remove Photo Modal (replaces window.confirm) */}
      {confirmRemovePhotoOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1C2221] rounded-3xl max-w-xs w-full p-5 shadow-xl border border-[#E3EAE9] dark:border-white/10 space-y-4">
            <h3 className="font-bold text-[#0A2625] dark:text-white text-base">
              {t("remove_photo", "Supprimer la photo")}
            </h3>
            <p className="text-xs text-[#5A706F] dark:text-[#9CB0AE]">
              {t(
                "confirm_remove_photo",
                "Voulez-vous vraiment supprimer votre photo de profil ?"
              )}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmRemovePhotoOpen(false)}
                className="flex-1 py-2.5 rounded-full border border-[#E3EAE9] dark:border-white/10 text-[#0A2625] dark:text-white font-bold text-xs"
              >
                {t("cancel", "Annuler")}
              </button>
              <button
                type="button"
                onClick={confirmRemovePhoto}
                className="flex-1 py-2.5 rounded-full bg-red-600 text-white font-bold text-xs"
              >
                {t("remove", "Supprimer")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Basic Profile Modal */}
      {isEditingBasic && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1C2221] rounded-3xl max-w-sm w-full p-5 shadow-xl border border-[#E3EAE9] dark:border-white/10 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#E3EAE9] dark:border-white/10">
              <h3 className="font-bold text-[#0A2625] dark:text-white text-base">
                {t("edit_profile_info", "Modifier mes informations")}
              </h3>
              <button
                onClick={() => setIsEditingBasic(false)}
                aria-label={t("cancel", "Annuler")}
                className="w-8 h-8 rounded-full bg-[#F0F4F3] dark:bg-[#262F2D] text-[#5A706F] dark:text-[#9CB0AE] flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSave();
              }}
              className="space-y-3.5"
            >
              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1">
                  {t("full_name", "Nom complet")} *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder={t("eg_driver_name", "ex: Jean Dupont")}
                  className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-medium text-base outline-none focus:border-[#0E7673]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1">
                  {t("phone_number", "Numéro de téléphone")} *
                </label>
                <input
                  type="tel"
                  required
                  value={formData.phoneNumber || formData.phone || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      phoneNumber: e.target.value,
                      phone: e.target.value,
                    })
                  }
                  placeholder="+237 6XX XX XX XX"
                  className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-medium text-base outline-none focus:border-[#0E7673]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1">
                  {t("operating_zone_or_base", "Secteur principal")}
                </label>
                <GooglePlacesAddressInput
                  value={
                    formData.operatingZone ||
                    formData.address ||
                    formData.city ||
                    ""
                  }
                  onChange={(addr) => {
                    setFormData({
                      ...formData,
                      operatingZone: addr,
                      address: addr,
                      city: addr.split(",")[0],
                    });
                  }}
                  placeholder={t("eg_zones", "ex: Akwa, Douala")}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1">
                  {t("bio_short", "Présentation")}
                </label>
                <textarea
                  rows={2}
                  value={formData.bio || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, bio: e.target.value })
                  }
                  placeholder={t(
                    "driver_bio_placeholder",
                    "Coursier express disponible..."
                  )}
                  className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-medium text-base outline-none focus:border-[#0E7673] resize-none"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditingBasic(false)}
                  className="flex-1 py-3 rounded-full border border-[#E3EAE9] dark:border-white/10 text-[#0A2625] dark:text-white font-bold text-xs"
                >
                  {t("cancel", "Annuler")}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-full text-white font-bold text-xs shadow-sm"
                  style={{ backgroundColor: brandPrimary }}
                >
                  {t("save", "Enregistrer")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1C2221] rounded-3xl max-w-sm w-full p-5 shadow-xl border border-[#E3EAE9] dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#E3EAE9] dark:border-white/10">
              <h3 className="font-bold text-[#0A2625] dark:text-white text-base">
                {t("change_password", "Changer de mot de passe")}
              </h3>
              <button
                onClick={() => setShowPasswordModal(false)}
                aria-label={t("cancel", "Annuler")}
                className="w-8 h-8 rounded-full bg-[#F0F4F3] dark:bg-[#262F2D] text-[#5A706F] dark:text-[#9CB0AE] flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handlePasswordChange} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1">
                  {t("new_password", "Nouveau mot de passe")}
                </label>
                <div className="relative">
                  <input
                    type={showPass ? "text" : "password"}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={t(
                      "password_min_chars",
                      "Au moins 6 caractères"
                    )}
                    className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 pr-10 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-medium text-base outline-none focus:border-[#0E7673]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5A706F] dark:text-[#9CB0AE]"
                  >
                    {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0A2625] dark:text-[#D7E5E3] uppercase tracking-wider mb-1">
                  {t("confirm_new_password", "Confirmer le mot de passe")}
                </label>
                <input
                  type={showPass ? "text" : "password"}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t(
                    "repeat_password",
                    "Répétez le mot de passe"
                  )}
                  className="w-full border border-[#E3EAE9] dark:border-white/10 rounded-2xl p-3 bg-[#F5F7F7] dark:bg-[#141817] text-[#0A2625] dark:text-white font-medium text-base outline-none focus:border-[#0E7673]"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="flex-1 py-3 rounded-full border border-[#E3EAE9] dark:border-white/10 text-[#0A2625] dark:text-white font-bold text-xs"
                >
                  {t("cancel", "Annuler")}
                </button>
                <button
                  type="submit"
                  disabled={updatingPassword}
                  className="flex-1 py-3 rounded-full text-white font-bold text-xs shadow-sm disabled:opacity-50 flex items-center justify-center gap-1.5"
                  style={{ backgroundColor: brandPrimary }}
                >
                  {updatingPassword && (
                    <Loader2 size={14} className="animate-spin" />
                  )}
                  <span>{t("save", "Valider")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

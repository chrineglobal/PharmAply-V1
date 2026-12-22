import React, { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Check,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Lock,
} from "lucide-react";
import { formatCurrency } from "../../lib/utils";
import {
  db,
  doc,
  getDoc,
  updateDoc,
  addDoc,
  collection,
  serverTimestamp,
  supabase,
} from "../../lib/firebase";
import toast from "react-hot-toast";

export function FapshiSandboxCheckout() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();

  const amount = Number(searchParams.get("amount") || 2500);
  const externalId = searchParams.get("externalId") || "order_" + Date.now();
  const email = searchParams.get("email") || "client@pharmap.cm";
  const redirectUrl = searchParams.get("redirectUrl") || `/patient/orders`;
  const transId = searchParams.get("transId") || "fapshi_sand_" + Math.random().toString(36).substring(2, 9);

  const [paymentType, setPaymentType] = useState<"momo" | "om">("momo");
  const [phone, setPhone] = useState("670000000");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [orderDetails, setOrderDetails] = useState<any>(null);

  useEffect(() => {
    if (externalId && db) {
      getDoc(doc(db, "orders", externalId))
        .then((snap) => {
          if (snap.exists()) {
            setOrderDetails(snap.data());
          }
        })
        .catch((e) => console.warn("Order preview fetch warning:", e));
    }
  }, [externalId]);

  const handlePay = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      try {
        await fetch("/api/webhooks/fapshi", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            externalId,
            status: "SUCCESSFUL",
            transId,
            amount,
            payerEmail: email,
            phone,
            operator: paymentType === "momo" ? "MTN Mobile Money" : "Orange Money",
          }),
        });
      } catch (webhookErr) {
        console.warn("Fapshi webhook notice:", webhookErr);
      }

      let targetPharmacyId = orderDetails?.pharmacyId;
      let patientId = orderDetails?.patientId;

      try {
        if (externalId && db) {
          const orderRef = doc(db, "orders", externalId);
          const currentSnap = await getDoc(orderRef);
          const currentData = currentSnap.exists() ? currentSnap.data() : {};

          targetPharmacyId = targetPharmacyId || currentData.pharmacyId;
          patientId = patientId || currentData.patientId;

          const historyItem = {
            status: "paid",
            timestamp: new Date().toISOString(),
            note: t("sandbox_pay.note", {
              operator: paymentType === "momo" ? "MTN MoMo" : "Orange Money",
            }),
          };
          const existingHistory = currentData.statusHistory || [];

          await updateDoc(orderRef, {
            status: "paid",
            paymentStatus: "paid",
            fapshiTransId: transId,
            paidAt: new Date().toISOString(),
            statusHistory: [...existingHistory, historyItem],
            paymentDetails: {
              provider: "Fapshi Sandbox",
              phone,
              method: paymentType,
              amount,
              transId,
              paidAt: new Date().toISOString(),
            },
          });

          if (targetPharmacyId) {
            await addDoc(collection(db, "notifications"), {
              userId: targetPharmacyId,
              type: "order_status",
              title: t("sandbox_pay.notif_pharm_title"),
              message: t("sandbox_pay.notif_pharm_msg", {
                amount: formatCurrency(amount),
                code: externalId.slice(0, 6).toUpperCase(),
              }),
              isRead: false,
              relatedId: externalId,
              createdAt: serverTimestamp(),
            });
          }

          if (patientId) {
            await addDoc(collection(db, "notifications"), {
              userId: patientId,
              type: "payment_confirmed",
              title: t("sandbox_pay.notif_pat_title"),
              message: t("sandbox_pay.notif_pat_msg", {
                amount: formatCurrency(amount),
                code: externalId.slice(0, 6).toUpperCase(),
              }),
              isRead: false,
              relatedId: externalId,
              createdAt: serverTimestamp(),
            });
          }
        }
      } catch (dbErr) {
        console.warn("Firestore direct update notice:", dbErr);
      }

      try {
        if (externalId && supabase) {
          await supabase
            .from("orders")
            .update({
              status: "paid",
              fapshi_trans_id: transId,
              paid_at: new Date().toISOString(),
            })
            .eq("id", externalId);
        }
      } catch (supaErr) {
        console.warn("Supabase direct update notice:", supaErr);
      }

      setSuccess(true);
      toast.success(t("sandbox_pay.toast_ok"));
    } catch (err: any) {
      console.error("Payment execution error:", err);
      setErrorMsg(t("sandbox_pay.toast_err"));
    } finally {
      setLoading(false);
    }
  };

  const localeTag = i18n.language?.startsWith("ar")
    ? "ar-MA"
    : i18n.language?.startsWith("en")
      ? "en-US"
      : "fr-FR";
  const todayFormatted = new Date().toLocaleDateString(localeTag, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  if (success) {
    /* Figma Screenshot 3 Frame 7 — Payment Status Confirmation Receipt */
    return (
      <div className="min-h-screen bg-white dark:bg-[#062625] text-[#0A3D3B] dark:text-white flex flex-col px-6 pt-12 pb-10">
        <h1 className="text-center text-base font-bold text-[#0A3D3B] dark:text-white mb-10">
          {t("sandbox_pay.status_title")}
        </h1>

        <div className="flex-1 flex flex-col items-center max-w-sm w-full mx-auto">
          {/* Layered concentric mint/teal check circle */}
          <div className="w-32 h-32 rounded-full bg-[#D7F1EA]/70 dark:bg-[#0E4A47]/60 flex items-center justify-center mb-6">
            <div className="w-24 h-24 rounded-full bg-[#88D4BF]/70 dark:bg-[#0E7673]/50 flex items-center justify-center">
              <div className="w-16 h-16 rounded-full bg-[#0E7673] text-white flex items-center justify-center shadow-sm">
                <Check size={32} strokeWidth={3} />
              </div>
            </div>
          </div>

          <h2 className="text-xl font-bold text-[#0A3D3B] dark:text-white text-center mb-1">
            {t("sandbox_pay.confirmed_title")}
          </h2>
          <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] text-center mb-8">
            {t("sandbox_pay.confirmed_desc")}
          </p>

          {/* Soft Mint Receipt Card with Dashed Divider */}
          <div className="w-full bg-[#E7F1F1] dark:bg-[#0A3D3B] rounded-2xl p-5 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[#5C807F] dark:text-[#9FC8C7]">{t("sandbox_pay.ref")}</span>
              <span className="font-bold text-[#0A3D3B] dark:text-white tabular-nums">
                #{externalId.slice(0, 8).toUpperCase()}
              </span>
            </div>
            {orderDetails?.pharmacyName && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#5C807F] dark:text-[#9FC8C7]">{t("sandbox_pay.pharmacy")}</span>
                <span className="font-bold text-[#0A3D3B] dark:text-white text-right truncate">
                  {orderDetails.pharmacyName}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-[#5C807F] dark:text-[#9FC8C7]">{t("sandbox_pay.date")}</span>
              <span className="font-bold text-[#0A3D3B] dark:text-white tabular-nums">
                {todayFormatted}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#5C807F] dark:text-[#9FC8C7]">{t("sandbox_pay.mode")}</span>
              <span className="font-bold text-[#0A3D3B] dark:text-white">
                {paymentType === "momo" ? "MTN MoMo" : "Orange Money"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#5C807F] dark:text-[#9FC8C7]">{t("sandbox_pay.amount")}</span>
              <span className="font-bold text-[#0A3D3B] dark:text-white tabular-nums">
                {formatCurrency(amount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#5C807F] dark:text-[#9FC8C7]">{t("sandbox_pay.fees")}</span>
              <span className="font-bold text-[#0A3D3B] dark:text-white tabular-nums">
                0 XAF
              </span>
            </div>

            <div className="border-t-2 border-dashed border-[#9FC8C7] dark:border-[#145250] pt-3 mt-1 flex items-center justify-between">
              <span className="font-bold text-[#0A3D3B] dark:text-white text-base">{t("sandbox_pay.total")}</span>
              <span className="font-extrabold text-[#0E7673] dark:text-[#38B794] text-lg tabular-nums">
                {formatCurrency(amount)}
              </span>
            </div>
          </div>

          <div className="w-full space-y-2.5 mt-auto pt-8">
            <button
              type="button"
              onClick={() => {
                if (redirectUrl.startsWith("http")) window.location.href = redirectUrl;
                else navigate(redirectUrl);
              }}
              className="w-full py-3.5 bg-[#0E7673] hover:bg-[#0A5A58] text-white rounded-full font-bold text-sm transition shadow-sm active:scale-[0.98]"
            >
              {t("sandbox_pay.track_order")}
            </button>
            <button
              type="button"
              onClick={() => navigate("/patient")}
              className="w-full py-3 bg-transparent border border-[#CFE4E3] dark:border-[#145250] text-[#0E7673] dark:text-[#E7F1F1] rounded-full font-bold text-sm hover:bg-[#F5FAFA] dark:hover:bg-[#0A3D3B] transition"
            >
              {t("sandbox_pay.back_home")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5FAFA] dark:bg-[#062625] text-[#0A3D3B] dark:text-white flex flex-col">
      {/* Clean top bar */}
      <div className="px-5 pt-10 pb-3 flex items-center justify-between max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={t("sandbox_pay.back_aria")}
          className="w-9 h-9 rounded-full bg-[#E7F1F1] dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white flex items-center justify-center hover:bg-[#D7F1EA] transition"
        >
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-bold text-[#0A3D3B] dark:text-white">{t("sandbox_pay.title")}</h1>
        <div className="w-9" />
      </div>

      <div className="px-5 pb-10 flex-1 flex flex-col max-w-md w-full mx-auto space-y-5">
        {/* Amount summary */}
        <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs text-[#5C807F] dark:text-[#9FC8C7] block">
              {t("sandbox_pay.order_num", { code: externalId.slice(0, 8).toUpperCase() })}
            </span>
            {orderDetails?.pharmacyName && (
              <span className="text-xs text-[#0E7673] dark:text-[#38B794] font-bold">
                {orderDetails.pharmacyName}
              </span>
            )}
          </div>
          <span className="text-xl font-extrabold text-[#0A3D3B] dark:text-white tabular-nums">
            {formatCurrency(amount)}
          </span>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-red-700 dark:text-red-400 text-xs flex items-center gap-2">
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handlePay} className="space-y-4 flex-1 flex flex-col">
          {/* Figma Frame 6 payment radio rows */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-[#0A3D3B] dark:text-[#9FC8C7]">
              {t("sandbox_pay.methods_label")}
            </p>

            <button
              type="button"
              onClick={() => setPaymentType("momo")}
              className={`w-full p-3.5 rounded-2xl border flex items-center gap-3.5 transition text-left ${
                paymentType === "momo"
                  ? "bg-[#E7F1F1] dark:bg-[#0E4A47] border-[#0E7673] dark:border-[#38B794]"
                  : "bg-white dark:bg-[#0A3D3B] border-[#CFE4E3] dark:border-[#145250]"
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-[#FFCC00] text-[#0A3D3B] flex items-center justify-center font-extrabold text-xs shrink-0">
                MTN
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-[#0A3D3B] dark:text-white">
                  MTN Mobile Money
                </p>
                <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
                  {t("sandbox_pay.instant_val")}
                </p>
              </div>
              <span
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  paymentType === "momo"
                    ? "border-[#0E7673] dark:border-[#38B794]"
                    : "border-[#CFE4E3] dark:border-[#145250]"
                }`}
              >
                {paymentType === "momo" && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0E7673] dark:bg-[#38B794]" />
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPaymentType("om")}
              className={`w-full p-3.5 rounded-2xl border flex items-center gap-3.5 transition text-left ${
                paymentType === "om"
                  ? "bg-[#E7F1F1] dark:bg-[#0E4A47] border-[#0E7673] dark:border-[#38B794]"
                  : "bg-white dark:bg-[#0A3D3B] border-[#CFE4E3] dark:border-[#145250]"
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-[#FF7900] text-white flex items-center justify-center font-extrabold text-[10px] shrink-0 leading-none text-center">
                OM
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-[#0A3D3B] dark:text-white">
                  Orange Money
                </p>
                <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
                  {t("sandbox_pay.instant_val")}
                </p>
              </div>
              <span
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  paymentType === "om"
                    ? "border-[#0E7673] dark:border-[#38B794]"
                    : "border-[#CFE4E3] dark:border-[#145250]"
                }`}
              >
                {paymentType === "om" && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0E7673] dark:bg-[#38B794]" />
                )}
              </span>
            </button>
          </div>

          <div>
            <label className="text-xs font-bold text-[#0A3D3B] dark:text-[#9FC8C7] block mb-1.5">
              {t("sandbox_pay.phone_label")}
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t("sandbox_pay.phone_placeholder")}
              className="w-full bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl px-4 py-3.5 text-sm text-[#0A3D3B] dark:text-white tabular-nums placeholder-[#5C807F]/60 focus:outline-none focus:border-[#0E7673] dark:focus:border-[#38B794] transition"
              required
            />
          </div>

          <div className="mt-auto pt-4 space-y-2.5">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-[#0E7673] hover:bg-[#0A5A58] text-white rounded-full font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-50 active:scale-[0.98]"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>{t("sandbox_pay.processing")}</span>
                </>
              ) : (
                <span className="tabular-nums">{t("sandbox_pay.pay_btn", { amount: formatCurrency(amount) })}</span>
              )}
            </button>

            <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] flex items-center justify-center gap-1.5">
              <Lock size={12} className="text-[#0E7673] dark:text-[#38B794]" />
              {t("sandbox_pay.secure_note")}
              <ShieldCheck size={12} className="text-[#0E7673] dark:text-[#38B794]" />
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}

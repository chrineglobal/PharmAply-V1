import { useState, useEffect, useMemo } from "react";
import { ArrowLeft, MapPin, CheckCircle, XCircle, ChevronRight, Wallet, Package } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs } from "../../lib/firebase";
import { db } from "../../lib/firebase";
import { useAuth } from "../../components/AuthProvider";
import { formatCurrency, parseDate, sortByDateDesc } from "../../lib/utils";
import { useTranslation } from "react-i18next";

type PeriodFilter = "all" | "today" | "week" | "month";

export function DeliveryHistory() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<PeriodFilter>("all");

  useEffect(() => {
    const fetchHistory = async () => {
      if (!user) return;
      try {
        const q = query(collection(db, "orders"), where("driverId", "==", user.uid));
        const snapshot = await getDocs(q);
        const data = snapshot.docs
          .map((doc) => ({ id: doc.id, ...doc.data() }))
          .filter((o: any) =>
            ["delivered", "cancelled", "canceled"].includes((o.status || "").toLowerCase())
          ) as any[];
        setHistory(sortByDateDesc(data));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [user]);

  const filtered = useMemo(() => {
    if (period === "all") return history;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfToday.getDate() - 7);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    return history.filter((item) => {
      const dt = parseDate(item.deliveredAt || item.updatedAt || item.createdAt);
      if (!dt) return false;
      if (period === "today") return dt >= startOfToday;
      if (period === "week") return dt >= startOfWeek;
      if (period === "month") return dt >= startOfMonth;
      return true;
    });
  }, [history, period]);

  const totalEarnings = useMemo(() => {
    return filtered.reduce((sum, item) => {
      if ((item.status || "").toLowerCase() !== "delivered") return sum;
      return (
        sum +
        Number(item.deliveryFee || item.delivery_fee || (item.total ? item.total * 0.1 : 0) || 0)
      );
    }, 0);
  }, [filtered]);

  const deliveredCount = filtered.filter(
    (i) => (i.status || "").toLowerCase() === "delivered"
  ).length;

  return (
    <div className="flex-1 bg-[#F4F8F7] dark:bg-[#0D1A19] text-[#0A3D3B] dark:text-[#E7F1F1] flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="bg-white dark:bg-[#132423] px-5 pt-10 pb-4 border-b border-[#DCE7E5] dark:border-white/10 shrink-0 z-10">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/delivery")}
              aria-label={t("back", "Retour")}
              className="w-11 h-11 rounded-full bg-[#E7F1F1] dark:bg-white/10 text-[#0A3D3B] dark:text-white flex items-center justify-center hover:bg-[#D7F1EA] dark:hover:bg-white/15 transition shrink-0"
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="font-bold text-xl leading-tight">
                {t("history", "Historique")}
              </h1>
              <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] tabular-nums">
                {deliveredCount} {t("driver_ui.deliveries_count", "livraisons")}
              </p>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="rounded-2xl bg-[#0A3D3B] text-white p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#38B794]/20 text-[#38B794] flex items-center justify-center shrink-0">
                <Wallet size={20} />
              </div>
              <div>
                <p className="text-[11px] text-[#9FC8C7]">
                  {t("driver_ui.period_earnings", "Gains sur la période")}
                </p>
                <p className="text-xl font-bold tabular-nums">
                  {formatCurrency(totalEarnings)}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#9FC8C7]">
                {t("driver_ui.completed", "Livrées")}
              </p>
              <p className="text-lg font-bold text-[#38B794] tabular-nums">
                {deliveredCount}
              </p>
            </div>
          </div>

          {/* Interactive Period Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#E7F1F1] dark:bg-white/5 overflow-x-auto hide-scrollbar">
            {(
              [
                { id: "all", label: t("all", "Tout") },
                { id: "today", label: t("today", "Aujourd'hui") },
                { id: "week", label: t("this_week", "Semaine") },
                { id: "month", label: t("this_month", "Mois") },
              ] as { id: PeriodFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`flex-1 min-h-[40px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                  period === tab.id
                    ? "bg-[#0E7673] dark:bg-[#38B794] text-white dark:text-[#062625] shadow-sm"
                    : "text-[#5C807F] dark:text-[#9FC8C7] hover:text-[#0A3D3B] dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* History Grid / List */}
      <div className="flex-1 overflow-y-auto px-5 py-5 pb-24">
        <div className="max-w-4xl mx-auto">
          {loading ? (
            <p className="text-center text-sm text-[#5C807F] dark:text-[#9FC8C7] py-12">
              {t("loading_history", "Chargement de l'historique...")}
            </p>
          ) : filtered.length === 0 ? (
            <div className="py-20 text-center flex flex-col items-center">
              <div className="w-16 h-16 rounded-full bg-[#E7F1F1] dark:bg-white/10 text-[#0E7673] dark:text-[#38B794] flex items-center justify-center mb-4">
                <Package size={26} />
              </div>
              <p className="font-bold text-base mb-1">
                {t("no_completed_deliveries_yet", "Aucune livraison sur cette période.")}
              </p>
              <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7]">
                {t("driver_ui.history_hint", "Essayez une autre période ou passez en ligne.")}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filtered.map((item) => {
                const isDelivered = (item.status || "").toLowerCase() === "delivered";
                const fee = Number(
                  item.deliveryFee ||
                    item.delivery_fee ||
                    (item.total ? item.total * 0.1 : 0) ||
                    0
                );
                const dt = parseDate(item.deliveredAt || item.createdAt);
                const dateText = dt
                  ? dt.toLocaleString([], {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : t("driver_ui.recent", "Récent");

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(`/delivery/order/${item.id}`)}
                    className="w-full text-left bg-white dark:bg-[#172826] rounded-2xl border border-[#DCE7E5] dark:border-white/5 hover:border-[#38B794]/50 p-4 transition flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                          isDelivered
                            ? "text-[#0E7673] dark:text-[#38B794]"
                            : "text-amber-600 dark:text-amber-300"
                        }`}
                      >
                        {isDelivered ? (
                          <CheckCircle size={14} />
                        ) : (
                          <XCircle size={14} />
                        )}
                        {isDelivered
                          ? t("driver_ui.completed", "Livrée")
                          : t("driver_ui.canceled", "Annulée")}
                      </span>
                      <span className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] tabular-nums">
                        #{String(item.id).slice(0, 8)}
                      </span>
                    </div>

                    <div className="flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xl font-bold text-[#0A3D3B] dark:text-white tabular-nums">
                          {formatCurrency(fee)}
                        </p>
                        <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] mt-0.5 tabular-nums">
                          {dateText}
                        </p>
                      </div>
                      <ChevronRight
                        size={18}
                        className="text-[#5C807F] dark:text-[#9FC8C7] shrink-0"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-[#5C807F] dark:text-[#CFE4E3]/80 pt-2.5 border-t border-[#E7F1F1] dark:border-white/10 min-w-0">
                      <MapPin size={13} className="text-[#38B794] shrink-0" />
                      <span className="truncate">
                        {item.deliveryAddress ||
                          t("driver_ui.customer_address", "Adresse client")}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

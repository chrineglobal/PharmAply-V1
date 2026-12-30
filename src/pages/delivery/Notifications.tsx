import { useState, useEffect } from "react";
import {
  ArrowLeft,
  Bell,
  Package,
  MessageSquare,
  ShieldCheck,
  Truck,
  CreditCard,
  CheckCheck,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  db,
  collection,
  query,
  where,
  onSnapshot,
  updateDoc,
  doc,
} from "../../lib/firebase";
import { useAuth } from "../../components/AuthProvider";
import { parseDate } from "../../lib/utils";

type FilterTab = "all" | "orders" | "messages";

export function DeliveryNotifications() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<FilterTab>("all");

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "notifications"),
      where("userId", "==", user.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap: any) => {
        const list: any[] = [];
        snap.forEach((d: any) => {
          list.push({ id: d.id, ...d.data() });
        });
        list.sort((a, b) => {
          const tA = parseDate(a.createdAt)?.getTime() || 0;
          const tB = parseDate(b.createdAt)?.getTime() || 0;
          return tB - tA;
        });
        setItems(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsub();
  }, [user]);

  const unreadCount = items.filter((n) => !n.isRead).length;

  const filtered = items.filter((n) => {
    if (tab === "messages") return n.type === "message";
    if (tab === "orders")
      return [
        "order",
        "order_status",
        "delivery",
        "driver",
        "driver_assigned",
      ].includes(n.type);
    return true;
  });

  const markRead = async (notif: any) => {
    if (notif.isRead || !notif.id) return;
    setItems((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
    );
    try {
      await updateDoc(doc(db, "notifications", notif.id), { isRead: true });
    } catch {}
  };

  const markAllRead = async () => {
    const unread = items.filter((n) => !n.isRead);
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    for (const n of unread) {
      if (!n.id) continue;
      try {
        await updateDoc(doc(db, "notifications", n.id), { isRead: true });
      } catch {}
    }
  };

  const handleOpen = async (notif: any) => {
    await markRead(notif);
    const relatedId = notif.relatedId || notif.orderId;
    if (notif.type === "message") {
      navigate(relatedId ? `/delivery/messages/${relatedId}` : "/delivery/messages");
    } else if (relatedId) {
      navigate(`/delivery/order/${relatedId}`);
    } else {
      navigate("/delivery/deliveries");
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case "message":
        return <MessageSquare size={18} />;
      case "payment":
      case "transaction":
        return <CreditCard size={18} />;
      case "kyc":
      case "verification":
        return <ShieldCheck size={18} />;
      case "delivery":
      case "driver":
      case "driver_assigned":
        return <Truck size={18} />;
      default:
        return <Package size={18} />;
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#F4F8F7] dark:bg-[#0D1A19] text-[#0A3D3B] dark:text-[#E7F1F1]">
      {/* Header */}
      <div className="px-5 pt-10 pb-4 bg-white dark:bg-[#132423] border-b border-[#DCE7E5] dark:border-white/10 shrink-0">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => navigate("/delivery")}
                className="w-11 h-11 rounded-full bg-[#E7F1F1] dark:bg-white/10 text-[#0A3D3B] dark:text-white flex items-center justify-center hover:bg-[#D7F1EA] dark:hover:bg-white/15 transition shrink-0"
                aria-label={t("back", "Retour")}
              >
                <ArrowLeft size={20} />
              </button>
              <div className="min-w-0">
                <h1 className="text-xl font-bold truncate">
                  {t("notification", "Notifications")}
                </h1>
                <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] tabular-nums">
                  {unreadCount > 0
                    ? `${unreadCount} ${t("driver_ui.unread", "non lue(s)")}`
                    : t("driver_ui.all_caught_up", "Tout est à jour")}
                </p>
              </div>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="min-h-[40px] px-3.5 rounded-full bg-[#E7F1F1] dark:bg-[#38B794]/15 text-[#0E7673] dark:text-[#38B794] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 transition whitespace-nowrap shrink-0"
              >
                <CheckCheck size={15} />
                <span>{t("mark_all_read", "Tout lire")}</span>
              </button>
            )}
          </div>

          {/* Segmented filter tabs */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#E7F1F1] dark:bg-white/5 w-full sm:w-auto sm:inline-flex">
            {(
              [
                { id: "all", label: t("all", "Tout") },
                { id: "orders", label: t("driver_ui.courses", "Courses") },
                { id: "messages", label: t("driver_ui.messages", "Messages") },
              ] as { id: FilterTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  tab === item.id
                    ? "bg-[#0E7673] dark:bg-[#38B794] text-white dark:text-[#062625] shadow-sm"
                    : "text-[#5C807F] dark:text-[#9FC8C7] hover:text-[#0A3D3B] dark:hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-5 py-5 pb-24">
        <div className="max-w-4xl mx-auto space-y-3">
          {loading ? (
            <div className="py-16 text-center text-sm text-[#5C807F] dark:text-[#9FC8C7]">
              {t("common.loading", "Chargement...")}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-20 text-center flex flex-col items-center">
              <div className="w-16 h-16 rounded-full bg-[#E7F1F1] dark:bg-white/10 text-[#0E7673] dark:text-[#38B794] flex items-center justify-center mb-4">
                <Bell size={26} />
              </div>
              <h2 className="font-bold text-base mb-1">
                {t("no_notifications_yet", "Aucune notification")}
              </h2>
              <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] max-w-xs">
                {t(
                  "driver_ui.no_notifs_desc",
                  "Les nouvelles courses, alertes client et messages apparaîtront ici."
                )}
              </p>
            </div>
          ) : (
            filtered.map((notif) => {
              const dt = parseDate(notif.createdAt);
              const timeText = dt
                ? dt.toLocaleString([], {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : t("driver_ui.recent", "Récent");

              return (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => handleOpen(notif)}
                  className={`w-full text-left p-4 rounded-2xl transition flex items-start gap-3.5 border ${
                    !notif.isRead
                      ? "bg-white dark:bg-[#172C2A] border-[#38B794]/50 shadow-sm"
                      : "bg-white/80 dark:bg-[#132423] border-[#DCE7E5] dark:border-white/5 hover:bg-white dark:hover:bg-[#172C2A]"
                  }`}
                >
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      !notif.isRead
                        ? "bg-[#38B794] text-[#062625]"
                        : "bg-[#E7F1F1] dark:bg-white/10 text-[#0E7673] dark:text-[#38B794]"
                    }`}
                  >
                    {getIcon(notif.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-sm truncate">
                        {notif.title || t("notification", "Notification")}
                      </p>
                      <span className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] whitespace-nowrap shrink-0 tabular-nums">
                        {timeText}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C807F] dark:text-[#CFE4E3]/80 mt-1 leading-relaxed line-clamp-2">
                      {notif.message}
                    </p>
                    {!notif.isRead && (
                      <p className="text-[11px] font-bold text-[#0E7673] dark:text-[#38B794] mt-1.5">
                        {t("driver_ui.new_label", "Nouvelle")}
                      </p>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

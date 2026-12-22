import React, { useState, useEffect, useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Check,
  Clock,
  ChevronLeft,
  ChevronRight,
  Stethoscope,
  Trash2,
  Search,
  Bell,
  Calendar as CalendarIcon,
  Pencil,
  Utensils,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  collection,
  query,
  where,
  addDoc,
  serverTimestamp,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
} from "../../lib/firebase";
import { db } from "../../lib/firebase";
import { useAuth } from "../../components/AuthProvider";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isToday,
  startOfWeek,
  endOfWeek,
  addDays,
  isAfter,
  startOfDay,
  parseISO,
} from "date-fns";
import { fr, enUS, arSA } from "date-fns/locale";

type PillShape = "capsule" | "round" | "scored" | "oval" | "twin";
type PillColorKey = "lime" | "rose" | "sky" | "amber" | "violet";
type MealTiming = "before" | "during" | "after" | "any";

interface CalendarEvent {
  id: string;
  patientId: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  type: "medication" | "appointment" | "other";
  completed: boolean;
  notes?: string;
  dosage?: string;
  quantity?: string;
  frequency?: number; // 1..6 times daily
  mealTiming?: MealTiming;
  category?: string;
  pillShape?: PillShape;
  pillColor?: PillColorKey;
  createdAt?: any;
}

const PILL_COLORS: Record<
  PillColorKey,
  { bg: string; fg: string; accent: string; softBg: string; ring: string }
> = {
  lime: {
    bg: "#16331F",
    fg: "#8CE043",
    accent: "#38B794",
    softBg: "bg-[#E7F8D8] dark:bg-[#173620]",
    ring: "border-[#8CE043]",
  },
  rose: {
    bg: "#3B1320",
    fg: "#FF4F79",
    accent: "#F43F5E",
    softBg: "bg-[#FFE4EB] dark:bg-[#3A1421]",
    ring: "border-[#FF4F79]",
  },
  sky: {
    bg: "#102A3C",
    fg: "#38BDF8",
    accent: "#0EA5E9",
    softBg: "bg-[#E0F2FE] dark:bg-[#112A3B]",
    ring: "border-[#38BDF8]",
  },
  amber: {
    bg: "#38260E",
    fg: "#FBBF24",
    accent: "#F59E0B",
    softBg: "bg-[#FEF3C7] dark:bg-[#35240E]",
    ring: "border-[#FBBF24]",
  },
  violet: {
    bg: "#26183C",
    fg: "#C084FC",
    accent: "#A855F7",
    softBg: "bg-[#F3E8FF] dark:bg-[#27193C]",
    ring: "border-[#C084FC]",
  },
};

const PILL_SHAPES: PillShape[] = ["capsule", "round", "scored", "oval", "twin"];
const PILL_COLOR_KEYS: PillColorKey[] = ["lime", "rose", "sky", "amber", "violet"];

const CATEGORIES = [
  { key: "pain", labelKey: "reminders_ui.cat_pain", fallback: "Antidouleur" },
  { key: "antibiotic", labelKey: "reminders_ui.cat_antibiotic", fallback: "Antibiotique" },
  { key: "vitamins", labelKey: "reminders_ui.cat_vitamins", fallback: "Vitamines" },
  { key: "chronic", labelKey: "reminders_ui.cat_chronic", fallback: "Chronique" },
  { key: "allergy", labelKey: "reminders_ui.cat_allergy", fallback: "Allergie" },
  { key: "digestive", labelKey: "reminders_ui.cat_digestive", fallback: "Digestif" },
];

function PillGlyph({
  shape = "capsule",
  color = "#8CE043",
  secondary = "rgba(255,255,255,0.45)",
  size = 28,
}: {
  shape?: PillShape;
  color?: string;
  secondary?: string;
  size?: number;
}) {
  if (shape === "round") {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="16" fill={color} />
        <path d="M13 13L35 35" stroke={secondary} strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (shape === "scored") {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect x="10" y="10" width="28" height="28" rx="9" fill={color} />
        <line x1="24" y1="14" x2="24" y2="34" stroke={secondary} strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  if (shape === "oval") {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <g transform="rotate(-35 24 24)">
          <rect x="9" y="15" width="30" height="18" rx="9" fill={color} />
          <line x1="24" y1="16" x2="24" y2="32" stroke={secondary} strokeWidth="2.8" strokeLinecap="round" />
        </g>
      </svg>
    );
  }
  if (shape === "twin") {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="17" cy="27" r="9.5" fill={color} opacity="0.72" />
        <circle cx="30" cy="20" r="10.5" fill={color} />
        <path d="M23.5 13.5L36.5 26.5" stroke={secondary} strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  // capsule
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <g transform="rotate(42 24 24)">
        <rect x="14" y="6" width="20" height="36" rx="10" fill={color} />
        <path d="M14 24H34V32C34 37.5228 29.5228 42 24 42C18.4772 42 14 37.5228 14 32V24Z" fill={secondary} />
      </g>
    </svg>
  );
}

export function PatientReminders() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();

  const dateLocale = useMemo(() => {
    if (i18n.language?.startsWith("en")) return enUS;
    if (i18n.language?.startsWith("ar")) return arSA;
    return fr;
  }, [i18n.language]);

  const localStorageKey = user?.uid ? `local_calendar_events_${user.uid}` : null;

  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tab, setTab] = useState<"today" | "upcoming" | "calendar">("today");
  const [view, setView] = useState<"schedule" | "add">("schedule");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [tableError, setTableError] = useState(false);

  const [detailEvent, setDetailEvent] = useState<CalendarEvent | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [alertEvent, setAlertEvent] = useState<CalendarEvent | null>(null);

  const [newEvent, setNewEvent] = useState({
    title: "",
    date: format(new Date(), "yyyy-MM-dd"),
    time: "09:00",
    type: "medication" as "medication" | "appointment" | "other",
    dosage: "500mg",
    quantity: "1",
    frequency: 2,
    mealTiming: "after" as MealTiming,
    category: "pain",
    pillShape: "capsule" as PillShape,
    pillColor: "lime" as PillColorKey,
    notes: "",
  });

  useEffect(() => {
    if (!user?.uid) {
      setEvents([]);
      return;
    }

    const qEvents = query(
      collection(db, "calendar_events"),
      where("patientId", "==", user.uid)
    );

    const unsub = onSnapshot(
      qEvents,
      (snapshot: any) => {
        const loadedEvents = snapshot.docs.map(
          (docRef: any) => ({ id: docRef.id, ...docRef.data() } as CalendarEvent)
        );
        // Double-guard ownership on client side
        setEvents(loadedEvents.filter((ev: CalendarEvent) => !ev.patientId || ev.patientId === user.uid));
        setTableError(false);
      },
      (error: any) => {
        if (error?.message?.includes("Could not find the table")) {
          setTableError(true);
          if (localStorageKey) {
            try {
              const raw = localStorage.getItem(localStorageKey);
              if (raw) {
                const parsed = JSON.parse(raw) as CalendarEvent[];
                setEvents(parsed.filter((ev) => ev.patientId === user.uid));
              }
            } catch {}
          }
        }
      }
    );

    return () => unsub();
  }, [user?.uid, localStorageKey]);

  const persistLocal = (nextEvents: CalendarEvent[]) => {
    setEvents(nextEvents);
    if (localStorageKey) {
      try {
        localStorage.setItem(localStorageKey, JSON.stringify(nextEvents));
      } catch {}
    }
  };

  const mealLabel = (timing?: MealTiming) => {
    if (timing === "before") return t("reminders_ui.meal_before", "Avant le repas");
    if (timing === "during") return t("reminders_ui.meal_during", "Pendant le repas");
    if (timing === "after") return t("reminders_ui.meal_after", "Après le repas");
    return t("reminders_ui.meal_any", "À tout moment");
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    if (!newEvent.title.trim() || !newEvent.date || !newEvent.time) {
      toast.error(t("please_fill_all_fields", "Veuillez remplir tous les champs requis"));
      return;
    }

    setIsSaving(true);
    try {
      const payload: Omit<CalendarEvent, "id"> = {
        patientId: user.uid,
        title: newEvent.title.trim(),
        date: newEvent.date,
        time: newEvent.time,
        type: newEvent.type,
        dosage: newEvent.dosage.trim(),
        quantity: newEvent.quantity.trim() || "1",
        frequency: newEvent.frequency,
        mealTiming: newEvent.mealTiming,
        category: newEvent.category,
        pillShape: newEvent.pillShape,
        pillColor: newEvent.pillColor,
        notes: newEvent.notes.trim(),
        completed: false,
      };

      if (tableError) {
        const localItem: CalendarEvent = {
          id: `rem_${Date.now()}`,
          ...payload,
          createdAt: new Date().toISOString(),
        };
        persistLocal([...events, localItem]);
      } else {
        await addDoc(collection(db, "calendar_events"), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      toast.success(t("reminders_ui.added_success", "Rappel ajouté avec succès !"));
      setView("schedule");
      setNewEvent({
        ...newEvent,
        title: "",
        notes: "",
        date: format(selectedDate, "yyyy-MM-dd"),
      });
    } catch {
      toast.error(t("event_added_error", "Impossible d'ajouter ce rappel"));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleEventStatus = async (event: CalendarEvent) => {
    try {
      const nextCompleted = !event.completed;
      if (tableError) {
        const updated = events.map((ev) =>
          ev.id === event.id ? { ...ev, completed: nextCompleted } : ev
        );
        persistLocal(updated);
      } else {
        await updateDoc(doc(db, "calendar_events", event.id), {
          completed: nextCompleted,
        });
      }
      if (detailEvent?.id === event.id) {
        setDetailEvent({ ...detailEvent, completed: nextCompleted });
      }
      if (nextCompleted) {
        toast.success(t("reminders_ui.marked_taken", "Prise confirmée !"));
      }
    } catch {
      toast.error(t("error_updating_event", "Erreur de mise à jour"));
    }
  };

  const handleConfirmDelete = async (id: string) => {
    try {
      if (tableError) {
        persistLocal(events.filter((ev) => ev.id !== id));
      } else {
        await deleteDoc(doc(db, "calendar_events", id));
      }
      toast.success(t("event_deleted", "Rappel supprimé"));
      setConfirmDeleteId(null);
      setDetailEvent(null);
    } catch {
      toast.error(t("error_deleting_event", "Erreur lors de la suppression"));
    }
  };

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const tomorrowStr = format(addDays(new Date(), 1), "yyyy-MM-dd");
  const selectedDateStr = format(selectedDate, "yyyy-MM-dd");

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (ev) =>
        ev.title.toLowerCase().includes(q) ||
        (ev.notes || "").toLowerCase().includes(q) ||
        (ev.dosage || "").toLowerCase().includes(q) ||
        (ev.category || "").toLowerCase().includes(q)
    );
  }, [events, searchQuery]);

  const todayEvents = useMemo(
    () =>
      filteredEvents
        .filter((ev) => ev.date === todayStr)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [filteredEvents, todayStr]
  );

  const upcomingGroups = useMemo(() => {
    const future = filteredEvents
      .filter((ev) => {
        try {
          return isAfter(startOfDay(parseISO(ev.date)), startOfDay(new Date()));
        } catch {
          return ev.date > todayStr;
        }
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));

    const map = new Map<string, CalendarEvent[]>();
    future.forEach((ev) => {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    });
    return Array.from(map.entries());
  }, [filteredEvents, todayStr]);

  const eventsForSelectedDate = useMemo(
    () =>
      filteredEvents
        .filter((ev) => ev.date === selectedDateStr)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [filteredEvents, selectedDateStr]
  );

  const todayDoneCount = todayEvents.filter((e) => e.completed).length;

  // Calendar math
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const calDays = eachDayOfInterval({ start: calStart, end: calEnd });

  const weekDayLabels = useMemo(() => {
    const base = startOfWeek(new Date(), { weekStartsOn: 1 });
    return Array.from({ length: 7 }).map((_, i) =>
      format(addDays(base, i), "EEEEE", { locale: dateLocale })
    );
  }, [dateLocale]);

  const renderEventCard = (event: CalendarEvent, compact = false) => {
    const colorScheme = PILL_COLORS[event.pillColor || "lime"];
    const shape: PillShape = event.pillShape || "capsule";
    const isAppt = event.type === "appointment";

    const metaParts: string[] = [];
    if (isAppt) {
      metaParts.push(t("medical_appointment", "Rendez-vous médical"));
    } else {
      if (event.quantity) {
        metaParts.push(
          t("reminders_ui.pills_count", {
            count: Number(event.quantity) || 1,
            defaultValue: `${event.quantity} comp.`,
          })
        );
      }
      if (event.dosage) metaParts.push(event.dosage);
      if (event.mealTiming) metaParts.push(mealLabel(event.mealTiming));
    }

    return (
      <div
        key={event.id}
        onClick={() => {
          setConfirmDeleteId(null);
          setDetailEvent(event);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") setDetailEvent(event);
        }}
        className={`group rounded-3xl p-3.5 flex items-center gap-3.5 cursor-pointer transition-all border active:scale-[0.99] ${
          event.completed
            ? "bg-white/70 dark:bg-[#0B2321]/70 border-[#CFE4E3]/70 dark:border-[#183C39] opacity-75"
            : "bg-white dark:bg-[#0E2B28] border-[#CFE4E3] dark:border-[#1B4A46] hover:border-[#38B794] shadow-sm"
        }`}
      >
        {/* Colored square pill icon tile matching reference */}
        <div
          className={`shrink-0 ${
            compact ? "w-12 h-12 rounded-2xl" : "w-14 h-14 rounded-2xl"
          } flex items-center justify-center ${
            isAppt ? "bg-[#E7F1F1] dark:bg-[#113D3A]" : colorScheme.softBg
          }`}
        >
          {isAppt ? (
            <Stethoscope size={24} className="text-[#0E7673] dark:text-[#38B794]" />
          ) : (
            <PillGlyph
              shape={shape}
              color={colorScheme.fg}
              secondary={event.completed ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.55)"}
              size={compact ? 26 : 30}
            />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p
            className={`text-sm sm:text-[15px] font-extrabold truncate ${
              event.completed
                ? "line-through text-[#5C807F] dark:text-[#6EADAB]"
                : "text-[#0A3D3B] dark:text-white"
            }`}
          >
            {event.title}
          </p>
          <p className="text-[11px] sm:text-xs text-[#5C807F] dark:text-[#9FC8C7] truncate mt-0.5 tabular-nums">
            {metaParts.join(" · ")}
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {!event.completed && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAlertEvent(event);
              }}
              aria-label={t("reminders_ui.take_now", "Prendre maintenant")}
              className="w-10 h-10 rounded-full bg-[#EBF8F4] dark:bg-[#163B37] text-[#0E7673] dark:text-[#8CE043] flex items-center justify-center hover:bg-[#38B794] hover:text-[#062625] transition"
            >
              <Bell size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleEventStatus(event);
            }}
            aria-label={
              event.completed
                ? t("reminders_ui.mark_pending", "Marquer comme à prendre")
                : t("reminders_ui.mark_taken", "Marquer comme pris")
            }
            className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition ${
              event.completed
                ? "bg-[#8CE043] border-[#8CE043] text-[#062625]"
                : "border-[#CFE4E3] dark:border-[#245A55] text-transparent hover:border-[#38B794]"
            }`}
          >
            <Check size={16} strokeWidth={3} />
          </button>
        </div>
      </div>
    );
  };

  // ==================== ADD MEDICATION VIEW ====================
  if (view === "add") {
    const activeColor = PILL_COLORS[newEvent.pillColor];
    return (
      <div className="flex-1 bg-[#F5FAFA] dark:bg-[#081F1D] flex flex-col h-full relative">
        <div className="px-4 sm:px-6 pt-5 pb-3 flex items-center gap-3 shrink-0 bg-[#F5FAFA] dark:bg-[#081F1D]">
          <button
            type="button"
            onClick={() => setView("schedule")}
            aria-label={t("common.back", "Retour")}
            className="w-11 h-11 rounded-full border border-[#CFE4E3] dark:border-[#245A55] bg-white dark:bg-[#0E2B28] flex items-center justify-center text-[#0A3D3B] dark:text-white transition hover:border-[#38B794] shrink-0"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-[#0A3D3B] dark:text-white truncate">
              {t("reminders_ui.add_med_title", "Ajouter un rappel")}
            </h1>
            <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7]">
              {t("reminders_ui.add_med_subtitle", "Personnalisez la forme et la fréquence")}
            </p>
          </div>
        </div>

        <form
          id="event-form"
          onSubmit={handleCreateEvent}
          className="flex-1 overflow-y-auto px-4 sm:px-6 pt-2 pb-32 max-w-xl mx-auto w-full space-y-6"
        >
          {/* Type Switch */}
          <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46]">
            <button
              type="button"
              onClick={() => setNewEvent({ ...newEvent, type: "medication" })}
              className={`min-h-[44px] rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-2 ${
                newEvent.type === "medication"
                  ? "bg-[#0E7673] dark:bg-[#8CE043] text-white dark:text-[#062625]"
                  : "text-[#5C807F] dark:text-[#9FC8C7]"
              }`}
            >
              <span>{t("medication", "Médicament")}</span>
            </button>
            <button
              type="button"
              onClick={() => setNewEvent({ ...newEvent, type: "appointment" })}
              className={`min-h-[44px] rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-2 ${
                newEvent.type === "appointment"
                  ? "bg-[#0E7673] dark:bg-[#8CE043] text-white dark:text-[#062625]"
                  : "text-[#5C807F] dark:text-[#9FC8C7]"
              }`}
            >
              <Stethoscope size={15} />
              <span>{t("appointment", "Rendez-vous")}</span>
            </button>
          </div>

          {/* Name Input with Pencil Accent */}
          <div>
            <label className="block text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-2">
              {newEvent.type === "medication"
                ? t("reminders_ui.med_name", "Nom du médicament")
                : t("reminders_ui.appt_title", "Motif / Médecin")}
            </label>
            <div className="relative">
              <input
                required
                value={newEvent.title}
                onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                placeholder={
                  newEvent.type === "medication"
                    ? t("reminders_ui.med_name_placeholder", "Ex : Amoxicilline, Paracétamol...")
                    : t("e_g_doctor_visit", "Ex : Consultation Dr. Mbarga")
                }
                className="w-full min-h-[52px] bg-white dark:bg-[#0E2B28] border-2 border-[#CFE4E3] dark:border-[#1B4A46] focus:border-[#0E7673] dark:focus:border-[#8CE043] rounded-2xl pl-4 pr-11 text-sm font-bold text-[#0A3D3B] dark:text-white outline-none transition"
              />
              <Pencil
                size={16}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#6EADAB]"
              />
            </div>
          </div>

          {newEvent.type === "medication" && (
            <>
              {/* Frequency Slider matching reference */}
              <div className="bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7]">
                    {t("reminders_ui.frequency", "Fréquence par jour")}
                  </span>
                  <span className="text-sm font-extrabold text-[#0E7673] dark:text-[#8CE043] tabular-nums">
                    {newEvent.frequency}× / {t("reminders_ui.day", "jour")}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={6}
                  step={1}
                  value={newEvent.frequency}
                  onChange={(e) =>
                    setNewEvent({ ...newEvent, frequency: Number(e.target.value) })
                  }
                  className="w-full h-2.5 rounded-full appearance-none cursor-pointer bg-[#E7F1F1] dark:bg-[#194540] accent-[#0E7673] dark:accent-[#8CE043]"
                />
                <div className="flex justify-between text-[11px] font-bold text-[#6EADAB] tabular-nums px-0.5">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <span
                      key={n}
                      className={
                        newEvent.frequency === n
                          ? "text-[#0E7673] dark:text-[#8CE043]"
                          : ""
                      }
                    >
                      {n}×
                    </span>
                  ))}
                </div>
              </div>

              {/* Dosage & Quantity */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5">
                    {t("reminders_ui.dosage", "Dosage")}
                  </label>
                  <input
                    value={newEvent.dosage}
                    onChange={(e) =>
                      setNewEvent({ ...newEvent, dosage: e.target.value })
                    }
                    placeholder="500mg"
                    className="w-full min-h-[48px] bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] focus:border-[#0E7673] dark:focus:border-[#8CE043] rounded-2xl px-4 text-sm font-bold text-[#0A3D3B] dark:text-white outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5">
                    {t("reminders_ui.quantity", "Quantité / prise")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newEvent.quantity}
                    onChange={(e) =>
                      setNewEvent({ ...newEvent, quantity: e.target.value })
                    }
                    className="w-full min-h-[48px] bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] focus:border-[#0E7673] dark:focus:border-[#8CE043] rounded-2xl px-4 text-sm font-bold text-[#0A3D3B] dark:text-white outline-none tabular-nums"
                  />
                </div>
              </div>

              {/* Category Chips */}
              <div>
                <label className="block text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-2">
                  {t("reminders_ui.category", "Catégorie")}
                </label>
                <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-1">
                  {CATEGORIES.map((cat) => {
                    const active = newEvent.category === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() =>
                          setNewEvent({ ...newEvent, category: cat.key })
                        }
                        className={`min-h-[40px] px-4 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 border transition ${
                          active
                            ? "border-[#0E7673] dark:border-[#8CE043] bg-[#D7F1EA] dark:bg-[#193B22] text-[#0A3D3B] dark:text-[#8CE043]"
                            : "border-[#CFE4E3] dark:border-[#1B4A46] bg-white dark:bg-[#0E2B28] text-[#5C807F] dark:text-[#9FC8C7]"
                        }`}
                      >
                        {t(cat.labelKey, cat.fallback)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Drug Appearance Shape Picker matching reference */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7]">
                  {t("reminders_ui.appearance", "Apparence du médicament")}
                </label>
                <div className="grid grid-cols-5 gap-2.5">
                  {PILL_SHAPES.map((sh) => {
                    const active = newEvent.pillShape === sh;
                    return (
                      <button
                        key={sh}
                        type="button"
                        onClick={() =>
                          setNewEvent({ ...newEvent, pillShape: sh })
                        }
                        aria-label={sh}
                        className={`aspect-square rounded-2xl flex items-center justify-center border-2 transition active:scale-95 ${
                          active
                            ? `${activeColor.ring} shadow-md`
                            : "border-[#CFE4E3] dark:border-[#1B4A46] bg-white dark:bg-[#0E2B28] hover:border-[#38B794]"
                        }`}
                        style={
                          active
                            ? { backgroundColor: activeColor.fg }
                            : undefined
                        }
                      >
                        <PillGlyph
                          shape={sh}
                          color={active ? "#FFFFFF" : "#6EADAB"}
                          secondary={
                            active ? "rgba(6,38,37,0.28)" : "rgba(110,173,171,0.35)"
                          }
                          size={28}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Color Swatches */}
                <div className="flex items-center gap-3 pt-1">
                  {PILL_COLOR_KEYS.map((ck) => {
                    const active = newEvent.pillColor === ck;
                    return (
                      <button
                        key={ck}
                        type="button"
                        aria-label={ck}
                        onClick={() =>
                          setNewEvent({ ...newEvent, pillColor: ck })
                        }
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition ${
                          active ? "ring-2 ring-offset-2 ring-[#0E7673] dark:ring-white dark:ring-offset-[#081F1D] scale-105" : ""
                        }`}
                        style={{ backgroundColor: PILL_COLORS[ck].fg }}
                      >
                        {active && (
                          <Check size={15} strokeWidth={3} className="text-[#062625]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Meal Timing */}
              <div>
                <label className="block text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-2">
                  {t("reminders_ui.meal_timing", "Moment de la prise")}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["before", "during", "after"] as MealTiming[]).map((mt) => {
                    const active = newEvent.mealTiming === mt;
                    return (
                      <button
                        key={mt}
                        type="button"
                        onClick={() =>
                          setNewEvent({ ...newEvent, mealTiming: mt })
                        }
                        className={`min-h-[44px] px-2 rounded-2xl text-[11px] font-bold border transition whitespace-nowrap ${
                          active
                            ? "border-[#0E7673] dark:border-[#8CE043] bg-[#0E7673] dark:bg-[#8CE043] text-white dark:text-[#062625]"
                            : "border-[#CFE4E3] dark:border-[#1B4A46] bg-white dark:bg-[#0E2B28] text-[#5C807F] dark:text-[#9FC8C7]"
                        }`}
                      >
                        {mealLabel(mt)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5">
                {t("date", "Date")}
              </label>
              <input
                type="date"
                required
                value={newEvent.date}
                onChange={(e) =>
                  setNewEvent({ ...newEvent, date: e.target.value })
                }
                className="w-full min-h-[48px] bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] focus:border-[#0E7673] dark:focus:border-[#8CE043] rounded-2xl px-3.5 text-sm font-bold text-[#0A3D3B] dark:text-white outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5">
                {t("time", "Heure")}
              </label>
              <input
                type="time"
                required
                value={newEvent.time}
                onChange={(e) =>
                  setNewEvent({ ...newEvent, time: e.target.value })
                }
                className="w-full min-h-[48px] bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] focus:border-[#0E7673] dark:focus:border-[#8CE043] rounded-2xl px-3.5 text-sm font-bold text-[#0A3D3B] dark:text-white outline-none tabular-nums"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5">
              {t("notes_optional", "Notes (Optionnel)")}
            </label>
            <textarea
              rows={2}
              value={newEvent.notes}
              onChange={(e) =>
                setNewEvent({ ...newEvent, notes: e.target.value })
              }
              placeholder={t("add_any_details", "Instructions du pharmacien, précautions...")}
              className="w-full bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] focus:border-[#0E7673] dark:focus:border-[#8CE043] rounded-2xl p-3.5 text-sm text-[#0A3D3B] dark:text-white outline-none resize-none"
            />
          </div>
        </form>

        {/* Bottom Primary CTA */}
        <div className="absolute bottom-0 left-0 right-0 p-4 bg-[#F5FAFA]/95 dark:bg-[#081F1D]/95 backdrop-blur-md border-t border-[#CFE4E3]/60 dark:border-[#1B4A46]">
          <button
            disabled={isSaving}
            form="event-form"
            type="submit"
            className="w-full max-w-xl mx-auto min-h-[54px] rounded-full bg-[#0E7673] dark:bg-[#8CE043] hover:bg-[#0A5A58] dark:hover:bg-[#7ED321] text-white dark:text-[#062625] font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.99] disabled:opacity-60"
          >
            <span>
              {isSaving
                ? t("saving", "Enregistrement...")
                : newEvent.type === "medication"
                ? t("reminders_ui.add_med_cta", "Ajouter le médicament")
                : t("save_event", "Enregistrer le rendez-vous")}
            </span>
            <ArrowRight size={18} />
          </button>
        </div>
      </div>
    );
  }

  // ==================== MAIN SCHEDULE / UPCOMING / CALENDAR VIEW ====================
  return (
    <div className="flex-1 bg-[#F5FAFA] dark:bg-[#081F1D] flex flex-col h-full relative overflow-hidden">
      {/* Sleek Header matching reference */}
      <div className="px-4 sm:px-6 pt-5 pb-0 shrink-0 bg-[#F5FAFA] dark:bg-[#081F1D]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label={t("common.back", "Retour")}
              className="w-11 h-11 rounded-full border border-[#CFE4E3] dark:border-[#245A55] bg-white dark:bg-[#0E2B28] flex items-center justify-center text-[#0A3D3B] dark:text-white transition hover:border-[#38B794] shrink-0"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold text-[#0A3D3B] dark:text-white truncate">
                {t("reminders_ui.schedule_title", "Planning des remèdes")}
              </h1>
              <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] tabular-nums">
                {todayEvents.length > 0
                  ? t("reminders_ui.progress_summary", {
                      done: todayDoneCount,
                      total: todayEvents.length,
                      defaultValue: `${todayDoneCount}/${todayEvents.length} pris aujourd'hui`,
                    })
                  : t("reminders_ui.no_doses_today", "Aucune prise prévue aujourd'hui")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setNewEvent((prev) => ({
                ...prev,
                date: format(selectedDate, "yyyy-MM-dd"),
              }));
              setView("add");
            }}
            aria-label={t("reminders_ui.add_med_title", "Ajouter un rappel")}
            className="w-11 h-11 rounded-full bg-[#0E7673] dark:bg-[#8CE043] text-white dark:text-[#062625] flex items-center justify-center shadow-md hover:opacity-90 transition shrink-0"
          >
            <Plus size={20} strokeWidth={2.5} />
          </button>
        </div>

        {/* Underline Segmented Tabs matching reference */}
        <div className="grid grid-cols-3 mt-5 border-b border-[#CFE4E3] dark:border-[#1B4A46]">
          {[
            { id: "today", label: t("reminders_ui.tab_today", "Aujourd'hui") },
            { id: "upcoming", label: t("reminders_ui.tab_upcoming", "À venir") },
            { id: "calendar", label: t("reminders_ui.tab_calendar", "Calendrier") },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as "today" | "upcoming" | "calendar")}
                className={`pb-3 text-xs sm:text-sm font-extrabold transition relative whitespace-nowrap ${
                  active
                    ? "text-[#0A3D3B] dark:text-white"
                    : "text-[#5C807F] dark:text-[#7DA8A6]"
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute bottom-0 left-3 right-3 h-[3px] rounded-full bg-[#0E7673] dark:bg-[#8CE043]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-5 pb-28 max-w-2xl mx-auto w-full space-y-5">
        {/* Search Input */}
        {(tab === "calendar" || events.length > 3) && (
          <div className="relative">
            <Search
              size={16}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6EADAB]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("reminders_ui.search_placeholder", "Rechercher un médicament ou rappel...")}
              className="w-full min-h-[44px] bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-full pl-11 pr-4 text-xs sm:text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673] dark:focus:border-[#8CE043]"
            />
          </div>
        )}

        {/* TAB 1: TODAY TIMELINE */}
        {tab === "today" && (
          <>
            {todayEvents.length === 0 ? (
              <div className="bg-white dark:bg-[#0E2B28] border border-dashed border-[#9FC8C7] dark:border-[#245A55] rounded-3xl p-8 text-center space-y-3 mt-4">
                <div className="w-16 h-16 rounded-2xl bg-[#E7F8D8] dark:bg-[#173620] mx-auto flex items-center justify-center">
                  <PillGlyph shape="capsule" color="#38B794" size={34} />
                </div>
                <p className="text-base font-extrabold text-[#0A3D3B] dark:text-white">
                  {t("reminders_ui.empty_today_title", "Journée libre")}
                </p>
                <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] max-w-xs mx-auto leading-relaxed">
                  {t("reminders_ui.empty_today_desc", "Programmez vos prises de médicaments ou rendez-vous pour ne jamais rien oublier.")}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setNewEvent((prev) => ({ ...prev, date: todayStr }));
                    setView("add");
                  }}
                  className="inline-flex items-center gap-2 min-h-[46px] px-6 rounded-full bg-[#0E7673] dark:bg-[#8CE043] text-white dark:text-[#062625] text-xs font-extrabold shadow-sm transition active:scale-95"
                >
                  <Plus size={16} />
                  <span>{t("reminders_ui.add_first_med", "Ajouter un rappel")}</span>
                </button>
              </div>
            ) : (
              <div className="relative space-y-4">
                {/* Vertical dashed timeline rail */}
                <div className="absolute top-6 bottom-6 left-[27px] w-px border-l-2 border-dashed border-[#CFE4E3] dark:border-[#245A55] pointer-events-none" />

                {todayEvents.map((ev) => (
                  <div key={ev.id} className="flex items-start gap-3.5 relative">
                    {/* Clock timestamp node */}
                    <div className="w-14 shrink-0 pt-3 flex flex-col items-center z-10">
                      <span
                        className={`px-2 py-1 rounded-full text-[11px] font-extrabold tabular-nums border ${
                          ev.completed
                            ? "bg-[#E7F8D8] dark:bg-[#173620] text-[#0E7673] dark:text-[#8CE043] border-[#8CE043]/60"
                            : "bg-[#F5FAFA] dark:bg-[#081F1D] text-[#0A3D3B] dark:text-white border-[#CFE4E3] dark:border-[#245A55]"
                        }`}
                      >
                        {ev.time}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">{renderEventCard(ev)}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 2: UPCOMING LIST */}
        {tab === "upcoming" && (
          <div className="space-y-6">
            {upcomingGroups.length === 0 ? (
              <div className="bg-white dark:bg-[#0E2B28] border border-dashed border-[#9FC8C7] dark:border-[#245A55] rounded-3xl p-8 text-center space-y-3">
                <CalendarIcon
                  size={30}
                  className="mx-auto text-[#0E7673] dark:text-[#8CE043]"
                />
                <p className="text-sm font-extrabold text-[#0A3D3B] dark:text-white">
                  {t("reminders_ui.empty_upcoming", "Aucun rappel à venir")}
                </p>
                <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7]">
                  {t("reminders_ui.empty_upcoming_desc", "Planifiez vos prochains renouvellements ou prises.")}
                </p>
              </div>
            ) : (
              upcomingGroups.map(([dateKey, group]) => (
                <div key={dateKey} className="space-y-2.5">
                  <h2 className="text-sm font-extrabold text-[#0A3D3B] dark:text-white capitalize px-1">
                    {dateKey === tomorrowStr
                      ? t("reminders_ui.tomorrow", "Demain")
                      : format(parseISO(dateKey), "EEEE d MMMM", {
                          locale: dateLocale,
                        })}
                  </h2>
                  <div className="space-y-2.5">
                    {group.map((ev) => renderEventCard(ev, true))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: REFILL / MONTH CALENDAR */}
        {tab === "calendar" && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-[#0E2B28] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-3xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-extrabold text-[#0A3D3B] dark:text-white capitalize">
                  {format(currentMonth, "MMMM yyyy", { locale: dateLocale })}
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                    aria-label={t("common.previous", "Précédent")}
                    className="w-9 h-9 rounded-full bg-[#F5FAFA] dark:bg-[#143935] text-[#0A3D3B] dark:text-white flex items-center justify-center hover:border-[#38B794] border border-transparent transition"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      setCurrentMonth(now);
                      setSelectedDate(now);
                    }}
                    className="px-3 h-9 rounded-full text-xs font-extrabold text-[#0E7673] dark:text-[#8CE043] hover:bg-[#E7F1F1] dark:hover:bg-[#143935] transition"
                  >
                    {t("today", "Aujourd'hui")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                    aria-label={t("common.next", "Suivant")}
                    className="w-9 h-9 rounded-full bg-[#F5FAFA] dark:bg-[#143935] text-[#0A3D3B] dark:text-white flex items-center justify-center hover:border-[#38B794] border border-transparent transition"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 mb-2">
                {weekDayLabels.map((lbl, idx) => (
                  <div
                    key={idx}
                    className="text-center text-[11px] font-bold text-[#6EADAB] uppercase"
                  >
                    {lbl}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calDays.map((day) => {
                  const dateStr = format(day, "yyyy-MM-dd");
                  const inMonth = isSameMonth(day, monthStart);
                  const selected = isSameDay(day, selectedDate);
                  const tod = isToday(day);
                  const count = events.filter((e) => e.date === dateStr).length;

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => setSelectedDate(day)}
                      className={`aspect-square rounded-full flex flex-col items-center justify-center text-xs font-extrabold tabular-nums transition relative ${
                        selected
                          ? "bg-[#0E7673] dark:bg-[#8CE043] text-white dark:text-[#062625] shadow-sm"
                          : tod
                          ? "border-2 border-[#38B794] text-[#0A3D3B] dark:text-[#8CE043]"
                          : inMonth
                          ? "text-[#0A3D3B] dark:text-white hover:bg-[#E7F1F1] dark:hover:bg-[#143935]"
                          : "text-[#9FC8C7] dark:text-[#3A6864]"
                      }`}
                    >
                      <span>{format(day, "d")}</span>
                      {count > 0 && (
                        <span
                          className={`absolute bottom-1 w-1.5 h-1.5 rounded-full ${
                            selected
                              ? "bg-white dark:bg-[#062625]"
                              : "bg-[#38B794] dark:bg-[#8CE043]"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-sm font-extrabold text-[#0A3D3B] dark:text-white capitalize px-1">
                {isToday(selectedDate)
                  ? t("today", "Aujourd'hui")
                  : format(selectedDate, "d MMMM yyyy", { locale: dateLocale })}
              </h3>
              {eventsForSelectedDate.length === 0 ? (
                <div className="bg-white dark:bg-[#0E2B28] border border-dashed border-[#CFE4E3] dark:border-[#245A55] rounded-2xl p-6 text-center text-xs text-[#5C807F] dark:text-[#9FC8C7]">
                  {t("no_events_on_date", "Aucun rappel prévu pour ce jour.")}
                </div>
              ) : (
                eventsForSelectedDate.map((ev) => renderEventCard(ev, true))
              )}
            </div>
          </div>
        )}
      </div>

      {/* DRUG DETAIL SHEET matching reference center card */}
      {detailEvent && (
        <div
          className="fixed inset-0 z-50 bg-[#062625]/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            setDetailEvent(null);
            setConfirmDeleteId(null);
          }}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#0E2B28] rounded-t-[2rem] sm:rounded-[2rem] p-6 space-y-5 shadow-2xl border border-[#CFE4E3] dark:border-[#1B4A46]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#5C807F] dark:text-[#9FC8C7]">
                {detailEvent.type === "appointment"
                  ? t("appointment", "Rendez-vous")
                  : t("reminders_ui.med_detail", "Détail du rappel")}
              </span>
              <button
                type="button"
                onClick={() => {
                  setDetailEvent(null);
                  setConfirmDeleteId(null);
                }}
                aria-label={t("common.close", "Fermer")}
                className="w-9 h-9 rounded-full bg-[#F5FAFA] dark:bg-[#163B37] text-[#0A3D3B] dark:text-white flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col items-center text-center space-y-3">
              <div
                className={`w-24 h-24 rounded-full flex items-center justify-center shadow-inner ${
                  detailEvent.type === "appointment"
                    ? "bg-[#E7F1F1] dark:bg-[#163B37]"
                    : PILL_COLORS[detailEvent.pillColor || "lime"].softBg
                }`}
              >
                {detailEvent.type === "appointment" ? (
                  <Stethoscope size={40} className="text-[#0E7673] dark:text-[#8CE043]" />
                ) : (
                  <PillGlyph
                    shape={detailEvent.pillShape || "capsule"}
                    color={PILL_COLORS[detailEvent.pillColor || "lime"].fg}
                    secondary="rgba(255,255,255,0.55)"
                    size={54}
                  />
                )}
              </div>

              <h2 className="text-xl font-extrabold text-[#0A3D3B] dark:text-white">
                {detailEvent.title}
              </h2>

              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-bold text-[#5C807F] dark:text-[#9FC8C7] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Clock size={13} /> {detailEvent.time}
                </span>
                {detailEvent.dosage && (
                  <>
                    <span>·</span>
                    <span>{detailEvent.dosage}</span>
                  </>
                )}
                {detailEvent.type !== "appointment" && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Utensils size={12} /> {mealLabel(detailEvent.mealTiming)}
                    </span>
                  </>
                )}
              </div>
            </div>

            {detailEvent.notes && (
              <p className="text-xs text-[#0A3D3B] dark:text-[#D7F1EA] bg-[#F5FAFA] dark:bg-[#081F1D] border border-[#CFE4E3] dark:border-[#1B4A46] rounded-2xl p-3.5 leading-relaxed">
                {detailEvent.notes}
              </p>
            )}

            {/* Inline delete confirmation (NO window.confirm) */}
            {confirmDeleteId === detailEvent.id ? (
              <div className="rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/50 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-red-700 dark:text-red-300 text-center">
                  {t("confirm_delete_event", "Supprimer définitivement ce rappel ?")}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="min-h-[42px] rounded-full bg-white dark:bg-[#0E2B28] text-xs font-bold text-[#0A3D3B] dark:text-white border border-[#CFE4E3] dark:border-[#1B4A46]"
                  >
                    {t("common.cancel", "Annuler")}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmDelete(detailEvent.id)}
                    className="min-h-[42px] rounded-full bg-red-600 text-white text-xs font-extrabold"
                  >
                    {t("common.delete", "Supprimer")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(detailEvent.id)}
                  aria-label={t("common.delete", "Supprimer")}
                  className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0 border border-red-200/70 dark:border-red-900/50"
                >
                  <Trash2 size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ev = detailEvent;
                    setDetailEvent(null);
                    setAlertEvent(ev);
                  }}
                  className="flex-1 min-h-[48px] rounded-full bg-[#0E7673] dark:bg-[#8CE043] text-white dark:text-[#062625] font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition active:scale-95"
                >
                  <span>{t("reminders_ui.take_now", "Prendre maintenant")}</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* FULL-SCREEN "TAKE NOW" REMINDER ALERT matching reference vibrant green card */}
      {alertEvent && (
        <div className="fixed inset-0 z-[60] bg-gradient-to-b from-[#7DD62B] to-[#38B794] flex flex-col justify-between px-6 py-10 text-white">
          <div className="flex items-center justify-between max-w-md w-full mx-auto">
            <div className="text-xs font-extrabold flex items-center gap-3 tabular-nums">
              {alertEvent.dosage && <span>{alertEvent.dosage}</span>}
              {alertEvent.type !== "appointment" && (
                <span>{mealLabel(alertEvent.mealTiming)}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAlertEvent(null)}
              aria-label={t("common.close", "Fermer")}
              className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center text-center max-w-md w-full mx-auto space-y-6">
            {/* Dashed oval capsule centerpiece matching reference */}
            <div className="w-56 h-56 rounded-full border-2 border-dashed border-white/50 flex items-center justify-center bg-white/10">
              <PillGlyph
                shape={alertEvent.pillShape || "capsule"}
                color="#E7FFBE"
                secondary="rgba(255,255,255,0.45)"
                size={112}
              />
            </div>

            <div className="space-y-2">
              <p className="text-5xl sm:text-6xl font-black tracking-tight tabular-nums leading-none">
                {alertEvent.time}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold">
                {alertEvent.title}
              </h2>
              <p className="text-xs sm:text-sm text-white/90 max-w-xs mx-auto leading-relaxed">
                {alertEvent.notes ||
                  t(
                    "reminders_ui.alert_default_msg",
                    "Il est l'heure de votre prise. Prenez votre médicament avec un verre d'eau."
                  )}
              </p>
            </div>
          </div>

          <div className="max-w-md w-full mx-auto">
            <button
              type="button"
              onClick={async () => {
                if (!alertEvent.completed) {
                  await toggleEventStatus(alertEvent);
                }
                setAlertEvent(null);
              }}
              className="w-full min-h-[56px] rounded-full bg-white text-[#0A3D3B] font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl transition active:scale-[0.98]"
            >
              <span>
                {alertEvent.completed
                  ? t("common.done", "Terminé")
                  : t("reminders_ui.confirm_take_now", "Oui, je le prends maintenant")}
              </span>
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

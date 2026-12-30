import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router-dom";
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  auth,
  googleProvider,
  db,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  collection,
  addDoc,
} from "../../lib/firebase";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../components/AuthProvider";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User as UserIcon,
} from "lucide-react";
import { sendEmail } from "../../lib/email";
import { DarkModeToggle } from "../../components/DarkModeToggle";
import { PharmAplyLogo } from "../../components/common/PharmAplyLogo";

import onboardingDoctor from "../../assets/images/onboarding_doctor_1797869984880.jpg";
import onboardingPills from "../../assets/images/onboarding_pills_figma_1797878284948.jpg";
import onboardingDelivery from "../../assets/images/onboarding_delivery_african_1797878283258.jpg";

const ONBOARDING_SLIDES = [
  {
    id: 1,
    image: onboardingDoctor,
    bg: "#FFFFFF",
    titleKey: "onboarding.slide_1_title",
    titleFallback: "Votre santé,\nnotre priorité",
    subtitleKey: "onboarding.slide_1_subtitle",
    subtitleFallback: "Des pharmacies de confiance à portée de main, partout au Cameroun.",
    lightHeader: true,
  },
  {
    id: 2,
    image: onboardingPills,
    bg: "#8FC9E2",
    titleKey: "onboarding.slide_2_title",
    titleFallback: "Des médicaments\ncertifiés",
    subtitleKey: "onboarding.slide_2_subtitle",
    subtitleFallback: "Recherchez un produit, comparez la disponibilité et réservez en un clic.",
    lightHeader: false,
  },
  {
    id: 3,
    image: onboardingDelivery,
    bg: "#A4D3EA",
    titleKey: "onboarding.slide_3_title",
    titleFallback: "La livraison\njusqu'à vous",
    subtitleKey: "onboarding.slide_3_subtitle",
    subtitleFallback: "Retrait rapide en officine ou livraison suivie directement chez vous.",
    lightHeader: false,
  },
];

export function Onboarding() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { user, role, loading: authLoading, refreshUser } = useAuth();
  const [step, setStep] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [selectedRole, setSelectedRole] = useState<string>("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Preload all compressed onboarding images immediately so swiping feels instant
  useEffect(() => {
    ONBOARDING_SLIDES.forEach((slide) => {
      const img = new Image();
      img.decoding = "async";
      img.src = slide.image;
    });
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      if (role === "admin") navigate("/admin");
      else if (role === "pharmacy") navigate("/pharmacist");
      else if (role === "freelance_pharmacist") navigate("/freelance");
      else if (role === "driver") navigate("/delivery");
      else if (role === "patient") navigate("/patient");
    }
  }, [user, role, authLoading, navigate]);

  useEffect(() => {
    if (step === 0 && !authLoading && (!user || !role)) {
      const timer = setTimeout(() => {
        setStep(1);
      }, 1800);
      return () => clearTimeout(timer);
    }
  }, [step, authLoading, user, role]);

  const handleNext = () => {
    setSlideDirection(1);
    if (step < 5) setStep(step + 1);
  };

  const handlePrevSlide = () => {
    setSlideDirection(-1);
    if (step > 2) setStep(step - 1);
  };

  const handleSkip = () => {
    setStep(5);
  };

  const handleRoleSelection = (chosenRole: string) => {
    setSelectedRole(chosenRole);
    setErrorText("");
    setStep(6);
  };

  const handleGoogleAuth = async () => {
    setLoading(true);
    setErrorText("");
    try {
      await signInWithPopup(auth, googleProvider);
      toast.success(t("onboarding.google_redirect", "Redirection vers Google..."));
    } catch (error: any) {
      console.error("Google sign-in error:", error);
      const msg = error?.message || t("onboarding.google_error", "Connexion Google impossible.");
      toast.error(msg);
      setErrorText(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authMode === "signup" && selectedRole === "pharmacy") {
      navigate("/pharmacist-registration");
      return;
    }
    if (authMode === "signup" && selectedRole === "freelance_pharmacist") {
      navigate("/freelance-registration");
      return;
    }
    if (authMode === "signup" && selectedRole === "driver") {
      navigate("/driver-registration");
      return;
    }
    if (authMode === "signup" && password !== confirmPassword) {
      const msg = t("onboarding.passwords_mismatch", "Les mots de passe ne correspondent pas.");
      setErrorText(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);
    setErrorText("");

    try {
      const normalizedEmail = email.trim().toLowerCase();
      let result;
      let finalRole = selectedRole || "patient";

      if (authMode === "signup") {
        result = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
        const userDocRef = doc(db, "users", result.user.uid);

        const userData: Record<string, any> = {
          uid: result.user.uid,
          email: normalizedEmail,
          name: name.trim() || normalizedEmail.split("@")[0],
          role: finalRole,
          createdAt: serverTimestamp(),
        };

        if (finalRole === "driver") {
          userData.status = "pending_verification";
        }

        if (result.requiresEmailConfirmation) {
          try {
            await setDoc(userDocRef, userData);
          } catch (confirmWriteErr) {
            console.warn("Deferred profile write until email confirmation:", confirmWriteErr);
          }
          toast.success(
            t(
              "auth_security.confirm_email_before_login",
              "Compte créé ! Vérifiez votre boîte e-mail pour confirmer votre adresse, puis connectez-vous."
            )
          );
          setAuthMode("login");
          setPassword("");
          setConfirmPassword("");
          setLoading(false);
          return;
        }

        const existingSnap = await getDoc(userDocRef);
        if (existingSnap.exists()) {
          await signOut(auth);
          const msg = t(
            "auth_security.email_already_exists",
            "Cette adresse e-mail possède déjà un compte PharmAply. Veuillez utiliser une autre adresse e-mail ou vous connecter avec votre compte existant."
          );
          setErrorText(msg);
          toast.error(msg);
          setLoading(false);
          return;
        }

        await setDoc(userDocRef, userData);

        await sendEmail({
          to: normalizedEmail,
          subject: t("onboarding.welcome_email_subject", "Bienvenue sur PharmAply — Vérifiez votre e-mail"),
          html: `<h1>${t("common.hello", "Bonjour")} ${name.trim() || t("common.client", "Client")} — PharmAply</h1><p><strong>${normalizedEmail}</strong></p>`,
        });

        try {
          await addDoc(collection(db, "notifications"), {
            userId: result.user.uid,
            type: "welcome",
            title: t("onboarding.welcome_notif_title", "Bienvenue sur PharmAply !"),
            message: t("onboarding.welcome_notif_msg", "Recherchez, commandez et recevez vos médicaments en trois clics."),
            isRead: false,
            createdAt: serverTimestamp(),
          });
        } catch (notifErr) {
          console.warn("Could not send welcome notification", notifErr);
        }

        await refreshUser();
        toast.success(t("onboarding.account_created", "Compte créé avec succès !"));
      } else {
        result = await signInWithEmailAndPassword(auth, normalizedEmail, password);
        const userDocRef = doc(db, "users", result.user.uid);
        const userDoc = await getDoc(userDocRef);

        if (!userDoc.exists()) {
          await signOut(auth);
          const msg = t("onboarding.account_not_found", "Compte introuvable.");
          toast.error(msg);
          setErrorText(msg);
          setLoading(false);
          return;
        }
        const dbRole = userDoc.data()?.role;
        finalRole = dbRole;
        if (!finalRole) {
          await signOut(auth);
          const msg = t("onboarding.account_not_found", "Compte introuvable.");
          toast.error(msg);
          setErrorText(msg);
          setLoading(false);
          return;
        }
        if (selectedRole && finalRole !== selectedRole && finalRole !== "admin") {
          await signOut(auth);
          const msg = t("onboarding.role_mismatch", "Ce compte ne correspond pas à ce profil.");
          toast.error(msg);
          setErrorText(msg);
          setLoading(false);
          return;
        }
        await refreshUser();
        toast.success(t("onboarding.login_success", "Connexion réussie !"));
      }

      if (finalRole === "admin") navigate("/admin", { replace: true });
      else if (finalRole === "pharmacy") navigate("/pharmacist", { replace: true });
      else if (finalRole === "freelance_pharmacist") navigate("/freelance", { replace: true });
      else if (finalRole === "driver") navigate("/delivery", { replace: true });
      else navigate("/patient", { replace: true });
    } catch (error: any) {
      console.error(error);
      let errMsg = error.message || t("onboarding.auth_failed", "Échec de l'authentification.");
      if (error.code === "auth/email-already-in-use" || errMsg.includes("email-already-in-use")) {
        errMsg = t("onboarding.email_in_use", "Cette adresse e-mail est déjà utilisée. Connectez-vous.");
      } else if (error.code === "auth/network-request-failed" || errMsg.includes("network-request-failed")) {
        errMsg = t("onboarding.network_error", "Erreur réseau. Vérifiez votre connexion ou ouvrez l'application dans un nouvel onglet.");
      }
      toast.error(errMsg);
      setErrorText(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const activeSlide = step >= 2 && step < 5 ? step - 2 : 0;
  const currentSlide = ONBOARDING_SLIDES[activeSlide];

  return (
    <div className="flex-1 relative bg-[#0E7673] dark:bg-[#062625] overflow-hidden flex flex-col h-full">
      {/* Dark Mode Toggle */}
      <div className="absolute top-4 right-4 z-50">
        <DarkModeToggle className="shadow-sm border border-[#CFE4E3]/40 dark:border-[#0E7673]/50" />
      </div>

      <AnimatePresence mode="wait">
        {/* Splash Screen */}
        {step === 0 && (
          <motion.div
            key="splash"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex flex-col items-center justify-center bg-[#0E7673] z-50 text-white px-6"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.45 }}
            >
              <PharmAplyLogo variant="vertical" tone="white" showTagline size={175} />
            </motion.div>
          </motion.div>
        )}

        {/* Language Selection Screen */}
        {step === 1 && (
          <motion.div
            key="lang-select"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex flex-col items-center justify-center bg-white dark:bg-[#062625] z-40 p-6"
          >
            <div className="mb-8">
              <PharmAplyLogo variant="vertical" tone="color" showTagline size={145} />
            </div>

            <h2 className="text-2xl font-bold text-[#0E7673] dark:text-[#E7F1F1] mb-2 text-center">
              {t("onboarding.choose_language", "Choisissez votre langue")}
            </h2>
            <p className="text-[#5C807F] dark:text-[#9FC8C7] text-sm mb-8 text-center max-w-xs leading-relaxed">
              {t("onboarding.select_your_preferred_language", "Sélectionnez votre langue pour commencer.")}
            </p>

            <div className="w-full max-w-sm space-y-3">
              {[
                { code: "fr", flag: "🇫🇷", label: t("fran_ais", "Français") },
                { code: "en", flag: "🇺🇸", label: t("english", "English") },
                { code: "ar", flag: "🇦🇪", label: "العربية" },
              ].map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => {
                    i18n.changeLanguage(lang.code);
                    setStep(2);
                  }}
                  className="w-full flex items-center justify-between px-5 py-4 rounded-2xl border border-[#CFE4E3] dark:border-[#145250] transition-all duration-200 bg-[#F5FAFA] dark:bg-[#0A3D3B] hover:border-[#0E7673] hover:bg-[#E7F1F1] dark:hover:bg-[#0E4A47]"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="text-xl">{lang.flag}</span>
                    <span className="font-bold text-[#0A3D3B] dark:text-white text-sm">{lang.label}</span>
                  </div>
                  <div className="w-5 h-5 rounded-full border-2 border-[#9FC8C7] dark:border-[#38B794]/60" />
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {/* Figma Onboarding Slides (Swipeable + curved white bottom wave + pill dots + teal arrow button) */}
        {step >= 2 && step < 5 && (
          <motion.div
            key={`slide-${activeSlide}`}
            initial={{ opacity: 0.4, x: slideDirection * 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0.4, x: slideDirection * -60 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.22}
            onDragEnd={(_, info) => {
              const isRtl = i18n.dir() === "rtl";
              const swipedLeft = info.offset.x < -55 || info.velocity.x < -420;
              const swipedRight = info.offset.x > 55 || info.velocity.x > 420;
              if ((!isRtl && swipedLeft) || (isRtl && swipedRight)) {
                handleNext();
              } else if ((!isRtl && swipedRight) || (isRtl && swipedLeft)) {
                if (step > 2) handlePrevSlide();
              }
            }}
            className="absolute inset-0 z-10 flex flex-col bg-white dark:bg-[#062625] touch-pan-y cursor-grab active:cursor-grabbing select-none"
          >
            {/* Top visual section */}
            <div
              className="relative flex-1 overflow-hidden flex items-center justify-center"
              style={{ backgroundColor: currentSlide.bg }}
            >
              <button
                type="button"
                onClick={handleSkip}
                className={`absolute top-5 left-5 z-20 text-xs font-bold px-3.5 py-1.5 rounded-full transition ${
                  currentSlide.lightHeader
                    ? "bg-[#E7F1F1] text-[#0E7673] hover:bg-[#D7F1EA]"
                    : "bg-white/80 text-[#0A3D3B] backdrop-blur-sm hover:bg-white"
                }`}
              >
                {t("common.skip", "Passer")}
              </button>

              <img
                src={currentSlide.image}
                alt={t(currentSlide.titleKey, currentSlide.titleFallback).replace("\n", " ")}
                loading="eager"
                decoding="async"
                draggable={false}
                className={`w-full h-full pointer-events-none select-none ${
                  activeSlide === 0 ? "object-cover object-top" : "object-cover object-center"
                }`}
              />

              {/* Curved white wave bottom matching Figma Screenshot 1 */}
              <svg
                viewBox="0 0 390 46"
                preserveAspectRatio="none"
                className="absolute -bottom-px left-0 right-0 w-full h-11 block text-white dark:text-[#0A3D3B] pointer-events-none"
              >
                <path
                  d="M0,38 Q195,-14 390,38 L390,46 L0,46 Z"
                  fill="currentColor"
                />
              </svg>
            </div>

            {/* Bottom white content section */}
            <div className="bg-white dark:bg-[#0A3D3B] px-7 pt-2 pb-10 flex flex-col items-center text-center shrink-0">
              {/* Pill Dots */}
              <div className="flex items-center justify-center gap-2 mb-5">
                {ONBOARDING_SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={t("onboarding.go_to_slide", { num: idx + 1, defaultValue: `Aller à l'écran ${idx + 1}` })}
                    onClick={() => {
                      setSlideDirection(idx >= activeSlide ? 1 : -1);
                      setStep(idx + 2);
                    }}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      idx === activeSlide
                        ? "w-6 bg-[#0E7673] dark:bg-[#38B794]"
                        : "w-1.5 bg-[#CFE4E3] dark:bg-[#145250]"
                    }`}
                  />
                ))}
              </div>

              <h2 className="text-[26px] font-bold text-[#0E7673] dark:text-[#E7F1F1] whitespace-pre-line leading-tight mb-2.5">
                {t(currentSlide.titleKey, currentSlide.titleFallback)}
              </h2>
              <p className="text-xs sm:text-sm text-[#5C807F] dark:text-[#9FC8C7] max-w-[270px] leading-relaxed mb-7">
                {t(currentSlide.subtitleKey, currentSlide.subtitleFallback)}
              </p>

              <button
                type="button"
                onClick={handleNext}
                aria-label={t("common.next", "Suivant")}
                className="w-24 h-11 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white flex items-center justify-center shadow-sm active:scale-95 transition"
              >
                <ArrowRight size={20} strokeWidth={2.5} />
              </button>
            </div>
          </motion.div>
        )}

        {/* Role Selection Screen */}
        {step === 5 && (
          <motion.div
            key="role-select"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-[#0E7673] dark:bg-[#062625] z-10 flex flex-col"
          >
            <div className="flex-1 flex flex-col items-center justify-center px-6 pt-10">
              <PharmAplyLogo variant="vertical" tone="white" showTagline size={145} />
            </div>

            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              transition={{ type: "spring", stiffness: 280, damping: 28 }}
              className="bg-white dark:bg-[#0A3D3B] rounded-t-[2.25rem] p-7 pt-8 pb-12 shadow-[0_-20px_50px_rgba(10,61,59,0.22)]"
            >
              {errorText && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-2xl text-center">
                  {errorText}
                </div>
              )}

              <h3 className="text-center font-bold text-[#0E7673] dark:text-[#88D4BF] mb-5 text-sm">
                {t("onboarding.choose_profile", "Choisissez votre profil")}
              </h3>

              <div className="space-y-3 max-w-sm mx-auto">
                <button
                  onClick={() => handleRoleSelection("patient")}
                  disabled={loading}
                  className="w-full py-3.5 bg-[#0E7673] text-white rounded-full font-bold hover:bg-[#0A5A58] transition-all disabled:opacity-70 text-sm shadow-sm active:scale-[0.98]"
                >
                  {t("onboarding.role_patient", "Patient / Client")}
                </button>

                <button
                  onClick={() => handleRoleSelection("pharmacy")}
                  disabled={loading}
                  className="w-full py-3.5 bg-[#38B794] text-[#0A3D3B] rounded-full font-bold hover:bg-[#60C5A9] transition-all disabled:opacity-70 text-sm shadow-sm active:scale-[0.98]"
                >
                  {t("onboarding.role_pharmacy", "Pharmacie (Officine)")}
                </button>

                <button
                  onClick={() => handleRoleSelection("freelance_pharmacist")}
                  disabled={loading}
                  className="w-full py-3.5 bg-[#D7F1EA] dark:bg-[#0E4A47] text-[#0A3D3B] dark:text-white border border-[#38B794]/50 rounded-full font-bold hover:bg-[#C2E9DE] dark:hover:bg-[#145E5A] transition-all disabled:opacity-70 text-sm shadow-sm active:scale-[0.98]"
                >
                  {t("onboarding.role_pharmacist", "Pharmacien (Consultation)")}
                </button>

                <button
                  onClick={() => handleRoleSelection("driver")}
                  disabled={loading}
                  className="w-full py-3.5 bg-white dark:bg-transparent text-[#0E7673] dark:text-[#E7F1F1] border-2 border-[#0E7673] dark:border-[#38B794] rounded-full font-bold hover:bg-[#E7F1F1] dark:hover:bg-[#0E7673]/30 transition-all disabled:opacity-70 text-sm active:scale-[0.98]"
                >
                  {t("onboarding.role_driver", "Livreur")}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Email Login & Sign Up Screen (Figma Screenshot 1 — EMAIL ONLY, no phone auth) */}
        {step === 6 && (
          <motion.div
            key="email-auth"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-white dark:bg-[#062625] z-30 flex flex-col overflow-y-auto"
          >
            {authMode === "signup" ? (
              /* Curved Teal Top Header matching Figma Sign Up frame */
              <div className="relative bg-[#0E7673] pt-10 pb-14 px-6 flex flex-col items-center text-white shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setStep(5);
                    setAuthMode("login");
                  }}
                  aria-label={t("common.back", "Retour")}
                  className="absolute top-6 left-4 p-2 text-white/90 hover:bg-white/15 rounded-full transition"
                >
                  <ArrowLeft size={22} />
                </button>
                <PharmAplyLogo variant="vertical" tone="white" showTagline={false} size={96} />
                <p className="text-xs text-[#D7F1EA] mt-1">{t("onboarding.signup_subtitle", "Créez votre compte avec votre e-mail")}</p>

                <svg
                  viewBox="0 0 390 40"
                  preserveAspectRatio="none"
                  className="absolute -bottom-px left-0 right-0 w-full h-9 block text-white dark:text-[#062625]"
                >
                  <path d="M0,34 Q195,-12 390,34 L390,40 L0,40 Z" fill="currentColor" />
                </svg>
              </div>
            ) : (
              /* Clean Minimal Login Header matching Figma Sign In frame */
              <div className="px-6 pt-10 pb-6 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setStep(5);
                    setAuthMode("login");
                  }}
                  aria-label={t("common.back", "Retour")}
                  className="p-2 -ml-2 mb-5 text-[#0E7673] dark:text-[#E7F1F1] hover:bg-[#E7F1F1] dark:hover:bg-[#0A3D3B] rounded-full transition inline-flex"
                >
                  <ArrowLeft size={22} />
                </button>
                <h1 className="text-[28px] font-bold text-[#0E7673] dark:text-[#E7F1F1] leading-tight">
                  {t("onboarding.welcome_title_line1", "Bienvenue sur")}
                  <br />
                  {t("onboarding.welcome_title_line2", "PharmAply")}
                </h1>
                <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mt-1.5">
                  {t("onboarding.login_subtitle", "Connectez-vous avec votre adresse e-mail.")}
                </p>
              </div>
            )}

            <div className="px-6 pb-8 flex-1 flex flex-col max-w-md w-full mx-auto">
              {errorText && (
                <div className="mb-4 p-3.5 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-xs rounded-2xl text-center">
                  {errorText}
                </div>
              )}

              <form onSubmit={handleEmailAuth} className="space-y-4">
                {authMode === "signup" && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5 ml-1">
                      {t("onboarding.full_name", "Nom complet")}
                    </label>
                    <div className="relative">
                      <UserIcon
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0A3D3B]/60 dark:text-[#9FC8C7]"
                      />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full rounded-2xl pl-11 pr-4 py-3.5 bg-[#F1F4F4] dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white text-sm outline-none border border-transparent focus:border-[#0E7673] focus:bg-white dark:focus:bg-[#0E4A47] transition placeholder-[#6EADAB]"
                        placeholder={t("onboarding.full_name_placeholder", "Votre nom complet")}
                        required
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5 ml-1">
                    {t("onboarding.email_label", "Adresse e-mail")}
                  </label>
                  <div className="relative">
                    <Mail
                      size={16}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0A3D3B]/60 dark:text-[#9FC8C7]"
                    />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-2xl pl-11 pr-4 py-3.5 bg-[#F1F4F4] dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white text-sm outline-none border border-transparent focus:border-[#0E7673] focus:bg-white dark:focus:bg-[#0E4A47] transition placeholder-[#6EADAB]"
                      placeholder={t("onboarding.email_placeholder", "nom@exemple.com")}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5 ml-1">
                    {t("onboarding.password_label", "Mot de passe")}
                  </label>
                  <div className="relative">
                    <Lock
                      size={16}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0A3D3B]/60 dark:text-[#9FC8C7]"
                    />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-2xl pl-11 pr-11 py-3.5 bg-[#F1F4F4] dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white text-sm outline-none border border-transparent focus:border-[#0E7673] focus:bg-white dark:focus:bg-[#0E4A47] transition placeholder-[#6EADAB]"
                      placeholder={t("onboarding.password_placeholder", "Votre mot de passe")}
                      required
                      minLength={6}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? t("common.hide", "Masquer") : t("common.show", "Afficher")}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#0E7673] dark:text-[#38B794] p-1"
                    >
                      {showPassword ? <Eye size={16} /> : <EyeOff size={16} />}
                    </button>
                  </div>
                </div>

                {authMode === "signup" && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5 ml-1">
                      {t("onboarding.confirm_password_label", "Confirmer le mot de passe")}
                    </label>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0A3D3B]/60 dark:text-[#9FC8C7]"
                      />
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-2xl pl-11 pr-11 py-3.5 bg-[#F1F4F4] dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white text-sm outline-none border border-transparent focus:border-[#0E7673] focus:bg-white dark:focus:bg-[#0E4A47] transition placeholder-[#6EADAB]"
                        placeholder={t("onboarding.confirm_password_placeholder", "Confirmez le mot de passe")}
                        required
                        minLength={6}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? t("common.hide", "Masquer") : t("common.show", "Afficher")}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#0E7673] dark:text-[#38B794] p-1"
                      >
                        {showConfirmPassword ? <Eye size={16} /> : <EyeOff size={16} />}
                      </button>
                    </div>
                  </div>
                )}

                {authMode === "signup" && (
                  <label className="flex items-start gap-2.5 pt-1 text-xs text-[#5C807F] dark:text-[#CFE4E3] cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      className="mt-0.5 rounded border-[#9FC8C7] text-[#0E7673] focus:ring-[#0E7673] w-4 h-4 shrink-0"
                    />
                    <span>
                      {t("onboarding.accept_terms_before", "J'accepte le traitement de mes")}{" "}
                      <strong className="text-[#0A3D3B] dark:text-white">
                        {t("onboarding.accept_terms_bold", "données personnelles")}
                      </strong>{" "}
                      {t("onboarding.accept_terms_after", "pour gérer mes commandes.")}
                    </span>
                  </label>
                )}

                {authMode === "login" && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => navigate("/forget-password")}
                      className="text-xs font-bold text-[#0E7673] dark:text-[#38B794] hover:underline transition"
                    >
                      {t("onboarding.forgot_password", "Mot de passe oublié ?")}
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 mt-2 bg-[#0E7673] text-white rounded-full font-bold hover:bg-[#0A5A58] transition shadow-sm disabled:opacity-60 text-sm active:scale-[0.98]"
                >
                  {loading
                    ? t("common.loading", "Chargement...")
                    : authMode === "login"
                    ? t("onboarding.sign_in", "Se connecter")
                    : t("onboarding.sign_up", "S'inscrire")}
                </button>
              </form>

              {/* Social Sign In (Google only — no phone number verification) */}
              {authMode === "login" && (
                <div className="mt-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex-1 h-px bg-[#E7F1F1] dark:bg-[#145250]" />
                    <span className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">{t("onboarding.or_with", "Ou avec")}</span>
                    <div className="flex-1 h-px bg-[#E7F1F1] dark:bg-[#145250]" />
                  </div>
                  <button
                    type="button"
                    onClick={handleGoogleAuth}
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2.5 py-3 rounded-full border border-[#CFE4E3] dark:border-[#145250] bg-white dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white text-sm font-bold hover:bg-[#F5FAFA] dark:hover:bg-[#0E4A47] transition disabled:opacity-60"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    {t("onboarding.continue_google", "Continuer avec Google")}
                  </button>
                </div>
              )}

              <div className="mt-auto pt-8 text-center">
                <p className="text-xs font-medium text-[#5C807F] dark:text-[#9FC8C7]">
                  {authMode === "login"
                    ? t("onboarding.no_account", "Vous n'avez pas de compte ?")
                    : t("onboarding.already_account", "Vous avez déjà un compte ?")}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorText("");
                      if (authMode === "login") {
                        if (selectedRole === "driver") navigate("/driver-registration");
                        else if (selectedRole === "pharmacy") navigate("/pharmacist-registration");
                        else if (selectedRole === "freelance_pharmacist") navigate("/freelance-registration");
                        else setAuthMode("signup");
                      } else {
                        setAuthMode("login");
                      }
                    }}
                    className="ml-1.5 font-bold text-[#0E7673] dark:text-[#38B794] hover:underline focus:outline-none"
                  >
                    {authMode === "login" ? t("onboarding.sign_up", "S'inscrire") : t("onboarding.sign_in", "Se connecter")}
                  </button>
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

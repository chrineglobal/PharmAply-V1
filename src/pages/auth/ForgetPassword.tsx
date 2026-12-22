import React, { useState, useEffect } from "react";
import {
  ArrowLeft,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MailCheck,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { sendPasswordResetEmail, updatePassword, auth, supabase } from "../../lib/firebase";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";

export function ForgetPassword() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  const [countdown, setCountdown] = useState(45);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) {
      setIsRecovery(true);
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsRecovery(true);
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!isSent || countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isSent, countdown]);

  const handleReset = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!email) return;

    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      toast.success(t("forgot_pwd.sent_toast", "E-mail de vérification envoyé !"));
      setIsSent(true);
      setCountdown(45);
    } catch (error: any) {
      toast.error(error.message || t("forgot_pwd.send_error", "Impossible d'envoyer l'e-mail de réinitialisation."));
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      toast.error(t("forgot_pwd.pwd_min_length", "Le mot de passe doit contenir au moins 6 caractères."));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(t("forgot_pwd.pwd_mismatch", "Les mots de passe ne correspondent pas."));
      return;
    }

    setLoading(true);
    try {
      await updatePassword(auth, newPassword);
      toast.success(t("forgot_pwd.pwd_updated", "Mot de passe mis à jour avec succès !"));
      navigate("/");
    } catch (error: any) {
      toast.error(error.message || t("forgot_pwd.pwd_update_error", "Impossible de mettre à jour le mot de passe."));
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const formattedTime = `00 : ${String(countdown).padStart(2, "0")}`;

  return (
    <div className="flex-1 bg-white dark:bg-[#062625] flex flex-col h-full overflow-y-auto">
      {/* Clean Figma top back header */}
      <div className="px-5 pt-10 pb-2 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => (isSent && !isRecovery ? setIsSent(false) : navigate(-1))}
          aria-label={t("forgot_pwd.back", "Retour")}
          className="p-2 -ml-2 text-[#0A3D3B] dark:text-white hover:bg-[#E7F1F1] dark:hover:bg-[#0A3D3B] rounded-full transition"
        >
          <ArrowLeft size={22} />
        </button>
        {isSent && !isRecovery && (
          <span className="text-sm font-bold text-[#0A3D3B] dark:text-white">
            {t("forgot_pwd.email_verification", "Vérification par e-mail")}
          </span>
        )}
        <div className="w-9" />
      </div>

      <div className="px-6 pt-4 pb-10 flex-1 flex flex-col max-w-md w-full mx-auto">
        {isRecovery ? (
          /* New Password Screen (Figma Screenshot 1 frame 7) */
          <div className="flex flex-col flex-1">
            <h1 className="text-[28px] font-bold text-[#0E7673] dark:text-[#E7F1F1] leading-tight mb-2 whitespace-pre-line">
              {t("forgot_pwd.new_password_title", "Nouveau\nmot de passe")}
            </h1>
            <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mb-8 leading-relaxed">
              {t("forgot_pwd.new_password_desc", "Choisissez un nouveau mot de passe sécurisé dont vous vous souviendrez.")}
            </p>

            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5 ml-1">
                  {t("forgot_pwd.new_password_label", "Nouveau mot de passe")}
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0A3D3B]/60 dark:text-[#9FC8C7]"
                  />
                  <input
                    type={showNewPwd ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={t("forgot_pwd.new_password_ph", "Minimum 6 caractères")}
                    required
                    minLength={6}
                    className="w-full pl-11 pr-11 py-3.5 rounded-2xl bg-[#F1F4F4] dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white text-sm placeholder:text-[#6EADAB] border border-transparent focus:border-[#0E7673] focus:bg-white dark:focus:bg-[#0E4A47] outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#0E7673] dark:text-[#38B794] p-1"
                  >
                    {showNewPwd ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5 ml-1">
                  {t("forgot_pwd.confirm_password_label", "Confirmer le mot de passe")}
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-[#0A3D3B]/60 dark:text-[#9FC8C7]"
                  />
                  <input
                    type={showConfirmPwd ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t("forgot_pwd.confirm_password_ph", "Répétez le mot de passe")}
                    required
                    minLength={6}
                    className="w-full pl-11 pr-11 py-3.5 rounded-2xl bg-[#F1F4F4] dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white text-sm placeholder:text-[#6EADAB] border border-transparent focus:border-[#0E7673] focus:bg-white dark:focus:bg-[#0E4A47] outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPwd((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#0E7673] dark:text-[#38B794] p-1"
                  >
                    {showConfirmPwd ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !newPassword || !confirmPassword}
                className="w-full mt-4 bg-[#0E7673] hover:bg-[#0A5A58] text-white rounded-full py-3.5 font-bold text-sm transition disabled:opacity-50 shadow-sm active:scale-[0.98]"
              >
                {loading ? t("forgot_pwd.updating", "Mise à jour...") : t("forgot_pwd.reset_btn", "Réinitialiser le mot de passe")}
              </button>
            </form>
          </div>
        ) : !isSent ? (
          /* Request Email Verification Screen (Figma Screenshot 1 frame 5 — email only) */
          <div className="flex flex-col flex-1">
            <h1 className="text-[28px] font-bold text-[#0E7673] dark:text-[#E7F1F1] leading-tight mb-2 whitespace-pre-line">
              {t("forgot_pwd.forgot_title", "Mot de passe\noublié")}
            </h1>
            <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mb-8 leading-relaxed">
              {t("forgot_pwd.forgot_desc", "Saisissez votre adresse e-mail pour recevoir un lien sécurisé de réinitialisation.")}
            </p>

            <form onSubmit={handleReset} className="space-y-5">
              <div>
                <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5 ml-1">
                  {t("forgot_pwd.email_label", "Adresse e-mail")}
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
                    placeholder={t("forgot_pwd.email_ph", "nom@exemple.com")}
                    required
                    className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-[#F1F4F4] dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white text-sm placeholder:text-[#6EADAB] border border-transparent focus:border-[#0E7673] focus:bg-white dark:focus:bg-[#0E4A47] outline-none transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !email}
                className="w-full bg-[#0E7673] hover:bg-[#0A5A58] text-white rounded-full py-3.5 font-bold text-sm transition disabled:opacity-50 shadow-sm active:scale-[0.98]"
              >
                {loading ? t("forgot_pwd.sending", "Envoi en cours...") : t("forgot_pwd.send_link", "Envoyer le lien par e-mail")}
              </button>
            </form>

            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => navigate("/")}
                className="text-xs font-bold text-[#0E7673] dark:text-[#38B794] hover:underline"
              >
                {t("forgot_pwd.back_to_login", "Retour à la connexion")}
              </button>
            </div>
          </div>
        ) : (
          /* Email Verification Sent Screen (Figma Screenshot 1 frame 6 + Screenshot 2 — email only) */
          <div className="flex flex-col items-center text-center flex-1 pt-6">
            <div className="w-28 h-28 rounded-full bg-[#D7F1EA] dark:bg-[#0E4A47] flex items-center justify-center mb-6">
              <div className="w-16 h-16 rounded-2xl bg-[#0E7673]/12 dark:bg-[#38B794]/15 flex items-center justify-center text-[#0E7673] dark:text-[#38B794]">
                <MailCheck size={38} strokeWidth={1.8} />
              </div>
            </div>

            <h1 className="text-xl font-bold text-[#0A3D3B] dark:text-white mb-2">
              {t("forgot_pwd.check_email_title", "Vérifiez votre e-mail")}
            </h1>
            <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] max-w-[280px] leading-relaxed mb-6">
              {t("forgot_pwd.check_email_desc_1", "Un lien de réinitialisation sécurisé a été envoyé à")}{" "}
              <span className="font-bold text-[#0A3D3B] dark:text-white">{email}</span>.{" "}
              {t("forgot_pwd.check_email_desc_2", "Ouvrez votre boîte de réception (et vos spams) pour continuer.")}
            </p>

            {/* Countdown Timer matching Figma Email Verification screen */}
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#0A3D3B] dark:text-white tabular-nums mb-5 px-4 py-2 rounded-full bg-[#F5FAFA] dark:bg-[#0A3D3B] border border-[#E7F1F1] dark:border-[#145250]">
              <Clock size={15} className="text-[#0E7673] dark:text-[#38B794]" />
              <span>{formattedTime}</span>
            </div>

            <div className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mb-8">
              <p className="mb-1">{t("forgot_pwd.not_received", "Vous n'avez rien reçu ?")}</p>
              <button
                type="button"
                disabled={countdown > 0 || loading}
                onClick={() => handleReset()}
                className="font-bold text-[#0E7673] dark:text-[#38B794] disabled:opacity-40 hover:underline transition"
              >
                {loading ? t("forgot_pwd.resending", "Renvoi...") : t("forgot_pwd.resend_email", "Renvoyer l'e-mail")}
              </button>
            </div>

            <div className="w-full space-y-3 mt-auto">
              <button
                type="button"
                onClick={() => navigate("/")}
                className="w-full bg-[#0E7673] hover:bg-[#0A5A58] text-white rounded-full py-3.5 font-bold text-sm transition shadow-sm active:scale-[0.98]"
              >
                {t("forgot_pwd.back_to_login", "Retour à la connexion")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  User,
  Mail,
  Lock,
  Phone,
  MapPin,
  Stethoscope,
  MessageCircle,
  Video,
  FileText,
  CheckCircle,
  Upload,
} from "lucide-react";
import {
  auth,
  db,
  storage,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  doc,
  setDoc,
  serverTimestamp,
  ref,
  uploadBytesResumable,
  getDownloadURL,
} from "../../lib/firebase";
import { PharmAplyLogo } from "../../components/common/PharmAplyLogo";
import toast from "react-hot-toast";

const SPECIALTIES = [
  "Conseil pharmaceutique général",
  "Pharmacie clinique",
  "Pédiatrie & Nourrissons",
  "Grossesse & Maternité",
  "Maladies chroniques (Diabète / HTA)",
  "Dermocosmétique & Soins",
  "Nutrition & Compléments",
  "Phytothérapie",
];

const LANGUAGES_LIST = ["Français", "English", "Douala", "Ewondo", "Fulfulde"];

export function FreelanceRegistration() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [diplomaFile, setDiplomaFile] = useState<File | null>(null);

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    phone: "",
    city: "",
    specialty: SPECIALTIES[0],
    experienceYears: "3",
    orderLicenseNumber: "",
    bio: "",
    languages: ["Français"],
    messageFee: "1000",
    callFee: "2500",
    videoFee: "4000",
  });

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const toggleLanguage = (lang: string) => {
    setFormData((prev) => {
      const exists = prev.languages.includes(lang);
      const next = exists
        ? prev.languages.filter((l) => l !== lang)
        : [...prev.languages, lang];
      return { ...prev, languages: next.length > 0 ? next : ["Français"] };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      let user;
      try {
        const res = await createUserWithEmailAndPassword(
          auth,
          formData.email.trim(),
          formData.password
        );
        user = res.user;
      } catch (authErr: any) {
        if (
          authErr.code === "auth/email-already-in-use" ||
          authErr.message?.includes("email-already-in-use")
        ) {
          const signInRes = await signInWithEmailAndPassword(
            auth,
            formData.email.trim(),
            formData.password
          );
          user = signInRes.user;
        } else {
          throw authErr;
        }
      }

      let diplomaUrl = "";
      if (diplomaFile) {
        try {
          const storageRef = ref(
            storage,
            `profiles/${user.uid}/diploma_${Date.now()}_${diplomaFile.name}`
          );
          const snap = await uploadBytesResumable(storageRef, diplomaFile);
          diplomaUrl = await getDownloadURL(snap.ref);
        } catch (uploadErr) {
          console.warn("Diploma upload warning:", uploadErr);
        }
      }

      const cleanName = formData.fullName.trim();
      const messageFee = Math.max(0, Number(formData.messageFee) || 0);
      const callFee = Math.max(0, Number(formData.callFee) || 0);
      const videoFee = Math.max(0, Number(formData.videoFee) || 0);

      await setDoc(
        doc(db, "users", user.uid),
        {
          uid: user.uid,
          email: formData.email.trim(),
          name: cleanName,
          fullName: cleanName,
          displayName: cleanName,
          role: "freelance_pharmacist",
          phone: formData.phone.trim(),
          city: formData.city.trim(),
          specialty: formData.specialty,
          experienceYears: Number(formData.experienceYears) || 1,
          orderLicenseNumber: formData.orderLicenseNumber.trim(),
          bio: formData.bio.trim(),
          languages: formData.languages,
          messageFee,
          callFee,
          videoFee,
          consultationFee: messageFee,
          diplomaUrl,
          isOnline: true,
          availabilityStatus: "available",
          supportsMessage: true,
          supportsAudio: true,
          supportsVideo: true,
          verified: Boolean(diplomaUrl || formData.orderLicenseNumber.trim()),
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      toast.success("Compte Pharmacien Freelance créé avec succès !");
      navigate("/freelance");
    } catch (err: any) {
      console.error("Freelance registration error:", err);
      const msg =
        err?.message || "Impossible de créer votre compte pour le moment.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5FAFA] dark:bg-[#062625] flex flex-col overflow-y-auto">
      {/* Header */}
      <div className="relative bg-[#0E7673] text-white px-5 pt-8 pb-12 shrink-0">
        <button
          type="button"
          onClick={() => (step > 1 ? setStep(step - 1) : navigate("/"))}
          aria-label="Retour"
          className="absolute top-6 left-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
        >
          <ArrowLeft size={20} />
        </button>

        <div className="flex flex-col items-center text-center pt-2">
          <PharmAplyLogo variant="vertical" tone="white" showTagline={false} size={72} />
          <h1 className="text-lg font-extrabold mt-2">
            Inscription Pharmacien Freelance
          </h1>
          <p className="text-xs text-[#D7F1EA] mt-1 max-w-xs">
            Consultez les patients à distance par message, appel audio ou vidéo et fixez librement vos tarifs.
          </p>
        </div>

        {/* Stepper pills */}
        <div className="flex items-center justify-center gap-2 mt-5">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-all ${
                step === s
                  ? "w-8 bg-white"
                  : step > s
                  ? "w-5 bg-[#38B794]"
                  : "w-5 bg-white/30"
              }`}
            />
          ))}
        </div>

        <svg
          viewBox="0 0 390 36"
          preserveAspectRatio="none"
          className="absolute -bottom-px left-0 right-0 w-full h-7 text-[#F5FAFA] dark:text-[#062625]"
        >
          <path d="M0,32 Q195,-10 390,32 L390,36 L0,36 Z" fill="currentColor" />
        </svg>
      </div>

      {/* Form container */}
      <form
        onSubmit={handleSubmit}
        className="flex-1 w-full max-w-md mx-auto px-5 py-6 space-y-4"
      >
        {error && (
          <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-xs font-medium text-center">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-3xl p-5 space-y-4 shadow-sm">
            <h2 className="font-extrabold text-sm text-[#0A3D3B] dark:text-white flex items-center gap-2">
              <User size={16} className="text-[#0E7673] dark:text-[#38B794]" />
              <span>1. Vos informations de compte</span>
            </h2>

            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1 ml-1">
                Nom complet *
              </label>
              <div className="relative">
                <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6EADAB]" />
                <input
                  type="text"
                  name="fullName"
                  value={formData.fullName}
                  onChange={handleChange}
                  required
                  placeholder="Ex: Dr. Claire Mbarga"
                  className="w-full rounded-2xl pl-10 pr-4 py-3 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1 ml-1">
                Adresse e-mail *
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6EADAB]" />
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  placeholder="docteur@exemple.com"
                  className="w-full rounded-2xl pl-10 pr-4 py-3 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1 ml-1">
                Mot de passe *
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6EADAB]" />
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  minLength={6}
                  placeholder="Minimum 6 caractères"
                  className="w-full rounded-2xl pl-10 pr-4 py-3 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1 ml-1">
                  Téléphone *
                </label>
                <div className="relative">
                  <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6EADAB]" />
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    required
                    placeholder="+237 6XX XXX XXX"
                    className="w-full rounded-2xl pl-9 pr-3 py-3 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1 ml-1">
                  Ville *
                </label>
                <div className="relative">
                  <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6EADAB]" />
                  <input
                    type="text"
                    name="city"
                    value={formData.city}
                    onChange={handleChange}
                    required
                    placeholder="Douala, Yaoundé..."
                    className="w-full rounded-2xl pl-9 pr-3 py-3 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (
                  !formData.fullName.trim() ||
                  !formData.email.trim() ||
                  formData.password.length < 6 ||
                  !formData.phone.trim() ||
                  !formData.city.trim()
                ) {
                  toast.error("Veuillez remplir tous les champs obligatoires.");
                  return;
                }
                setStep(2);
              }}
              className="w-full py-3.5 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white font-bold text-sm transition shadow-sm"
            >
              Continuer
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-3xl p-5 space-y-4 shadow-sm">
            <h2 className="font-extrabold text-sm text-[#0A3D3B] dark:text-white flex items-center gap-2">
              <Stethoscope size={16} className="text-[#0E7673] dark:text-[#38B794]" />
              <span>2. Profil & Tarifs de consultation</span>
            </h2>

            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1 ml-1">
                Spécialité principale
              </label>
              <select
                name="specialty"
                value={formData.specialty}
                onChange={handleChange}
                className="w-full rounded-2xl px-4 py-3 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
              >
                {SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1 ml-1">
                  Expérience (ans)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  name="experienceYears"
                  value={formData.experienceYears}
                  onChange={handleChange}
                  className="w-full rounded-2xl px-3.5 py-3 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1 ml-1">
                  N° d'Ordre (optionnel)
                </label>
                <input
                  type="text"
                  name="orderLicenseNumber"
                  value={formData.orderLicenseNumber}
                  onChange={handleChange}
                  placeholder="Ex: ONPC-1234"
                  className="w-full rounded-2xl px-3.5 py-3 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5 ml-1">
                Vos tarifs de consultation (XAF)
              </label>
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-2xl bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250]">
                  <div className="flex items-center gap-1 text-[10px] font-bold text-[#0E7673] dark:text-[#38B794] mb-1">
                    <MessageCircle size={12} /> Message
                  </div>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    name="messageFee"
                    value={formData.messageFee}
                    onChange={handleChange}
                    className="w-full bg-transparent text-sm font-extrabold text-[#0A3D3B] dark:text-white outline-none tabular-nums"
                  />
                </div>
                <div className="p-2.5 rounded-2xl bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250]">
                  <div className="flex items-center gap-1 text-[10px] font-bold text-[#0E7673] dark:text-[#38B794] mb-1">
                    <Phone size={12} /> Audio
                  </div>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    name="callFee"
                    value={formData.callFee}
                    onChange={handleChange}
                    className="w-full bg-transparent text-sm font-extrabold text-[#0A3D3B] dark:text-white outline-none tabular-nums"
                  />
                </div>
                <div className="p-2.5 rounded-2xl bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250]">
                  <div className="flex items-center gap-1 text-[10px] font-bold text-[#0E7673] dark:text-[#38B794] mb-1">
                    <Video size={12} /> Vidéo
                  </div>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    name="videoFee"
                    value={formData.videoFee}
                    onChange={handleChange}
                    className="w-full bg-transparent text-sm font-extrabold text-[#0A3D3B] dark:text-white outline-none tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1.5 ml-1">
                Langues parlées
              </label>
              <div className="flex flex-wrap gap-1.5">
                {LANGUAGES_LIST.map((lang) => {
                  const selected = formData.languages.includes(lang);
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => toggleLanguage(lang)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                        selected
                          ? "bg-[#0E7673] text-white"
                          : "bg-[#F5FAFA] dark:bg-[#062625] text-[#5C807F] dark:text-[#9FC8C7] border border-[#CFE4E3] dark:border-[#145250]"
                      }`}
                    >
                      {lang}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#5C807F] dark:text-[#9FC8C7] mb-1 ml-1">
                Présentation / Bio
              </label>
              <textarea
                name="bio"
                rows={3}
                value={formData.bio}
                onChange={handleChange}
                placeholder="Décrivez votre parcours, vos horaires et la façon dont vous accompagnez les patients..."
                className="w-full rounded-2xl p-3.5 bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white outline-none focus:border-[#0E7673] resize-none"
              />
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex-1 py-3.5 rounded-full bg-[#E7F1F1] dark:bg-[#062625] text-[#0E7673] dark:text-[#38B794] font-bold text-sm"
              >
                Retour
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex-1 py-3.5 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white font-bold text-sm transition shadow-sm"
              >
                Continuer
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-3xl p-5 space-y-4 shadow-sm">
            <h2 className="font-extrabold text-sm text-[#0A3D3B] dark:text-white flex items-center gap-2">
              <FileText size={16} className="text-[#0E7673] dark:text-[#38B794]" />
              <span>3. Diplôme & Validation</span>
            </h2>

            <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] leading-relaxed">
              Ajoutez votre diplôme ou votre attestation d'inscription à l'Ordre pour afficher le badge <strong className="text-[#0E7673] dark:text-[#38B794]">Vérifié</strong> auprès des patients (vous pouvez aussi le compléter plus tard dans votre profil).
            </p>

            <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-[#9FC8C7] dark:border-[#145250] bg-[#F5FAFA] dark:bg-[#062625] cursor-pointer hover:border-[#0E7673] transition">
              {diplomaFile ? (
                <>
                  <CheckCircle size={28} className="text-[#38B794]" />
                  <span className="text-xs font-bold text-[#0A3D3B] dark:text-white truncate max-w-full">
                    {diplomaFile.name}
                  </span>
                </>
              ) : (
                <>
                  <Upload size={26} className="text-[#0E7673] dark:text-[#38B794]" />
                  <span className="text-xs font-bold text-[#0A3D3B] dark:text-white">
                    Importer un diplôme / carte pro (optionnel)
                  </span>
                  <span className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
                    PDF, JPG ou PNG
                  </span>
                </>
              )}
              <input
                type="file"
                accept=".pdf,image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) setDiplomaFile(e.target.files[0]);
                }}
              />
            </label>

            {/* Summary */}
            <div className="p-3.5 rounded-2xl bg-[#E7F1F1] dark:bg-[#062625] text-xs space-y-1.5">
              <p className="font-extrabold text-[#0A3D3B] dark:text-white">
                {formData.fullName}
              </p>
              <p className="text-[#5C807F] dark:text-[#9FC8C7]">
                {formData.specialty} • {formData.city}
              </p>
              <div className="flex items-center gap-3 pt-1 font-bold text-[#0E7673] dark:text-[#38B794] tabular-nums">
                <span>Chat : {Number(formData.messageFee || 0).toLocaleString()} XAF</span>
                <span>Audio : {Number(formData.callFee || 0).toLocaleString()} XAF</span>
                <span>Vidéo : {Number(formData.videoFee || 0).toLocaleString()} XAF</span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={loading}
                className="flex-1 py-3.5 rounded-full bg-[#E7F1F1] dark:bg-[#062625] text-[#0E7673] dark:text-[#38B794] font-bold text-sm"
              >
                Retour
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-3.5 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white font-bold text-sm transition shadow-sm disabled:opacity-60"
              >
                {loading ? "Création..." : "Créer mon espace"}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

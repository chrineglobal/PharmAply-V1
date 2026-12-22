import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  HelpCircle, 
  X, 
  Send, 
  MapPin, 
  Navigation, 
  AlertTriangle, 
  ShieldCheck, 
  RotateCcw, 
  ExternalLink,
  ChevronRight,
  RefreshCw,
  Stethoscope,
  Search,
  Headphones,
  Package,
  ScanLine,
} from 'lucide-react';
import { useAuth } from '../AuthProvider';
import { useTranslation } from 'react-i18next';

export interface AssistantAction {
  type: 'consult_pharmacist' | 'search_product' | 'contact_support' | 'open_orders' | 'open_scanner';
  label: string;
  query?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  modelUsed?: string;
  usedMaps?: boolean;
  isQuotaFallback?: boolean;
  isMedicalRedirect?: boolean;
  isError?: boolean;
  retryText?: string;
  actions?: AssistantAction[];
  mapsPlaces?: Array<{
    title?: string;
    uri?: string;
    reviewSnippets?: string[];
  }>;
  groundingChunks?: any[];
}

interface AiPharmacistModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
}

export function AiPharmacistModal({ isOpen, onClose, initialQuery }: AiPharmacistModalProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();

  const quickPrompts = [
    { label: t('ai_support.prompt_order_label', "Comment passer commande ?"), query: t('ai_support.prompt_order_query', "Comment passer et payer ma commande sur l'application ?") },
    { label: t('ai_support.prompt_delivery_label', "Ma livraison tarde"), query: t('ai_support.prompt_delivery_query', "Que faire si ma livraison tarde ou comment suivre ma livraison express ?") },
    { label: t('ai_support.prompt_pharmacist_label', "Trouver un pharmacien en ligne"), query: t('ai_support.prompt_pharmacist_query', "Comment consulter un pharmacien disponible en ligne ?") },
    { label: t('ai_support.prompt_support_label', "Contacter le support client"), query: t('ai_support.prompt_support_query', "J'ai un problème avec l'application, comment contacter le support client ?") },
  ];

  const buildWelcomeMessage = (): ChatMessage => ({
    id: 'welcome-' + Date.now(),
    role: 'model',
    text: t('ai_support.welcome'),
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    actions: [
      { type: 'search_product', label: t('ai_support.action_search', 'Rechercher un médicament'), query: '' },
      { type: 'consult_pharmacist', label: t('ai_support.action_pharmacist', 'Consulter un pharmacien en ligne') },
      { type: 'contact_support', label: t('ai_support.action_support', 'Contacter le support client') },
    ],
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => [buildWelcomeMessage()]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && !userLocation && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        },
        () => {
          setUserLocation({ latitude: 4.0511, longitude: 9.7679 });
        },
        { timeout: 6000 }
      );
    }
  }, [isOpen, userLocation]);

  useEffect(() => {
    if (isOpen && initialQuery && initialQuery.trim().length > 0) {
      sendMessage(initialQuery);
    }
  }, [isOpen, initialQuery]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isLoading]);

  const handleActionClick = (action: AssistantAction) => {
    onClose();
    if (action.type === 'consult_pharmacist') {
      navigate('/patient/consult');
    } else if (action.type === 'search_product') {
      const q = action.query ? `?q=${encodeURIComponent(action.query)}` : '';
      navigate(`/patient/search${q}`);
    } else if (action.type === 'open_orders') {
      navigate('/patient/orders');
    } else if (action.type === 'open_scanner') {
      navigate('/patient/prescription-upload');
    } else if (action.type === 'contact_support') {
      if (user?.uid) {
        navigate(`/patient/messages/support_${user.uid}`);
      } else {
        navigate('/patient/messages');
      }
    }
  };

  const handleClearHistory = () => {
    setMessages([buildWelcomeMessage()]);
  };

  const sendMessage = async (overrideText?: string) => {
    const textToSend = overrideText || input;
    if (!textToSend || !textToSend.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: 'msg-' + Date.now(),
      role: 'user',
      text: textToSend.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages.map(m => ({
            role: m.role,
            content: m.text
          })),
          userLocation: userLocation || { latitude: 4.0511, longitude: 9.7679 },
          language: i18n.language || 'fr',
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || t('errors.generic', "Une erreur est survenue."));
      }

      const botMsg: ChatMessage = {
        id: 'resp-' + Date.now(),
        role: 'model',
        text: data.text || t('errors.generic'),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        usedMaps: data.usedMaps,
        isQuotaFallback: data.isQuotaFallback,
        isMedicalRedirect: data.isMedicalRedirect,
        actions: Array.isArray(data.actions) ? data.actions : [],
        mapsPlaces: data.mapsPlaces || [],
        groundingChunks: data.groundingChunks || []
      };

      setMessages(prev => [...prev, botMsg]);
    } catch (err: any) {
      console.error('Support AI error:', err);
      const errorMsg: ChatMessage = {
        id: 'err-' + Date.now(),
        role: 'model',
        text: t('ai_support.error_text'),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: true,
        retryText: textToSend,
        actions: [
          { type: 'contact_support', label: t('ai_support.action_support', 'Contacter le support client') },
          { type: 'consult_pharmacist', label: t('ai_support.action_pharmacist', 'Consulter un pharmacien en ligne') },
        ],
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendMessage();
    }
  };

  const renderActionIcon = (type: AssistantAction['type']) => {
    if (type === 'consult_pharmacist') return <Stethoscope className="w-3.5 h-3.5 shrink-0" />;
    if (type === 'search_product') return <Search className="w-3.5 h-3.5 shrink-0" />;
    if (type === 'open_orders') return <Package className="w-3.5 h-3.5 shrink-0" />;
    if (type === 'open_scanner') return <ScanLine className="w-3.5 h-3.5 shrink-0" />;
    return <Headphones className="w-3.5 h-3.5 shrink-0" />;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-[#062625]/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="w-full h-full sm:h-[85vh] sm:max-w-xl bg-white dark:bg-[#062625] sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-[#CFE4E3] dark:border-[#145250]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-support-title"
      >
        {/* Header */}
        <div className="bg-[#0E7673] text-white px-4 py-3.5 sm:px-6 sm:py-4 shrink-0 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center text-[#D7F1EA] ring-2 ring-white/25">
              <HelpCircle className="w-5 h-5 text-[#D7F1EA]" />
            </div>
            <div>
              <h2 id="ai-support-title" className="font-bold text-base sm:text-lg tracking-tight leading-tight">
                {t('ai_support.title', 'Aide & Support PharmAply')}
              </h2>
              <p className="text-xs text-[#D7F1EA] flex items-center gap-1.5 mt-0.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#38B794]" />
                {t('ai_support.subtitle', "Guide d'utilisation & orientation • Zéro conseil médical")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handleClearHistory}
              title={t('ai_support.new_chat', 'Nouvelle conversation')}
              className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/15 transition"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/15 transition"
              aria-label={t('ai_support.close', 'Fermer la fenêtre')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Strict disclaimer sub-bar */}
        <div className="bg-[#EBF8F4] dark:bg-[#0A3D3B] border-b border-[#CFE4E3] dark:border-[#145250] px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] text-[#0A3D3B] dark:text-[#E7F1F1] shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 text-[#0E7673] dark:text-[#38B794] shrink-0" />
            <span className="truncate">
              {t('ai_support.banner_text', "Besoin d'un conseil médical ? Consultez un pharmacien en ligne.")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleActionClick({ type: 'consult_pharmacist', label: t('consult.title', 'Pharmaciens') })}
            className="text-[11px] font-bold text-[#0E7673] dark:text-[#38B794] whitespace-nowrap hover:underline shrink-0"
          >
            {t('ai_support.banner_btn', 'Voir')}
          </button>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#E7F1F1]/40 dark:bg-[#062625]">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div className="flex items-center gap-1.5 mb-1 px-1">
                {msg.role === 'model' ? (
                  <span className="font-bold text-xs text-[#0E7673] dark:text-[#38B794] flex items-center gap-1">
                    <HelpCircle className="w-3 h-3 text-[#38B794]" />
                    {t('ai_support.sender_bot', 'Support PharmAply')}
                  </span>
                ) : (
                  <span className="font-bold text-xs text-[#0A3D3B] dark:text-[#CFE4E3]">
                    {t('ai_support.sender_user', 'Vous')}
                  </span>
                )}
                <span className="text-[10px] text-[#6EADAB]">
                  {msg.timestamp}
                </span>
              </div>

              <div
                className={`max-w-[90%] sm:max-w-[85%] rounded-2xl p-3.5 sm:p-4 shadow-sm text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#0E7673] text-white rounded-tr-none'
                    : msg.isMedicalRedirect
                    ? 'bg-[#F5FAFA] dark:bg-[#0E4A47] text-[#0A3D3B] dark:text-[#E7F1F1] border-2 border-[#0E7673]/50 rounded-tl-none'
                    : msg.isError
                    ? 'bg-[#FFF8EB] dark:bg-amber-950/30 text-[#0A3D3B] dark:text-[#E7F1F1] border border-amber-300 dark:border-amber-800/60 rounded-tl-none'
                    : 'bg-white dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-[#E7F1F1] border border-[#CFE4E3] dark:border-[#145250] rounded-tl-none'
                }`}
              >
                <div className="whitespace-pre-line space-y-1">
                  {msg.text}
                </div>

                {/* Action buttons (Redirect to Freelance Pharmacist, Search, Orders, Support) */}
                {msg.actions && msg.actions.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-[#CFE4E3]/70 dark:border-[#145250] flex flex-wrap gap-2">
                    {msg.actions.map((action, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleActionClick(action)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition active:scale-95 ${
                          action.type === 'consult_pharmacist'
                            ? 'bg-[#0E7673] hover:bg-[#0A5A58] text-white shadow-sm'
                            : 'bg-[#E7F1F1] hover:bg-[#D7F1EA] text-[#0A3D3B] dark:bg-[#062625] dark:hover:bg-[#0E7673]/30 dark:text-[#D7F1EA] border border-[#CFE4E3] dark:border-[#145250]'
                        }`}
                      >
                        {renderActionIcon(action.type)}
                        <span>{action.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {msg.isError && msg.retryText && (
                  <div className="mt-3 pt-2 border-t border-amber-200 dark:border-amber-800/50 flex items-center justify-end">
                    <button
                      onClick={() => sendMessage(msg.retryText)}
                      disabled={isLoading}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white text-xs font-bold shadow-sm transition active:scale-95 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {t('common.retry', 'Réessayer')}
                    </button>
                  </div>
                )}

                {msg.mapsPlaces && msg.mapsPlaces.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-[#CFE4E3] dark:border-[#145250] space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#0E7673] dark:text-[#38B794]">
                      <Navigation className="w-3.5 h-3.5" />
                      {t('ai_support.places_found', { count: msg.mapsPlaces.length, defaultValue: `Lieux trouvés (${msg.mapsPlaces.length})` })}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                      {msg.mapsPlaces.map((place, idx) => (
                        <div
                          key={idx}
                          className="bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-3 flex flex-col justify-between"
                        >
                          <div className="font-bold text-xs text-[#0A3D3B] dark:text-white truncate">
                            {place.title || t('auth.pharmacy', 'Pharmacie')}
                          </div>
                          {place.uri && (
                            <a
                              href={place.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#0E7673] dark:text-[#38B794] hover:underline"
                            >
                              <span>{t('ai_support.open_maps', 'Voir sur Google Maps')}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex flex-col items-start">
              <div className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl rounded-tl-none p-3.5 shadow-sm flex items-center gap-2.5">
                <div className="flex gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#0E7673] animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-2 h-2 rounded-full bg-[#38B794] animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-2 h-2 rounded-full bg-[#6EADAB] animate-bounce" />
                </div>
                <span className="text-xs text-[#0A3D3B] dark:text-[#CFE4E3]">
                  {t('ai_support.loading', 'Recherche de la réponse...')}
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Prompts Bar */}
        <div className="px-3 py-2 bg-white dark:bg-[#0A3D3B] border-t border-[#CFE4E3] dark:border-[#145250] overflow-x-auto no-scrollbar flex items-center gap-1.5 shrink-0">
          {quickPrompts.map((qp, idx) => (
            <button
              key={idx}
              onClick={() => sendMessage(qp.query)}
              disabled={isLoading}
              className="text-xs shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full bg-[#E7F1F1] hover:bg-[#D7F1EA] text-[#0A3D3B] dark:bg-[#062625] dark:hover:bg-[#0E7673]/30 dark:text-[#E7F1F1] border border-[#CFE4E3] dark:border-[#145250] transition font-bold flex items-center gap-1 disabled:opacity-50"
            >
              <span>{qp.label}</span>
              <ChevronRight className="w-3 h-3 text-[#0E7673] dark:text-[#38B794]" />
            </button>
          ))}
        </div>

        {/* Input Bar */}
        <div className="p-3 sm:p-4 bg-white dark:bg-[#0A3D3B] border-t border-[#CFE4E3] dark:border-[#145250] shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('ai_support.placeholder', "Besoin d'aide sur l'application, une commande ou une livraison ?")}
                disabled={isLoading}
                className="w-full pl-4 pr-10 py-3 rounded-full bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-sm text-[#0A3D3B] dark:text-white placeholder:text-[#6EADAB] focus:outline-none focus:ring-2 focus:ring-[#0E7673] transition"
              />
              <MapPin className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6EADAB] pointer-events-none" />
            </div>

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="w-12 h-12 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed shadow-sm transition shrink-0 active:scale-95"
              aria-label={t('common.send', 'Envoyer')}
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
          <p className="text-[10px] text-[#6EADAB] text-center mt-2">
            {t('ai_support.disclaimer', "Cet assistant aide uniquement à utiliser l'application et ne donne aucun conseil pharmaceutique.")}
          </p>
        </div>
      </div>
    </div>
  );
}

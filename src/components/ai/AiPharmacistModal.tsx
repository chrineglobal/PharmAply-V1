import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  HelpCircle, 
  X, 
  Send, 
  Navigation, 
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-6 bg-[#062625]/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full h-full sm:h-[82vh] sm:max-w-lg bg-[#F7FAFA] dark:bg-[#051F1E] sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden border border-[#CFE4E3]/80 dark:border-[#145250]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-support-title"
      >
        {/* Clean, airy header — minimal text */}
        <div className="bg-white dark:bg-[#0A3D3B] px-5 py-4 border-b border-[#E7F1F1] dark:border-[#145250] shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#EBF8F4] dark:bg-[#0E4A47] flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5 text-[#0E7673] dark:text-[#38B794]" />
            </div>
            <div className="min-w-0">
              <h2
                id="ai-support-title"
                className="font-bold text-[15px] text-[#0A3D3B] dark:text-white leading-tight truncate"
              >
                {t('ai_support.title', 'Aide PharmAply')}
              </h2>
              <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] flex items-center gap-1.5 mt-0.5 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-[#38B794] shrink-0" />
                <span className="truncate">
                  {t('ai_support.subtitle_short', 'Assistant application')}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleClearHistory}
              title={t('ai_support.new_chat', 'Nouvelle conversation')}
              aria-label={t('ai_support.new_chat', 'Nouvelle conversation')}
              className="w-9 h-9 rounded-full text-[#5C807F] dark:text-[#9FC8C7] hover:text-[#0E7673] dark:hover:text-white hover:bg-[#E7F1F1] dark:hover:bg-[#145250] flex items-center justify-center transition"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('ai_support.close', 'Fermer la fenêtre')}
              className="w-9 h-9 rounded-full text-[#5C807F] dark:text-[#9FC8C7] hover:text-[#0A3D3B] dark:hover:text-white hover:bg-[#E7F1F1] dark:hover:bg-[#145250] flex items-center justify-center transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Spacious Message Thread */}
        <div className="flex-1 overflow-y-auto px-5 py-6 space-y-5 hide-scrollbar">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[86%] rounded-2xl px-4 py-3.5 text-[13.5px] leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#0E7673] text-white rounded-br-md shadow-xs'
                    : msg.isMedicalRedirect
                    ? 'bg-[#EBF8F4] dark:bg-[#0E4A47] text-[#0A3D3B] dark:text-[#E7F1F1] border border-[#0E7673]/30 rounded-bl-md'
                    : msg.isError
                    ? 'bg-[#FFF8EB] dark:bg-amber-950/30 text-[#0A3D3B] dark:text-[#E7F1F1] border border-amber-200 dark:border-amber-800/60 rounded-bl-md'
                    : 'bg-white dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-[#E7F1F1] border border-[#E7F1F1] dark:border-[#145250] rounded-bl-md shadow-[0_1px_2px_rgba(10,61,59,0.04)]'
                }`}
              >
                <div className="whitespace-pre-line">{msg.text}</div>

                {msg.actions && msg.actions.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {msg.actions.map((action, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleActionClick(action)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition active:scale-95 ${
                          action.type === 'consult_pharmacist'
                            ? 'bg-[#0E7673] hover:bg-[#0A5A58] text-white'
                            : 'bg-[#F5FAFA] hover:bg-[#E7F1F1] text-[#0A3D3B] dark:bg-[#062625] dark:hover:bg-[#0E7673]/30 dark:text-[#D7F1EA] border border-[#CFE4E3] dark:border-[#145250]'
                        }`}
                      >
                        {renderActionIcon(action.type)}
                        <span>{action.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {msg.isError && msg.retryText && (
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => sendMessage(msg.retryText)}
                      disabled={isLoading}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white text-xs font-bold transition active:scale-95 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {t('common.retry', 'Réessayer')}
                    </button>
                  </div>
                )}

                {msg.mapsPlaces && msg.mapsPlaces.length > 0 && (
                  <div className="mt-3.5 pt-3 border-t border-[#E7F1F1] dark:border-[#145250] space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0E7673] dark:text-[#38B794]">
                      <Navigation className="w-3.5 h-3.5" />
                      {t('ai_support.places_found', { count: msg.mapsPlaces.length, defaultValue: `Lieux trouvés (${msg.mapsPlaces.length})` })}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {msg.mapsPlaces.map((place, idx) => (
                        <div
                          key={idx}
                          className="bg-[#F5FAFA] dark:bg-[#062625] border border-[#E7F1F1] dark:border-[#145250] rounded-xl p-2.5 flex flex-col justify-between"
                        >
                          <div className="font-bold text-xs text-[#0A3D3B] dark:text-white truncate">
                            {place.title || t('auth.pharmacy', 'Pharmacie')}
                          </div>
                          {place.uri && (
                            <a
                              href={place.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#0E7673] dark:text-[#38B794] hover:underline"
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

              <span className="text-[10px] text-[#6EADAB] mt-1.5 px-1 tabular-nums">
                {msg.timestamp}
              </span>
            </div>
          ))}

          {isLoading && (
            <div className="flex items-start">
              <div className="bg-white dark:bg-[#0A3D3B] border border-[#E7F1F1] dark:border-[#145250] rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-1.5 shadow-[0_1px_2px_rgba(10,61,59,0.04)]">
                <span className="w-2 h-2 rounded-full bg-[#0E7673] animate-bounce [animation-delay:-0.3s]" />
                <span className="w-2 h-2 rounded-full bg-[#38B794] animate-bounce [animation-delay:-0.15s]" />
                <span className="w-2 h-2 rounded-full bg-[#6EADAB] animate-bounce" />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Light Quick Prompts Row */}
        <div className="px-4 pt-2.5 pb-1 bg-white dark:bg-[#0A3D3B] border-t border-[#E7F1F1] dark:border-[#145250] overflow-x-auto hide-scrollbar flex items-center gap-2 shrink-0">
          {quickPrompts.map((qp, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => sendMessage(qp.query)}
              disabled={isLoading}
              className="text-xs shrink-0 whitespace-nowrap px-3.5 py-2 rounded-full bg-[#F5FAFA] hover:bg-[#E7F1F1] text-[#0A3D3B] dark:bg-[#062625] dark:hover:bg-[#0E7673]/30 dark:text-[#E7F1F1] border border-[#E7F1F1] dark:border-[#145250] transition font-medium flex items-center gap-1 disabled:opacity-50"
            >
              <span>{qp.label}</span>
              <ChevronRight className="w-3 h-3 text-[#6EADAB]" />
            </button>
          ))}
        </div>

        {/* Airy Input Bar */}
        <div className="px-4 pt-2.5 pb-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white dark:bg-[#0A3D3B] shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2.5"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('ai_support.placeholder_short', 'Écrire votre message...')}
              disabled={isLoading}
              className="flex-1 px-4 py-3 rounded-full bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] text-base sm:text-sm text-[#0A3D3B] dark:text-white placeholder:text-[#6EADAB] focus:outline-none focus:border-[#0E7673] focus:ring-2 focus:ring-[#0E7673]/15 transition"
            />

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="w-11 h-11 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed transition shrink-0 active:scale-95"
              aria-label={t('common.send', 'Envoyer')}
            >
              <Send className="w-[18px] h-[18px]" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

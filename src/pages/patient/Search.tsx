import React, { useState, useEffect } from "react";
import { ArrowLeft, ArrowRight, Pill, Clock, X, MapPin, Plus, Search, ShoppingCart, Sparkles } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { collection, query, getDocs, limit, where, addDoc, deleteDoc, doc } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { useTranslation } from "react-i18next";
import { useAuth } from "../../components/AuthProvider";
import { useCart } from "../../components/CartProvider";
import toast from 'react-hot-toast';
import { ProductCard } from '../../components/ProductCard';
import { getCategoryIcon } from '../../lib/icons';
import { StepMedicationSearchModal } from '../../components/patient/StepMedicationSearchModal';
import { ThreeStepBar } from '../../components/patient/ThreeStepBar';
import { formatCurrency } from '../../lib/utils';
import searchMeds3d from '../../assets/images/search_meds_3d_1797869969670.jpg';

// Formule Haversine pour calculer la distance géographique en km
function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 999;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function PatientSearch() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { cartCount, cartTotal, addToCart } = useCart();
  const initialQuery = searchParams.get("q") || "";
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [isStepModalOpen, setIsStepModalOpen] = useState(false);
  const [deduplicatedProducts, setDeduplicatedProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);

  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('recentSearches') || '[]');
    } catch {
      return [];
    }
  });

  const [wishlist, setWishlist] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('wishlist') || '{}');
    } catch {
      return {};
    }
  });

  // Géolocalisation du patient pour le tri par proximité
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
        () => {
          // Coordonnées par défaut (Douala)
          setUserLocation({ lat: 4.0511, lng: 9.7679 });
        },
        { timeout: 8000, enableHighAccuracy: false }
      );
    } else {
      setUserLocation({ lat: 4.0511, lng: 9.7679 });
    }
  }, []);

  useEffect(() => {
    if (initialQuery) {
      saveRecentSearch(initialQuery);
    }
  }, [initialQuery]);

  const saveRecentSearch = (qStr: string) => {
    if (!qStr.trim()) return;
    const updated = [qStr.trim(), ...recentSearches.filter(s => s !== qStr.trim())].slice(0, 5);
    setRecentSearches(updated);
    localStorage.setItem('recentSearches', JSON.stringify(updated));
  };

  const removeRecentSearch = (e: React.MouseEvent, qStr: string) => {
    e.stopPropagation();
    const updated = recentSearches.filter(s => s !== qStr);
    setRecentSearches(updated);
    localStorage.setItem('recentSearches', JSON.stringify(updated));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveRecentSearch(searchQuery);
  };

    const handleHeartClick = async (e: React.MouseEvent, product: any) => {
    e.stopPropagation();
    if (!user) {
      toast(t('login_required', 'Veuillez vous connecter pour ajouter aux favoris'));
      return;
    }
    
    const isWished = wishlist[product.id];
    
    const updatedWishlist = { ...wishlist, [product.id]: !isWished };
    setWishlist(updatedWishlist); // Optimistic UI
    
    try {
      if (isWished) {
        // Find and delete the favorite doc
        const q = query(collection(db, 'favorites'), where('userId', '==', user.uid), where('productId', '==', product.id));
        const snap = await getDocs(q);
        snap.docs.forEach(async (d) => {
          await deleteDoc(doc(db, 'favorites', d.id));
        });
      } else {
        // Add to favorites
        await addDoc(collection(db, 'favorites'), {
          userId: user.uid,
          productId: product.id,
          product: product,
          createdAt: new Date().toISOString()
        });
      }
    } catch (err) {
      console.error('Failed to update favorites', err);
      // Revert optimistic update
      setWishlist({ ...wishlist, [product.id]: isWished });
    }
  };

  useEffect(() => {
    if (!user) return;
    const fetchFavs = async () => {
      try {
        const q = query(collection(db, 'favorites'), where('userId', '==', user.uid));
        const snap = await getDocs(q);
        const favsMap: Record<string, boolean> = {};
        snap.docs.forEach(d => {
          favsMap[d.data().productId] = true;
        });
        setWishlist(favsMap);
      } catch (err) {
        console.error('Error fetching favorites', err);
      }
    };
    fetchFavs();
  }, [user]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        // 1. Récupération des produits et pharmacies actives
        const [snapshotProducts, snapshotPharmacies, snapshotCategories] = await Promise.all([
          getDocs(query(collection(db, 'products'), limit(300))),
          getDocs(query(collection(db, 'pharmacies'), where('status', '==', 'approved'), limit(200))),
          getDocs(query(collection(db, 'ux_categories'), limit(20)))
        ]);

        const rawProducts = snapshotProducts.docs.map(d => ({ id: d.id, ...d.data() }));
        const pharmaciesMap = new Map<string, any>();
        snapshotPharmacies.docs.forEach(docSnap => {
          pharmaciesMap.set(docSnap.id, { id: docSnap.id, ...docSnap.data() });
        });

        setCategories(snapshotCategories.docs.map(d => ({ id: d.id, ...d.data() })));

        // 2. Dédoublonnage & enrichissement de proximité masqué
        // Groupe par clé globale de médicament (productId / globalId / commercial_name)
        const productGroups = new Map<string, any>();

        const patientLat = userLocation?.lat || 4.0511;
        const patientLng = userLocation?.lng || 9.7679;

        rawProducts.forEach((p: any) => {
          // Ne conserver que si stock disponible en pharmacie
          const stock = Number(p.stock ?? 0);
          if (stock <= 0) return;

          const groupKey = (p.productId || p.global_product_id || p.commercial_name || p.name || p.id).trim().toLowerCase();
          const pharmacy = p.pharmacyId ? pharmaciesMap.get(p.pharmacyId) : null;

          const phLat = Number(pharmacy?.latitude || pharmacy?.lat || 4.0511);
          const phLng = Number(pharmacy?.longitude || pharmacy?.lng || 9.7679);
          const distance = calculateDistanceKm(patientLat, patientLng, phLat, phLng);
          const price = parseFloat(p.price) || 0;

          if (!productGroups.has(groupKey)) {
            productGroups.set(groupKey, {
              ...p,
              // Privacy : Nettoyage strict de toute information directe de la pharmacie
              pharmacyId: p.pharmacyId, // conservé en interne pour le panier/checkout
              pharmacyName: undefined,
              pharmacy_name: undefined,
              pharmacyAddress: undefined,
              pharmacyPhone: undefined,
              distance_km: Math.round(distance * 10) / 10,
              min_price: price,
              price: price,
              totalStockAvailable: stock,
            });
          } else {
            const existing = productGroups.get(groupKey);
            // Retenir la distance minimale et le meilleur prix
            if (distance < existing.distance_km) {
              existing.distance_km = Math.round(distance * 10) / 10;
              existing.pharmacyId = p.pharmacyId;
            }
            if (price > 0 && (existing.price === 0 || price < existing.price)) {
              existing.price = price;
              existing.min_price = price;
            }
            existing.totalStockAvailable += stock;
          }
        });

        // Tri initial par proximité géographique
        const deduplicatedList = Array.from(productGroups.values()).sort(
          (a, b) => (a.distance_km || 0) - (b.distance_km || 0)
        );

        setDeduplicatedProducts(deduplicatedList);
      } catch (error) {
        console.error("Fetch error:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [userLocation]);

  const sq = searchQuery.toLowerCase();

  const filteredProducts = deduplicatedProducts.filter(p => 
    (p.name?.toLowerCase() || '').includes(sq) || 
    (p.commercial_name?.toLowerCase() || '').includes(sq) || 
    (p.dci?.toLowerCase() || '').includes(sq) || 
    (p.category?.toLowerCase() || '').includes(sq) ||
    (p.description?.toLowerCase() || '').includes(sq) ||
    (p.scientific_name?.toLowerCase() || '').includes(sq) ||
    (p.active_ingredient?.toLowerCase() || '').includes(sq) ||
    (p.brand?.toLowerCase() || '').includes(sq) ||
    (Array.isArray(p.symptoms) && p.symptoms.some((sym: string) => sym.toLowerCase().includes(sq)))
  );

  return (
    <div className="flex-1 bg-[#F5FAFA] dark:bg-[#062625] flex flex-col h-full overflow-hidden relative">
      {/* Header clair fidèle à Figma Frames 2 & 4 */}
      <div className="bg-white dark:bg-[#0A3D3B] px-4 sm:px-5 pt-10 pb-3.5 shadow-sm z-10 border-b border-[#E7F1F1] dark:border-[#145250] space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label={t('search_page.back', 'Retour')}
            className="w-9 h-9 shrink-0 flex items-center justify-center bg-[#E7F1F1] dark:bg-[#062625] hover:bg-[#D7F1EA] dark:hover:bg-[#0E4A47] rounded-full transition-colors"
          >
            <ArrowLeft size={18} className="text-[#0A3D3B] dark:text-white" />
          </button>
          <h1 className="text-base font-bold text-[#0A3D3B] dark:text-white truncate">
            {t('search_page.title', 'Tous les médicaments')}
          </h1>
          <button
            type="button"
            onClick={() => navigate('/patient/cart')}
            aria-label={t('search_page.cart', 'Panier')}
            className="relative w-9 h-9 shrink-0 flex items-center justify-center bg-[#E7F1F1] dark:bg-[#062625] hover:bg-[#D7F1EA] text-[#0A3D3B] dark:text-white rounded-full transition"
          >
            <ShoppingCart size={17} />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-white dark:border-[#0A3D3B] tabular-nums">
                {cartCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <form className="flex-1 relative flex items-center" onSubmit={handleSearchSubmit}>
            <img
              src={searchMeds3d}
              alt=""
              className="w-9 h-9 rounded-full object-cover absolute left-1.5 pointer-events-none z-10 shadow-sm"
            />
            <input
              type="search"
              enterKeyHint="search"
              inputMode="search"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              placeholder={t('search_page.placeholder', 'Que cherchez-vous ?')}
              className="w-full min-h-[48px] bg-[#EEF6F5] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] py-2.5 pl-12 pr-10 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-[#0E7673]/25 dark:focus:ring-[#38B794]/30 text-[#0A3D3B] dark:text-white placeholder-[#5C807F] dark:placeholder-[#9FC8C7]"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleSearchSubmit(e);
                  (document.activeElement as HTMLElement)?.blur();
                }
              }}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t('search_page.clear', 'Effacer')}
                className="absolute right-3 text-[#5C807F] hover:text-[#0E7673] p-1"
              >
                <X size={16} />
              </button>
            ) : (
              <Search size={17} className="absolute right-3.5 text-[#0A3D3B] dark:text-[#38B794] pointer-events-none" />
            )}
          </form>
          <button 
            type="button"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('open-ai-pharmacist', {
                detail: { query: searchQuery ? `Je cherche ${searchQuery} dans l'application` : undefined }
              }));
            }}
            title={t('search_page.ai_help', 'Aide & Support IA')}
            aria-label={t('search_page.ai_help', 'Aide & Support IA')}
            className="w-11 h-11 shrink-0 flex items-center justify-center bg-[#0E7673] hover:bg-[#0A5A58] text-white rounded-full shadow-sm active:scale-95 transition"
          >
            <Sparkles size={17} />
          </button>
        </div>

        <ThreeStepBar activeStep={1} cartCount={cartCount} variant="compact" />
      </div>

      <div className={`flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5 ${cartCount > 0 ? 'pb-36' : 'pb-24'}`}>
        {/* Raccourci compact recherche groupée par étapes */}
        <button
          type="button"
          onClick={() => setIsStepModalOpen(true)}
          className="w-full bg-[#D7F1EA]/70 dark:bg-[#0E4A47]/70 text-[#0A3D3B] dark:text-[#D7F1EA] px-4 py-3 rounded-2xl hover:bg-[#D7F1EA] transition-all flex items-center justify-between gap-3 border border-[#CFE4E3] dark:border-[#145250] text-left"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin size={16} className="text-[#0E7673] dark:text-[#38B794] shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-xs sm:text-sm truncate">
                {t('search_page.multi_title', 'Recherche multi-produits & Carte des officines')}
              </p>
              <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] truncate">
                {t('search_page.multi_sub', 'Trouver une pharmacie avec tout votre panier en stock')}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[#0E7673] dark:text-[#38B794] flex items-center gap-0.5 shrink-0">
            {t('search_page.open', 'Ouvrir')} <ArrowRight size={13} />
          </span>
        </button>

        {/* Filtres par catégorie */}
        {categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-1">
            {categories.map(cat => (
              <button 
                type="button"
                key={cat.id} 
                onClick={() => setSearchQuery(searchQuery.toLowerCase() === cat.name.toLowerCase() ? '' : cat.name)}
                className={`whitespace-nowrap border px-3.5 py-2 min-h-[38px] rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  searchQuery.toLowerCase() === cat.name.toLowerCase() 
                    ? 'bg-[#0E7673] text-white border-[#0E7673]' 
                    : 'bg-white dark:bg-[#0A3D3B] border-[#CFE4E3] dark:border-[#145250] text-[#0A3D3B] dark:text-[#D7F1EA] hover:bg-[#D7F1EA]/50 dark:hover:bg-[#0E4A47]'
                }`}
              >
                <div className={searchQuery.toLowerCase() === cat.name.toLowerCase() ? 'opacity-100' : 'opacity-80'}>
                  {getCategoryIcon(cat.name, 14, "")}
                </div>
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {!searchQuery && recentSearches.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Clock size={15} className="text-[#5C807F] dark:text-[#9FC8C7]" />
              <h3 className="font-bold text-[#0A3D3B] dark:text-white text-xs uppercase tracking-wider">{t('search_page.recent', 'Recherches récentes')}</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {recentSearches.map((sqStr, idx) => (
                <div key={idx} onClick={() => setSearchQuery(sqStr)} className="inline-flex items-center gap-1.5 py-1.5 px-3 bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-full cursor-pointer text-xs font-medium text-[#0A3D3B] dark:text-[#D7F1EA] hover:border-[#0E7673]">
                  <span>{sqStr}</span>
                  <button type="button" onClick={(e) => removeRecentSearch(e, sqStr)} aria-label={t('search_page.remove', 'Supprimer')} className="text-[#5C807F] hover:text-red-500">
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Liste des produits uniques classés par proximité */}
        {loading ? (
          <p className="text-sm text-[#5C807F] dark:text-[#9FC8C7] text-center py-8">{t('search_page.loading', 'Chargement du catalogue...')}</p>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Pill size={17} className="text-[#0E7673] dark:text-[#38B794]" />
                <h3 className="font-bold text-[#0A3D3B] dark:text-white text-sm sm:text-base">
                  {searchQuery ? t('search_page.results', 'Résultats') : t('search_page.nearby', 'Disponibles près de vous')}
                </h3>
              </div>
              <span className="text-xs font-semibold text-[#5C807F] dark:text-[#9FC8C7] tabular-nums">
                {filteredProducts.length > 1
                  ? t('search_page.refs_other', '{{count}} références', { count: filteredProducts.length })
                  : t('search_page.refs_one', '1 référence')}
              </span>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="text-center py-12 bg-white dark:bg-[#0A3D3B] rounded-2xl border border-[#CFE4E3] dark:border-[#145250] p-6">
                <p className="text-[#0A3D3B] dark:text-white font-semibold mb-1">
                  {t('search_page.no_results', 'Aucun médicament trouvé')}
                </p>
                <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7]">
                  {t('search_page.no_results_desc', 'Essayez un autre mot-clé ou filtrez par catégorie.')}
                </p>
              </div>
            ) : searchQuery.trim().length > 0 ? (
              /* Figma Frame 4 — Résultats en liste horizontale avec bouton + rapide */
              <div className="space-y-2.5">
                {filteredProducts.map(product => (
                  <div
                    key={product.id}
                    onClick={() => navigate(`/patient/product/${product.id}`)}
                    className="bg-white dark:bg-[#0A3D3B] rounded-2xl p-3 border border-[#CFE4E3] dark:border-[#145250] flex items-center gap-3 cursor-pointer hover:border-[#0E7673] transition shadow-sm"
                  >
                    <div className="w-14 h-14 rounded-xl bg-[#F5FAFA] dark:bg-[#062625] border border-[#E7F1F1] dark:border-[#145250] flex items-center justify-center shrink-0 overflow-hidden p-1">
                      {product.image_url || product.imageUrl || product.image ? (
                        <img
                          src={product.image_url || product.imageUrl || product.image}
                          alt={product.commercial_name || product.name}
                          className="w-full h-full object-contain"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        getCategoryIcon(product.category, 24)
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-sm text-[#0A3D3B] dark:text-white truncate">
                        {product.commercial_name || product.name}
                      </h4>
                      <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] truncate">
                        {product.dosage || product.dci || product.category}
                      </p>
                      <p className="font-extrabold text-sm text-[#0E7673] dark:text-[#38B794] tabular-nums mt-0.5">
                        {formatCurrency(product.price || 0)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        addToCart({
                          id: product.id,
                          name: product.commercial_name || product.name,
                          price: Number(product.price) || 0,
                          imageUrl: product.image_url || product.imageUrl || product.image,
                          pharmacyId: product.pharmacyId,
                          is_prescription_required: product.is_prescription_required,
                        }, 1);
                      }}
                      aria-label={t('search_page.add_item', 'Ajouter {{name}}', { name: product.commercial_name || product.name })}
                      className="w-9 h-9 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white flex items-center justify-center shrink-0 active:scale-95 transition"
                    >
                      <Plus size={18} strokeWidth={2.5} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {filteredProducts.map(product => (
                  <ProductCard 
                    key={product.id}
                    product={product} 
                    basePath="/patient/product" 
                    showSaleBadge={false} 
                    showQuickOrder={true}
                    onHeartClick={handleHeartClick}
                    isWishlisted={!!wishlist[product.id]}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Barre panier flottante : passage instantané à l'étape 2 (Commander) */}
      {cartCount > 0 && (
        <div className="absolute bottom-[4.75rem] left-3 right-3 z-30">
          <button
            type="button"
            onClick={() => navigate('/patient/cart')}
            className="w-full min-h-[52px] px-4 py-3 bg-[#0A3D3B] hover:bg-[#0E7673] text-white rounded-2xl shadow-lg flex items-center justify-between gap-3 transition active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-full bg-[#38B794] text-[#0A3D3B] text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                {cartCount}
              </span>
              <span className="text-xs sm:text-sm font-bold truncate">
                {t('search_page.view_cart', 'Voir le panier')} · <span className="tabular-nums">{formatCurrency(cartTotal)}</span>
              </span>
            </div>
            <span className="text-xs font-extrabold flex items-center gap-1 text-[#D7F1EA] shrink-0">
              {t('search_page.order_now', 'Commander')} <ArrowRight size={14} />
            </span>
          </button>
        </div>
      )}

      {/* Multi-Step Medication Search Modal */}
      <StepMedicationSearchModal
        isOpen={isStepModalOpen}
        onClose={() => setIsStepModalOpen(false)}
        initialQuery={searchQuery}
      />
    </div>
  );
}


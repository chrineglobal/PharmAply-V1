import { useState, useEffect } from "react";
import { ArrowLeft, Heart, Star, ShieldAlert, AlertCircle, ShoppingBag, CheckCircle2, ChevronRight, Clock, Info } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { doc, getDoc, collection, getDocs, db, auth, query, where, addDoc, deleteDoc } from '../../lib/firebase';
import { supabase } from '../../lib/supabase';
import { formatCurrency } from '../../lib/utils';
import { useTranslation } from "react-i18next";
import { useAuth } from "../../components/AuthProvider";
import { getCategoryIcon } from "../../lib/icons";
import { useCart } from "../../components/CartProvider";
import { useTheme } from "../../components/ThemeProvider";
import toast from "react-hot-toast";
import { motion, AnimatePresence } from "motion/react";

export function PatientProductDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { addToCart } = useCart();
  const theme = useTheme();
  const primaryColor = theme.primaryColor || '#0E7673';

  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<'details' | 'effects' | 'directions' | 'reviews'>('details');
  const [isWishlist, setIsWishlist] = useState(false);
  const [reviews, setReviews] = useState<any[]>([]);

  useEffect(() => {
    const fetchProduct = async () => {
      if (!id) return;
      try {
        setLoading(true);
        let prodData: any = null;

        // 1. Try fetching from produits_patients first for full master medical catalog
        const { data: ppData } = await supabase.from('produits_patients').select('*').eq('id', id).maybeSingle();
        if (ppData) {
          const rawName = ppData.nom_commercial || ppData.commercial_name || ppData.name || '';
          const rawCat = (ppData.category && ppData.category !== 'Uncategorized')
            ? ppData.category
            : (ppData.categorie_ux || ppData.ux_category || ppData.categorie || 'Douleurs & Fièvre');
          const rawBrand = ppData.brand || ppData.marque || ppData.manufacturer || 'Laboratoire Agréé';

          prodData = {
            id: ppData.id,
            name: rawName,
            commercial_name: rawName,
            nom_commercial: rawName,
            dci: ppData.dci || ppData.description || rawName,
            description: ppData.description || ppData.dci || rawName,
            dosage: ppData.dosage || ppData.forme || ppData.form || '',
            form: ppData.forme || ppData.form || 'Boîte',
            forme: ppData.forme || ppData.form || 'Boîte',
            brand: rawBrand,
            marque: rawBrand,
            category: rawCat,
            category_id: ppData.category_id || ppData.ux_category_id || null,
            is_prescription_required: ppData.is_prescription_required !== undefined ? !!ppData.is_prescription_required : (!!ppData.ordonnance_requise || false),
            ordonnance_requise: ppData.is_prescription_required !== undefined ? !!ppData.is_prescription_required : (!!ppData.ordonnance_requise || false),
            price: ppData.price ? Number(ppData.price) : 2500,
            stock: ppData.stock !== undefined ? Number(ppData.stock) : 25,
            imageUrl: ppData.image_url || ppData.imageUrl || ppData.image || "",
            image_url: ppData.image_url || ppData.imageUrl || ppData.image || "",
            effects: ppData.effects || ppData.effets || '',
            directions: ppData.directions || ppData.mode_emploi || ''
          };
        }

        // 2. If not found in produits_patients, fetch from products table
        if (!prodData) {
          const docRef = doc(db, 'products', id);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data();
            const rawName = data.name || data.commercial_name || data.nom_commercial || '';
            const rawCat = (data.category && data.category !== 'Uncategorized')
              ? data.category
              : (data.categorie_ux || data.ux_category || data.categorie || 'Douleurs & Fièvre');
            prodData = {
              id: docSnap.id,
              ...data,
              name: rawName,
              category: rawCat,
              price: data.price ? Number(data.price) : 2500,
              stock: data.stock !== undefined ? Number(data.stock) : 20
            };
          }
        }

        if (prodData) {
          setProduct(prodData);

          // Check wishlist
          if (auth.currentUser) {
            const wishlistRef = doc(db, 'users', auth.currentUser.uid, 'wishlist', prodData.id);
            const wishlistSnap = await getDoc(wishlistRef);
            setIsWishlist(wishlistSnap.exists());
          }

          // 3. Fetch real reviews from Firestore or Supabase
          try {
            const reviewsQ = collection(db, 'reviews');
            const reviewSnaps = await getDocs(reviewsQ);
            const revs = reviewSnaps.docs
              .map(d => ({ id: d.id, ...d.data() }))
              .filter((r: any) => r.productId === prodData.id || r.product_id === prodData.id);
            setReviews(revs);
          } catch (rErr) {
            console.warn("Reviews load notice:", rErr);
            setReviews([]);
          }
        }
      } catch (error) {
        console.error("Error fetching product details:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [id]);

  const toggleWishlist = async () => {
    if (!user || !product) {
       toast.error(t('login_required', 'Veuillez vous connecter pour ajouter aux favoris'));
       return;
    }
    
    const wasWished = isWishlist;
    setIsWishlist(!isWishlist);
    
    try {
      if (wasWished) {
        // Find and delete the favorite doc
        const q = query(collection(db, 'favorites'), where('userId', '==', user.uid), where('productId', '==', product.id));
        const snap = await getDocs(q);
        snap.docs.forEach(async (d) => {
          await deleteDoc(doc(db, 'favorites', d.id));
        });
        toast(t('removed_wishlist', 'Retiré des favoris'), { icon: '💔' });
      } else {
        // Add to favorites
        await addDoc(collection(db, 'favorites'), {
          userId: user.uid,
          productId: product.id,
          product: product,
          createdAt: new Date().toISOString()
        });
        toast(t('added_wishlist', 'Ajouté aux favoris'), { icon: '❤️' });
      }
    } catch (err) {
      console.error('Failed to update favorites', err);
      setIsWishlist(wasWished); // revert
    }
  };

  const incrementQty = () => {
     setQuantity(q => q + 1);
  };

  const decrementQty = () => setQuantity(q => Math.max(1, q - 1));

  const handleAddToCart = () => {
     if (!product) return;
     addToCart(product, quantity);
  };

  const handleOrderNow = () => {
     if (!product) return;
     navigate(`/patient/checkout/${product.id}`);
  };

  if (loading) {
    return (
      <div className="flex-1 bg-[#F5FAFA] dark:bg-[#062625] flex flex-col items-center justify-center p-8">
        <div 
          className="w-10 h-10 border-4 border-t-transparent rounded-full animate-spin mb-4" 
          style={{ borderColor: primaryColor, borderTopColor: 'transparent' }}
        />
        <p className="text-sm font-medium text-[#5C807F] dark:text-[#9FC8C7]">{t('product_page.loading', 'Chargement de la fiche produit...')}</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex-1 bg-[#F5FAFA] dark:bg-[#062625] flex flex-col items-center justify-center p-8 text-center">
        <AlertCircle size={48} className="text-amber-500 mb-3" />
        <h2 className="text-lg font-bold text-[#0A3D3B] dark:text-white mb-1">{t('product_page.not_found_title', 'Médicament introuvable')}</h2>
        <p className="text-sm text-[#5C807F] dark:text-[#9FC8C7] mb-6">{t('product_page.not_found_desc', "Ce produit n'est plus disponible ou a été déplacé dans le catalogue.")}</p>
        <button
          onClick={() => navigate('/patient/search')}
          className="text-white px-6 py-3 rounded-full font-bold text-sm shadow-sm transition hover:opacity-90 active:scale-95"
          style={{ backgroundColor: primaryColor }}
        >
          {t('product_page.browse_meds', 'Parcourir les médicaments')}
        </button>
      </div>
    );
  }

  const isPrescription = product.is_prescription_required || product.ordonnance_requise;
  const rawDci = product.dci || product.description || product.name;
  const rawCategory = product.category || t('product_page.default_category', "Médicament");
  const rawBrand = product.brand || product.marque || t('product_page.approved_lab', "Laboratoire Agréé");

  const medicalDetails = product.description && product.description !== product.name && product.description.length > 20
    ? product.description
    : `${product.name} (${rawDci}) — ${rawCategory}.`;

  const medicalEffects = product.effects && product.effects.trim() !== ''
    ? product.effects
    : `${t('product_page.dci', 'DCI')}: ${rawDci}.`;

  const medicalDirections = product.directions && product.directions.trim() !== ''
    ? product.directions
    : t('product_page.directions_subtitle', 'Consultez la notice du laboratoire pharmaceutique.');

  return (
    <div className="flex-1 bg-white dark:bg-[#062625] flex flex-col h-full overflow-hidden">
      {/* Header clair fidèle à Figma Frame 5 */}
      <div className="px-5 pt-10 pb-3 z-10 sticky top-0 bg-white/95 dark:bg-[#062625]/95 backdrop-blur-md flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={t('product_page.back', 'Retour')}
          className="w-9 h-9 flex items-center justify-center bg-[#E7F1F1] dark:bg-[#0A3D3B] rounded-full transition hover:bg-[#D7F1EA]"
        >
          <ArrowLeft size={18} className="text-[#0A3D3B] dark:text-white" />
        </button>
        <h1 className="font-bold text-[#0A3D3B] dark:text-white text-base">{t('product_page.title', 'Détail du produit')}</h1>
        <button
          type="button"
          onClick={toggleWishlist}
          aria-label={t('product_page.favorite', 'Favori')}
          className="w-9 h-9 flex items-center justify-center bg-[#E7F1F1] dark:bg-[#0A3D3B] rounded-full transition-transform active:scale-95"
        >
          <Heart size={18} className={isWishlist ? "fill-red-500 text-red-500" : "text-[#5C807F] dark:text-[#9FC8C7]"} />
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto pb-8">
         {/* Clean centered product visual */}
         <div className="flex items-center justify-center px-6 py-6 relative min-h-[190px]">
            {product.imageUrl ? (
               <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="max-h-44 max-w-full object-contain"
                  referrerPolicy="no-referrer"
               />
            ) : (
               <div className="p-8 rounded-3xl bg-[#F5FAFA] dark:bg-[#0A3D3B] flex flex-col items-center text-[#0E7673] dark:text-[#38B794]">
                  {getCategoryIcon(product.category, 64)}
               </div>
            )}
         </div>

         {/* Product Info */}
         <div className="px-5 space-y-4">
            <div>
               <h2 className="text-xl font-bold text-[#0A3D3B] dark:text-white leading-tight">{product.name}</h2>
               <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mt-0.5">
                  {product.dosage ? `${product.dosage} · ` : ''}{product.form || t('product_page.box', 'Boîte')} · {rawBrand}
               </p>

               <div className="flex items-center justify-between mt-3">
                  <span className="text-2xl font-extrabold text-[#0A3D3B] dark:text-white tabular-nums">
                    {formatCurrency(product.price)}
                  </span>
                  <span className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                     isPrescription 
                       ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300" 
                       : "bg-[#D7F1EA] text-[#0E7673] dark:bg-[#0E4A47] dark:text-[#38B794]"
                  }`}>
                     {isPrescription ? t('product_page.rx_required', "Sur ordonnance") : t('product_page.otc', "Sans ordonnance")}
                  </span>
               </div>
            </div>

            {/* Availability strip matching Figma */}
            <div className="bg-[#E7F1F1] dark:bg-[#0A3D3B] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs">
               <span className="flex items-center gap-1.5 font-semibold text-[#0A3D3B] dark:text-white">
                  <CheckCircle2 size={15} className="text-[#0E7673] dark:text-[#38B794]" />
                  {t('product_page.available_in_pharmacy', 'Disponible en officine')}
               </span>
               <span className="flex items-center gap-1 text-[#5C807F] dark:text-[#9FC8C7] font-medium">
                  <Clock size={13} /> {t('product_page.pickup_or_delivery', 'Retrait / Livraison')}
               </span>
            </div>

            {/* À savoir */}
            <div className="space-y-1.5">
               <h3 className="text-sm font-bold text-[#0A3D3B] dark:text-white">{t('product_page.good_to_know', 'À savoir')}</h3>
               <p className="text-xs text-[#5C807F] dark:text-[#D7F1EA] leading-relaxed">
                  {medicalDetails}
               </p>
            </div>

            {/* Amber dosing tip box matching Figma Frame 5 */}
            <div className="bg-[#FDF3D7] dark:bg-amber-950/30 border border-[#F5E0A3] dark:border-amber-900/50 rounded-2xl p-3.5 flex gap-2.5 items-start">
               <Info size={16} className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
               <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  {medicalDirections}
               </p>
            </div>

            {/* Demander conseil à un pharmacien */}
            <button
              type="button"
              onClick={() => navigate('/patient/consult')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#0E7673] dark:text-[#38B794] hover:underline"
            >
              <span>{t('product_page.ask_pharmacist', 'Demander conseil à un pharmacien en ligne')}</span>
              <ChevronRight size={14} />
            </button>

            {isPrescription && (
               <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl p-3.5 flex gap-2.5">
                  <ShieldAlert className="text-amber-600 shrink-0 mt-0.5" size={18} />
                  <p className="text-xs text-amber-900 dark:text-amber-300 leading-relaxed">
                     <strong>{t('product_page.rx_mandatory_title', 'Ordonnance obligatoire :')}</strong> {t('product_page.rx_mandatory_desc', 'vous devrez joindre une prescription valide lors de la commande.')}
                  </p>
               </div>
            )}

            {/* Tabs Médicaux */}
            <div className="pt-2">
               <div className="flex p-1 bg-white dark:bg-[#0A3D3B] rounded-xl shadow-sm border border-[#CFE4E3] dark:border-[#145250]">
                  {[
                     { id: 'details', label: t('product_page.tab_details', 'Indications') },
                     { id: 'effects', label: t('product_page.tab_effects', 'Effets') },
                     { id: 'directions', label: t('product_page.tab_directions', 'Posologie') },
                     { id: 'reviews', label: t('product_page.tab_reviews', 'Avis') }
                  ].map(tab => (
                    <button 
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`flex-1 text-xs font-bold py-2.5 rounded-lg transition-colors ${
                        activeTab === tab.id ? 'bg-[#0E7673] text-white shadow-sm' : 'text-[#5C807F] dark:text-[#9FC8C7] hover:text-[#0A3D3B] dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
               </div>

               <div className="min-h-[120px] mt-4">
                  <AnimatePresence mode="wait">
                     <motion.div
                       key={activeTab}
                       initial={{ opacity: 0, y: 6 }}
                       animate={{ opacity: 1, y: 0 }}
                       exit={{ opacity: 0, y: -6 }}
                       transition={{ duration: 0.15 }}
                     >
                       {activeTab === 'details' && (
                         <div className="bg-white dark:bg-[#0A3D3B] rounded-xl p-4 border border-[#CFE4E3] dark:border-[#145250]">
                            <h5 className="font-bold text-xs uppercase tracking-wider mb-2 text-[#0E7673] dark:text-[#38B794]">
                              {t('product_page.desc_title', 'Description & Indication Thérapeutique')}
                            </h5>
                            <p className="text-xs text-[#0A3D3B]/90 dark:text-[#D7F1EA] leading-relaxed font-medium">
                               {medicalDetails}
                            </p>
                            <div className="mt-3 pt-3 border-t border-[#CFE4E3] dark:border-[#145250] grid grid-cols-2 gap-2 text-[11px]">
                               <div><span className="font-bold text-[#5C807F] dark:text-[#9FC8C7]">{t('product_page.dci', 'DCI')} :</span> <span className="text-[#0A3D3B] dark:text-white font-medium">{rawDci}</span></div>
                               <div><span className="font-bold text-[#5C807F] dark:text-[#9FC8C7]">{t('product_page.manufacturer', 'Fabricant')} :</span> <span className="text-[#0A3D3B] dark:text-white font-medium">{rawBrand}</span></div>
                               <div><span className="font-bold text-[#5C807F] dark:text-[#9FC8C7]">{t('product_page.dosage', 'Dosage')} :</span> <span className="text-[#0A3D3B] dark:text-white font-medium">{product.dosage || t('product_page.standard', 'Standard')}</span></div>
                               <div><span className="font-bold text-[#5C807F] dark:text-[#9FC8C7]">{t('product_page.form', 'Forme')} :</span> <span className="text-[#0A3D3B] dark:text-white font-medium">{product.form || t('product_page.box', 'Boîte')}</span></div>
                            </div>
                         </div>
                       )}

                       {activeTab === 'effects' && (
                         <div className="bg-white dark:bg-[#0A3D3B] rounded-xl p-4 border border-[#CFE4E3] dark:border-[#145250]">
                            <h5 className="font-bold text-xs uppercase tracking-wider mb-2 text-[#0E7673] dark:text-[#38B794]">
                              {t('product_page.effects_title', 'Action & Tolérance Clinique')}
                            </h5>
                            <p className="text-xs text-[#0A3D3B]/90 dark:text-[#D7F1EA] leading-relaxed font-medium">
                               {medicalEffects}
                            </p>
                         </div>
                       )}

                       {activeTab === 'directions' && (
                         <div className="bg-white dark:bg-[#0A3D3B] rounded-xl p-4 border border-[#CFE4E3] dark:border-[#145250] space-y-3">
                            <div className="flex items-center gap-3">
                               <div className="w-9 h-9 rounded-full bg-[#D7F1EA] dark:bg-[#0E4A47] text-[#0E7673] dark:text-[#38B794] flex items-center justify-center shrink-0">
                                  <Info size={18} />
                               </div>
                               <div>
                                  <p className="font-bold text-[#0A3D3B] dark:text-white text-xs">{t('product_page.directions_title', "Conseils d'utilisation & Posologie")}</p>
                                  <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] font-medium">{t('product_page.directions_subtitle', 'Consultez la notice du laboratoire pharmaceutique')}</p>
                               </div>
                            </div>
                            <p className="text-xs text-[#0A3D3B]/90 dark:text-[#D7F1EA] leading-relaxed font-medium">
                               {medicalDirections}
                            </p>
                         </div>
                       )}

                       {activeTab === 'reviews' && (
                         <div className="space-y-3">
                           {reviews.length > 0 ? (
                             reviews.map(rev => (
                               <div key={rev.id} className="bg-white dark:bg-[#0A3D3B] p-3.5 rounded-xl border border-[#CFE4E3] dark:border-[#145250] shadow-sm">
                                  <div className="flex justify-between items-start mb-1.5">
                                    <h5 className="font-bold text-[#0A3D3B] dark:text-white text-xs">{rev.userName || rev.user_name || t('product_page.verified_patient', "Patient vérifié")}</h5>
                                    <div className="flex gap-0.5">
                                      {[1, 2, 3, 4, 5].map(star => (
                                        <Star key={star} size={11} className={star <= (rev.rating || 5) ? "text-amber-500 fill-amber-500" : "text-[#CFE4E3]"} />
                                      ))}
                                    </div>
                                  </div>
                                  <p className="text-xs text-[#5C807F] dark:text-[#D7F1EA] font-medium">{rev.comment}</p>
                                  {rev.date && <p className="text-[10px] text-[#5C807F] dark:text-[#9FC8C7] mt-1.5">{rev.date}</p>}
                               </div>
                             ))
                           ) : (
                             <div className="bg-white dark:bg-[#0A3D3B] p-6 rounded-xl border border-[#CFE4E3] dark:border-[#145250] text-center">
                                <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] font-medium">{t('product_page.no_reviews', 'Aucun avis pour le moment sur ce produit.')}</p>
                             </div>
                           )}
                         </div>
                       )}
                     </motion.div>
                  </AnimatePresence>
               </div>
            </div>
         </div>
      </div>

      {/* Barre d'action fidèle à Figma Frame 5 : stepper – 1 + | Ajouter · Prix */}
      <div className="bg-white dark:bg-[#0A3D3B] border-t border-[#E7F1F1] dark:border-[#145250] p-4 px-5 flex items-center gap-2.5 z-30 shrink-0 shadow-[0_-4px_20px_rgba(10,61,59,0.06)]">
         <div className="flex items-center bg-[#EEF6F5] dark:bg-[#062625] rounded-full px-1.5 py-1 border border-[#CFE4E3] dark:border-[#145250] shrink-0">
            <button
               type="button"
               onClick={decrementQty}
               aria-label={t('product_page.decrease_qty', 'Diminuer la quantité')}
               className="font-bold text-lg w-8 h-8 flex items-center justify-center active:scale-90 transition-transform text-[#0E7673] dark:text-[#38B794]"
            >
               −
            </button>
            <span className="font-bold text-[#0A3D3B] dark:text-white mx-1.5 text-sm tabular-nums min-w-[18px] text-center">{quantity}</span>
            <button
               type="button"
               onClick={incrementQty}
               aria-label={t('product_page.increase_qty', 'Augmenter la quantité')}
               className="font-bold text-lg w-8 h-8 flex items-center justify-center active:scale-90 transition-transform text-[#0E7673] dark:text-[#38B794]"
            >
               +
            </button>
         </div>
         <button
           type="button"
           onClick={handleAddToCart}
           className="flex-1 min-h-[48px] bg-[#0E7673] hover:bg-[#0A5A58] text-white rounded-full font-bold py-3 px-4 transition shadow-sm flex items-center justify-center text-sm active:scale-[0.98] tabular-nums"
         >
            {t('product_page.add_btn', 'Ajouter')} · {formatCurrency(product.price * quantity)}
         </button>
         <button 
           type="button"
           aria-label={t('product_page.order_now', 'Commander maintenant')}
           className="w-12 h-12 shrink-0 bg-[#E7F1F1] dark:bg-[#062625] hover:bg-[#D7F1EA] text-[#0E7673] dark:text-[#38B794] border border-[#CFE4E3] dark:border-[#145250] rounded-full flex items-center justify-center transition active:scale-95"
           onClick={handleOrderNow}
         >
            <ShoppingBag size={18} />
         </button>
      </div>
    </div>
  );
}

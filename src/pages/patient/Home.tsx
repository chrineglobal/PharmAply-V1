import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, ShoppingCart } from "lucide-react";

import { collection, query, limit, getDocs, where, onSnapshot } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { useAuth } from '../../components/AuthProvider';
import { useCart } from '../../components/CartProvider';
import { useTranslation } from "react-i18next";
import { NotificationBell } from "../../components/NotificationBell";
import { SearchHeroBanner, CategoryItem, GeneralProductItem } from '../../components/SearchHeroBanner';
import { StepMedicationSearchModal } from '../../components/patient/StepMedicationSearchModal';
import { sortByDateDesc } from '../../lib/utils';

// Fallback admin categories if not yet created in Firestore
const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: "cat_douleur", name: "Douleur & Fièvre", description: "Paracétamol, anti-inflammatoires" },
  { id: "cat_materiel", name: "Matériel & Diagnostic", description: "Thermomètres, gants, tensiomètres" },
  { id: "cat_premiers_soins", name: "Premiers Soins", description: "Antiseptiques, pansements, compresses" },
  { id: "cat_vitamines", name: "Vitamines & Énergie", description: "Vitamine C, Zinc, Magnésium" },
  { id: "cat_digestion", name: "Digestion & Transit", description: "Antiacides, antispasmodiques" },
  { id: "cat_respiration", name: "Respiration & ORL", description: "Sirops, sprays nasaux, pastilles" },
  { id: "cat_bebe", name: "Maternité & Bébé", description: "Soins nourrissons, laits infantiles" },
  { id: "cat_hygiene", name: "Hygiène & Soins", description: "Gels hydroalcooliques, savons" }
];

const ACTIVE_ORDER_STATUSES = [
  'pending',
  'validated_awaiting_payment',
  'pending_payment',
  'paid',
  'preparing',
  'ready',
  'ready_for_pickup',
  'on_the_way',
  'picked_up',
];

export function PatientHome() {
  const navigate = useNavigate();
  const { user, userData } = useAuth();
  const { cartCount } = useCart();
  const { t } = useTranslation();
  const [exactLocation, setExactLocation] = useState<string>('');
  const [isStepModalOpen, setIsStepModalOpen] = useState(false);
  const [stepInitialQuery, setStepInitialQuery] = useState('');
  const [activeOrder, setActiveOrder] = useState<any | null>(null);
  
  useEffect(() => {
    if (userData?.deliveryAddress || userData?.address) {
       setExactLocation(userData.deliveryAddress || userData.address);
       return;
    }
    
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(async (position) => {
        try {
           const { latitude, longitude } = position.coords;
           const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
           if (!apiKey) return;
           const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${apiKey}`);
           const data = await res.json();
           if (data.status === "OK" && data.results.length > 0) {
             const comps = data.results[0].address_components;
             const route = comps.find((c: any) => c.types.includes('route'))?.long_name;
             const city = comps.find((c: any) => c.types.includes('locality'))?.long_name;
             
             let shortAddr = "";
             if (route && city) shortAddr = route + ", " + city;
             else if (city) shortAddr = city;
             else shortAddr = data.results[0].formatted_address;
             
             setExactLocation(shortAddr);
           }
        } catch (e) {
           console.error(e);
        }
      }, (err) => {
         console.warn("Geoloc err:", err);
      });
    }
  }, [userData]);

  // Listen to latest active order for instant 1-tap access to step 3 (Recevoir / Suivi)
  useEffect(() => {
    if (!user?.uid) {
      setActiveOrder(null);
      return;
    }
    const q = query(collection(db, 'orders'), where('patientId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const allOrders = sortByDateDesc(
          snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
        );
        const ongoing = allOrders.find((o: any) => ACTIVE_ORDER_STATUSES.includes(o.status));
        setActiveOrder(ongoing || null);
      },
      (err) => console.warn("Active order listener notice:", err)
    );
    return () => unsub();
  }, [user?.uid]);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<GeneralProductItem[]>([]);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const [catSnap, uxCatSnap] = await Promise.all([
          getDocs(query(collection(db, 'categories'), limit(20))),
          getDocs(query(collection(db, 'ux_categories'), limit(20)))
        ]);

        const loadedCats: CategoryItem[] = [];
        const seenNames = new Set<string>();

        catSnap.docs.forEach(docSnap => {
          const data = docSnap.data() as any;
          if (data.name && !seenNames.has(data.name.toLowerCase().trim())) {
            seenNames.add(data.name.toLowerCase().trim());
            loadedCats.push({
              id: docSnap.id,
              name: data.name,
              description: data.description,
              imageUrl: data.imageUrl || data.image_url || data.image || data.iconUrl || '',
            });
          }
        });

        uxCatSnap.docs.forEach(docSnap => {
          const data = docSnap.data() as any;
          if (data.name && !seenNames.has(data.name.toLowerCase().trim())) {
            seenNames.add(data.name.toLowerCase().trim());
            loadedCats.push({
              id: docSnap.id,
              name: data.name,
              description: data.description,
              imageUrl: data.imageUrl || data.image_url || data.image || data.iconUrl || '',
            });
          }
        });

        setCategories(loadedCats.length > 0 ? loadedCats : DEFAULT_CATEGORIES);
      } catch (err) {
        console.warn("Using default categories fallback:", err);
        setCategories(DEFAULT_CATEGORIES);
      }
    };

    const fetchAvailablePharmacyProducts = async () => {
      try {
        const [pSnap, pharmSnap] = await Promise.all([
          getDocs(query(collection(db, 'products'), limit(300))),
          getDocs(query(collection(db, 'pharmacies'), where('status', '==', 'approved'), limit(200)))
        ]);

        const approvedPharmacyIds = new Set(pharmSnap.docs.map(d => d.id));

        const rawProducts = pSnap.docs
          .map(docSnap => ({ id: docSnap.id, ...(docSnap.data() as any) }))
          .filter(p => {
            const stock = Number(p.stock ?? 0);
            if (stock <= 0) return false;
            if (p.pharmacyId && approvedPharmacyIds.size > 0 && !approvedPharmacyIds.has(p.pharmacyId)) {
              return false;
            }
            return true;
          });

        const availableGroups = new Map<string, GeneralProductItem>();

        rawProducts.forEach(p => {
          const rawName = (p.name || p.commercial_name || p.nom_commercial || '').trim();
          if (!rawName || rawName.toLowerCase() === 'unnamed product' || rawName.toLowerCase() === 'null') {
            return;
          }

          const groupKey = (p.productId || p.global_product_id || rawName).toLowerCase();
          const price = parseFloat(p.price) || 2500;
          const cat = (p.category && p.category !== 'Uncategorized')
            ? p.category
            : (p.categorie_ux || p.ux_category || p.ux_categories?.name || p.categorie || "Douleurs & Fièvre");

          if (!availableGroups.has(groupKey)) {
            availableGroups.set(groupKey, {
              id: p.id,
              name: rawName,
              commercial_name: rawName,
              dci: p.dci || p.scientific_name || rawName,
              dosage: p.dosage || p.forme || '',
              price: price,
              category: cat,
              pharmacyId: p.pharmacyId || p.pharmacy_id,
              pharmacyName: p.pharmacyName || p.pharmacy_name,
              is_prescription_required: Boolean(p.is_prescription_required || p.ordonnance_requise || p.requires_prescription),
              is_essentiel: Boolean(p.is_essentiel),
              image_url: p.image_url || p.imageUrl || p.image || "",
              description: p.description
            });
          } else {
            const existing = availableGroups.get(groupKey)!;
            if (price > 0 && (existing.price === 0 || price < (existing.price || 0))) {
              existing.price = price;
              existing.id = p.id;
              existing.pharmacyId = p.pharmacyId || p.pharmacy_id || existing.pharmacyId;
            }
            if (!existing.image_url && (p.image_url || p.imageUrl || p.image)) {
              existing.image_url = p.image_url || p.imageUrl || p.image;
            }
          }
        });

        setProducts(Array.from(availableGroups.values()));
      } catch (err) {
        console.error("Error loading products:", err);
        setProducts([]);
      }
    };

    fetchCategories();
    fetchAvailablePharmacyProducts();
  }, []);

  const handleProductClick = (product: GeneralProductItem) => {
    if (product.id) {
      navigate(`/patient/product/${product.id}`);
    } else {
      const q = product.commercial_name || product.name || product.dci;
      navigate(`/patient/search?q=${encodeURIComponent(q || "")}`);
    }
  };

  const handleCategoryClick = (cat: CategoryItem) => {
    navigate(`/patient/search?q=${encodeURIComponent(cat.name)}`);
  };

  return (
    <div className="flex-1 bg-[#F5FAFA] dark:bg-[#062625] flex flex-col relative pb-20 h-full overflow-hidden">
      
      {/* En-tête clair fidèle à Figma : avatar + Bonjour + localisation | panier + notifications */}
      <div className="bg-[#F5FAFA] dark:bg-[#062625] px-4 sm:px-5 pt-10 pb-3 z-20 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={() => navigate('/patient/profile')}
          className="flex items-center gap-3 min-w-0 text-left flex-1 group"
        >
          <div className="w-11 h-11 bg-[#E7F1F1] dark:bg-[#0A3D3B] rounded-full overflow-hidden border-2 border-[#0E7673]/30 dark:border-[#38B794]/50 flex items-center justify-center text-sm text-[#0E7673] dark:text-[#38B794] font-bold uppercase shrink-0">
            {(user?.photoURL || userData?.photoURL || userData?.photoUrl || userData?.avatar_url) ? (
              <img 
                src={user?.photoURL || userData?.photoURL || userData?.photoUrl || userData?.avatar_url} 
                alt={userData?.name || user?.displayName || 'User'} 
                className="w-full h-full object-cover" 
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            ) : (
              (userData?.name || user?.displayName) ? (userData?.name || user?.displayName)[0].toUpperCase() : 'U'
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0A3D3B] dark:text-white truncate leading-tight">
              {t('hello', 'Bonjour')}, {((userData?.name || user?.displayName || t('user', 'Client')).split(' ')[0])}
            </p>
            <div className="flex items-center gap-1 mt-0.5 text-[#5C807F] dark:text-[#9FC8C7]">
              <MapPin size={12} className="text-[#0E7673] dark:text-[#38B794] shrink-0" />
              <span className="text-[11px] font-medium truncate">
                {exactLocation || t('home_delivery', 'Définir ma position')}
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/patient/cart')}
            aria-label={t('cart.title', 'Panier')}
            className="relative w-10 h-10 bg-white dark:bg-[#0A3D3B] hover:bg-[#E7F1F1] dark:hover:bg-[#0E4A47] rounded-full flex items-center justify-center border border-[#CFE4E3] dark:border-[#145250] text-[#0A3D3B] dark:text-white transition-colors shadow-sm"
          >
            <ShoppingCart size={18} />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-[#F5FAFA] dark:border-[#062625] tabular-nums">
                {cartCount}
              </span>
            )}
          </button>

          <NotificationBell className="[&_button]:w-10 [&_button]:h-10 [&_button]:bg-white [&_button]:dark:bg-[#0A3D3B] [&_button]:hover:bg-[#E7F1F1] [&_button]:text-[#0A3D3B] [&_button]:dark:text-white [&_button]:border [&_button]:border-[#CFE4E3] [&_button]:dark:border-[#145250] [&_button]:shadow-sm" />
        </div>
      </div>

      {/* Contenu principal épuré — Figma + Parcours 3 clics */}
      <div className="flex-1 overflow-y-auto hide-scrollbar px-4 sm:px-5 pt-1 pb-4">
        <SearchHeroBanner 
          categories={categories}
          products={products}
          activeOrder={activeOrder}
          cartCount={cartCount}
          onProductClick={handleProductClick}
          onCategoryClick={handleCategoryClick}
          onOpenStepSearch={(q) => {
            setStepInitialQuery(q || '');
            setIsStepModalOpen(true);
          }}
        />
      </div>

      {/* Multi-Step Medication Search & Ordering Modal */}
      <StepMedicationSearchModal
        isOpen={isStepModalOpen}
        onClose={() => setIsStepModalOpen(false)}
        initialQuery={stepInitialQuery}
      />

    </div>
  );
}

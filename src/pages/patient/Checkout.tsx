import React, { useState, useEffect, useRef } from "react";
import { ArrowLeft, UploadCloud, MapPin, ChevronRight, AlertTriangle, CheckCircle, FileText, Loader2, Package, X, Lock, Banknote } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { doc, getDoc, addDoc, collection, serverTimestamp } from '../../lib/firebase';
import { ref, uploadBytesResumable, getDownloadURL } from '../../lib/firebase';
import { db, storage, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../components/AuthProvider';
import { formatCurrency } from '../../lib/utils';
import { useTranslation } from "react-i18next";
import { useCart } from '../../components/CartProvider';
import { useTheme } from '../../components/ThemeProvider';
import { GooglePlacesAddressInput } from '../../components/GooglePlacesAddressInput';
import toast from 'react-hot-toast';

export function PatientCheckout() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const { t } = useTranslation();
  const { items, cartTotal, clearCart } = useCart();
  const theme = useTheme();
  const primaryColor = theme.primaryColor || '#0E7673';
  
  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [prescriptionUrl, setPrescriptionUrl] = useState<string | null>(null);
  const [prescriptionName, setPrescriptionName] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("Fapshi");
  const [selectedChannel, setSelectedChannel] = useState<'mtn' | 'orange' | 'cod'>('orange');
  const [deliveryMethod, setDeliveryMethod] = useState<'delivery' | 'pickup'>('delivery');
  const [processing, setProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [addressLine, setAddressLine] = useState('');
  const [addressLat, setAddressLat] = useState<number | null>(null);
  const [addressLng, setAddressLng] = useState<number | null>(null);
  const [showAddressEditor, setShowAddressEditor] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  // Is this a cart checkout or single product checkout?
  const isCartCheckout = !id;

  const [userData, setUserData] = useState<any>(null);

  useEffect(() => {
    if (user) {
       const fetchUserData = async () => {
          const uDoc = await getDoc(doc(db, 'users', user.uid));
          if (uDoc.exists()) {
             const data = uDoc.data();
             setUserData(data);
             if (data.address) setAddressLine(data.address);
             if (data.lat) setAddressLat(data.lat);
             if (data.lng) setAddressLng(data.lng);
          }
       };
       fetchUserData();
    }
    // Attempt automatic geolocation acquisition if addressLat is null
    if (navigator.geolocation && !addressLat) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setAddressLat(lat);
          setAddressLng(lng);
          
          // Reverse geocoding for auto location
          try {
            const resp = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`, {
              headers: { 'Accept-Language': 'fr,en' }
            });
            if (resp.ok) {
              const geoData = await resp.json();
              if (geoData?.display_name && !addressLine) {
                setAddressLine(geoData.display_name);
              }
            }
          } catch (e) {
            console.warn("Auto reverse geocode notice:", e);
          }
        },
        (err) => console.warn("Checkout auto location unavailable:", err),
        { timeout: 5000, enableHighAccuracy: false }
      );
    }
  }, [user]);

  const handleUseCurrentLocation = () => {
     setIsLocating(true);
     if (navigator.geolocation) {
         navigator.geolocation.getCurrentPosition(
            async (pos) => {
               const lat = pos.coords.latitude;
               const lng = pos.coords.longitude;
               setAddressLat(lat);
               setAddressLng(lng);

               try {
                 const resp = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`, {
                   headers: { 'Accept-Language': 'fr,en' }
                 });
                 if (resp.ok) {
                   const geoData = await resp.json();
                   if (geoData?.display_name) {
                     setAddressLine(geoData.display_name);
                     setIsLocating(false);
                     setShowAddressEditor(false);
                     return;
                   }
                 }
               } catch (e) {
                 console.warn("Reverse geocode notice:", e);
               }

               setAddressLine(`Position GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
               setIsLocating(false);
               setShowAddressEditor(false);
            },
            (err) => {
               setIsLocating(false);
               toast.error(t('checkout_page.gps_error', "Impossible de récupérer votre position GPS. Vérifiez vos autorisations."));
            },
            { enableHighAccuracy: true, timeout: 8000 }
         );
     } else {
         setIsLocating(false);
         toast.error(t('checkout_page.geo_not_supported', "La géolocalisation n'est pas supportée par votre navigateur."));
     }
  };

  useEffect(() => {
    const fetchProduct = async () => {
      if (isCartCheckout) {
         setLoading(false);
         return;
      }
      if (!id) return;
      try {
        const docRef = doc(db, 'products', id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setProduct({ id: docSnap.id, ...docSnap.data() });
        }
      } catch (error) {
         console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchProduct();
  }, [id, isCartCheckout]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0] && user) {
      const file = e.target.files[0];
      setUploading(true);
      try {
        let url = "";
        try {
          const fileRef = ref(storage, `orders/${user.uid}/${Date.now()}_${file.name}`);
          const uploadTask = uploadBytesResumable(fileRef, file);
          url = await new Promise((resolve, reject) => {
            uploadTask.on('state_changed',
              null,
              (error) => reject(error),
              async () => {
                const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
                resolve(downloadUrl);
              }
            );
          });
        } catch (storageErr: any) {
          console.error("Upload failed", storageErr);
          throw storageErr;
        }
        const prescriptionDoc = await addDoc(collection(db, 'prescriptions'), {
           patientId: user.uid,
           fileUrl: url,
           fileName: file.name,
           status: 'pending_review',
           pharmacyId: isCartCheckout ? null : product?.pharmacyId,
           createdAt: serverTimestamp()
        });
        setPrescriptionUrl(url);
        setPrescriptionName(file.name);
      } catch (err: any) {
        console.error("Upload error:", err);
        toast.error(err.message || t('profile_upload_failed', "Échec de l'envoi de l'ordonnance."));
      } finally {
        setUploading(false);
      }
    }
  };

  const handleConfirmOrder = async () => {
    // Determine user or fallback guest user
    const currentUser = user || {
      uid: 'guest_patient',
      displayName: 'Client',
      email: 'client@chrinedigitalagency.com'
    };

    if (isCartCheckout && items.length === 0) {
      toast.error(t('your_cart_is_empty', 'Votre panier est vide.'));
      return;
    }

    if (!isCartCheckout && !product) {
      toast.error(t('product_not_found', 'Produit non trouvé.'));
      return;
    }

    // Prescription validation
    if (requiresPrescription && !prescriptionUrl) {
      toast.error(t('upload_rx_required', 'Veuillez téléverser une ordonnance médicale valide pour valider la commande.'));
      if (fileInputRef.current) {
        fileInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }
    
    if (!paymentMethod) {
      toast.error(t('select_payment_method', 'Veuillez sélectionner un mode de paiement.'));
      return;
    }

    setProcessing(true);
    try {
      let orderData: any;
      const orderTotal = totalItemsPrice + deliveryFee;
      const targetPharmacyId = isCartCheckout 
        ? (items[0]?.pharmacyId || items[0]?.pharmacy_id || 'pharmacy_default')
        : (product.pharmacyId || product.pharmacy_id || 'pharmacy_default');

      let pharmacyDetails: any = {};
      if (targetPharmacyId && targetPharmacyId !== 'pharmacy_default') {
        try {
          const pharmSnap = await getDoc(doc(db, 'pharmacies', targetPharmacyId));
          if (pharmSnap.exists()) {
            const pData = pharmSnap.data();
            pharmacyDetails = {
              pharmacyName: pData.name || pData.pharmacyName || 'Pharmacie',
              pharmacyAddress: pData.address || 'Adresse pharmacie',
              pharmacyPhone: pData.phone || pData.phoneNumber || '',
              pharmacyLat: pData.lat || pData.latitude || 4.0511,
              pharmacyLng: pData.lng || pData.longitude || 9.7679
            };
          }
        } catch (e) {
          console.warn("Could not fetch pharmacy details for order:", e);
        }
      }
      
      if (isCartCheckout) {
        // Multi-pharmacy Splitting: Group items by pharmacyId
        const itemsByPharmacy: Record<string, typeof items> = {};
        items.forEach(item => {
          const pId = item.pharmacyId || (item as any).pharmacy_id || 'pharmacy_default';
          if (!itemsByPharmacy[pId]) itemsByPharmacy[pId] = [];
          itemsByPharmacy[pId].push(item);
        });

        const pharmacyIds = Object.keys(itemsByPharmacy);
        const createdOrders: string[] = [];

        for (const pId of pharmacyIds) {
          const pharmItems = itemsByPharmacy[pId];
          const subtotal = pharmItems.reduce((acc, it) => acc + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0);
          const perPharmDeliveryFee = deliveryMethod === 'delivery' ? 1000 : 0;
          const pharmTotal = subtotal + perPharmDeliveryFee;

          let pharmDetails: any = {};
          if (pId !== 'pharmacy_default') {
            try {
              const pharmSnap = await getDoc(doc(db, 'pharmacies', pId));
              if (pharmSnap.exists()) {
                const pData = pharmSnap.data();
                pharmDetails = {
                  pharmacyName: pData.name || pData.pharmacyName || pharmItems[0]?.pharmacyName || 'Pharmacie',
                  pharmacyAddress: pData.address || 'Adresse pharmacie',
                  pharmacyPhone: pData.phone || pData.phoneNumber || '',
                  pharmacyLat: pData.lat || pData.latitude || 4.0511,
                  pharmacyLng: pData.lng || pData.longitude || 9.7679
                };
              }
            } catch (e) {
              console.warn("Could not fetch pharmacy details for order:", e);
            }
          }

          const singleOrderData = {
            patientId: currentUser.uid,
            patientName: currentUser.displayName || currentUser.email || 'Client',
            patientPhone: currentUser.phone || userData?.phone || '+237600000000',
            pharmacyId: pId,
            ...pharmDetails,
            items: pharmItems.map(i => ({ 
              productId: i.id, 
              name: i.commercial_name || (i as any).nom_commercial || i.name || 'Produit', 
              price: Number(i.price) || 0, 
              quantity: Number(i.quantity) || 1 
            })),
            total: pharmTotal,
            subtotal,
            deliveryFee: perPharmDeliveryFee,
            status: 'pending',
            createdAt: serverTimestamp(),
            deliveryMethod,
            deliveryAddress: deliveryMethod === 'delivery' ? (addressLine || "Livraison à domicile") : null,
            destLat: deliveryMethod === 'delivery' ? (addressLat || 4.0511) : null,
            destLng: deliveryMethod === 'delivery' ? (addressLng || 9.7679) : null,
            paymentMethod,
            hasPrescription: !!prescriptionUrl,
            prescriptionUrl: prescriptionUrl || null,
          };

          let orderId = 'order_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
          try {
            const docRef = await addDoc(collection(db, 'orders'), singleOrderData);
            if (docRef && docRef.id) {
              orderId = docRef.id;
            }
          } catch (dbErr) {
            console.warn("Firestore order insert warning, proceeding with order ID:", dbErr);
          }

          createdOrders.push(orderId);

          // Notification to each pharmacy
          try {
            await addDoc(collection(db, 'notifications'), {
              userId: pId,
              targetRole: 'pharmacist',
              targetUrl: `/pharmacist/order/${orderId}`,
              type: 'new_order',
              title: 'Nouvelle commande reçue',
              message: `Nouvelle commande d'un montant de ${formatCurrency(singleOrderData.total)}`,
              isRead: false,
              relatedId: orderId,
              createdAt: serverTimestamp()
            });
          } catch (notifErr) {
            console.warn("Notification insert warning:", notifErr);
          }
        }
        
        clearCart();

        // Fapshi API payment handling for Cart Checkout
        if (paymentMethod === 'Fapshi') {
           try {
              const fapshiRes = await fetch('/api/payment/initialize', {
                 method: 'POST',
                 headers: {
                    'Content-Type': 'application/json'
                 },
                 body: JSON.stringify({
                    amount: orderTotal,
                    email: currentUser.email || 'client@example.com',
                    externalId: createdOrders[0], // Using the first order ID as the reference
                    redirectUrl: window.location.origin + `/patient/tracking/${createdOrders[0]}`
                 })
              });
              const payData = await fapshiRes.json();
              if (payData && payData.link) {
                 window.location.href = payData.link;
                 return;
              }
           } catch (fapshiErr) {
              console.warn('Fapshi API notice:', fapshiErr);
           }

           // Instant sandbox checkout redirect fallback
           window.location.href = `/patient/fapshi-sandbox-checkout?amount=${orderTotal}&externalId=${createdOrders[0]}&redirectUrl=${encodeURIComponent(window.location.origin + `/patient/tracking/${createdOrders[0]}`)}`;
           return;
        }

        setProcessing(false);
        navigate(`/patient/tracking/${createdOrders[0]}`);
        return;
      } else {
        orderData = {
          patientId: currentUser.uid,
          patientName: currentUser.displayName || currentUser.email || 'Client',
          patientPhone: currentUser.phone || userData?.phone || '+237600000000',
          pharmacyId: targetPharmacyId,
          ...pharmacyDetails,
          items: [{
             productId: product.id,
             name: product.commercial_name || product.nom_commercial || product.name || 'Produit',
             price: Number(product.price) || 0,
             quantity: 1
          }],
          total: orderTotal,
          deliveryFee,
          status: 'pending',
          createdAt: serverTimestamp(),
          deliveryMethod,
          deliveryAddress: deliveryMethod === 'delivery' ? (addressLine || "Livraison à domicile") : null,
          destLat: deliveryMethod === 'delivery' ? (addressLat || 4.0511) : null,
          destLng: deliveryMethod === 'delivery' ? (addressLng || 9.7679) : null,
          paymentMethod,
          hasPrescription: product.needsPrescription || product.is_prescription_required ? !!prescriptionUrl : false,
          prescriptionUrl: prescriptionUrl || null,
        };

        let createdOrderId = 'order_' + Date.now();
        try {
          const docRef = await addDoc(collection(db, 'orders'), orderData);
          if (docRef && docRef.id) {
            createdOrderId = docRef.id;
          }
        } catch (dbErr) {
          console.warn("Firestore single order insert warning:", dbErr);
        }

        // Notification to pharmacy
        try {
          await addDoc(collection(db, 'notifications'), {
            userId: orderData.pharmacyId || 'pharmacy_default',
            targetRole: 'pharmacist',
            targetUrl: `/pharmacist/order/${createdOrderId}`,
            type: 'new_order',
            title: 'Nouvelle commande reçue',
            message: `Nouvelle commande d'un montant de ${formatCurrency(orderData.total)}`,
            isRead: false,
            relatedId: createdOrderId,
            createdAt: serverTimestamp()
          });
        } catch (notifErr) {
          console.warn("Notification insert warning:", notifErr);
        }

        // Fapshi API payment handling
        if (paymentMethod === 'Fapshi') {
           try {
              const fapshiRes = await fetch('/api/payment/initialize', {
                 method: 'POST',
                 headers: {
                    'Content-Type': 'application/json'
                 },
                 body: JSON.stringify({
                    amount: orderData.total,
                    email: currentUser.email || 'client@example.com',
                    externalId: createdOrderId,
                    redirectUrl: window.location.origin + `/patient/tracking/${createdOrderId}`
                 })
              });
              const payData = await fapshiRes.json();
              if (payData && payData.link) {
                 window.location.href = payData.link;
                 return;
              }
           } catch (fapshiErr) {
              console.warn('Fapshi API notice:', fapshiErr);
           }

           // Instant sandbox checkout redirect fallback
           window.location.href = `/patient/fapshi-sandbox-checkout?amount=${orderData.total}&externalId=${createdOrderId}&redirectUrl=${encodeURIComponent(window.location.origin + `/patient/tracking/${createdOrderId}`)}`;
           return;
        }
        
        setProcessing(false);
        navigate(`/patient/tracking/${createdOrderId}`);
      }
    } catch (error) {
      console.error("Order submission error:", error);
      setProcessing(false);
      toast.error(t('order_failed', 'Impossible de confirmer la commande. Veuillez réessayer.'));
    }
  };

  if (loading) return <div className="p-8 text-center text-sm text-[#5C807F] dark:text-[#9FC8C7] bg-[#F5FAFA] dark:bg-[#062625] h-full">{t('loading_checkout', 'Loading checkout...')}</div>;
  if (!isCartCheckout && !product) return <div className="p-8 text-center text-sm text-[#5C807F] dark:text-[#9FC8C7] bg-[#F5FAFA] dark:bg-[#062625] h-full">{t('product_not_found', 'Product not found')}</div>;
  if (isCartCheckout && items.length === 0) return <div className="p-8 text-center text-sm text-[#5C807F] dark:text-[#9FC8C7] bg-[#F5FAFA] dark:bg-[#062625] h-full">{t('your_cart_is_empty', 'Your cart is empty')}</div>;

  const requiresPrescription = isCartCheckout 
    ? items.some((item: any) => item.classification_liste === 'Liste_1' || item.classification_liste === 'Liste_2' || item.classification_liste === 'Stupefiant' || item.is_prescription_required || item.needsPrescription)
    : (product?.classification_liste === 'Liste_1' || product?.classification_liste === 'Liste_2' || product?.classification_liste === 'Stupefiant' || product?.is_prescription_required || product?.needsPrescription);

  // Group items by pharmacy for multi-pharmacy calculations and display
  const itemsByPharmacy: Record<string, { name: string; items: typeof items }> = isCartCheckout ? items.reduce((acc, item) => {
    const pId = item.pharmacyId || (item as any).pharmacy_id || 'pharmacy_default';
    const pName = item.pharmacyName || (item as any).pharmacy_name || 'Pharmacie Partenaire';
    if (!acc[pId]) {
      acc[pId] = { name: pName, items: [] };
    }
    acc[pId].items.push(item);
    return acc;
  }, {} as Record<string, { name: string; items: typeof items }>) : {};

  const numPharmacies = isCartCheckout ? Math.max(1, Object.keys(itemsByPharmacy).length) : 1;
  const deliveryFee = deliveryMethod === 'delivery' ? 1000 * numPharmacies : 0;
  const totalItemsPrice = isCartCheckout ? cartTotal : product.price;

  const hasRecalledItem = isCartCheckout 
    ? items.some((item: any) => item.is_recalled)
    : product?.is_recalled;

  if (hasRecalledItem) {
     return (
        <div className="p-8 h-full flex flex-col items-center justify-center space-y-4 bg-[#F5FAFA] dark:bg-[#062625]">
           <AlertTriangle size={64} className="text-red-500" />
           <h2 className="text-xl font-bold text-[#0A3D3B] dark:text-white text-center">{t('checkout_page.recalled_title', 'Alerte DPML : Achat Bloqué')}</h2>
           <p className="text-sm text-[#5C807F] dark:text-[#9FC8C7] text-center max-w-sm">
             {t('checkout_page.recalled_desc', "Un ou plusieurs articles de votre commande font l'objet d'un retrait officiel de la DPML et ne peuvent plus être vendus pour des raisons de sécurité.")}
           </p>
           <button onClick={() => navigate(-1)} className="bg-[#0E7673] hover:bg-[#0A5A58] text-white px-8 py-3 rounded-full font-bold mt-4 transition">
             {t('checkout_page.back', 'Retour')}
           </button>
        </div>
     );
  }

  return (
    <div className="flex-1 bg-[#F5FAFA] dark:bg-[#062625] flex flex-col h-full overflow-hidden relative">
      <div className="px-5 pt-10 pb-3 bg-white dark:bg-[#062625] z-10 shrink-0">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label={t('checkout_page.back', 'Retour')}
            className="w-9 h-9 flex items-center justify-center bg-[#E7F1F1] dark:bg-[#0A3D3B] rounded-full hover:bg-[#D7F1EA] transition"
          >
            <ArrowLeft size={18} className="text-[#0A3D3B] dark:text-white" />
          </button>
          <h1 className="font-bold text-[#0A3D3B] dark:text-white text-base">
            {t('checkout_page.title', 'Paiement')}
          </h1>
          <div className="w-9" />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
         {/* Multi-Pharmacy Notice if cart spans multiple pharmacies */}
         {isCartCheckout && numPharmacies > 1 && (
            <div className="p-4 bg-[#D7F1EA] dark:bg-[#0E4A47] border border-[#38B794]/50 rounded-2xl flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#0E7673] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                {numPharmacies}
              </div>
              <div>
                <h4 className="font-bold text-[#0A3D3B] dark:text-[#D7F1EA] text-xs">{t('checkout_page.multi_pharmacy_title', 'Commande Multi-Officines ({{count}} pharmacies)', { count: numPharmacies })}</h4>
                <p className="text-[11px] text-[#0A3D3B]/80 dark:text-[#D7F1EA]/85 mt-0.5 leading-relaxed">
                  {t('checkout_page.multi_pharmacy_desc', 'Vos articles proviennent de {{count}} officines différentes.', { count: numPharmacies })}
                </p>
              </div>
            </div>
         )}

         {/* Order Items */}
         <div className="bg-white dark:bg-[#0A3D3B] p-5 rounded-2xl border border-[#CFE4E3] dark:border-[#145250] shadow-sm space-y-4">
            <h3 className="font-bold text-[#0A3D3B] dark:text-white border-b border-[#CFE4E3] dark:border-[#145250] pb-3">{t('checkout_page.order_summary', 'Récapitulatif de commande')}</h3>
            
            {isCartCheckout ? (
               <div className="space-y-6">
                 {Object.entries(itemsByPharmacy).map(([pId, group]) => (
                   <div key={pId} className="space-y-3 pb-4 border-b border-[#CFE4E3] dark:border-[#145250] last:border-0 last:pb-0">
                     <div className="flex items-center gap-2 text-xs font-bold text-[#0E7673] dark:text-[#38B794] uppercase tracking-wider">
                       <span className="w-2 h-2 rounded-full bg-[#38B794]"></span>
                       {group.name}
                     </div>
                     {group.items.map((item, idx) => (
                       <div key={idx} className="flex gap-4 pl-2">
                          <div className="w-14 h-14 bg-[#F5FAFA] dark:bg-[#062625] rounded-xl flex items-center justify-center overflow-hidden shrink-0 border border-[#CFE4E3] dark:border-[#145250]">
                             {item.imageUrl ? <img src={item.imageUrl} className="w-full h-full object-contain p-1" /> : <Package size={18} className="text-[#5C807F] dark:text-[#9FC8C7]" />}
                          </div>
                          <div className="flex-1 min-w-0">
                             <div className="flex justify-between items-start gap-2">
                                <h4 className="font-bold text-[#0A3D3B] dark:text-white text-xs truncate">{item.commercial_name || item.name}</h4>
                                <span className="font-bold text-[#0E7673] dark:text-[#38B794] text-xs whitespace-nowrap">{formatCurrency(item.price)}</span>
                             </div>
                             <div className="flex justify-between mt-1">
                                 <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">{t('qty', 'Qty')}: {item.quantity}</p>
                             </div>
                          </div>
                       </div>
                     ))}
                   </div>
                 ))}
               </div>
            ) : (
               <div className="flex gap-4">
                  <div className="w-16 h-16 bg-[#F5FAFA] dark:bg-[#062625] rounded-xl flex items-center justify-center overflow-hidden shrink-0 border border-[#CFE4E3] dark:border-[#145250]">
                     {product.imageUrl ? <img src={product.imageUrl} className="w-full h-full object-contain p-1" /> : <Package size={20} className="text-[#5C807F] dark:text-[#9FC8C7]" />}
                  </div>
                  <div className="flex-1 min-w-0">
                     <div className="flex justify-between items-start gap-2">
                        <h4 className="font-bold text-[#0A3D3B] dark:text-white text-sm truncate">{product.name}</h4>
                        <span className="font-bold text-[#0E7673] dark:text-[#38B794] text-sm whitespace-nowrap">{formatCurrency(product.price)}</span>
                     </div>
                     <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mt-1">{t(product.category?.replace(/\s+/g, '_').toLowerCase(), product.category)}</p>
                     <div className="flex items-center justify-between mt-2">
                        <p className="text-xs font-medium text-[#5C807F] dark:text-[#9FC8C7]">{t('qty', 'Qty')}: 1</p>
                        {requiresPrescription && <span className="text-[10px] bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 px-2 py-0.5 rounded font-bold border border-red-200 dark:border-red-800/50">{t('rx_required', 'Rx Required')}</span>}
                     </div>
                  </div>
               </div>
            )}
         </div>

         {/* Prescription Upload */}
         {requiresPrescription && (
             <div>
                <div className="flex items-start gap-2 mb-3 bg-red-50 dark:bg-red-900/20 p-3 rounded-xl border border-red-200 dark:border-red-900/50">
                   <AlertTriangle className="text-red-500 shrink-0 mt-0.5" size={18} />
                   <div>
                     <h3 className="font-bold text-red-900 dark:text-red-400 text-sm">{t('checkout_page.dpml_title', 'Garde-Fou DPML')}</h3>
                     <p className="text-xs text-red-700 dark:text-red-300 mt-0.5">
                       {t('checkout_page.dpml_desc', 'Certains produits de votre panier nécessitent une ordonnance médicale valide (Liste 1 / Liste 2).')}
                     </p>
                   </div>
                </div>
                
                <input 
                  type="file" 
                  className="hidden" 
                  ref={fileInputRef} 
                  accept="image/*,.pdf"
                  capture="environment"
                  onChange={handleFileChange}
                />
                
                {!prescriptionUrl ? (
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="w-full bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-orange-100/50 transition disabled:opacity-50"
                    >
                        <div className="w-12 h-12 bg-white dark:bg-[#0A3D3B] rounded-full flex items-center justify-center shadow-sm text-orange-500 mb-3">
                          {uploading ? <Loader2 size={24} className="animate-spin" /> : <UploadCloud size={24} />}
                       </div>
                       <p className="font-bold text-orange-900 dark:text-orange-400 text-sm">{uploading ? t('checkout_page.uploading', 'Envoi en cours...') : t('checkout_page.upload_cta', 'Prendre une photo ou importer un fichier')}</p>
                       <p className="text-xs text-orange-700 dark:text-orange-300 mt-1">{t('checkout_page.upload_note', "L'ordonnance sera vérifiée par le pharmacien")}</p>
                    </button>
                ) : (
                    <div className="bg-[#D7F1EA] dark:bg-[#0E4A47] border border-[#38B794]/60 rounded-2xl p-4 flex items-center justify-between">
                       <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-white dark:bg-[#0A3D3B] rounded-full flex items-center justify-center text-[#0E7673] dark:text-[#38B794] shadow-sm">
                             <FileText size={18} />
                          </div>
                          <div>
                             <p className="font-bold text-[#0A3D3B] dark:text-[#D7F1EA] text-sm flex items-center gap-1">
                                {t('checkout_page.doc_attached', 'Document joint')} <CheckCircle size={14} className="text-[#0E7673] dark:text-[#38B794]" />
                             </p>
                             <p className="text-xs text-[#0A3D3B]/80 dark:text-[#D7F1EA]/80 mt-0.5" title={prescriptionName || ''}>
                               {prescriptionName ? (prescriptionName.length > 20 ? prescriptionName.substring(0, 20) + '...' : prescriptionName) : 'prescription_doc.jpg'}
                             </p>
                          </div>
                       </div>
                       <button onClick={() => { setPrescriptionUrl(null); setPrescriptionName(null); }} className="text-[10px] font-bold text-white uppercase tracking-wider bg-[#0E7673] hover:bg-[#0A5A58] px-3 py-1.5 rounded-full transition">
                          {t('checkout_page.change', 'Changer')}
                       </button>
                    </div>
                )}
             </div>
         )}

         {/* Delivery Method */}
         <div>
            <h3 className="font-bold text-[#0A3D3B] dark:text-white mb-2 text-xs uppercase tracking-wider px-0.5">{t('checkout_page.delivery_method', 'Mode de réception')}</h3>
            <div className="flex bg-[#E7F1F1] dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] p-1 rounded-full">
               <button
                  type="button"
                  onClick={() => setDeliveryMethod('delivery')}
                  className={`flex-1 py-2.5 min-h-[42px] text-xs sm:text-sm font-bold rounded-full transition-colors ${deliveryMethod === 'delivery' ? 'bg-[#0E7673] text-white shadow-sm' : 'text-[#5C807F] dark:text-[#9FC8C7]'}`}
               >
                  {t('checkout_page.home_delivery', 'Livraison à domicile')}
               </button>
               <button
                  type="button"
                  onClick={() => setDeliveryMethod('pickup')}
                  className={`flex-1 py-2.5 min-h-[42px] text-xs sm:text-sm font-bold rounded-full transition-colors ${deliveryMethod === 'pickup' ? 'bg-[#0E7673] text-white shadow-sm' : 'text-[#5C807F] dark:text-[#9FC8C7]'}`}
               >
                  {t('checkout_page.store_pickup', 'Retrait pharmacie')}
               </button>
            </div>
         </div>

         {/* Delivery Address */}
         {deliveryMethod === 'delivery' && (
           <div>
              <h3 className="font-bold text-[#0A3D3B] dark:text-white mb-2 text-xs uppercase tracking-wider px-0.5">{t('checkout_page.delivery_address', 'Adresse de livraison')}</h3>
              <button
                type="button"
                className="w-full text-left bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-3.5 flex items-center justify-between cursor-pointer hover:border-[#0E7673] transition"
                onClick={() => setShowAddressEditor(true)}
              >
                 <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 shrink-0 bg-[#D7F1EA] dark:bg-[#0E4A47] rounded-full flex items-center justify-center text-[#0E7673] dark:text-[#38B794]">
                       <MapPin size={18} />
                    </div>
                    <div className="min-w-0">
                       <p className="font-bold text-[#0A3D3B] dark:text-white text-sm truncate">{userData?.name || t('checkout_page.my_address', 'Mon adresse')}</p>
                       <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mt-0.5 truncate">
                         {addressLine || t('checkout_page.tap_to_set_address', 'Touchez pour définir votre adresse')}
                       </p>
                    </div>
                 </div>
                 <ChevronRight size={18} className="text-[#5C807F] dark:text-[#9FC8C7] shrink-0" />
              </button>
           </div>
         )}

         {/* Modes de paiement fidèles à Figma Frame 6 */}
         <div className="space-y-2.5">
            <h3 className="font-bold text-[#0A3D3B] dark:text-white text-sm px-0.5">
              {t('checkout_page.payment_methods', 'Modes de paiement')}
            </h3>

            {/* MTN Mobile Money */}
            <button
              type="button"
              onClick={() => { setSelectedChannel('mtn'); setPaymentMethod('Fapshi'); }}
              className={`w-full p-3.5 rounded-2xl border flex items-center gap-3.5 transition text-left ${
                selectedChannel === 'mtn'
                  ? 'bg-[#E7F1F1] dark:bg-[#0E4A47] border-[#0E7673] dark:border-[#38B794]'
                  : 'bg-white dark:bg-[#0A3D3B] border-[#CFE4E3] dark:border-[#145250]'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-[#FFCC00] text-[#0A3D3B] flex items-center justify-center font-extrabold text-[11px] shrink-0">
                MTN
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-[#0A3D3B] dark:text-white">MTN Mobile Money</p>
                <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">{t('checkout_page.instant_secure', 'Paiement instantané sécurisé')}</p>
              </div>
              <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                selectedChannel === 'mtn' ? 'border-[#0E7673] dark:border-[#38B794]' : 'border-[#CFE4E3] dark:border-[#145250]'
              }`}>
                {selectedChannel === 'mtn' && <span className="w-2.5 h-2.5 rounded-full bg-[#0E7673] dark:bg-[#38B794]" />}
              </span>
            </button>

            {/* Orange Money */}
            <button
              type="button"
              onClick={() => { setSelectedChannel('orange'); setPaymentMethod('Fapshi'); }}
              className={`w-full p-3.5 rounded-2xl border flex items-center gap-3.5 transition text-left ${
                selectedChannel === 'orange'
                  ? 'bg-[#E7F1F1] dark:bg-[#0E4A47] border-[#0E7673] dark:border-[#38B794]'
                  : 'bg-white dark:bg-[#0A3D3B] border-[#CFE4E3] dark:border-[#145250]'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-[#FF7900] text-white flex items-center justify-center font-extrabold text-[11px] shrink-0">
                OM
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-[#0A3D3B] dark:text-white">Orange Money</p>
                <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">{t('checkout_page.instant_secure', 'Paiement instantané sécurisé')}</p>
              </div>
              <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                selectedChannel === 'orange' ? 'border-[#0E7673] dark:border-[#38B794]' : 'border-[#CFE4E3] dark:border-[#145250]'
              }`}>
                {selectedChannel === 'orange' && <span className="w-2.5 h-2.5 rounded-full bg-[#0E7673] dark:bg-[#38B794]" />}
              </span>
            </button>

            {/* Autre moyen : Espèces à la livraison / retrait */}
            <button
              type="button"
              onClick={() => { setSelectedChannel('cod'); setPaymentMethod('Cash on Delivery'); }}
              className={`w-full py-3 px-4 rounded-full border text-xs font-bold flex items-center justify-center gap-2 transition ${
                selectedChannel === 'cod'
                  ? 'border-[#0E7673] bg-[#0E7673]/10 text-[#0E7673] dark:border-[#38B794] dark:text-[#38B794]'
                  : 'border-[#CFE4E3] dark:border-[#145250] text-[#0E7673] dark:text-[#38B794] bg-white dark:bg-[#0A3D3B]'
              }`}
            >
              <Banknote size={15} />
              <span>{t('checkout_page.cod_option', 'Autres moyens (Paiement à la livraison)')}</span>
            </button>
         </div>

         {/* Récapitulatif */}
         <div className="bg-white dark:bg-[#0A3D3B] border border-[#E7F1F1] dark:border-[#145250] rounded-2xl p-4 space-y-2">
            <h4 className="text-sm font-bold text-[#0A3D3B] dark:text-white mb-1">{t('checkout_page.summary', 'Récapitulatif')}</h4>
            <div className="flex justify-between text-xs text-[#5C807F] dark:text-[#9FC8C7]">
               <span>{t('checkout_page.subtotal', 'Sous-total')}</span>
               <span className="font-semibold text-[#0A3D3B] dark:text-white tabular-nums">{formatCurrency(totalItemsPrice)}</span>
            </div>
            <div className="flex justify-between text-xs text-[#5C807F] dark:text-[#9FC8C7]">
               <span>{deliveryMethod === 'delivery' ? t('checkout_page.delivery', 'Livraison') : t('checkout_page.pickup', 'Retrait en officine')}</span>
               <span className="font-semibold text-[#0A3D3B] dark:text-white tabular-nums">{deliveryFee === 0 ? '0 XAF' : formatCurrency(deliveryFee)}</span>
            </div>
            <div className="h-px bg-[#E7F1F1] dark:bg-[#145250] my-1.5"></div>
            <div className="flex justify-between items-center">
               <span className="font-bold text-[#0A3D3B] dark:text-white text-base">{t('checkout_page.total_to_pay', 'Total à payer')}</span>
               <span className="font-extrabold text-[#0A3D3B] dark:text-white text-lg tabular-nums">{formatCurrency(totalItemsPrice + deliveryFee)}</span>
            </div>
         </div>

         <div className="h-6"></div>
      </div>

      <div className="shrink-0 bg-white/95 dark:bg-[#0A3D3B]/95 backdrop-blur-md border-t border-[#E7F1F1] dark:border-[#145250] px-5 pt-3.5 pb-4 z-20 space-y-2">
         <button 
           type="button"
           disabled={processing}
           className="w-full bg-[#0E7673] hover:bg-[#0A5A58] text-white rounded-full font-bold py-3.5 px-5 min-h-[50px] shadow-sm transition disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 text-sm active:scale-[0.99]"
           onClick={handleConfirmOrder}
         >
            {processing ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>{t('checkout_page.processing', 'Validation en cours...')}</span>
              </>
            ) : requiresPrescription && !prescriptionUrl ? (
              t('checkout_page.add_rx_to_confirm', "Ajouter l'ordonnance pour valider")
            ) : (
              <span className="tabular-nums">
                {selectedChannel === 'cod' ? t('checkout_page.confirm_btn', 'Confirmer') : t('checkout_page.pay_btn', 'Payer')} · {formatCurrency(totalItemsPrice + deliveryFee)}
              </span>
            )}
         </button>
         <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] flex items-center justify-center gap-1">
            <Lock size={11} className="text-[#0E7673] dark:text-[#38B794]" />
            {t('checkout_page.encrypted_payment', 'Paiement chiffré et sécurisé')}
         </p>
      </div>
      
      {/* Address Selector Popup */}
      {showAddressEditor && (
        <div className="fixed inset-0 bg-black/60 z-50 flex flex-col justify-end">
           <div className="bg-white dark:bg-[#0A3D3B] border-t border-[#CFE4E3] dark:border-[#145250] rounded-t-3xl w-full max-h-[85vh] overflow-hidden flex flex-col shadow-2xl">
               <div className="p-4 flex items-center justify-between border-b border-[#CFE4E3] dark:border-[#145250]">
                  <h2 className="font-bold text-[#0A3D3B] dark:text-white">{t('checkout_page.edit_address', 'Adresse de livraison')}</h2>
                  <button onClick={() => setShowAddressEditor(false)} className="w-8 h-8 flex items-center justify-center bg-[#F5FAFA] dark:bg-[#062625] border border-[#CFE4E3] dark:border-[#145250] rounded-full text-[#5C807F] hover:text-[#0A3D3B] dark:text-[#9FC8C7] dark:hover:text-white transition">
                     <X size={16} />
                  </button>
               </div>
               
               <div className="p-6 space-y-4 overflow-y-auto">
                 <button 
                    onClick={handleUseCurrentLocation}
                    disabled={isLocating}
                    className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-full font-bold transition disabled:opacity-50 cursor-pointer bg-[#D7F1EA] dark:bg-[#0E4A47] text-[#0A3D3B] dark:text-[#D7F1EA] hover:bg-[#CFE4E3]"
                 >
                    {isLocating ? <Loader2 size={18} className="animate-spin" /> : <MapPin size={18} className="text-[#0E7673] dark:text-[#38B794]" />}
                    {isLocating ? t('checkout_page.locating', 'Géolocalisation en cours...') : t('checkout_page.use_gps', 'Utiliser ma position actuelle (GPS)')}
                 </button>

                 <div className="relative flex items-center py-2">
                    <div className="flex-grow border-t border-[#CFE4E3] dark:border-[#145250]"></div>
                    <span className="shrink-0 mx-4 text-xs text-[#5C807F] dark:text-[#9FC8C7] font-bold uppercase">{t('checkout_page.or', 'OU')}</span>
                    <div className="flex-grow border-t border-[#CFE4E3] dark:border-[#145250]"></div>
                 </div>

                 <div>
                    <label className="block text-xs font-bold text-[#0A3D3B] dark:text-[#D7F1EA] uppercase tracking-wider mb-2">
                      {t('checkout_page.search_address', 'Rechercher une adresse sur Google Maps')}
                    </label>
                    <GooglePlacesAddressInput
                      value={addressLine}
                      onChange={(newAddr, newLat, newLng) => {
                        setAddressLine(newAddr);
                        if (newLat !== undefined) setAddressLat(newLat);
                        if (newLng !== undefined) setAddressLng(newLng);
                      }}
                      placeholder={t('checkout_page.address_ph', 'Tapez votre quartier, rue ou ville (ex: Bastos, Akwa, Bonanjo...)')}
                    />
                 </div>

                 {addressLine && (
                   <div className="p-3 bg-[#F5FAFA] dark:bg-[#062625] rounded-xl border border-[#CFE4E3] dark:border-[#145250] text-xs text-[#0A3D3B] dark:text-[#D7F1EA] flex items-start gap-2">
                     <MapPin size={15} className="shrink-0 mt-0.5 text-[#0E7673] dark:text-[#38B794]" />
                     <div>
                       <span className="font-bold block text-[#0A3D3B] dark:text-white">{t('checkout_page.selected_address', 'Adresse sélectionnée :')}</span>
                       <span className="line-clamp-2">{addressLine}</span>
                     </div>
                   </div>
                 )}
                 
                 <div className="pt-2">
                   <button 
                     onClick={() => setShowAddressEditor(false)}
                     className="w-full bg-[#0E7673] hover:bg-[#0A5A58] text-white rounded-full font-bold py-3.5 shadow-md transition cursor-pointer"
                   >
                     {t('checkout_page.save_address', 'Valider cette adresse')}
                   </button>
                 </div>
               </div>
           </div>
        </div>
      )}
    </div>
  );
}

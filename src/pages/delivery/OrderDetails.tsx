import { useState, useEffect } from "react";
import { ArrowLeft, Navigation, MapPin, Phone, MessageCircle, Clock, CheckCircle, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate, useParams } from "react-router-dom";
import { doc, getDoc, updateDoc } from '../../lib/firebase';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../components/AuthProvider';
import { useTranslation } from "react-i18next";
import { formatCurrency } from "../../lib/utils";
import { QuickNavButton } from "../../components/delivery/QuickNavButton";

export function DeliveryOrderDetails() {
    const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    const fetchOrder = async () => {
      if (!id) return;
      try {
        const docRef = doc(db, 'orders', id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setOrder({ id: docSnap.id, ...docSnap.data() });
        }
      } catch (error) {
         console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchOrder();
  }, [id]);

  const handleAcceptOrder = async () => {
    if (!order || !user) return;
    setProcessing(true);
    try {
      await updateDoc(doc(db, 'orders', order.id), { status: 'driver_assigned', driverId: user.uid });
      toast.success("Livraison acceptée avec succès !");
      // navigate to the active delivery view
      navigate('/delivery/deliveries');
    } catch (error) {
      toast.error("Erreur lors de l'acceptation de la livraison.");
      handleFirestoreError(error, OperationType.UPDATE, 'orders');
      setProcessing(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500"> {t('loading_order_details', 'Loading order details...')} </div>;
  if (!order) return <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500"> {t('order_not_found', 'Order not found')} </div>;

  return (
    <div className="flex-1 bg-[#F4F8F7] dark:bg-[#0D1A19] text-[#0A3D3B] dark:text-[#E7F1F1] flex flex-col h-full overflow-hidden">
      <div className="px-5 pt-10 pb-4 flex items-center justify-between bg-white dark:bg-[#132423] border-b border-[#DCE7E5] dark:border-white/10 z-10">
         <button onClick={() => navigate(-1)} className="w-11 h-11 flex items-center justify-center bg-[#E7F1F1] dark:bg-white/10 text-[#0A3D3B] dark:text-white rounded-full hover:bg-[#D7F1EA] dark:hover:bg-white/15 transition">
            <ArrowLeft size={20} />
         </button>
         <h1 className="font-bold text-base tabular-nums"> {t('delivery', 'Livraison #')} {order.id.slice(0,8)}</h1>
         <div className="w-11"></div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
         {/* Delivery Stats mini */}
         <div className="bg-white dark:bg-[#0A3D3B] rounded-2xl p-4 shadow-sm border border-[#CFE4E3] dark:border-[#145250] flex divide-x divide-[#CFE4E3] dark:divide-[#145250] text-center">
            <div className="flex-1 px-2">
               <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mb-1"> {t('earning', 'Earning')} </p>
               <p className="font-bold text-[#0E7673] dark:text-[#38B794] text-lg">{formatCurrency((order.total || 0) * 0.1)}</p>
            </div>
            <div className="flex-1 px-2">
               <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mb-1"> {t('items', 'Items')} </p>
               <p className="font-bold text-[#0A3D3B] dark:text-white text-lg">{order.items?.length || 1}</p>
            </div>
            <div className="flex-1 px-2">
               <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] mb-1"> {t('time', 'Time')} </p>
               <p className="font-bold text-[#0A3D3B] dark:text-white text-lg"> {t('asap', 'ASAP')} </p>
            </div>
         </div>

         {/* Locations */}
         <div className="bg-white dark:bg-[#0A3D3B] rounded-2xl p-5 shadow-sm border border-[#CFE4E3] dark:border-[#145250] relative">
            <div className="absolute left-[33px] top-[40px] bottom-[40px] w-0.5 bg-[#CFE4E3] dark:bg-[#145250] border-l border-dashed border-[#6EADAB]"></div>
            
            <div className="flex items-start gap-4 mb-6 relative z-10">
               <div className="w-8 h-8 bg-[#E7F1F1] dark:bg-[#0E4A47] text-[#0E7673] dark:text-[#38B794] rounded-full flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin size={14} className="fill-current" />
               </div>
               <div className="flex-1 min-w-0">
                  <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] font-medium"> {t('pickup_pharmacy', 'Pickup Pharmacy')} </p>
                  <p className="font-bold text-[#0A3D3B] dark:text-white mt-0.5 truncate">{order.pharmacyName || t('pharmacy', 'Pharmacy')}</p>
                  {order.pharmacyAddress && <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] truncate">{order.pharmacyAddress}</p>}
               </div>
               <QuickNavButton
                  target={{
                     lat: order.pharmacyLat || order.pharmacyPos?.[0] || order.pharmacyLocation?.lat || 4.051055,
                     lng: order.pharmacyLng || order.pharmacyPos?.[1] || order.pharmacyLocation?.lng || 9.767868,
                     label: order.pharmacyName || 'Pharmacie',
                     address: order.pharmacyAddress
                  }}
                  variant="compact"
                  label="GPS"
               />
            </div>

            <div className="flex items-start gap-4 relative z-10">
               <div className="w-8 h-8 bg-[#D7F1EA] dark:bg-[#0E4A47] text-[#0A3D3B] dark:text-[#38B794] rounded-full flex items-center justify-center shrink-0 mt-0.5">
                  <Navigation size={14} className="fill-current" />
               </div>
               <div className="flex-1 min-w-0">
                  <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] font-medium"> {t('drop_off_customer', 'Drop-off Customer')} </p>
                  <p className="font-bold text-[#0A3D3B] dark:text-white mt-0.5 truncate">{order.patientName || t('customer', 'Customer')}</p>
                  <p className="text-sm text-[#5C807F] dark:text-[#9FC8C7] mt-1 truncate">{order.deliveryAddress}</p>
               </div>
               <QuickNavButton
                  target={{
                     lat: order.deliveryLat || order.patientLat || order.patientPos?.[0] || order.patientLocation?.lat || 4.048,
                     lng: order.deliveryLng || order.patientLng || order.patientPos?.[1] || order.patientLocation?.lng || 9.704,
                     label: order.patientName || 'Client',
                     address: order.deliveryAddress
                  }}
                  variant="compact"
                  label="GPS"
               />
            </div>
         </div>

         {/* Contact & Actions */}
         <div className="flex gap-3">
             {order.patientPhone ? (
               <a href={`tel:${order.patientPhone}`} className="flex-1 bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl py-4 flex flex-col items-center justify-center gap-2 text-[#0A3D3B] dark:text-white hover:bg-[#E7F1F1] dark:hover:bg-[#0E4A47] transition">
                  <Phone size={20} className="text-[#0E7673] dark:text-[#38B794]" />
                  <span className="text-xs font-bold"> {t('call', 'Call')} </span>
               </a>
             ) : (
               <button onClick={() => toast.error(t('driver_ui.no_phone', 'Numéro de téléphone indisponible'))} className="flex-1 bg-white dark:bg-[#172826] border border-[#DCE7E5] dark:border-white/10 rounded-2xl py-4 flex flex-col items-center justify-center gap-2 text-[#0A3D3B] dark:text-white hover:bg-[#E7F1F1] dark:hover:bg-white/10 transition">
                  <Phone size={20} className="text-[#0E7673] dark:text-[#38B794]" />
                  <span className="text-xs font-bold"> {t('call', 'Call')} </span>
               </button>
             )}
             <button onClick={() => navigate(`/delivery/messages/${order.id}`)} className="flex-1 bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl py-4 flex flex-col items-center justify-center gap-2 text-[#0A3D3B] dark:text-white hover:bg-[#E7F1F1] dark:hover:bg-[#0E4A47] transition">
                <MessageCircle size={20} className="text-[#0E7673] dark:text-[#38B794]" />
                <span className="text-xs font-bold"> {t('message', 'Message')} </span>
             </button>
             <div className="flex-1">
               <QuickNavButton
                  target={{
                     lat: order.pharmacyLat || order.pharmacyPos?.[0] || order.deliveryLat || 4.051055,
                     lng: order.pharmacyLng || order.pharmacyPos?.[1] || order.deliveryLng || 9.767868,
                     label: order.pharmacyName || order.patientName || 'Destination',
                     address: order.pharmacyAddress || order.deliveryAddress
                  }}
                  variant="full"
               />
             </div>
         </div>

         <div className="h-24"></div>
      </div>

      {/* Accept Button */}
      <div className="absolute bottom-0 left-0 right-0 bg-white dark:bg-[#0A3D3B] border-t border-[#CFE4E3] dark:border-[#145250] p-4 px-6 pb-8 z-50">
         <button disabled={processing} onClick={handleAcceptOrder} className="w-full bg-[#0E7673] hover:bg-[#0A5A58] disabled:bg-[#CFE4E3] disabled:text-[#5C807F] text-white rounded-full font-bold py-4 shadow-lg transition flex items-center justify-center gap-2">
            {processing ? (
              <>
                <Loader2 size={20} className="animate-spin" />
                <span>Acceptation...</span>
              </>
            ) : (
              <>
                <CheckCircle size={20} />
                <span>Accept Delivery</span>
              </>
            )}
         </button>
      </div>
    </div>
  );
}

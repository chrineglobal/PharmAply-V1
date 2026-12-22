import { ShoppingCart, Trash2, Plus, Minus, ArrowLeft, CheckCircle2, MapPin } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useCart } from "../../components/CartProvider";
import { formatCurrency } from "../../lib/utils";

export function PatientCart() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { items, removeFromCart, updateQuantity, cartTotal, cartCount } = useCart();

  const pharmaciesInCart = Array.from(
    new Set(items.map((i) => i.pharmacyId || (i as any).pharmacy_id || "pharmacy_default"))
  );
  const pharmacyCount = pharmaciesInCart.length;
  const deliveryFee = 1000 * Math.max(1, pharmacyCount);
  const firstPharmacyName =
    items[0]?.pharmacyName || (items[0] as any)?.pharmacy_name || t("cart_page.partner_pharmacy", "Officine partenaire");
  const hasPrescriptionItem = items.some(
    (item: any) =>
      item.classification_liste === "Liste_1" ||
      item.classification_liste === "Liste_2" ||
      item.classification_liste === "Stupefiant" ||
      item.is_prescription_required ||
      item.requiresPrescription
  );

  return (
    <div className="flex-1 bg-white dark:bg-[#062625] flex flex-col h-full overflow-hidden">
      {/* Header clair Figma Frame 3 */}
      <div className="px-5 pt-10 pb-3 flex items-center justify-between bg-white dark:bg-[#062625] shrink-0">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={t("cart_page.back", "Retour")}
          className="w-9 h-9 rounded-full bg-[#E7F1F1] dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-white flex items-center justify-center hover:bg-[#D7F1EA] transition"
        >
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-bold text-[#0A3D3B] dark:text-white">
          {t("cart.title", "Mon panier")}
        </h1>
        <button
          type="button"
          onClick={() => navigate("/patient/search")}
          className="text-xs font-bold text-[#0E7673] dark:text-[#38B794] hover:underline"
        >
          {t("cart_page.add_more", "Ajouter")}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-3 flex flex-col">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center my-auto py-12">
            <div className="w-20 h-20 bg-[#D7F1EA] dark:bg-[#0A3D3B] rounded-full flex items-center justify-center mb-5 text-[#0E7673] dark:text-[#38B794]">
              <ShoppingCart size={30} />
            </div>
            <h2 className="text-lg font-bold text-[#0A3D3B] dark:text-white mb-2">
              {t("your_cart_is_empty", "Votre panier est vide")}
            </h2>
            <p className="text-xs sm:text-sm text-[#5C807F] dark:text-[#9FC8C7] mb-7 max-w-xs">
              {t("cart_page.empty_desc", "Recherchez un médicament et commandez en quelques secondes.")}
            </p>
            <button
              type="button"
              onClick={() => navigate("/patient/search")}
              className="bg-[#0E7673] hover:bg-[#0A5A58] text-white font-bold py-3.5 px-8 min-h-[48px] rounded-full shadow-sm w-full max-w-xs transition-colors"
            >
              {t("cart_page.browse_btn", "Rechercher un médicament")}
            </button>
          </div>
        ) : (
          <div className="space-y-4 pb-6">
            {/* Soft Mint Pharmacy Banner matching Figma Frame 3 */}
            <div className="bg-[#E7F1F1] dark:bg-[#0A3D3B] rounded-2xl px-4 py-3 flex items-center gap-3">
              <CheckCircle2 size={18} className="text-[#0E7673] dark:text-[#38B794] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0A3D3B] dark:text-white truncate">
                  {pharmacyCount > 1
                    ? t("cart_page.pharmacies_selected", "{{count}} officines sélectionnées", { count: pharmacyCount })
                    : firstPharmacyName}
                </p>
                <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7]">
                  {pharmacyCount > 1
                    ? t("cart_page.split_deliveries", "Livraisons préparées séparément")
                    : t("cart_page.available_pickup_delivery", "Disponible — retrait ou livraison")}
                </p>
              </div>
            </div>

            {hasPrescriptionItem && (
              <div className="bg-[#FDF3D7] dark:bg-amber-950/30 p-3 rounded-2xl flex items-start gap-2 border border-[#F5E0A3] dark:border-amber-900/50">
                <p className="text-xs text-amber-900 dark:text-amber-300 font-medium leading-snug">
                  {t("cart_page.dpml_warning", "Garde-fou DPML : une ordonnance sera demandée à l'étape suivante.")}
                </p>
              </div>
            )}

            {/* Header label */}
            <div className="flex items-center justify-between px-0.5 pt-1">
              <span className="text-sm font-bold text-[#0A3D3B] dark:text-white">
                {t("cart_page.my_items", "Mes articles")}
              </span>
              <span className="text-xs text-[#5C807F] dark:text-[#9FC8C7] tabular-nums">
                {cartCount > 1
                  ? t("cart_page.items_count_other", "{{count}} articles", { count: cartCount })
                  : t("cart_page.items_count_one", "1 article")}
              </span>
            </div>

            {/* Clean Item Rows */}
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="bg-white dark:bg-[#0A3D3B] rounded-2xl p-3 border border-[#E7F1F1] dark:border-[#145250] flex items-center gap-3"
                >
                  <div className="w-16 h-16 bg-[#F5FAFA] dark:bg-[#062625] rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden p-1">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full h-full object-contain"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <ShoppingCart size={20} className="text-[#6EADAB]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-[#0A3D3B] dark:text-white text-sm leading-tight truncate">
                        {(item as any).commercial_name || item.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        aria-label={t("cart_page.remove_item", "Supprimer l'article")}
                        className="text-[#5C807F] hover:text-red-500 p-1 shrink-0 transition"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] mt-0.5 tabular-nums">
                      {formatCurrency(item.price)} / {t("cart_page.per_unit", "unité")}
                    </p>

                    <div className="flex items-center justify-between mt-2">
                      <span className="text-sm font-extrabold text-[#0A3D3B] dark:text-white tabular-nums">
                        {formatCurrency(item.price * item.quantity)}
                      </span>
                      <div className="flex items-center bg-[#EEF6F5] dark:bg-[#062625] rounded-full p-0.5 border border-[#CFE4E3] dark:border-[#145250]">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, -1)}
                          aria-label={t("cart_page.decrease_qty", "Diminuer la quantité")}
                          className="text-[#0E7673] dark:text-[#38B794] w-7 h-7 flex items-center justify-center rounded-full hover:bg-white dark:hover:bg-[#0A3D3B] transition"
                        >
                          <Minus size={13} />
                        </button>
                        <span className="font-bold text-[#0A3D3B] dark:text-white mx-2 text-xs min-w-[14px] text-center tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, 1)}
                          aria-label={t("cart_page.increase_qty", "Augmenter la quantité")}
                          className="text-[#0E7673] dark:text-[#38B794] w-7 h-7 flex items-center justify-center rounded-full hover:bg-white dark:hover:bg-[#0A3D3B] transition"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Pickup / Delivery row matching Figma */}
            <button
              type="button"
              onClick={() => navigate("/patient/checkout")}
              className="w-full flex items-center justify-between gap-3 py-3 px-3.5 rounded-2xl bg-[#F5FAFA] dark:bg-[#0A3D3B] border border-[#E7F1F1] dark:border-[#145250] text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin size={16} className="text-[#0E7673] dark:text-[#38B794] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0A3D3B] dark:text-white truncate">
                    {t("cart_page.delivery_or_pickup", "Livraison ou retrait en officine")}
                  </p>
                  <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] truncate">
                    {t("cart_page.choose_next_step", "Choix du mode à l'étape suivante")}
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-[#0E7673] dark:text-[#38B794] shrink-0">
                {t("cart_page.choose", "Choisir")}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Résumé épuré fidèle à Figma Frame 3 */}
      {items.length > 0 && (
        <div className="shrink-0 bg-white dark:bg-[#0A3D3B] border-t border-[#E7F1F1] dark:border-[#145250] px-5 pt-4 pb-24 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#5C807F] dark:text-[#9FC8C7]">
            <span>{t("cart_page.subtotal", "Sous-total")}</span>
            <span className="font-semibold text-[#0A3D3B] dark:text-white tabular-nums">
              {formatCurrency(cartTotal)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5C807F] dark:text-[#9FC8C7]">
            <span>{t("cart_page.estimated_delivery", "Livraison estimée")}{pharmacyCount > 1 ? ` (${pharmacyCount})` : ""}</span>
            <span className="font-semibold text-[#0A3D3B] dark:text-white tabular-nums">
              {formatCurrency(deliveryFee)}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#E7F1F1] dark:border-[#145250]">
            <span className="text-base font-bold text-[#0A3D3B] dark:text-white">
              {t("cart_page.total_to_pay", "Total à payer")}
            </span>
            <span className="text-lg font-extrabold text-[#0A3D3B] dark:text-white tabular-nums">
              {formatCurrency(cartTotal + deliveryFee)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate("/patient/checkout")}
            className="w-full mt-2 bg-[#0E7673] hover:bg-[#0A5A58] text-white font-bold px-5 py-3.5 min-h-[50px] rounded-full transition-colors shadow-sm text-sm active:scale-[0.99] tabular-nums"
          >
            {t("cart_page.confirm_btn", "Confirmer")} · {formatCurrency(cartTotal + deliveryFee)}
          </button>
        </div>
      )}
    </div>
  );
}

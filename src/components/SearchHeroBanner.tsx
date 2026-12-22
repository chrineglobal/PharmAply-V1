import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  ChevronRight,
  Plus,
  Truck,
  ShoppingBag,
  ArrowRight,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { getCategoryIcon } from "../lib/icons";
import { PatientSearchBar } from "./PatientSearchBar";
import { ThreeStepBar } from "./patient/ThreeStepBar";
import { useCart } from "./CartProvider";

import heroCharacterCutout from "../assets/images/hero_character_cutout.png";
import prescription3dCard from "../assets/images/prescription_3d_card_1797869971493.jpg";
import pharmacyPin3dCard from "../assets/images/pharmacy_pin_3d_card_1797869970874.jpg";
import scanTipBanner from "../assets/images/scan_tip_african_1797878283214.jpg";

export interface CategoryItem {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
}

export interface GeneralProductItem {
  id: string;
  name: string;
  commercial_name?: string;
  dci?: string;
  dosage?: string;
  price?: number;
  category?: string;
  pharmacyId?: string;
  pharmacyName?: string;
  is_prescription_required?: boolean;
  is_essentiel?: boolean;
  image_url?: string;
  imageUrl?: string;
  image?: string;
  description?: string;
}

interface SearchHeroBannerProps {
  categories?: CategoryItem[];
  products?: GeneralProductItem[];
  activeOrder?: any | null;
  cartCount?: number;
  onProductClick?: (product: GeneralProductItem) => void;
  onCategoryClick?: (category: CategoryItem) => void;
  onOpenStepSearch?: (queryText?: string) => void;
}

const ORDER_STATUS_KEYS: Record<string, { key: string; fallback: string }> = {
  pending: { key: "home_banner.status_pending", fallback: "En attente de validation" },
  validated_awaiting_payment: { key: "home_banner.status_validated_awaiting_payment", fallback: "Validée — À régler" },
  pending_payment: { key: "home_banner.status_pending_payment", fallback: "En attente de paiement" },
  paid: { key: "home_banner.status_paid", fallback: "Payée — Préparation" },
  preparing: { key: "home_banner.status_preparing", fallback: "Préparation en officine" },
  ready: { key: "home_banner.status_ready", fallback: "Prête pour livraison" },
  ready_for_pickup: { key: "home_banner.status_ready_for_pickup", fallback: "Prête au comptoir" },
  on_the_way: { key: "home_banner.status_on_the_way", fallback: "Livreur en route" },
  picked_up: { key: "home_banner.status_picked_up", fallback: "En livraison" },
};

export function SearchHeroBanner({
  categories = [],
  products = [],
  activeOrder = null,
  cartCount = 0,
  onProductClick,
  onCategoryClick,
  onOpenStepSearch,
}: SearchHeroBannerProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { addToCart } = useCart();
  const [selectedFilter, setSelectedFilter] = useState<string>("all");

  const handleProductSelect = (product: GeneralProductItem) => {
    if (onProductClick) {
      onProductClick(product);
    } else if (product.id && !product.id.startsWith("prod_")) {
      navigate(`/patient/product/${product.id}`);
    } else {
      const q = product.commercial_name || product.name || product.dci;
      navigate(`/patient/search?q=${encodeURIComponent(q || "")}`);
    }
  };

  const handleQuickAdd = (e: React.MouseEvent, product: GeneralProductItem) => {
    e.stopPropagation();
    addToCart(
      {
        id: product.id,
        name: product.commercial_name || product.name,
        price: Number(product.price) || 0,
        imageUrl: product.image_url || product.imageUrl || product.image,
        pharmacyId: product.pharmacyId,
        pharmacyName: product.pharmacyName,
        is_prescription_required: product.is_prescription_required,
      },
      1
    );
  };

  const handleQuickOrder = (e: React.MouseEvent, product: GeneralProductItem) => {
    e.stopPropagation();
    if (product.id && !product.id.startsWith("prod_")) {
      navigate(`/patient/checkout/${product.id}`);
    } else {
      const q = product.commercial_name || product.name || product.dci;
      navigate(`/patient/search?q=${encodeURIComponent(q || "")}`);
    }
  };

  const handleCategorySelect = (cat: CategoryItem) => {
    if (onCategoryClick) {
      onCategoryClick(cat);
    } else {
      navigate(`/patient/search?q=${encodeURIComponent(cat.name)}`);
    }
  };

  const filteredProducts =
    selectedFilter === "all"
      ? products
      : products.filter((p) => {
          const cat = (p.category || "").toLowerCase();
          return cat.includes(selectedFilter.toLowerCase());
        });

  return (
    <div id="search-hero-banner-container" className="space-y-5">
      {/* 1. Bannière principale immersive : la tête du personnage déborde du cadre */}
      <div className="relative pt-7">
        <button
          type="button"
          id="hero-pharmacist-banner-btn"
          onClick={() => navigate("/patient/search")}
          className="w-full relative rounded-[22px] border border-[#CFE4E3] dark:border-[#145250] bg-gradient-to-r from-[#EEF6F5] via-[#E5F2F0] to-[#CFE9E5] dark:from-[#0A3D3B] dark:via-[#0E4A47] dark:to-[#115E5A] min-h-[128px] flex items-center text-left shadow-sm active:scale-[0.99] transition"
        >
          {/* Decorative soft glow inside rounded frame */}
          <div className="absolute inset-0 rounded-[22px] overflow-hidden pointer-events-none">
            <div className="absolute -right-6 -bottom-10 w-44 h-44 rounded-full bg-[#38B794]/18 dark:bg-[#38B794]/15" />
          </div>

          <div className="relative z-10 pl-4 pr-2 py-4 max-w-[54%]">
            <h2 className="text-[18px] sm:text-[19px] font-extrabold text-[#0A3D3B] dark:text-white leading-[1.15]">
              {t("home_banner.title_line1", "Vos Médicaments")}
              <br />
              {t("home_banner.title_line2", "En Un Clic")}
            </h2>
            <p className="text-[11px] font-medium text-[#5C807F] dark:text-[#D7F1EA] mt-1.5 leading-snug">
              {t("home_banner.subtitle_line1", "Réservez en ligne.")}
              <br />
              <span className="font-bold text-[#0E7673] dark:text-[#38B794] inline-flex items-center gap-1">
                {t("home_banner.subtitle_line2", "Retirez en officine.")} <ArrowRight size={11} />
              </span>
            </p>
          </div>

          {/* Character cutout popping out ABOVE the top border while sitting flush at the bottom */}
          <img
            src={heroCharacterCutout}
            alt="PharmAply"
            className="absolute right-0 bottom-0 h-[160px] sm:h-[168px] w-auto max-w-[58%] object-contain object-bottom pointer-events-none select-none z-20 drop-shadow-[0_6px_14px_rgba(10,61,59,0.12)] rounded-br-[22px]"
          />
        </button>
      </div>

      {/* 2. Raccourci si une commande est en cours */}
      {activeOrder && (
        <button
          type="button"
          onClick={() => navigate(`/patient/tracking/${activeOrder.id}`)}
          className="w-full bg-[#D7F1EA] dark:bg-[#0E4A47] border border-[#38B794]/40 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left hover:opacity-95 transition active:scale-[0.99]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0E7673] text-white flex items-center justify-center shrink-0">
              <Truck size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#0A3D3B] dark:text-white truncate">
                {t("home_banner.order_number", {
                  id: String(activeOrder.id).slice(0, 8).toUpperCase(),
                  defaultValue: `Commande #${String(activeOrder.id).slice(0, 8).toUpperCase()}`,
                })}
              </p>
              <p className="text-[11px] font-medium text-[#0E7673] dark:text-[#D7F1EA] truncate">
                {ORDER_STATUS_KEYS[activeOrder.status]
                  ? t(ORDER_STATUS_KEYS[activeOrder.status].key, ORDER_STATUS_KEYS[activeOrder.status].fallback)
                  : t("home_banner.live_tracking", "Suivi en direct")}
              </p>
            </div>
          </div>
          <span className="text-xs font-extrabold text-[#0A3D3B] dark:text-white flex items-center gap-0.5 shrink-0">
            {t("home_banner.track", "Suivre")} <ChevronRight size={15} />
          </span>
        </button>
      )}

      {/* 3. Nos catégories — Restauration des images 3D téléversées depuis l'admin */}
      {categories.length > 0 && (
        <div id="hero-categories-section">
          <div className="flex items-center justify-between mb-2.5 px-0.5">
            <h3 className="font-bold text-[#0A3D3B] dark:text-white text-base tracking-tight">
              {t("search_hero.product_categories", "Nos catégories")}
            </h3>
            <button
              type="button"
              id="btn-see-all-categories"
              onClick={() => navigate("/patient/search")}
              className="text-xs font-bold text-[#0E7673] dark:text-[#38B794] hover:underline flex items-center gap-0.5 min-h-[28px]"
            >
              <span>{t("search_hero.see_all", "Tout voir")}</span>
              <ChevronRight size={14} />
            </button>
          </div>

          <div
            id="hero-categories-slider"
            className="flex overflow-x-auto gap-2.5 hide-scrollbar -mx-4 sm:-mx-5 px-4 sm:px-5 pb-1 snap-x scroll-smooth"
          >
            {categories.map((cat) => (
              <button
                type="button"
                key={cat.id || cat.name}
                id={`cat-card-${cat.id || cat.name.replace(/\s+/g, "-").toLowerCase()}`}
                onClick={() => handleCategorySelect(cat)}
                className="flex flex-col items-center gap-1.5 flex-none w-[86px] cursor-pointer group bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] px-2 py-2.5 rounded-2xl snap-start hover:border-[#0E7673] transition-all shadow-sm"
              >
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-[#E7F1F1] dark:bg-[#062625] text-[#0E7673] dark:text-[#38B794] shrink-0 overflow-hidden group-hover:scale-105 transition-transform">
                  {cat.imageUrl ? (
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="w-full h-full object-contain p-0.5"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                  ) : (
                    getCategoryIcon(cat.name, 22)
                  )}
                </div>
                <span className="text-[10.5px] font-bold text-[#0A3D3B] dark:text-white text-center leading-tight line-clamp-2">
                  {cat.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. Barre de recherche Figma avec le graphique 3D à l'intérieur */}
      <div id="patient-search-bar-between-banners" className="relative z-20">
        <PatientSearchBar variant="figma" onOpenStepSearch={onOpenStepSearch} />
      </div>

      {/* 5. Section "PharmAply vous simplifie la vie" (2 cartes pastel 3D + bannière astuce scan) */}
      <div className="space-y-3">
        <h3 className="font-bold text-[#0A3D3B] dark:text-white text-base tracking-tight px-0.5">
          {t("home_banner.simplify_title", "PharmAply vous simplifie la vie")}
        </h3>

        <div className="grid grid-cols-2 gap-3">
          {/* Left peach card: Votre ordonnance en un clic */}
          <button
            type="button"
            id="banner-btn-upload-prescription"
            onClick={() => navigate("/patient/prescription-upload")}
            className="relative overflow-hidden rounded-[22px] bg-[#FBF0E4] dark:bg-[#2F241A] border border-[#F0DEC7] dark:border-[#4A3828] p-3.5 min-h-[126px] flex flex-col justify-between text-left active:scale-[0.98] transition shadow-sm"
          >
            <div className="relative z-10 pr-2">
              <h4 className="text-[13px] font-extrabold text-[#0A3D3B] dark:text-white leading-snug">
                {t("home_banner.prescription_card_title", "Votre ordonnance, en un clic")}
              </h4>
            </div>
            <div className="relative z-10 flex items-center gap-1 text-[11px] font-bold text-[#0E7673] dark:text-[#38B794]">
              <span>{t("home_banner.prescription_card_cta", "Photo ou PDF")}</span>
              <ArrowRight size={12} />
            </div>
            <img
              src={prescription3dCard}
              alt=""
              className="absolute -bottom-1 -right-1 w-20 h-20 object-cover rounded-tl-2xl pointer-events-none"
            />
          </button>

          {/* Right soft blue-ice card: Une pharmacie ouverte ? */}
          <button
            type="button"
            id="banner-btn-ai-pharmacist"
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent("open-ai-pharmacist", {
                  detail: {
                    query: t(
                      "home_banner.open_pharmacy_query",
                      "Quelles sont les pharmacies de garde et ouvertes les plus proches de ma position ?"
                    ),
                  },
                })
              );
            }}
            className="relative overflow-hidden rounded-[22px] bg-[#EAF2FA] dark:bg-[#13293A] border border-[#D4E4F2] dark:border-[#23435B] p-3.5 min-h-[126px] flex flex-col justify-between text-left active:scale-[0.98] transition shadow-sm"
          >
            <div className="relative z-10 pr-2">
              <h4 className="text-[13px] font-extrabold text-[#0A3D3B] dark:text-white leading-snug">
                {t("home_banner.open_pharmacy_title", "Une pharmacie ouverte ?")}
              </h4>
            </div>
            <div className="relative z-10 flex items-center gap-1 text-[11px] font-bold text-[#0E7673] dark:text-[#38B794]">
              <span>{t("home_banner.open_pharmacy_cta", "Voir les gardes")}</span>
              <ArrowRight size={12} />
            </div>
            <img
              src={pharmacyPin3dCard}
              alt=""
              className="absolute -bottom-1 -right-1 w-20 h-20 object-cover rounded-tl-2xl pointer-events-none"
            />
          </button>
        </div>

        {/* Bottom dark teal tip banner matching Figma */}
        <button
          type="button"
          onClick={() => navigate("/patient/prescription-upload")}
          className="w-full relative overflow-hidden rounded-[20px] min-h-[82px] bg-[#062625] text-white flex items-center text-left shadow-sm active:scale-[0.99] transition"
        >
          <img
            src={scanTipBanner}
            alt=""
            className="absolute inset-0 w-full h-full object-cover object-right opacity-95"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#062625] via-[#0A3D3B]/90 to-transparent" />
          <div className="relative z-10 px-4 py-3 max-w-[70%]">
            <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#38B794]">
              {t("home_banner.tip_eyebrow", "Le bon réflexe")}
            </p>
            <h4 className="text-[13px] font-extrabold text-white leading-snug mt-0.5">
              {t("home_banner.tip_title", "Photo nette, devis plus simple.")}
            </h4>
            <p className="text-[10.5px] font-medium text-[#D7F1EA] mt-1 inline-flex items-center gap-1">
              {t("home_banner.tip_cta", "Nos astuces pour bien commencer")} <ArrowRight size={11} />
            </p>
          </div>
        </button>
      </div>

      {/* 6. Rappel discret du parcours 3 clics */}
      <ThreeStepBar
        activeStep={activeOrder ? 3 : cartCount > 0 ? 2 : 1}
        orderId={activeOrder?.id}
        cartCount={cartCount}
        variant="compact"
      />

      {/* 7. Médicaments disponibles avec commande en 1 clic */}
      <div id="hero-general-products-section">
        <div className="flex items-center justify-between mb-2.5 px-0.5">
          <h3 className="font-bold text-[#0A3D3B] dark:text-white text-base tracking-tight">
            {t("search_hero.essential_products", "Essentiels en stock")}
          </h3>
          <button
            type="button"
            id="btn-see-all-products"
            onClick={() => navigate("/patient/search")}
            className="text-xs font-bold text-[#0E7673] dark:text-[#38B794] hover:underline flex items-center gap-0.5 min-h-[28px]"
          >
            <span>{t("search_hero.catalog", "Catalogue")}</span>
            <ChevronRight size={14} />
          </button>
        </div>

        {products.length > 0 ? (
          <>
            <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-3 -mx-1 px-1">
              {[
                { id: "all", label: t("search_hero.all_products", "Tous") },
                { id: "douleur", label: t("search_hero.pain_fever", "Douleur & Fièvre") },
                { id: "matériel", label: t("search_hero.diagnostic_equipment", "Matériel") },
                { id: "premiers soins", label: t("search_hero.first_aid", "Premiers Soins") },
              ].map((f) => {
                const isActive = selectedFilter === f.id;
                return (
                  <button
                    type="button"
                    key={f.id}
                    id={`filter-pill-${f.id}`}
                    onClick={() => setSelectedFilter(f.id)}
                    className={`px-3.5 py-2 min-h-[36px] rounded-full text-xs font-bold transition whitespace-nowrap ${
                      isActive
                        ? "bg-[#0E7673] text-white shadow-sm"
                        : "bg-white dark:bg-[#0A3D3B] text-[#0A3D3B] dark:text-[#CFE4E3] border border-[#CFE4E3] dark:border-[#145250] hover:bg-[#E7F1F1]"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              {filteredProducts.slice(0, 8).map((product) => (
                <div
                  key={product.id}
                  id={`product-card-${product.id}`}
                  onClick={() => handleProductSelect(product)}
                  className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-3 flex flex-col justify-between cursor-pointer hover:border-[#0E7673] hover:shadow-sm transition-all group"
                >
                  <div>
                    <div className="w-full aspect-[4/3] bg-[#F5FAFA] dark:bg-[#062625] rounded-xl mb-2.5 overflow-hidden flex items-center justify-center p-2 relative">
                      {product.image_url || product.imageUrl || product.image ? (
                        <img
                          src={product.image_url || product.imageUrl || product.image}
                          alt={product.commercial_name || product.name}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                          }}
                        />
                      ) : (
                        <div className="text-[#0E7673] dark:text-[#38B794]">
                          {getCategoryIcon(product.category, 32)}
                        </div>
                      )}
                    </div>

                    <h4 className="font-bold text-[#0A3D3B] dark:text-white text-xs sm:text-sm line-clamp-1">
                      {product.commercial_name || product.name}
                    </h4>
                    <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] line-clamp-1 mt-0.5">
                      {product.dosage || product.dci || product.category}
                    </p>
                    <p className="font-extrabold text-sm text-[#0E7673] dark:text-[#38B794] mt-1.5 tabular-nums">
                      {product.price
                        ? `${Number(product.price).toLocaleString()} XAF`
                        : t("search_hero.available", "Disponible")}
                    </p>
                  </div>

                  <div className="mt-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => handleQuickOrder(e, product)}
                      className="flex-1 min-h-[36px] px-2.5 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white text-[11px] font-bold flex items-center justify-center gap-1 transition active:scale-95"
                    >
                      <ShoppingBag size={12} />
                      <span>{t("home_banner.order_btn", "Commander")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleQuickAdd(e, product)}
                      aria-label={t("home_banner.add_to_cart_aria", {
                        name: product.commercial_name || product.name,
                        defaultValue: `Ajouter ${product.commercial_name || product.name} au panier`,
                      })}
                      className="w-[36px] h-[36px] shrink-0 rounded-full bg-[#E7F1F1] dark:bg-[#062625] hover:bg-[#D7F1EA] text-[#0E7673] dark:text-[#38B794] flex items-center justify-center transition active:scale-95"
                    >
                      <Plus size={16} strokeWidth={2.5} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="p-6 bg-white dark:bg-[#0A3D3B] border border-dashed border-[#9FC8C7] dark:border-[#145250] rounded-2xl text-center space-y-2">
            <p className="text-sm font-bold text-[#0A3D3B] dark:text-white">
              {t("search_hero.no_products_category", "Aucun produit actuellement dans cette catégorie")}
            </p>
            <p className="text-xs text-[#5C807F] dark:text-[#9FC8C7] max-w-xs mx-auto">
              {t(
                "search_hero.use_search_or_upload",
                "Utilisez la recherche ou scannez votre ordonnance pour commander."
              )}
            </p>
          </div>
        )}

        <div className="pt-4">
          <button
            type="button"
            id="btn-explore-full-catalog"
            onClick={() => navigate("/patient/search")}
            className="w-full min-h-[46px] py-3 bg-white dark:bg-[#0A3D3B] hover:bg-[#E7F1F1] dark:hover:bg-[#0E4A47] text-[#0E7673] dark:text-[#38B794] border border-[#CFE4E3] dark:border-[#145250] rounded-full font-bold text-xs transition flex items-center justify-center gap-2"
          >
            <Search size={15} />
            <span>{t("search_hero.explore_full_catalog", "Voir tout le catalogue")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

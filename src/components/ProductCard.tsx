import React from "react";
import { Heart, Plus, ShoppingBag } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { formatCurrency } from "../lib/utils";
import { useTranslation } from "react-i18next";
import { useCart } from "./CartProvider";
import { getCategoryIcon } from "../lib/icons";

export interface ProductCardProps {
  key?: React.Key;
  product: any;
  basePath?: string;
  onClick?: (product: any) => void;
  showSaleBadge?: boolean;
  onHeartClick?: (e: React.MouseEvent, product: any) => void;
  isWishlisted?: boolean;
  showQuickOrder?: boolean;
}

export function ProductCard({
  product,
  basePath,
  onClick,
  onHeartClick,
  isWishlisted = false,
  showQuickOrder = false,
}: ProductCardProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { addToCart } = useCart();

  const handleClick = () => {
    if (onClick) {
      onClick(product);
    } else if (basePath) {
      navigate(`${basePath}/${product.id}`);
    }
  };

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    addToCart({
      id: product.id,
      name: product.commercial_name || product.name || t('medicine_fallback', 'Médicament'),
      price: parseFloat(product.price) || 0,
      imageUrl: product.image_url || product.imageUrl || product.image,
      pharmacyId: product.pharmacyId || product.pharmacy_id || 'default',
      pharmacyName: product.pharmacyName || t('partner_pharmacy', 'Pharmacie Partenaire'),
      requiresPrescription: String(product.requires_prescription || product.is_prescription_required).toLowerCase() === 'true'
    }, 1);
  };

  const handleQuickOrder = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigate(`/patient/checkout/${product.id}`);
  };

  const title = product.commercial_name || product.name || t('unnamed_product', 'Produit sans nom');
  const imgUrl = product.image_url || product.imageUrl || product.ImageURL || product.image || product.Image;

  return (
    <div 
      onClick={handleClick}
      className="bg-white dark:bg-[#0A3D3B] border border-[#CFE4E3] dark:border-[#145250] rounded-2xl p-3 flex flex-col relative cursor-pointer hover:border-[#0E7673] hover:shadow-sm transition-all h-full"
    >
      {/* Heart Top Right */}
      {onHeartClick && (
        <button 
          type="button"
          onClick={(e) => onHeartClick(e, product)}
          aria-label="Favori"
          className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-white/90 dark:bg-[#062625]/90 flex items-center justify-center shadow-xs"
        >
          <Heart size={16} fill={isWishlisted ? "#F43F5E" : "none"} className={isWishlisted ? "text-rose-500" : "text-[#5C807F] dark:text-[#9FC8C7] hover:text-[#0E7673]"} strokeWidth={isWishlisted ? 0 : 2} />
        </button>
      )}

      {/* Product Image */}
      <div className="w-full aspect-[4/3] mb-2.5 flex items-center justify-center p-2 relative bg-[#F5FAFA] dark:bg-[#062625] rounded-xl overflow-hidden">
         {imgUrl ? (
           <img 
             src={imgUrl} 
             alt={title} 
             className="w-full h-full object-contain drop-shadow-sm"
             referrerPolicy="no-referrer"
             onError={(e) => {
               (e.target as HTMLElement).style.display = 'none';
             }}
           />
         ) : (
           <div className="text-[#0E7673] dark:text-[#38B794]">
             {getCategoryIcon(product.category, 32)}
           </div>
         )}
      </div>

      {/* Info Section */}
      <div className="mt-auto flex flex-col">
        <h3 className="font-bold text-[#0A3D3B] dark:text-white text-xs sm:text-sm line-clamp-1">
          {title}
        </h3>
        {(product.dosage || product.dci) && (
          <p className="text-[11px] text-[#5C807F] dark:text-[#9FC8C7] line-clamp-1 mt-0.5">
            {product.dosage || product.dci}
          </p>
        )}

        {showQuickOrder ? (
          <>
            <span className="font-extrabold text-[#0E7673] dark:text-[#38B794] text-sm tabular-nums mt-1.5">
              {formatCurrency(parseFloat(product.price) || 0)}
            </span>
            <div className="mt-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleQuickOrder}
                className="flex-1 min-h-[38px] px-2.5 rounded-full bg-[#0E7673] hover:bg-[#0A5A58] text-white text-[11px] font-bold flex items-center justify-center gap-1 transition active:scale-95"
              >
                <ShoppingBag size={12} />
                <span>Commander</span>
              </button>
              <button
                type="button"
                onClick={handleAddToCart}
                aria-label={`Ajouter ${title} au panier`}
                className="w-[38px] h-[38px] rounded-full bg-[#E7F1F1] dark:bg-[#062625] hover:bg-[#D7F1EA] flex items-center justify-center text-[#0E7673] dark:text-[#38B794] active:scale-95 transition-all shrink-0"
              >
                <Plus size={16} strokeWidth={2.5} />
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-end justify-between mt-2">
            <span className="font-bold text-[#0E7673] dark:text-[#38B794] text-base tabular-nums">
              {formatCurrency(parseFloat(product.price) || 0)}
            </span>
            
            <button 
              type="button"
              onClick={handleAddToCart}
              aria-label={`Ajouter ${title} au panier`}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0E7673] flex items-center justify-center text-white shadow-sm hover:bg-[#0A5A58] active:scale-95 transition-all shrink-0"
            >
              <Plus size={20} strokeWidth={2.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

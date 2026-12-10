import { useId } from "react";

import { getThaiCategoryName } from "../services/categoryNames";
import { isCategoryColorKey } from "../types/category";
import { CategoryThaiName } from "./CategoryThaiName";
import { CategoryVisual } from "./CategoryVisual";
import { CategoryTypeBadge } from "./CategoryTypeBadge";
import type { CategoryType } from "../types/category";

type CategoryTileProps = {
  category: {
    name: string;
    name_thai?: string | null;
    icon_key: string;
    color_key: string;
    image_url?: string | null;
    category_type?: CategoryType;
  };
  size?: "regular" | "compact";
  variant?: "default" | "selection";
  isDisabled?: boolean;
  showLabel?: boolean;
  onSelect?: () => void;
};

export function CategoryTile({
  category,
  size = "regular",
  variant = "default",
  isDisabled = false,
  showLabel = true,
  onSelect,
}: CategoryTileProps) {
  const thaiNameId = useId();
  const hasThaiName = showLabel && Boolean(getThaiCategoryName(category));
  const colorKey = isCategoryColorKey(category.color_key) ? category.color_key : "gray";
  const isSelection = variant === "selection" && showLabel;
  const className = `category-tile category-tile--${size}${isSelection ? " category-tile--selection" : ""}${showLabel ? "" : " category-tile--icon-only"}${isDisabled ? " category-tile--disabled" : ""}`;
  const label = showLabel ? (
    <span className="category-tile__label">
      <strong>{category.name}</strong>
      <CategoryThaiName category={category} id={thaiNameId} />
    </span>
  ) : null;
  const content = (
    <>
      <CategoryVisual icon={category.icon_key} imageUrl={category.image_url} name={category.name} />
      {isSelection ? (
        <span className="category-tile__overlay">
          {label}
          {category.category_type ? <CategoryTypeBadge dotOnly type={category.category_type} /> : null}
        </span>
      ) : (
        <>
          {label}
          {showLabel && category.category_type ? <CategoryTypeBadge compact type={category.category_type} /> : null}
        </>
      )}
    </>
  );

  if (onSelect) {
    return (
      <button
        aria-describedby={hasThaiName ? thaiNameId : undefined}
        aria-label={`Kategorie ${category.name}`}
        className={className}
        data-category-color={colorKey}
        data-has-custom-image={category.image_url ? "true" : "false"}
        disabled={isDisabled}
        onClick={onSelect}
        type="button"
      >
        {content}
      </button>
    );
  }

  return (
    <div
      aria-describedby={hasThaiName ? thaiNameId : undefined}
      aria-label={`Kategorie ${category.name}`}
      className={className}
      data-category-color={colorKey}
      data-has-custom-image={category.image_url ? "true" : "false"}
      role="group"
    >
      {content}
    </div>
  );
}

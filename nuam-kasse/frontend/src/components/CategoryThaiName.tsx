import { getThaiCategoryName } from "../services/categoryNames";

type CategoryThaiNameProps = {
  category: Parameters<typeof getThaiCategoryName>[0];
  id?: string;
};

export function CategoryThaiName({ category, id }: CategoryThaiNameProps) {
  const name = getThaiCategoryName(category);
  return name ? <span className="category-name-thai" id={id} lang="th">{name}</span> : null;
}

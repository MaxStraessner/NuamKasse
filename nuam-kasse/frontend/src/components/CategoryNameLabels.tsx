import type { getVisibleCategoryNames } from "../services/categoryNames";

type CategoryNameLabelsProps = Partial<ReturnType<typeof getVisibleCategoryNames>> & {
  thaiId?: string;
};

export function CategoryNameLabels({ german, thai, thaiId }: CategoryNameLabelsProps) {
  return (
    <>
      {german ? <strong>{german}</strong> : null}
      {thai ? <span className="category-name-thai" id={thaiId} lang="th">{thai}</span> : null}
    </>
  );
}

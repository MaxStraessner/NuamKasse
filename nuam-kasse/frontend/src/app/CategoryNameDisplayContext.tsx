import { createContext, useContext, type PropsWithChildren } from "react";

import type { CategoryNameVisibility } from "../types/category";
import { useAuth } from "./AuthContext";

const defaultVisibility: CategoryNameVisibility = { german: true, thai: true };

const CategoryNameDisplayContext = createContext({ visibility: defaultVisibility });

export function CategoryNameDisplayProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const visibility = user?.category_name_visibility ?? defaultVisibility;

  return (
    <CategoryNameDisplayContext.Provider value={{ visibility }}>
      {children}
    </CategoryNameDisplayContext.Provider>
  );
}

export function useCategoryNameDisplay() {
  return useContext(CategoryNameDisplayContext);
}

import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";

import type { CategoryNameVisibility } from "../services/categoryNames";

const storageKey = "nuam-kasse:category-name-languages";
const defaultVisibility: CategoryNameVisibility = { german: true, thai: true };

const CategoryNameDisplayContext = createContext<{
  visibility: CategoryNameVisibility;
  setLanguageVisible: (language: keyof CategoryNameVisibility, visible: boolean) => void;
}>({
  visibility: defaultVisibility,
  setLanguageVisible: () => {},
});

function parseVisibility(stored: string | null): CategoryNameVisibility {
  try {
    const value = stored ? JSON.parse(stored) : null;
    return {
      german: typeof value?.german === "boolean" ? value.german : defaultVisibility.german,
      thai: typeof value?.thai === "boolean" ? value.thai : defaultVisibility.thai,
    };
  } catch {
    return defaultVisibility;
  }
}

function readVisibility(): CategoryNameVisibility {
  try {
    return parseVisibility(window.localStorage.getItem(storageKey));
  } catch {
    return defaultVisibility;
  }
}

export function CategoryNameDisplayProvider({ children }: PropsWithChildren) {
  const [visibility, setVisibility] = useState(readVisibility);

  useEffect(() => {
    function syncVisibility(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) {
        setVisibility(parseVisibility(event.newValue));
      }
    }

    window.addEventListener("storage", syncVisibility);
    return () => window.removeEventListener("storage", syncVisibility);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(visibility));
    } catch {
      // The settings remain available in memory when storage is disabled.
    }
  }, [visibility]);

  function setLanguageVisible(language: keyof CategoryNameVisibility, visible: boolean) {
    setVisibility((current) => ({ ...current, [language]: visible }));
  }

  return (
    <CategoryNameDisplayContext.Provider value={{ visibility, setLanguageVisible }}>
      {children}
    </CategoryNameDisplayContext.Provider>
  );
}

export function useCategoryNameDisplay() {
  return useContext(CategoryNameDisplayContext);
}

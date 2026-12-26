import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import id from "./i18n/id";
import en from "./i18n/en";

const STORAGE_KEY = "appLanguage";
const DICTIONARIES = { id, en };

const resolveKey = (obj, path) => {
  if (!obj || !path) return undefined;
  return String(path)
    .split(".")
    .reduce(
      (acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined),
      obj,
    );
};

const LanguageContext = createContext({
  language: "id",
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key) => key,
  tc: (category) => category,
});

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState("id");

  useEffect(() => {
    const loadLanguage = async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved === "id" || saved === "en") {
          setLanguageState(saved);
        }
      } catch (_) {
        // Fallback ke default "id"
      }
    };
    loadLanguage();
  }, []);

  const setLanguage = useCallback(async (nextLang) => {
    if (nextLang !== "id" && nextLang !== "en") return;
    setLanguageState(nextLang);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, nextLang);
    } catch (_) {
      // Pilihan tetap aktif di sesi berjalan
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((prev) => {
      const next = prev === "id" ? "en" : "id";
      AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const t = useCallback(
    (key, params) => {
      const template =
        resolveKey(DICTIONARIES[language], key) ??
        resolveKey(DICTIONARIES.id, key) ??
        key;
      if (typeof template !== "string") return key;
      if (!params) return template;
      return template.replace(/\{\{(\w+)\}\}/g, (_, k) =>
        params[k] !== undefined && params[k] !== null ? String(params[k]) : "",
      );
    },
    [language],
  );

  // Helper khusus menerjemahkan label kategori tanpa mengubah nilai filter database
  const tc = useCallback(
    (rawCategory) => {
      const clean = String(rawCategory || "").trim();
      if (!clean) return "";
      const dict = DICTIONARIES[language]?.categories || {};
      const matchKey = Object.keys(dict).find(
        (k) => k.toLowerCase() === clean.toLowerCase(),
      );
      return matchKey ? dict[matchKey] : clean;
    },
    [language],
  );

  const value = useMemo(
    () => ({ language, setLanguage, toggleLanguage, t, tc }),
    [language, setLanguage, toggleLanguage, t, tc],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);

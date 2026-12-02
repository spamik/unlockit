// Doplníš později: odkaz na zdrojový kód a na „kup mi pivo".
export const SOURCE_URL = "https://gitlab.com/"; // TODO: doplnit odkaz na repozitář
export const BEER_URL = ""; // TODO: doplnit odkaz na „kup mi pivo" (prázdné = skryto)

export const MIN_AGE_YEARS = 15;
export const MAX_AGE_YEARS = 110;

// Absolute bounds for the age-range slider (the user may widen past the defaults).
export const AGE_FLOOR = 1;
export const AGE_CEIL = 120;

import { SearchSettings } from "./crack/types";

// The broadest ("try everything") configuration — the default on first load and
// the target of the "Zkusit úplně vše" reset.
export const DEFAULT_SETTINGS: SearchSettings = {
  scope: "both",
  gender: "both",
  slash: "both",
  minAge: MIN_AGE_YEARS,
  maxAge: MAX_AGE_YEARS,
};

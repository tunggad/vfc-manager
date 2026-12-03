import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["vi", "de"],
  defaultLocale: "vi",
});

export type Locale = (typeof routing.locales)[number];

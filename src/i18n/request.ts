import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";
import { DEFAULT_TZ } from "@/domain/time";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;
  return {
    locale,
    // Dates and times are always shown in the group's time zone, wherever the server runs.
    timeZone: process.env.APP_TIMEZONE || DEFAULT_TZ,
    messages: (await import(`./messages/${locale}.json`)).default,
  };
});

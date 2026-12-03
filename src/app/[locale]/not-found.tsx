import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations("notFound");
  return (
    <section className="card mx-auto max-w-sm space-y-3 text-center">
      <p className="text-5xl">🥅</p>
      <h1 className="text-xl font-bold">{t("title")}</h1>
      <Link href="/" className="btn">{t("back")}</Link>
    </section>
  );
}

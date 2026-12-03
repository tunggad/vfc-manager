import { setRequestLocale } from "next-intl/server";
import { JoinForm } from "./JoinForm";

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ code?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { code } = await searchParams;
  return <JoinForm initialCode={code ?? ""} />;
}

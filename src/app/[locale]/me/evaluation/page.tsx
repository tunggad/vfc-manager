import { setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { requiredSets } from "@/domain/positions";
import { getCurrentMember } from "@/server/auth";
import { getSelfRatings, positionsOf } from "@/server/players";
import { EvaluationForm } from "./EvaluationForm";

export default async function EvaluationPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  if (!me) return redirect({ href: "/login", locale });
  const positions = positionsOf(me);
  if (positions.length === 0) return redirect({ href: "/me/profile", locale });
  return <EvaluationForm positions={positions} sets={requiredSets(positions)} initial={getSelfRatings(me.id)} />;
}

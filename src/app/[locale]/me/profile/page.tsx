import { setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getCurrentMember } from "@/server/auth";
import { ProfileForm } from "./ProfileForm";

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  if (!me) return redirect({ href: "/login", locale });
  return (
    <ProfileForm
      initial={{
        displayName: me.displayName,
        shirtNumber: me.shirtNumber,
        heightCm: me.heightCm,
        weightKg: me.weightKg,
        position1: me.position1,
        position2: me.position2,
      }}
    />
  );
}

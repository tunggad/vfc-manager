import { setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getCurrentMember } from "@/server/auth";
import { ProfileForm } from "./ProfileForm";
import { AvatarEditor } from "./AvatarEditor";
import { PlayerCard } from "@/components/PlayerCard";
import { getPlayer } from "@/server/players";
import { aiStatus } from "@/server/ai";
import { artQuota } from "@/server/art-quota";
import { getTranslations } from "next-intl/server";

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  if (!me) return redirect({ href: "/login", locale });
  const t = await getTranslations("avatar");
  const player = getPlayer(me.id)!;
  return (
    <div className="space-y-6">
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
    <section className="card mx-auto max-w-3xl space-y-4" aria-labelledby="card-title">
      <div>
        <h1 id="card-title" className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-sm text-slate-600">{t("intro")}</p>
      </div>
      <div className="grid gap-6 md:grid-cols-[auto_1fr]">
        <div className="flex justify-center md:block">
          <PlayerCard player={player} />
        </div>
        <AvatarEditor
          hasPhoto={!!me.avatarFile}
          hasArt={!!(me.avatarFile && me.cardArtFile)}
          loveText={me.loveText ?? ""}
          kit={me.vfcKit}
          jerseyLabel={me.jersey?.label ?? null}
          aiImage={aiStatus().image}
          artQuota={artQuota(me.id)}
        />
      </div>
    </section>
    </div>
  );
}

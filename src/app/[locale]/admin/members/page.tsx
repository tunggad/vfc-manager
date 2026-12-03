import { asc } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getDb } from "@/db/client";
import { members } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { getCurrentMember } from "@/server/auth";
import { AddMemberForm } from "./AddMemberForm";
import { MemberActions } from "./MemberActions";

const STATUS_STYLE = {
  ACTIVE: "bg-pitch-100 text-pitch-700",
  INVITED: "bg-amber-100 text-amber-800",
  INACTIVE: "bg-slate-200 text-slate-600",
} as const;

export default async function MembersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  if (!me) return redirect({ href: "/login", locale });
  if (me.role !== "ADMIN") return redirect({ href: "/", locale });

  const t = await getTranslations();
  const list = getDb().select().from(members).orderBy(asc(members.displayName)).all();

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">{t("admin.membersTitle")}</h1>
        <span className="text-sm text-slate-500">{t("admin.count", { count: list.length })}</span>
      </div>

      <AddMemberForm />

      <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {list.map((m) => (
          <li key={m.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {m.displayName}
                {m.id === me.id && <span className="ml-1 text-sm font-normal text-slate-500">({t("admin.you")})</span>}
              </p>
              <p className="text-sm text-slate-500">
                {m.username ? `@${m.username}` : "—"}
                <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[m.status]}`}>
                  {t(`statuses.${m.status}`)}
                </span>
              </p>
            </div>
            <MemberActions member={{ id: m.id, role: m.role, status: m.status }} isSelf={m.id === me.id} />
          </li>
        ))}
      </ul>
    </div>
  );
}

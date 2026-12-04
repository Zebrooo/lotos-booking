// Главная по макетам Main (десктоп) и M-Main (телефон): поиск, специальности,
// анализы, врачи; у вошедшего — ближайший приём и новые документы.
// ?spec=Терапевт — список врачей специальности (на телефоне вместо специальностей),
// ?perenos=<токен> — перенос записи из кабинета.
import { app } from "@/lib/app";
import { listDoctorCards } from "@/lib/queries/doctors";
import { currentBrief } from "@/lib/cabinet/session-view";
import { LAB_GROUPS } from "@/lib/pricing/lab-groups";
import { plural } from "@/lib/format";
import { specialties, type HomeDoctor } from "@/lib/home/specialties";
import { HomeView, type HomePatient } from "@/components/home/home";

export default async function Home(props: PageProps<"/">) {
  const params = await props.searchParams;
  const perenos = typeof params.perenos === "string" && /^[A-Za-z0-9_-]{21}$/.test(params.perenos) ? params.perenos : null;
  const { sql, adapters } = app();
  const cards = await listDoctorCards(sql, adapters.clock);
  const doctors: HomeDoctor[] = cards.map(c => ({ id: c.id, surname: c.surname, given: c.given, spec: c.spec, hasGroup: c.hasGroup,
    nearest: c.nearest, nearestAt: c.nearestAt?.getTime() ?? null, services: c.services.map(s => ({ name: s.name, priceKopecks: s.priceKopecks })) }));
  const specs = specialties(doctors);
  const spec = typeof params.spec === "string" && specs.some(s => s.name === params.spec) ? params.spec : null;

  // У вошедшего — лёгкая сводка (ближайшая запись и новые документы), без полного кабинета.
  const brief = await currentBrief();
  const patient: HomePatient | null = brief && {
    firstName: brief.owner.firstName,
    next: brief.next,
    docs: brief.newDocs > 0
      ? { count: brief.newDocs, label: `${brief.newDocs} ${plural(brief.newDocs, "новый документ", "новых документа", "новых документов")}`, titles: brief.newDocTitles.join(" · ") }
      : null,
  };
  return (
    <HomeView key={spec ?? ""} doctors={doctors} specs={specs} spec={spec} reschedule={perenos} patient={patient}
      labGroups={LAB_GROUPS.map(g => ({ id: g.id, label: g.label }))} />
  );
}

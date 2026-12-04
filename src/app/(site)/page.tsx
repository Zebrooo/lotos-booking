// Главная по макетам Main (десктоп) и M-Main (телефон): поиск, специальности,
// анализы, врачи; у вошедшего — ближайший приём и новые документы.
// ?spec=Терапевт — список врачей специальности (на телефоне вместо специальностей),
// ?perenos=<токен> — перенос записи из кабинета.
import { app } from "@/lib/app";
import { listDoctorCards } from "@/lib/queries/doctors";
import { currentPhone } from "@/lib/cabinet/session-view";
import { cabinetData } from "@/lib/cabinet/data";
import { cabinetViewModel } from "@/lib/cabinet/view-model";
import { LAB_GROUPS } from "@/lib/pricing/lab-groups";
import { plural } from "@/lib/format";
import { specialties, type HomeDoctor } from "@/lib/home/specialties";
import { HomeView, type HomePatient } from "@/components/home/home";

export default async function Home(props: PageProps<"/">) {
  const params = await props.searchParams;
  const perenos = typeof params.perenos === "string" && /^[A-Za-z0-9_-]{21}$/.test(params.perenos) ? params.perenos : null;
  const { sql, adapters, config } = app();
  const cards = await listDoctorCards(sql, adapters.clock);
  const doctors: HomeDoctor[] = cards.map(c => ({ id: c.id, surname: c.surname, given: c.given, spec: c.spec, hasGroup: c.hasGroup,
    nearest: c.nearest, nearestAt: c.nearestAt?.getTime() ?? null, services: c.services.map(s => ({ name: s.name, priceKopecks: s.priceKopecks })) }));
  const specs = specialties(doctors);
  const spec = typeof params.spec === "string" && specs.some(s => s.name === params.spec) ? params.spec : null;

  const phone = await currentPhone();
  const data = phone ? await cabinetData(sql, adapters.clock, phone) : null;
  let patient: HomePatient | null = null;
  if (data) {
    const vm = cabinetViewModel(data, adapters.clock.now(), { address: config.clinic.address });
    const next = vm.visits.find(v => v.kind === "up");
    const fresh = vm.docs.filter(d => d.isNew);
    patient = {
      firstName: data.owner.firstName,
      next: next ? { who: data.people.length > 1 ? next.whoName : null, when: next.nextWhen, line: next.overviewLine, payLabel: next.payLabel, rescheduleHref: next.rescheduleHref } : null,
      docs: fresh.length ? { count: fresh.length, label: `${fresh.length} ${plural(fresh.length, "новый документ", "новых документа", "новых документов")}`, titles: fresh.slice(0, 2).map(d => d.title).join(" · ") } : null,
    };
  }
  return (
    <HomeView key={spec ?? ""} doctors={doctors} specs={specs} spec={spec} reschedule={perenos} patient={patient}
      labGroups={LAB_GROUPS.map(g => ({ id: g.id, label: g.label }))} />
  );
}

import { notFound, redirect } from "next/navigation";
import { app } from "@/lib/app";
import { codeStep } from "@/lib/usecases/code-step";
import { Stepper, Main } from "@/components/site/stepper";
import { CodeForm } from "@/components/booking/code-form";
import { confirmCodeAction, resendCodeAction, changeNumberAction } from "./actions";
import { DEMO_CODE } from "@/lib/demo";
import { getBookingView } from "@/lib/queries/booking-view";
import { localDay } from "@/domain/time";
import { nearestLabel, rub, shortName } from "@/lib/format";

export default async function CodePage(props: PageProps<"/zapis/[token]/kod">) {
  const { token } = await props.params;
  const { sql, adapters } = app();
  const step = await codeStep(sql, adapters.clock, token);
  if (!step) notFound();
  if (step.verified || step.status !== "held") redirect(`/zapis/${token}`);
  const v = await getBookingView(sql, adapters.clock, token);
  const today = localDay(adapters.clock.now());
  const when = v ? nearestLabel(v.startsAt, today) : "";
  const summary = v ? {
    title: `${when.charAt(0).toUpperCase() + when.slice(1)} · ${v.isLab ? v.doctor.title : shortName(v.doctor.title)}`,
    sub: `${v.service.title} · ${rub(v.priceKopecks)} · пациент ${v.patientName}`,
  } : null;
  const changeNumber = changeNumberAction.bind(null, token);
  return (
    <>
      <Stepper step={3} firstLabel={step.isLab ? "Анализы" : "Врач"} mobile={{ n: 3, label: "Код" }} backHref={changeNumber} />
      <Main>
        <section style={{ maxWidth: 560, display: "flex", flexDirection: "column", gap: 24 }}>
          <CodeForm phone={step.phoneMasked} cta={step.payMode === "online" ? "Подтвердить и перейти к оплате" : "Подтвердить и забронировать"} summary={summary}
            resendAt={step.resendAt.toISOString()} devHint={step.codeVia === "log"} call={adapters.sms.name === "ucaller"} demoCode={adapters.deliverCode && step.codeVia === "log" ? DEMO_CODE : null}
            confirm={confirmCodeAction.bind(null, token)} resend={resendCodeAction.bind(null, token)} changeNumber={changeNumber} />
        </section>
      </Main>
    </>
  );
}

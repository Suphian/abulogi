"use client";

import { useMemo, useRef, useState } from "react";
import { Money } from "@/components";
import { useNow, useRun } from "@/data";
import { parcelsFor, type Text2 } from "@/domain";
import { maxOrders, previewOrders } from "@/domain/orders";
import { pickupPlacesFor } from "@/domain/pickups";
import { normalized } from "@/domain/rules";
import { errorText, useLang } from "@/i18n";
import { Button, DataTable, Field, Ltr, Notice, Row, Section, Stack, Text, TextInput, Workspace } from "@/ui";
import { pickupQrPath } from "../pickupQr";
import { chosenPlace, pickupChoice } from "../places/choice";
import { PickupLine } from "../places/PickupMenu";
import { pickupAvailable } from "../presentation";
import { useShop } from "../shop";
import { words } from "../strings";
import { orders } from "./parse";
import { batch as w, headers, sample } from "./strings";
import type { SheetRow } from "./workbook";

export function ImportOrders() {
  const { state, actor, shopId, allowed } = useShop();
  const { t, lang } = useLang();
  const now = useNow();
  const run = useRun();
  const [source, setSource] = useState<SheetRow[]>([]);
  const [error, setError] = useState<Text2>();
  const [saved, setSaved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [pickup, setPickup] = useState("");
  const places = pickupPlacesFor(state, actor);
  const revision = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const areas = state.areas.filter(a => a.active && !a.paused && a.localities.length);
  const columns = Object.values(headers).map(h => t(h));
  const review = useMemo(() => {
    if (!source.length) return [];
    const parsed = orders(source, state.areas);
    const checks = previewOrders(state, actor, parsed.map(r => r.draft), now);
    return parsed.map((row, i) => {
      const detail = checks[i];
      const missing = detail?.field === "invoiceNumber" ? headers.invoice :
        detail?.field === "name" ? headers.name : detail?.field === "landmark" ? headers.landmark :
          detail?.field === "contents" ? headers.contents : undefined;
      return { ...row, missing, problem: row.problem ?? (detail && errorText[detail.code]) };
    });
  }, [state, actor, now, source]);
  const ready = review.length > 0 && review.every(row => !row.problem);
  const savedParcels = saved.length ? parcelsFor(state, actor).filter(p => p.shopId === shopId && saved.includes(p.id)) : [];
  const waiting = savedParcels.filter(pickupAvailable).map(p => p.id);

  function replace(rows: SheetRow[]) {
    orders(rows, state.areas);
    setSource(rows);
    setError(rows.length < 2 ? w.blank : undefined);
  }

  async function read(file: File) {
    const rev = ++revision.current;
    setBusy(true);
    setSource([]);
    setError(undefined);
    try {
      const { readWorkbook } = await import("./workbook");
      const rows = await readWorkbook(file);
      if (rev === revision.current) replace(rows);
    } catch {
      if (rev === revision.current) setError(w.invalid);
    } finally {
      if (rev === revision.current) setBusy(false);
    }
  }

  async function template() {
    const { workbook } = await import("./workbook");
    const places = areas.flatMap(a => a.localities.map(l => [t(a.name), t(l)]));
    workbook([t(w.sheet), t(w.list)], columns, [
      [t(headers.phone), t(w.phone)], [t(headers.size), t(w.size)], [t(headers.payment), t(w.methods)],
      [t(headers.amount), t(w.amount)],
      [], [t(headers.area), t(headers.town)], ...places,
    ], lang === "ar");
  }

  function example() {
    if (input.current) input.current.value = "";
    const area = areas[0];
    replace([{ line: 1, fields: columns }, ...[sample.first, sample.second].map((name, i) => ({
      line: i + 2, fields: ["DEMO-" + (state.nextParcelNumber + i), t(name), "059900001" + i,
        t(area.name), t(area.localities[0]), t(sample.landmark), t(sample.contents), t(sample.small),
        t(i ? sample.prepaid : sample.cod), i ? "90" : "150"],
    }))]);
  }

  function submit() {
    if (!ready || saved.length) return;
    const result = run({ type: "importOrders", rows: review.map(row => ({ ...row.draft, pickup: pickupChoice(pickup) })) });
    if (!result.ok) return setError(errorText[result.error.code]);
    const index = new Map(parcelsFor(result.value, actor).filter(p => p.shopId === shopId && p.status !== "cancelled")
      .map(p => [normalized(p.invoiceNumber), p.id]));
    setSaved(review.map(row => index.get(normalized(row.draft.invoiceNumber))!));
    setSource([]);
    setError(undefined);
  }

  return <Workspace width="reading" title={t(w.title)} back={{ label: t(words.newParcel), href: "/shop/new" }}>
    {!!saved.length ? <Stack gap={4}>
      <Notice tone="good" title={t(w.created) + " · " + saved.length} />
      <Button href={pickupQrPath(saved)}>{t(w.show)}</Button>
      {waiting.length > 0 ? <Button variant="secondary" onClick={() =>
        run({ type: "requestPickup", parcelIds: waiting }, { success: w.requested })}>{t(w.request)}</Button>
        : <Text tone="good">{t(w.requested)}</Text>}
      <Button variant="quiet" href="/shop/shipments">{t(words.shipments)}</Button>
    </Stack> : <Stack gap={5}>
      <Text tone="muted">{t(w.instructions)}</Text>
      <Row className="flex-wrap">
        <Button variant="secondary" onClick={template}>{t(w.download)}</Button>
        {!!areas.length && <Button disabled={busy} variant="quiet" onClick={example}>{t(w.sample)}</Button>}
      </Row>
      <Field label={t(w.file)} hint={t(w.hint, { count: maxOrders })} error={error && t(error)}>
        <TextInput ref={input} type="file" accept=".xlsx,.csv" onChange={e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (file) void read(file);
        }} />
      </Field>
      {!!review.length && <Section title={t(w.preview) + " · " + review.length}>
        {!ready && <Notice tone="warn" title={t(w.check)} />}
        <PickupLine place={chosenPlace(pickup, places) ?? places[0]} onChange={setPickup} />
        <DataTable rows={review} rowKey={r => r.line} label={t(w.preview)} columns={[
          { key: "line", header: t(w.row), cell: r => r.line },
          { key: "invoice", header: t(headers.invoice), primary: true, cell: r => <Ltr>{r.draft.invoiceNumber}</Ltr> },
          { key: "name", header: t(headers.name), cell: r => <bdi>{r.draft.buyer.name}</bdi> },
          { key: "town", header: t(headers.town), cell: r => t(r.draft.buyer.locality) },
          { key: "payment", header: t(headers.payment), cell: r => r.draft.payment === "prepaid" ? t(sample.prepaid)
            : Number.isFinite(r.draft.amountDueAgorot) && <Money agorot={r.draft.amountDueAgorot} /> },
          { key: "check", header: t(w.result), cell: r => <Text tone={r.problem ? "bad" : "good"}>
            {r.missing && t(r.missing) + " · "}{t(r.problem ?? w.ready)}</Text> },
        ]} />
        <Button disabled={!ready || !allowed("importOrders")} onClick={submit}>{t(w.submit, { count: review.length })}</Button>
      </Section>}
    </Stack>}
  </Workspace>;
}

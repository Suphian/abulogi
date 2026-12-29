"use client";

import { useMemo, useRef, useState } from "react";
import { Money } from "@/components";
import { useNow, useRun } from "@/data";
import { parcelsFor, pricesFor, type Text2 } from "@/domain";
import { importedPickup, maxOrders, previewOrders } from "@/domain/orders";
import { pickupPlacesFor } from "@/domain/pickups";
import { normalized } from "@/domain/rules";
import { errorText, formatDay, formatTime, useLang } from "@/i18n";
import { Button, DataTable, Field, Ltr, Notice, Row, Section, Stack, Text, TextInput, Workspace } from "@/ui";
import { pickupQrPath } from "../pickupQr";
import { PickupLine } from "../places/PickupMenu";
import { useShop } from "../shop";
import { words } from "../strings";
import { orders } from "./parse";
import { batch as w, headers, sample } from "./strings";
import type { SheetRow } from "./workbook";

const fieldHeaders: Partial<Record<string, Text2>> = {
  invoiceNumber: headers.invoice, name: headers.name, landmark: headers.landmark, weight: headers.weight,
  itemAgorot: headers.item, prepaidAgorot: headers.item, feeAgorot: headers.fee,
};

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
  const place = places.find(item => item.id === pickup) ?? places[0];
  const revision = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const areas = state.areas.filter(a => a.active && !a.paused && a.localities.length);
  const columns = Object.values(headers).map(h => t(h));
  const review = useMemo(() => {
    if (!source.length) return [];
    const parsed = orders(source, state.areas).map(row => ({
      ...row, draft: { ...row.draft, pickup: { placeId: place.id } },
    }));
    const checks = previewOrders(state, actor, parsed.map(r => r.draft), now);
    return parsed.map((row, i) => {
      const detail = checks[i];
      const missing = !row.problem && detail?.field ? fieldHeaders[detail.field] : undefined;
      const problem = row.problem ?? (detail && errorText[detail.code]);
      const { itemAgorot, feeAgorot, prepaidAgorot } = row.draft;
      const total = problem ? null : pricesFor(itemAgorot, feeAgorot, state.settings).amountDueAgorot;
      return { ...row, pickupAt: importedPickup(row.draft.pickupAt), missing, problem, item: prepaidAgorot ?? itemAgorot, total };
    });
  }, [state, actor, now, source, place]);
  const ready = review.length > 0 && review.every(row => !row.problem);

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
      [t(headers.phone), t(w.phone)], [t(headers.size), t(w.size)], [t(headers.weight), t(w.weight)],
      [t(headers.payment), t(w.methods)],
      [t(headers.item), t(w.item)], [t(headers.fee), t(w.fee)], [t(headers.pickupAt), t(w.pickupFormat)],
      [], [t(headers.area), t(headers.town)], ...places,
    ], lang === "ar");
  }

  function example() {
    if (input.current) input.current.value = "";
    const area = areas[0];
    replace([{ line: 1, fields: columns }, ...[sample.first, sample.second].map((name, i) => ({
      line: i + 2, fields: ["DEMO-" + (state.nextParcelNumber + i), t(name), "059900001" + i,
        t(area.name), t(area.localities[0]), t(sample.landmark), t(sample.small), "1",
        t(i ? sample.prepaid : sample.cod), "200", "20"],
    }))]);
  }

  function submit() {
    if (!ready || saved.length) return;
    const result = run({ type: "importOrders", rows: review.map(row => row.draft) });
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
        <PickupLine place={place} onChange={setPickup} />
        <DataTable rows={review} rowKey={r => r.line} label={t(w.preview)} columns={[
          { key: "line", header: t(w.row), cell: r => r.line },
          { key: "invoice", header: t(headers.invoice), primary: true, cell: r => <Ltr>{r.draft.invoiceNumber}</Ltr> },
          { key: "name", header: t(headers.name), cell: r => <bdi>{r.draft.buyer.name}</bdi> },
          { key: "town", header: t(headers.town), cell: r => t(r.draft.buyer.locality) },
          { key: "pickupAt", header: t(headers.pickupAt), cell: r => r.pickupAt === undefined ? t(w.asap) :
            r.pickupAt && <>{formatDay(r.pickupAt, lang)} <Ltr>{formatTime(r.pickupAt, lang)}</Ltr></> },
          { key: "item", header: t(headers.item), cell: r => <Stack gap={0}>
            {Number.isFinite(r.item) && <Money agorot={r.item} />}
            {r.draft.payment === "prepaid" && <Text>{t(sample.prepaid)}</Text>}
          </Stack> },
          { key: "fee", header: t(headers.fee), cell: r => Number.isFinite(r.draft.feeAgorot) && <Money agorot={r.draft.feeAgorot} /> },
          { key: "due", header: t(w.due), cell: r => r.total !== null && <Money agorot={r.total} /> },
          { key: "check", header: t(w.result), cell: r => <Text tone={r.problem ? "bad" : "good"}>
            {r.missing && t(r.missing) + " · "}{t(r.problem ?? w.ready)}</Text> },
        ]} />
        <Button disabled={!ready || !allowed("importOrders")} onClick={submit}>
          {review.length === 1 ? t(w.submitOne) : t(w.submit, { count: review.length })}
        </Button>
      </Section>}
    </Stack>}
  </Workspace>;
}

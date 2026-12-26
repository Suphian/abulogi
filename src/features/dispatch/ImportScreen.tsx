"use client";

import { useMemo, useState } from "react";
import { ConfirmDialog, Money, SimulatedNote } from "@/components";
import { parcelsFor, parseCarrierCsv, previewCarrierRows, type CarrierPreviewRow, type CarrierRow } from "@/domain";
import { errorText, parcelEventType, useLang } from "@/i18n";
import { Button, DataTable, EmptyState, Field, FileDrop, Ltr, Notice, Row, Section, Stack, Text, TextArea, Workspace } from "@/ui";
import { Icon } from "@/ui/icons";
import { carrierText, header, sampleRows, validRows } from "./carrier";
import { CsvDownload } from "./CsvDownload";
import { columns, fileWords } from "./import/strings";
import { Failure, useDispatch, useSave } from "./shared";
import { s } from "./strings";

const outcomes = { delivered: parcelEventType.delivered, failed: parcelEventType.attempt_failed, returned: parcelEventType.returned };

export function previewMessage(problem: CarrierPreviewRow["problem"]) {
  switch (problem) {
    case null: return s.ready;
    case "bad_row": return s.badRow;
    case "duplicate_row": return s.duplicate;
    case "not_found": return s.wrongCarrier;
    case "wrong_status": return s.wrongTime;
    default: return errorText[problem];
  }
}

export function ImportScreen() {
  const { t, say, lang, state, actor, now, allowed } = useDispatch();
  // Keep pasted files literal and generated rows separate. The preview and
  // import always use the original signature, even after a language change.
  const [source, setSource] = useState<string | CarrierRow[]>("");
  const text = typeof source === "string" ? source : carrierText(source);
  const [confirm, setConfirm] = useState(false);
  const [readError, setReadError] = useState(false);
  const [imported, setImported] = useState(0);
  const { error, save, reset } = useSave(() => {
    setImported(rows.length);
    setSource("");
    setConfirm(false);
  });
  const preview = useMemo(() => previewCarrierRows(state, actor, parseCarrierCsv(text)), [state, actor, text]);
  const rows = validRows(preview);
  const sample = sampleRows(parcelsFor(state, actor), now);
  const ready = rows.length > 0 && preview.length === rows.length && allowed("importCarrierReport");
  function replace(value: string | CarrierRow[]) {
    reset();
    setReadError(false);
    setSource(value);
    setImported(0);
  }
  return (
    <Workspace width="reading" title={t(s.results)}>
      <Stack gap={5}>
        <SimulatedNote>{t(s.simulated)}</SimulatedNote>
        <FileDrop key={imported} label={t(s.file)} accept=".csv,text/csv" onText={replace}
          onError={() => { replace(""); setReadError(true); }} />
        {readError && <Notice tone="bad" title={t(fileWords.readError)} />}
        {lang === "ar" && typeof source !== "string"
          ? <Button variant="quiet" onClick={() => replace("")}>{t(fileWords.discard)}</Button>
          : <Field label={t(fileWords.paste)}>
              <TextArea rows={4} dir="ltr" spellCheck={false} onChange={e => replace(e.target.value)}
                value={typeof source === "string" ? source : carrierText(source.map(r => ({ ...r, signedBy: say(r.signedBy) })))} />
            </Field>}
        <Row className="justify-between">
          {sample.length ? <Button variant="secondary" onClick={() => replace([...sample, sample[0]])}>
            {t(s.sample)}
          </Button> : <Text tone="muted">{t(s.noSample)}</Text>}
          <CsvDownload text={header + "\r\n"} file="carrier.csv" label={t(s.template)} />
        </Row>
        {imported > 0 && <Row><Icon name="confirmed" play /><Text tone="good">{t(s.imported)} · {imported}</Text></Row>}
        {text.trim() && <Section title={t(s.preview)}>
          <Preview rows={preview} />
          {preview.length > rows.length && rows.length > 0 &&
            <Button variant="secondary" onClick={() => replace(rows)}>{t(s.leaveOut)}</Button>}
          {ready && <Button onClick={() => setConfirm(true)}>{t(s.import)}</Button>}
          {!confirm && <Failure error={error} />}
        </Section>}
        <Section title={t(s.columns)}>
          <DataTable rows={Object.values(columns)} rowKey={row => row[0].en} label={t(s.columns)} columns={[
            { key: "key", header: t(s.column), cell: row => t(row[0]) },
            { key: "value", header: t(s.expected), cell: row => t(row[1]) },
          ]} />
        </Section>
      </Stack>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title={t(s.import)} confirmLabel={t(s.import)}
        onConfirm={() => { if (ready) save({ type: "importCarrierReport", rows }); else setConfirm(false); }}>
        <Stack>
          <Text>{t(s.parcels)} · {rows.length}</Text>
          <Text>{t(s.irreversible)}</Text>
          <Failure error={error} />
        </Stack>
      </ConfirmDialog>
    </Workspace>
  );
}

function Preview({ rows }: { rows: CarrierPreviewRow[] }) {
  const { t, say } = useLang();
  return <DataTable rows={rows} rowKey={r => r.line} label={t(s.preview)} empty={<EmptyState title={t(s.noRows)} />}
    columns={[
      { key: "row", header: t(s.line), cell: r => r.line },
      { key: "id", header: t(s.parcel), primary: true, cell: r => <Ltr>{r.row?.parcelId ?? r.raw.slice(0, 40)}</Ltr> },
      { key: "outcome", header: t(s.outcome), cell: r => r.row && t(outcomes[r.row.outcome]) },
      { key: "signed", header: t(s.signed), cell: r => r.row && <bdi>{say(r.row.signedBy)}</bdi> },
      { key: "amount", header: t(s.amount), cell: r => r.row && <Money agorot={r.row.amountAgorot} /> },
      { key: "check", header: t(s.problem), cell: r => <Text tone={r.problem ? "bad" : "good"}>{t(previewMessage(r.problem))}</Text> },
    ]} />;
}

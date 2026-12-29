"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { photoWords } from "@/components/PackagePhoto/strings";
import { StreetViewLink } from "@/components/links";
import { PlacePhoto } from "@/components/PickupPlace";
import { useRun } from "@/data";
import { photoJpeg, storePhoto } from "@/data/photoStorage";
import { dataStrings } from "@/data/strings";
import type { LatLng, PickupPlace, Text2 } from "@/domain";
import { pickupPlacesFor } from "@/domain/pickups";
import { errorText, useLang, useStoredField } from "@/i18n";
import { Button, Chips, Dialog, Field, IconButton, Notice, PhotoPicker, Select, Stack, TextInput } from "@/ui";
import { Icon } from "@/ui/icons";
import { useShop } from "../shop";
import { words } from "../strings";
import { mapStart } from "./choice";
import { PinField } from "./PinPicker";
import { placesWords as w } from "./strings";

const quickNames = [w.store, w.warehouse, w.home];

/** Set up a pickup location once. There is no <form> here, so it can open from inside one. */
export function PlaceDialog({ place, at: pinned, onSaved, onClose }: {
  place?: PickupPlace; at?: LatLng; onSaved?(id: string): void; onClose(): void;
}) {
  const { state, actor } = useShop();
  const { t, lang } = useLang();
  const run = useRun();
  const [name, setName] = useState(place?.name ?? { en: "", ar: "" });
  const [at, setAt] = useState(place?.at ?? pinned ?? null);
  const [town, setTown] = useState(place?.locality?.en ?? "");
  const landmark = useStoredField(place?.landmark);
  const [picture, setPicture] = useState<{ id: string; blob?: Blob } | null>(place?.photoId ? { id: place.photoId } : null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ field?: string; message: Text2 }>();
  const content = useRef<HTMLDivElement>(null);
  const towns = new Map([...state.areas.filter(area => area.active).flatMap(area => area.localities),
    ...(place?.locality ? [place.locality] : [])].map(item => [item.en, item]));
  const locality = towns.get(town);
  const error = (field: string) => problem?.field === field && t(problem.message);
  const clear = () => setProblem(undefined);
  const known = [...(place ? [place.name] : []), ...quickNames];
  // A ready name stays in both languages. Anything else is kept as typed.
  const named = (text: string) => known.find(item => item[lang] === text) ?? { en: text, ar: text };

  function show(next: typeof problem) {
    setProblem(next);
    content.current?.querySelector<HTMLElement>(`[name="${next?.field}"]`)?.focus();
  }

  async function pick(file: File) {
    setBusy(true);
    const blob = await photoJpeg(file).catch(() => null);
    setBusy(false);
    if (!blob) return setProblem({ field: "photo", message: dataStrings.unreadable });
    setProblem(undefined);
    setPicture({ id: crypto.getRandomValues(new Uint32Array(4)).join("-"), blob });
  }

  function store() {
    const result = run({ type: "savePickupPlace", place: {
      id: place?.id, name: named(t(name).trim()), locality, landmark: landmark.raw, at: at ?? undefined, photoId: picture?.id,
    } }, { success: w.saved });
    if (!result.ok) {
      show({ field: result.error.field, message: result.error.code === "missing_field" ? words.required : errorText[result.error.code] });
      return false;
    }
    // A new place joins the end of the list.
    onSaved?.(place?.id ?? pickupPlacesFor(result.value, actor).at(-1)!.id);
    onClose();
    return true;
  }

  async function save() {
    if (busy) return;
    const empty = content.current?.querySelector<HTMLInputElement | HTMLSelectElement>("input:invalid, select:invalid");
    if (empty) return show({ field: empty.name, message: words.required });
    if (!picture?.blob) return void store();
    setBusy(true);
    try {
      await storePhoto(picture.id, picture.blob, store);
    } catch {
      setProblem({ field: "photo", message: dataStrings.photoStorage });
    } finally {
      setBusy(false);
    }
  }

  function enter(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.defaultPrevented || event.nativeEvent.isComposing ||
      !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    void save();
  }

  return (
    <Dialog open title={t(place ? w.editTitle : w.add)} closeLabel={t(w.close)} onClose={onClose}
      footer={<Button full size="large" busy={busy} onClick={save}>{t(w.save)}</Button>}>
      <div ref={content} onKeyDown={enter} onChange={clear}>
        <Stack gap={4}>
          <Stack gap={2}>
            <Field label={t(w.name)} error={error("name")}>
              <TextInput name="name" required maxLength={60} dir="auto" autoComplete="off" value={t(name)}
                onChange={event => setName(named(event.currentTarget.value))} />
            </Field>
            <Chips label={t(w.quickNames)} value={name.en} options={quickNames.map(item => ({ value: item.en, label: t(item) }))}
              onChange={en => { clear(); setName(quickNames.find(item => item.en === en)!); }} />
          </Stack>
          <PinField name="at" label={t(words.mapPin)} value={at} error={error("at")}
            onChange={at => { clear(); setAt(at); }}
            start={mapStart(state.areas, locality ? { locality } : pickupPlacesFor(state, actor)[0])}>
            {at && <StreetViewLink pin={at} />}
          </PinField>
          <Field label={t(words.locality)} error={error("locality")}>
            <Select name="locality" required value={town} onChange={event => setTown(event.currentTarget.value)}
              options={[{ value: "", label: t(words.choose), disabled: true },
                ...[...towns.values()].map(item => ({ value: item.en, label: t(item) }))]} />
          </Field>
          <Field label={t(words.landmark)} optional={at ? t(words.optional) : undefined} error={error("landmark")}>
            <TextInput name="landmark" required={!at} maxLength={120} dir="auto" autoComplete="off" {...landmark.input} />
          </Field>
          <div className="flex items-center gap-2">
            {picture && <PlacePhoto place={{ name, locality }} picture={picture} />}
            <div className="min-w-0 flex-1">
              <PhotoPicker allowLibrary busy={busy} label={t(picture ? w.newPhoto : w.photo)} hint={t(photoWords.local)}
                error={error("photo") || undefined} onFile={pick} />
            </div>
            {picture && <IconButton label={t(w.removePhoto)} icon={<Icon name="close" />} onClick={() => setPicture(null)} />}
          </div>
          {problem && !["name", "at", "locality", "landmark", "photo"].includes(problem.field ?? "") &&
            <Notice tone="bad" title={t(problem.message)} />}
        </Stack>
      </div>
    </Dialog>
  );
}

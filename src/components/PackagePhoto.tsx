"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useActor, useAppState, useNow, usePackagePhotos } from "@/data";
import { photoStorage } from "@/data/photoStorage";
import { trackFor, type Parcel, type ParcelPhoto, type Text2 } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Dialog, IconButton, Ltr, Photo, PhotoPicker, Row, Stack, Text, Track } from "@/ui";
import { Icon } from "@/ui/icons";
import { When } from "./format";
import { photoWords as w, stageNames } from "./PackagePhoto/strings";
import { trackGroups } from "./ParcelTrack";
import { words } from "./strings";

type Picture = { id: string; photo?: ParcelPhoto & { name?: Text2 }; blob?: Blob; sample?: boolean };

export function PictureView({ picture, onOpen, count, contents, enlarge = w.open }: {
  picture: Picture; onOpen?: () => void; count?: number; contents: string; enlarge?: Text2;
}) {
  const { t } = useLang();
  const { sample, id, blob } = picture;
  const [url, setUrl] = useState<string | null | undefined>(sample ? "/samples/parcel-box.webp" : undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (sample) return;
    let disposed = false;
    let src: string | undefined;
    void (blob ? Promise.resolve(blob) : photoStorage.get(id)).then(data => {
      if (disposed) return;
      if (data) src = URL.createObjectURL(data);
      setUrl(src ?? null);
    }).catch(() => {
      if (!disposed) {
        setFailed(true);
        setUrl(null);
      }
    });
    return () => {
      disposed = true;
      if (src) URL.revokeObjectURL(src);
    };
  }, [id, blob, sample]);

  return <Photo src={url} fallback={t(failed ? w.readError : w.otherDevice)}
    label={onOpen ? t(enlarge, { contents }) : contents} onOpen={onOpen} count={count} />;
}

export function PackagePhoto({ parcel, driver = false, stage, children }: {
  parcel: Parcel; driver?: boolean; stage?: ParcelPhoto["stage"]; children?: ReactNode;
}) {
  const { t, say } = useLang();
  const view = usePackagePhotos(parcel.id);
  const [selected, setSelected] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Text2>();
  if (!view) return children ?? null;

  // The illustration is not a real attachment or a handoff in the parcel history.
  const pictures: Picture[] = view.items.map(photo => ({ id: photo.id, photo }));
  if (parcel.id === "ABU-1020" && !view.pickup) pictures.unshift({ id: "sample", sample: true });
  pictures.push(...view.drafts);
  const latest = pictures.at(-1);
  const index = pictures.findIndex(p => p.id === selected);
  const current = pictures[index];
  const photo = current?.photo;
  const contents = say(parcel.contents);
  const at = stage ?? (view.pickup || parcel.holder.kind === "shop" ? "pickup"
    : parcel.status === "attempt_failed" ? "problem"
    : parcel.status === "out_for_delivery" ? "delivery" : "other");

  const picker = <PhotoPicker label={t(driver ? w.take : w.add)} hint={t(view.pickup ? w.draft : w.local)}
    busy={busy} error={error && t(error)} onFile={async file => {
      setBusy(true);
      setError(undefined);
      try {
        const problem = await view.add(file, at);
        if (problem) setError(problem);
        else setSelected(undefined);
      } finally {
        setBusy(false);
      }
    }} />;

  return (
    <Stack gap={1}>
      {(latest || children) && <div className="flex items-center gap-3">
        {latest && <PictureView key={latest.id} picture={latest} contents={contents}
          count={pictures.length} onOpen={() => setSelected(latest.id)} />}
        <Stack gap={0} className="flex-1">
          {children}
          {latest?.sample && <Text size="small" tone="muted">{t(w.sample)}</Text>}
          {latest?.blob && <Text size="small" tone="muted">{t(w.pending)}</Text>}
        </Stack>
      </div>}
      {(driver || !latest) && picker}
      {current && <Dialog open onClose={() => setSelected(undefined)} closeLabel={t(w.close)} title={t(w.label)}>
        <Stack gap={3}>
          <PictureView key={current.id} picture={current} contents={contents} />
          <div aria-live="polite">
            {photo ? <Row gap={2}>
              {photo.name && <Text strong><bdi>{t(photo.name)}</bdi></Text>}
              <Text>{t(stageNames[photo.stage])}</Text>
              <Text tone="muted"><When at={photo.at} /></Text>
            </Row> : <Text tone="muted">{t(current.sample ? w.sample : w.pending)}</Text>}
          </div>
          {pictures.length > 1 && <Row className="justify-between">
            <IconButton label={t(w.previous)} icon={<Icon name="back" />} disabled={index === 0}
              onClick={() => setSelected(pictures[index - 1].id)} />
            <Ltr>{index + 1} / {pictures.length}</Ltr>
            <IconButton label={t(w.next)} icon={<Icon name="forward" />} disabled={index === pictures.length - 1}
              onClick={() => setSelected(pictures[index + 1].id)} />
          </Row>}
          {!driver && picker}
        </Stack>
      </Dialog>}
    </Stack>
  );
}

/** Merge private events into the same chronological rail. The public buyer
 * timeline never receives a photo, an author or a file id. */
export function PackagePhotoTrack({ parcel, compactTitle }: { parcel: Parcel; compactTitle?: string }) {
  const { lang, t } = useLang();
  const [expanded, setExpanded] = useState(false);
  const now = useNow();
  const events = trackFor(useAppState(), useActor(), parcel.id);
  const photos = usePackagePhotos(parcel.id)?.events ?? [];
  const names = new Map(photos.map(event => [event.id, event.name]));
  const groups = trackGroups([...events, ...photos], parcel.status, lang, now).map(group => ({
    ...group,
    items: group.items.map(item => {
      const name = names.get(String(item.key));
      return name ? { ...item, title: <>{item.title} · <bdi>{t(name)}</bdi></> } : item;
    }),
  }));
  if (!compactTitle) return <Track label={t(words.parcelTrack)} groups={groups} />;
  // Keep the current event and the next move on screen, including their day labels.
  const recent = groups.flatMap(group => {
    if (group.key === "next") return [{ ...group, items: group.items.slice(0, 1) }];
    return group.items.some(item => item.state === "current") ? [{ ...group, items: group.items.slice(-2) }] : [];
  });
  const more = groups.length !== recent.length || groups.some((group, i) => group.items.length !== recent[i].items.length);
  return <>
    <Row className="justify-between" gap={1}>
      <Text as="h2" strong size="lead">{compactTitle}</Text>
      {more && <Button variant="quiet" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {t(expanded ? words.recentTracking : words.fullTracking)}
      </Button>}
    </Row>
    <Track label={t(words.parcelTrack)} groups={expanded ? groups : recent} />
  </>;
}

"use client";

import { useState } from "react";
import { useRun } from "@/data";
import { nextStep, type Parcel } from "@/domain";
import { errorText, useLang } from "@/i18n";
import { Button, Field, Notice, Stack, TextInput, useToast } from "@/ui";
import { usePermission } from "./driver";
import { atHubNext, outstanding, startable, stopPath } from "./route";
import { words } from "./strings";

type MoveType = "markPickedUp" | "arriveAtHub" | "startDelivery";

export function Move({ action, parcels, secondary, onDone, compact }: {
  action: MoveType; parcels: Parcel[]; secondary?: boolean; onDone?: () => void; compact?: boolean;
}) {
  const { t } = useLang();
  const run = useRun();
  const allowed = usePermission();
  const toast = useToast();
  if (!parcels.length || !allowed(action)) return null;

  function move() {
    if (action === "markPickedUp") {
      // Pickup is a single-ID command. Completed scans leave the pickup group
      // even if the next ID was put on hold in another tab.
      for (const parcel of parcels) {
        if (!run({ type: action, parcelId: parcel.id }).ok) return;
      }
      toast(t(words.pickup), "good");
    } else {
      const result = run({ type: action, parcelIds: parcels.map(p => p.id) },
        { success: action === "arriveAtHub" ? words.hubDone : words.started });
      if (!result.ok) return;
    }
    onDone?.();
  }

  const label = action === "markPickedUp" ? words.pickup : action === "arriveAtHub" ? words.hub : words.start;
  return (
    <Button variant={secondary ? "secondary" : "primary"} full={!compact} size={compact ? "normal" : "large"} onClick={move}>
      {t(label)}
    </Button>
  );
}

function HandBack({ parcel, secondary }: { parcel: Parcel; secondary?: boolean }) {
  const { t } = useLang();
  const run = useRun();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <form onSubmit={event => {
      event.preventDefault();
      if (!name.trim()) return setError(t(words.nameRequired));
      const result = run({ type: "handBackReturn", parcelId: parcel.id, receivedBy: name },
        { success: words.returned });
      if (!result.ok) setError(t(errorText[result.error.code]));
    }}>
      <Stack gap={3}>
        <Field label={t(words.receivedBy)} error={error}>
          <TextInput value={name} dir="auto" autoComplete="off" onChange={event => {
            setName(event.currentTarget.value);
            setError("");
          }} />
        </Field>
        <Button full size="large" type="submit" variant={secondary ? "secondary" : "primary"}>
          {t(words.handBack)}
        </Button>
      </Stack>
    </form>
  );
}

export function StopAction({ parcel, secondary }: { parcel: Parcel; secondary?: boolean }) {
  const { t } = useLang();
  const allowed = usePermission();
  const step = nextStep(parcel);
  const rest = parcel.status === "delivered" && outstanding(parcel) > 0;
  if (rest || step === "deliver") {
    if (!allowed(rest ? "recordPayment" : "completeDelivery")) return null;
    return (
      <Button full size="large" variant={secondary ? "secondary" : "primary"}
        href={stopPath(parcel.id) + "/complete"}>
        {t(rest ? words.rest : words.complete)}
      </Button>
    );
  }
  if (step === "hand_back" && allowed("handBackReturn")) {
    return <HandBack parcel={parcel} secondary={secondary} />;
  }
  if (step === "pick_up") return <Move action="markPickedUp" parcels={[parcel]} secondary={secondary} />;
  if (atHubNext(parcel) || startable(parcel)) {
    return (
      <>
        {atHubNext(parcel) && <Move action="arriveAtHub" parcels={[parcel]} secondary={secondary} />}
        {startable(parcel) && <Move action="startDelivery" parcels={[parcel]}
          secondary={secondary || atHubNext(parcel)} />}
      </>
    );
  }
  if (step === "decide" && !parcel.hold) {
    const message = parcel.returnRequest ? words.returnRequested
      : parcel.buyerReply.state === "reschedule_requested" ? words.rescheduleRequested : words.waiting;
    return <Notice tone="warn" title={t(message)} />;
  }
  return null;
}

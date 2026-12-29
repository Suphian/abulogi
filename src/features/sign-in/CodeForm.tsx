import { useEffect, useState, type FormEvent } from "react";
import { SimulatedNote } from "@/components";
import { useLang } from "@/i18n";
import { Button, CodeInput, Field, Ltr, Notice, Stack, Text } from "@/ui";
import { countdown, timing, type Challenge } from "./challenge";
import { checkCode, requestCode, watchCode } from "./codes";
import { words } from "./strings";

type Props = {
  identity: string;
  initial: ReturnType<typeof requestCode>;
  /** What the button does next, when it isn't signing in. */
  action?: string;
  onVerified: () => void;
};

export function CodeForm({ identity, initial, action, onVerified }: Props) {
  const { t } = useLang();
  const [challenge, setChallenge] = useState<Challenge | null>(initial.challenge);
  const [now, setNow] = useState(initial.now);
  const [stored, setStored] = useState(initial.stored);
  const [input, setInput] = useState("");
  const [error, setError] = useState<"invalidCode" | "incorrect">();
  const { expiresIn, resendIn, lockedFor } = timing(challenge, now);
  const phone = !identity.includes("@");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const stop = watchCode(identity, next => {
      if (next?.issuedAt !== challenge?.issuedAt) {
        setInput("");
        setError(undefined);
      }
      setChallenge(next);
      setNow(Date.now());
    });
    return () => {
      window.clearInterval(timer);
      stop();
    };
  }, [identity, challenge?.issuedAt]);

  function update(result: { challenge: Challenge | null; now: number; stored: boolean }) {
    setInput("");
    setError(undefined);
    setStored(result.stored);
    setChallenge(result.challenge);
    setNow(result.now);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (input.length !== 6) return setError("invalidCode");
    const result = checkCode(identity, input);
    if (result.status === "valid") return onVerified();
    update(result);
    if (result.status === "incorrect") setError("incorrect");
  }

  return (
    <form noValidate onSubmit={submit}>
      <Stack>
        {!stored && <Notice tone="warn" title={t(words.temporary)} />}
        {lockedFor > 0 ? (
          <>
            <Notice tone="bad" title={t(words.locked)} />
            <Text>{t(words.retryIn, { time: countdown(lockedFor) })}</Text>
          </>
        ) : challenge && expiresIn > 0 ? (
          <>
            <Notice tone="info" title={t(words.sampleCode)}>
              <Text size="title" strong><Ltr>{challenge.code}</Ltr></Text>
              {phone && <SimulatedNote />}
            </Notice>
            <Field
              label={t(words.code)}
              hint={t(words.expiresIn, { time: countdown(expiresIn) })}
              error={error && t(words[error])}
            >
              <CodeInput
                autoFocus
                required
                value={input}
                onChange={event => {
                  setInput(event.currentTarget.value);
                  setError(undefined);
                }}
              />
            </Field>
            <Button full type="submit">{action ?? t(words.method)}</Button>
          </>
        ) : (
          <Notice tone="warn" title={t(words.expiresError)} />
        )}
        {!lockedFor && (
          <Button
            type="button"
            full
            variant={expiresIn ? "quiet" : "primary"}
            disabled={resendIn > 0}
            onClick={() => update(requestCode(identity))}
          >
            {resendIn ? t(words.resendIn, { time: countdown(resendIn) })
              : t(words.resend)}
          </Button>
        )}
      </Stack>
    </form>
  );
}

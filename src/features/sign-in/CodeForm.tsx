import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { SimulatedNote } from "@/components";
import { countdown, timing, type CodeView, type Verification } from "@/domain/challenge";
import { useLang } from "@/i18n";
import { Button, CodeInput, Field, Ltr, Notice, Stack, Text } from "@/ui";
import { checkCode, requestCode, watchCode } from "./codes";
import { sentTo, words } from "./strings";

export type Issued = { challenge: CodeView | null; now: number; stored: boolean };

/** Where codes come from and who checks them. */
export interface Codes {
  request: (identity: string) => Issued;
  /** Can say which page a right code opens. */
  check: (identity: string, input: string) => Issued & { status: Verification["status"]; path?: string };
  watch: (identity: string, update: (next: CodeView | null) => void) => () => void;
}

const signIn: Codes = { request: requestCode, check: checkCode, watch: watchCode };

type Props = {
  identity: string;
  initial: Issued;
  /** What the button does next, when it isn't signing in. */
  action?: string;
  codes?: Codes;
  /** Shown to someone who has not asked for a code yet. */
  intro?: ReactNode;
  /** Shown once no more codes can be asked for. */
  closed?: ReactNode;
  onVerified: (path?: string) => void;
};

export function CodeForm({ identity, initial, action, codes = signIn, intro, closed, onVerified }: Props) {
  const { t } = useLang();
  const [challenge, setChallenge] = useState(initial.challenge);
  const [now, setNow] = useState(initial.now);
  const [stored, setStored] = useState(initial.stored);
  const [input, setInput] = useState("");
  const [error, setError] = useState<"invalidCode" | "incorrect">();
  const { expiresIn, resendIn, lockedFor } = timing(challenge, now);
  const live = !!challenge?.code && expiresIn > 0 && !lockedFor;
  const first = !!intro && !challenge?.code;
  const phone = !identity.includes("@");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const stop = codes.watch(identity, next => {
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
  }, [codes, identity, challenge?.issuedAt]);

  function update(result: Issued) {
    setInput("");
    setError(undefined);
    setStored(result.stored);
    setChallenge(result.challenge);
    setNow(result.now);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (input.length !== 6) return setError("invalidCode");
    const result = codes.check(identity, input);
    if (result.status === "valid") return onVerified(result.path);
    update(result);
    if (result.status === "incorrect") setError("incorrect");
  }

  if (closed && challenge?.last && !live) return closed;
  return (
    <form noValidate onSubmit={submit}>
      <Stack>
        {!stored && <Notice tone="warn" title={t(words.temporary)} />}
        {lockedFor > 0 ? (
          <>
            <Notice tone="bad" title={t(words.locked)} />
            <Text>{t(words.retryIn, { time: countdown(lockedFor) })}</Text>
          </>
        ) : live ? (
          <>
            <Notice tone="info" title={t(words.sampleCode)}>
              <Text size="title" strong><Ltr>{challenge.code}</Ltr></Text>
              {challenge.to && (
                <Text as="p">{t(sentTo[challenge.to.channel])} <Ltr className="whitespace-nowrap">{challenge.to.address}</Ltr></Text>
              )}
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
        ) : first ? intro : (
          <Notice tone="warn" title={t(words.expiresError)} />
        )}
        {!lockedFor && !challenge?.last && (
          <Button
            type="button"
            full
            variant={live ? "quiet" : "primary"}
            disabled={resendIn > 0}
            onClick={() => update(codes.request(identity))}
          >
            {resendIn ? t(words.resendIn, { time: countdown(resendIn) })
              : t(first ? words.getCode : words.resend)}
          </Button>
        )}
      </Stack>
    </form>
  );
}

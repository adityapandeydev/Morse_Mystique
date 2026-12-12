import { useState, type FormEvent } from "react";
import { codeOf, messageFor } from "../api";
import { BaseScene } from "../scenes/BaseScene";
import type { Actions } from "../session";
import { Button, TextButton, TextLink } from "../ui/Button";
import { Header } from "../ui/Header";
import { vars } from "../vars";

type Form = { state: "ready" } | { state: "sending" } | { state: "failed"; code: string };

const callsignRules = {
  pattern: "[A-Za-z0-9_\\-]{3,16}",
  title: "3 to 16 letters, numbers, dashes or underscores",
};

export function Base({ expired, actions }: { expired: boolean; actions: Actions }) {
  const [mode, setMode] = useState<"signIn" | "signUp">(expired ? "signIn" : "signUp");
  const [form, setForm] = useState<Form>({ state: "ready" });
  const joining = mode === "signUp";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (form.state === "sending") return;
    const fields = new FormData(event.currentTarget);
    setForm({ state: "sending" });
    try {
      await actions[mode](String(fields.get("callsign")), String(fields.get("password")));
    } catch (error) {
      setForm({ state: "failed", code: codeOf(error) });
    }
  };

  const message =
    form.state === "failed" ? messageFor(form.code) : expired ? "You were signed out. Sign in to carry on." : null;

  return (
    <>
      <BaseScene />
      <div className="ui">
        <Header>
          <TextLink to="/leaderboard">Best watches</TextLink>
        </Header>
        <form className="base-form" onSubmit={submit}>
          <h1 className="in" tabIndex={-1} data-arrive>
            Someone has to keep the light.
          </h1>
          <p className="in max-w-[36ch] text-white" style={vars({ "--n": 1 })}>
            Five ships are signalling tonight. Read their Morse before the sun comes up.
          </p>
          <label className="field in" style={vars({ "--n": 2 })}>
            Callsign
            <input
              name="callsign"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={16}
              {...(joining && callsignRules)}
            />
          </label>
          <label className="field in" style={vars({ "--n": 3 })}>
            Password
            <input
              name="password"
              type="password"
              autoComplete={joining ? "new-password" : "current-password"}
              placeholder={joining ? "8 characters or more" : undefined}
              required
              minLength={joining ? 8 : undefined}
            />
          </label>
          <p role="alert" className="notice empty:hidden">
            {message}
          </p>
          <div className="in flex flex-wrap items-center gap-x-7 gap-y-3" style={vars({ "--n": 4 })}>
            <Button type="submit" aria-busy={form.state === "sending"}>
              {joining ? "Report for duty" : "Back on duty"}
            </Button>
            <TextButton
              onClick={() => {
                setMode(joining ? "signIn" : "signUp");
                setForm({ state: "ready" });
              }}
            >
              {joining ? "I have a callsign" : "I'm new here"}
            </TextButton>
          </div>
        </form>
      </div>
    </>
  );
}

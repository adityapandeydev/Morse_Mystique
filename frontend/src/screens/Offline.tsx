import { Button } from "../ui/Button";
import { Header } from "../ui/Header";
import { vars } from "../vars";

export function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="ui flex flex-col">
      <Header />
      <div className="m-auto grid max-w-xl justify-items-center gap-5 text-center">
        <h1 className="in" tabIndex={-1} data-arrive>
          We've lost the light.
        </h1>
        <p className="in max-w-[38ch]" style={vars({ "--n": 1 })}>
          The server isn't answering. Check your connection and try again. A watch in progress is safe, but its clock
          keeps running.
        </p>
        <Button onClick={onRetry}>Try again</Button>
      </div>
    </div>
  );
}

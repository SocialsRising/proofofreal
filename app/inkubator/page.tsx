import { Coins } from "./_components/Coins";
import { CrackCard } from "./_components/CrackCard";
import { Launch } from "./_components/Launch";
import { Links } from "./_components/Links";
import { Week } from "./_components/Week";
import { LAUNCH_OPEN } from "./_lib/config";

export default function Page() {
  return (
    <main>
      <CrackCard />
      <Week />
      {LAUNCH_OPEN && <><Launch /><Coins /></>}
      <Links />
    </main>
  );
}

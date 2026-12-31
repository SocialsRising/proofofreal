import { Apply } from "./_components/Apply";
import { BonusBar } from "./_components/Bonus";
import { Coins } from "./_components/Coins";
import { Launch } from "./_components/Launch";
import { Links } from "./_components/Links";
import { Vision } from "./_components/Vision";
import { Week } from "./_components/Week";
import { LAUNCH_OPEN } from "./_lib/config";

export default function Page() {
  return (
    <main>
      <BonusBar />
      <Apply />
      <Vision />
      <Week />
      {LAUNCH_OPEN && <><Launch /><Coins /></>}
      <Links />
    </main>
  );
}

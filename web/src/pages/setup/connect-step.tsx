/** Step 4: connect the assistants, then open the memory. */

import { request } from "../../api/index.ts";
import { Button, ErrorNote } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { ClientPicker } from "../connect/picker.tsx";
import { StepHead } from "./pieces.tsx";
import type { Wizard } from "./steps.ts";
import { leaving, useStepAction } from "./use-step-action.ts";

export function ConnectStep({ status }: { status: Wizard }) {
  const t = useT();
  const action = useStepAction();
  const finish = () =>
    action.run("finish", async () => {
      await request("POST /api/setup/finish");
      location.assign("/");
      await leaving();
    });
  return (
    <>
      <StepHead n={4} title={t("setup.connect.title")} lede={t("setup.connect.lede")} />
      <div className="setup-picker">
        <ClientPicker mcpUrl={status.mcpUrl} inSetup />
      </div>
      {action.error && <ErrorNote error={action.error} />}
      <div className="setup-foot setup-foot-end">
        <Button kind="primary" className="setup-cta" busy={action.busy === "finish"} onClick={finish}>
          {t("setup.connect.finish")}
        </Button>
      </div>
    </>
  );
}

import { Command } from "commander";
import { machine } from "./commands/machine/index.js";
import { plugin } from "./commands/plugin/index.js";
import { version } from "../package.json";
import { silenceKnownShutdownNoise } from "./utilities/silenceKnownShutdownNoise.js";
import { useProxyFromEnv } from "./utilities/proxyFromEnv.js";
import { validate } from "./commands/validate/index.js";
import { lint } from "./commands/lint/index.js";
import { check } from "./commands/check/index.js";
import { cloud } from "./commands/cloud/index.js";

silenceKnownShutdownNoise();

// Only commands that load a project may download plugins or contact a provider.
for (const command of [check, machine, validate]) {
  command.hook("preAction", () => {
    try {
      useProxyFromEnv();
    } catch {
      // Node's error can include credentials from the proxy URL.
      command.error(
        "Invalid HTTP_PROXY or HTTPS_PROXY. Use an http:// or https:// proxy URL.",
      );
    }
  });
}

export const cli = new Command()
  // Settings
  .name("inlang")
  .version(version)
  .description("CLI for inlang.")
  // Commands
  .addCommand(check)
  .addCommand(machine)
  .addCommand(plugin)
  .addCommand(cloud)
  .addHelpText(
    "after",
    "\nComing soon: hosted AI translation and handoff between design, translation and code. Run `inlang cloud`.",
  )
  // Deprecated, hidden from --help: use `check`.
  .addCommand(validate, { hidden: true })
  .addCommand(lint, { hidden: true });

import fs from "node:fs/promises";
import { resolve } from "node:path";
import { applyFixes, saveProjectToDirectory } from "@inlang/sdk";
import { Command } from "commander";
import { exit } from "../../utilities/exit.js";
import { getInlangProject } from "../../utilities/getInlangProject.js";
import { projectOption, sourceOption } from "../../utilities/globalFlags.js";
import { log } from "../../utilities/log.js";
import { formatText } from "../check/format.js";
import { runCheck } from "../check/runCheck.js";
import { collectSourceFiles } from "../check/sourceFiles.js";

type Options = { project: string; source?: string[]; write?: boolean };

export const removeUnused = new Command()
  .command("remove-unused")
  .description(
    "Preview unused messages or remove them from all locales with --write.",
  )
  .requiredOption(projectOption.flags, projectOption.description)
  .option(sourceOption.flags, sourceOption.description)
  .option("--write", "Delete the listed messages from all locales.")
  .addHelpText(
    "after",
    `
Include every directory that uses these messages. Usages outside the scan are invisible.

Examples:
  $ inlang remove-unused --project ./project.inlang
  $ inlang remove-unused --project ./project.inlang --write`,
  )
  .action(async (options: Options) => {
    try {
      await removeUnusedMessages(options);
    } catch (error) {
      log.error(error instanceof Error ? error.message : error);
      await exit(1);
    }
    await exit(0);
  });

async function removeUnusedMessages(options: Options) {
  const project = await getInlangProject({ projectPath: options.project });
  try {
    const { report, diagnostics } = await runCheck({
      project,
      projectPath: options.project,
      cwd: process.cwd(),
      checks: ["unused-message"],
      source: options.source,
    });
    process.stdout.write(
      formatText(report, {
        color: Boolean(process.stdout.isTTY) && !process.env.NO_COLOR,
      }),
    );
    if (
      report.errors.length ||
      report.checks[0]?.status !== "complete" ||
      !report.source
    )
      throw new Error(
        "Could not determine unused messages. No messages removed.",
      );
    if (!diagnostics.length) return;
    if (!options.write) {
      process.stdout.write(
        "\nPreview only. Check that the scan includes every usage, then add --write to remove these messages from all locales.\n",
      );
      return;
    }

    // Revalidate against current files in case a usage appeared during the scan.
    const snapshot = await collectSourceFiles({
      roots: report.source.roots,
      cwd: process.cwd(),
    });
    if (snapshot.status === "too-large")
      throw new Error(`No messages removed. ${snapshot.reason}`);
    const result = await applyFixes({
      project,
      files: snapshot.files,
      diagnostics,
      fixId: "delete-unused-message",
    });
    if (result.status === "skipped")
      throw new Error(`No messages removed. ${result.reason}`);

    await saveProjectToDirectory({
      fs,
      project,
      path: resolve(options.project),
    });
    const count = result.affectedBundleIds.length;
    process.stdout.write(
      `\nRemoved ${count} unused ${count === 1 ? "message" : "messages"} from all locales.\n`,
    );
  } finally {
    await project.close();
  }
}

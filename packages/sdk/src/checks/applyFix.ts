import { sql } from "kysely";
import { withLanguageTagToLocaleMigration } from "../migrations/v2/withLanguageTagToLocaleMigration.js";
import type { ApplyFixArgs, ApplyFixResult, ApplyFixesArgs } from "./types.js";
import { bundleRevisions, chunks } from "./checkProject.js";
import { projectUsage } from "./usage.js";

/** Revalidate and apply an explicitly selected fix to the local project. */
export async function applyFix(args: ApplyFixArgs): Promise<ApplyFixResult> {
	return applyFixes({ ...args, diagnostics: [args.diagnostic] });
}

/** Revalidate the selection with one fresh usage analysis, then apply all or none. */
export async function applyFixes(
	args: ApplyFixesArgs
): Promise<ApplyFixResult> {
	const skip = (reason: string): ApplyFixResult => ({
		status: "skipped",
		reason,
	});
	if (!args.diagnostics.length) return skip("No diagnostics selected.");
	const expected = new Map<string, string>();
	for (const diagnostic of args.diagnostics) {
		const fix = diagnostic.fixes.find((fix) => fix.id === args.fixId);
		if (
			!fix ||
			args.fixId !== "delete-unused-message" ||
			diagnostic.checkId !== "unused-message"
		)
			return skip("This diagnostic does not offer the selected fix.");
		if (expected.has(diagnostic.bundleId))
			return skip("The same message was selected more than once.");
		expected.set(diagnostic.bundleId, fix.expectedRevision);
	}
	// Always rerun the plugin here: a fix must not rely on a cached finding.
	const settings = await args.project.settings.get();
	const usage = await projectUsage(args.project, args.files, settings, true);
	if (usage.check.status !== "complete")
		return skip(usage.check.reason ?? "Usage analysis is incomplete.");
	const bundleIds = [...expected.keys()];
	if (bundleIds.some((id) => usage.used.has(id)))
		return skip("The message is now used.");
	return args.project.db
		.transaction()
		.execute(async (tx): Promise<ApplyFixResult> => {
			const currentSettings = await sql<{
				content: Uint8Array;
			}>`SELECT content FROM lix_file WHERE path = ${"/settings.json"}`.execute(
				tx
			);
			const content = currentSettings.rows[0]?.content;
			if (
				!content ||
				JSON.stringify(
					withLanguageTagToLocaleMigration(
						JSON.parse(new TextDecoder().decode(content))
					)
				) !== JSON.stringify(settings)
			)
				return skip(
					"Project settings changed during analysis. Run checks again."
				);
			const revisions = await bundleRevisions(tx, bundleIds);
			if (bundleIds.some((id) => revisions.get(id) !== expected.get(id)))
				return skip(
					"The message changed or no longer exists. Run checks again."
				);
			for (const ids of chunks(bundleIds, 500)) {
				const messages = tx
					.selectFrom("inlang_message")
					.select("id")
					.where("bundle_id", "in", ids);
				await tx
					.deleteFrom("inlang_variant")
					.where("message_id", "in", messages)
					.execute();
				await tx
					.deleteFrom("inlang_message")
					.where("bundle_id", "in", ids)
					.execute();
				await tx.deleteFrom("inlang_bundle").where("id", "in", ids).execute();
			}
			return { status: "applied", affectedBundleIds: bundleIds };
		});
}

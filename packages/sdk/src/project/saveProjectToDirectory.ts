import { syncBundleDescriptions } from "./bundleDescriptions.js";
import {
	assertDescriptionFileUnchanged,
	rememberDescriptionFile,
} from "./descriptionFileBaseline.js";
import type nodeFs from "node:fs";
import type fs from "node:fs/promises";
import type { ExistingFile, ExportFile, InlangProject } from "./api.js";
import path from "node:path";
import { toMessageV1 } from "../json-schema/old-v1-message/toMessageV1.js";
import { absolutePathFromProject, withAbsolutePaths } from "./path-helpers.js";
import { detectJsonFormatting } from "../utilities/detectJsonFormatting.js";
import { selectBundleNested } from "../query-utilities/selectBundleNested.js";
import { README_CONTENT } from "./README_CONTENT.js";
import { selectPluginRows } from "../import-export/pluginRows.js";
import { ENV_VARIABLES } from "../services/env-variables/index.js";
import type { InlangPlugin } from "../plugin/schema.js";
import type { ProjectSettings } from "../json-schema/settings.js";
import { compareSemver, pickHighestVersion, readProjectMeta } from "./meta.js";
import { readContent, rememberReadFile, wasReadFile } from "./readFiles.js";

async function fileExists(fsModule: typeof fs, filePath: string) {
	try {
		await fsModule.stat(filePath);
		return true;
	} catch {
		return false;
	}
}

type SaveProjectFs = typeof fs | typeof nodeFs;

// An entry with undefined content records a resource known not to exist before export.
type ResourceBaseline = { content: Uint8Array | undefined };

/**
 * Writes `content` to `filePath` unless the file already holds exactly these
 * bytes, so that saving an unchanged file doesn't touch it (or wake file
 * watchers).
 */
async function writeFileIfChanged(
	fsModule: typeof fs,
	filePath: string,
	content: Uint8Array
): Promise<void> {
	try {
		const existing = new Uint8Array(await fsModule.readFile(filePath));
		if (bytesEqual(existing, content)) return;
	} catch {
		// missing or unreadable: write it
	}
	await fsModule.writeFile(filePath, content);
}

function getPromisesFs(fsModule: SaveProjectFs): typeof fs {
	return "promises" in fsModule ? fsModule.promises : fsModule;
}

async function assertTranslationDataCanBeExported(project: InlangProject) {
	const plugins = await project.plugins.get();
	const hasExporter = plugins.some(
		(plugin) => plugin.exportFiles || plugin.saveMessages
	);
	if (hasExporter) {
		return;
	}

	const [bundle, message, variant] = await Promise.all([
		project.db
			.selectFrom("inlang_bundle")
			.select("id")
			.limit(1)
			.executeTakeFirst(),
		project.db
			.selectFrom("inlang_message")
			.select("id")
			.limit(1)
			.executeTakeFirst(),
		project.db
			.selectFrom("inlang_variant")
			.select("id")
			.limit(1)
			.executeTakeFirst(),
	]);
	if (bundle || message || variant) {
		throw new Error(
			"saveProjectToDirectory cannot write bundles, messages, or variants without an import/export plugin. Add a plugin to settings.modules/providePlugins, or save the canonical .inlang file with project.toBlob()."
		);
	}
}

/**
 * Reads the files that `plugin.toBeImportedFiles` lists, i.e. the files that
 * the plugin's export overwrites, if they exist.
 */
async function readExistingFiles(args: {
	fs: typeof fs;
	project: InlangProject;
	projectPath: string;
	plugin: InlangPlugin;
	settings: ProjectSettings;
	baselines: Map<string, ResourceBaseline>;
}): Promise<ExistingFile[] | undefined> {
	if (!args.plugin.toBeImportedFiles) {
		return undefined;
	}
	let toBeImportedFiles: Awaited<
		ReturnType<NonNullable<InlangPlugin["toBeImportedFiles"]>>
	>;
	try {
		toBeImportedFiles = await args.plugin.toBeImportedFiles({
			settings: args.settings,
		});
	} catch {
		// The import already reported the error. Without the list, the plugin
		// writes whole files as before.
		return undefined;
	}
	const result: ExistingFile[] = [];
	for (const file of toBeImportedFiles) {
		const absolutePath = absolutePathFromProject(args.projectPath, file.path);
		try {
			// One path can have several locale/namespace descriptors. Reuse its first
			// read so a later discovery read cannot accept an external edit as baseline.
			const baseline = args.baselines.get(absolutePath);
			const content = baseline
				? baseline.content
				: await args.fs.readFile(absolutePath);
			if (content === undefined) continue;
			const bytes = new Uint8Array(content);
			// Keep the baseline separate from the buffer passed to the plugin.
			if (!baseline)
				args.baselines.set(absolutePath, { content: bytes.slice() });
			result.push({
				path: file.path,
				locale: file.locale,
				content: bytes,
				metadata: file.metadata,
				imported: await wasReadFile(
					args.project,
					absolutePathFromProject(args.projectPath, file.path),
					bytes,
					file
				),
			});
		} catch (error) {
			if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
				args.baselines.set(absolutePath, { content: undefined });
				continue;
			}
			// Without the content of an existing file, the plugin would write
			// it from scratch. Let the plugin write all files as before.
			return undefined;
		}
	}
	return result;
}

/**
 * Writes an exported file.
 *
 * JSON is indented like the existing file, unless the plugin marked the file
 * as `verbatim`, i.e. it already kept the formatting of the existing file.
 * A file that didn't change is not written.
 */
async function writeExportedFile(args: {
	fs: typeof fs;
	project: InlangProject;
	path: string;
	file: ExportFile;
	baseline?: ResourceBaseline;
	/** Whether exporting the file as the project read or wrote it gives `content`. */
	exportsAsRead?: (content: Uint8Array) => Promise<boolean>;
}): Promise<void> {
	let existing: Uint8Array | undefined;
	try {
		existing = new Uint8Array(await args.fs.readFile(args.path));
	} catch (error) {
		if (args.baseline && (error as NodeJS.ErrnoException)?.code !== "ENOENT") {
			throw new Error(
				`Cannot read translation file "${args.path}" before saving.`,
				{ cause: error }
			);
		}
		existing = undefined;
	}
	// Keep an edit made on disk since the project read or wrote the file, also
	// while the plugin was exporting, unless the project changed the file's data.
	const read = readContent(args.project, args.path);
	if (
		existing !== undefined &&
		read !== undefined &&
		!bytesEqual(existing, read) &&
		(await args.exportsAsRead?.(read))
	) {
		return;
	}
	if (args.baseline) {
		const expected = args.baseline.content;
		const unchanged =
			existing === undefined
				? expected === undefined
				: expected !== undefined && bytesEqual(existing, expected);
		if (!unchanged) {
			throw new Error(
				`Cannot save translation file "${args.path}": it changed while its resource plugin was exporting. Reload the project before saving.`
			);
		}
	}
	const content = formatLike({ existing, path: args.path, file: args.file });
	if (existing === undefined || !bytesEqual(existing, content)) {
		await args.fs.writeFile(args.path, content);
	}
	// A plugin can write the same destination more than once in one export.
	if (args.baseline) args.baseline.content = content;
	// the project's messages are what the file now holds
	await rememberReadFile(args.project, args.path, content, args.file);
}

/**
 * The content to write for an exported file: JSON is indented like the
 * existing file, unless the plugin marked the file as `verbatim`.
 */
function formatLike(args: {
	existing: Uint8Array | undefined;
	path: string;
	file: ExportFile;
}): Uint8Array {
	const content = new Uint8Array(args.file.content);
	if (
		args.existing === undefined ||
		args.file.verbatim === true ||
		!args.path.endsWith(".json")
	) {
		return content;
	}
	try {
		const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(
			args.existing
		);
		const bom = text.startsWith("\uFEFF") ? "\uFEFF" : "";
		const stringify = detectJsonFormatting(text.slice(bom.length));
		return new TextEncoder().encode(
			bom + stringify(JSON.parse(new TextDecoder().decode(content)))
		);
	} catch {
		// not valid JSON, write the plugin's output as is
		return content;
	}
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) return false;
	}
	return true;
}

/**
 * The paths an exported file is written to. `pathPattern` can be a string,
 * an array of strings, or a record mapping namespaces to patterns (e.g.
 * plugin-i18next). https://github.com/opral/inlang/issues/4356
 */
function exportTargetPaths(args: {
	projectPath: string;
	pathPattern: unknown;
	file: ExportFile;
}): string[] {
	const { file, pathPattern } = args;
	const resolvePattern = (pattern: string) =>
		absolutePathFromProject(
			args.projectPath,
			pattern.replace(/\{(languageTag|locale)\}/g, file.locale)
		);
	if (typeof file.metadata?.["pathPattern"] === "string") {
		return [resolvePattern(file.metadata["pathPattern"])];
	}
	if (typeof pathPattern === "string") {
		return [resolvePattern(pathPattern)];
	}
	if (Array.isArray(pathPattern)) {
		// an empty array writes nothing
		return pathPattern.map(resolvePattern);
	}
	if (typeof pathPattern === "object" && pathPattern !== null) {
		const namespace = file.metadata?.["namespace"];
		const namespacePattern = namespace
			? (pathPattern as Record<string, unknown>)[namespace]
			: undefined;
		// no pattern for this file (plugin didn't provide namespace
		// metadata or the namespace is unknown) -> fall back to file.name
		if (typeof namespacePattern === "string") {
			return [resolvePattern(namespacePattern)];
		}
	}
	return [absolutePathFromProject(args.projectPath, file.name)];
}

/**
 * Saves a project to a directory.
 *
 * Writes all project files to disk and runs exporters to generate
 * resource files (e.g., JSON translation files).
 *
 * Only files whose content changes are written; the others are not touched.
 *
 * A translation file edited on disk after the project read or wrote it is
 * kept if the project's data for it didn't change, i.e. if exporting it from
 * the file as the project read it gives that file back. E.g. a save that only
 * adds German translations keeps an edit made to `messages/en.json` in the
 * meantime. Otherwise the export overwrites the edit, as before. This needs a
 * plugin that keeps unchanged files byte for byte (`keepUnchangedJsonEntries`);
 * Legacy `saveMessages` plugins write their files themselves.
 *
 * @example
 *   await saveProjectToDirectory({
 *     fs: await import("node:fs"),
 *     project,
 *     path: "./project.inlang",
 *   });
 */
export async function saveProjectToDirectory(args: {
	/**
	 * The file system module to use for writing files.
	 *
	 * Accepts either `node:fs` or `node:fs/promises`.
	 */
	fs: SaveProjectFs;
	/**
	 * The inlang project to save.
	 */
	project: InlangProject;
	/**
	 * The path to the inlang project directory. Must end with `.inlang`.
	 */
	path: string;
	/**
	 * If `true`, skips running exporters and only writes internal project files.
	 *
	 * Useful when you only want to update project metadata without
	 * regenerating resource files.
	 */
	skipExporting?: boolean;
}): Promise<void> {
	if (args.path.endsWith(".inlang") === false) {
		throw new Error("The path must end with .inlang");
	}
	if (!args.skipExporting) {
		await assertTranslationDataCanBeExported(args.project);
	}
	const fsModule = getPromisesFs(args.fs);
	const descriptionPath = path.resolve(args.path, "descriptions.json");
	await assertDescriptionFileUnchanged(args.project.lix, descriptionPath, (p) =>
		fsModule.readFile(p)
	);

	const files = (
		await args.project.lix.query("SELECT path, content FROM lix_file")
	).map((row) => ({
		path: row.path as string,
		content: row.content as Uint8Array,
	}));

	const gitignoreContent = new TextEncoder().encode(
		"# IF GIT SHOWED THAT THIS FILE CHANGED\n#\n# 1. RUN THE FOLLOWING COMMAND\n#\n# ---\n# git rm --cached '**/*.inlang/.gitignore'\n# ---\n#\n# 2. COMMIT THE CHANGE\n#\n# ---\n# git commit -m \"fix: remove tracked .gitignore from inlang project\"\n# ---\n#\n# Inlang handles the gitignore itself starting with version ^2.5.\n#\n# everything is ignored except settings.json and Paraglide configuration\n*\n!settings.json\n!descriptions.json\n!paraglide.config.js\n!paraglide.config.mjs\n!paraglide.config.ts\n!paraglide.config.cjs"
	);

	const existingMeta = await readProjectMeta({
		fs: fsModule,
		projectPath: args.path,
	});
	const highestSdkVersion =
		pickHighestVersion([
			existingMeta?.highestSdkVersion,
			ENV_VARIABLES.SDK_VERSION,
		]) ?? ENV_VARIABLES.SDK_VERSION;
	const shouldWriteMetadata = (() => {
		const comparison = compareSemver(
			highestSdkVersion,
			ENV_VARIABLES.SDK_VERSION
		);
		return comparison === null || comparison <= 0;
	})();
	const readmePath = path.join(args.path, "README.md");
	const gitignorePath = path.join(args.path, ".gitignore");
	const shouldWriteReadme =
		shouldWriteMetadata || !(await fileExists(fsModule, readmePath));
	const shouldWriteGitignore =
		shouldWriteMetadata || !(await fileExists(fsModule, gitignorePath));

	// write all files to the directory
	for (const file of files) {
		if (file.path === "/project_id") {
			continue;
		}
		// The companion is generated from the current bundle rows after exporters.
		if (file.path === "/descriptions.json" && !args.skipExporting) continue;
		const p = path.join(args.path, file.path);
		await fsModule.mkdir(path.dirname(p), { recursive: true });
		await writeFileIfChanged(fsModule, p, new Uint8Array(file.content));
		if (file.path === "/descriptions.json")
			rememberDescriptionFile(args.project.lix, descriptionPath, file.content);
	}

	if (shouldWriteGitignore) {
		await writeFileIfChanged(fsModule, gitignorePath, gitignoreContent);
	}

	if (shouldWriteReadme) {
		// Write README.md for coding agents
		await writeFileIfChanged(
			fsModule,
			readmePath,
			new TextEncoder().encode(README_CONTENT)
		);
	}

	if (shouldWriteMetadata) {
		const metaContent = JSON.stringify({ highestSdkVersion }, null, 2);
		await writeFileIfChanged(
			fsModule,
			path.join(args.path, ".meta.json"),
			new TextEncoder().encode(metaContent)
		);
	}

	if (args.skipExporting) {
		return;
	}

	// run exporters
	const plugins = await args.project.plugins.get();
	const settings = await args.project.settings.get();
	let rows: Awaited<ReturnType<typeof selectPluginRows>> | undefined;

	for (const plugin of plugins) {
		if (plugin.exportFiles) {
			// one read, so that every export gets the same rows
			rows ??= await selectPluginRows(args.project.db);
			// the files as they are on disk, so that the plugin can keep the
			// text of unchanged entries
			const baselines = new Map<string, ResourceBaseline>();
			const existingFiles = await readExistingFiles({
				fs: fsModule,
				project: args.project,
				projectPath: args.path,
				plugin,
				settings,
				baselines,
			});
			const exportFiles = async (files: ExistingFile[] | undefined) =>
				(
					await plugin.exportFiles!({
						...rows!,
						settings,
						files,
						sdkCapabilities: ["bundle-description"],
					})
				).map((file) => ({
					file,
					paths: exportTargetPaths({
						projectPath: args.path,
						pathPattern: settings[plugin.key]?.pathPattern,
						file,
					}),
				}));
			// The export from the files as the project read or wrote them. Only
			// needed if a file was edited on disk since.
			let exportedAsRead: Promise<Map<string, ExportFile>> | undefined;
			const exportAsRead = async () => {
				const filesAsRead = await Promise.all(
					(existingFiles ?? []).map(async (file) => {
						const absolutePath = absolutePathFromProject(args.path, file.path);
						const content = readContent(args.project, absolutePath);
						if (content === undefined) return file;
						return {
							...file,
							content: content.slice(),
							imported: await wasReadFile(
								args.project,
								absolutePath,
								content,
								file
							),
						};
					})
				);
				const byPath = new Map<string, ExportFile>();
				for (const { file, paths } of await exportFiles(
					existingFiles && filesAsRead
				)) {
					for (const p of paths) byPath.set(p, file);
				}
				return byPath;
			};

			for (const { file, paths } of await exportFiles(existingFiles)) {
				for (const p of paths) {
					await fsModule.mkdir(path.dirname(p), { recursive: true });
					await writeExportedFile({
						fs: fsModule,
						project: args.project,
						path: p,
						file,
						baseline: baselines.get(p),
						exportsAsRead: async (read) => {
							exportedAsRead ??= exportAsRead();
							const fileAsRead = (await exportedAsRead).get(p);
							return (
								fileAsRead !== undefined &&
								bytesEqual(
									formatLike({ existing: read, path: p, file: fileAsRead }),
									read
								)
							);
						},
					});
				}
			}
		}
		// old legacy remove with v3
		else if (plugin.saveMessages) {
			// in-efficient re-qeuery but it's a legacy function that will be removed.
			// the effort of adjusting the code to not re-query is not worth it.
			const bundlesNested = await selectBundleNested(args.project.db).execute();
			await plugin.saveMessages({
				messages: bundlesNested.map((b) => toMessageV1(b)),
				// @ts-expect-error - legacy
				nodeishFs: withAbsolutePaths(fsModule, args.path),
				settings,
			});
		}
	}
	// Transfer fallback ownership only after native resources were written.
	const companion = await syncBundleDescriptions(args.project);
	if (companion) {
		await assertDescriptionFileUnchanged(
			args.project.lix,
			descriptionPath,
			(p) => fsModule.readFile(p)
		);
		await writeFileIfChanged(fsModule, descriptionPath, companion.content);
		rememberDescriptionFile(
			args.project.lix,
			descriptionPath,
			companion.content
		);
	}
}

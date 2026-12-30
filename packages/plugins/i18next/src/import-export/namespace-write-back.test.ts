import { expect, test, vi } from "vitest";
import nodeFs from "node:fs";
import nodeOs from "node:os";
import nodePath from "node:path";
import {
	loadProjectFromDirectory,
	saveProjectToDirectory,
	type InlangPlugin,
} from "@inlang/sdk";
import { plugin } from "../plugin.js";

// Loading and saving projects with the SDK is slow on shared CI runners.
vi.setConfig({ testTimeout: 30_000 });

// kept separate from roundtrip.test.ts on purpose: that file imports
// ./importFiles.js before ../plugin.js, and under vite's module transform
// the circular (type-only) imports between plugin.ts and the import-export
// modules then leave plugin.importFiles undefined, which makes the sdk
// silently treat the plugin as a legacy loadMessages/saveMessages plugin.
//
// https://github.com/generaltranslation/inlang/issues/4356
test("saveProjectToDirectory writes namespaced files back to their pathPattern", async () => {
	const dir = nodeFs.mkdtempSync(
		nodePath.join(nodeOs.tmpdir(), "i18next-namespace-write-back-")
	);
	nodeFs.mkdirSync(nodePath.join(dir, "en"), { recursive: true });
	nodeFs.mkdirSync(nodePath.join(dir, "project.inlang"), { recursive: true });
	nodeFs.writeFileSync(
		nodePath.join(dir, "en/common.json"),
		JSON.stringify({ hello: "Hello world" })
	);
	nodeFs.writeFileSync(
		nodePath.join(dir, "en/app.json"),
		JSON.stringify({ title: "My app" })
	);
	nodeFs.writeFileSync(
		nodePath.join(dir, "project.inlang/settings.json"),
		JSON.stringify({
			baseLocale: "en",
			locales: ["en"],
			"plugin.inlang.i18next": {
				pathPattern: {
					common: "./{locale}/common.json",
					app: "./{locale}/app.json",
				},
			},
		})
	);

	const project = await loadProjectFromDirectory({
		path: nodePath.join(dir, "project.inlang"),
		fs: nodeFs,
		providePlugins: [plugin as unknown as InlangPlugin],
	});

	try {
		// update a message to prove that saving writes the change back
		// to the path the namespace pattern describes
		const message = await project.db
			.selectFrom("inlang_message")
			.selectAll()
			.where("bundle_id", "=", "common:hello")
			.executeTakeFirstOrThrow();
		await project.db
			.updateTable("inlang_variant")
			.set({ pattern: [{ type: "text", value: "Hello updated" }] })
			.where("message_id", "=", message.id)
			.execute();

		await saveProjectToDirectory({
			project,
			path: nodePath.join(dir, "project.inlang"),
			fs: nodeFs,
		});

		expect(
			JSON.parse(
				nodeFs.readFileSync(nodePath.join(dir, "en/common.json"), "utf-8")
			)
		).toStrictEqual({ hello: "Hello updated" });
		expect(
			JSON.parse(
				nodeFs.readFileSync(nodePath.join(dir, "en/app.json"), "utf-8")
			)
		).toStrictEqual({ title: "My app" });
	} finally {
		await project.close();
		nodeFs.rmSync(dir, { recursive: true, force: true });
	}
});

test("an edit on disk to one of two overlapping namespaces doesn't drop a saved update to the other", async () => {
	const dir = nodeFs.mkdtempSync(
		nodePath.join(nodeOs.tmpdir(), "i18next-overlapping-edit-")
	);
	nodeFs.mkdirSync(nodePath.join(dir, "project.inlang"), { recursive: true });
	// `a:b:c` is the key `c` of `a:b`, or the key `b:c` of `a`
	nodeFs.writeFileSync(nodePath.join(dir, "ab.json"), '{"c": "C"}');
	nodeFs.writeFileSync(nodePath.join(dir, "a.json"), '{"d": "D"}');
	nodeFs.writeFileSync(
		nodePath.join(dir, "project.inlang/settings.json"),
		JSON.stringify({
			baseLocale: "en",
			locales: ["en"],
			"plugin.inlang.i18next": {
				pathPattern: { "a:b": "./ab.json", a: "./a.json" },
			},
		})
	);
	const project = await loadProjectFromDirectory({
		path: nodePath.join(dir, "project.inlang"),
		fs: nodeFs,
		providePlugins: [plugin as unknown as InlangPlugin],
	});

	try {
		// an edit after loading that gives a.json the same bundle
		nodeFs.writeFileSync(
			nodePath.join(dir, "a.json"),
			'{"d": "D", "b:c": "Edited"}'
		);
		const message = await project.db
			.selectFrom("inlang_message")
			.selectAll()
			.where("bundle_id", "=", "a:b:c")
			.executeTakeFirstOrThrow();
		await project.db
			.updateTable("inlang_variant")
			.set({ pattern: [{ type: "text", value: "C!" }] })
			.where("message_id", "=", message.id)
			.execute();

		await saveProjectToDirectory({
			project,
			path: nodePath.join(dir, "project.inlang"),
			fs: nodeFs,
		});

		// the update is written where the project read the bundle
		expect(
			JSON.parse(nodeFs.readFileSync(nodePath.join(dir, "ab.json"), "utf-8"))
		).toStrictEqual({ c: "C!" });
	} finally {
		await project.close();
		nodeFs.rmSync(dir, { recursive: true, force: true });
	}
});

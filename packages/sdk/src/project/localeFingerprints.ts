import type { Bundle, Message, Variant } from "../database/schema.js";
import { digest } from "./readFiles.js";

/**
 * Which locales' translation data changed since a directory-backed project
 * last loaded from or saved to that directory.
 *
 * `saveProjectToDirectory` uses it so that a save never overwrites a file of
 * a locale whose messages the save doesn't change, if someone edited the
 * file after the project read it (see `saveProjectToDirectory`).
 *
 * The state is a digest per locale of the rows a plugin exports for it: the
 * locale's messages, their variants, and their bundles. Comparing content
 * (and not change records) ignores writes that leave a row as it was, e.g.
 * an upsert of a whole bundle that only adds a translation. Keyed by the
 * project's Lix instance, which `loadProjectFromDirectory` returns unchanged,
 * and by the directory, so a save to another directory writes everything.
 */
const states = new WeakMap<
	object,
	Map<string, { settings: string; locales: Map<string, string> }>
>();

export type LocaleFingerprints = {
	settings: string;
	locales: Map<string, string>;
};

/** Digests the rows of every locale, and the settings. */
export async function fingerprintLocales(args: {
	rows: { bundles: Bundle[]; messages: Message[]; variants: Variant[] };
	settings: unknown;
}): Promise<LocaleFingerprints> {
	const bundles = new Map(args.rows.bundles.map((b) => [b.id, b]));
	const variantsByMessage = new Map<string, Variant[]>();
	for (const variant of args.rows.variants) {
		const list = variantsByMessage.get(variant.messageId);
		if (list) list.push(variant);
		else variantsByMessage.set(variant.messageId, [variant]);
	}
	const messagesByLocale = new Map<string, Message[]>();
	for (const message of args.rows.messages) {
		const list = messagesByLocale.get(message.locale);
		if (list) list.push(message);
		else messagesByLocale.set(message.locale, [message]);
	}
	const byId = (a: { id: string }, b: { id: string }) =>
		a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
	const locales = new Map<string, string>();
	for (const [locale, messages] of messagesByLocale) {
		const entries = [...messages].sort(byId).map((message) => {
			const bundle = bundles.get(message.bundleId);
			return [
				message.id,
				message.bundleId,
				message.selectors,
				bundle ? [bundle.declarations, bundle.description ?? null] : null,
				[...(variantsByMessage.get(message.id) ?? [])]
					.sort(byId)
					.map((variant) => [variant.id, variant.matches, variant.pattern]),
			];
		});
		locales.set(
			locale,
			await digest(new TextEncoder().encode(JSON.stringify(entries)))
		);
	}
	return { settings: JSON.stringify(args.settings), locales };
}

/** Remembers the state of the project as it is in the directory. */
export function rememberLocaleFingerprints(
	lix: object,
	projectPath: string,
	fingerprints: LocaleFingerprints
): void {
	let byPath = states.get(lix);
	if (byPath === undefined) {
		byPath = new Map();
		states.set(lix, byPath);
	}
	byPath.set(projectPath, fingerprints);
}

/**
 * The locales whose rows differ from the remembered ones, or `undefined` if
 * any locale can have changed: the project never loaded from or saved to
 * the directory, or its settings changed.
 */
export function changedLocales(
	lix: object,
	projectPath: string,
	current: LocaleFingerprints
): Set<string> | undefined {
	const previous = states.get(lix)?.get(projectPath);
	if (previous === undefined || previous.settings !== current.settings) {
		return undefined;
	}
	const changed = new Set<string>();
	for (const [locale, fingerprint] of current.locales) {
		if (previous.locales.get(locale) !== fingerprint) changed.add(locale);
	}
	// a locale whose messages were all deleted
	for (const locale of previous.locales.keys()) {
		if (!current.locales.has(locale)) changed.add(locale);
	}
	return changed;
}

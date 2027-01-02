/**
 * Variables coding agents set in the shells they run commands in: Claude
 * Code, Cursor, Gemini CLI and Codex.
 */
export const CODING_AGENT_ENV = [
  "CLAUDECODE",
  "CURSOR_AGENT",
  "GEMINI_CLI",
  "CODEX_THREAD_ID",
];

/** Whether a coding agent runs this command, as opposed to a person or CI. */
export function isCodingAgent(env: NodeJS.ProcessEnv): boolean {
  return CODING_AGENT_ENV.some((name) => env[name]?.trim());
}

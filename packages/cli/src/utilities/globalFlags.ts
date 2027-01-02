// Defines globl flags for the CLI

export const projectOption = {
  flags: "--project <path>",
  description: "Path to the inlang project.",
};

export const sourceOption = {
  flags: "--source <paths...>",
  description:
    "Files or directories to search for message usages (default: the project's parent directory). Directories skip git-ignored files, node_modules, Paraglide's output and build tool configs.",
};

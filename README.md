# ai-stuff

Personal AI tooling, experiments, and Amp plugins.

## Amp plugins

### open-new-with

Creates a new Amp thread from a tool call with optional working directory, mode, and reasoning effort.

Install globally:

```sh
amp plugins add --auto-update https://raw.githubusercontent.com/samuelcouch/ai-stuff/main/amp-plugins/open-new-with.ts
```

Install for the current workspace only:

```sh
amp plugins add --auto-update --target workspace https://raw.githubusercontent.com/samuelcouch/ai-stuff/main/amp-plugins/open-new-with.ts
```

After installing, reload plugins from the Amp command palette with `plugins: reload`, or restart Amp.

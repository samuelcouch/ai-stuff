// @amp-plugin updated automatically from https://raw.githubusercontent.com/samuelcouch/ai-stuff/main/amp-plugins/open-new-with.ts
import type { Agent, AgentReasoningEffort, BuiltinAgentMode, PluginAPI, PluginThread } from '@ampcode/plugin'

const CATEGORY = 'thread-switch'
const BUILTIN_MODES = ['smart', 'deep', 'rush'] as const
const REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const

interface OpenThreadInput {
	prompt: string
	workdir?: string
	mode?: BuiltinAgentMode
	effort?: AgentReasoningEffort
}

function parseInput(input: Record<string, unknown>): OpenThreadInput {
	const prompt = input.prompt
	const workdir = input.workdir
	const mode = input.mode
	const effort = input.effort

	return {
		prompt: typeof prompt === 'string' ? prompt.trim() : '',
		workdir: typeof workdir === 'string' && workdir.trim() ? workdir.trim() : undefined,
		mode: typeof mode === 'string' && isBuiltinMode(mode) ? mode : undefined,
		effort: typeof effort === 'string' && isReasoningEffort(effort) ? effort : undefined,
	}
}

function isBuiltinMode(value: string): value is BuiltinAgentMode {
	return (BUILTIN_MODES as readonly string[]).includes(value)
}

function isReasoningEffort(value: string): value is AgentReasoningEffort {
	return (REASONING_EFFORTS as readonly string[]).includes(value)
}

export default function (amp: PluginAPI) {
	if (!amp.experimental) {
		amp.logger.log('open-new-with requires the experimental plugin API.')
		return
	}
	const experimental = amp.experimental

	async function createAndShowThread(input: OpenThreadInput, currentThread?: PluginThread) {
		const { prompt, workdir, mode, effort } = input

		if (!prompt) {
			return 'No prompt provided.'
		}

		const agent: Agent = await agentForNewThread(currentThread, mode, effort)

		const thread = await agent.createThread({
			show: true,
			...(workdir ? { workdir } : {}),
		} as Parameters<Agent['createThread']>[0] & { workdir?: string })

		await thread.appendUserMessage({ type: 'user-message', content: prompt }, { steer: true })

		if (currentThread) {
			const state = await thread.state.get()
			amp.logger.log(`opened ${thread.id}; new thread state is ${state}`)
		}

		return `Opened ${thread.id} with: ${prompt}`
	}

	async function runThreadFromTool(input: OpenThreadInput) {
		const { prompt, workdir, mode, effort } = input

		if (!prompt) {
			return 'No prompt provided.'
		}

		const flags = [mode ? `-m ${shellQuote(mode)}` : '', effort ? `--effort ${shellQuote(effort)}` : '']
			.filter(Boolean)
			.join(' ')
		const dir = shellQuote(expandHome(workdir) ?? process.cwd())
		const quotedPrompt = shellQuote(prompt)
		const command = [
			`cd ${dir}`,
			`thread_id=$(amp ${flags} threads new | tail -n 1)`,
			`printf 'THREAD_ID=%s\n' "$thread_id"`,
			`amp ${flags} --no-archive-after-execute threads continue "$thread_id" -x ${quotedPrompt}`,
		].join(' && ')

		const result = await amp.$`bash -lc ${command}`
		if (result.exitCode !== 0) {
			return [`Failed to open new thread.`, result.stderr.trim(), result.stdout.trim()].filter(Boolean).join('\n\n')
		}

		const output = result.stdout.trim()
		const threadID = output.match(/^THREAD_ID=(T-[^\n]+)/)?.[1]
		const text = output.replace(/^THREAD_ID=T-[^\n]+\n?/, '').trim()

		return [`Opened ${threadID ?? 'new thread'} with: ${prompt}`, text].filter(Boolean).join('\n\n')
	}

	function expandHome(path: string | undefined) {
		if (!path) {
			return undefined
		}

		if (path === '~') {
			return process.env.HOME
		}

		if (path.startsWith('~/')) {
			return process.env.HOME ? `${process.env.HOME}/${path.slice(2)}` : path
		}

		return path
	}

	function shellQuote(value: string) {
		return `'${value.replace(/'/g, `'"'"'`)}'`
	}

	async function agentForNewThread(
		currentThread: PluginThread | undefined,
		mode: BuiltinAgentMode | undefined,
		effort: AgentReasoningEffort | undefined,
	): Promise<Agent> {
		if (mode) {
			return experimental.getBuiltinAgent(mode, effort ? { reasoningEffort: effort } : undefined)
		}

		if (!currentThread) {
			return experimental.getBuiltinAgent('smart', effort ? { reasoningEffort: effort } : undefined)
		}

		const currentAgent = await currentThread.agent()
		if (effort && currentAgent.definition.kind === 'builtin-agent') {
			return experimental.getBuiltinAgent(currentAgent.definition.mode, { reasoningEffort: effort })
		}

		return currentAgent
	}

	amp.registerCommand(
		'open-new-thread-with',
		{
			title: 'Open new thread with...',
			category: CATEGORY,
			description: 'Prompt for a message, create a new Amp thread, and switch to it when supported.',
		},
		async (ctx) => {
			const prompt = await ctx.ui.input({
				title: 'Open new thread with...',
				helpText: 'This creates a fresh Amp thread using the current thread’s agent mode when available.',
				submitButtonText: 'Open new thread',
			})

			if (!prompt?.trim()) {
				await ctx.ui.notify('Cancelled: no prompt provided.')
				return
			}

			const result = await createAndShowThread({ prompt: prompt.trim() }, ctx.thread)
			await ctx.ui.notify(result)
		},
	)

	amp.registerTool({
		name: 'open_new_thread_with',
		description: 'Create a new Amp thread with the given prompt and return its thread ID and response.',
		inputSchema: {
			type: 'object',
			properties: {
				prompt: {
					type: 'string',
					description: 'The user message to send as the first prompt in the new thread.',
				},
				workdir: {
					type: 'string',
					description: 'Working directory for the new thread. Omit to use Amp’s default/current workspace.',
				},
				mode: {
					type: 'string',
					enum: BUILTIN_MODES,
					description: 'Built-in Amp mode for the new thread. Omit to use Amp’s CLI default mode.',
				},
				effort: {
					type: 'string',
					enum: REASONING_EFFORTS,
					description: 'Reasoning/thinking effort for the new thread. Supported values are none, minimal, low, medium, high, xhigh, and max.',
				},
			},
			required: ['prompt'],
		},
		async execute(input, ctx) {
			return runThreadFromTool(parseInput(input))
		},
	})
}

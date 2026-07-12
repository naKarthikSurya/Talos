import { Adapter, OutputFile, TalosContext } from './index.js';
import { getAgentsMd, shouldIncludeAgentsMd } from './common.js';
import { CAPABILITY_PROFILES } from '../orchestration/capabilities.js';

export const codexAdapter: Adapter = {
  name: 'codex',
  capability: CAPABILITY_PROFILES.codex,
  async render(context: TalosContext): Promise<OutputFile[]> {
    const outputs: OutputFile[] = [];
    if (shouldIncludeAgentsMd(true, context)) {
      const agentsMd = getAgentsMd(context);
      if (agentsMd) outputs.push(agentsMd);
    }
    return outputs;
  },
};

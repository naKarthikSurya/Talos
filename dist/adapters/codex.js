import { getAgentsMd, shouldIncludeAgentsMd } from './common.js';
import { CAPABILITY_PROFILES } from '../orchestration/capabilities.js';
export const codexAdapter = {
    name: 'codex',
    capability: CAPABILITY_PROFILES.codex,
    async render(context) {
        const outputs = [];
        if (shouldIncludeAgentsMd(true, context)) {
            const agentsMd = getAgentsMd(context);
            if (agentsMd)
                outputs.push(agentsMd);
        }
        return outputs;
    },
};

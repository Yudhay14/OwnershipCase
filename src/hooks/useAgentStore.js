import { useMemo, useSyncExternalStore } from "react";
import {
  AGENT_LISTS,
  IMPORT_MODES,
  addAgent,
  getEffectiveAgentMaster,
  getEffectiveSupportMaster,
  getVersion,
  importAgents,
  removeAgent,
  resetSiteOverrides,
  restoreAgent,
  subscribe,
  updateAgent,
} from "../utils/agentStore.js";
import { DEFAULT_SITE, normalizeSite } from "../utils/sites.js";

/**
 * Binding React untuk agentStore: daftar agent efektif + aksi admin per site.
 * Re-render otomatis setiap kali daftar berubah.
 */
export function useAgentStore(site = DEFAULT_SITE) {
  const version = useSyncExternalStore(subscribe, getVersion, getVersion);
  const activeSite = normalizeSite(site);

  const agentMaster = useMemo(
    () => getEffectiveAgentMaster(activeSite),
    [version, activeSite]
  );
  const supportMaster = useMemo(
    () => getEffectiveSupportMaster(activeSite),
    [version, activeSite]
  );

  const store = useMemo(
    () => ({
      site: activeSite,
      agentMaster,
      supportMaster,
      masterCount: agentMaster.length,
      supportCount: supportMaster.length,
      addRegular: (input) => addAgent(AGENT_LISTS.REGULAR, input, activeSite),
      addSupport: (input) => addAgent(AGENT_LISTS.SUPPORT, input, activeSite),
      removeRegular: (key) => removeAgent(AGENT_LISTS.REGULAR, key, activeSite),
      removeSupport: (key) => removeAgent(AGENT_LISTS.SUPPORT, key, activeSite),
      restoreRegular: (key) => restoreAgent(AGENT_LISTS.REGULAR, key, activeSite),
      restoreSupport: (key) => restoreAgent(AGENT_LISTS.SUPPORT, key, activeSite),
      update: (list, key, patch) => updateAgent(activeSite, list, key, patch),
      importAgents: (rows, mode = IMPORT_MODES.MERGE) =>
        importAgents(activeSite, rows, mode),
      reset: () => resetSiteOverrides(activeSite),
    }),
    [agentMaster, supportMaster, activeSite]
  );

  return store;
}

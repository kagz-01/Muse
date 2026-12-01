import { createContext, useContext } from "react";

type SoloModeState = {
  enabled: boolean;
  toggle: () => Promise<void>;
};

export const SoloModeContext = createContext<SoloModeState | null>(null);

export function useSoloMode(): SoloModeState {
  const context = useContext(SoloModeContext);
  if (!context) {
    throw new Error("SoloModeContext is not available in this app shell.");
  }
  return context;
}

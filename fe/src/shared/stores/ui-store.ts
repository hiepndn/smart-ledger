import { create } from 'zustand'

type UiState = {
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  /** Mobile chat/composer focused — hide bottom nav, lift above keyboard. */
  composerFocused: boolean
  setComposerFocused: (focused: boolean) => void
}

export const useUiStore = create<UiState>((set) => ({
  sidebarOpen: false,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  composerFocused: false,
  setComposerFocused: (focused) => set({ composerFocused: focused }),
}))

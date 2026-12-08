import { create } from 'zustand'

export type AppToast = {
  id: string
  type: string
  title: string
  body: string
  link: string | null
}

type ToastState = {
  toasts: AppToast[]
  push: (toast: AppToast) => void
  dismiss: (id: string) => void
}

const MAX_TOASTS = 3

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) =>
    set((state) => {
      if (state.toasts.some((item) => item.id === toast.id)) return state
      return { toasts: [toast, ...state.toasts].slice(0, MAX_TOASTS) }
    }),
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) })),
}))

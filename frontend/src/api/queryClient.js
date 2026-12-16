import { QueryClient } from '@tanstack/react-query'

// Yagona QueryClient — auth store foydalanuvchi almashganda keshni tozalashi uchun
export const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
})

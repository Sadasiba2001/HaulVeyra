import { requestData } from '@/lib/api/client'

export interface ServiceHealth {
  status: string
  service: string
}

export function fetchServiceHealth(signal?: AbortSignal): Promise<ServiceHealth> {
  return requestData<ServiceHealth>({ url: '/health/', signal })
}

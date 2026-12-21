import type { ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { tripSettingsSchema, type TripSettings, type TripSettingsInput } from '../schemas'

const DEFAULT_SETTINGS: TripSettingsInput = {
  cargoWeightLb: '',
  checkpointIntervalMiles: '25',
}

export function TripSettingsProvider({ children }: { children: ReactNode }) {
  const form = useForm<TripSettingsInput, unknown, TripSettings>({
    defaultValues: DEFAULT_SETTINGS,
    mode: 'onTouched',
    resolver: zodResolver(tripSettingsSchema),
  })

  return <FormProvider {...form}>{children}</FormProvider>
}

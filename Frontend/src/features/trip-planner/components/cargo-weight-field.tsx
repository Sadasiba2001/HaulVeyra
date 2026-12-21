import { useId } from 'react'
import { useFormContext } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { TripSettingsInput } from '../schemas'

export function CargoWeightField() {
  const { register, formState } = useFormContext<TripSettingsInput>()
  const inputId = useId()
  const messageId = useId()
  const error = formState.errors.cargoWeightLb

  return (
    <div className="grid gap-2">
      <Label htmlFor={inputId}>Cargo weight (lb)</Label>
      <Input
        id={inputId}
        inputMode="numeric"
        autoComplete="off"
        placeholder="35,000"
        aria-invalid={Boolean(error)}
        aria-describedby={messageId}
        {...register('cargoWeightLb')}
      />
      <p
        id={messageId}
        aria-live="polite"
        className="text-[0.8125rem] text-muted-foreground data-invalid:text-destructive"
        data-invalid={error ? '' : undefined}
      >
        {error?.message ??
          'Cargo only, without the truck. Heavy loads raise the risk in strong wind.'}
      </p>
    </div>
  )
}

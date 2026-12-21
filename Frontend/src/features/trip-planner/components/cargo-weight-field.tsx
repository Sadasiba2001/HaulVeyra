import { useId } from 'react'
import { useFormContext } from 'react-hook-form'
import { FieldMessage } from '@/components/common/field-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { TripFormValues } from '../schemas'
import { formatCargoWeight } from '../utils/cargo-weight'

export function CargoWeightField() {
  const { register, formState, getValues, setValue } = useFormContext<TripFormValues>()
  const inputId = useId()
  const messageId = useId()
  const error = formState.errors.cargoWeightLb?.message

  return (
    <div className="grid gap-2">
      <Label htmlFor={inputId}>Cargo weight (lb)</Label>
      <Input
        id={inputId}
        inputMode="decimal"
        autoComplete="off"
        placeholder="35,000"
        aria-invalid={Boolean(error)}
        aria-describedby={messageId}
        {...register('cargoWeightLb', {
          onBlur: () =>
            setValue('cargoWeightLb', formatCargoWeight(getValues('cargoWeightLb')), {
              shouldValidate: true,
            }),
        })}
      />
      <FieldMessage
        id={messageId}
        error={error}
        hint="Cargo only, without the truck. Heavy loads raise the risk in strong wind."
      />
    </div>
  )
}

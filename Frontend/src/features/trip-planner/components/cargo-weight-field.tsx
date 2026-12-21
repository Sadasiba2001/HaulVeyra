import { useId, useState } from 'react'
import { useController, useFormContext } from 'react-hook-form'
import { FieldMessage } from '@/components/common/field-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useUnits } from '@/hooks/use-units'
import type { TripFormValues } from '../schemas'
import { formatCargoWeight, toCanonicalWeight } from '../utils/cargo-weight'

const EXAMPLES = { imperial: '35,000', metric: '16,000' }

export function CargoWeightField() {
  const { control } = useFormContext<TripFormValues>()
  const {
    field: { ref, name, value, onChange, onBlur },
    fieldState,
  } = useController({ control, name: 'cargoWeightLb' })
  const [draft, setDraft] = useState<string | null>(null)
  const units = useUnits()
  const inputId = useId()
  const messageId = useId()

  return (
    <div className="grid gap-2">
      <Label htmlFor={inputId}>Cargo weight ({units.getSymbol('weight')})</Label>
      <Input
        id={inputId}
        ref={ref}
        name={name}
        inputMode="decimal"
        autoComplete="off"
        placeholder={EXAMPLES[units.system]}
        value={draft ?? formatCargoWeight(value, units.system)}
        aria-invalid={fieldState.invalid}
        aria-describedby={messageId}
        onChange={({ target }) => {
          setDraft(target.value)
          onChange(toCanonicalWeight(target.value, units.system))
        }}
        onBlur={() => {
          setDraft(null)
          onBlur()
        }}
      />
      <FieldMessage
        id={messageId}
        error={fieldState.error?.message}
        hint="Cargo only, without the truck. Heavy loads raise the risk in strong wind."
      />
    </div>
  )
}

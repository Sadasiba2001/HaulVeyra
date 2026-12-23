import { useId, useState } from 'react'
import { useController, useFormContext } from 'react-hook-form'
import { FieldInfo } from '@/components/common/field-info'
import { FieldMessage } from '@/components/common/field-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useMediaQuery } from '@/hooks/use-media-query'
import { TABLET_QUERY } from '@/config/breakpoints'
import { useUnits } from '@/hooks/use-units'
import type { TripFormValues } from '../schemas'
import { formatCargoWeight, toCanonicalWeight } from '../utils/cargo-weight'

export function CargoWeightField() {
  const { control } = useFormContext<TripFormValues>()
  const {
    field: { ref, name, value, onChange, onBlur },
    fieldState,
  } = useController({ control, name: 'cargoWeightLb' })
  const [draft, setDraft] = useState<string | null>(null)
  const units = useUnits()
  const isPhone = !useMediaQuery(TABLET_QUERY)
  const inputId = useId()
  const messageId = useId()
  const symbol = units.getSymbol('weight')

  return (
    <div className="grid gap-2">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <Label htmlFor={inputId} className="max-md:text-[0.8125rem]">
          <span>
            Cargo <span className="max-[380px]:sr-only">weight</span>
          </span>{' '}
          <span className="sr-only">({symbol})</span>
        </Label>
        <FieldInfo label="About cargo weight">
          Cargo only, without the truck. Heavy loads raise the risk in strong wind.
        </FieldInfo>
      </div>
      <div className="relative">
        <Input
          id={inputId}
          ref={ref}
          name={name}
          inputMode="decimal"
          autoComplete="off"
          placeholder={isPhone ? 'Weight' : 'Enter weight'}
          className="pr-12 max-[360px]:px-2 max-[360px]:pr-7 max-md:h-12 max-md:border-border max-md:pr-8"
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
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm font-bold text-muted-foreground max-md:right-2.5"
        >
          {symbol}
        </span>
      </div>
      <FieldMessage id={messageId} error={fieldState.error?.message} />
    </div>
  )
}

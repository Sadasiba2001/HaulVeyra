import { z } from 'zod'

export const CHECKPOINT_INTERVALS_MILES = ['10', '25', '50'] as const

const MAXIMUM_CARGO_WEIGHT_LB = 100_000

export const tripSettingsSchema = z.object({
  cargoWeightLb: z
    .string()
    .trim()
    .min(1, 'Enter the cargo weight in pounds.')
    .transform((value) => Number(value.replaceAll(',', '')))
    .pipe(
      z
        .number('Use numbers only, for example 35,000.')
        .min(0, 'Cargo weight cannot be negative.')
        .max(MAXIMUM_CARGO_WEIGHT_LB, 'Cargo weight cannot be more than 100,000 lb.'),
    ),
  checkpointIntervalMiles: z.enum(CHECKPOINT_INTERVALS_MILES).transform(Number),
})

export type TripSettingsInput = z.input<typeof tripSettingsSchema>
export type TripSettings = z.output<typeof tripSettingsSchema>

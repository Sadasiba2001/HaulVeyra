import { RiskLegend } from '@/components/common/risk-legend'
import { Separator } from '@/components/ui/separator'
import { CargoWeightField } from './cargo-weight-field'
import { CheckpointIntervalField } from './checkpoint-interval-field'

export function TripPanel() {
  return (
    <>
      <CargoWeightField />
      <CheckpointIntervalField />
      <div className="grid gap-6 md:hidden">
        <Separator />
        <RiskLegend />
      </div>
    </>
  )
}

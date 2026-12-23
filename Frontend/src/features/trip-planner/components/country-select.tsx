import { useId } from 'react'
import { Globe } from 'lucide-react'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { COUNTRIES, COUNTRY_CODES, type CountryCode } from '@/config/countries'
import { usePreferencesStore } from '@/stores/preferences-store'
import { useLocationSelection } from '../hooks/use-location-selection'

export function CountrySelect() {
  const country = usePreferencesStore((state) => state.country)
  const { changeCountry } = useLocationSelection()
  const triggerId = useId()

  return (
    <div>
      <Label htmlFor={triggerId} className="sr-only">
        Country
      </Label>
      <Select value={country} onValueChange={(code: CountryCode) => changeCountry(code)}>
        <SelectTrigger
          id={triggerId}
          className="w-auto max-md:gap-1.5 max-md:border-transparent max-md:bg-transparent max-md:px-1.5 max-md:text-sm max-md:text-muted-foreground max-md:[&>svg:last-child]:hidden"
        >
          <Globe aria-hidden="true" className="size-4 text-muted-foreground" />
          <SelectValue>
            <span className="hidden min-[360px]:inline">{COUNTRIES[country].name}</span>
            <span className="min-[360px]:hidden">{country}</span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {COUNTRY_CODES.map((code) => (
            <SelectItem key={code} value={code}>
              {COUNTRIES[code].name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

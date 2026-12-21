import { create } from 'zustand'
import { COUNTRY_CODES, type CountryCode } from '@/config/countries'
import { readPreference, storePreference } from '@/lib/stored-preference'
import { UNIT_SYSTEMS, type UnitSystem } from '@/lib/units'

const COUNTRY_KEY = 'haulveyra-country'
const UNITS_KEY = 'haulveyra-units'

interface PreferencesState {
  country: CountryCode
  units: UnitSystem
  setCountry: (country: CountryCode) => void
  setUnits: (units: UnitSystem) => void
}

export const usePreferencesStore = create<PreferencesState>()((set) => ({
  country: readPreference(COUNTRY_KEY, COUNTRY_CODES),
  units: readPreference(UNITS_KEY, UNIT_SYSTEMS),
  setCountry: (country) => {
    storePreference(COUNTRY_KEY, country)
    set({ country })
  },
  setUnits: (units) => {
    storePreference(UNITS_KEY, units)
    set({ units })
  },
}))

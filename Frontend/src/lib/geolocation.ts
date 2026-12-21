const POSITION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15_000,
  maximumAge: 0,
}

const OTHER_WAYS = 'Search for a place or choose it on the map.'

const FAILURE_MESSAGES = new Map([
  [1, `Location access is blocked. Allow it in your browser settings. ${OTHER_WAYS}`],
  [2, `Your location is not available right now. ${OTHER_WAYS}`],
  [3, `Finding your location took too long. Try again. ${OTHER_WAYS}`],
])

export function requestPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext) {
      reject(new Error(`Your location can only be used on a secure (HTTPS) page. ${OTHER_WAYS}`))
      return
    }
    if (!('geolocation' in navigator)) {
      reject(new Error(`This browser cannot find your location. ${OTHER_WAYS}`))
      return
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      ({ code }) => reject(new Error(FAILURE_MESSAGES.get(code) ?? FAILURE_MESSAGES.get(2))),
      POSITION_OPTIONS,
    )
  })
}

export interface ApiSuccessBody<T> {
  success: true
  message: string
  data: T
}

export interface ValidationErrors {
  [field: string]: string[] | ValidationErrors
}

export interface ApiErrorBody {
  success: false
  message: string
  errors: { code: string } | ValidationErrors
}

export interface Attribution {
  text: string
  url: string
}

export interface Coordinates {
  latitude: number
  longitude: number
}

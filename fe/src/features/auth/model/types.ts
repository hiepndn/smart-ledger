export type AuthMode = 'login' | 'register'

export type LoginFormValues = {
  identifier: string
  password: string
}

export type RegisterFormValues = {
  name: string
  email: string
  username: string
  password: string
}

// Entidad principal
export { Payment, type PaymentProps, type CreatePaymentInput, type PaymentOperationResult } from './Payment.js'

// Estados y transiciones
export { type PaymentStatus, canTransition, assertTransition } from './PaymentStatus.js'

// Eventos de dominio
export {
  type DomainEvent,
  type PaymentEvent,
  type PaymentCreated,
  type DepositObserved,
  type PaymentConfirmed,
  type PaymentExpired,
  type PaymentCanceled,
  makePaymentCreated,
  makeDepositObserved,
  makePaymentConfirmed,
  makePaymentExpired,
  makePaymentCanceled
} from './PaymentEvents.js'

// Puertos (interfaces)
export {
  type PaymentRepository,
  type JobQueue,
  type WebhookDispatcher,
  type ChainClient,
  type PriceOracle
} from './PaymentPorts.js'

// Errores de dominio
export {
  InvalidAmountError,
  InvalidDecimalsError,
  InvalidAddressError,
  UnsupportedTokenError,
  InvalidStatusTransitionError,
  AlreadyConfirmedError,
  PaymentExpiredError,
  ConfirmationRegressionError
} from './errors.js'
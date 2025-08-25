// Tipos y constantes
export {
  type WebhookTarget,
  type WebhookTargetResolver,
  type DeliveryResult,
  type Serializable,
  type WebhookBody,
  HDR_SIGNATURE,
  HDR_EVENT_ID,
  HDR_EVENT_TYPE,
  HDR_USER_AGENT
} from './types.js';

// Utilidades de firma
export {
  buildSignatureHeader,
  defaultUserAgent,
  verifyIncoming,
  eventHeaders
} from './Signer.js';

// Cliente HTTP
export {
  type HttpClient,
  FetchHttpClient
} from './HttpClient.js';

// Dispatcher principal
export {
  HttpWebhookDispatcher,
  type HttpWebhookDispatcherDeps
} from './Dispatcher.js';
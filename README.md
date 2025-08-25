# Payment Gateway - Documentación del Proyecto

## 1. Descripción General

**Payment Gateway** es un sistema backend robusto desarrollado con Node.js y TypeScript que proporciona una solución completa para el procesamiento de pagos con integración blockchain. El proyecto implementa una arquitectura hexagonal (Clean Architecture) que separa claramente las capas de dominio, aplicación, infraestructura e interfaces.

### Objetivo del Proyecto
El sistema permite a los comerciantes:
- Crear intenciones de pago con direcciones de depósito únicas
- Monitorear depósitos en tiempo real en múltiples blockchains (Ethereum, Polygon)
- Confirmar pagos automáticamente basado en confirmaciones de red
- Recibir notificaciones webhook de eventos de pago
- Gestionar el ciclo de vida completo de transacciones cripto

### Alcance
- **Soporte Multi-Chain**: Ethereum y Polygon con posibilidad de extensión
- **Tokens Soportados**: ETH nativo, USDC, USDT y otros tokens ERC-20
- **Procesamiento Asíncrono**: Cola de trabajos con BullMQ y Redis
- **Persistencia**: PostgreSQL con Prisma ORM
- **API RESTful**: Endpoints seguros con autenticación por API key
- **Webhooks**: Notificaciones HTTP firmadas para eventos de pago

## 2. Estructura del Proyecto
payment-gateway/
├── prisma/
│   └── schema.prisma              # Esquema de base de datos
├── src/
│   ├── application/               # Casos de uso (Application Layer)
│   │   └── payment/
│   │       ├── CreatePaymentIntent.ts
│   │       ├── GetPayment.ts
│   │       ├── ObserveDeposit.ts
│   │       ├── ConfirmPayment.ts
│   │       ├── ExpirePendingPayments.ts
│   │       └── DispatchWebhooks.ts
│   ├── config/                    # Configuración del sistema
│   │   ├── blockchain.ts          # Clientes Viem para blockchains
│   │   ├── database.ts            # Configuración Prisma
│   │   ├── environment.ts         # Variables de entorno
│   │   ├── plugins.ts             # Plugins Fastify
│   │   └── redis.ts               # Configuración Redis
│   ├── domain/                    # Lógica de negocio (Domain Layer)
│   │   └── payment/
│   │       ├── Payment.ts         # Entidad agregada principal
│   │       ├── PaymentStatus.ts   # Estados y transiciones
│   │       ├── PaymentEvents.ts   # Eventos de dominio
│   │       ├── PaymentPorts.ts    # Interfaces (puertos)
│   │       └── errors.ts          # Errores de dominio
│   ├── infrastructure/            # Adaptadores (Infrastructure Layer)
│   │   ├── chain/                 # Integración blockchain
│   │   │   ├── ViemChainClient.ts
│   │   │   ├── EventListener.ts
│   │   │   └── AddressManager.ts
│   │   ├── db/                    # Persistencia
│   │   │   ├── PrismaPaymentRepository.ts
│   │   │   └── mappers.ts
│   │   ├── queue/                 # Cola de trabajos
│   │   │   ├── BullMqJobQueue.ts
│   │   │   └── processors/
│   │   └── webhooks/              # Despacho de webhooks
│   │       ├── Dispatcher.ts
│   │       └── Signer.ts
│   ├── interfaces/                # Capa de presentación
│   │   └── http/
│   │       ├── routes/            # Endpoints REST
│   │       ├── middlewares/       # Auth, idempotencia, errores
│   │       ├── schemas.ts         # Validación Zod
│   │       └── server.ts          # Servidor Fastify
│   ├── routes/                    # Rutas principales
│   ├── shared/                    # Utilidades compartidas
│   └── utils/                     # Utilidades auxiliares
├── docker-compose.yml             # Infraestructura local
├── Dockerfile                     # Imagen de producción
└── package.json                   # Dependencias y scripts


### Arquitectura Hexagonal

El proyecto sigue los principios de Clean Architecture:

- **Domain Layer**: Contiene la lógica de negocio pura, entidades y reglas de dominio
- **Application Layer**: Casos de uso que orquestan la lógica de dominio
- **Infrastructure Layer**: Adaptadores para bases de datos, APIs externas, colas
- **Interface Layer**: Controladores HTTP, schemas de validación, middlewares

## 3. Funcionalidades Principales

### 3.1 Gestión de Pagos

#### Crear Intención de Pago
- **Endpoint**: `POST /payments`
- **Funcionalidad**: Genera una dirección de depósito única para recibir pagos
- **Características**:
  - Validación de montos y tokens soportados
  - Generación determinística de direcciones
  - Configuración de tiempo de expiración
  - Soporte para metadata personalizada

#### Consultar Estado de Pago
- **Endpoint**: `GET /payments/:id`
- **Funcionalidad**: Obtiene el estado actual de un pago
- **Estados**: `pending`, `confirmed`, `expired`, `cancelled`

### 3.2 Monitoreo de Blockchain

#### Observación de Depósitos
- Escaneo automático de transacciones en blockchains configuradas
- Detección de transferencias ERC-20 y nativas
- Procesamiento asíncrono con cola de trabajos
- Reintentos automáticos en caso de errores temporales

#### Confirmación de Pagos
- Seguimiento de confirmaciones de red requeridas
- Actualización automática de estados
- Generación de eventos de dominio

### 3.3 Sistema de Webhooks

#### Notificaciones de Eventos
- Despacho automático de webhooks para eventos de pago
- Firma HMAC-SHA256 para verificación de integridad
- Reintentos con backoff exponencial
- Soporte para múltiples endpoints por comerciante

### 3.4 Gestión de Expiración

#### Expiración Automática
- Proceso programado para expirar pagos pendientes
- Limpieza de recursos y notificaciones
- Configuración flexible de políticas de expiración

## 4. Dependencias

### Dependencias de Producción

```json
{
  "@fastify/cors": "^9.0.1",           // CORS para API REST
  "@fastify/helmet": "^11.1.1",        // Seguridad HTTP
  "@fastify/rate-limit": "^9.1.0",     // Rate limiting
  "@prisma/client": "^5.7.1",          // ORM para PostgreSQL
  "bullmq": "^4.15.4",                 // Cola de trabajos con Redis
  "dotenv": "^16.3.1",                 // Variables de entorno
  "fastify": "^4.24.3",                // Framework web
  "ioredis": "^5.3.2",                 // Cliente Redis
  "viem": "^1.19.9",                   // Cliente Ethereum/blockchain
  "zod": "^3.22.4"                     // Validación de esquemas
}
```

### Dependencias de Desarrollo

```json
{
  "@types/node": "^20.10.4",
  "@typescript-eslint/eslint-plugin": "^6.13.1",
  "@typescript-eslint/parser": "^6.13.1",
  "eslint": "^8.54.0",
  "jest": "^29.7.0",
  "pino-pretty": "^13.1.1",            // Logger para desarrollo
  "prisma": "^5.7.1",                  // CLI de Prisma
  "tsx": "^4.6.2",                     // Ejecutor TypeScript
  "typescript": "^5.3.3"
}
```

### Infraestructura Externa

- **PostgreSQL 15+**: Base de datos principal
- **Redis 7+**: Cola de trabajos y caché
- **Ethereum RPC**: Alchemy, Infura o nodo propio
- **Polygon RPC**: Para soporte multi-chain

## 5. Configuración

### 5.1 Instalación

```bash
# Clonar el repositorio
git clone <repository-url>
cd payment-gateway

# Instalar dependencias
npm install

# Configurar variables de entorno
cp .env.example .env
# Editar .env con tus configuraciones
```

### 5.2 Variables de Entorno

```env
# Aplicación
NODE_ENV=development
PORT=3000
HOST=localhost
LOG_LEVEL=info

# Base de datos
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/payment_gateway"

# Redis
REDIS_URL="redis://localhost:6379"

# Blockchain
ETHEREUM_RPC_URL="https://eth-mainnet.alchemyapi.io/v2/YOUR_API_KEY"
POLYGON_RPC_URL="https://polygon-mainnet.alchemyapi.io/v2/YOUR_API_KEY"

# Opcional: Clave privada para transacciones
# PRIVATE_KEY="0x..."

# API Keys
ALCHEMY_API_KEY="your_alchemy_api_key"
INFURA_API_KEY="your_infura_api_key"
```

### 5.3 Configuración de Base de Datos

```bash
# Generar cliente Prisma
npm run db:generate

# Aplicar migraciones
npm run db:migrate

# (Opcional) Abrir Prisma Studio
npm run db:studio
```

### 5.4 Infraestructura con Docker

```bash
# Levantar servicios (PostgreSQL + Redis)
npm run docker:up

# Detener servicios
npm run docker:down
```

### 5.5 Ejecución

```bash
# Desarrollo (con hot reload)
npm run dev

# Producción
npm run build
npm start

# Linting
npm run lint
npm run lint:fix

# Tests
npm test
```

## 6. Ejemplos de Uso

### 6.1 Crear un Pago

```bash
curl -X POST http://localhost:3000/payments \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer demo-api-key-12345" \
  -H "Idempotency-Key: unique-request-id-123" \
  -d '{
    "amount": "1000000",
    "currency": "USDC",
    "chainId": 1,
    "metadata": {
      "orderId": "order-123",
      "customerId": "customer-456"
    }
  }'
```

**Respuesta:**
```json
{
  "payment": {
    "id": "01HGW2E1A2B3C4D5E6F7G8H9J0",
    "merchantId": "merchant-123",
    "amount": "1000000",
    "currency": "USDC",
    "chainId": 1,
    "status": "pending",
    "depositAddress": "0x742d35Cc6634C0532925a3b8D4C9db96C4b4d4d4",
    "confirmations": 0,
    "requiredConfirmations": 12,
    "metadata": {
      "orderId": "order-123",
      "customerId": "customer-456"
    },
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T10:30:00.000Z",
    "expiresAt": "2024-01-15T11:30:00.000Z"
  },
  "expiresAt": "2024-01-15T11:30:00.000Z"
}
```

### 6.2 Consultar Estado de Pago

```bash
curl -X GET http://localhost:3000/payments/01HGW2E1A2B3C4D5E6F7G8H9J0 \
  -H "Authorization: Bearer demo-api-key-12345"
```

### 6.3 Webhook de Confirmación

Cuando un pago se confirma, el sistema enviará un webhook:

```json
{
  "eventId": "01HGW2E1A2B3C4D5E6F7G8H9J1",
  "eventType": "PaymentConfirmed",
  "occurredAt": "2024-01-15T10:35:00.000Z",
  "paymentId": "01HGW2E1A2B3C4D5E6F7G8H9J0",
  "merchantId": "merchant-123",
  "chainId": 1,
  "txHash": "0x1234567890abcdef...",
  "confirmations": 12,
  "requiredConf": 12,
  "blockNumber": 18850000
}
```

### 6.4 Verificación de Webhook

```javascript
const crypto = require('crypto');

function verifyWebhook(payload, signature, secret) {
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  
  return signature === `sha256=${expectedSignature}`;
}

// Uso en tu endpoint
app.post('/webhook', (req, res) => {
  const signature = req.headers['x-pay-signature'];
  const payload = JSON.stringify(req.body);
  
  if (verifyWebhook(payload, signature, 'your-webhook-secret')) {
    // Procesar evento
    console.log('Webhook válido:', req.body);
    res.status(200).send('OK');
  } else {
    res.status(401).send('Invalid signature');
  }
});
```

### 6.5 Monitoreo de Salud

```bash
# Health check básico
curl http://localhost:3000/health

# Readiness check (verifica dependencias)
curl http://localhost:3000/ready
```

## Características Técnicas Destacadas

- **Idempotencia**: Previene duplicación de pagos con headers Idempotency-Key
- **Rate Limiting**: Protección contra abuso de API
- **Validación Robusta**: Schemas Zod para validación de entrada
- **Manejo de Errores**: Sistema unificado de errores con códigos específicos
- **Logging Estructurado**: Logs JSON con Pino para observabilidad
- **Graceful Shutdown**: Cierre ordenado de conexiones y recursos
- **Arquitectura Escalable**: Separación clara de responsabilidades
- **Type Safety**: TypeScript estricto en todo el proyecto

Este sistema proporciona una base sólida para el procesamiento de pagos blockchain con alta disponibilidad, seguridad y escalabilidad.
# Observability and Reliability

**When to use**: Instrumenting application/infrastructure boundaries, configuring structured logging, and protecting sensitive data in logs and error responses.

## Guidelines

- **Structured logging**: Include trace/correlation identifiers at inbound REST and outbound ACL/integration boundaries.
- **Never log secrets or PII**: Never log passwords, JWTs/tokens, API keys, or unnecessary personal data.
- **Client-safe errors**: Keep SQL, stack traces, and framework details in server logs; return RFC 9457 `ProblemDetail` with safe messages to clients.
- **Metrics & tracing**: Emit latency, error-rate, and throughput metrics on critical workflows; enable distributed tracing when the deployment supports it.
- **Idempotency**: Design retry-prone commands and integration-event consumers to be idempotent.
- **Contract preservation**: Keep HTTP routes, payloads, status codes, and DB schemas compatible during refactors.

## Checklist

- [ ] Correlation ID propagated through inbound/outbound calls
- [ ] Critical operations instrumented with latency/error metrics
- [ ] No credentials, tokens, or sensitive PII in logs
- [ ] Unexpected failures return safe `ProblemDetail` responses without stack traces

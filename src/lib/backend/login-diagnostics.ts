// Temporary diagnostics for POST /api/admin/auth/login. Never serialize the exception.
export type LoginStage = "login.request" | "login.rate_limit" | "login.database_init" |
  "login.user_lookup" | "login.password_verify" | "login.failed_attempt" |
  "login.token_create" | "login.transaction_begin" | "login.account_update" |
  "login.session_insert" | "login.audit_insert" | "login.transaction_finish" | "login.response";

const knownCodes = new Set([
  "DB_CONFIG_MISSING", "DB_PORT_INVALID", "ENOENT", "EACCES", "ECONNREFUSED",
  "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "ENETUNREACH", "EHOSTUNREACH",
  "ER_ACCESS_DENIED_ERROR", "ER_DBACCESS_DENIED_ERROR", "ER_BAD_DB_ERROR",
  "ER_HOST_NOT_PRIVILEGED", "ER_CON_COUNT_ERROR", "ER_USER_LIMIT_REACHED",
  "ER_NO_SUCH_TABLE", "ER_BAD_FIELD_ERROR", "ER_TABLEACCESS_DENIED_ERROR",
  "ER_DUP_ENTRY", "ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT", "ER_NO_REFERENCED_ROW_2",
  "PROTOCOL_CONNECTION_LOST", "HANDSHAKE_SSL_ERROR", "HANDSHAKE_NO_SSL_SUPPORT",
  "ERR_TLS_CERT_ALTNAME_INVALID", "CERT_HAS_EXPIRED", "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "ERR_CRYPTO_INVALID_SCRYPT_PARAMS", "ERR_CRYPTO_SCRYPT_INVALID_PARAMETER",
]);
const knownNames = new Set(["Error", "TypeError", "RangeError", "DrizzleError", "DrizzleQueryError"]);

export function logLoginFailure(stage: LoginStage, cause: unknown) {
  if (process.env.ADMIN_LOGIN_DIAGNOSTICS === "0") return;
  let errorName = "UnknownError";
  let code = "UNCLASSIFIED";
  // Drizzle places the mysql2 driver error in cause. Bound traversal for cyclic causes.
  for (let depth = 0; depth < 5 && cause && typeof cause === "object"; depth++) {
    const error = cause as { name?: string; code?: string; cause?: unknown };
    if (error.name && knownNames.has(error.name)) errorName = error.name;
    if (error.code && knownCodes.has(error.code)) {
      code = error.code;
      break;
    }
    cause = error.cause;
  }
  console.error({ stage, errorName, code });
}

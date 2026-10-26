// Configuration
let rawApiUrl = (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) || "/api";
if (rawApiUrl.endsWith("/")) {
  rawApiUrl = rawApiUrl.slice(0, -1);
}
if (rawApiUrl.startsWith("http") && !rawApiUrl.includes("/api")) {
  rawApiUrl = `${rawApiUrl}/api`;
}

export const CONFIG = {
  API_URL: rawApiUrl,
  TIMEOUT: 30000,
};

// API Endpoints mapping
export const ENDPOINTS = {
  // Booking
  BOOKING_VERIFY: "/customer/booking/verify",
  PRINT_OPTIONS: "/customer/print-options",
  FRAMES: "/customer/frames",

  // Payment (Bayar.gg)
  PAYMENT_QR: "/payment/qr",
  PAYMENT_STATUS: "/payment/{paymentId}/status",
  PAYMENT_CALLBACK: "/payment/midtrans/callback",

  // Session
  SESSION_START: "/session/start",
  SESSION_UPLOAD: "/session/{sessionId}/upload",
  SESSION_UPLOAD_LIVE: "/session/{sessionId}/upload-live",
  SESSION_EMAIL: "/session/{sessionId}/email",
  SESSION_COMPLETE: "/session/{sessionId}/complete",
};

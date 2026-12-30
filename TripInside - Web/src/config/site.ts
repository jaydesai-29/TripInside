/**
 * Production site configuration driven by Vite environment variables.
 * Set real contact & merchant values in your hosting dashboard (Cloudflare Pages / Vercel) or local .env.
 */
export const SITE_CONFIG = {
  name: "TripInside",
  tagline: "Multi-City Travel Planner, Safety Intelligence & Booking Desk",
  url: (import.meta.env.VITE_SITE_URL as string | undefined) || "https://tripinside.com",
  supportEmail: (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) || "",
  supportWhatsapp: ((import.meta.env.VITE_SUPPORT_WHATSAPP as string | undefined) || "").replace(/\D+/g, ""),
  razorpayKeyId: (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined) || "",
  paymentApiBase: (import.meta.env.VITE_PAYMENT_API_BASE as string | undefined) || "/api/payments",
  isLivePaymentConfigured: Boolean(import.meta.env.VITE_RAZORPAY_KEY_ID),
};


const { onCall, HttpsError } =
  require("firebase-functions/v2/https");

const { onDocumentCreated } =
  require("firebase-functions/v2/firestore");

const admin = require("firebase-admin");

admin.initializeApp();

const db = admin.firestore();

const ALLOWED_EVENTS = {
  BOOKING_ACCESS_DENIED: 70,
  PROFILE_SECURITY_CHANGE: 40,
  UNUSUAL_BOOKING_ACTIVITY: 50
};

// Authenticated backend event reporting
exports.recordSecurityEvent = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication required."
    );
  }

  const { type } = request.data || {};

  if (!Object.hasOwn(ALLOWED_EVENTS, type)) {
    throw new HttpsError(
      "invalid-argument",
      "Unsupported security event."
    );
  }

  const eventRef = await db.collection("securityEvents").add({
    type,
    userId: request.auth.uid,
    source: "authenticated-client-report",
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });

  return {
    success: true,
    eventId: eventRef.id
  };
});

// Security event analysis
exports.analyzeSecurityEvent = onDocumentCreated(
  "securityEvents/{eventId}",
  async (event) => {
    const data = event.data.data();

    if (!data || !ALLOWED_EVENTS[data.type]) return;

    const score = ALLOWED_EVENTS[data.type];

    const severity =
      score >= 70 ? "CRITICAL" :
      score >= 50 ? "HIGH" : "MEDIUM";

    await db.collection("socAlerts")
      .doc(event.params.eventId)
      .create({
        eventId: event.params.eventId,
        userId: data.userId,
        eventType: data.type,
        score,
        severity,
        status: "OPEN",
        aiReviewed: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });
  }
);

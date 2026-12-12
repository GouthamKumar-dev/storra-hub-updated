process.env.NODE_ENV ||= "test";
process.env.MONGO_URL ||= "mongodb://127.0.0.1:27017/storra-tests";
process.env.JWT_SECRET ||= "storra-test-jwt-secret";
process.env.MSG91_AUTH_KEY ||= "storra-test-msg91-key";
process.env.MSG91_EMAIL_DOMAIN ||= "example.test";
process.env.MSG91_EMAIL_FROM ||= "noreply@example.test";

import Razorpay from "razorpay";
import { env } from "./env";

const razorpay = new Razorpay({
  key_id: env.RAZORPAY_KEY_ID || "rzp_placeholder_key",
  key_secret: env.RAZORPAY_KEY_SECRET || "rzp_placeholder_secret",
});

export default razorpay;

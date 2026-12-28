import app from './app';
import { connectDB } from './config/db';

const PORT: number = Number(process.env.PORT) || 3000;

// ---------- DATABASE & SERVER START ----------
connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);

      // ---------- KEEP-ALIVE SELF-PING ----------
      // Prevents free-tier hosts (Render, Railway) from spinning down the server
      // after inactivity, which causes 2-3s cold start delays on next request.
      // Pings own health endpoint every 4 minutes (well within the 15-min idle timeout).
      if (process.env.NODE_ENV === 'production' && process.env.BACKEND_URL) {
        const KEEP_ALIVE_INTERVAL = 4 * 60 * 1000; // 4 minutes
        setInterval(async () => {
          try {
            await fetch(`${process.env.BACKEND_URL}/api/health`);
            console.log("[keep-alive] pinged successfully");
          } catch (err) {
            console.warn("[keep-alive] ping failed:", (err as Error).message);
          }
        }, KEEP_ALIVE_INTERVAL);
        console.log(`[keep-alive] enabled — pinging ${process.env.BACKEND_URL}/api/health every 4 min`);
      }
    });
  })
  .catch((error) => {
    console.error("Failed to start server:", error);
  });

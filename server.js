// const http = require("http");
// const { parse } = require("url");
// const next = require("next");

// const dev = process.env.NODE_ENV !== "production";
// const hostname = process.env.HOSTNAME || "0.0.0.0";
// const port = parseInt(process.env.PORT || "3000", 10);

// const CRON_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

// const app = next({ dev, hostname, port });
// const handle = app.getRequestHandler();

// let isCronRunning = false;

// async function runSendQueueCron() {
//   if (isCronRunning) {
//     console.log("[Cron] Previous send-queue run still in progress, skipping.");
//     return;
//   }

//   isCronRunning = true;
//   const cronUrl = `http://127.0.0.1:${port}/api/cron/send-queue`;

//   try {
//     console.log(`[Cron] Triggering ${cronUrl} at ${new Date().toISOString()}`);
//     const res = await fetch(cronUrl, { method: "POST" });
//     const data = await res.json();
//     console.log("[Cron] send-queue response:", JSON.stringify(data));
//   } catch (err) {
//     console.error("[Cron] send-queue failed:", err?.message || err);
//   } finally {
//     isCronRunning = false;
//   }
// }

// app.prepare().then(() => {
//   const server = http.createServer((req, res) => {
//     const parsedUrl = parse(req.url, true);
//     handle(req, res, parsedUrl);
//   });

//   server.listen(port, hostname, () => {
//     console.log(`> Ready on http://${hostname}:${port} (dev=${dev})`);
//     console.log(`[Cron] Scheduling /api/cron/send-queue every 5 minutes (${CRON_INTERVAL_MS}ms)`);

//     setInterval(runSendQueueCron, CRON_INTERVAL_MS);
//   });
// });

import express from "express";
import cors from "cors";
import path from "path";
import activitiesRouter from "./routes/activities";
import registrationsRouter from "./routes/registrations";
import checkinRouter from "./routes/checkin";
import statisticsRouter from "./routes/statistics";
import usersRouter from "./routes/users";
import feedbackRouter from "./routes/feedback";
import certificatesRouter from "./routes/certificates";
import growthRouter from "./routes/growth";

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use("/api/activities", activitiesRouter);
app.use("/api/registrations", registrationsRouter);
app.use("/api/checkin", checkinRouter);
app.use("/api/statistics", statisticsRouter);
app.use("/api/users", usersRouter);
app.use("/api/feedback", feedbackRouter);
app.use("/api/certificates", certificatesRouter);
app.use("/api/growth", growthRouter);

// 静态文件 - 管理后台
const adminDist = path.join(__dirname, "..", "public", "admin");
app.use("/admin", express.static(adminDist));

// 静态文件 - 用户端
const clientDist = path.join(__dirname, "..", "public", "client");
app.use("/", express.static(clientDist));

app.get("/api/health", (_req, res) => {
  res.json({ success: true, message: "瑞净人家党建系统运行中" });
});

app.listen(PORT, () => {
  console.log(`🚀 服务器运行在 http://localhost:${PORT}`);
  console.log(`📊 管理后台: http://localhost:${PORT}/admin`);
  console.log(`📱 用户端: http://localhost:${PORT}`);
});

export default app;

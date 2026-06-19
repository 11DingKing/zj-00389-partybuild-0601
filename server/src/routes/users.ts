import { Router, Request, Response } from "express";
import db from "../db";

const router = Router();

// 获取用户列表
router.get("/", (_req: Request, res: Response) => {
  const users = db
    .prepare(
      `
    SELECT u.*,
      (SELECT COUNT(*) FROM registrations WHERE userId = u.id AND status = 'registered') as registeredCount,
      (SELECT COUNT(*) FROM checkin_records WHERE userId = u.id AND status = 'checked_in') as checkinCount,
      (SELECT COALESCE(SUM(serviceHours), 0) FROM checkin_records WHERE userId = u.id AND status = 'checked_in') as totalHours
    FROM users u
    ORDER BY u.createdAt DESC
  `,
    )
    .all();

  res.json({
    success: true,
    data: users,
  });
});

// 获取用户详情
router.get("/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(id));

  if (!user) {
    res.status(404).json({ success: false, message: "用户不存在" });
    return;
  }

  res.json({ success: true, data: user });
});

// 创建用户
router.post("/", (req: Request, res: Response) => {
  const { name, phone, idCard, isPartyMember } = req.body;

  try {
    const stmt = db.prepare(`
      INSERT INTO users (name, phone, idCard, isPartyMember)
      VALUES (?, ?, ?, ?)
    `);
    const result = stmt.run(name, phone, idCard || "", isPartyMember ? 1 : 0);

    res.json({
      success: true,
      data: { id: result.lastInsertRowid },
    });
  } catch (err: any) {
    if (err.code === "SQLITE_CONSTRAINT") {
      res.status(400).json({ success: false, message: "手机号已存在" });
    } else {
      res.status(500).json({ success: false, message: err.message });
    }
  }
});

// 根据手机号查找或创建用户（简化登录）
router.post("/findOrCreate", (req: Request, res: Response) => {
  const { phone, name, idCard, isPartyMember } = req.body;

  let user = db.prepare("SELECT * FROM users WHERE phone = ?").get(phone);

  if (!user) {
    const stmt = db.prepare(`
      INSERT INTO users (name, phone, idCard, isPartyMember)
      VALUES (?, ?, ?, ?)
    `);
    const result = stmt.run(
      name || "匿名用户",
      phone,
      idCard || "",
      isPartyMember ? 1 : 0,
    );
    user = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(result.lastInsertRowid);
  }

  res.json({ success: true, data: user });
});

// 更新用户
router.put("/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, phone, idCard, isPartyMember } = req.body;

  const stmt = db.prepare(`
    UPDATE users SET name = ?, phone = ?, idCard = ?, isPartyMember = ?
    WHERE id = ?
  `);
  stmt.run(name, phone, idCard || "", isPartyMember ? 1 : 0, Number(id));

  res.json({ success: true, message: "更新成功" });
});

// 删除用户
router.delete("/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  db.prepare("DELETE FROM users WHERE id = ?").run(Number(id));
  res.json({ success: true, message: "删除成功" });
});

export default router;

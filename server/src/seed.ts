import db from "./db";

function seed() {
  console.log("🌱 开始生成示例数据...");

  // 清空现有数据
  db.exec("DELETE FROM checkin_records");
  db.exec("DELETE FROM registrations");
  db.exec("DELETE FROM activities");
  db.exec("DELETE FROM users");

  // 插入示例用户
  const users = [
    {
      name: "张美丽",
      phone: "13800138001",
      idCard: "110101199001010001",
      isPartyMember: 1,
    },
    {
      name: "李淑芳",
      phone: "13800138002",
      idCard: "110101199202020002",
      isPartyMember: 1,
    },
    {
      name: "王桂英",
      phone: "13800138003",
      idCard: "110101198803030003",
      isPartyMember: 0,
    },
    {
      name: "陈秀兰",
      phone: "13800138004",
      idCard: "110101199504040004",
      isPartyMember: 0,
    },
    {
      name: "刘凤霞",
      phone: "13800138005",
      idCard: "110101198705050005",
      isPartyMember: 1,
    },
    {
      name: "赵金梅",
      phone: "13800138006",
      idCard: "110101199106060006",
      isPartyMember: 0,
    },
    {
      name: "孙丽华",
      phone: "13800138007",
      idCard: "110101198507070007",
      isPartyMember: 1,
    },
    {
      name: "周玉珍",
      phone: "13800138008",
      idCard: "110101199308080008",
      isPartyMember: 0,
    },
    {
      name: "吴秀珍",
      phone: "13800138009",
      idCard: "110101198909090009",
      isPartyMember: 0,
    },
    {
      name: "郑桂兰",
      phone: "13800138010",
      idCard: "110101199410100010",
      isPartyMember: 1,
    },
    {
      name: "马红梅",
      phone: "13800138011",
      idCard: "110101199011110011",
      isPartyMember: 0,
    },
    {
      name: "朱晓燕",
      phone: "13800138012",
      idCard: "110101198612120012",
      isPartyMember: 1,
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (name, phone, idCard, isPartyMember)
    VALUES (?, ?, ?, ?)
  `);

  const userIds: number[] = [];
  users.forEach((user) => {
    const r = insertUser.run(
      user.name,
      user.phone,
      user.idCard,
      user.isPartyMember,
    );
    userIds.push(Number(r.lastInsertRowid));
  });
  const userCount = userIds.length;

  console.log("✅ 已创建 12 个示例用户");

  // 插入示例活动
  const now = new Date();
  const activities = [
    {
      title: "党员学习二十大精神专题会",
      category: "party_activity",
      description:
        "深入学习贯彻党的二十大精神，加强党员思想政治建设，提高党员政治素养。",
      location: "公司党建活动室",
      startTime: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      endTime: new Date(
        now.getTime() + 2 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      quota: 15,
      targetAudience: "全体党员",
      serviceHours: 0,
      status: "upcoming",
    },
    {
      title: "家政服务技能大比武",
      category: "skill_competition",
      description:
        "展示家政服务技能，比拼专业水平，包括清洁、烹饪、护理等多个项目。",
      location: "公司培训中心",
      startTime: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      endTime: new Date(
        now.getTime() + 5 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      quota: 20,
      targetAudience: "全体家政人员",
      serviceHours: 0,
      status: "upcoming",
    },
    {
      title: "暖心慰问独居老人活动",
      category: "warm_visit",
      description:
        "走进社区，为独居老人送去温暖，帮助打扫卫生、陪伴聊天、送去慰问品。",
      location: "阳光社区",
      startTime: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      endTime: new Date(
        now.getTime() + 7 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      quota: 10,
      targetAudience: "党员及志愿者",
      serviceHours: 3,
      status: "upcoming",
    },
    {
      title: "社区环境清洁志愿服务",
      category: "volunteer_service",
      description: "清洁社区公共区域，美化居住环境，弘扬志愿服务精神。",
      location: "和平社区",
      startTime: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      endTime: new Date(
        now.getTime() - 3 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      quota: 15,
      targetAudience: "全体人员",
      serviceHours: 4,
      status: "completed",
    },
    {
      title: "党建知识竞赛",
      category: "party_activity",
      description: "以赛促学，提升党员理论水平和党性修养，丰富党建活动形式。",
      location: "公司会议室",
      startTime: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      endTime: new Date(
        now.getTime() - 7 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      quota: 20,
      targetAudience: "全体党员",
      serviceHours: 0,
      status: "completed",
    },
    {
      title: "关爱留守儿童志愿活动",
      category: "volunteer_service",
      description: "为留守儿童辅导功课、开展文体活动，送去关爱和陪伴。",
      location: "希望小学",
      startTime: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      endTime: new Date(
        now.getTime() - 14 * 24 * 60 * 60 * 1000 + 5 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      quota: 12,
      targetAudience: "党员及志愿者",
      serviceHours: 5,
      status: "completed",
    },
    {
      title: "烹饪技能培训提升班",
      category: "skill_competition",
      description: "提升家政人员烹饪技能，学习家常菜、营养餐制作技巧。",
      location: "公司培训厨房",
      startTime: new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      endTime: new Date(
        now.getTime() + 10 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      quota: 10,
      targetAudience: "全体家政人员",
      serviceHours: 0,
      status: "upcoming",
    },
  ];

  const insertActivity = db.prepare(`
    INSERT INTO activities (title, category, description, location, startTime, endTime, quota, targetAudience, serviceHours, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const activityIds: number[] = [];
  activities.forEach((activity) => {
    const result = insertActivity.run(
      activity.title,
      activity.category,
      activity.description,
      activity.location,
      activity.startTime,
      activity.endTime,
      activity.quota,
      activity.targetAudience,
      activity.serviceHours,
      activity.status,
    );
    activityIds.push(Number(result.lastInsertRowid));
  });

  console.log("✅ 已创建 7 场示例活动");

  // 生成报名记录
  const insertRegistration = db.prepare(`
    INSERT INTO registrations (activityId, userId, status, waitlistOrder, registeredAt)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertCheckin = db.prepare(`
    INSERT INTO checkin_records (activityId, userId, status, checkinTime, serviceHours)
    VALUES (?, ?, ?, ?, ?)
  `);

  // 为已完成的活动添加报名和签到记录
  for (let i = 3; i < activityIds.length; i++) {
    const activityId = activityIds[i];
    const activity = activities[i];
    const numParticipants = Math.min(
      userCount,
      Math.floor(Math.random() * 5) + 7,
    ); // 7-12人

    for (let j = 0; j < numParticipants; j++) {
      const userId = userIds[j];
      const registeredAt = new Date(
        new Date(activity.startTime).getTime() -
          Math.random() * 3 * 24 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 19)
        .replace("T", " ");

      insertRegistration.run(
        activityId,
        userId,
        "registered",
        null,
        registeredAt,
      );

      // 大部分人签到
      if (Math.random() > 0.15) {
        const checkinTime = new Date(
          new Date(activity.startTime).getTime() +
            Math.random() * 30 * 60 * 1000,
        )
          .toISOString()
          .slice(0, 19)
          .replace("T", " ");
        const hours =
          activity.category === "volunteer_service" ? activity.serviceHours : 0;
        insertCheckin.run(activityId, userId, "checked_in", checkinTime, hours);
      } else {
        insertCheckin.run(activityId, userId, "absent", null, 0);
      }
    }
  }

  // 为即将开始的活动添加一些报名
  for (let i = 0; i < 3; i++) {
    const activityId = activityIds[i];
    const activity = activities[i];
    const numRegistrations = Math.min(
      userCount,
      Math.floor(Math.random() * 5) + 5,
    );

    for (let j = 0; j < numRegistrations; j++) {
      const userId = userIds[j];
      const registeredAt = new Date(
        now.getTime() - Math.random() * 2 * 24 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 19)
        .replace("T", " ");

      insertRegistration.run(
        activityId,
        userId,
        "registered",
        null,
        registeredAt,
      );
      insertCheckin.run(activityId, userId, "pending", null, 0);
    }

    // 为第3个活动（暖心慰问）添加候补
    if (i === 2) {
      for (let j = 10; j < userCount; j++) {
        const userId = userIds[j];
        insertRegistration.run(
          activityId,
          userId,
          "waitlist",
          j - 9,
          new Date().toISOString().slice(0, 19).replace("T", " "),
        );
        insertCheckin.run(activityId, userId, "pending", null, 0);
      }
    }
  }

  console.log("✅ 已生成示例报名记录");

  // 为已签到的参与者生成活动反馈
  const insertFeedback = db.prepare(`
    INSERT OR IGNORE INTO activity_feedback (activityId, userId, rating, content, createdAt)
    VALUES (?, ?, ?, ?, ?)
  `);
  const feedbackContents = [
    "活动组织得很用心，收获满满！",
    "感谢公司提供这样的学习机会，下次还来",
    "内容丰富，对工作帮助很大",
    "希望以后能多举办这类活动",
    "互动环节很有趣，认识了很多同事",
    "活动安排合理，时间紧凑但不紧张",
    "老师讲得很好，学到了很多实用技能",
    "非常有意义的活动，体现了党建引领",
    "场地和服务都很到位",
    "整体体验很好，点赞！",
  ];

  const feedbackRatingMap = [5, 5, 4, 5, 4, 4, 5, 5, 3, 5];
  let feedbackCount = 0;

  for (let i = 3; i < activityIds.length; i++) {
    const activityId = activityIds[i];
    const activity = activities[i];
    const numParticipants = Math.min(userCount, 7 + i);
    for (let j = 0; j < numParticipants; j++) {
      const userId = userIds[j];
      // 约 65% 的已签到用户会提交反馈
      if (Math.random() > 0.35) {
        const fidx = Math.floor(Math.random() * feedbackContents.length);
        const createTime = new Date(
          new Date(activity.endTime).getTime() +
            (2 + Math.random() * 24) * 3600 * 1000,
        )
          .toISOString()
          .slice(0, 19)
          .replace("T", " ");
        insertFeedback.run(
          activityId,
          userId,
          feedbackRatingMap[fidx],
          feedbackContents[fidx],
          createTime,
        );
        feedbackCount++;
      }
    }
  }
  console.log(`✅ 已生成 ${feedbackCount} 条活动反馈`);

  // 为已完成活动生成志愿服务证明
  const insertCert = db.prepare(`
    INSERT OR IGNORE INTO volunteer_certificates
      (activityId, userId, serviceHours, certificateNo, status, generatedAt, approvedAt, approver, rejectReason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  let certCount = 0;
  for (let i = 3; i < activityIds.length; i++) {
    const activityId = activityIds[i];
    const activity = activities[i];
    const hours = activity.serviceHours || 0;
    const numParticipants = Math.min(userCount, 7 + i);
    for (let j = 0; j < numParticipants; j++) {
      const userId = userIds[j];
      const checkinRow = db
        .prepare(
          "SELECT status FROM checkin_records WHERE activityId=? AND userId=?",
        )
        .get(activityId, userId);
      if (!checkinRow || checkinRow.status !== "checked_in") continue;
      if (hours <= 0) continue;

      const dateStr = activity.startTime.slice(0, 10).replace(/-/g, "");
      const seq = String(1001 + j);
      const certNo = `RJZY${dateStr}${seq}`;
      const rand = Math.random();
      let status: string = "pending";
      let approvedAt: string | null = null;
      let approver: string | null = null;
      let rejectReason: string | null = null;
      if (rand < 0.7) {
        status = "approved";
        approvedAt = new Date(
          new Date(activity.endTime).getTime() + 48 * 3600 * 1000,
        )
          .toISOString()
          .slice(0, 19)
          .replace("T", " ");
        approver = "系统管理员";
      } else if (rand < 0.75) {
        status = "rejected";
        rejectReason = "活动信息核对中";
      }

      const genTime = new Date(
        new Date(activity.endTime).getTime() + 24 * 3600 * 1000,
      )
        .toISOString()
        .slice(0, 19)
        .replace("T", " ");

      const result = insertCert.run(
        activityId,
        userId,
        hours,
        certNo,
        status,
        genTime,
        approvedAt,
        approver,
        rejectReason,
      );
      if (result.changes > 0) certCount++;
    }
  }
  console.log(`✅ 已生成 ${certCount} 张志愿服务证明`);

  console.log("🎉 数据初始化完成！");
}

seed();

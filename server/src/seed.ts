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

  users.forEach((user) => {
    insertUser.run(user.name, user.phone, user.idCard, user.isPartyMember);
  });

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
    const numParticipants = Math.floor(Math.random() * 6) + 8; // 8-13人

    for (let j = 1; j <= numParticipants; j++) {
      const userId = j;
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
    const numRegistrations = Math.floor(Math.random() * 5) + 5; // 5-9人

    for (let j = 1; j <= numRegistrations; j++) {
      const userId = j;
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
      for (let j = 11; j <= 12; j++) {
        const userId = j;
        insertRegistration.run(
          activityId,
          userId,
          "waitlist",
          j - 10,
          new Date().toISOString().slice(0, 19).replace("T", " "),
        );
        insertCheckin.run(activityId, userId, "pending", null, 0);
      }
    }
  }

  console.log("✅ 已生成示例报名记录");
  console.log("🎉 数据初始化完成！");
}

seed();

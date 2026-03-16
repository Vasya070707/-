import express from "express";
import session from "express-session";
import bcrypt from "bcrypt";
import { Sequelize, DataTypes } from "sequelize";
import path from "path";
import { fileURLToPath } from "url";

// --- базовая настройка сервера ---
const app = express();
const PORT = 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json());
app.use(
  session({
    secret: "citadel-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
    },
  })
);

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// --- инициализация Sequelize + модели ---
const sequelize = new Sequelize({
  dialect: "sqlite",
  storage: "public/contentDB.sqlite",
  logging: false,
});

// 1) Пользователь
const User = sequelize.define("User", {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  phone: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  passwordHash: {
    type: DataTypes.STRING,
    allowNull: false,
  },
});

// 2) Класс (тренировка в расписании)
const Class = sequelize.define("Class", {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  coach: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  level: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  durationMin: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  day: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  time: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  spotsTotal: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 12,
  },
});

// 2.1) Тренер (для страницы "Команда" и админ‑панели)
const Trainer = sequelize.define("Trainer", {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  speciality: {
    type: DataTypes.STRING,
    allowNull: false,
  },
});

// 3) Запись пользователя на тренировку
const Booking = sequelize.define("Booking", {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
});

User.hasMany(Booking, { foreignKey: "userId" });
Booking.belongsTo(User, { foreignKey: "userId" });

Class.hasMany(Booking, { foreignKey: "classId", as: "bookings" });
Booking.belongsTo(Class, { foreignKey: "classId" });

// --- инициализация БД и наполнение расписания ---
async function initDb() {
  try {
    await sequelize.authenticate();
    console.log("Соединение с БД установлено");
    await sequelize.sync();

    const trainersCount = await Trainer.count();
    if (trainersCount === 0) {
      await Trainer.bulkCreate([
        { name: "Иван Петров", speciality: "Функциональный тренинг и силовая подготовка" },
        { name: "Анна Смирнова", speciality: "Силовая подготовка и здоровье спины" },
        { name: "Кирилл Иванов", speciality: "Бокс и кикбоксинг" },
      ]);
      console.log("Созданы стартовые тренеры для страницы «Команда»");
    }

    const classesCount = await Class.count();
    if (classesCount === 0) {
      await Class.bulkCreate([
        {
          title: "CITADEL Base",
          coach: "Иван Петров",
          level: "Базовый",
          durationMin: 60,
          day: "Понедельник",
          time: "19:00",
          spotsTotal: 14,
        },
        {
          title: "Strength Lab",
          coach: "Анна Смирнова",
          level: "Продвинутый",
          durationMin: 75,
          day: "Среда",
          time: "20:00",
          spotsTotal: 12,
        },
        {
          title: "Boxing & Kickboxing",
          coach: "Кирилл Иванов",
          level: "Средний",
          durationMin: 60,
          day: "Пятница",
          time: "19:30",
          spotsTotal: 16,
        },
      ]);
      console.log("Созданы стартовые тренировки для расписания");
    }
  } catch (err) {
    console.error("Ошибка БД:", err);
  }
}

// --- утилиты ---
function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: "UNAUTHORIZED" });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session || !req.session.isAdmin) {
    return res.status(401).json({ error: "ADMIN_UNAUTHORIZED" });
  }
  next();
}

function sanitizeUser(user) {
  if (!user) return null;
  const plain = user.toJSON();
  delete plain.passwordHash;
  return plain;
}

// --- Auth API ---
app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, phone, password } = req.body || {};
    if (!name || !phone || !password) {
      return res
        .status(400)
        .json({ error: "Имя, телефон и пароль обязательны" });
    }

    const existing = await User.findOne({ where: { phone } });
    if (existing) {
      return res.status(409).json({ error: "PHONE_EXISTS" });
    }

    // здесь пароль хэшируется перед сохранением в базу (bcrypt + соль)
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, phone, passwordHash });

    req.session.userId = user.id;
    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error("Ошибка регистрации:", err);
    res.status(500).json({ error: "REGISTER_FAILED" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { phone, password } = req.body || {};
    if (!phone || !password) {
      return res.status(400).json({ error: "PHONE_AND_PASSWORD_REQUIRED" });
    }

    const user = await User.findOne({ where: { phone } });
    if (!user) {
      return res.status(401).json({ error: "INVALID_CREDENTIALS" });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: "INVALID_CREDENTIALS" });
    }

    req.session.userId = user.id;
    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error("Ошибка логина:", err);
    res.status(500).json({ error: "LOGIN_FAILED" });
  }
});

app.post("/api/auth/logout", (req, res) => {
  if (!req.session) return res.json({ ok: true });
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

// --- Admin auth (demo: admin/admin) ---
app.post("/api/admin/login", async (req, res) => {
  const { login, phone, password } = req.body || {};
  const userLogin = String(login || phone || "").trim().toLowerCase();
  if (!userLogin || !password) {
    return res.status(400).json({ error: "LOGIN_AND_PASSWORD_REQUIRED" });
  }
  if (userLogin === "admin" && password === "admin") {
    req.session.isAdmin = true;
    // чтобы не мешать обычной авторизации
    delete req.session.userId;
    return res.json({ ok: true });
  }
  return res.status(401).json({ error: "INVALID_CREDENTIALS" });
});

app.post("/api/admin/logout", (req, res) => {
  if (!req.session) return res.json({ ok: true });
  req.session.isAdmin = false;
  res.json({ ok: true });
});

app.get("/api/admin/me", (req, res) => {
  if (!req.session || !req.session.isAdmin) {
    return res.status(401).json({ error: "ADMIN_UNAUTHORIZED" });
  }
  res.json({ ok: true });
});

app.get("/api/auth/me", async (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: "UNAUTHORIZED" });
  }
  const user = await User.findByPk(req.session.userId);
  if (!user) {
    return res.status(401).json({ error: "UNAUTHORIZED" });
  }
  res.json({ user: sanitizeUser(user) });
});

// --- Classes + bookings API ---
app.get("/api/classes", async (req, res) => {
  try {
    const classes = await Class.findAll({
      include: [{ model: Booking, as: "bookings", attributes: ["id"] }],
      order: [["day", "ASC"], ["time", "ASC"]],
    });

    const result = classes.map((c) => {
      const plain = c.toJSON();
      const spotsTaken = (plain.bookings || []).length;
      return {
        id: plain.id,
        title: plain.title,
        coach: plain.coach,
        level: plain.level,
        durationMin: plain.durationMin,
        day: plain.day,
        time: plain.time,
        spotsTotal: plain.spotsTotal,
        spotsTaken,
      };
    });

    res.json({ classes: result });
  } catch (err) {
    console.error("Ошибка чтения расписания:", err);
    res.status(500).json({ error: "CLASSES_FAILED" });
  }
});

// --- Trainers (public) ---
app.get("/api/trainers", async (req, res) => {
  try {
    const trainers = await Trainer.findAll({ order: [["id", "ASC"]] });
    res.json({ trainers: trainers.map((t) => t.toJSON()) });
  } catch (err) {
    console.error("Ошибка чтения тренеров:", err);
    res.status(500).json({ error: "TRAINERS_FAILED" });
  }
});

// --- Admin API: trainers ---
app.get("/api/admin/trainers", requireAdmin, async (req, res) => {
  const trainers = await Trainer.findAll({ order: [["id", "ASC"]] });
  res.json({ trainers: trainers.map((t) => t.toJSON()) });
});

app.post("/api/admin/trainers", requireAdmin, async (req, res) => {
  const { name, speciality } = req.body || {};
  if (!name || !speciality) {
    return res.status(400).json({ error: "NAME_AND_SPECIALITY_REQUIRED" });
  }
  const trainer = await Trainer.create({ name, speciality });
  res.json({ trainer: trainer.toJSON() });
});

app.delete("/api/admin/trainers/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const trainer = await Trainer.findByPk(id);
  if (!trainer) return res.status(404).json({ error: "TRAINER_NOT_FOUND" });
  await trainer.destroy();
  res.json({ ok: true });
});

// --- Admin API: classes ---
app.get("/api/admin/classes", requireAdmin, async (req, res) => {
  const classes = await Class.findAll({ order: [["day", "ASC"], ["time", "ASC"]] });
  res.json({ classes: classes.map((c) => c.toJSON()) });
});

app.post("/api/admin/classes", requireAdmin, async (req, res) => {
  const { title, coach, level, durationMin, day, time, spotsTotal } = req.body || {};
  if (!title || !coach || !level || !durationMin || !day || !time) {
    return res.status(400).json({ error: "FIELDS_REQUIRED" });
  }
  const cls = await Class.create({
    title,
    coach,
    level,
    durationMin: Number(durationMin),
    day,
    time,
    spotsTotal: spotsTotal ? Number(spotsTotal) : undefined,
  });
  res.json({ class: cls.toJSON() });
});

app.delete("/api/admin/classes/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const cls = await Class.findByPk(id);
  if (!cls) return res.status(404).json({ error: "CLASS_NOT_FOUND" });
  await Booking.destroy({ where: { classId: id } });
  await cls.destroy();
  res.json({ ok: true });
});

// --- Admin API: users ---
app.get("/api/admin/users", requireAdmin, async (req, res) => {
  const users = await User.findAll({ order: [["id", "ASC"]] });
  const bookings = await Booking.findAll({ attributes: ["id", "userId"] });
  const counts = new Map();
  bookings.forEach((b) => {
    const uid = b.userId;
    counts.set(uid, (counts.get(uid) || 0) + 1);
  });
  res.json({
    users: users.map((u) => {
      const plain = sanitizeUser(u);
      return { ...plain, bookingsCount: counts.get(u.id) || 0 };
    }),
  });
});

app.get("/api/bookings", requireAuth, async (req, res) => {
  try {
    const bookings = await Booking.findAll({
      where: { userId: req.session.userId },
      include: [{ model: Class }],
      order: [["createdAt", "DESC"]],
    });

    const result = bookings.map((b) => {
      const plain = b.toJSON();
      return {
        id: plain.id,
        classId: plain.classId,
        createdAt: plain.createdAt,
        class: plain.Class,
      };
    });

    res.json({ bookings: result });
  } catch (err) {
    console.error("Ошибка чтения записей:", err);
    res.status(500).json({ error: "BOOKINGS_FAILED" });
  }
});

app.post("/api/bookings", requireAuth, async (req, res) => {
  try {
    const { classId } = req.body || {};
    const userId = req.session.userId;

    if (!classId) {
      return res.status(400).json({ error: "CLASS_ID_REQUIRED" });
    }

    const cls = await Class.findByPk(classId, {
      include: [{ model: Booking, as: "bookings", attributes: ["id"] }],
    });
    if (!cls) {
      return res.status(404).json({ error: "CLASS_NOT_FOUND" });
    }

    const existing = await Booking.findOne({ where: { userId, classId } });
    if (existing) {
      return res.status(409).json({ error: "ALREADY_BOOKED" });
    }

    const spotsTaken = cls.bookings ? cls.bookings.length : 0;
    if (spotsTaken >= cls.spotsTotal) {
      return res.status(409).json({ error: "NO_SPOTS_LEFT" });
    }

    const booking = await Booking.create({ userId, classId });
    res.json({ bookingId: booking.id });
  } catch (err) {
    console.error("Ошибка записи на тренировку:", err);
    res.status(500).json({ error: "BOOKING_FAILED" });
  }
});

app.post("/api/bookings/:classId/cancel", requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const classId = Number(req.params.classId);
    if (!classId) {
      return res.status(400).json({ error: "CLASS_ID_REQUIRED" });
    }

    const booking = await Booking.findOne({
      where: { userId, classId },
    });
    if (!booking) {
      return res.status(404).json({ error: "BOOKING_NOT_FOUND" });
    }

    await booking.destroy();
    res.json({ ok: true });
  } catch (err) {
    console.error("Ошибка отмены записи:", err);
    res.status(500).json({ error: "CANCEL_FAILED" });
  }
});

// --- старт сервера ---
initDb().then(() => {
  app.listen(PORT, () => console.log(`server started on http://localhost:${PORT}`));
});
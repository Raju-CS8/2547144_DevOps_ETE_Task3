const express = require("express");
const mongoose = require("mongoose");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://mongo:27017/webappdb";

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  priority: { type: String, enum: ["High", "Medium", "Low"], default: "Medium" },
  completed: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

const Task = mongoose.model("Task", taskSchema);

let dbConnected = false;
let memorySeq = 3;
let memoryTasks = [
  { _id: "1", title: "Containerize Node.js app with Docker", priority: "High", completed: true, createdAt: new Date() },
  { _id: "2", title: "Configure GitHub Actions CI workflow", priority: "Medium", completed: false, createdAt: new Date() }
];

mongoose
  .connect(MONGO_URI, { serverSelectionTimeoutMS: 3000 })
  .then(() => {
    dbConnected = true;
    console.log("Connected to MongoDB:", MONGO_URI);
  })
  .catch((err) => {
    console.log("MongoDB unavailable, running in in-memory mode:", err.message);
  });

app.get("/api/tasks", async (req, res) => {
  try {
    const tasks = dbConnected
      ? await Task.find().sort({ createdAt: -1 })
      : memoryTasks;
    res.json({ dbConnected, tasks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/tasks", async (req, res) => {
  try {
    const title = (req.body.title || "").trim();
    const priority = ["High", "Medium", "Low"].includes(req.body.priority)
      ? req.body.priority
      : "Medium";

    if (!title) {
      return res.status(400).json({ error: "Task title is required" });
    }

    if (dbConnected) {
      const task = await Task.create({ title, priority });
      return res.status(201).json(task);
    }

    const task = {
      _id: String(memorySeq++),
      title,
      priority,
      completed: false,
      createdAt: new Date()
    };
    memoryTasks.unshift(task);
    res.status(201).json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch("/api/tasks/:id/toggle", async (req, res) => {
  try {
    if (dbConnected) {
      const task = await Task.findById(req.params.id);
      if (!task) return res.status(404).json({ error: "Task not found" });
      task.completed = !task.completed;
      await task.save();
      return res.json(task);
    }

    const task = memoryTasks.find((t) => t._id === req.params.id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    task.completed = !task.completed;
    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/tasks/:id", async (req, res) => {
  try {
    if (dbConnected) {
      await Task.findByIdAndDelete(req.params.id);
      return res.json({ deleted: true });
    }
    memoryTasks = memoryTasks.filter((t) => t._id !== req.params.id);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/health", (req, res) => {
  res.json({ status: "healthy", app: "TaskFlow Node.js WebApp", version: "1.0.0", mongodb: dbConnected });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`TaskFlow WebApp listening on http://localhost:${PORT}`);
});

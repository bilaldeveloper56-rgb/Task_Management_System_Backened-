import BoardTemplate from "../models/BoardTemplate.js";
import Board from "../models/Board.js";
import Task from "../models/Task.js";
import ActivityLog from "../models/ActivityLog.js";

/**
 * Automatically seeds default reusable templates if none exist in the database.
 */
export const seedTemplates = async () => {
  try {
    const count = await BoardTemplate.countDocuments();
    if (count > 0) return;

    const defaultTemplates = [
      {
        name: "Software Development",
        description: "Agile project board for software engineering sprints.",
        defaultTasks: [
          { title: "Initialize Git Repository & Setup Linters", description: "Setup GitHub repo, create main and dev branches, and configure ESLint.", priority: "medium" },
          { title: "Design Database Schemas", description: "Design SQL or NoSQL database entities and outline relationships.", priority: "high" },
          { title: "Implement Authentication API Routes", description: "Develop signup, login, logout, and token validation endpoints.", priority: "critical" },
          { title: "Write API Integration Unit Tests", description: "Draft tests using Jest, Supertest, or Mocha.", priority: "medium" },
          { title: "Deploy Backend Application to Cloud Staging", description: "Host backend code on render/heroku/AWS and run tests.", priority: "high" }
        ]
      },
      {
        name: "Marketing Campaign",
        description: "Lifecycle tracking for brand launches and ad strategies.",
        defaultTasks: [
          { title: "Perform Competitor Marketing Analysis", description: "Inspect major competitors target demographics and ads.", priority: "medium" },
          { title: "Define Ad Campaign Budget & Scope", description: "Allocate budgets across social platforms, search ads, and sponsorships.", priority: "high" },
          { title: "Create Ad Creatives & Video Scripts", description: "Design image assets and write copy for promotional videos.", priority: "medium" },
          { title: "Launch Initial Ad Group Campaigns", description: "Publish the target ads and set tracking links.", priority: "high" }
        ]
      },
      {
        name: "HR Recruitment",
        description: "Hiring lifecycle tracking for new job listings.",
        defaultTasks: [
          { title: "Draft Job Description & Requirements", description: "Specify job role, skills, experience, and benefits.", priority: "low" },
          { title: "Screen Candidate Resumes & Portfolios", description: "Filter applicants from LinkedIn and job boards.", priority: "medium" },
          { title: "Conduct Technical Interviews", description: "Assess candidates coding expertise, system design, and soft skills.", priority: "high" },
          { title: "Send Formal Offer Letter & Contract", description: "Prepare employment offer and forward to selected candidate.", priority: "critical" }
        ]
      },
      {
        name: "Sales Pipeline",
        description: "Manage sales cycles from lead generation to contract signatures.",
        defaultTasks: [
          { title: "Identify Sales Leads", description: "Locate potential enterprise client accounts.", priority: "low" },
          { title: "Discovery Call & Qualification", description: "Qualify leads requirements and determine budget fit.", priority: "medium" },
          { title: "Present Customized Software Demo", description: "Showcase client-specific workflows and features.", priority: "high" },
          { title: "Finalize Contract Negotiations", description: "Finalize pricing terms and secure signatures.", priority: "critical" }
        ]
      }
    ];

    await BoardTemplate.insertMany(defaultTemplates);
    console.log("[Templates Seeder] Default board templates inserted successfully.");
  } catch (error) {
    console.error("[Templates Seeder] Error seeding default templates:", error);
  }
};

/**
 * Creates a new board template.
 */
export const createTemplate = async (req, res) => {
  try {
    const { name, description, defaultTasks } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Template name is required"
      });
    }

    const isExisting = await BoardTemplate.findOne({ name }).select("_id").lean();
    if (isExisting) {
      return res.status(400).json({
        success: false,
        message: "Template name already exists"
      });
    }

    const template = await BoardTemplate.create({
      name,
      description,
      defaultTasks: defaultTasks || [],
      createdBy: req.user._id
    });

    return res.status(201).json({
      success: true,
      message: "Template created successfully",
      data: template
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Returns all board templates. Auto-seeds default ones if DB is empty.
 */
export const getTemplates = async (req, res) => {
  try {
    await seedTemplates();
    const templates = await BoardTemplate.find().lean();
    return res.status(200).json({
      success: true,
      total: templates.length,
      data: templates
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Creates a new Board populated with default tasks based on a BoardTemplate.
 */
export const createBoardFromTemplate = async (req, res) => {
  try {
    const { title, description, templateId } = req.body;

    if (!title || !templateId) {
      return res.status(400).json({
        success: false,
        message: "Board title and templateId are required"
      });
    }

    const template = await BoardTemplate.findById(templateId).lean();
    if (!template) {
      return res.status(404).json({
        success: false,
        message: "Board template not found"
      });
    }

    // Create Board
    const newBoard = await Board.create({
      title,
      description: description || template.description || "",
      createdBy: req.user._id,
      members: [req.user._id],
      organization: req.user.organization || null,
      boardImage: {
        url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=600",
        publicId: ""
      }
    });

    // Create Audit Activity Log for Board Creation
    await ActivityLog.create({
      board: newBoard._id,
      action: "BOARD_CREATED",
      performedBy: req.user._id,
      description: `Board created from template: ${template.name}`
    });

    // Create default tasks matching template tasks
    const taskPromises = template.defaultTasks.map(async (dTask) => {
      const task = await Task.create({
        title: dTask.title,
        description: dTask.description || "",
        priority: dTask.priority || "medium",
        boardId: newBoard._id,
        createdBy: req.user._id,
        organization: req.user.organization || null,
        status: "todo"
      });

      // Create Audit Log for each Task Creation
      await ActivityLog.create({
        board: newBoard._id,
        task: task._id,
        action: "TASK_CREATED",
        performedBy: req.user._id
      });
      return task;
    });
    const createdTasks = await Promise.all(taskPromises);

    return res.status(201).json({
      success: true,
      message: `Board created successfully from template "${template.name}"`,
      data: {
        board: newBoard,
        tasks: createdTasks
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
